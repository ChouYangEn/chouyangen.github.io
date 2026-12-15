In the previous four posts I told one line each. Here I lay them out on one table and look back at my choices: what I chose, why, what it cost, what I would do if I started again, what I would still keep; then what I only saw with the four lines side by side, and finally what I still have not solved. Nothing new here; this is my review of the earlier four posts.

Background first. ACA is the Tkinter desktop tool I wrote in the lab in 2025 to map inconsistently written institution names onto standard names (authority control); [the opening post](post:col-aca-1-why) says what it is and where it was used. The series splits its architecture into four design lines: the main window's FSM plus event bus, Command automation, the matching rule tree, the table widget. In 2025 I wrote all of it alone; the 2026 rework was partly mine and partly a coding agent's; a table below shows the split.

## Timeline

[![Timeline of ACA from 2025-06 to 2026-10, axis not to scale with the second half of 2025 taking 60% of the width: 2025-06-17 project start with the events folder already present; 07-10 the home-made SingletonEventManager; 07-11 the virtual-scrolling Treeview trial; 07-24 FSM trials wired into the main window and column ticks moved onto events; 08-05 the first rule tree, 08-07 rebuilt as a Composite with an iterator framework; 08-20 to 26 the Command automation framework; 09-01 the event manager extracted into a package; 10-29 automation wired into ACA with the note to reconsider an easier method; 11-03 the constraint tree joined into the rule tree; 2026-04-22 to 05-04 twelve clean-up stages of the rule tree and the strangler_pattern branch; 06-18 to 24 Treeview analysis, rewrite and extraction as infinity-treeview; 06-29 SDK bumped to 0.9.1; 10-13 the last merge, 707 commits in all.](assets/columns/aca/timeline.en.svg)](assets/columns/aca/timeline.en.svg)

All four lines were born in July and August 2025, within two months; the rework fell in April to June 2026, also two months. In the half year between, I grew features and never touched the architecture.

## The table

| Line | What I chose then | Why I chose it | What it cost, seen now | What I would do now | What I would still keep |
|:--|:--|:--|:--|:--|:--|
| [FSM plus event bus](post:col-aca-2-fsm-bus) | A three-state machine to build each section's content; a bus I wrote myself for notifications; button rules gathered in one Proxy; results returned by injected callback | I found the design "Beautiful. Learnable" at the time; and the table widget would not need to know the buttons | Failed transitions raise nothing; four event classes differing only by name, seven unused, an unused delayed-event system; who listens has to be grepped; in the same file I still decided state with `isinstance` | Make the main window the composition root; a section's state is one enum plus one callback; button rules are one dict; keep the bus only for the two places that truly cross a boundary | That Proxy (it is really a Mediator); the rule "one place fires the event"; the boundary between table widget and buttons |
| [Command automation](post:col-aca-3-command) | JSON scripts; Command plus Factory plus Service Locator; a runner polling with `app.after`; child processes for the async parts | I wanted scripts that could be stored and replayed with the same result; each command parses its own parameters | I never registered a single one of ACA's own windows, so the framework "works but is not plugged in"; a three-second wait spawns two processes; private state leaks; demo code in production modules; locked to Win32 | Extract the service layer first and let scripts call functions; keep JSON and naming only where the screen really must be driven, drop the child processes, give the runner `wait_until`; name widgets on day one | JSON as data; `from_config` owned by each command; listener before click; stop on failure |
| [Rule tree](post:col-aca-4-rule-tree) | Composite plus Strategy plus injected Context; an external executor walking post-order; the constraint tree wrapped as a leaf by an Adapter; N×M in ProcessPool batches | I wanted rules to nest freely, every node's result to be visible, screen components to map one-to-one, and the constraint tree to hang in without conversion | `iterrows` objectifies the whole table; every pair rebuilds Contexts and walks the whole tree, so the short-circuit is lost; stateful nodes force pickling the whole tree per batch; results detour through CSV; I suspected performance in the wrong place; two result shapes held together by a shim | Keep JSON and the editor; compile rules to matrix operations, evaluate the constraint tree only on candidates; stateless nodes, with a separate trace for visualisation; bring the short-circuit back | The JSON format; the rule editor; the decision "traversal outside the nodes"; wrapping the constraint tree with an Adapter |
| [Table widget](post:col-aca-5-treeview) | Virtual scrolling; three mixins; a linked list for column order; `df` returning a reference | At the time it was simply "I LIKE IT"; features could be added or removed; least code | Eleven bugs, three structural; a redundant linked list with `gc.collect()` per operation; business logic mixed into a generic widget; memory responsibility pushed onto the caller | This one I have already done: Facade plus Model/View plus hooks plus plugins, pure functions, twelve headless tests, extracted as a package, with a compatibility shim catching old callers | The virtual-scrolling core; the domain logic merging paired `[EDIT]` columns; the header-checkbox interface |

