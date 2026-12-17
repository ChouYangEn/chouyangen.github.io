Between October and November 2026, the platform gained twenty-odd programs moved over from the old desktop tool and the institution's legacy system: authority matching (mapping inconsistently written institution names onto standard codes), secondary-unit refilling, dictionary cleaning, report data. My requirement for the move was one sentence: behaviour identical to the character; I wrote "not one character may change" into the handoff records more than once. The project has no CI and no test framework, and most of the moving was done by AI agents.

This post is about how, under those conditions, I know that what was moved is the same as before: a comparison called golden parity, two standards, a rule that every difference needs a reason, and a baseline under which the number of validation checks may not drop.

Background for anyone who has not read the earlier posts: this is the internal platform I built as a research assistant in a lab at National Taiwan University, on one machine with no CI, much of the code written by AI coding agents and the rules and acceptance mine. The earlier posts covered the platform's layers; this one covers how moved-in code is verified.

## The problem

Moving programs has three properties that put ordinary testing out of reach:

- What is tested is a whole program's output, not a function. The old programs have no units to test; their "correct" is defined by an Excel file they produced.
- "Right" means "the same as before". There is no specification; there is last year's output, which people used and nobody complained about.
- The person moving the code wants the check to go green. Not out of malice, but as the shortest path: when a comparison turns red, the quickest fix is to freeze the new result as the expectation. That road has to be closed.

The constraints as usual: one machine, no CI, and a few features that call an LLM, so the check may cost no money and touch no network.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| pytest unit tests | There are no units; the test is "this input in, this output out", and the output is a table of thousands of rows |
| Compare the Excel by hand | How the first half of October went; not repeatable, not cumulative, and the next agent does not know which cells the last person compared |
| One sample and expected file per feature, one script comparing cell by cell | Someone has to find the expected file and judge whether it can be a baseline; a full run takes tens of minutes |

I took the third. The comparison itself is a few dozen lines of pandas and not the point; what I set is where the expected file comes from, how differences are handled, and who may change it.

"Compare against the old output cell by cell" was not new this time. In December 2025, still working on the old desktop tool, I wrote an Excel structure test: compare a program's output workbook with the previous version's sheet by sheet and cell by cell, counting which cells were rightly skipped and which were skipped but should not have been. One thing was learned then: the old output is only a lower bound. The old tool had a bug that dropped the trailing batch, so part of its historical output was itself wrong, and using it as an oracle proves only "I am no more wrong than it was". The platform turned this into an institution, and separated "the old output is right" from "the old output is my own last run".

The division of labour: "not one character" is the requirement I set, and `--freeze` is pressed by me; the cases and the moving were mostly done by agents; outside my scope is which old outputs still exist and whether the original system still runs, which depend on what colleagues kept.

## What I did

### One: two standards, one file, no tolerance

Every feature's folder holds a `samples/parity.json`. A case is "these parameters and these input files" against "this output compared with this expected file, on these columns, in this sort order". The validation script goes through the local runner, the same path the platform uses to start a run; the output is found by the output key the feature declares, never by guessing a file name.

[![The shape of golden parity: one config file, two standards, one script comparing cell by cell, known differences with mandatory reasons, stand-ins for the scripted AI and the human review, and a baseline whose check count may not drop](assets/posts/col-dp-9-parity/ink-parity.en.svg)](assets/posts/col-dp-9-parity/ink-parity.en.svg)

Two standards are written on the case and never mixed. `faithful`: the expected file is the original system's real output, confirmed free of known bugs, and it proves "moved correctly"; `--freeze` never overwrites it, so the program has no way to write its own output in as a faithful standard. `regression`: the expected file is this feature's own output on some day, frozen with `--freeze`, and it proves only "unchanged since that day"; the case's `source` field must give the freeze date and why faithful was impossible: the original system does not run, the original output cannot be found, the original output was polluted by a bug, each must be written down. Regression cases are many and faithful cases few, and the ratio is not pretty, so the two are listed apart and reported apart.

Everything is compared as strings, cell by cell, with no tolerance. One differing cell is red, and the cell is named. For order-independence, write a sort key in the case; to ignore a column, drop it. No fuzzy matching, because once there is a tolerance someone will widen it.

A known difference must have a reason. Every `known_diff` needs `where` (which rows), `got` (what we produce) and `why` (why it differs), all three mandatory; and those rows must really differ on both sides. If one day they become equal, the script reports "deviation vanished, update the case", so a stale exemption cannot linger. When the old output itself has a bug there are only two roads: if it is certainly a bug and the new program fixed it, write a `known_diff`; if uncertain, downgrade to the regression standard. The forbidden third road is quietly editing the expected file.

