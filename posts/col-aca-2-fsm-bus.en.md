There is a commit from 2025-07-25 where I wrote "Beautiful. Learnable" in the parentheses of the message. That day I changed how each module window hands its result back to the main window, from a direct call to an event. Eleven months later, the `events/agent.md` written for a coding agent lists four "development notes" about the same mechanism, `FSM/agent.md` lists four more, and the first one is "silent failure".

This episode is about how the main window is wired: each of the four sections builds its content with a state machine, sections notify each other through events, and the button-unlock rules live in one object. First what it solved, then why this combination, and finally where those eight notes came from.

## The problem: four sections, five buttons, who needs to know whom

The v2 main window (`src/main_window/gui/main/main_window_v2.py`) has four collapsible sections on the right: section one holds the data to be matched (A), section two the authority table (B), section three the matching or cleaning result (E), section four the merged result (H). On the left are five buttons, C, D, F, G and H, with these rules:

| Button | Lights up when |
|:--|:--|
| C pre-clean, G post-clean | A **or** B has ticked columns |
| D match, F authority clean | A **and** B both have ticked columns |
| H merge | A and B both ticked, **and** section three already holds data |

Each section has its own life cycle: it starts as a "please load data" panel (A, B) or an empty frame reading "nothing here yet" (E, H), and after a load or a result it becomes a table whose columns can be ticked. The buttons need to know the tick state of four sections and the life cycle of section three; a module window needs to send its result back to some section; a section that changed content needs to tell the outside.

v1 (`main_window.py`) did this with Notebook tabs and a singleton page manager, with a comment above the class: "This Code Will Have To Be Refactor Again !!". It already had one event, `OnMainWindow1_TreeviewUpdateWithNewDF(module_name, new_df, run_mode)`, which let module windows push a new table into the matching tab. v2 split that path into two decisions.


## First, the five-layer diagram of 2025-06-24

The [previous episode](post:col-aca-1-why) mentioned the 24 June deck with its five layers: base, extension, bridge, data, user interface. By late July, when the v2 main window got its FSM, each had become something concrete (right column: where it lives in the code now):

| Layer on the deck | What it was meant to be | Where it landed |
|:--|:--|:--|
| Base ("the constitution") | change it and everything follows | event bases and the bus, exceptions, logger, extracted into `isd_py_framework_sdk` in 2025-09; the base of `WidgetBuilderFSM` |
| Extension ("the laws") | where features grow | `hyper_framework/api/` (automation, [next episode](post:col-aca-3-command)), `llm_service/`, the matching and cleaning strategies in `lib/` |
| Bridge | turns a request into a command | `ModuleButtonsProxy`: listens to tick events, decides buttons, injects callbacks when opening module windows |
| Data | who owns the tables | `GlobalDFSingletonManager`, four keys (section below) |
| User interface | display | `main_window/gui/`: main window v2, the four `ToggleSectionFrame`s, the module windows |

The six steps (request → command → ask for data → send data → return result → display) map onto v2 as: the user ticks a column (request) → event to the Proxy (command) → the module window takes a df from `GlobalDFSingletonManager` (ask for data) → matching (data to the algorithm) → `export_callback` (result) → section three's FSM moves to `WITH_DF_LOADED` (display). Not one of the five layers or six steps turned out to be superfluous, and not one of them is a folder name in the code either; they were the basis for the cut, not the directory tree.

[![ACA main window v2: a column of buttons C, D, F, G, H on the left; four collapsible sections on the right, sections one and two already showing tables with header checkboxes, sample data.](assets/posts/col-aca-2-fsm-bus/shot-main-window.webp)](assets/posts/col-aca-2-fsm-bus/shot-main-window.webp)

## Decision one: a state machine for the life cycle inside a section

