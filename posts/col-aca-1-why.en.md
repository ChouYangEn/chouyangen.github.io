The same university can appear dozens of ways in the author-affiliation field of different databases: full name, abbreviation, old name, with a department added, with the country missing, with one extra comma. "Natl Taiwan Univ", "National Taiwan University, Dept. of Physics" and "NTU, Taipei" must all land on the same standard name. Matching by eye, one row at a time, never finishes.

People with a background in natural language processing would probably say that matching institution names is not a problem algorithms alone can take all the way. But at the time my supervisor did not agree to using AI techniques: someone had proposed a model before, and I had re-run an LSTM experiment and suggested an ensemble of models, but none of it was adopted. So I had to solve it with algorithms within that constraint, and that is how ACA started; quite a few matching and cleaning packages were later built on top of it. Once I had results to show, I made the case that rules alone could not reach the last mile (pointing out that large companies had long been using embeddings), and after some time I persuaded my supervisor; only then did I let an LLM help check the uncertain candidates. ACA was also the first time I took the design patterns I had learned into a real setting and built an application from scratch, a stage of growth I value a great deal.

ACA is the desktop tool I wrote for that job, and the first project where I deliberately combined several design patterns.

In this series I want to explain one thing looking back: ACA has four design lines; on each I used a set of three patterns, yet beside each there was a simpler set of three things I could have used instead (on the main window, for example: FSM, event bus and Mediator, against callback, dict and direct call). Which were forced by requirements, which did I just want to try, and where does the dividing line lie?

I put the answer in the summary table of the last post. This post first introduces what ACA is, and which decisions were mine and which were not.

Background first. In 2025 I worked in a university lab doing bibliometrics; colleagues had to map hundreds of thousands of inconsistently written institution names onto one table of standard names, a job called authority control.

ACA is the Windows desktop program I wrote for it in Python and Tkinter: 707 commits on `dev`, about 24,000 lines under `src/`; the 2025 code (back before there was any vibe coding) was written entirely by hand, by me alone.

The repository is private, so I give no link; what can be read in public are the three packages later extracted from it: the event bus [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK), the string-matching and rule-tree base [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit), and the table widget [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview).

The file names and commits I mention are ones I checked while going back through the history; some of what I was thinking then I no longer remember clearly, and where that happens I will simply say it is my guess today, and where I never measured something I will not claim how much faster it was.

The 2025 commits carry no AI co-author signature; from 2026 I handed some analysis and rewriting to a coding agent, and where that comes up I make clear what I decided and what it did.

Where it was used and how accurate it is are covered more fully in the series "[Are these two institution names the same?](https://chouyangen.github.io/column.html?open=entity-resolution)" on this site; three points from it. Matching ranking-list school names one by one to the standard institution list (for library and institutional-research staff) was done in ACA, see [the 20-stage ladder](post:col-er-2-ladder). The full re-run of first-level authority control (about 260,000 addresses against 87,000 rules) used ACA's rule tree, see [23.1 billion pairs](post:col-er-6-231-billion). The later research-data platform (an internal web platform that gathered the unit's report and data-preparation scripts) also took over a batch of ACA's matching features, see [moving legacy programs without CI](post:col-dp-9-parity).

I give no accuracy figures in that series, because I have no labelled set; what I can show is reconciliation and records.

## The problem

ACA does two things. Authority matching: take a table to be cleaned (for example the author-affiliation column of papers), match it against the authority table, and collapse messy names onto standard terms. Authority-table cleaning: cluster the authority table against itself and merge duplicate or near-duplicate entries.

The user walks a fixed path: load data (module A), load the authority table (B), pre-clean (C), match (D) or clean (F), post-clean (G), merge or refill (H), save to file or write to the database (I); E is the area on the right that shows matching and cleaning results, not a step.

The main window has four sections on the right and a column of buttons on the left; a button lights up only once the right columns are ticked.

[![The module A–I flow chart from the progress deck of 9 June 2025, a plan rather than a drawing of the code: data from A goes through pre-cleaning C into matching D, and the authority table B feeds D and F; matched items go on to post-processing G, results H and database import I, unmatched items to authority-table cleaning F. Differences from the current code: there is no E on it (in the code E is the result display shared by D and F), H later became merge or refill, and I later could also save to a file.](assets/posts/col-aca-1-why/module-flow-v7.webp)](assets/posts/col-aca-1-why/module-flow-v7.webp)

How big it grew:

