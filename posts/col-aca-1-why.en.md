The same university can appear dozens of ways in the author-affiliation field of different databases: full name, abbreviation, old name, with a department added, with the country missing, with one extra comma. Collapsing all of them onto one table of standard names by eye, one row at a time, never finishes.

ACA is the desktop tool written for that job. This series is not about its features. It is about its architecture: the first time I deliberately combined several design patterns, why I chose them then, and which choices look right or overdone now.

## What ACA is

ACA is a Windows desktop program in Python and Tkinter that does two things:

- **Authority matching**: take a table to be cleaned (for example the author-affiliation column of papers) and match it against a standardised "authority table" (the library-science term for the table that controls how a name is written), collapsing messy names onto standard terms.
- **Authority-table cleaning**: cluster the authority table against itself, merging and renaming duplicate or near-duplicate entries.

The user walks a fixed path on screen: load data (module A), load the authority table (B), pre-clean (C), match (D) or clean (F), post-clean (G), merge or refill (H), export (I). The main window has four sections on the right and a column of buttons on the left; a button only lights up once the right columns have been ticked.

I wrote it at work for a research unit that does bibliometrics. The repository is private, so this series carries no link; for every claim below I name the file, the class or the dated commit it comes from, so a reader at least knows where the evidence sits. Nothing about the data or the client is written down.

## Why I wanted to get the patterns right this time

I had studied design patterns before and kept notes (the DesignPatternPalace cited by the [atlas series](post:col-dpa-1-map)). But in notes a pattern appears one at a time. In a real program one feature usually needs three patterns at once, and three patterns can be paired with three others in several ways; the same three plus three, and why A rather than B, is where "understanding" separates from "reciting".

ACA was the first project where I did this on purpose. The git history shows it plainly:

| Date | What happened | Evidence |
|:--|:--|:--|
| 2025-06-17 | First commit; the folder `src/hyper_framework/events/` already exists | commit "initialize GUI framework and event system structure" |
| 2025-07-10 | A home-made event bus, `SingletonEventManager` | commit "SingletonEventManager" |
| 2025-07-11 | First experiment with a virtual-scrolling table | commit "Try Build Virtual Render Treeview, Use 10 Object To Display 20 Items" |
| 2025-07-24 | Three FSM experiments, wired into the main window the same day | `exps/FSM/`, commit "integrate FSM-based UI updater" |
| 2025-08-05 → 08-07 | One version of the matching rule tree, rewritten as a Composite two days later | both commit messages carry "Mega 7 Commits" |
| 2025-08-20 → 08-26 | A Command automation framework grown in one week | `src/hyper_framework/api/` |
| 2025-10-29 | Automation wired into ACA; the commit message itself says "we should reconsider using an easier method" | commit "feat, STOP: …" |
| 2026-04-22 → 05-04 | Twelve clean-up stages of the rule tree, on a branch named `strangler_pattern` | commits "[stage1] … [stage12]" |
| 2026-06-18 → 06-24 | The table widget re-analysed, rewritten and extracted into a package | `exps/new_infinity_treeview/*.md` |

The events folder existing on day one says something honest: many of these patterns were not forced out by a requirement. I knew them and wanted to try them. What this series does is separate "wanted to try" from "actually needed".


## Before the first commit: April to June 2025

The git history starts on 17 June, but the decisions were not made that day. Going back through the weekly progress decks gives the prehistory:

