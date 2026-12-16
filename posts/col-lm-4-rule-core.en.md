Authority control in the legacy bibliometrics system rests on a dictionary of over eighty thousand entries: each authority term is a small Boolean expression, and every period they are matched against 810,000 addresses to decide which institution each address belongs to. I ported this part verbatim into Python. The result: over a full period of 815,111 addresses, old and new differ in only 46, each with a traceable cause; after that the full period went from 48 minutes to 15 seconds with not one result changed.

This post is about why I first proved it computes the same before talking about computing it better: how it was ported verbatim, how it was verified identical, how it was sped up without changing a result, and why "what the tables look like" was pulled into a separate layer.

Background for those who have not read the rest. What this legacy system is and what my role was are at the start of the series, in "[Ten years of legacy cannot be done in one](post:col-lm-1-inventory)"; the three chapters starting there give the method of the whole effort (how to order it, how to keep the reports safe, how the old retires), and this post is the technical detail of one piece. At the same time I was building an internal research data platform that turns report scripts relayed by hand into workflows; the part of the old system that computes report figures had already been taken into the platform in September ([chapter three](post:col-lm-3-spec)); in October the platform began taking in the old system's authority control and programs from the desktop matching tool, and authority control is the subject here. Authority control: mapping inconsistently written institution addresses in bibliographic records onto one set of standard codes; first level is the layer of universities and companies, and there are also country and second-level kinds. In this block the rule language is written in VB, the finder in C#, and every period's output sits in the database, a ready-made reference answer. The numbers were left by the decision report and validation scripts of the time, the speed table by the re-run in early November; I did not run them again while writing this.

## The problem

First-level authority control in the old system has three parts: select the terms valid for this period from the dictionary, parse each term into a rule, try every address against every rule, and write the matched institution codes into the result table. The rule language looks like this (the example is invented):

```
NORTHBRIDGE UNIV HOSP SAME NOT ($RIVERTON$ OR $RIVER TON$)
```

`SAME` is AND, `OR` is OR, `NOT` is unary negation, and parentheses are allowed. A leaf is a word, and the head and tail of a word each have three spellings: no symbol means "the whole comma-delimited segment is equal", `$word$` means "contained, on word boundaries", `*word*` means "contained as any substring". Before matching, the address is lower-cased and every full stop becomes a comma.

The implementation has details that the results alone do not show: the parser is an SLR table (a table-driven parser), `or` and `same` have the same precedence and associate left, so there is no "AND before OR"; the original attaches the left and right subtrees the wrong way round, which only works out because the two operators are symmetric; how multiple hits are kept and in what order they are tried determines the row order of the output, and someone downstream depends on row order. "Understand it and rewrite it" would correct these without noticing.

