The commit message of 2025-10-29 reads: "feat, STOP: successfully integrate AutoAPIModule with ACA, however, i think we should reconsider using a easier method or not". At the moment it was connected, I had already written down my own doubt.

This episode is about the thing that got connected: an automation framework that lets a Tkinter screen be driven by one JSON file. It was written in one week, 2025-08-20 to 08-26: sixteen kinds of command, a factory, a runner that polls with `app.after`, and a register that gives widgets names. First what it looks like and which decisions I still think were right, then what that "STOP" was actually about.

## What was wanted: one JSON file that runs the screen

`api/agent.md` states the purpose as "batch processing, regression testing, unattended flows": once the main program is up, a list of commands runs in the background and imitates a user filling forms, clicking buttons, picking from drop-downs, waiting for events, closing pop-ups. A script looks like this:

```json
{ "tasks": [
  { "command_type": "fill_text",    "widget_name": "root_entry", "content": "abc" },
  { "command_type": "click_button_and_handle_popup", "widget_name": "root_run", "popup_title": "Done" },
  { "command_type": "wait_for_widget_enabled", "widget_name": "root_export", "timeout": 15 },
  { "command_type": "log_message",  "msg": ["info", "done"] }
] }
```

There are three ways to load one, in `api/tests/facade_config_app_executor.py`: a path on the command line reads that file; no path but a built-in default config uses the default; neither opens a file dialog. `main2_api.py` builds the main window, builds an `ActivatorClass`, calls `run_automation(config)` on a background thread, then enters `mainloop`.

Why this was wanted is written nowhere in the repository. The most likely motive: the same flow took seven or eight clicks every time and I wanted to replay it 【inferred】.

## A framework grown in one week

The whole picture first, then the parts:

[![Overview of the Command automation framework: from the left, the JSON script, CommandFactory looking up _COMMANDS_MAP, AutomationRunner polling with app.after, WidgetManager finding widgets by name; below, every Command class and the Windows dependencies; at the bottom the five CommandAutomation events.](assets/posts/col-aca-3-command/ink-command-automation.svg)](assets/posts/col-aca-3-command/ink-command-automation.svg)

The scale of that week has numbers in the progress deck of 2025-08-19 (the block was called "Module J2: Auto-API" then): phase one, 47 versions, 2,446 lines, 23 files touched, marked "success"; phase two, 870 lines, 17 files, "in progress"; phase three, "integrate the structure into ACA proper", not started. The same page sums the week's three items as 1,532 + 2,446 + 870 = 4,848 lines, with "a record" written next to it. `git log -- src/hyper_framework/api` on `dev` shows 48 commits in total, 39 of them between 2025-08-20 and 08-26. The numbers are here not as a boast but as the control group for the "STOP" section below: 4,848 lines in one week, and after integration into the product only four more commits ever touched it.

[![UML class diagram of the automation framework: the ICommand interface has execute and a static from_config; ITkWidgetCommand holds one widget, with FillText, InsertText, ClickButton, CheckboxSetting, OptionSelect and Scroll below it; the asynchronous commands WaitSecond, Login, GenerateFile, FindToplevel and ClickButtonAndHandlePopup implement ICommand directly, start a multiprocessing.Process in execute and hand it to runner.wait_for_async_result; the polling commands WaitForWidgetEnabled and WaitForEventTriggered poll with app.after and set runner._is_waiting themselves; CommandFactory looks up _COMMANDS_MAP and calls from_config; AutomationRunner holds the command generator and an urgent queue, emits the CommandAutomation events and hands async results to an IAsyncResultHandler; WidgetManager registers widgets in a static dict and a WeakValueDictionary.](assets/columns/aca/command-classes.svg)](assets/columns/aca/command-classes.svg)

The parts and their files:

| Part | File | Role |
|:--|:--|:--|
| `ICommand` | `api/core/CommandBase.py` | two methods: `execute()` and a static `from_config(config, widget_manager, runner, app)`. Each command parses its own parameters |
| `ITkWidgetCommand` | same | receives its widget at construction and keeps it in `_widget`, so execution never searches |
| sixteen concrete commands | `api/APICaller.py` (1,222 lines) | table below |
| `CommandFactory` | `api/handlers/CommandFactory.py` | one `dict[str, type]` named `_COMMANDS_MAP`; find the class, call its `from_config` |
| `AutomationRunner` | `api/handlers/AutomationRunner.py` | the engine: a generator yields commands in order, a `_task_queue` lets outsiders cut in, the main loop is chained with `app.after` |
| `WidgetManager` | `api/managers/UIManagers.py` | the register that gives widgets names |
| `AutoCommandToplevelBase` | `api/core/WindowBase.py` | base for an automatable Toplevel: registers itself in `WidgetManager` at construction, unregisters in `destroy()` |
| `IAsyncResultHandler` and five implementations | `api/APIResultHandler.py` | after an async command ends, the handler is looked up by `task_type` and returns a `bool` that decides whether the flow continues |
| five events | `events/UIEvents.py` | `CommandAutomationStart`/`Completed`/`Finished`/`Error`, and `WaitForEventSuccess(id_mark)` |