| Week | What was going on |
|:--|:--|
| 2025-05-06, 05-13 | Tool evaluation. Three off-the-shelf data-pipeline tools were tried: Spoon (Pentaho Data Integration), Kedro and KNIME, with a KNIME demo. The verdict was "Spoon not recommended", and the other two were not adopted either: all three make the user assemble the pipeline inside the tool, while what was needed here was matching rules that could be swapped as data, in a program that ships to colleagues who do not write code. So a framework layer would be written in-house; it was called Hyper Framework at the time. |
| 2025-05-27 | The first design sketch: every job cut into five stages, input → pre-processing → core computation → post-processing → output, with only two types allowed between stages (a table, or a list of strings) and the computing units swapped through the Strategy pattern. The pain point was stated bluntly: each script went its own way, so first collect them into a library, then grow a GUI. |
| 2025-06-03 | First division of labour into modules A to J (the v6 document): every module reads and writes Excel, SQL and DataFrames, can run stage by stage, and has checkpoints. |
| 2025-06-24 | The five-layer diagram: a base layer (the deck calls it "the constitution": change it and everything follows), an extension layer ("the laws", where features grow), a bridge layer, a data layer, and the user interface; and the six steps of one request: request → command → ask the data layer → send data → return result → display. The progress estimate that week was "under 10%". |

