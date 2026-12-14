Between October and November 2026 the platform gained twenty-odd programs moved up from the legacy desktop tool and the in-house legacy system: authority matching, second-level back-filling, dictionary cleaning, report figures. The project lead's requirement for the move was one sentence: **behaviour identical to the letter**; "not one character may change" appears in the handover records more than once. And this project has no CI, no test framework, and most of the moving was done by AI agents.

This episode is about how, under those conditions, I know that "what was moved is the same as before": a comparison called golden parity, two standards, a rule that "every difference must have a reason", and a baseline that says "the number of checks may not drop".

## The problem

Moving programs has three properties that put the usual testing approaches out of reach:

- **What has to be tested is the whole program's output, not functions.** The old programs have no units to test; their "correct" is defined by an Excel file they produced.
- **"Right" means "the same as before", not "meets the spec".** There is no spec. There is last year's output, which people used and did not complain about.
- **Whoever moves the program will want the check to go green.** Not maliciously; it is the shortest path. When the comparison turns red, the quickest fix is to freeze the new result as the expectation. That road has to be closed.

The constraints are as before: one machine, no CI, and a few features that call an LLM (validation may not spend money or touch the network).

## Prehistory: Excel as the oracle

The idea predates the platform. On 2025-12-19, still working on the legacy desktop tool, I wrote an "Excel structure test": compare the Excel a program produced with the previous version's, sheet by sheet and cell by cell, counting which cells were rightly skipped and which were wrongly skipped, with row and column filters. One lesson came from that: **an old output is only a lower bound.** The old tool had a bug that dropped the last batch, so part of its historical output was itself wrong; using it as an oracle can only prove "I am no more wrong than it was".

The platform period turned this into an institution, and separated "the old output is right" from "the old output is what I ran last time".

## Options compared

**Write pytest unit tests.** There are no units. What has to be tested is "this input goes in, this output comes out", and the output is a table of thousands of rows.

**Compare Excel files by hand.** Done, through the first half of October. It is not repeatable, does not accumulate, and the next agent has no idea which cells the previous person compared.

**Give every feature a sample and an expected file, and let one script compare cell by cell.** This is what I chose. The crux is not the comparison itself, which is a few dozen lines of pandas, but **where the expected file comes from, how differences are handled, and who may change it**.

## The decision: two standards, one file, no tolerance

A decision of 2026-10-22 (golden parity) set the shape. Each feature's folder holds a `samples/parity.json`; one case is "this set of parameters plus these input files" against "this output compared with this expected file, on these columns, sorted by this". The validation script goes through the **local runner**, the same path the platform takes to start a run; outputs are located by the output keys the feature itself declares, never by guessing file names.

[![The shape of golden parity: one config file, two standards, one script comparing cell by cell, known differences with mandatory reasons, stand-ins for the scripted AI and the human review, and a baseline whose check count may not drop](assets/posts/col-dp-9-parity/ink-parity.en.svg)](assets/posts/col-dp-9-parity/ink-parity.en.svg)

**Two standards, written on the case, never mixed.**

- `faithful`: the expected file is **the original system's real output**, confirmed not to be polluted by a known bug. It proves "moved correctly". `--freeze` never overwrites it; the program has no way to write its own output as a faithful standard.
- `regression`: the expected file is **this feature's own output from some day**, frozen with `--freeze`. It proves only "unchanged since that day", not "right to begin with". The case's `source` field has to state the freeze date and why faithful was not possible: the original system cannot be run, the original output cannot be found, the original output was polluted by a bug, whichever it was.

This distinction is the most important sentence in the whole mechanism. There are many regression cases (23) and few faithful ones (9); the ratio does not look good, but lumping them together as "tests pass" would be the actual dishonesty.

**Everything as strings, cell by cell, no tolerance.** One differing cell is red, and it is named. For order independence, write a sort key in the case; to ignore a column, leave it out. There is no fuzzy comparison, because once there is a tolerance, someone will widen it.

**Known differences must have a reason.** Every `known_diff` entry needs `where` (which rows), `got` (what we produce) and `why` (why it differs), all three mandatory; and those rows **must really differ** on both sides. If one day they become equal, the script reports "deviation gone, go back and update the case", so that a stale exemption cannot linger. The representative case: the rule-based first-level authority match, with 20,000 addresses the legacy system really processed as the faithful standard, 19,999 identical, and the one difference being full-width spaces around a dictionary term on one side, written as one `known_diff` with a reason, not as "99.995%, close enough".

**Not applicable has to say why.** A feature with no offline path (one that must connect to a database) writes `not_applicable` with a reason and is listed in a separate column, rather than silently absent.

## Features that call an AI, and features that stop for a person

