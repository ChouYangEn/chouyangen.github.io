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

## Four layers and four lines

[![Architecture diagram of ACA in four layers: at the top the v2 main window, with ModuleButtonsProxy holding the button-unlock rules on the left and four ToggleSectionFrames each driven by a WidgetBuilderFSM on the right; in the middle one SingletonEventManager event bus; in the third layer the Toplevel windows of modules C/G, D/F and H and the automation framework with its JSON script, AutomationRunner, Command objects and WidgetManager; at the bottom the algorithm library with the EntireCompareTree rule-tree engine, the PRISTree constraint tree, the isd_str_sdk strategy table and the DataFrames held by GlobalDFSingletonManager. Dashed lines are events, solid lines are direct calls or injected callbacks.](assets/columns/aca/architecture.en.svg)](assets/columns/aca/architecture.en.svg)

Top to bottom: the main window, the event bus, the module windows plus the automation framework, the algorithm library. Running through those layers are four independent design lines, one per episode:

1. **[FSM plus event bus](post:col-aca-2-fsm-bus)**: how four sections learn that one of them changed. Each section's content is built by a three-state machine, sections notify each other through events, and the button-unlock rules sit in one Proxy.
2. **[Command automation](post:col-aca-3-command)**: how one JSON file drives the whole screen. Command objects, a factory, a runner that polls with `app.after`, and a registry that gives widgets names.
3. **[The rule tree](post:col-aca-4-rule-tree)**: a matching rule is a Composite tree whose leaves are string-matching strategies and whose data arrives through injected Context objects; plus an older constraint tree of a completely different shape that had to be hung inside it.
4. **[The table widget](post:col-aca-5-treeview)**: tens of thousands of rows that have to scroll smoothly in Tkinter; the first version stacked three mixins, a year later it was torn down and rewritten as a facade plus plugins.

The last episode is the [summary table](post:col-aca-6-retro): for each line, what was chosen, why, what it costs in hindsight, and what I would do now.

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