[![First GUI screenshot from the 24 June 2025 deck: an empty main window, a column of buttons on the left and four sections on the right with nothing loaded yet.](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)

A few decisions made then that never changed:

- Python 3.11.12. The deck gives three reasons: pandas 2.2 support, PyInstaller 5.x supporting nothing newer than 3.11 (a single executable was a hard requirement), and known GIL behaviour.
- The module split. The nine modules A to I (J is the base layer) kept their names from the 3 June document to the last commit; what changed was inside them.
- Framework before features. The commit table above shows the result (the events folder exists on day one); here is its source: the 27 May sketch already says "LIB first, then GUI".

The progress board of 2025-07-08 records per-module completion: A 22.62%, B 10.4%, C 66.77%, D 24.15% (with the note "parallel computation has problems"), H 10.25%. Pre-cleaning (C) taking shape first is no accident: it is the stage that depends least on the others, and it is the subject of the "thirty-six cleaning strategies" section below.

[![Module progress board of 8 July 2025: A 22.62%, B 10.4%, C 66.77%, D 24.15%, H 10.25%.](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)

## How big it is

Numbers from the `dev` branch (2025-06-17 to the last merge on 2026-10-13):

| Item | Count |
|:--|--:|
| commits | 707 |
| Python files under `src/` | 231 |
| Python lines under `src/` (comments and blanks included) | about 24,000 |
| of which `hyper_framework/` (framework layer) | about 6,300 lines, 68 files |
| of which `lib/` (algorithms) | about 6,700 lines, 74 files |
| of which `main_window/` (screens and business logic) | about 9,600 lines, 81 files |

The framework layer is a quarter of the code. That ratio is itself one of the topics of the next episodes.


The figure below is the package dependency graph computed by scanning `from src.… import` statements under `src/` with a regular expression (`origin/dev` at 2026-10-13; imports inside the same sub-package are not counted; the number on an arrow is the count of import lines):

[![Package dependency graph of ACA src: three layers top to bottom, main_window, hyper_framework, lib; black arrows are forward dependencies, red dashed lines are the two reverse edges, FSM importing GUI components and events importing api; below, a matrix of import-line counts per package against third-party packages.](assets/posts/col-aca-1-why/ink-module-deps.svg)](assets/posts/col-aca-1-why/ink-module-deps.svg)

The direction of the three layers is broadly right: the GUI depends on the framework, the framework on the algorithm library, and not one line in `lib/` imports back into `main_window/`. But two red dashed lines point the wrong way, and both sit in the framework layer:

- `hyper_framework/FSM/tk_widget_builder_fsm_model_base.py` imports `main_window.gui.components.infinity_treeview_compat` and `main_window.gui.core.main_window_v2_temp_objects`: in its "loaded" state the state machine has to build the table widget, and it simply reaches into the GUI layer for it.
- `hyper_framework/events/UIEvents.py` imports `hyper_framework.api.APICaller.ICommand`: the automation events carry a Command object as a parameter, so the event layer now knows about the api layer.

These two are technical debt, not design. The right shape is an FSM that takes a "how to build the table" factory as a parameter, and events that carry only a Command identifier. It was not done that way because each side had exactly one caller and the extra indirection looked redundant. The price was paid in 2026 when the table widget was extracted into its own package: the `infinity_treeview_compat` shim had to stay where it was so the FSM would not have to change.

## Four layers and four lines

[![Architecture diagram of ACA in four layers: at the top the v2 main window, with ModuleButtonsProxy holding the button-unlock rules on the left and four ToggleSectionFrames each driven by a WidgetBuilderFSM on the right; in the middle one SingletonEventManager event bus; in the third layer the Toplevel windows of modules C/G, D/F and H and the automation framework with its JSON script, AutomationRunner, Command objects and WidgetManager; at the bottom the algorithm library with the EntireCompareTree rule-tree engine, the PRISTree constraint tree, the isd_str_sdk strategy table and the DataFrames held by GlobalDFSingletonManager. Dashed lines are events, solid lines are direct calls or injected callbacks.](assets/columns/aca/architecture.en.svg)](assets/columns/aca/architecture.en.svg)

Top to bottom: the main window, the event bus, the module windows plus the automation framework, the algorithm library. Running through those layers are four independent design lines, one per episode:

1. **[FSM plus event bus](post:col-aca-2-fsm-bus)**: how four sections learn that one of them changed. Each section's content is built by a three-state machine, sections notify each other through events, and the button-unlock rules sit in one Proxy.
2. **[Command automation](post:col-aca-3-command)**: how one JSON file drives the whole screen. Command objects, a factory, a runner that polls with `app.after`, and a registry that gives widgets names.
3. **[The rule tree](post:col-aca-4-rule-tree)**: a matching rule is a Composite tree whose leaves are string-matching strategies and whose data arrives through injected Context objects; plus an older constraint tree of a completely different shape that had to be hung inside it.
4. **[The table widget](post:col-aca-5-treeview)**: tens of thousands of rows that have to scroll smoothly in Tkinter; the first version stacked three mixins, a year later it was torn down and rewritten as a facade plus plugins.

The last episode is the [summary table](post:col-aca-6-retro): for each line, what was chosen, why, what it costs in hindsight, and what I would do now.

The series was written up in December 2026; each episode is dated back to the month its design took shape, so it can be read against the git history.

## Thirty-six cleaning strategies, and their type guards

Beyond the four lines there is one more block that is not a "line" but is used every day: the string strategies of pre-cleaning (module C). It belongs in this episode because it shows one habit of the project best: every small operation is made into a swappable object.

[![Module C pre-cleaning window: a categorised list of cleaning strategies on the left, the chosen chain and its parameters on the right, and a before-and-after preview below, with sample data.](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)

`src/lib/processors_strategies/cleaning_module/str_processors.py` holds 36 `class StrFunc_*`, shown on screen in eight groups: no-op, simple string transforms, word reordering, keep-only filters, special-symbol removal, special replacements, word correction, and replacement through the authority table. The user picks a few in module C and orders them; `StrProcessorChain` applies them in sequence to the chosen column and writes the result into a new column whose name carries an `[EDIT]` prefix, leaving the original untouched.

**The usual way** is a dict mapping names to functions, or simply a pandas `.str` chain. **My way** was one class per strategy, inheriting from `StrProcessorBase` (no parameter), `StrProcessorWithParamBase` (one parameter) or `StrProcessorWithListStrParam` / `StrProcessorWithListTupleStrParam` (list parameters), with two decorators in `base/processor_base.py` pinning the types:

- `enforce_types(input_type, output_type)`: if the incoming `self.input_str` is not the declared type, or the return value is not, `raise TypeError` on the spot.
- `enforce_types_with_pars_check(input_type, output_type, param_type)`: additionally checks the first parameter.

Why: the strategies are arranged arbitrarily by the user on screen. The order of a `.str` chain is decided by whoever writes the code, and a mistake is found by that person; a chain assembled by a user fails with "the previous one returned a list, the next one assumed a str" only when execution reaches that row, and the message is pandas'. The type guards move the failure to the first row and name the strategy. The cost is one extra layer of class boilerplate per strategy; I have not measured the total over 36 of them, 【estimate】 two to three hundred lines.

The same package has a group of strategies that select data through bit flags: `UnionLetterExcelACTableContext` is a singleton holding eight kinds of replacement tables, the eight values of `ACTableType(IntFlag)` (STOPWORD, SYMBOL, ENCODING, FOREIGN, COMPANY, SCHOOL, ORG, HOSPITAL) can be combined with `|`, and `get_data(mask)` returns the combined table; `StrFunc_ExcelACTable_UnionLetter_*` has one strategy per flag, plus `_ALLOrg` for `SCHOOL | ORG | HOSPITAL | COMPANY`. IntFlag fits well here: eight tables in any combination, and eight boolean parameters would be too long.

But the same package also holds a counter-example that shows where type guards do not reach. `RuntimeMatchingController` in `utils.py` is an `Enum` (AllMatch, MatchBreak, ExactMatchBreak, FuzzyMatchBreak, ExactMetBreak, FuzzyMetBreak); `MatchSession.mode` is typed with it, and next to it sits the line `### FIXME: string compare will be slower than boolean flag ###`. Then eight places compare `….mode == "MatchBreak"`: an Enum member against a string, always False, so the "stop at first match" mode has never once taken effect, and nothing reports it. The FIXME worried that comparing strings would be slow; the real problem is that the comparison never matches at all. I only found it re-reading the code in 2026; it is in no commit message. The guards protect what goes in and out of a strategy; they do not protect state passed between strategies.

## How this series is written

Every episode has the same parts: the problem; the options considered, and in particular "why this combination of patterns and not another"; the decision and its evidence; the weaknesses seen in hindsight and what is still unsolved; and a final section of questions I imagine a senior engineer would ask, answered honestly. A decision-summary card sits above each article.

A few rules:

- Nothing that is not in the code or the git history is written. Guesses are marked 【inferred】, unmeasured claims 【to be measured】.
- "Why I did it then" has two sources: comments in the code and commit messages, which are evidence; and my present recollection, which is a guess. I keep them apart.
- The 2025 commits carry no AI co-author line. From March 2026 the commit messages begin to note work done with a coding agent; the June 2026 analysis and rewrite of the table widget and the per-module `agent.md` files were done by an AI coding agent at my request, with the scope of the analysis, the boundary of the rewrite and the acceptance decided by me. Where I quote those documents I say so.
- The patterns themselves are not re-taught. For definitions see the [atlas](post:col-dpa-1-map); for the frame of "when not to use one" see [why design patterns matter](post:col-dpp-1-three-levels).

## Questions a senior engineer would ask

**Why Tkinter and not Qt or the web?**
No document in the repository records that decision. The facts that can be confirmed: the target is Windows (it uses `pywin32`) and it had to ship as a single executable (three PyInstaller spec files sit in the root). Tkinter is built in and the easiest to package, which is the most likely reason I can think of now, but that is 【inferred】.

**Were these patterns used for the sake of learning them?**
Partly, and each episode says which part. The events folder existed before the need did; the automation framework was finished before it was connected to a real screen. There are counter-examples too: the rule tree only became a Composite after the first binary-tree version failed, and both versions, two days apart, are in the history.

**A framework layer on day one; where is the product?**
The product lives in `main_window/`, 9,600 lines, the largest of the three; and `StableProjs/` holds a refill workflow that is stable and packaged as an executable. This series leaves them out because they are tied too closely to the user's data.

**What gives you the right to call anything over-designed?**
Three kinds of evidence: code that was later deleted or is called by nothing (`git grep` finds it); doubts I left in comments and commit messages ("nasty", "reconsider an easier method"); and what the two rewrites of 2026 actually removed. Where none of the three exists I only write "I would do it differently now", never "it was wrong then".

## Next

Starting from the main window. [How four sections learn that one of them changed](post:col-aca-2-fsm-bus): a three-state FSM, a home-made event bus, and a Proxy that is really a Mediator.