| Item | Count |
|:--|--:|
| commits (`dev`, 2025-06 to 2026-10) | 707 |
| Python files / lines under `src/` (comments and blanks included) | 231 files / about 24,000 lines |
| `hyper_framework/` (framework layer) | about 6,300 lines, 68 files |
| `lib/` (algorithms) | about 6,700 lines, 74 files |
| `main_window/` (screens and business logic) | about 9,600 lines, 81 files |
| Other (remaining folders under `src/`, by subtraction) | about 1,400 lines, 8 files |

The framework layer alone is a quarter of the whole, a lot for a desktop tool; where the extra sits, the later posts go through one by one.

## What was mine to decide

ACA was going to colleagues who do not code, so it had to be packaged as a program they could simply open; before writing anything I had to decide whether to use an existing tool or write my own.

The git history only starts on 17 June 2025, but I made that decision earlier: in May I evaluated three existing data-pipeline tools and also seriously considered writing a framework layer myself:

| Option | Why not, or what it costs |
|:--|:--|
| Spoon (Pentaho Data Integration), Kedro, KNIME (KNIME was actually tried out in a demo) | All three make the user assemble the flow inside the tool; here the matching rule itself had to be swappable as data, and the result had to be packaged for colleagues who do not code. My verdict then was "do not recommend Spoon"; the other two were not adopted either |
| Write a framework layer myself (then called Hyper Framework) | Everything by hand. The design sketch I drew in late May already said "LIB first, then GUI": collect the computation into a library, then grow the screens |

In the end I chose to write my own. Four things were my call and never changed afterwards.

Python was fixed at 3.11, because of pandas 2.2 support and the packaging tool PyInstaller 5 supporting only up to 3.11. The module split, with the names A to I set in early June (E is the result display, J the base layer), never changed after that.

Framework before features: on the day of the first commit the folder `src/hyper_framework/events/` was already there. Last, which set of patterns each of the four design lines uses, covered in the next section.

Some things were not mine to choose. Running on Windows and being packaged as a single executable were hard requirements; the format of the authority table and of the constraints attached to each standard term follows the existing in-house system.

Why Tkinter rather than Qt or the web, I never wrote down at the time; thinking back, it was most likely because it ships with Python and is the cheapest to package, but that is only my guess today.

## What I did

### One: a five-stage design and modules A to J

The first design sketch, late May, cut all work into five stages, "input → pre-processing → core computation → post-processing → output", allowed only two types between stages (a table, or a list of strings), and swapped computation units with the Strategy pattern.

Early June fixed the division into modules A to J: each must read and write Excel, SQL and DataFrame, run in stages, and support checkpoints.

On 24 June a five-layer architecture diagram followed (base, extension, bridge, data, user interface); that week's progress was estimated at "under 10%". That was a plan; the four-layer diagram in the next section is drawn from the final code.

