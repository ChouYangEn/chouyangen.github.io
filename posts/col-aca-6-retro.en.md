The previous four posts each told one line. This one puts them on a single table: what was chosen then, the recorded reason, the cost seen now, what I would do now, what to keep; then the things that only show when the four lines sit side by side; finally the open problems. There is no new evidence here; every claim had its location in the earlier posts.

Background first. ACA is the Tkinter desktop tool I wrote in the lab in 2025 to map inconsistently written institution names onto standard names (authority control); [the opening post](post:col-aca-1-why) says what it is and where it was used. The series splits its architecture into four design lines: the main window's FSM plus event bus, Command automation, the matching rule tree, the table widget. In 2025 I wrote all of it alone; the 2026 rework was partly my own hands and partly a coding agent's, and a table below says which was which.

## Timeline

[![Timeline of ACA from 2025-06 to 2026-10, axis not to scale with the second half of 2025 taking 60% of the width: 2025-06-17 project start with the events folder already present; 07-10 the home-made SingletonEventManager; 07-11 the virtual-scrolling Treeview trial; 07-24 FSM trials wired into the main window and column ticks moved onto events; 08-05 the first rule tree, 08-07 rebuilt as a Composite with an iterator framework; 08-20 to 26 the Command automation framework; 09-01 the event manager extracted into a package; 10-29 automation wired into ACA with the note to reconsider an easier method; 11-03 the constraint tree joined into the rule tree; 2026-04-22 to 05-04 twelve clean-up stages of the rule tree and the strangler_pattern branch; 06-18 to 24 Treeview analysis, rewrite and extraction as infinity-treeview; 06-29 SDK bumped to 0.9.1; 10-13 the last merge, 707 commits in all.](assets/columns/aca/timeline.en.svg)](assets/columns/aca/timeline.en.svg)

All four lines were born in July and August 2025, within two months. The rework happened in April to June 2026, also within two months. In the half year between, the program grew features and the architecture did not move.

## The table

| Line | Chosen then | Reason then (recorded) | Cost seen now | What I would do now | What to keep |
|:--|:--|:--|:--|:--|:--|
| [FSM plus event bus](post:col-aca-2-fsm-bus) | A three-state machine builds each section's content; a home-made bus notifies; button rules live in one Proxy; results return by injected callback | "Beautiful. Learnable"; the table widget need not know the buttons | Transitions fail silently; four event classes differing only by name, seven unused, an unused delayed-event system; who listens must be grepped; the same file still decides state with `isinstance` | Main window as composition root; a section's state is one enum plus one callback; button rules are one dict; the bus only where a boundary is truly crossed, two places | That Proxy (it is a Mediator); "one place fires the event"; the boundary between table widget and buttons |
| [Command automation](post:col-aca-3-command) | JSON scripts; Command plus Factory plus Service Locator; a runner polling with `app.after`; async in child processes | Scripts can be stored and replayed; each command parses its own parameters | Not one of ACA's windows is registered, the framework "works but is not plugged in"; a three-second wait spawns two processes; private state leaks; demo code in production modules; bound to Win32 | Extract the service layer first and call functions from scripts; keep JSON and naming for screen driving, drop processes, give the runner `wait_until`; name widgets on day one | JSON as data; `from_config` per command; listener before click; stop on failure |
| [Rule tree](post:col-aca-4-rule-tree) | Composite plus Strategy plus injected Context; an external executor walking post-order; the constraint tree wrapped as a leaf by an Adapter; N×M in ProcessPool batches | Rules nest freely, every node shows its result, screen components map one-to-one, the constraint tree needs no conversion | `iterrows` objectifies the whole table; every pair rebuilds Contexts and walks the whole tree, the short-circuit lost; stateful nodes force pickling the whole tree per batch; results detour through CSV; performance suspected in the wrong place; two result shapes held together by a shim | Keep JSON and editor; compile rules to matrix operations, evaluate the constraint tree only on candidates; stateless nodes with a separate trace; bring the short-circuit back | The JSON format; the rule editor; "traversal outside the nodes"; wrapping the constraint tree with an Adapter |
| [Table widget](post:col-aca-5-treeview) | Virtual scrolling; three mixins; a linked list for column order; `df` returns a reference | "I LIKE IT"; features can be added or removed; least code | Eleven bugs, three structural; a redundant linked list with `gc.collect()` per operation; business logic in a generic widget; memory responsibility pushed onto the caller | Done: Facade plus Model/View plus hooks plus plugins, pure functions, twelve headless tests, extracted as a package, compatibility shim | The virtual-scrolling core; the domain logic merging paired `[EDIT]` columns; the header-checkbox interface |

