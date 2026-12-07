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