[![First GUI screenshot from the deck of 24 June 2025: an empty main window, a column of buttons on the left, four sections with no data loaded on the right.](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)

By 8 July the progress board showed each module's completion as: A 22.62%, B 10.4%, C 66.77%, D 24.15% (note: "problems with parallel computation"), H 10.25% (how those percentages were computed can no longer be traced). Pre-cleaning took shape first, because it depends least on the others.

[![Module progress board of 8 July 2025: A 22.62%, B 10.4%, C 66.77%, D 24.15%, H 10.25%.](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)

### Two: four layers and four lines

[![ACA's four-layer architecture diagram: at the top the main window v2, with ModuleButtonsProxy holding the button-unlock rules on the left and four ToggleSectionFrames each carrying a WidgetBuilderFSM on the right; in the middle a SingletonEventManager event bus; the third layer holds the Toplevel windows of Modules C/G, D/F and H and the automation framework's JSON script, AutomationRunner, Command objects and WidgetManager; at the bottom the algorithm library's EntireCompareTree rule-tree engine, constraint tree, isd_str_sdk strategy table, and the DataFrames held by GlobalDFSingletonManager. Dashed lines are events, solid lines are direct calls or injected callbacks.](assets/columns/aca/architecture.en.svg)](assets/columns/aca/architecture.en.svg)

Top to bottom, four layers: main window, event bus, module windows plus the automation framework, algorithm library. Running through them are four independent design lines, one per post that follows:

Three patterns per line, each with an unchosen set of alternatives: that is the "three plus three" of the opening.

1. **[FSM plus event bus](post:col-aca-2-fsm-bus)**: how four sections learn that one of them changed. Each section's content is built by a three-state machine, sections notify each other through events, and the button-unlock rules live in one Proxy.
2. **[The table widget](post:col-aca-5-treeview)**: tens of thousands of rows must scroll smoothly in Tkinter; the first version stacked three mixins, and a year later it was rewritten as a Facade plus plugins.
3. **[The rule tree](post:col-aca-4-rule-tree)**: a matching rule is a Composite tree whose leaves are string-matching strategies and whose data arrives through injected Context objects; an older constraint tree of a different shape has to be hung in.
4. **[Command automation](post:col-aca-3-command)**: how one JSON file runs the whole screen. Command objects, a factory, a Runner polling with `app.after`, and a register that names widgets.

Apart from `the table widget`, the other three lines were each built by deliberately combining several design patterns, and back then I really thought that was the best way to do it [(a related reflection)](post:tradeoff-not-perfection); only later, once I understood more, did I write my reflections into the last post: [the full retrospective comparison table](post:col-aca-6-retro).

### Three: thirty-six cleaning strategies and their type guards

[![Module C pre-cleaning window: a categorised list of cleaning strategies on the left, the chosen chain and its parameters on the right, a before/after preview at the bottom; sample data.](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)

Outside the four lines, the string strategies of pre-cleaning (module C) are used every day, and they show this project's habit best: every small computation is made a swappable object.

`str_processors.py` holds 36 `StrFunc_*` classes, shown on screen in eight categories; the user picks a few, orders them into a chain, and `StrProcessorChain` applies them in sequence to the chosen columns, writing the result into a new column prefixed `[EDIT]` and leaving the original alone.

The usual way is a dict mapping to a list of functions, or one pandas `.str` chain. I made every strategy inherit a base class and pinned the types with two decorators: if the incoming string or the return value is not the declared type, `raise TypeError`.

I did this because the order of strategies is set by the user on screen, not by the programmer; an error like "the previous one emits a list, the next one assumes a str" blows up at the first row, with a message naming the strategy.

The cost is one extra layer of class boilerplate per strategy; I never counted the extra lines across all 36, roughly two to three hundred by my estimate.

## How far it is verified

[![ACA src package dependency graph: three layers top to bottom, main_window, hyper_framework, lib; black arrows are forward dependencies, red dashed lines are the two reverse edges, FSM importing GUI components and events importing api; below, a matrix of import-line counts from each package to third-party packages.](assets/posts/col-aca-1-why/ink-module-deps.svg)](assets/posts/col-aca-1-why/ink-module-deps.svg)

- The dependency direction is broadly right: scanning every `from src.… import` under `src/` with a regular expression afterwards (`origin/dev` as of October 2026, imports inside the same sub-package not counted), `lib/` never imports back into `main_window/`; GUI depends on framework, framework on algorithms.
- Two reverse edges, both in the framework layer: the state machine reaches straight into the GUI layer for the table widget it builds in the "loaded" state, and the events layer imports the api layer so that an event can carry a Command object. Today I would have the state machine accept a factory function and events carry only a Command's identifier; but at the time each had a single caller, and I felt the extra layer was redundant. The bill came due in 2026 when the table widget was extracted: an adapter file had to stay in place so the FSM would not change.
- Where the type guards do not reach: `RuntimeMatchingController` is a plain `Enum` (it does not inherit from `str`), and eight places in the code compare `mode == "MatchBreak"`. An Enum member compared to a string is always False, so the "stop at first match" mode never took effect and never raised; the FIXME next to it worries about string comparison being too slow. I only found this re-reading the code in 2026; it is not in any commit message of the time.
- Not done yet: the project has no single pytest entry point, tests are scattered across folders; I never measured the performance of the built-in table or of the rule-tree engine in 2025; why I chose Tkinter was not written down at the time.

## Costs and what is not done

- The framework layer is a quarter of the code, and the events folder showed up before any need for it: honestly, many patterns were not forced by requirements, I knew them first and wanted to try them. Separating "wanted to try" from "actually needed" is what this series sets out to do.
- I left the two reverse edges to save a layer at the time; they count as debt.
- When I call something over-designed, I rest it on only three things: code later deleted or never called, doubts I myself left in comments and commit messages, and what the two rewrites of 2026 actually removed.
- I do not re-explain the patterns themselves here; see the [design-pattern atlas](post:col-dpa-1-map) and [why understand design patterns](post:col-dpp-1-three-levels).

## Next

Starting from the main window. [How four sections learn that one of them changed](post:col-aca-2-fsm-bus): a three-state FSM, a home-made event bus, and a Proxy that is really a Mediator.