A few features must call an AI in their "② run", and parity cannot call a real model (it costs money, and the answers change). On 2026-11-04 the **scripted AI** was added: the case says "these names are the same institution, these are uncertain", and at run time a fake AI that answers from the script is plugged in. Not a line of the feature changes; what is swapped is the injected object, the same idea as `ctx`.

A few features stop at "③ human review" to wait for a person. On 2026-11-19 `human_check: {decision: skip}` was added: at the stop point every item is decided that way, and the run continues with the closing stamp. So a feature that stops can be compared along its whole line, not only up to the stop.

## The baseline: the check count may not drop

Parity guards "the output did not change". Another line guards "the validation itself was not tampered with". On 2026-11-09 an entry script, `validate_all.py`, was added: it runs every validation script in turn and prints a table; `--save` stores the result as JSON and `--baseline` compares with the last one. There are only two rules: **the number of checks may not drop, and green may not turn red.** A lower count means almost exactly one thing: someone deleted a check.

These two rules are the same thing as the hard rules in the work packages ([episode four](post:col-dp-4-ai-lanes)): "a red sample may not be frozen by yourself" and "the count may not drop". A rule written in a document is one thing; a script that catches it is another; both are needed.

## Consequences and costs

- **Parity only proves "unchanged".** Only faithful cases prove "right", and there are only 9 of them. For part of what was moved, all that can be said today is "the same as on that day in October".
- **Freezing needs a human judgement.** `--freeze` is pressed by a person, who has to confirm beforehand that that day's output can serve as a baseline. This step cannot be automated.
- **Oracles are hard to find.** The legacy system has to be runnable, have left an output, and be confirmed free of known bugs; only a handful of features meet all three.
- **A full run takes tens of minutes.** Each script has a 900-second limit; on a machine without CI that means "run it before merging" really is a wait.
- **The scripted AI does not test prompt quality.** It only tests the wiring; a prompt changed for the worse will not turn parity red.

## Numbers

- Static count on 2026-12-11: 27 `parity.json` files, 32 cases, 9 faithful and 23 regression.
- The first batch (2026-10-22): 9 cases, 8 regression and 1 faithful (the authority-term difference tables, 0 cells different from the legacy tool's real output).
- The representative faithful case: 20,000 addresses, 19,999 identical, 1 known difference (full-width spaces).
- 99 validation scripts (2026-12-11); the baseline mechanism dates from 2026-11-09, and the baseline saved that day had 67 scripts and 5,279 checks.
- Prehistory: the Excel structure test of 2025-12-19 (a commit in the legacy tool's repo).

## Not yet verified

- How many real regressions parity has caught, and how many were false alarms, has not been counted; I only have cases of "it went red this time, and this is what it turned out to be".
- "The faithful oracle is unpolluted" is a human judgement that nobody has double-checked.
- It has never run in CI. The whole mechanism assumes "the person merging remembers to run it", and that person is one person.
- There is no case with floating-point output yet; when one appears, "no tolerance" will have to be rethought.

## What a senior engineer would ask

**Why not pytest with a snapshot plugin?** That would work too; the few dozen lines of comparison are not the point. The point is that the two standards stay separate, that differences carry reasons, and that freezing cannot overwrite faithful; those are policies, not something a tool gives you. I chose to put the policies in fields of the config file and have the script check that the fields are filled.

**What if the old output itself has a bug?** Two routes: if it is certainly a bug and the new program fixes it, write a `known_diff` with the reason spelled out; if unsure, downgrade to the regression standard and write in `source` that "the original output is suspected to be affected by such-and-such". The third route, quietly editing the expected file, is not allowed.

**No tolerance; what about a row out of order?** Write a sort key in the case. An output for which no sort key can be written usually means the output itself has no well-defined identity, which is the feature's problem, not the comparison's.

**How is this different from CI?** In what triggers it. CI is a machine running on every push; here a person runs it before merging. The scripts and the baseline exist, and wiring them up is a day's work; it is not done because that machine has no CI runner and because, for now, the only person merging is me. A known gap, not a design.

**What happens on Linux?** The full suite ran once in a Linux sandbox in December: 75 green out of 98, and the 23 red were all environmental (database driver, colleagues' repos not cloned, a real database required). Parity itself does not depend on Windows; what went red was the things around it.

## Where the series stands

The four episodes of the second round have filled in the lower layers: [The life of a job](post:col-dp-5-job-platform), [The two write paths](post:col-dp-7-write-paths), [Human review is a page of the platform](post:col-dp-8-human-check), and this one. Put together, the main thread is still one sentence: one person defines the platform's boundaries so that a colleague's repo goes live on pull, and every one of those boundaries has a script guarding it.
