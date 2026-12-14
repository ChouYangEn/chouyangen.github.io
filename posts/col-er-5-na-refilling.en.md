The problem that landed at the end of August 2025 looked like this: a batch of authors from National Taiwan University in the paper data were known only as "National Taiwan University" — the college or department level was blank, and the data called it NA. The annual report counts down to departments, so those rows needed their second-level unit filled in. The only clues were the author's name, an occasional ResearcherID or ORCID, the other authors on the same paper, and an email on a few rows.

The usual approach is to fuzzy-match each NA author's name against every author row with a known unit, and copy the unit over once the names are similar enough. I reproduced that first: 3,549 rows against 259,417 rows, eleven hours, and "similar name" is not "the same person in that unit". What I built instead was a different route: write down "who may vouch for whom" as set conditions, turn each kind of testimony into a candidate→bind→verify trio, run from the target year backwards one year at a time, remove a row from the list as soon as it hits, and hand what is left to people — classified.

This post is the derivation of the version built in September and October 2025; the numbers come from the weekly progress decks and the repo's commit log. It is a different problem from the bucketing in the [previous post](post:col-er-4-patent-bucketing): that one asked "do two strings look alike", this one asks "is this the same person, and which unit is he in" — string similarity is only one of the signals.

(Every author, unit and paper ID below is made up. The real lists contain personal names and identifiers and are not shown.)

## The problem

Define the terms first, because every set condition later depends on them:

- **NA paper**: every author from the university on this paper is known only at school level.
- **Partially non-NA paper**: on the same paper, some authors have a department and some do not.
- **Fully non-NA paper**: every author from the university has a department.

What needs refilling are the authors on NA papers. The evidence comes from non-NA papers: if the target author appears on another, non-NA paper and has a department there, the department can be copied over. There was a trap here, found on 3 September: when the target author appears on a **partially** non-NA paper but has no department on that paper either, the early version wrote the blank back as an answer. After checking against the data, that case was ruled "wrong, not refillable", and the condition became "the target author must himself have a department on the evidence paper".

Data volume (2015 to 2025): NA is 3,548 rows, 648 papers; non-NA is 316,292 rows, 236,499 of them from the university. The ID columns are mostly empty: keeping only rows where both sides have a ResearcherID or ORCID leaves 192 rows against 24,288 — meaning the vast majority of rows have no ID to use, and name plus co-authors is the only signal that exists everywhere.

## Options compared

**Reproduce the existing approach: fuzzy-match every row.** Using the desktop tool's comparison tree with the condition "name similar and ORCID equal" or "name similar and ResearcherID equal", 3,549 rows × 259,417 rows. Result: of 648 NA papers, 266 had matching information (41%), run time 39,734.59 seconds, about 11 hours (deck of 2025-09-03). The upside is that no extra processing is needed and it fits exactly how the tool was meant to be used; the downsides are that it is slow, and that "has matching information" is still some distance from "can be refilled" — the partially-non-NA trap above was found by sampling exactly this output.

**Compare author names only.** Collapse both sides to distinct authors, 741 rows against 72,689, an estimated 15× faster; then drop rows without an ID, 192 against 24,288, an estimated 300×. The problem comes afterwards: the "author correspondence" has to be mapped back onto the original paper rows, and there was no tool for that — it would have shifted the work onto an engineer doing it by hand. Not taken.

**Compare only rows with no empty fields.** The ID method had an "accelerated" variant: require every field used to be non-empty, 8.17 seconds became 0.23. But the remaining targets became hard to track — rows skipped for lack of data and rows that genuinely did not match could no longer be told apart. I marked it "not recommended" on the deck and kept the 8.17-second plain version.

**Train an author-disambiguation model first.** No labelled set, and the question is not "are these two rows the same person" but "which unit did this person belong to in this year". Not pursued.

**Co-author groups.** Collapse a paper's authors into a set, take the target author plus his co-authors, and look for how much another paper's author set overlaps. 382 groups against 61,035 groups, about 0.48 hours. This is the route taken; why follows.

