A batch of authors from National Taiwan University in the paper data were known only as "National Taiwan University": the college or department level was blank, and the data called it NA. 3,548 rows, 648 papers. The annual report counts down to departments, so those rows needed their second-level unit filled in. The only clues were the author's name, an occasional ResearcherID or ORCID (an identifier for a researcher in bibliographic databases), the other authors on the same paper, and an email on a few rows.

I first reproduced the usual approach: fuzzy-match each NA author's name against every author row with a known unit. 3,549 rows against 259,417 rows took eleven hours, and a similar name is not the same person in that unit. This post is about the route taken afterwards: write down "who may vouch for whom" as set conditions, turn each kind of testimony into a candidate, bind, verify trio, and run from the target year backwards one year at a time.

Background first. This is another problem on the authority-control line: the [previous post](post:col-er-4-patent-bucketing) asked whether two strings look alike, this one asks whether this is the same person and which unit he is in, and string similarity is only one of the signals. The program lives in the desktop tool, built in September and October 2025; the numbers come from the progress decks and the commit log. Every author, unit and paper ID is made up.

## The problem

Terms first. NA paper: every author from the university on this paper is known only at school level. Partially non-NA paper: on the same paper some authors have a department and some do not. Fully non-NA paper: every author from the university has a department.

What needs refilling are the authors on NA papers, and the evidence comes from non-NA papers: if the target author appears on another non-NA paper and has a department there, the department is copied over. One trap was found here: when the target author appears on a partially non-NA paper but has no department there either, the early version wrote the blank back as an answer. The condition became "the target author must himself have a department on the evidence paper".

Data volume, 2015 to 2025: NA is 3,548 rows and 648 papers; non-NA is 316,292 rows, 236,499 of them from the university. The ID columns are mostly empty, and rows with a ResearcherID or ORCID on both sides come down to 192 against 24,288, so name plus co-authors is the only signal that exists everywhere.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Reproduce the existing approach: fuzzy-match every row | Eleven hours; "has matching information" is still some distance from "can be refilled" |
| Compare distinct author names only | An estimated 15 to 300× faster, but the result has to be mapped back onto the original paper rows, and there was no tool for that |
| Compare only rows with no empty fields | 8.17 seconds became 0.23, but rows skipped for lack of data and rows that genuinely did not match could no longer be told apart |
| Co-author groups | 382 against 61,035 groups in about 0.48 hours; the testimony conditions are mine to design |

Training an author-disambiguation model was not pursued: no labelled set, and the question is not "are these two rows the same person" but "which unit did this person belong to in this year". I took the groups.

Not mine: which rows count as NA and that the report counts down to departments are business requirements; which department a dual-affiliation author is counted for is the client's policy; which database the evidence is looked up in is specified by the requester. Mine were the four kinds of testimony, their order, the thresholds, walking back through years, and how the remainder is classified.

## What I did

### One: write "who may vouch for whom" as four kinds of testimony

Two people with similar names may be the same person or two people sharing a surname. But if the corresponding author of an NA paper has a name similar to an author on a non-NA paper, and the two papers share at least one or two further co-authors, the probability that it is the same person goes up a great deal; the same group publishing together is stronger evidence than a name. That is M1.

- M2: not limited to the corresponding author; any NA author appearing together with at least three co-authors. Looser than M1, off by default.
- M3: equal ResearcherID or ORCID, plus a name that is identical, close, or consistent with the abbreviation rules, name fuzzy threshold 0.97.
- M4: equal email plus name fuzzy 0.97. Added later, specifically for single-author papers with no co-authors to vouch.

The default order is M1, M3, M4: strict first, loose later. The four methods differ in only three places: how rows that might be the same person are picked out, the candidates; how they are scored and which unit is copied, the bind; and what condition confirms it, the verify. In the code each strategy is those three pieces kept apart, assembled by a factory from a name; M4 could be added within a day because of this shape.

[![The NA refill flow: inputs are the NA list, per-year paper-author tables and the second-level unit mapping; the year loop runs from the target year backwards, each year trying M1, M2, M3, M4 in order, each strategy a candidate, bind, verify trio; a hit refills and removes the row, a miss is passed on; outputs are the refilled list, per-year per-method statistics, and the remainder for people](assets/posts/col-er-5-na-refilling/ink-na-refilling-flow.en.svg)](assets/posts/col-er-5-na-refilling/ink-na-refilling-flow.en.svg)

### Two: group against group, from the target year backwards one year at a time

The eleven hours went into row against row: every NA author row compared by name against every non-NA author row. With groups, a paper's authors are one set and the comparison is set against set, measured by Jaccard. There are an order of magnitude fewer sets than rows, and the overlap itself is the evidence M1 wants.

Years are not matched all at once either: the NA list goes against the target year's non-NA first, hits are removed, and the remainder goes against the previous year, then the one before. Each year's non-NA is only a few thousand papers, and after each round there is less left; people change units, a recent testimony is more credible than one from five years ago, and the year of the hit is recorded in the output.

