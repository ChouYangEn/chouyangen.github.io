In early November a feature disappeared from the new platform's sidebar. It was still registered, still ran its daily validation, its history still opened, search still found it; it was simply no longer listed.

This post is about the order of steps when replacing a legacy system, and how the "state" of every step is written as a field in code rather than agreed verbally.

Background for those who have not read the rest. How the old system, the desktop matching tool and the research data platform relate is at the start of the series, in "[Ten years of legacy cannot be done in one](post:col-lm-1-inventory)". In short: the old system is that C# and VB bibliometrics program with no tests; the desktop matching tool is an authority-control desktop program I wrote in Python the year before; the research data platform (the new platform below) is an internal platform I started in July 2026, which took in the old system's report-figure computation in September and, from October, authority control and programs from the desktop matching tool. Authority control: mapping inconsistently written institution addresses onto standard codes. "[Eighty thousand Boolean expressions ported verbatim](post:col-lm-4-rule-core)" is about how the first-level authority-control core was ported verbatim, proven identical and sped up; this one steps back to look around it. By the end of October, "map an address to a first-level institution" had three coexisting implementations, and a fourth not yet written:

- The old system's VB/C#, in production, writing every period's output to the database.
- The desktop matching tool's tree route: the dictionary flattened into a tree table, leaves matched by substring plus Levenshtein tolerance; moved onto the new platform the same day as the verbatim version, because nobody knew yet which would win.
- The verbatim feature I had just moved onto the new platform, semantically identical to the old system.
- Not yet written: the general matching core the new platform wanted.

## The problem

The textbook strangler pattern puts a layer in front of the old system and routes traffic to the new one bit by bit. There is no traffic here: these are batch jobs a few people start a few times a period, and the risk is not load but which answer people will trust. Three answers side by side in the sidebar, and users trust whichever they click; and the tree route's tolerance pairs 93% of its extra hits with differently named institutions on the real dictionary (see the verbatim-port post), so it cannot count as a hit.

The other constraint is people. One person ran this line while a dozen other features were being moved. Every implementation has to be maintained, validated, and have someone able to say what state it is in.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Write the general version directly and replace everything at once | nothing to compare against: when the general version differs from the old system, you cannot tell a mistake from a difference generalisation was supposed to make |
| List everything side by side and let users choose | three answers, three sets of maintenance; none ever retires, because nobody has grounds to say which should go |
| Sequence the steps, give each a declared state, declare states in code | slow; for a while the same job has two or three entry points |

I took the third: verbatim first, core extracted, new version in parallel with tolerance demoted, old version unlisted but not deleted, dead ends frozen with written unfreeze conditions.