## The decision and the reasons

### Write "who may vouch for whom" as set conditions

Two people with similar names may be the same person or two people sharing a surname. But if the corresponding author of an NA paper has a name similar to an author on a non-NA paper **and the two papers share at least two further co-authors**, the probability that it is the same person goes up a great deal — the same group publishing together is stronger evidence than a name. That is method one (M1): anchor on the corresponding author and require the overlap of co-author sets to be at least 1 or 2 (a parameter).

Pushing outwards from that idea gives three more kinds of testimony:

- **M2**: not limited to the corresponding author; any NA author appearing together with at least three co-authors. It is looser than M1 and riskier for false matches, so it is off by default and a person has to switch it on.
- **M3**: equal ResearcherID or ORCID, plus a name that is identical, close, or consistent with the abbreviation rules (name fuzzy threshold 0.97). An equal ID is strong evidence by itself; the name layer guards against misplaced data.
- **M4**: equal email plus name fuzzy 0.97. Added on 20 October specifically for single-author papers — there are no co-authors to vouch, and the email is the only clue.

The default order is M1, M3, M4. Strict first, loose later — the same principle as the school-name ladder that came a month afterwards: match the certain ones away first, and use weaker evidence only on what remains.

### Every kind of testimony is a candidate→bind→verify trio

The four methods differ in only three places: how rows that might be the same person are picked out (candidates), how they are scored and which unit is copied (bind), and what condition confirms it (verify). So in the code each strategy is those three pieces kept apart, assembled by a factory from a name. Switching strategy means swapping one or two pieces, not rewriting a program. M4 could be added within a day later precisely because of this shape.

[![The NA refill flow: inputs are the NA list, per-year paper-author tables and the second-level unit mapping; the year loop runs from the target year backwards, each year trying M1, M2, M3, M4 in order, each strategy a candidate, bind, verify trio; a hit refills and removes the row, a miss is passed on; outputs are the refilled list, per-year per-method statistics, and the remainder for people](assets/posts/col-er-5-na-refilling/ink-na-refilling-flow.en.svg)](assets/posts/col-er-5-na-refilling/ink-na-refilling-flow.en.svg)

### From the target year backwards, one year at a time

The NA list is not matched against all years at once; it is matched against the target year's non-NA first, hits are removed, and the remainder goes against the previous year, then the one before. Two reasons. First, volume: each year's non-NA is only a few thousand papers, and after each round there is less left to compare. Second, the data itself: people change units, and a recent testimony is more credible than one from five years ago; running from near to far, the year of the hit is recorded in the output, so a person can see which year's evidence a unit came from.