[![The flow diagram from the deck at the time: the NA list first runs refill against the target year's non-NA, method one falling through to method two, successes going to the matched items, failures moving one year back, all the way to the earliest year, and the final failures going to people or external data](assets/posts/col-er-5-na-refilling/deck-year-loop.webp)](assets/posts/col-er-5-na-refilling/deck-year-loop.webp)

### Three: what remains goes to people, classified first

Rows still left after the run are sorted first: single author, wrong authority assignment, appeared only once in five years, dual affiliation, no ID and no co-authors. Some an algorithm can cover, some are upstream data to fix, some are policy questions, some are unsolvable. Classifying tells people which ones are worth their time.

[![The refill tool's settings screen: mode, target year and look-back year, data month, two database sources, the NA list Excel; on the right the selectable strategies M1 to M4 and their run order, default M1 and M3](assets/posts/col-er-5-na-refilling/shot-tool-na-refilling.webp)](assets/posts/col-er-5-na-refilling/shot-tool-na-refilling.webp)

## How far it is verified

Time: reproducing the existing approach took 39,734 seconds, about eleven hours; co-author groups about 0.48 hours. The two runs had different inputs, so the honest statement is "from a day to half an hour", not a multiple. After the merge-and-refill module's data structures were rewritten, its compare and refill stages went from 12.53 and 36,932 seconds to 7.22 and 18.20.

[![Before-and-after of the desktop tool's two-stage execution times: before the change the refill stage shows values such as 1432, 6828, 23618 and 36932 seconds; after it everything is under 20 seconds](assets/posts/col-er-5-na-refilling/deck-exec-times.webp)](assets/posts/col-er-5-na-refilling/deck-exec-times.webp)

Refill rate: each target year's NA list was run once, comparing all the way back to 2020.

| Target year | Initial NA papers | Initial non-NA papers | Remaining NA | Refill rate |
|:--|--:|--:|--:|--:|
| 2025 | 44 | 1,695 | 25 | 43.18% |
| 2024 | 221 | 6,545 | 102 | 53.85% |
| 2023 | 260 | 6,388 | 97 | 62.69% |
| 2022 | 99 | 7,020 | 84 | 15.15% |
| 2021 | 121 | 6,669 | 91 | 24.79% |
| 2020 | 88 | 6,258 | 80 | 9.09% |

[![The per-year per-method remaining-NA table from the deck: target year 2025 goes from 44 down to 25 through M1 and M3 year by year, target year 2024 from 221 down to 102](assets/posts/col-er-5-na-refilling/deck-remaining-na.webp)](assets/posts/col-er-5-na-refilling/deck-remaining-na.webp)

The trajectory of the 2025 row: against 2025 non-NA, 44 to 43 after M1 and 41 after M3; against 2024, 37 to 31; against 2023, 29 to 28; against 2022, 26 to 25; no change afterwards. Refill rates range from 9% to 63%, and the main reason is how many years can be compared: the 2025 NA can look back six years, the 2020 NA only at its own year. The image is the mid-September version; the intermediate values of the 2024 row differ in the final table, and the table above uses the final one.

Classification of the remaining 25 papers, target year 2025:

| Reason | Papers | Handling |
|:--|--:|:--|
| Single-author paper | 1 | Email match (where M4 came from) |
| A research centre of another hospital wrongly assigned to the university | 2 | Exclude from NA; fix the upstream authority record |
| The author appeared only once in six years | 6 | Unsolvable; no other information at all |
| Dual affiliation (joint work with a research institute) | 7 | A policy question; the client decides |
| No ID, no co-authors | 9 | None of the current methods work |

The second scenario is ESI highly cited authors (the per-field highly cited lists published from an international citation database): the same program on a different data surface, looking up units in ten years of Web of Science papers. The two years' lists had 50 and 80 papers; 39 and 66 had every author matched, 4 and 5 partially, 7 and 9 were not in the database. Using only the ESI project's own database, the figures become 4 / 6 / 40 and 29 / 6 / 45. Same algorithm; the refill rate depends on which data surface the evidence is looked for in.

Not verified:

- No accuracy figure for this version. A few rows were sampled and confirmed by hand that "name similar and ResearcherID equal" caught the right ones, but there was no tally; whether the refilled units are correct has not been checked row by row.
- The 0.97 threshold was set directly and never swept; whether M1's overlap of 1 or 2 is better has no comparison figure.
- M2 is off by default out of concern about false matches, not because it was measured.

A year later there was one rough estimate, one of the few figures in this series with reference answers to compare against. In May 2026 an ESI list had 89 NA rows and all four methods produced 0 successes; these people's co-authors and IDs were not in the historical data. I changed the evidence: take the address strings from the author's own papers over the years, run a strict-to-loose ladder against the second-level unit mapping, and hand the matched candidates to an AI whose prompt gives only the address and the candidates' codes, names and similarity, and which may pick one of those codes only, answer "none" if nothing fits, and "uncertain" if it cannot tell.

Of 73 targets, 49 were refilled automatically, 20 needed a human verdict, 4 could not be told apart at the second level, and the AI was called only twice. Taking the student assistants' manual answers as the reference, the algorithm alone got 15 right, and with AI verification 46, 63%. The sample is only 73 rows and assumes the assistants were always right, so it can only stand as a rough estimate, not as the accuracy of the method.

## Costs and what is not done

- All four kinds of testimony rely on "this person appears on some other paper". Someone who never has a second paper cannot be filled by any method; those are the 6.
- Walking back through years gives an old unit to someone who has since moved. The output records the year of the hit, but nobody went through the rows one by one.
- Co-author overlap can pair up different people from the same lab. M1 is anchored on the corresponding author and still requires a similar name; M2 drops that anchor, so it is off by default; the false-match rate was not measured.
- The 7 dual-affiliation papers are the client's policy, and the program's verdict would not count.
- No AI was asked at the time: for a name plus a unit, an AI has no external knowledge to judge by; a year later it could be asked because the evidence had become addresses.
- "The AI may only choose among the candidates" was later used on the school-name line too; the body of M1 to M4 was later gathered into a shared library on the platform, with the two refill lines side by side.

## Next

This post's "strict first, remove on hit, weaker evidence for the rest" was carried over to school names a month later and grew into the 20-stage ladder, the [next post](post:col-er-2-ladder).