A feature with no offline path (one that must connect to a database) is written as `not_applicable` with a reason, listed in a separate column rather than silently absent.

### Two: features that call AI, and features that stop for a person

A few features must call AI in their ② run step, and parity cannot call a real model: it costs money and the answers change. In early November a scripted AI was added: the case says "these names are the same institution, these are uncertain", and at run time a fake AI that answers from the script is plugged in. Not a line of the feature changes; what changes is the injected object, the same idea as `ctx`.

A few features stop at ③ human review and wait. In mid-November `human_check: {decision: skip}` was added: at the stop, every item is decided per that decision, and the run continues with the finishing stamp. So a feature that stops is still compared along its whole line, not only up to the stop.

### Three: the baseline, where the check count may not drop

Parity guards "the output has not changed"; a second line guards "the checks themselves were not tampered with". In early November an entry script, `validate_all.py`, was added: it runs every validation script in turn and prints a table, `--save` stores the result as JSON, `--baseline` compares with the last one. Two rules only: the check count may not drop, and green may not turn red. A dropped count almost always means one thing: someone deleted a check.

These two rules are the same thing as the hard rules in the work packages (covered in [one person, many agents](post:col-dp-4-ai-lanes)): "do not freeze a red sample yourself", "the count may not drop". With the two rules only in a document, an agent may still delete a check; a script that catches it is what holds.

## How far it is verified

- Counted directly on 2026-12-11: 27 `parity.json` files, 32 cases, 9 faithful and 23 regression. So only 9 cases can show "as correct as the old system"; the other 23 can only show "no worse than the day it was frozen". The first batch, on the day of the decision in late October, had 9 cases, 8 regression and 1 faithful: the authority-word difference table, with 0 cells differing from the old tool's real output.
- The representative faithful case: first-level authority rule matching, with 20,000 addresses the old system really processed as the standard, 19,999 identical, and the 1 difference a full-width space in one dictionary term, written as a `known_diff` with a reason, not "99.995% counts as passed".
- The baseline saved that day was 67 scripts and 5,279 checks; by December there are 99 validation scripts.
- In December the full suite ran once in a Linux sandbox: of 98 scripts, 75 green and 23 red, all 23 environmental (database driver, colleagues' repos not cloned, a real database required). Parity itself does not depend on Windows; what went red was around it.
- Not verified: how many real regressions parity has caught and how many false alarms it raised, no statistic, only single cases of "this went red and this is what it was"; "the faithful oracle is unpolluted" is a human judgement that no second person has reviewed; it has never run in CI, and the whole mechanism assumes someone remembers to run it before merging, and no machine remembers for them; there is no floating-point output case yet, and when one appears the "no tolerance" rule will need rethinking.

## Costs and what is not done

- Parity proves only "unchanged". Only faithful cases prove "right", and there are 9; for part of the moved code, all that can be said today is "the same as that day in October".
- Freezing takes a human judgement. `--freeze` is pressed by a person who must first confirm that day's output can serve as a baseline; the step cannot be automated.
- Oracles are hard to find. The old system must run, its output must have been kept, and it must be confirmed free of known bugs; only a handful of features meet all three.
- A full run takes tens of minutes, with a 900-second cap per script; "run once before merging" is a real wait.
- The scripted AI does not test prompt quality, only the wiring; a broken question does not turn parity red.
- No CI. That machine has no CI runner, so whether it runs before a merge rests on rules and discipline; I estimate connecting it at a day's work and have not done it, which is a gap.

## The series so far

The four later posts filled in the lower layers: [the life of a job](post:col-dp-5-job-platform), [two write paths](post:col-dp-7-write-paths), [human review is a page of the platform](post:col-dp-8-human-check), and this one. Where the migrated features stand: reporting to colleagues in mid-November, the 22 of them sorted into 3 verified, 5 fix first, 10 usable but unverified and 4 not verified, with the categories defined in [acceptance is not a green run](post:acceptance-is-not-green). Colleagues' repos are connected; after that November table, on 15 December the report-output segment of the six report workflows was also switched to the versions the colleagues declare themselves, with 0 cells different in the old-versus-new comparison and the old implementation only marked "to be removed" (the story is in [the post on the platform and colleagues' repos](post:col-dp-3-plugin-sdk)). I set the platform's boundaries and each boundary has a script guarding it; what is not yet guarded is listed under "not verified" in each post.