## The dividing line: the same three plus three, why A and not B

This is the question the opening post left open: on each line I chose three patterns, and beside them sat a simpler set of three that I did not choose. One pair per line:

| Line | Chosen | Not chosen | Where the line falls |
|:--|:--|:--|:--|
| Main window | FSM plus event bus plus Mediator | callback plus dict plus direct calls | Will the component be replaced wholesale? If yes, keep a boundary so it does not know who uses it (an event or an injected callback both work); if not, call directly |
| Automation | Command plus Factory plus Service Locator | service layer plus function list plus direct calls | Has the logic been pulled out of the screen? If not, only widgets can be driven; if so, widgets need not be driven at all |
| Rules | Composite plus Strategy plus injected Context | function plus dict plus vectorisation | Must every node's result be visible, and must a second tree hang in? If yes, nodes must be objects; if not, matrices are far faster |
| Table | mixins plus linked list plus wide interface | Facade plus plugins plus hooks | Do the features change the same methods? If not, a mixin is enough; if so, compose |

The most practical habit I took from ACA: before choosing an approach, I ask one yes-or-no question. For example, will the table widget ever be replaced wholesale? If yes, spend the effort to separate it; if not, let the main window call it directly.

## What I only saw once the four lines sat side by side

- I built the framework before the product. `hyper_framework/` is a quarter of `src/`; the events folder was there on day one, and the automation framework was finished before any screen was connected. I can list the unused parts: `DelayEventBusManager`, `GenericFactory`, `ObjectPool`, `SingletonObjectsPool`, `AuthManager`, seven per-section tick event classes, two unregistered commands, one empty-shell command. They caused no bugs; what they cost is that every reader first has to work out "is this actually in use?".
- "Connectable" and "connected" are two different things. Every component of the automation framework runs, but ACA's buttons have no names; 100% complete, 0% useful to the product. On the day it was wired in I marked it STOP myself, and I never touched it again.
- My performance intuition was in the wrong place. In the rule tree I wrote my doubt next to a line that runs once, while the costs paid for every pair (`iterrows`, Context rebuilding, pickling the whole tree) went unmarked; and I measured neither.
- What broke was not the patterns but how I stacked them. The three mixins went wrong because all three change the same methods; the event bus went wrong because I used it for calls inside one window. Each pattern on its own was used correctly.
- The real return was outside the project. ACA grew three public packages: the event bus and logging became [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK), the string-matching strategies and the rule tree's bases became [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit), the table widget became [infinity-treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview). Extracting each one forced me to complete its documentation and tests. Had I written them as packages from the start, without ACA as a real user I would not have known what to extract.
- I used the same trick in both reworks. I named the rule tree's clean-up branch `strangler_pattern`, and the table widget kept old callers alive with a compatibility shim: let the new grow alongside, then cut over one piece at a time. The cost is that old names lived longer than I expected, and both lines still show it today.

## What I estimated and what it actually took