## The dividing line: the same three plus three, why A and not B

This is the question the opening post asked: on each line I chose three patterns, and beside them sat a simpler set of three I did not choose. One pair per line:

| Line | Chosen | Not chosen | Where the line falls |
|:--|:--|:--|:--|
| Main window | FSM plus event bus plus Mediator | callback plus dict plus direct calls | Will the component be replaced wholesale? If yes, keep a boundary so it does not know who uses it (an event or an injected callback both work); if not, call directly |
| Automation | Command plus Factory plus Service Locator | service layer plus function list plus direct calls | Has the logic been pulled out of the screen? If not, only widgets can be driven; if so, widgets need not be driven at all |
| Rules | Composite plus Strategy plus injected Context | function plus dict plus vectorisation | Must every node's result be visible, and must a second tree hang in? If yes, nodes must be objects; if not, matrices are far faster |
| Table | mixins plus linked list plus wide interface | Facade plus plugins plus hooks | Do the features change the same methods? If not, a mixin is enough; if so, compose |

Before choosing an approach I now ask a yes-or-no question of this kind, for example whether the table widget will ever be replaced wholesale: if yes, spend the effort to separate it; if not, let the main window call it directly.

## What only shows when the four lines sit side by side

- Framework before product. `hyper_framework/` is a quarter of `src/`; the events folder existed on day one and the automation framework was finished before any screen was connected. The unused parts can be listed: `DelayEventBusManager`, `GenericFactory`, `ObjectPool`, `SingletonObjectsPool`, `AuthManager`, seven per-section tick event classes, two unregistered commands, one empty-shell command. They caused no bugs; what they cost is that every reader has to ask first "is this in use?".
- "Connectable" and "connected" are two different things. Every component of the automation framework runs, but ACA's buttons have no names; 100% complete, 0% useful to the product. On the day it was wired in I marked it STOP myself, and the framework was not touched again.
- Performance intuition in the wrong place. In the rule tree I wrote my doubt next to a line that runs once, and left unmarked the costs paid per pair (`iterrows`, Context rebuilding, pickling the whole tree); neither was measured.
- What broke was the stacking. The trouble with three mixins is that all three change the same methods; the trouble with the event bus is that it was used for calls inside one window. Each pattern on its own was a correct use.
- The real return was outside the project. Three public packages grew out of ACA: the event bus and logging became [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK), the string-matching strategies and the rule tree's bases became [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit), the table widget became [infinity-treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview). Each was forced to gain documentation and tests on the way out. Had they been packages from the start, without ACA as a real user I would not have known what to extract.
- The rework used one trick twice. The rule tree's clean-up branch is called `strangler_pattern`, and the table widget kept old callers alive with a compatibility shim: let the new grow alongside, then cut over one piece at a time. The cost is that old names live longer than planned, and both lines still show it.

## Estimated versus actual