Scale: 87,397 valid dictionary terms this period, 815,111 addresses. The verbatim Python port took 2,913 seconds for the full period (about 48 minutes) and 153.8 seconds for a 20,000-row sample. Runnable, but only a few parameter trials a day.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Redo the semantics with ordinary fuzzy matching (the desktop matching tool's tree route: the dictionary flattened into a tree table, leaves matched by substring plus Levenshtein at 0.95) | different semantics: the three boundaries collapse into one; on the 20,000-row sample it produced 2,069 "hits" the old system did not, 93% of them differently named institutions, so it cannot replace the old results |
| Call the old VB/C# components from Python | tied to Windows and .NET, will not run on a Linux server; the rule engine stays a black box, and later dictionary cleaning cannot see "why did this term not match" |
| Port verbatim: same tokeniser, grammar and leaf matching; prove the trees and the results identical; then speed up without changing a result | slowest; the old system's known bugs have to be ported too |

I took the third. The order: verbatim first, then proof, then speed, and finally pull out the table shapes.

Not mine to decide: the semantics of the rule language and the row-order rule are the old system's, ported as they are; the known time-window bug stays the default, and when to flip the default is the business owner's call. Mine: the fixes are switches, off by default; the full-width space is the one thing deliberately not ported, for the reason below.

## What I did

### One: same grammar, new parser, then two layers checked

[![The AST a term parses into, the three leaf boundary modes, and its evaluation against one address](assets/posts/col-lm-4-rule-core/ink-rule-ast.en.svg)](assets/posts/col-lm-4-rule-core/ink-rule-ast.en.svg)

The tokeniser is copied line for line: lower-case the whole string, pad parentheses with spaces, split on spaces; consecutive words stick together into one term; anything inside double quotes is one term verbatim, and an odd number of quotes is a parse failure. The grammar stays `E → E (or|same) T | T`, `T → not T | (E) | word`, but the SLR table becomes recursive descent, under 200 lines, every line mapping to a line of the original, and checked with the old VB test cases. The reversed subtrees were not ported, because both operators are symmetric.

The first layer checked is structure. Every period the old system flattens the dictionary into a tree table, so I flattened the new ASTs into the same shape and compared: 86,923 of 86,924 trees identical, and the one that differs is a term edited after that run. To compare at all, the dictionary version of that run had to be reconstructed: the old system stores "every term ID used this time", match that set against every restore point of the dictionary, and the one with the smallest symmetric difference is the version in use; of the 1,330 IDs changed after the run, 473 could only be inferred from the tree table.

The second layer is results. Same dictionary, same addresses, compare the sets of matched codes: 19,999 of 20,000 in the sample; 815,065 of 815,111 for the full period. The 46 differences fall into three classes: 22 are terms with full-width spaces at the ends, which the old system (half-width only) could never match and the Python version revives; 4 are institution codes that drifted after the run; 20 come from those 473 inferred terms. Apart from the full-width spaces, deliberately not ported, the other 24 all come from the dictionary or the codes changing after the run, not from different rule logic.

### Two: known bugs ported, fixes as switches

The old system's time window reads "start before T and end after T, or end is empty": a term with an empty end date is never checked against its start date, so terms added later count in old versions too. It is a bug, but fixing it while porting would have made that 815,065 unmeasurable. So the default is the old behaviour, and a `time_window` switch selects the correct form. The word boundary of `$` is handled the same way: the old system recognises only spaces and commas, real data has postal codes preceded by a hyphen, and the `boundary_dash` switch adds `-`, off by default. This later became the general rule of the whole migration: first be the same as the old, then become better through switches, each able to return to the old behaviour.

The full-width space is the only thing deliberately not ported: stripping it is the default of Python's `strip()`, and the 150 terms it strips were broken to begin with. But it does not happen silently: the finder lists those terms as `stripped_terms` and hands them to the later dictionary cleaner as the first source of "broken terms".

### Three: speed up without changing results

[![The old path tries every rule against every address; the fast path first filters candidates through an inverted index of required tokens, then evaluates exactly as before](assets/posts/col-lm-4-rule-core/ink-finder-index.en.svg)](assets/posts/col-lm-4-rule-core/ink-finder-index.en.svg)

The old path tries every rule against every address. The vast majority of rules are AND trees, and an AND tree hits only when every leaf hits, so each rule yields a set of required tokens: for every leaf reached through AND only, split the pattern on spaces and commas; the middle segments are always whole tokens; the first and last segments count only when that end carries no `*` (and no `$` with `boundary_dash` on).

With required tokens comes an inverted index: split the address into a token set, and try only those rules whose rarest required token occurs in this address; the rarest token is the anchor because it gives the smallest candidate set (a word like univ, present in almost every address, would filter nothing). A rule with no qualifying segment (say, one that is entirely `*…*`) falls back to a substring pre-filter on its longest pattern; a rule whose root is OR or NOT is tried against every address. All three paths must give the same result as a full scan.

| Data | Old path | Fast path | Different |
|:--|--:|--:|--:|
| 20,000 rows | 153.8 s | 0.5 s | 0 rows (including order and term IDs) |
| Full period, 815,111 rows | 2,913 s | 14.7 to 15.2 s (two runs) | 0 rows |

The average number of candidate rule groups actually evaluated per address falls from 1,438 to 1.4, and building the index takes 1.1 s. An inverted index with a rarest-term anchor is a basic move in full-text search; the work here was verifying it stays lossless over this language with its three kinds of boundary plus OR and NOT.

### Four: what the tables look like goes into a layer below the rule core

[![One schema per external table: columns, a view per program, quirk tags for the old database; programs ask the view for column names, validate checks the code, probe checks the environment](assets/posts/col-lm-4-rule-core/ink-schema-views.en.svg)](assets/posts/col-lm-4-rule-core/ink-schema-views.en.svg)

With the rule core ported, the next thing that could break it was not in the rules but in the tables it reads. By the end of October three programs read the same dictionary table, each writing its own column names. So a layer was added: one JSON per external table, saying which server (by an environment-variable label, never an address), which database and table, the columns and types, and which columns each reader program needs (called a view). A program asks "which columns does the ruleset view of the dictionary table need" and never writes column names itself. This layer does not even import a database driver; the caller opens the connection, and the only SQL it emits is SELECT.

The old database's quirks are written in the JSON too, each with a tag, and wherever the code works around one it carries the same tag in a comment, so one `grep` shows both where the data is dirty and which line of code accommodates it. `check()` blocks only when a required column is missing and warns on every other change; block too broadly and the first legitimate database change stops the whole line.

## How far it is verified

- Trees 86,923 of 86,924; results 19,999 of 20,000 in the sample and 815,065 of 815,111 for the full period, each of the 46 differences with a cause; fast path against full scan 0 rows different, the full period run twice. 120 automatic validation items for the rule core.
- The schema layer is two things: `validate` never connects to a database and checks that the column names a program obtains agree with the JSON; `probe` connects to the real database and compares the JSON against its column definitions column by column. When something breaks, it is clear whether the code or the environment did.
- Not verified: the behaviour with the two switches on rests on offline cases and two pieces of real-data evidence, not on a whole-period comparison. The tree comparison depends on the dictionary version I reconstructed; if the dictionary had been swapped mid-period, the method would find the closest one and would not say it is wrong. The proof covers one period: a 20,000-row sample from another period had 25 differences, all from dictionary edits after the run, and no full run was made. Full-period timings are single-machine, single-process.

## Costs and what is not done

- The old time-window bug is still the default; anyone running with default parameters gets the result with that bug.
- Verbatim-ported code is not pleasant to read; the comments are full of "the original does this", so that it maps back to the VB.
- The losslessness of the fast path rests on comparison against a full scan, checked on two dictionaries; a changed dictionary needs re-checking, and that step is not automated to run on every load.
- If all you need is the result and never the rule, calling the old DLL is the cheaper choice; I needed the rule.

## Next

Beside this core sit a slightly earlier verbatim feature, the desktop matching tool's tree route, and a new version that appeared later. Which goes first, which is unlisted, which is frozen, and what a freeze has to say in writing, is the subject of the [next post](post:col-lm-6-strangler-order).
