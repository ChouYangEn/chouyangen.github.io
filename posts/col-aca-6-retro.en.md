The previous four episodes each told one line. This one puts them on a single table to see where the trade-offs of then and the trade-offs of now differ; then a few things that only show when the four lines sit side by side; finally the open problems. There is no new evidence here; every claim had its location in the earlier episodes.

## Timeline

[![Timeline of ACA from 2025-06 to 2026-10, axis not to scale with the second half of 2025 taking 60% of the width: 2025-06-17 project start with the events folder already present; 07-10 the home-made SingletonEventManager; 07-11 the virtual-scrolling Treeview trial; 07-24 FSM trials wired into the main window and column ticks moved onto events; 08-05 the first rule tree, 08-07 rebuilt as a Composite with an iterator framework; 08-20 to 26 the Command automation framework; 09-01 the event manager extracted into a package; 10-29 automation wired into ACA with the note to reconsider an easier method; 11-03 the PRIS constraint tree joined into the rule tree; 2026-04-22 to 05-04 twelve clean-up stages of the rule tree and the strangler_pattern branch; 06-18 to 24 Treeview analysis, rewrite and extraction as infinity-treeview; 06-29 SDK bumped to 0.9.1; 10-13 the last merge, 707 commits in all.](assets/columns/aca/timeline.en.svg)](assets/columns/aca/timeline.en.svg)

All four lines were born in July and August 2025, within two months. The reworking happened in April to June 2026, also within two months. In the half year between, the program grew features and the architecture did not move.

## The table

| Line | Chosen then | Reason then (where recorded) | Cost seen now | What I would do now | What to keep |
|:--|:--|:--|:--|:--|:--|
| [FSM plus event bus](post:col-aca-2-fsm-bus) | three-state machine builds a section's content; home-made bus for notification; button rules in one Proxy; results returned by injected callback | "Beautiful. Learnable"; the table widget need not know the buttons | transitions fail silently; four event classes differing only by name, eight unused, one unused delayed-event system; finding listeners needs grep; an `isinstance` still decides state in the same file | the main window as composition root; section state is one enum plus one callback; button rules are one dict; the bus kept for the two places that truly cross a boundary | that Proxy (it is a Mediator); "one place that emits the event"; the boundary between table widget and buttons |
| [Command automation](post:col-aca-3-command) | JSON scripts; Command plus Factory plus Service Locator; a runner polling with `app.after`; async via subprocesses | scripts can be stored and replayed; each command parses its own parameters | not one ACA window registered, the framework "works, not plugged in"; a three-second wait spawns two processes; private state reached into; demo code in production modules; tied to Win32 | extract a service layer first and let scripts call functions; for screen driving keep JSON and naming, drop processes, give the runner `wait_until`; name widgets on day one | JSON as data; `from_config` owned by each command; start the listener before clicking; stop on failure |
| [Rule tree](post:col-aca-4-rule-tree) | Composite plus Strategy plus injected Context; external executor walks post-order; constraint tree wrapped as a leaf by an Adapter; N by M in batches on a ProcessPool | rules nest freely, every node shows its result, screen components map one-to-one, the constraint tree needs no conversion | `iterrows` objectifies the whole table; every pair rebuilds contexts and walks the whole tree, short-circuit lost; stateful nodes so the whole tree is pickled per batch; results detour through CSV; performance suspected in the wrong place; two result shapes held by a shim | keep JSON and editor; compile rules to matrix operations, constraint tree only over candidates; stateless nodes with a separate trace for drawing; short-circuit back | the JSON format; the rule editor; the decision "traversal lives outside the nodes"; the Adapter wrapping the constraint tree |
| [Table widget](post:col-aca-5-treeview) | virtual scrolling; three mixins; a linked list for column order; `df` returns the reference | "I LIKE IT"; features add and remove; least code | eleven bugs, three structural; the linked list redundant and `gc.collect()` per operation; business logic in a generic widget; memory responsibility pushed to the caller | already done: Facade plus Model/View plus hooks plus plugins, a pure function, twelve headless tests, extracted as a package, compatibility shim | the virtual-scrolling core; the paired `[EDIT]` merge domain logic; the header-checkbox interface |