On 2025-07-24 I wrote three versions in `exps/FSM/` to compare: `FSMBase` with enum states and transitions hard-coded in nested dicts; `FSM2_1` with string states, a `(from, to) → action` transition table and `on_enter`/`on_exit`; `FSM2_2` the same but with actions that take arguments. The `WidgetBuilderFSM` wired into the main window the same day (`src/hyper_framework/FSM/tk_widget_builder_fsm_model_base.py`) took the transition table of versions two and three, dropped `on_enter`/`on_exit`, and added the one difference that matters: **the action returns a widget**, which the machine stores as `my_widget`.

[![UML state diagram of WidgetBuilderFSM: the initial state enters NULL; the action of transit(INIT_SCENE) builds the loader panel in sections A and B and the empty placeholder frame in sections E and H; the action of transit(WITH_DF_LOADED, df) builds the virtual-scrolling Treeview and registers the df in GlobalDFSingletonManager; after every successful transition the matching OnFSMUpdateN is triggered; an unregistered transition only prints an error and does not raise, and there is no transition back.](assets/columns/aca/fsm-states.en.svg)](assets/columns/aca/fsm-states.en.svg)

Three states, two transitions, and three factory functions that decide what the initial screen looks like:

| Factory | Sections | Built at `INIT_SCENE` | Built at `WITH_DF_LOADED` |
|:--|:--|:--|:--|
| `get_section_ab_definition` | A, B | drag-and-drop loader panel, `create_data_loader_panel` | table with header checkboxes, then `init_data("SectionA"/"SectionB")` |
| `get_section_df_definition` | E | empty frame, `create_empty_content_frame` | `my_widget.destroy()` first, then the table, `init_data("SectionE")` |
| `get_section_h_definition` | H | same | same, `init_data("SectionH")` |

`transit()` does three things: look up `(current, target)` in the transition table; if present, change the state and call the action to build the widget; finally `SingletonEventManager().TriggerEvent(self._eventmanager_class_type())`, that is, emit the event class given at construction. Each section gets its own class: `OnFSMUpdate1` through `OnFSMUpdate4`.

The section container, `ToggleSectionFrame`, subscribes to its own event at construction and runs `reset_widget()` when it arrives: it packs `fsm.my_widget` into the scrollable frame. So "the machine built new content" and "the container put it on screen" are two objects with an event between them.

## Decision two: an event bus between sections

The bus is the `SingletonEventManager` I wrote on 2025-07-10, extracted into a package on 2025-09-01; ACA now uses version 0.9.1 of the public [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK). The interface is three methods: `RegisterEvent(event class, callback)`, `UnregisterEvent(...)`, `TriggerEvent(event instance)`. Events have two bases: `IEventBase` is a signal without data, its callbacks take no argument; `IParsEventBase` is a `@dataclass`, its callbacks receive the whole instance. The topic is the event class itself; there are no string names.

Who publishes and who listens in ACA is a table I only assembled with `git grep` while writing this:

| Event | Publisher | Subscriber |
|:--|:--|:--|
| `OnFSMUpdate1`–`4` (no data) | the four section FSMs, after a successful `transit()` | the matching `ToggleSectionFrame.reset_widget` |
| `OnTableCheckboxSelected(module_key, column_name, is_selected)` | the table's header checkbox, turned into an event by the FSM's `module_selector_cb` | `ModuleButtonsProxy.checkbox_selected_event_handler` |
| `OnModuleD_ResultTreeviewUpdate(dfs)`, `OnModuleF_…` | the function-applier component inside the D/F module window | the result table of the same window |
| `ModuleH_OnRefillDf1`/`Df2`, `OnInnerMerge`, `OnGetYesResult` (no data) | module H's function applier, by the mode the user picked | four handler methods in the same component |
| `OnMainWindow1_TreeviewUpdateWithNewDF` | module windows C/D/F/H | the v1 main window (nobody in v2) |
| `CommandAutomationStart`/`Completed`/`Finished`/`Error` | the automation framework | the main window's four log methods (next episode) |

Counting every event class in `events/Events.py` and `events/UIEvents.py` (`grep "^class "`) gives 26 plus 5, 31 in all, in six groups; fewer than half are actually published and subscribed to:

| Group | Events | Count | In use |
|:--|:--|--:|:--|
| Section content updated | `OnFSMUpdate` (base), `OnFSMUpdate1`–`4` | 5 | 4 |
| Column ticked | `OnTableCheckboxSelected` (with data) | 1 | 1 |
| Column ticked, one per section, no data | `OnATableCheckboxSelected`…`OnHTableCheckboxSelected` (no E) | 7 | 0 |
| Table updates inside module windows | `OnModuleD/F/H_MainWindowTreeviewUpdate`, `…_ResultTreeviewUpdate` | 6 | 2 |
| Module H's four modes | `OnModuleH_MergeTableBase` (base), `ModuleH_OnRefill`, `OnRefillDf1`, `OnRefillDf2`, `OnInnerMerge`, `OnGetYesResult` | 6 | 4 |
| v1 main window | `OnMainWindow1_TreeviewUpdateWithNewDF` | 1 | v1 only |
| Automation framework (`UIEvents.py`) | `CommandAutomationStart`/`Completed`/`Finished`/`Error`/`WaitForEventSuccess` | 5 | 5 |

Of the 26 classes, 7 have never been published and 2 exist only to be inherited from. The number sits here because it says more precisely than any adjective what "the events folder came before the need" means.

[![UML sequence diagram with seven lifelines: user, section A's FSM, event bus, section A's Section, ModuleButtonsProxy, the Module D window, section E. After a file is loaded the FSM moves to WITH_DF_LOADED and emits OnFSMUpdate1, the bus tells the Section to run reset_widget; ticking a column emits OnTableCheckboxSelected and the bus tells the Proxy to enable D and F; pressing D makes the Proxy construct the Module D Toplevel directly with an export_callback; when matching finishes Module D calls export_callback directly, which set_data's the result into section E. Dashed lines are events, solid lines are direct calls.](assets/columns/aca/event-flow.en.svg)](assets/columns/aca/event-flow.en.svg)

One thing on that diagram deserves attention: **a module window sends its result back to a section not through an event but through an injected callback**. When `ModuleButtonsProxy.run_module()` opens a module window it passes section three's `set_data` as `export_callback`; the module calls it directly when done. The constructor of `ModuleWindowBase` reads `self._update_main_window_treeview_cb = on_send_df_back_callback or self._update_main_window_treeview`, and the fallback's body is `raise NotImplementedError("Please Connect The Correct Callback To Send Data !!")`. Wiring it wrong blows up immediately, by design.

### The data layer: the life cycle of four keys

`GlobalDFSingletonManager` (`hyper_framework/data_manager/`) is the one place in the program that owns tables: a singleton, one `dict[str, DataFrame]`, four keys pinned in the type as `Literal["SectionA", "SectionB", "SectionE", "SectionH"]`. How the four keys come and go:

| key | Who puts it in | Who reads | Who changes it |
|:--|:--|:--|:--|
| `SectionA`, `SectionB` | the FSMs of sections A and B, in the `WITH_DF_LOADED` action: `init_data("Section"+run_mode, df)` | the windows of modules C, D, F, G, H | modules C and G **change it in place** (`get_data` returns the reference; the docstring says "C and G will directly update A or B, so no need to generate a new table for them") |
| `SectionE` | section three's FSM, after D's or F's `export_callback` | module H | not changed; running D or F again replaces it whole |
| `SectionH` | section four's FSM, after H's result | export (I) | not changed |

The API has four methods: `get_data` returns the reference; `init_data` raises `WrongImplementationException` on an existing key; `reset_data` does `del`, then `gc.collect()`, then stores the new table and notifies the callbacks registered through `add_listener`; and the docstring of `add_listener` still reads "not sure whether to add it myself, or whether anyone who wants the df should just be given one". `git grep` says: `init_data` has three call sites (the three FSM factories), `reset_data` and `add_listener` have **zero** call sites in production code. So the item below, "reloading should go through `reset_data` but the factories call `init_data`", is not a slip; the listener mechanism was never wired up. The data layer was designed to tell someone when a table changes, and the telling never happened once; a table is replaced by the FSM rebuilding the widget.

**The usual way** is to hang the df on an attribute of the main window and pass it around as a parameter. **My way** was a singleton data layer. What it buys is that module windows need not know the main window (a key is enough); what it costs is that `get_data` hands out references and C and G edit in place, so who changed A and when is invisible in the types. The `gc.collect()` line was added, 【inferred】, after being stuck once on a table of several hundred thousand rows; it lives in `reset_data`, which nobody calls.

## Why this combination and not another

The real combination has four parts, not two:

1. **A State-style machine** for the life cycle inside a section (closer to the [transition-table](post:col-dpa-4-behavioral) flavour than to one class per state).
2. **An event bus** carrying "a section changed" and "a column was ticked" to listeners the publisher does not know.
3. **`ModuleButtonsProxy` is really a Mediator**: it knows four sections and five buttons, and rules like "D lights only when A and B" live only there. When [atlas episode 6](post:col-dpa-6-lookalikes) separates Observer, Mediator and Event Bus it says: if one place has to spell out "when A changes, B greys out", that is a Mediator. This is one.
4. **Injected callbacks** carry results back: one-to-one, fixed direction, nothing to broadcast.

Against the other combinations available at the time:

| Option | How | What it loses or adds |
|:--|:--|:--|
| Direct calls everywhere | the table calls the button panel on a tick; the FSM calls the container on a change | the table has to know the button panel and the FSM the container, components import each other. But the main window owns every component anyway, so it could do the wiring |
| Events everywhere | module results also returned by event | v1 did this (`OnMainWindow1_TreeviewUpdateWithNewDF` with `module_name` and `run_mode`), and every receiver first had to ask "is this for me" |
| One boolean flag | `has_df: bool` instead of a machine | three states and two one-way transitions; a boolean is genuinely enough. The machine adds a name (`WITH_DF_LOADED`) and one fixed place where the event is emitted |
| Tkinter's own virtual events | `widget.event_generate("<<Loaded>>")` | no home-made bus. But virtual events are bound to widgets and carrying data is roundabout; wanting to write my own was also part of it 【inferred: no record of a comparison】 |

My reason at the time is in the commit message ("Beautiful. Learnable"); in plain words, the line that emits the event is clean and I wanted to learn the technique. The one real benefit it bought: **the table component that gets ticked knows nothing about the buttons**, and when that component was replaced wholesale (episode 5) this boundary meant the main window changed three imports.

## What I did not see then and see now

All of these have a location:

- **Silent failure.** `WidgetBuilderFSM.transit()` only does `print(f"error: cannot go from {self._state} to {to_state}")` for an unregistered `(from, to)`; it never raises. When the screen does not update, this is the first suspect. The `FSM/agent.md` written in 2026 lists it as note number one.
- **Four event classes that differ only by name.** `OnFSMUpdate1`–`4` are four empty classes whose only difference is the name, because the bus uses classes as topics. One event carrying a `section_index` would do. The same file also holds `OnATableCheckboxSelected` through `OnHTableCheckboxSelected`, seven classes (there is no E) that `git grep` shows nobody publishes or subscribes to.
- **A delayed-event system nobody uses.** On 2025-07-16 I wrote `DelayEventBusManager` so that a listener appearing after the event could get a replay. No production code imports it; its `RegisterEvent` does `.append` on an uninitialised key of a plain dict, not a `defaultdict`, so the first call raises `KeyError`; and `Evoke` removes the callback from the list, so each event can be replayed once. A textbook YAGNI case, authored by me.
- **Subscriptions must be undone in pairs.** `ToggleSectionFrame.destroy()` and `ModuleButtonsProxy.__del__` both call `UnregisterEvent`. Since bus 0.9 switched to weak references a forgotten unsubscribe no longer leaks, but a new trap appeared: a lambda subscription is collected at once and fails silently. 0.9.1 simply rejects lambdas in `RegisterEvent`.
- **The same event class loaded twice.** Topics are classes; if `Events.py` is imported through two different paths, what `RegisterEvent` recorded and what `TriggerEvent` sends are two objects and the handler silently never fires. The `__module_debugger()` at the top of `Events.py`, which scans `sys.modules` for duplicate loads, was written for exactly this symptom.
- **Hard-coded indices.** `ModuleButtonsProxy.run_module()` maps `toggle_frame_sections[0]`–`[3]` to A, B, E, H, with a comment beside it: "a little danger, if the workflow is changed, will be broken".
- **A state machine, and still an `isinstance`.** In the same method, whether section three is ready is decided by `isinstance(widget_content, VirtualSimpleTreeViewWithHeaderCheckbox)`, not by asking the FSM's `current_state`. The rule for button H, meanwhile, does ask the FSM. Both styles coexist.
- **`init_data` can be called only once.** `GlobalDFSingletonManager.init_data` raises on an existing key; reloading a file in A or B should go through `reset_data`, but the factories call `init_data`.

## What I would do now

The main window already owns the four sections and five buttons; it is the composition root. Today I would:

- Keep an enum attribute for a section's state plus an `on_loaded` callback; raise on an undefined transition. The words "state machine" can stay, but the transition table has two rows, so let it be two rows.
- Make the button rules [one function and one dictionary](post:col-dpp-4-drivers): `{"D": lambda s: s.A and s.B, "H": lambda s: s.A and s.B and s.E_loaded}`, recomputed by the main window whenever any section changes. The Mediator stays; it just no longer listens through a bus.
- Keep the bus only for things that truly cross module boundaries and must not import each other. ACA has two: the automation framework reporting its run state (next episode) and module H's four modes. The remaining subscriptions become direct callbacks.
- When an event is emitted, carry data: one `SectionChanged(index, state)` class instead of four empty ones.

## Questions a senior engineer would ask

**Three states and you call it a state machine?**
It is a big word for it. Its real value was forcing me to write "what this section looks like right now" as one enum instead of scattered `if widget is None`. But as noted above, the same file still keeps an `isinstance` doing the same check, so that value was only half collected.

**The biggest problem with an event bus is that you cannot find who is listening. How did you handle that?**
Badly. The publisher-subscriber table above was assembled for this article with `git grep "TriggerEvent\|RegisterEvent"`; nowhere in the code can the whole picture be seen. Doing it now I would add a `describe()` to the bus that prints every registration, or simply use it less.

**A weak-reference bus drops the event when the subscriber is collected. Is that safe?**
Safe for ACA, because every subscription is a bound method of a long-lived object (a window, a container, the Proxy). The 0.9.1 upgrade was verified item by item: no lambda subscriptions anywhere in the code base, and no event instance passed as a topic. The verification is in `hyper_framework/ANALYSIS_ISD_SDK_MIGRATION.md`, carried out by a coding agent, with the check for each conclusion written next to it.

**Events are also used inside a module window (`OnModuleD_ResultTreeviewUpdate`), where publisher and subscriber are in the same window. Why not a direct call?**
No good reason. It is a by-product of the 2025-07-25 day when "every call becomes an event"; the publishing component and the listening table are built in the same `__create_widget`, and one callback argument would do. This is the "learn a tool, then hit every nail with it" example.

**Why not remove the bus altogether?**
Because next episode's `WaitForEventTriggeredCommand` depends on it, and so do module H's four modes; removing it means changing those too. Its present role, "the few lines that really cross a boundary", is the right one; it is just used in more places than it is needed.

## Next

The most reasonable use of the event bus in ACA is letting an executor with no screen of its own report "this is where I am". [The next episode](post:col-aca-3-command) is about that executor: one JSON file, sixteen kinds of Command, a runner that polls with `app.after`, and the word "STOP" in a commit message.
