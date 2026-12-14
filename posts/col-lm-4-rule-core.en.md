In the legacy bibliometrics system, an authority-control term is not a string. It is a small Boolean expression. The dictionary holds over eighty thousand of them, and every period they are matched against 810,000 addresses. Moving this part to Python, the first decision was not "how to compute it better" but "how to prove it computes the same".

The first three episodes ([inventory](post:col-lm-1-inventory), [reference answers](post:col-lm-2-oracle), [specification](post:col-lm-3-spec)) were about the analysis modules of the same legacy system, in July and August 2026. This episode jumps to October and to another block of it: first-level authority control, which maps the institution addresses in bibliographic records onto a set of standard codes. This block has three features: the rule language is written in VB, the finder in C#, and its output for every period is sitting in the database, a ready-made reference answer.

Where it ends, first: **19,999 of 20,000 randomly sampled addresses identical; 815,065 of 815,111 for the full period.** The remaining 46 were examined one by one, and the causes fall into three classes, described below. These numbers were produced between 2026-10-27 and 11-02 and are recorded in the project's own decision report and validation scripts; I did not re-run them for this article.

## The problem

First-level authority control in the old system has three parts: select from the dictionary the terms valid for this period, parse each term into a rule, try every address against every rule, and write the matched institution codes into the result table. The rule language looks like this (the example is invented):

```
NORTHBRIDGE UNIV HOSP SAME NOT ($RIVERTON$ OR $RIVER TON$)
```

`SAME` is AND, `OR` is OR, `NOT` is unary negation, and parentheses are allowed. A leaf is a word, and the head and tail of a word each have three spellings: no symbol means "the whole comma-delimited segment is equal", `$word$` means "contained, on word boundaries", `*word*` means "contained as any substring". Before matching, the address is lower-cased and every full stop is replaced by a comma.

Two things about the implementation made a direct rewrite dangerous:

- The parser is an SLR table with two stacks; `or` and `same` have the same precedence and associate left, so there is no "AND before OR". And the original code attaches the left and right subtrees the wrong way round (the left child receives the later operand), which only works out because AND and OR are symmetric. Port something like this by "understanding what it means and rewriting it" and you will correct it without noticing.
- The finder has no "pick one" rule for multiple hits: a group of terms that maps to several codes is a co-author set, which counts only when all of them hit and keeps all of them; a group that maps to one code is a normal set, where each code tries its terms in order and the first hit counts. The two are unioned and de-duplicated by code. That order determines the row order of the output, and someone downstream depends on row order.

The other condition is scale: 87,397 valid dictionary terms this period, 815,111 addresses. There is no record of how long the old pipeline took inside the old system; the verbatim Python port took 2,913 seconds for the full period (about 48 minutes, decision report of 2026-10-27) and 153.8 seconds for a 20,000-row sample. Runnable, but only a few parameter trials a day.

## The options compared

**Redo the semantics with ordinary fuzzy matching.** Another desktop tool from the same team did exactly that: flatten the dictionary into a tree table, with substring plus Levenshtein similarity at 0.95 or above in the leaves. The problem is that the semantics differ: the tree table is a lossy intermediate form in which the three boundaries (`$`, `*`, segment equality) are collapsed into one. In the comparison of 10-27 this path produced, on the 20,000-row sample, 2,069 "hits" the old system did not produce, and inspected one by one they were differently named institutions (the tolerant matcher paired 93% of them with the wrong institution, decision report §2). It does not produce a better answer; it produces a different answer.

**Call the old VB/C# components from Python.** Same semantics guaranteed, and nothing to write. The cost is that the whole pipeline is tied to Windows and the .NET runtime and will not run on a Linux server; and the rule engine stays a black box to the new platform, so when dictionary cleaning comes along (the subject of episode 10) there is no way to see "why did this term not match".

**Port verbatim: same tokeniser, same grammar, same leaf matching; prove the trees are identical and the results are identical; then speed it up without changing a result.** The slowest, and it requires accepting one thing up front: known bugs in the old system have to be ported too.

## The decision and why

I took the third. The order was: verbatim first, then proof, then speed, and finally pull "what the tables look like" out into another layer.

[![The AST a term parses into, the three leaf boundary modes, and its evaluation against one address](assets/posts/col-lm-4-rule-core/ink-rule-ast.en.svg)](assets/posts/col-lm-4-rule-core/ink-rule-ast.en.svg)

**1. Same grammar, different implementation.** The tokeniser is copied line for line: lower-case the whole string, pad parentheses with spaces, split on spaces; consecutive words stick together into one term (so several spaces collapse into one); anything inside double quotes is one term verbatim, and an odd number of quotes is a parse failure. The grammar stays `E → E (or|same) T | T`, `T → not T | (E) | word`, but the SLR table becomes recursive descent. That the accepted language and the evaluation results are the same is not something I convinced myself of by reading; it is checked with cases taken from the old system's VB test project. The reversed subtrees I did not port, because both operators are symmetric and the result is proven identical.