[![Bar chart of ACA commits per month, 2025-06 to 2026-10, in two periods: feature growth in the second half of 2025, rework in the first half of 2026; the first commit co-authored with a coding agent in 2026-03 is marked.](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)

The progress decks hold several time estimates, each checked against the git history:

| Estimated when | What | Estimate | Actual |
|:--|:--|:--|:--|
| 2025-06-03 | Port the in-house system's C# logic to Python | 4 months to half a year (parallelism excluded) | Not done: the route changed to "rewrite in Python, database as go-between", next row |
| 2025-06-03 | Rewrite in Python (parallelism and advanced set filtering excluded) | 1 to 3 months | 06-17 first commit → 07-25 "Successfully Rebuild Entire Workflow In New App Window": one end-to-end workflow in five weeks. But the rule tree was rebuilt only on 08-07 and the constraint tree hung in on 11-03 |
| 2025-06-03 | Python parallel-computation architecture | 2 weeks to 2 months | 07-09 multiprocess matching on the screen side first; the progress board of 07-08 notes module D "problems with parallel computation"; the engine's own `ProcessPoolExecutor` arrived 11-06. Four months from first attempt to engine |
| 2025-07-22 | Time left before the integration experiment with the existing system | 15 to 25.5 days | The constraint tree joined the rule tree on 11-03, three and a half months later. The automation framework and a whole run of performance experiments came in between, neither inside that estimate |
| 2026-04-14 | Take ACA apart cleanly and extract reusable packages (51-item inventory) | Days per item, with a risk multiplier | 04-22 first `[stage1]` → 05-18 `strangler_pattern` merged into `dev`, five weeks; on the package side 04-07 first wheel → 06-29 framework 0.9.1, twelve weeks |

Two observations. What was underestimated is that scope grows: each estimate was reasonable for its scope, but the scope changed before the next estimate (C# port → own rewrite; integration experiment → automation and performance first). The 2026 estimate is the only one that can be checked item by item, because it came after an inventory: each of 51 items had a description, priority and risk multiplier, and the work was committed stage by stage as `[stageN]`, traceable back.

## The 2026 rework: stages, packages, agent

[![Dependency graph from the deck of 2026-04-14: nodes in five colours for architecture, tools, modules, projects and requirements, arrows showing who depends on whom; internal project and module names only.](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)

The inventory of 14 April 2026 has 51 rows in five grades, SUPER/HIGH/MEDIUM/LOW/0need; the SUPER grade holds seven items, among them the rule tree (self-assessed "God Package, far too much inside"), the cleaning strategies and path management. Commits titled `[stageN]` on the repo number 31, numbered up to 17:

| Stage | Date | What | Inventory items |
|:--|:--|:--|:--|
| 1–8 | 04-22 to 04-27 | cleaning up `EntireCompareTree` in `lib`, eight times | SUPER: rule tree, `multi_condition_clean` |
| 9 | 04-29 | Same, plus backing up the data of the first-level authority address-matching tool | Same |
| 10-1 to 10-4 | 05-04 | GUI logger switched to the framework's; old logger and timer structures deleted "because the framework has them" | HIGH: `logging` |
| 11, 12 | 04-30, 05-04 (both numbers used twice) | Delete unneeded files, recheck imports; `Node` now from isd_str_sdk; old `SingletonMetaclass` replaced by the framework's | Rule-tree wrap-up; framework `base` |
| 13 | 05-05 | cleaning up `RefillingNAProj` | HIGH: one of three refilling test projects |
| 14–16 | 05-06 | "Old Exp Fix", four times | Old experiments under MEDIUM/LOW |
| 17-1 to 17-7 | 05-08 to 05-13 | `ThesisNAProblem` cleaned five times, core library upgraded, whole project extracted; last commit "ARCHIVED: clean up old projects" | HIGH: the other refilling project |

Four of the seven SUPER items appear in no `[stage]`: they went straight into isd_str_sdk and isd_py_framework_sdk, leaving ACA with only redirected imports. So "17 stages" is "how what stayed in ACA was cleaned"; the other half is in the packages' commits.

The package side came in three steps. **Single file** (December 2025): the one-to-one matching of the ranking authority pipeline went from an experimental script to three stages, match → merge statistics → handover, with files as the only hand-off between them, so one stage can be rerun alone; the deck marked "package as exe" and "build a GUI" cancelled.

**Packages** (April to May 2026): string cleaning, matching strategies and path management, needed by every project, became four wheels; framework from 0.0.1 to 0.9.1 by late June, isd_str_sdk 0.3.3 → 0.4.5, ntu_easy_llm, later infinity-treeview 0.2.0. The framework's version number jumped fast in April because each extracted piece had to be installed back into ACA and tried.

**SDK** (from late April): on top of the packages, a desktop Workbench for colleagues who do not code: cleaning functions chained, two lists plus strategy plus threshold, two tables plus match results sorted into three outputs; its title bar reads "37 cleaning functions · 18 matching strategies".

The order cannot be reversed: only after the single file had run one round did I know what was needed every year. The 36 cleaning strategies of the opening post became 37 here; the extra one was added during extraction, and the package's documentation lists 185 tests passing and 4 expected failures.

[![Cleaning Lab screen of the ISD String SDK Workbench: four tabs, Cleaning Lab, Matching Lab, TDD Workbench, Result Helper; cleaning functions chained on the left, a preview of the result on a CSV column on the right; sample data.](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)

What went to the agent: `git log --grep="Co-Authored-By: Claude"` finds 14 commits on `dev`; none of the 31 `[stage]` commits carries the agent's signature.

| Date | What | Who decided, who executed |
|:--|:--|:--|
| 2026-03-12 | "try build new IN-STRATEGY with agent" (agent named in the message, no signature) | First try |
| 06-18 | One `agent.md` per module | I asked, the agent wrote |
| 06-22 | The layered `InfinityTable`; main window switched over, `DoublyLinkedList` removed | Scope and boundary mine, analysis and rewrite the agent's, acceptance mine |
| 06-24, 06-25 | External wheel adopted, compatibility layer moved into `src/`; LLM facade replaced by the ntu_easy_llm 0.3.0 adapter | Same |
| 06-26, 06-29 | framework 0.9.0 → 0.9.1 ("event-dispatch hardening verified safe"); numpy 2.4.x pinned back to 1.26.4 | Line-by-line upgrade verification by the agent |
| 10-13 (6 commits) | AI model and consensus options in the one-to-one matching tool's GUI, isd_str_sdk 0.4.3 → 0.4.6, PyInstaller specs for three executables into version control | Same |

The dividing line: can "what done looks like" be written down before the work starts? Taking the rule tree apart, I could not (each piece revealed the next), so I did it myself; swapping in the wheel, I could (old callers unchanged, twelve tests passing), so I handed it over.

## Still open

- No single test entry point for the project; the rule tree's execution order and short-circuit have no tests.
- Not one ACA window is registered in `WidgetManager`; the automation framework does nothing for the product.
- `WidgetBuilderFSM.transit()` still only prints on an unregistered transition.
- Module windows hold references to the main window's DataFrames, marked "this is reference call" in several places; `GlobalDFSingletonManager.init_data` can be called once, and the reload path is not straightened out.
- N×M all-pairs with no blocking.
- `proj_specific_*` still sits in the table widget's compatibility layer; whether `.df` returns a copy or a reference is undecided.
- The unused framework code is still there.

## Back to the start of the series

[The opening post](post:col-aca-1-why) said the series would separate "wanted to try" from "actually needed". The split comes out roughly as: the main-window line half and half (16 of 31 event classes in use), the automation line mostly wanted-to-try (16 command types, not one of ACA's own windows wired in), the rule-tree line mostly needed but used too heavily, the table line needed at its core and wanted-to-try in its wrapping. The brackets are evidence; the proportions are my judgement.

If I did it again I would still use these patterns, in the reverse order: one function plus one dict first, upgraded when real pain pushes, and at the upgrade I now know what question each line's dividing line asks. The sentence in [The Best Implementation Is Not the Most Perfect One](post:tradeoff-not-perfection), "if one function and one dictionary solve it, skip the event bus", was learned here. Most of the "what I would do now" entries in the table have no measurement behind them and carry 【to be measured】; what is certain is structural: the short-circuit is gone, nodes hold state, `iterrows` objectifies the whole table. For a one-person project "the team cannot absorb it" still holds, because that team includes me a year later: the 2026 `agent.md` needs eight notes to explain the 2025 events and state machine, and who fires and who listens still takes a grep to find in full.