[![Bar chart of ACA commits per month, 2025-06 to 2026-10, in two periods: feature growth in the second half of 2025, rework in the first half of 2026; the first commit co-authored with a coding agent in 2026-03 is marked.](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)

I estimated time several times in my progress decks; here is how long things actually took:

| Estimated when | What | My estimate | Actual |
|:--|:--|:--|:--|
| 2025-06-03 | Port the in-house system's C# logic to Python | 4 months to half a year (parallelism excluded) | Not done in the end: I changed the route to "rewrite in Python, database as go-between", next row |
| 2025-06-03 | Rewrite in Python (parallelism and advanced set filtering excluded) | 1 to 3 months | 06-17 first commit → 07-25 "Successfully Rebuild Entire Workflow In New App Window": one end-to-end workflow in five weeks. But the rule tree was rebuilt only on 08-07 and the constraint tree hung in on 11-03 |
| 2025-06-03 | Python parallel-computation architecture | 2 weeks to 2 months | 07-09 multiprocess matching on the screen side first; on the progress board of 07-08 I noted module D "problems with parallel computation"; the engine's own `ProcessPoolExecutor` arrived 11-06. Four months from first attempt to engine |
| 2025-07-22 | Time left before the integration experiment with the existing system | 15 to 25.5 days | The constraint tree joined the rule tree only on 11-03, three and a half months later. In between I slipped in the automation framework and a whole run of performance experiments, neither inside that estimate |
| 2026-04-14 | Take ACA apart cleanly and extract reusable packages (51-item inventory) | Days per item, with a risk multiplier | 04-22 first `[stage1]` → 05-18 `strangler_pattern` merged into `dev`, five weeks; on the package side 04-07 first wheel → 06-29 framework 0.9.1, twelve weeks |

Two points of my own review. First, what I underestimated is that scope grows: each estimate was reasonable for its scope, yet the scope had changed before the next estimate (a C# port turned into my own rewrite; before the integration experiment came automation and performance). Second, the 2026 estimate is the only one I can check item by item, because that time I took inventory before estimating: each of 51 items had a description, priority and risk multiplier, and I committed the work stage by stage as `[stageN]`, so it can be traced back.

## The 2026 rework: stages, packages, agent

[![Dependency graph from the deck of 2026-04-14: nodes in five colours for architecture, tools, modules, projects and requirements, arrows showing who depends on whom; internal project and module names only.](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)

On 14 April 2026 I first drew up a 51-row inventory in five grades, SUPER/HIGH/MEDIUM/LOW/0need; the top grade, SUPER, held seven items, among them the rule tree (which I assessed as a "God Package, far too much inside"), the cleaning strategies and path management. Then I started cleaning, marking each stage with a `[stageN]` commit title: 31 commits in all, numbered up to 17:

| Stage | Date | What | Inventory items |
|:--|:--|:--|:--|
| 1–8 | 04-22 to 04-27 | cleaning up `EntireCompareTree` in `lib`, eight times | SUPER: rule tree, `multi_condition_clean` |
| 9 | 04-29 | Same, plus backing up the data of the first-level authority address-matching tool | Same |
| 10-1 to 10-4 | 05-04 | GUI logger switched to the framework's; old logger and timer structures deleted "because the framework has them" | HIGH: `logging` |
| 11, 12 | 04-30, 05-04 (both numbers used twice) | Delete unneeded files, recheck imports; `Node` now from isd_str_sdk; old `SingletonMetaclass` replaced by the framework's | Rule-tree wrap-up; framework `base` |
| 13 | 05-05 | cleaning up `RefillingNAProj` | HIGH: one of three refilling test projects |
| 14–16 | 05-06 | "Old Exp Fix", four times | Old experiments under MEDIUM/LOW |
| 17-1 to 17-7 | 05-08 to 05-13 | `ThesisNAProblem` cleaned five times, core library upgraded, whole project extracted; last commit "ARCHIVED: clean up old projects" | HIGH: the other refilling project |

Four of the seven SUPER items I did not clean inside ACA at all; I moved them straight into isd_str_sdk and isd_py_framework_sdk, leaving ACA with only redirected imports. So these 17 stages only cover "how I cleaned what stayed in ACA"; the other half is in the packages' commits.

On the package side I went in three steps. **Single file** (December 2025): I first cut the one-to-one matching of the ranking authority pipeline from an experimental script into three stages, match → merge statistics → handover, with files as the only hand-off between them, so one stage can be rerun alone; the "package as exe" and "build a GUI" I had planned, I marked cancelled in the deck.

**Packages** (April to May 2026): string cleaning, matching strategies and path management, needed by every project, I extracted into four wheels: framework from 0.0.1 to 0.9.1 by late June, isd_str_sdk 0.3.3 → 0.4.5, ntu_easy_llm, later infinity-treeview 0.2.0. The framework's version number jumped fast in April because every piece I extracted had to be installed back into ACA and tried.

**SDK** (from late April): on top of the packages I built a desktop Workbench for colleagues who do not code: cleaning functions chained, two lists plus strategy plus threshold, two tables plus match results sorted into three outputs; its title bar reads "37 cleaning functions · 18 matching strategies".

That order cannot be reversed: only after the single file had run one round did I know what was needed every year. The 36 cleaning strategies of the opening post became 37 here; the extra one was added during extraction, and the package ended up with 185 tests passing and 4 expected failures.

[![Cleaning Lab screen of the ISD String SDK Workbench: four tabs, Cleaning Lab, Matching Lab, TDD Workbench, Result Helper; cleaning functions chained on the left, a preview of the result on a CSV column on the right; sample data.](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)

What I handed to the agent: 14 commits on `dev` are co-signed with the agent; none of the 31 `[stage]` commits carries an agent signature.

| Date | What | Who decided, who executed |
|:--|:--|:--|
| 2026-03-12 | "try build new IN-STRATEGY with agent" (I named the agent in the message, but there is no co-signature) | My first try |
| 06-18 | One `agent.md` per module | I asked, the agent wrote |
| 06-22 | The layered `InfinityTable`; main window switched over, `DoublyLinkedList` removed | Scope and boundary mine, analysis and rewrite the agent's, acceptance mine |
| 06-24, 06-25 | External wheel adopted, compatibility layer moved into `src/`; LLM facade replaced by the ntu_easy_llm 0.3.0 adapter | Same |
| 06-26, 06-29 | framework 0.9.0 → 0.9.1 ("event-dispatch hardening verified safe"); numpy 2.4.x pinned back to 1.26.4 | Line-by-line upgrade verification by the agent |
| 10-13 (6 commits) | AI model and consensus options in the one-to-one matching tool's GUI, isd_str_sdk 0.4.3 → 0.4.6, PyInstaller specs for three executables into version control | Same |

My rule for the split: can I write down "what done looks like" before starting? Taking the rule tree apart, I could not (each piece showed me the next), so I did it myself; swapping in the wheel, I could (old callers unchanged, twelve tests passing), so I handed it over.

## What I still have not solved

- The project has no single test entry point; nothing tests the rule tree's execution order and short-circuit.
- I have not registered a single ACA window in `WidgetManager`; the automation framework does nothing for the product.
- `WidgetBuilderFSM.transit()` still only prints on an unregistered transition.
- Module windows hold references to the main window's DataFrames, which I marked "this is reference call" in several places; `GlobalDFSingletonManager.init_data` can be called once, and I have not straightened out the reload path.
- N×M all-pairs still has no blocking.
- `proj_specific_*` still sits in the table widget's compatibility layer; I have not decided whether `.df` returns a copy or a reference.
- The unused framework code is still there.

## Back to the start of the series

[The opening post](post:col-aca-1-why) said the series would separate "wanted to try" from "actually needed". My own split comes out roughly as: the main-window line half and half (16 of 31 event classes in use); the automation line mostly wanted-to-try (16 command types, not one of ACA's own windows wired in); the rule-tree line mostly needed, only I used it too heavily; the table line needed at its core and wanted-to-try in its wrapping. The numbers in brackets are facts; the proportions are my own judgement.

If I did it again I would still use these patterns, but in the reverse order: one function plus one dict first, upgraded only when real pain pushes, and at each upgrade I now know which yes-or-no question each line needs to ask. The sentence I wrote in [The Best Implementation Is Not the Most Perfect One](post:tradeoff-not-perfection), "if one function and one dictionary solve it, skip the event bus", I learned here. To be honest, most of the "what I would do now" column is untested judgement, so I would not claim it is faster; what I can be sure of is structural: the short-circuit is gone, nodes hold state, `iterrows` objectifies the whole table. For a one-person project "the team cannot absorb it" still holds, because that team includes me a year later: the 2026 `agent.md` needs eight notes before the 2025 events and state machine make sense, and who fires and who listens still takes a grep to find in full.