**2. The proof has two layers.** The first is structure: every period, the old system flattens the dictionary into a tree table, so I flattened the new ASTs into the same shape and compared: 86,923 of 86,924 trees identical tree by tree, and the one that differs is a term edited after that run. The two are independent sources, so their agreement also proves that the dictionary version I reconstructed is right. The reconstruction deserves one more sentence: after each run, the old system stores "every term ID used this time"; match that set against every restore point of the dictionary, and the one with the smallest symmetric difference is the version in use. After that run the dictionary changed in 1,330 IDs: 857 are found in a snapshot, 473 are in none of the three snapshots and could only be inferred back from the tree table.

The second layer is results: same dictionary, same addresses, compare the sets of matched codes. 19,999 of 20,000 in the sample; 815,065 of 815,111 for the full period. The 46 differences fall into three classes: 22 are terms with full-width spaces at the ends, which the old system (half-width only) could never match and the Python version revives; 4 are institution codes that drifted after the run; 20 come from those 473 inferred terms. The semantic difference is zero.

**3. Known bugs are ported; the fix is a switch, off by default.** The old system's time window reads "start before T and end after T, or end is empty", so a term with an empty end date is never checked against its start date, and terms added later count in old versions too. It is a bug, but if I had fixed it while porting, that 815,065 above could never have been measured. So the default is the old behaviour and a `time_window` switch selects the correct form. The same approach applies to the word boundary of `$`: the old system recognises only spaces and commas, real data has postal codes preceded by a hyphen (two pieces of evidence), and the `boundary_dash` switch adds `-`, off by default. This rule later became the general rule of the whole migration: **first be the same as the old; then become better than it through explicit switches, and every switch must be able to return to the old behaviour.**

The full-width space is the only thing deliberately not ported: stripping it is the default behaviour of Python's `strip()`, and the 150 terms it strips were broken to begin with. But I did not let it happen silently: the finder lists every term from which "something other than a half-width space" was stripped as `stripped_terms` (ID, which column, original value, what was stripped), and hands it to the later dictionary cleaner as the first source of "broken terms".

**4. Speed up without changing results.** The old path tries every rule against every address. One look at the shape of the rules shows where the waste is: the vast majority are AND trees, and for an AND tree to hit, every leaf must hit. So each rule yields a set of **required tokens**: for every leaf reached through AND only, split the pattern on spaces and commas; the middle segments are bounded by separator characters in the pattern and therefore in the address too, so they are whole tokens; the first and last segments count only when that end carries no `*` (`*` may follow any character; and a `$` end with `boundary_dash` on does not count either, because it may follow a `-`).

[![The old path tries every rule against every address; the fast path first filters candidates through an inverted index of required tokens, then evaluates exactly as before](assets/posts/col-lm-4-rule-core/ink-finder-index.en.svg)](assets/posts/col-lm-4-rule-core/ink-finder-index.en.svg)

With required tokens comes an inverted index: split the address into a token set, and try only those rules whose rarest required token occurs in this address. The rarest token is the anchor because it gives the smallest candidate set. A rule with no qualifying segment at all (say, one that is entirely `*…*`) falls back to a substring pre-filter on its longest pattern; a rule whose root is OR or NOT is tried against every address. All three paths must give the same result as a full scan, and the validation script compares against exactly that.

The numbers: 20,000 rows, old path 153.8 s, fast path 0.5 s, hit lists identical including order and term IDs, 0 rows different (re-run 2026-11-02); the full period of 815,111 rows, old path 2,913 s, fast path 14.7 to 15.2 s (two runs), and the average number of candidate rule groups actually evaluated per address falls from 1,438 to 1.4. Building the index takes 1.1 s. None of this is new as an algorithm; an inverted index with a rarest-term anchor is a basic move in full-text search. The work here was proving it stays lossless over a language with three kinds of boundary plus OR and NOT, and sending the rules that do not qualify back to the full scan correctly.

**5. What the tables look like goes into a layer below the rule core.** By the end of October more than one program read the same dictionary table (the verbatim version, the rule core, the analysis version of the dictionary cleaner), each writing its own column names; there were older readers as well, and the quirk tags described below list 3 entries of "readers that still hard-code column names". So a layer was added: one JSON per external table, saying which server (by an environment-variable label, never an address), which database and table, the columns and types, and **which columns each reader program needs** (called a view). A program asks "which columns does the ruleset view of the dictionary table need" and never writes column names itself. This layer imports only the standard library and pandas, not even a database driver; the caller opens the connection, and the only SQL it emits is SELECT.

[![One schema per external table: columns, a view per program, quirk tags for the old database; programs ask the view for column names, validate checks the code, probe checks the environment](assets/posts/col-lm-4-rule-core/ink-schema-views.en.svg)](assets/posts/col-lm-4-rule-core/ink-schema-views.en.svg)