The sixteen commands fall into three groups:

| Group | Commands | How they wait |
|:--|:--|:--|
| synchronous, act on a widget | `fill_text`, `insert_text`, `click_button`, `checkbox_setting`, `option_select`, `scroll`, `log_message`, `close_window`, `fill_secret_text` | done when they return |
| asynchronous, spawn a process | `wait_seconds`, `login`, `generate_file`, `find_toplevel`, `click_button_and_handle_popup` | a `multiprocessing.Process` plus a `Manager().dict()` as result container, handed to `runner.wait_for_async_result()` |
| polling, no process | `wait_for_widget_enabled`, `wait_for_event_triggered` | check every 100 ms with their own `app.after(100, …)`, emit `CommandAutomationError` on timeout |

The "sixteen" in the table above are the ones registered in `_COMMANDS_MAP`, the ones a script can name. `APICaller.py` actually holds 20 Command classes, 22 with the two bases in `CommandBase.py`; laid out in full, the unregistered ones say more about the state of that week than the registered ones:

| Status | Classes | Count |
|:--|:--|--:|
| base | `ICommand`, `ITkWidgetCommand` | 2 |
| registered, synchronous | `FillText`, `InsertText`, `FillSecretText`, `ClickButton`, `CheckboxSetting`, `OptionSelect`, `Scroll`, `SystemLog` (key `log_message`), `ForceCloseToplevel` (key `close_window`) | 9 |
| registered, asynchronous (spawns a process) | `WaitSecond`, `Login`, `GenerateFile`, `FindToplevel`, `ClickButtonAndHandlePopup` | 5 |
| registered, polling | `WaitForWidgetEnabled`, `WaitForEventTriggered` | 2 |
| written, not registered | `LogMessageCommand` (duplicate of `SystemLog`), `InteractWithToplevelCommand` | 2 |
| marked deprecated | `HandlePopupCommand` (docstring: "from a YAGNI point of view it should be deleted") | 1 |
| empty shell | `TreeViewManipulatorCommand` (docstring: "not developed for now, but the abstract interface is kept") | 1 |

Of the 22, 16 are usable, 4 should not be there, 2 are interfaces. The `target=` of the five async commands is a `@staticmethod` in every case (`_perform_wait_static`, `_perform_login_static`, `_generate_file_static`, `_find_window_static`, `_handle_popup_static`). That is not style: on Windows `multiprocessing` starts children by spawn, so the target has to be something module-level and picklable, and a bound method dragging a Tk object along will not go through. Add `FindToplevel` and `ClickButtonAndHandlePopup` closing a `messagebox` through `win32gui.FindWindow` / `PostMessage(WM_CLOSE)`, and the whole of `api/` is tied to Windows at the import line; packaged as an executable it also needs `multiprocessing.freeze_support()`, or each child re-runs the main program.

The runner's main loop is the heart of the framework:

[![Flowchart of the AutomationRunner main loop: start_automation enters _run_next_command; first check whether _task_queue holds an externally added task, if so pop the first and let CommandFactory build the command, otherwise take the next from the generator, and when the generator is exhausted emit Finished and stop; with a command in hand emit Start and call execute; if _is_waiting is not True emit Completed and schedule the next run with app.after 10 or 500 ms; if waiting, check every 100 ms whether the subprocess is alive, then look up _ASYNC_COMMAND_HANDLERS_MAP and call handler.handle, where True emits Completed and continues while False or any exception emits Error and stops.](assets/columns/aca/runner-loop.en.svg)](assets/columns/aca/runner-loop.en.svg)

Two modes: `RUN` leaves 10 ms between commands, `DISPLAY` leaves 500 ms so a person can watch the screen move. The whole flow opens no second Tkinter thread; every widget operation happens on the main loop, scheduled with `after`. That part is right: Tkinter does not allow widgets to be touched from another thread.

