Once a full period of 815,111 addresses ran in 15 seconds, the first thing to surface was where there were no matches: 185,842 addresses unmatched, 22.8%. Classify them, and for 134,066 the reason is that the dictionary simply does not contain the institution, 72% of the unmatched. No algorithm, however good, matches what the dictionary does not have.

This post is about two tools that "feed the dictionary" (neither had actually written to the production dictionary by mid-December), followed by a piece of prehistory from January of the same year that did the same job in the opposite direction.

Background for those who have not read the rest. I am a research assistant in a university lab, building a research data platform that runs the rule engine ported verbatim from a legacy bibliometrics system. Authority control: mapping inconsistently written institution addresses onto standard codes; it relies on a dictionary where a row is a term plus a qualifier plus an institution code, about 87,000 rows valid this period, maintained by librarians through the legacy UI. "Edit" in that UI deletes the old row and inserts a new ID, so the dictionary has no versions, only time windows. The previous post folded five matching flows into one pipeline. The basis of the numbers: the classification of the unmatched comes from a full-period run with the rule core in early November 2026; the tool trials are records from mid-November; I did not re-run any of it.

## The problem

The old system wrote only the hits into its result table each period, so no screen could answer "which terms have never matched" or "which institution's terms sit under another code". Once the full period ran fast, the unmatched could be classified for the first time:

[![A full period of 815,111 addresses: 629,269 matched (488,157 single institution, 141,112 several); 185,842 unmatched in four classes: not in dictionary 134,066, generic term 24,166, suspected missing spelling 21,362, blocked by qualifier 6,248](assets/posts/col-er-10-dictionary-gap/ink-unmatched.en.svg)](assets/posts/col-er-10-dictionary-gap/ink-unmatched.en.svg)