This layer does two more small things. First, the old database's quirks are written in the JSON, each with a tag, and wherever the code works around one it carries the same tag in a comment, so a `grep` for one tag shows both "where the data is dirty" and "which line of code is accommodating it". There are only four tags: the old database's own ugliness; normalisation that old features did differently and that must be unified; readers that still hard-code column names and must be switched over; and things the output side must do. As of 2026-12-14 the 18 schemas carry 11, 3, 3 and 5 of these (my own grep; the project documents say 44, probably counting the code-side comments as well). Second, `check()` blocks only when a required column is missing; every other change (an added column, a changed type, a missing optional column) is a warning. Block too broadly and the first legitimate change to the database stops the whole line, after which nobody trusts the check again.

Validation is two separate things: `validate` never connects to a database and checks that the column names a program obtains from a view agree with the JSON and that the JSON is self-consistent; `probe` connects to the real database and compares the JSON against the information schema column by column. Both must hold, one for the code and one for the environment, and when one fails it is clear which.

## Consequences

Gains:

- This part of first-level authority control went from a black box inside a Windows desktop program to a Python package with zero platform dependencies: the rule language, the finder, three switches, 120 validation items. It does not know the new platform; the feature shell on the platform is only wiring.
- 48 minutes per period became 15 seconds, with evidence of "0 rows different from the old path". That made two later things possible: analysing the full period's "unmatched" addresses for the dictionary (episode 10 of the next series), and re-running the whole period every time the dictionary changes.
- There is one copy of "what the table looks like". Readers of the fourth and fifth tables added later obtain their column names by asking.

Costs:

- The old time-window bug is still the default. That is deliberate, but anyone running with default parameters on the new platform gets the result with that bug. A switch existing does not mean anyone turns it on.
- Verbatim-ported code is not pleasant to read. The comments in the tokeniser are full of "the original does this", so that the next person can map it back to the VB source, not so that it looks nice.
- The proof covers one period. A 20,000-row sample from another period had 25 differences, all of them from dictionary edits made after the run (135 term IDs no longer exist), not matching differences; but that period never had a full run.
- The losslessness of the fast path is established by comparison against a full scan, and was checked on two dictionaries (the 20,000-row sample and the full period share one). Change the dictionary and it must be checked again; the script exists, but the step is not automated to run every time a dictionary is loaded.

## Not yet verified

- The behaviour with the two switches on rests on offline cases and two pieces of real-data evidence, not on a whole-period comparison. They are claims of "more correct than the old", not verified conclusions.
- The 86,923 of 86,924 tree comparison depends on the dictionary version I reconstructed, and the reconstruction uses the restore point with the smallest symmetric difference. If the dictionary had been swapped mid-period, the method would find the closest one and would not tell me it is wrong.
- The full-period timings are single-machine, single-process. The finder itself is not parallelised; it was fast enough, so this was not done.
- The numbers above follow the project's own records (decision report, validation script output); for this article I checked the documents and the scripts, and did not re-run the full period.

## What a senior engineer would ask

**Why not an off-the-shelf parser generator (Lark, pyparsing) and just write the grammar?**
The grammar is only half of it. Half of this language's semantics sits in the tokeniser (consecutive words glue into one term; text in quotes is not lower-cased, but the leaf lower-cases it itself) and in the boundary rules of the leaves, and those were matched line by line against the VB source, not derived from the grammar. Writing a grammar that "looks the same" with a generator and then proving that tokenisation and boundaries are also the same is no less work, and the proof is harder. The recursive descent is under 200 lines, and every line maps to a line of the original.

**Why not call the old DLL through pythonnet?**
Three reasons, in order: it will not run on Linux; it is a black box to the new platform, and the later dictionary analysis needs "why did this not match"; and the old system's authors are gone, so whether the DLL version matches the source version is itself a question (the same version trap episode two described). But I grant that if all you need is the result and never the rule, calling the DLL is the cheaper choice.

**What happens on Linux, or across machines?**
The rule core and the schema layer need only the standard library and pandas and run on Linux as they are. The database driver lives in the caller; on Linux that layer needs an ODBC driver configured differently, but no code changes. There is neither a need nor a design for multiple machines: 15 seconds per period is fine on one. If it ever had to be split, addresses are independent, so shard by address and build the dictionary index on each machine (1.1 s).

**Isn't porting a bug endorsing the old system's mistake?**
It is endorsing comparability. Without the number 815,065 I cannot tell "I fixed it" from "I broke it". Making the fix a switch, off by default, documented, is the cheapest way I know to be comparable and improvable at the same time. When to flip the default is the business owner's decision, not the porter's.

## Next

This episode is one step in a sequence: port verbatim, prove identical, speed up. But that is only the core. Beside it sit a verbatim feature from 10-22, a tree-based version using fuzzy matching, and a new version that only appeared on 11-03. Which of these goes first, which is unlisted, which is frozen, and what a freeze has to say in writing, is the subject of [episode six](post:col-lm-6-strangler-order).