[![The flow diagram from the deck at the time: the NA list first runs refill against the target year's non-NA, method one falling through to method two, successes going to the matched items, failures moving one year back, all the way to the earliest year, and the final failures going to people or external data](assets/posts/col-er-5-na-refilling/deck-year-loop.webp)](assets/posts/col-er-5-na-refilling/deck-year-loop.webp)

### Group against group, not row against row

Where the eleven hours of the reproduced approach went: every NA author row was compared by name against every non-NA author row. With groups, a paper's authors are one set and the comparison is set against set, measured by Jaccard. There are an order of magnitude fewer sets than rows, and the overlap itself is the evidence M1 wants — shrinking the search space and strengthening the evidence are the same move.

### What remains goes to people, but classified

Rows still left after the run are not simply dumped on people; they are sorted first: single author, wrong authority assignment, appeared only once in five years, dual affiliation, no ID and no co-authors. Each class is handled differently — some an algorithm can cover (single author → M4), some are data errors to fix upstream, some are policy questions, some are genuinely unsolvable. The point of classifying is to tell people which ones are worth their time.

## Consequences

Numbers from the progress decks of 2025-09-16 and 10-07.

**Time.** Reproducing the existing approach: 39,734.59 seconds (about 11 hours, 3,549 × 259,417 rows); co-author groups: 382 × 61,035 groups, about 0.48 hours. The two runs had different inputs, so the honest statement is "from a day to half an hour", not an exact multiple. The merge-and-refill module (Module H of the desktop tool) was also slow: the execution times of the compare and refill stages were (12.53 s, 36,932.69 s), and after rewriting the data structures (7.22 s, 18.20 s).

[![Before-and-after of the desktop tool's two-stage Execution_Time(D, H): before the change the refill stage shows values such as 1432, 6828, 23618 and 36932 seconds; after it everything is under 20 seconds](assets/posts/col-er-5-na-refilling/deck-exec-times.webp)](assets/posts/col-er-5-na-refilling/deck-exec-times.webp)

**Refill rate.** On the annual-report line, each target year's NA list was run once, comparing all the way back to 2020:

| Target year | Initial NA papers | Initial non-NA papers | Remaining NA | Refill rate |
|:--|--:|--:|--:|--:|
| 2025 | 44 | 1,695 | 25 | 43.18% |
| 2024 | 221 | 6,545 | 102 | 53.85% |
| 2023 | 260 | 6,388 | 97 | 62.69% |
| 2022 | 99 | 7,020 | 84 | 15.15% |
| 2021 | 121 | 6,669 | 91 | 24.79% |
| 2020 | 88 | 6,258 | 80 | 9.09% |

The year-by-year trajectory of the 2025 row: against 2025 non-NA, 44 → 43 after M1 and 41 after M3; against 2024, 37 → 31; against 2023, 29 → 28; against 2022, 26 → 25; no change afterwards. Most of the refilling happens in the evidence of the first three years.

[![The per-year per-method remaining-NA table from the deck of 2025-09-16: target year 2025 goes from 44 down to 25 through M1 and M3 year by year, target year 2024 from 221 down to 102](assets/posts/col-er-5-na-refilling/deck-remaining-na.webp)](assets/posts/col-er-5-na-refilling/deck-remaining-na.webp)

(The image is the 16 September version; in the final table of 7 October the intermediate values of the 2024 row differ — the first step is 133, not 200 — presumably a re-run. The table above uses the 7 October figures.)

Refill rates range from 9% to 63%, and the main reason is how many years can be compared: the 2025 NA can look back six years, the 2020 NA only at its own year. That is a difference in the amount of evidence, not in the algorithm.

**Classification of the remaining 25 papers** (target year 2025):

| Reason | Papers | Handling |
|:--|--:|:--|
| Single-author paper | 1 | Email match (where M4 came from) |
| A research centre of another hospital wrongly assigned to the university | 2 | Exclude from NA; fix the upstream authority record |
| The author appeared only once in six years | 6 | Unsolvable; no other information at all |
| Dual affiliation (joint work with a research institute) | 7 | A policy question; the client decides which department |
| No ID, no co-authors | 9 | None of the current methods work; a new method is needed |

**The second scenario: ESI highly cited authors.** The same program on a different data surface: the university's highly cited authors on the annual ESI list, those that the authority step could not match to the historical lists being NA, with units looked up in ten years of Web of Science papers. The 50 papers of 2024/09 → 39 with every author matched, 4 partially, 7 not in the database; the 80 of 2025/09 → 66 / 5 / 9. Using only the ESI project's own database instead of the general paper database, 2024 becomes 4 / 6 / 40 and 2025 becomes 29 / 6 / 45. Same algorithm; the refill rate depends on which data surface the evidence is looked for in — after this result, whenever I see a "refill rate" my first question is: compared against what.

**Code.** This line was built on its own branch in 148 commits (2025-09-12 to 11-03), squashed into one and merged on 28 October. It was the first thing in the desktop tool marked as a "stable sub-project", with its own GUI that can be packaged.

[![The refill tool's settings screen: mode, target year and look-back year, data month, two database sources, the NA list Excel; on the right the selectable strategies M1 to M4 and their run order, default M1 and M3](assets/posts/col-er-5-na-refilling/shot-tool-na-refilling.webp)](assets/posts/col-er-5-na-refilling/shot-tool-na-refilling.webp)

What it cost:

- All four kinds of testimony rely on "this person appears on some other paper". Someone who never has a second paper cannot be filled by any method — those are the 6.
- Walking back through years will give an old unit to someone who has since moved. The output records the year of the hit, but nobody went through the rows one by one.
- M2 is off by default out of concern about false matches, not because it was measured.

## Not yet verified

- **No accuracy figure.** On 3 September a few rows were sampled and confirmed by hand that "name similar and ResearcherID equal" had caught the right ones, but there was no tally; whether the refilled units are correct has not been checked row by row.
- The name fuzzy threshold of 0.97 was set directly; no sweep was done to see how hits and false matches move with it.
- Whether M1's "co-author overlap at least 1" or "at least 2" is better has no comparison figure.
- Eleven hours versus 0.48 hours are two experiments with different inputs and cannot be quoted as a multiple.

## What a senior engineer would ask

**Why not settle it with ORCID in one stroke?**
Because it is not there. Rows with an ID on both sides come down to 192 against 24,288; on most rows the ID column is empty. ID is second-rank evidence here (M3), not the mainstay.

**Doesn't co-author overlap pair up different people from the same lab?**
It does; that is M1's biggest risk, which is why M1 is anchored on the corresponding author and still requires a similar name; M2 drops that anchor, carries more risk, and is therefore off by default. The false-match rate was not measured — that is the first item under "not yet verified".

**Why walk back year by year instead of comparing all years at once and taking the most recent?**
The results are close, but running year by year leaves every year's intermediate result on record (that is where the table above comes from), and removing hits means each later year has less to compare. Comparing everything at once means handling the conflict of "the same person matched to different units in different years" yourself; year by year, the order absorbs that conflict.

**Why not let the program decide the 7 dual-affiliation papers?**
Because that is not a data problem. An author holding a department at the university and a post at a research institute at the same time — whom the report should count him for is the client's policy, and the program's verdict would not count.

**Why not ask an AI?**
There was nothing to ask at the time: for a name plus a unit, an AI has no external knowledge to judge by. AI entered this problem in May 2026, after the evidence changed — see the postscript.

## Postscript: May 2026, same problem, different evidence

The ESI list of January 2026 had 89 NA rows, and all four methods produced 0 successes — these people's co-authors and IDs were not in the historical data, and I wrote on the deck that this was "the limit of the existing algorithms". In May the evidence changed: instead of looking for co-authors, take the **address strings** from the author's own papers over the years, run a strict-to-loose ladder against the second-level unit mapping (exact → fuzzy 0.75), and hand the matched candidates to an AI whose prompt gives only the address and the candidates' codes, names and similarity, and requires it to **pick one of those codes only**, answer "none" if nothing fits, and "uncertain" if it cannot tell. Of 73 targets: 49 refilled automatically, 20 needing human judgement (multiple candidates), 4 where the second level could not be told apart; the AI was called only twice (after addresses were deduplicated into buckets). Taking the 73 rows and assuming the student assistants' manual answers were all correct, the algorithm alone got 15 right (21%), 11 wrong, 47 not found; with AI verification 46 right (63%), 19 wrong, 6 unknown, 2 no output.

The "AI may only choose among the candidates" in that prompt came five months before the same move on the school-name line (the October 2026 platform version in the postscript of the [second post](post:col-er-2-ladder)). The idea is the same: the AI does not generate an answer, it picks among candidates the algorithm has already filtered, so the range of its mistakes is bounded.

In November 2026 the body of M1 to M4 was gathered into one module of a shared library on the platform, and the two refill lines — address plus AI, and author binding without AI — sit side by side under the same category, each kept.

## Next

This post's "strict first, remove on hit, weaker evidence for the rest" was carried over to school names a month later and grew into the 20-stage ladder — that is the [second post](post:col-er-2-ladder). And every group comparison here was still a volume a single machine could finish; one more month on, the problem was 23.1 billion pairs, estimated at over two thousand days on one machine — that is the [sixth post](post:col-er-6-231-billion).
