On 25 July 2025 I changed how each module window hands its result back to the main window, from a direct call to an event, and put "Beautiful. Learnable" in the parentheses of the commit message. I genuinely thought it was beautiful. Eleven months later, the `events/agent.md` and `FSM/agent.md` written for a coding agent list eight notes about the same mechanism, and the first one is "silent failure".

In this post I want to explain how I wired the main window: each of the four sections builds its content with a state machine, sections notify each other through events, and the button-unlock rules live in one object. I start with the problem I had to solve, then which combination I chose and why, and finally where a few of the costs on that list came from.

A little background first. ACA is the Tkinter desktop tool I wrote in the lab in 2025 to map inconsistently written institution names onto standard names (authority control); the [previous post](post:col-aca-1-why) says what it is. The main window has four collapsible sections on the right: section one holds the data to be matched (A), section two the authority table (B), section three the matching or cleaning result (E), section four the merged result (H); on the left, five buttons C, D, F, G, H each open a module window. This layer is entirely my code; I later extracted the event bus into a public package, and handed the 2026 upgrade checks and the `agent.md` files to a coding agent.

## The problem

[![ACA main window v2: a column of buttons C, D, F, G, H on the left; four collapsible sections on the right, sections one and two already showing tables with header checkboxes; sample data.](assets/posts/col-aca-2-fsm-bus/shot-main-window.webp)](assets/posts/col-aca-2-fsm-bus/shot-main-window.webp)

The button rules:

| Button | Lights up when |
|:--|:--|
| C pre-clean, G post-clean | A or B has ticked columns |
| D match, F authority clean | A and B both have ticked columns |
| H merge | A and B both ticked, and section three already holds data |

Each section has its own life cycle: it starts as a "please load data" panel (A, B) or an empty frame reading "nothing here" (E, H), and after a load or a result it becomes a table whose columns can be ticked. So three things need wiring: the buttons must know the tick state of four sections and the life cycle of section three; a module window must send its result back to some section; a section that changed must tell the outside.

In v1 I forced this together with Notebook tabs and a singleton page manager, and left myself a comment above the class while writing it: "This Code Will Have To Be Refactor Again !!".

## What was mine to decide

| Option | Cost |
|:--|:--|
| Direct calls everywhere: the table calls the button panel on a tick, the FSM calls the container on a change | The table must know the button panel, the FSM must know the container, components import each other. The main window owns every component anyway, so wiring it there would have worked |
| Events everywhere, module results returned as events too | That was v1: every receiver first has to ask "is this for me?" |
| A boolean flag per section instead of a state machine | Three states, two one-way transitions; a boolean is enough. The state machine adds a name and one fixed place where the event is fired |
| Tkinter's own virtual events | No home-made bus, but the event is bound to a widget and carrying data takes a detour. I did not seriously compare this one back then; it is a judgment I am adding now |

What I finally chose is a combination of four things: a transition-table state machine for the life cycle inside a section; a home-made event bus carrying "section changed" and "column ticked", where the sender does not know the listener; `ModuleButtonsProxy`, which knows the four sections and five buttons and is the only home of "D lights up only when A and B", so it is really a Mediator; and an injected callback for module results, one-to-one, fixed direction, no broadcast. Honestly, the reason at the time was those two words in the commit message: the line that fires an event is clean, and I wanted to learn this. Looking back, it paid off in exactly one place: the table widget does not know the buttons, so when the table was replaced wholesale a year later the main window barely changed (details under "How far it is verified").

Not mine this time: the module split A to I and the five-layer diagram were set in June (previous post); the bus switching to weak references in 0.9 and refusing lambda subscriptions in 0.9.1 were later changes on the package side; the line-by-line check for lambda subscriptions across the codebase during the 2026 upgrade was something I handed to a coding agent.

## What I did

### One: the life cycle inside a section is a state machine

[![UML state diagram of WidgetBuilderFSM: the start enters NULL; the action of transit(INIT_SCENE) builds the loader panel in sections A and B and an empty hint frame in sections E and H; the action of transit(WITH_DF_LOADED, df) builds the infinite-scroll Treeview and registers df in GlobalDFSingletonManager; after each successful transition TriggerEvent fires the matching OnFSMUpdateN; unregistered transitions only print an error without raising, and there is no transition back.](assets/columns/aca/fsm-states.en.svg)](assets/columns/aca/fsm-states.en.svg)

On 24 July I first wrote three versions in `exps/FSM/` to compare: enum states with hard-coded nested dicts; string states with a `(from, to) → action` transition table plus `on_enter`/`on_exit`; the same with actions that take parameters. For the `WidgetBuilderFSM` I wired into the main window that day, I took the transition table, dropped `on_enter`/`on_exit`, and added one difference: the action returns a widget, which the machine stores in `my_widget`.

Three states, two transitions. The action into `INIT_SCENE` builds a drag-and-drop loader panel in A and B and an empty frame in E and H; the action into `WITH_DF_LOADED` builds the table with header checkboxes and registers the DataFrame in the data layer. `transit()` does three things: look up `(current, target)` in the table; if present, change state and call the action to build the widget; finally fire on the bus the event class given at construction, one per section, `OnFSMUpdate1` to `OnFSMUpdate4`. The section's container subscribes to its own event and, on receiving it, packs `fsm.my_widget` into a scrollable frame. I deliberately made "the machine built new content" and "the container put it on screen" two objects with one event between them.