## What only shows with the four lines side by side

**Framework before product.** `hyper_framework/` is a quarter of the lines under `src/`, the events folder existed on day one, and the automation framework was finished before it touched a screen. The unused parts make a list: `DelayEventBusManager`, `GenericFactory`, `ObjectPool`, `SingletonObjectsPool`, `AuthManager`, eight `On?TableCheckboxSelected` event classes, two unregistered commands, one empty-shell command. They caused no bugs; what they cause is that everyone reading the code must first decide "is this in use". [Why design patterns matter](post:col-dpp-5-practice), episode 5, describes what over-design looks like; this is one of its shapes: money paid for "we might need it", and the need never came.

**"It connects" and "it is connected" are two different things.** Every part of the automation framework runs and the demo windows in the test scripts can be driven, but ACA's buttons have no names. Framework completeness 100%, usefulness to the product 0%. I marked that gap STOP in a commit message myself and then left it for a year.

**Performance intuition in the wrong place.** In the rule tree I wrote a doubt beside "flatten parameters while building the tree", a line that runs once; what every pair really pays (`iterrows`, context rebuilding, pickling the whole tree) I did not mark. Neither side was measured. The lesson of this line: without measurement, the place an intuition marks and the place that is actually expensive are often not the same.

**What broke was not the pattern but the stacking.** The trouble with three mixins is not mixins but three layers changing the same methods; the trouble with the event bus is not the bus but using it for calls inside a single window. Each pattern on its own was a correct use; stacked together, who is responsible for what went blurry.

**The real return came outside the project.** Three public packages grew out of ACA: the event bus and logger became [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK), the string-matching strategies and the rule tree's base classes became [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit), the table widget became [infinity-treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview). Each extraction forced documentation and tests, and each left the project-specific parts behind in a shim on ACA's side. Would it have been better to write them as packages from the start? I do not think so: without ACA as a real user I would not have known what to extract.

**The reworking used the same move.** The rule-tree clean-up branch is called `strangler_pattern`; the table rewrite kept old call sites alive with a compatibility shim: let the new thing grow alongside, then cut over one line at a time. The cost of that move is "old names live longer than planned", and both lines still carry the evidence.

## Estimated and actual