**The usual way** is a background thread that runs the script and hops back to the main thread with `after_idle` whenever it touches a widget. **My way** was to schedule the whole flow with `app.after` and open no second thread; every wait (is the child process still alive, has the widget been enabled, has the event arrived) re-schedules itself every 100 ms. Both run under Tkinter; they differ in how they fail. A background thread that forgets to hop back produces an occasional `RuntimeError: main thread is not in main loop`, or a screen that silently does not update, and only under certain timings; a failure in an `after` chain is deterministic, one callback raises and the run stops at that step with a `CommandAutomationError`. The cost is that every kind of "wait" has to be written as a small self-rescheduling state machine, and the runner reads worse than a `for` loop: `_run_next_command` has three `after` exits in one method (10 ms, 500 ms, 100 ms). `AutomationRunner.py` imports both `threading` and `multiprocessing` at the top, and `_check_async_result` accepts either through `isinstance`, to leave a road open for switching to threads later; that road was never taken.

## Decisions I still think were right

- **The script is data.** JSON can be saved, handed to someone, put under version control, diffed. Of the four selling points of the Command pattern (queueing, logging, undo, macros), the one "a request turned into an object can be stored" is the one genuinely delivered here.
- **Each command parses its own parameters.** `CommandFactory.create_command` finds the class and hands the whole `config` to `from_config`; the factory understands no parameter. A comment in the code says "this is the key fix: let the command class's static from_config handle all parameters itself", so an earlier factory had tried to unpack them. Adding a command means two edits: write the class, add one line to `_COMMANDS_MAP`.
- **Start the listener before pressing the button.** `tkinter.messagebox` blocks the main thread; closing it after it appears is too late. `ClickButtonAndHandlePopupCommand.execute()` first starts a subprocess that waits for the title with `win32gui.FindWindow` and sends `PostMessage(WM_CLOSE)` when found, and only then calls `widget.invoke()`. The earlier `HandlePopupCommand` is marked deprecated, its docstring saying "from a YAGNI point of view it should be deleted".
- **Stop on failure.** A handler returning `False`, a command that fails to build, an exception during execution: all three emit `CommandAutomationError` and set `_is_running` to `False`. No retries.
- **Short-lived widgets are registered weakly.** `WidgetManager` keeps two books: main-window widgets in a plain dict, Toplevel widgets in a `weakref.WeakValueDictionary` that empties when the window closes; `AutoCommandToplevelBase.destroy()` adds an explicit unregister on top.
- **Passwords stay out of the script.** `fill_secret_text` opens an input box for a person to type into; the JSON holds only the field's description.

## Why this combination and not another