### Two: an event bus between sections, a callback for results

[![UML sequence diagram with seven lifelines: user, section A's FSM, event bus, section A's Section, ModuleButtonsProxy, Module D window, section E. After a file load the FSM moves to WITH_DF_LOADED and fires OnFSMUpdate1, the bus tells the Section to run reset_widget; ticking a column fires OnTableCheckboxSelected and the bus tells the Proxy to unlock D and F; pressing D makes the Proxy build Module D's Toplevel directly and pass export_callback; when matching finishes Module D calls export_callback directly to set_data the result into section E. Dashed lines are events, solid lines direct calls.](assets/columns/aca/event-flow.en.svg)](assets/columns/aca/event-flow.en.svg)

The bus is the `SingletonEventManager` I wrote myself on 10 July, extracted into a standalone package that September; ACA now uses the public [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK) 0.9.1. Three methods: `RegisterEvent(event class, callback)`, `UnregisterEvent`, `TriggerEvent(event instance)`. The event class itself is the topic, with no string names; `IEventBase` is a signal with no data, `IParsEventBase` is a `@dataclass` whose callback receives the whole instance.

One line in the diagram departs from "events everywhere": a module window sends its result back through an injected callback. When `ModuleButtonsProxy.run_module()` opens a module window it passes section three's `set_data` as `export_callback`, and the module calls it directly when done. The default when no callback is passed is `raise NotImplementedError("Please Connect The Correct Callback …")`; a miswired module blows up at once, and I meant it to.

### Three: a third pattern, one singleton holding four tables

`GlobalDFSingletonManager` is the only place in the program that holds tables: one `dict[str, DataFrame]` whose keys are pinned to `Literal["SectionA", "SectionB", "SectionE", "SectionH"]`. A and B are put in by the section's state machine on load, and modules C and G modify them in place (`get_data` returns the reference); E is put in from a D or F result and replaced wholesale on the next run; H feeds export. The usual way is to hang the df on the main window and pass it around as a parameter; the singleton buys module windows that need not know the main window, at the cost that who changed A, and when, is invisible from the types.

## How far it is verified

- Who fires and who listens is visible nowhere in the code as a whole. While writing this post I put it together myself with `git grep "TriggerEvent\|RegisterEvent"`: `Events.py` and `UIEvents.py` define 31 event classes; 16 are both fired and listened to, just over half. The unused ones cluster in the per-section tick events (7) and the table updates inside module windows (4). The extras do not break anything, but everyone who takes over has to check first whether they are alive; that is a burden I left behind.

| Category | Count | In use |
|:--|--:|:--|
| Section content updates: `OnFSMUpdate` (base), `OnFSMUpdate1`–`4` | 5 | 4 |
| Column tick `OnTableCheckboxSelected` (with data) | 1 | 1 |
| Column tick, one per section, no data | 7 | 0 |
| Table updates inside module windows | 6 | 2 |
| Module H's four modes | 6 | 4 |
| v1 main window | 1 | v1 only |
| Automation framework (next post) | 5 | 5 |

- The boundary did its job once for real: when the table widget was replaced wholesale in 2026 (see [the post on the table widget's rewrite](post:col-aca-5-treeview)), the main window changed three imports, because the table widget never knew the buttons existed. I do not want to give the bus all the credit, though: the main window injecting a callback would give the same boundary (first row under "What was mine to decide").
- For the upgrade to 0.9.1 I had a coding agent check line by line: no lambda subscriptions anywhere, no event instances passed as topics, every subscription a bound method of a long-lived object (window, container, Proxy), so weak references are safe for ACA; each item came with its check method.
- What I missed: the data layer's `reset_data` and `add_listener` have zero call sites in production code, so "who to notify when a table changes" was something I designed and never used, and tables are swapped by the state machine rebuilding the widget; reloading a file into A or B should go through `reset_data`, but in the factories I wrote `init_data` (which raises on an existing key); this layer also has no automated tests.

## Costs and what is not done

- Silent failure: `transit()` only `print`s on an unregistered transition and does not raise. When the screen does not update, this is the first suspect.
- Four event classes differing only by name, where one event carrying `section_index` would do; seven more per-section tick events are neither fired nor listened to.
- A delayed-event system nobody uses, `DelayEventBusManager` (to replay for listeners that appear after the event): no production code imports it, and its first call raises `KeyError`. I wrote it myself and never used it after.
- There is a state machine, yet the same method decides whether section three is ready with `isinstance`, while button H's rule asks the FSM; both styles coexist.
- Table updates inside a module window also go through events, with sender and listener in the same window, where one callback parameter would do.
- `run_module()` maps A, B, E, H by index `[0]`–`[3]`, with the comment "a little danger, if the workflow is changed, will be broken".
- If I rewrote it today, I would make the main window the composition root (it creates the components and wires them together): a section's state is one enum plus one callback, with undefined transitions raising; button rules are [one function plus one dictionary](post:col-dpp-4-drivers); the bus stays only where a boundary is truly crossed (the automation framework reporting status, module H's four modes).

## Next

The most reasonable use of the event bus in ACA is letting a runner with no screen report "this is how far I got". The [next post](post:col-aca-3-command) is about that runner: one JSON file, sixteen kinds of Command, a Runner polling with `app.after`, and the "STOP" in a commit message.