| Class | Rows | Criterion | What to do |
|:--|--:|:--|:--|
| Not in dictionary | 134,066 | no dictionary term of 10 or more characters occurs in the address | add terms for the institution |
| Generic term | 24,166 | a dictionary term occurs but cannot identify an institution (a department of something, a children's hospital) | nothing |
| Suspected missing spelling | 21,362 | the address segment is longer than the dictionary term, so the dictionary may lack this spelling | add the spelling |
| Blocked by qualifier | 6,248 | the segment is exactly a dictionary term but its qualifier does not cover this address | loosen the qualifier |

Separately, 150 terms carry a full-width space or a tab at either end and could never match in the old system (the rule core lists them as `stripped_terms`). The problem had existed for years and nobody saw it, because nothing reported it.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Widen the matching: Levenshtein tolerance | the comparison already had the answer: 93.3% of the extra hits are differently named institutions, which amplifies dictionary errors into results; and it does nothing for the "not in dictionary" class |
| Ask the librarians to fix the dictionary by hand, with no tooling | librarians know institutions, not what is hiding in 180,000 addresses; manual fixing reaches only the typos one can see |
| Write tools that feed the dictionary: find the problems, attach one action to every suggestion, have a person confirm, write back insert-only | the tools apply no fix automatically; people remain the main force |

I took the third and built two tools. Their inputs differ; their outputs converge on the same place.

Not mine to decide: the shape of the write-back follows the dictionary's convention (history is time windows, so a correction is retiring the old row plus adding a new one); whether retired rows are ever cleared is the database side's decision; in both tools the AI is only a yes/no question, off by default, with a call limit. Mine, and not yet validated: the similarity threshold of the third health-check item, "misspelt variant under the wrong institution".

## What I did

### One: a nine-item dictionary health check, one action per suggestion

[![Two dictionary-feeding tool chains: the nine-check dictionary health check starts from the dictionary and a full period of addresses; new-institution term generation starts from a list of new institutions and the addresses; both pass through human confirmation, produce retire and add files, and enter the dictionary through insert-only writers](assets/posts/col-er-10-dictionary-gap/ink-feeders.en.svg)](assets/posts/col-er-10-dictionary-gap/ink-feeders.en.svg)

It takes the current dictionary plus a full period of addresses and lists every problem the dictionary can reveal in nine items: broken terms, terms that have never matched, misspelt variants hanging under another institution, one institution with two codes, qualifier problems, flags on terms, time windows, version drift, and the unmatched report (the four classes above). One full period takes 246 seconds. It was first built as a read-only analysis version and run on one period; when the platform version was built, the judgement module was moved as it was, not a character changed, and the validation re-ran the same period: all nine numbers identical.

Every suggestion carries an action: rewrite, move to another institution, retire, add, for reference only. Every row of the list says what to do, so a person need not work out how to handle it. The third item (suspected wrong institution) can first put a yes/no question to the AI, off by default; a person judges row by row on the review page or uploads a judged table, and the judgements go into the verdict table (answers a person or the AI has given, used directly next round).

Writing back has exactly one shape: a correction is retiring the old row plus adding a new one, because updating in place would make re-runs of earlier periods irreconcilable. There are two apply files, the retire file (ID, end time) and the add file (13 columns), each going through its own insert-only derived writer. The two steps are not in one transaction, so a probe counts nulls before and after the write to make sure that an empty text column is written as an empty string, not NULL, as the legacy UI does.

### Two: how to produce terms for a new institution

The ranking authority pipeline (next post) turns up dozens of institutions a year that the dictionary lacks, which gives a named list for a small piece of the "not in dictionary" class. This tool takes three inputs: the list of new institutions, one period's addresses (SELECT only), and the current dictionary and institution master. Each institution is first given a status: truly new; already has terms but under a legacy code (to be moved); suspected renamed; already a standard code. Then distinctive words are used in a LIKE query to pull candidate addresses, and terms are produced by segmenting only within that institution's candidates, with a country qualifier added; doubts are listed, a yes/no AI question can be enabled, and the result goes to human confirmation; finally the rule core actually runs the new terms to verify the hits before the add file is written.

| Trial on 20 institutions | Number |
|:--|:--|
| Addresses where the 20 names occur | 11,978 |
| Terms produced | 85 |
| Matched | 11,738, 98.0% of them |
| 85 terms inspected by eye | 4 wrong terms, 3 for a person |
| Mismatched addresses | about 46 (0.4%) |
| Status distribution | 7 truly new, 10 with terms under a legacy code, 2 suspected renamed, 1 already standard |

Only 7 of the 20 actually needed new terms; the rest needed a move, which is visible only because status comes first. Two spellings were compared during the trial: switching to `$term$` word-boundary containment would cut the terms from 85 to 36 and raise hits to 11,843, but the dictionary as it stands is mostly segment equality (only 117 terms carry `$`), so the dictionary's convention was followed. Tolerance at 0.95 rescued 12 typos but paired one city university with an institution in another, similar-sounding city, so tolerance goes only into suggestions.

### Three: prehistory, the same job in the opposite direction

In January of the same year, in the desktop-tool era, I built a "term intake judgement": take the institution authority terms on the Web of Science side against the dictionary's terms, form three set differences, and for the set only WoS has, let 16 algorithms each say whether to take the term in (10 rule-based columns: suffix, N-gram, Jaccard and the like; ML types: TF-IDF, LDA, embedding clustering and the like), then align them with the human judgements. One of them was a 1,566-line "word network" module, which I replaced with one closed-form formula computing the same quantity.

In mid-November it was re-run on the platform with real data: the WoS authority terms of 17 universities against the current dictionary, 1,169 terms that only WoS has, recommendation add 77, for a person 175, do not add 917; the AI was asked only 7 supplementary questions in 1 call, the rest read from the cache of early in the year. All 77 "add" terms had been judged "take in" by a person that year and still had not entered the dictionary. The more important number: without the human judgements, the machine can decide fewer than three in ten by itself (add 41, for a person 848, do not add 280). This piece shaped the two tools above: algorithms suggest, human judgement is the main force, and what has been judged goes into the verdict table and is not asked again. The difference is direction: it answers "should this foreign term be taken in", the two new tools answer "where are the holes in the dictionary and what should fill them"; finding the holes from the unmatched addresses first and the terms second is a correction of order.

## How far it is verified

- Health check: platform version against analysis version, all nine numbers identical on the same period.
- New-institution terms: an offline sample of 20 institutions, coverage 98.0%, 85 terms, 4 wrong; every term inspected by eye. The denominator of 98.0% is the addresses where the 20 names occur, not answers confirmed by a person, so what it measures is coverage; it cannot be called recall.
- Prehistory: the 10 rule-based columns differ in 0 cells from the desktop-tool era output (the suffix column's threshold differs from the original and is noted separately); the ML columns read "not installed" throughout because 5 packages are not installed on the platform.
- Not verified: the four-class classification was done on one period only; "10 or more characters" is a threshold, and whether the proportions hold on another period has not been measured. The 98.0% is an offline sample; the runs on the web against the real database dropped their connection several times. Whether the hit rate of the next period actually rises after the dictionary is written back has, as of mid-December, no before-and-after comparison on any period — the number this post most needs and does not have.

## Costs and what is not done

- Neither tool has yet actually written to the production dictionary: the health check's write-back "has not really been written", and new-institution term generation succeeded in 1 of 6 trial runs (connection drops with no retry; one failing institution voids the whole batch).
- For the generic-term class (24,166 rows) the tool does nothing, but they will appear in the unmatched list every period, and the librarians have to learn to skip them.
- The similarity threshold of the third health-check item is mine and not validated.
- Write-back is split into two steps that are not one transaction; a break in between leaves "old row retired, new row not in". A probe can show it; there is no automatic compensation.
- Insert-only write-back makes the dictionary grow; clearing retired rows is the database side's decision.

## Next

Once the holes in the dictionary are filled, the remaining question is process: a pipeline that runs once a year, in nine steps, with files passed back and forth between people and programs. How it became one that stops only once per stage is the [next post](post:col-er-11-one-stop).