The combination is: Command (a request as an object) plus Simple Factory (one dict lookup) plus Service Locator (`WidgetManager` finds widgets by name) plus Observer (run state emitted on [last episode's](post:col-aca-2-fsm-bus) bus) plus a handler table (async results find an `IAsyncResultHandler` by `task_type`). The other combinations available then:

| Option | How | Why not, and how it looks now |
|:--|:--|:--|
| coordinate RPA | `pyautogui` and the like, clicking screen coordinates | breaks when a window moves or the resolution changes; and we have the widgets in-process and can `invoke()` them, no screen needed |
| one Python script | `[(widget.invoke, ()), (entry.insert, (0, "abc"))]`, a list and a loop | functionally almost equivalent, minus the JSON, the factory and `from_config`. The only differences are "can someone who does not write Python write a script" and "can it be stored as data". Whether such a user existed is recorded nowhere 【inferred】 |
| extract a service layer first | pull each module's logic out of its Toplevel into plain functions and let the script call functions, never widgets | this is the right direction. But at the time the module logic was glued to the screens (episode 4's `main_outer_caller` is one of the few extracted exceptions), it would not come loose, so I took the costlier "operate the widgets" road |

The three-plus-three comparison: Command plus Factory plus Service Locator against a service layer plus a function list plus direct calls. The former can start while the logic is still glued to the screen; the latter requires paying off technical debt first. I chose the former; the cost is below.

## What the "STOP" was about

After wiring `api/` into ACA I ran one `git grep`, and the result is the most important paragraph of this episode:

- The main window builds a `WidgetManager` only when `ON_AUTO_MODE` is true, and registers exactly one name: `"root"`.
- **Not one Toplevel in ACA's production code inherits `AutoCommandToplevelBase`.** Module D's `ModuleDF_UIFrame_Toplevel` inherits `tk.Toplevel`.
- The event `wait_for_event_triggered` waits for, `CommandAutomationWaitForEventSuccess`, is emitted nowhere in production; the only emitter is the test script `api/tests/exp02_advanced/type_ii_toplevel.py`.
- After the integration, `api/` was touched by four commits: an SDK upgrade, switching the singleton to the SDK version, adding `agent.md`, a clean-up. No new feature.

In other words: the framework runs, and the five demo Toplevels in the test scripts can be driven by it, but ACA's own buttons have no names and a script has nowhere to take hold. "It connects" and "it is connected" are two different things, and the STOP is the moment I realised that: making it useful meant going back and converting every module window to the registrable base, while the easier method (extract the service layer first) was already in plain sight.

## Other things that look overdone now

- **Waiting three seconds spawns a process.** `WaitSecondCommand.execute()` starts a `multiprocessing.Process` to `time.sleep`, plus a `multiprocessing.Manager()`, which is a second child process, just for one shared dict. One line of `app.after(3000, …)` would do. The same shape is copied into `login`, `generate_file` and `find_toplevel`, each "one Manager plus one Process".
- **Demo code left in production modules.** The subprocess of `LoginCommand` hard-codes a test username and password; `GenerateFileCommand` writes a string to a file; `AuthManager` opens a `multiprocessing.Pool(4)` in its constructor and nothing uses it. These are left over from the 08-21 practice session on the async structure.
- **Private state reached into.** `WaitForWidgetEnabledCommand` and `WaitForEventTriggeredCommand` write `self._runner._is_waiting = True` and call `self._runner._run_next_command()` directly. The runner should offer a `wait_until(predicate, timeout)` instead of letting commands reach inside.
- **The events module depends back on the command module.** `events/UIEvents.py` does `from src.hyper_framework.api.APICaller import ICommand` for a type annotation, so `events` and `api` import each other. `agent.md` lists it as a circular-import risk.
- **Two copies of one thing, and an empty shell.** `LogMessageCommand` and `SystemLogCommand` do the same job and only the latter is in the map; `InteractWithToplevelCommand` is written but not registered; `TreeViewManipulatorCommand` is an empty shell whose docstring says "under YAGNI, not developed for now, but the abstract interface is kept". Keeping the interface already breaks that principle.
- **Finding a Toplevel goes round through Win32.** `FindToplevelCommand` waits for a window title with `win32gui.FindWindow`, and then `ToplevelFoundHandler` finds the Tkinter object back through `app.toplevel_instance` (an attribute the base class stuffs into the parent window at construction, with the comment "this should be improved"). Both sides live in the same process; `app.winfo_children()` would do. It also ties the whole framework to Windows.
- **No undo, no macros.** Commands have no `undo()` and there is no serialisation besides the JSON itself. Of Command's four selling points, one and a half are used here: storable requests, and the queue for cutting in.

## What I would do now

- Extract the service layer first. Module D already has one: `main_outer_caller(df1, df2, config, …)` is a function that never touches the screen. Scripts call services; the screen is just another caller of the service, and "batch processing" then needs no window at all.
- For the part that genuinely needs to drive the screen (regression tests), keep the JSON and `from_config`, keep `WidgetManager`'s naming, but: make every wait a small `after`-driven state machine; give the runner a `wait_until`; drop `multiprocessing`.
- Name widgets on the first day the screen is written. `register_dynamic_widget` is one line per widget; it was not done because "finish the framework first, connect the screen later", which is the order reversed.

## Questions a senior engineer would ask

**Isn't this a home-made GUI test framework?**
Half of it is. The difference is that it runs inside the product, drives real windows, and can be shown to people (`DISPLAY` mode pauses 500 ms per step). But if the goal is only regression testing, creating a `Tk()` inside pytest and calling `widget.invoke()` and `update()` covers most of it, with no processes and no Win32.

**Async commands use subprocesses; how does the result come back?**
Through a `multiprocessing.Manager().dict()` as shared container: the child writes `result_container["result"]`, the runner checks `process.is_alive()` every 100 ms, then `join()`s and reads. It works, but every wait pays for two processes.

**Is the script cross-platform?**
No. `FindToplevel`, pop-up closing and `PopupManager` all go through `win32gui`/`win32api`. That matches ACA itself being Windows-only, but the framework layer need not have been tied.

**Who uses `add_task(is_urgent=True)`?**
`LoginResultHandler` and `FileGenerationResultHandler`: after a login or a file write ends, they cut in one `insert_text` that writes the message into the on-screen log box. It is the only use of "a handler can add commands while the run is going".

**What happened after the STOP?**
The branch was merged into `dev` on 2025-11-05 and not touched again. Its present state is "works, not plugged in": the framework is complete, and not one of ACA's own windows is registered.

## Next

What happens after the "run" button in module D is the hardest part of ACA and the place where I used the most patterns. [Next episode](post:col-aca-4-rule-tree): a matching rule is a Composite tree, its leaves are strategies, data arrives through injected Contexts, and an older tree of a completely different shape has to be hung inside it.