[![Bar chart of ACA commits per month, 2025-06 to 2026-10, in two periods: growing features in the second half of 2025, reworking in the first half of 2026; the first commit made with a coding agent in 2026-03 is marked.](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)

The progress decks hold three estimates, each of which can be held against the git history:

| When | What was estimated | Estimate | Actual |
|:--|:--|:--|:--|
| 2025-06-03 | porting the C# logic of the existing in-house system to Python | 4 to 6 months (parallelism excluded) | never done: the route changed to "rewrite in Python, use the database as the medium", next row |
| 2025-06-03 | rewriting in Python (parallelism and advanced set filtering excluded) | 1 to 3 months | 06-17 first commit → 07-21 the new main window wired to the home-made widgets and the old window frame, 07-25 "Successfully Rebuild Entire Workflow In New App Window": a workflow that runs end to end in five weeks. But "runs end to end" only; the rule tree was rebuilt on 08-07 and the constraint tree hung on 11-03 |
| 2025-06-03 | a Python parallel-computing structure ("to solve Python's memory handling") | 2 weeks to 2 months | 07-09 multiprocess matching on the screen side first (commit "add multiprocess compare feature with progress bar"); the progress board of 07-08 notes module D "parallel computation has problems"; the engine's own `ProcessPoolExecutor` and batching only arrived on 11-06. Four months from first attempt to the engine |
| 2025-07-22 | time left before the integration experiment with the existing system | 15 to 25.5 days | the constraint tree hung into the rule tree on 11-03, three and a half months later. In between came the automation framework (08-20 to 26) and a whole stretch of performance experiments (08-12 to 18), none of which were in the scope of the 22 July estimate |
| 2026-04-14 | splitting ACA cleanly and extracting reusable packages (the 51-item inventory) | days per item with a risk multiplier (the deck gives no total) | 04-22 first `[stage1]` → 05-18 `strangler_pattern` merged into `dev`, five weeks; on the package side 04-07 first wheel → 06-29 framework 0.9.1, twelve weeks |

Two observations. First, what was underestimated was not the work but **the scope growing**: each estimate was not far off for the scope it covered, and the scope changed before the next estimate (C# port → own rewrite; integration experiment → automation and performance first). Second, the 2026 estimate was the most accurate because an inventory came first: 51 items, each with a description, a priority and a risk multiplier, and the work committed as `[stageN]` pieces that map back to it. The 2025 estimates had no inventory, only a number.

## What each of the seventeen stages extracted

The inventory of 2026-04-14 has 51 rows at five levels, SUPER / HIGH / MEDIUM / LOW / 0need; the SUPER level is `path_manager`, `EntireCompareTree` (self-assessed as "a God Package, too much inside"), `cleaning_module`, `stras.py`, `school_name_ac_table_gen`, `processors_strategies`, `multi_condition_clean`. Two dependency graphs sort the 51 into five colours, architecture / tool / module / project / requirement:

[![Dependency graph from the 2026-04-14 deck: nodes in five colours, architecture, tool, module, project, requirement, with arrows showing who depends on whom; internal project and module names only.](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)

The 51 items did not become 51 stages one to one. The repository has 31 commits titled `[stageN]`, numbered up to 17:

| Stage | Date | What was done | Inventory items |
|:--|:--|:--|:--|
| 1 to 8 | 04-22 to 04-27 | "try clean up nasty `EntireCompareTree` in `lib`", eight times | SUPER: `EntireCompareTree`, `multi_condition_clean` |
| 9 | 04-29 | same, plus a backup of the data of the first-level address-matching tool | same, plus the data of `school_name_ac_table_gen` |
| 10-1 to 10-4 | 05-04 | the GUI logger replaced by the framework's; the old `monitor.logger`, `monitor.logging`, `monitor.timer` removed "because the framework already has this" | HIGH: `logging`; matches `message_logger` in framework 0.3.x to 0.6.x |
| 11 | 04-30 and 05-04 (the number was used twice) | remove unneeded files, re-check imports; re-point to the correct `Node` | the tail of `EntireCompareTree`; `Node` now comes from isd_str_sdk |
| 12 | 04-30 and 05-04 (also twice) | the old `SingletonMetaclass` replaced by the framework's; last clean-up of `EntireCompareTree` | the framework's `base`; SUPER wrap-up |
| 13 | 05-05 | "try clean up nasty `RefillingNAProj`" | HIGH: one of the three refilling test projects |
| 14, 15-1, 15-2, 16 | 05-06 | "Old Exp Fix", four times | old experiments in MEDIUM / LOW |
| 17-1 to 17-7 | 05-08 to 05-13 | `ThesisNAProblem` cleaned five times, its core library upgraded, the whole project extracted | HIGH: the other refilling project; finally 05-13 `b9f45e9` "ARCHIVED: clean up old projects" |

Held against the inventory: of the seven SUPER items, four, `cleaning_module`, `processors_strategies`, `stras.py` and `path_manager`, **appear in no `[stage]`**. They took the other road and became the content of isd_str_sdk (version 0.3.3 on 04-27) and isd_py_framework_sdk (version 0.0.1 on 04-07); on ACA's side only the imports were redirected. So "seventeen stages" is "how what stayed inside ACA was cleaned", not "how the 51 items were done"; the other half is in the commits of the packages.

## What was handed to the agent and what I did myself

[Episode 1](post:col-aca-1-why) said that from 2026 the commits start to involve a coding agent. Counted with `git log --grep="Co-Authored-By: Claude"`, there are 14 on `dev`; in order:

| Date | Commit | What | Who decided, who executed |
|:--|:--|:--|:--|
| 2026-03-12 | `18a1e6c`, `0b3945d` | "try build new IN-STRATEGY with agent" (the message says agent, no co-author line) | first try |
| 06-18 | `115bb8c` | one `agent.md` per module (no co-author line; I committed it) | asked by me, written by the agent |
| 06-22 | `a9e6caa`, `df675da` | the layered `InfinityTable`; the main window switched over, `DoublyLinkedList` decoupled | scope and boundary set by me, analysis and rewrite by the agent, acceptance by me |
| 06-24 | `a7ad372`, `afeaec8` | switch to the external wheel, compat layer moved into `src/` | same |
| 06-25 | `584b4df` | LLM facades migrated to ntu_easy_llm 0.3.0 adapters | same |
| 06-26, 06-29 | `f0a2435`, `26be7e2` | framework 0.9.0 → 0.9.1 ("event-dispatch hardening verified safe") | the line-by-line verification of the upgrade (the analysis mentioned in episode 2) by the agent |
| 06-29 | `0a0cb5e` | numpy 2.4.x downgraded to 1.26.4 | dependency fix |
| 10-13 | `8acaba0` … `72d70b3` (6) | AI model and consensus selectors in the GUI of the one-to-one matching tool, isd_str_sdk 0.4.3 → 0.4.6, PyInstaller specs of the three executables under version control | same |

Against the previous section: **not one of the 31 `[stage]` commits carries an agent co-author line.** The April to May "split the God Package" was done by hand, piece by piece; only from June was work with a clear boundary and a test-based acceptance ("analyse one widget, rewrite it according to the analysis, migrate an SDK version and verify line by line") handed out. The dividing line: can "what done looks like" be written down before starting? For splitting `EntireCompareTree` I could not (each piece revealed the next), so I did it myself; for swapping in the wheel I could (old call sites unchanged, twelve tests passing), so it was handed out.

## Modularisation in three steps: single file → package → SDK

Beyond the four lines there is one more thread, started at the end of 2025 and closed only in April 2026, worth its own section because it is where the fifth row of the "estimated and actual" table comes from.

**Step one, a single file (2025-12).** The one-to-one matching of the ranking authority-control pipeline began as an experiment script. In December it was cut into three stages: matching (one run per source system, producing a result plus a workflow detail plus a handover file) → merge and summarise → hand over the final output; the stages exchange nothing but files (three folders), so any one stage can be rerun alone; every parameter goes through one `run_automation(..., SYSTEMS=[…], this year's file, last year's file, reference tables, output file)`. The progress deck of 12-30 marks two things cancelled: "package as an exe (hard to handle)" and "make a GUI". The README in the same deck lists what it is and is not for: "more than one column to match" and "not a one-to-one mapping" are out.

**Step two, packages (2026-04 to 05).** Among the SUPER items of the inventory (previous section), the things every project needs, string cleaning, matching strategies, path management, were not cleaned inside ACA but extracted into four wheels: `isd_py_framework_sdk` (0.0.1 on 04-07 → 0.9.1 on 06-29), `isd_str_sdk` (0.3.3 on 04-27 → 0.4.5 on 05-08), `ntu_easy_llm` (0.1.0 → 0.4.3), and later `infinity-treeview` (0.2.0 on 06-24). The framework jumped from 0.0.1 to 0.6.3 within April because every extracted piece had to be installed back into ACA and tried once.

**Step three, an SDK (from 2026-04-29).** On top of the packages, a desktop tool for colleagues who do not write code, the ISD String SDK Workbench: a Cleaning Lab (chain cleaning functions and run them on one CSV column), a Matching Lab (two lists, a strategy, a threshold), a TDD Workbench, and a Result Helper (two tables plus match results → matched, unmatched in A, unmatched in B, three outputs); the title bar reads "37 cleaning functions · 18 matching strategies".

[![The Cleaning Lab screen of the ISD String SDK Workbench: four tabs, Cleaning Lab, Matching Lab, TDD Workbench, Result Helper; cleaning functions chained on the left, a preview of the result on a CSV column on the right; sample data.](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)

The order of the three steps cannot be reversed. Had the single file of December been made a package from the start, I would not have known what to extract; it could be extracted in April because the single file had run one full round and showed what is needed every year and what belonged to that year only. The "thirty-six cleaning strategies" of [episode 1](post:col-aca-1-why) were 36 classes inside ACA in 2025-06 and "37 cleaning functions" on the Workbench title bar in 2026-04; the one in between, and the type guard on every strategy, were only filled in when the tests of the package forced it (the isd_str_sdk README reports 185 tests passing and 4 expected failures).

## Three plus three

The question this series opened with: the same three patterns paired with three others, why A and not B. One pair per line:

| Line | Chosen | Not chosen | Where the dividing line is |
|:--|:--|:--|:--|
| main window | FSM plus event bus plus Mediator | callbacks plus a dict plus direct calls | will the component be replaced wholesale? If yes, keep one event boundary; if not, call directly |
| automation | Command plus Factory plus Service Locator | service layer plus a function list plus direct calls | has the logic been pulled out of the screen? If not, only widgets can be driven; if yes, no widget needs driving |
| rules | Composite plus Strategy plus injected Context | a function plus a dict plus vectorisation | must every node's result be visible, must a second tree hang inside? If yes, nodes must be objects; if not, matrices are far faster |
| table | mixins plus a linked list plus a wide interface | Facade plus plugins plus hooks | how many features are stacked? One, a mixin is enough; three, compose |

In every pair the dividing line is not "which pattern is more advanced" but a question that can be answered yes or no. That is what I now think separates "really understands" from "can recite": being able to say what the question is.

## Still open

- The project has no unified test entry point; execution order and short-circuiting of the rule tree are guarded by no test.
- Not one ACA window is registered in `WidgetManager`; the automation framework has no effect on the product.
- `WidgetBuilderFSM.transit()` still only prints on an unregistered transition.
- Module windows hold references to the main window's DataFrames; the code is marked in several places with "this is reference call" and "if outer df be modified, key-bind may broken".
- `GlobalDFSingletonManager.init_data` can be called once; the reload path is not straightened out.
- The N by M pairing has no blocking.
- `proj_specific_*` is still in the table widget's compat layer; whether `.df` returns a copy or the reference is undecided.
- The unused framework code is still there.

## Questions a senior engineer would ask

**If you did it again, would you still use these patterns?**
Yes, but in the opposite order. A function and a dict first, upgraded when real pain pushes; and when upgrading I now know which question marks the dividing line of each line. The sentence in [the trade-off essay](post:tradeoff-not-perfection), "when one function and one dictionary are enough, there is no need for an event bus", was learned here.

**Is any of the "what I would do now" backed by measurement?**
Mostly not; every such place is marked 【to be measured】. What is certain is structural: the short-circuit is gone, nodes hold state, `iterrows` objectifies the whole table. I wrote no factors because none were measured.

**For a one-person project, does "the team cannot absorb it" mean anything?**
Yes, because that team includes me a year later. The `agent.md` written in 2026 needs eight notes to explain how the 2025 events and state machine are used, and who publishes and who listens still takes grep to find in full; that is what not absorbing looks like.

**What is the one sentence of this series?**
Every pattern answers a yes-or-no question; if you cannot state the question, you should not be using it yet.

## Back to the start

[The first episode](post:col-aca-1-why) said this series would separate "wanted to try" from "actually needed". With the separation done, the proportions are roughly: the main-window line half and half; the automation line mostly wanted to try; the rule-tree line mostly needed, only used too heavily; the table line needed at its core and wanted to try in its wrapping. That proportion is itself what I learned from the first time I used patterns in earnest.