Not mine to decide: names were not changed (the old system's name stays in the three old verbatim features, the derived versions and the report-data features) on the business side's view, and findability relies on search aliases; at the report layer, "the old flow frozen and still runnable" was the business side's precondition for running in parallel; when anything is actually deleted had no schedule as of writing.

## What I did

### One: five steps, each with a date and evidence

[![Five dated steps: port verbatim → extract the core → new version in parallel → unlist the old without deleting → freeze with conditions; beside each, the evidence at the time](assets/posts/col-lm-6-strangler-order/ink-order.en.svg)](assets/posts/col-lm-6-strangler-order/ink-order.en.svg)

| Step | Date | What was done | Evidence |
|:--|:--|:--|:--|
| ① Port verbatim as a feature, to serve as the ruler | 10-22 | the old system's rule language and finder ported line for line into three features on the new platform (first level, country, second level); the tree route moved the same day | 128 automatic checks; 11 addresses as the tree route's oracle |
| ② Extract the core; the feature becomes an adapter | 10-28 | rule language and finder moved into a core package with zero platform dependencies, the verbatim feature kept only its wiring. Extracted before the new version appeared, because the new version was to use this core | re-proven at 19,999 of 20,000 |
| ③ New version in parallel, tolerance only in suggestions | 11-03 | the new version uses the rule core as primary judgement; the tree route's Levenshtein tolerance goes only into a "suggestions" bucket, never into "hits". Both visible in the sidebar, in two groups | 93.3% of the 2,069 extra tolerance groups were differently named institutions |
| ④ Unlist the old, do not delete | 11-09 | the three verbatim features set to unlisted (`listed=False`): gone from the sidebar, still registered, validation and cell-by-cell comparison still running, history still opens, search still finds them | 12-10 adds a "to be removed" list: a badge in sidebar, search and cards, dashed frames on workflow nodes. The list was marked in one pass by "do the handover decks use it", so it holds not only superseded old versions but also newer tools still in use |
| ⑤ Freeze, with conditions in the document | 11-02 | the tree route marked as frozen (`stage=frozen`), collected automatically into the sidebar's "frozen area" with its original location printed | three unfreeze conditions |

Step ⑤ is dated before ③ and ④, a day before the new version went live; it sits last because it closes a side branch, the tree route, not the main line from verbatim version to new version.

The verbatim version's purpose is to be the ruler for every later version: only against it can you tell whose problem a "difference" is. Demoting the tolerance follows from the comparison: it reconnects a misspelt dictionary term to addresses with the correct spelling, amplifying a dictionary error into a result, yet it also genuinely rescued a few addresses with typos; so its value is pointing at what the dictionary should fix, and its place is the suggestions bucket, for a person to read.

Unlisting and deletion are two separate acts, and the time between them is there for "someone is still using it" to surface. "To be removed" is only a mark: nothing is hidden, nothing is blocked, no feature's code is touched; actually removing it is a separate commit.

![In Ctrl+K search results, marked features carry a "to be removed" badge and can still be clicked](assets/posts/col-lm-6-strangler-order/ctrlk.webp)

*Marked features can still be found and clicked; the badge tells you their state before you press.*

The reason for the freeze can be stated: the tree table is a lossy intermediate form, the three boundaries collapse into one, and in a 20,000-row sample alone 80 hits were lost because of it; the tolerance mismatches 93%. But a freeze is a pause with conditions, any one of which means come back and look: the new version's suggestions bucket goes live and the tree semantics are wanted as a third comparison; the old system switches to maintaining the tree directly instead of flattening it from the term list; or the business side decides the tree-table route stays supported.

Taken together, whatever state a feature is in (listed in the menu or not, in development, internal trial, frozen, to be removed) is written in code: a field the feature declares, or a list on the platform; the screen is drawn from it, not from anyone's memory.

### Two: the report layer, same order

[![Status matrix of 15 reports × 6 stages; snapshot of 2026-10-20: two ESI reports complete in all six cells, two other ESI reports skipping the Python port, three WOS reports wired up to the fourth cell, the rest not started](assets/posts/col-lm-6-strangler-order/ink-report-stages.en.svg)](assets/posts/col-lm-6-strangler-order/ink-report-stages.en.svg)

I used the same method on the report pipeline, expressed as a table: one row per report (15), one column per stage (understand the flow → connect to the new flow → port to Python → wire into modules → confirm and hand over → confirm the numbers), the owner in the column header.

Two things are deliberate. First, dual track: the old flow is frozen and still runnable; the dates on the table are for "connecting the new technology", not for delivering reports, so delivery is not slowed by the new flow. Second, not every report has to walk every stage: the two highly-cited reports needed no Python port (the report author's program could be connected directly), so that cell is skipped, not empty. At the time: two ESI reports complete in all six cells; two highly-cited reports through internal testing, awaiting confirmation; three WOS reports at "wired into modules"; the rest not started. That table is the state on 20 October; how the report line then got to the switch-over of six workflows on 15 December is in [chapter three](post:col-lm-3-spec).

### Three: the verification table, not prettified

A later progress report divided the 22 features moved onto the platform from the desktop matching tool and the old system into four colours (first-level authority control among them), with the criterion in the header: "verified" means run on real data and compared with the old system or with human answers.

| State | Count | Examples (numbers are the project's own records) |
|:--|--:|:--|
| Verified | 3 | one-to-one mapping identical to last year's human answers on all 250; term intake judgement cell-identical to the desktop tool; table cleaning |
| Compared, needs fixing first | 5 | first level, full period 815,065 / 815,111, but the country column of the corresponding-author row is wrong (195 rows at first level); country code "NA" read as null; the database-reading second level 1,965 / 2,020, the difference being case sensitivity when comparing addresses; general matching blocked by 206 broken terms |
| Usable, not fully verified | 10 | correct on small data, lacking real data or a full period: flexible comparison (1.34 million pairs in 58.6 s), dictionary health check (one full period, 246 s), new-institution term generation (1 success in 6 runs, connection drops), author department-level refilling (37 of 76 groups agree with the human answers), and others |
| Not verified | 4 | automatic program checks only: table Q&A, department mapping table; the other two are retired old versions |

The whole table went into the external progress report, with "usable" kept apart from "verified".

## How far it is verified

- The verbatim version against the old system, 815,065 of 815,111; re-proven at 19,999 of 20,000 after the core was extracted, and the new version's comparison case is pinned at the same number.
- The old version's cell-by-cell comparison kept running after it was unlisted, so every later change to the new version (for example splitting outputs that exceed the Excel limit, with import files of 50,000 rows each) still had a ruler.
- The integration ran in six rounds, each with acceptance; the progress report says 23 outputs cell-identical before and after the move and 58 automatic checks all passing. That is the number on my deck at the time; I did not recount it while writing this.
- Not verified: for the five red features in the table, the causes were found and fixes scheduled; the full-period re-comparison after the fixes is a colleague's next task, and I did not have that result when writing this. For the frozen feature, none of the three unfreeze conditions had held as of writing, and nobody has gone back to it since (from 12-10 it is also on the "to be removed" list), so whether these unfreeze conditions are the right ones is not yet known. Whether anyone actually went back to the old report flow afterwards, under "still runnable", is not recorded in the decks.

## Costs and what is not done

- For over a month the same job had two or three entry points; users did ask "which one should I click".
- The validation of all four implementations has to be maintained; after the verbatim version was unlisted, its 128 checks and its parity comparison still run every day, pure cost.
- Names were not changed, and for a newcomer they are a layer of history to explain.
- Unlisted but not deleted, frozen but not deleted, is accumulating dead code; every such state carries an exit (the removal list, the unfreeze conditions), but actual deletion is not scheduled.

## Next

This series pauses here. Where the core went after extraction (five matching methods folded into one pipeline, three buckets, a human veto) is in "[Five matching flows folded into one pipeline](post:col-er-9-aca-core)" in the series "Are these two institution names the same?"; how the 180,000 "unmatched" addresses from a 15-second full-period run were fed back into the dictionary is "[Of 180,000 unmatched addresses, 72% are not in the dictionary](post:col-er-10-dictionary-gap)" in the same series.
