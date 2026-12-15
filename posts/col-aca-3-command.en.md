On 29 October 2025 I wired the automation framework into ACA, and the commit message reads: "feat, STOP: successfully integrate AutoAPIModule with ACA, however, i think we should reconsider using a easier method or not". At the moment it was connected, I had already written down my own doubt.

In this post I want to explain the thing that got connected: an automation framework that lets a Tkinter screen be driven by one JSON file. I start with what it looks like and which decisions I still think were right, then what that "STOP" was actually about.

A little background first. ACA is the Tkinter desktop tool I wrote in the lab in 2025 to map inconsistently written institution names onto standard names (authority control); each matching run takes seven or eight clicks on screen. I wrote the framework in one week, 20 to 26 August of that year: sixteen kinds of command, a factory, a runner polling with `app.after`, and a register that names widgets, all my code; the event bus from the [previous post](post:col-aca-2-fsm-bus) is used here to report progress.

## The problem

The purpose I gave it was "batch processing, regression testing, unattended flows" (`api/agent.md` says the same): once the main program is up, a list of commands runs in the background and imitates a user filling forms, clicking buttons, picking from drop-downs, waiting for events, closing pop-ups. A script looks like this:

```json
{ "tasks": [
  { "command_type": "fill_text",    "widget_name": "root_entry", "content": "abc" },
  { "command_type": "click_button_and_handle_popup", "widget_name": "root_run", "popup_title": "Done" },
  { "command_type": "wait_for_widget_enabled", "widget_name": "root_export", "timeout": 15 },
  { "command_type": "log_message",  "msg": ["info", "done"] }
] }
```

I did not write down at the time why I wanted this; thinking back, the most likely reason is that the same flow took seven or eight clicks every time, and I wanted it replayable.

I wrote very fast that week: on 19 August I noted in my progress deck three phases adding up to 4,848 lines, marked "record broken"; of the 48 commits ever made to `api/`, 39 fall in that week. After it was wired into the product, `api/` was touched by only four more commits. Written fast, wired in little: that contrast is the setup for the "STOP" further down.

## What was mine to decide

| Option | Cost |
|:--|:--|
| Coordinate RPA (`pyautogui` clicking screen positions) | Breaks when a window moves or the resolution changes; and the widgets are in the same process, so `invoke()` is available directly |
| A Python list and a loop: `[(widget.invoke, ()), (entry.insert, (0, "abc"))]` | Almost equivalent in function, minus JSON, factory and `from_config`. The difference is whether someone who cannot write Python can write a script; and I never checked at the time whether such a user really existed |
| Extract a service layer first: pull module logic out of the windows into pure functions, and let scripts call the functions | The right direction. But the module logic was glued to the screens at the time and would not come loose |
| JSON scripts plus Command, Simple Factory, Service Locator and a runner polling with `app.after` | Work can start while the logic is still glued to the screen; the cost is a framework finished before any screen is connected |

I took the fourth (a Service Locator is a register that finds objects by name; here it registers widgets). Put side by side, it is Command plus Factory plus Service Locator against service layer plus function list plus direct calls: the former can start now, the latter has to pay down debt first.

A few things were not mine to decide: ACA runs only on Windows and must be packaged as a single executable, the hard requirement from the first post, so pop-ups are closed through `win32gui` and packaging needs `multiprocessing.freeze_support()`; Windows `multiprocessing` spawns child processes, so the target must be a module-level picklable object, which is why every async command's target is a `@staticmethod`, a platform constraint rather than a style choice; Tkinter forbids touching widgets from another thread, and that rule shaped the runner.

## What I did

### One: scripts are data, and each command parses its own parameters

[![Overview of the Command automation framework: from the left, the JSON script, CommandFactory looking up _COMMANDS_MAP, AutomationRunner polling with app.after, WidgetManager finding widgets by name; below, all Command classes and their Windows dependencies; at the bottom the five CommandAutomation events.](assets/posts/col-aca-3-command/ink-command-automation.svg)](assets/posts/col-aca-3-command/ink-command-automation.svg)

| Component | What it does |
|:--|:--|
| `ICommand` | Two methods: `execute()`, and a static `from_config(config, widget_manager, runner, app)`. Each command parses its own parameters |
| `CommandFactory` | One `dict[str, type]` called `_COMMANDS_MAP`; finds the class and calls its `from_config`. The factory understands no parameters |
| `AutomationRunner` | The engine: a generator yields commands in order, a `_task_queue` lets outsiders cut in, and the main loop is chained with `app.after` |
| `WidgetManager` | The register of widget names: main-window widgets in a plain dict, Toplevel widgets in a `WeakValueDictionary` that forgets them when the window closes |
| `IAsyncResultHandler` and five implementations | After an async command ends, the handler is found by `task_type` and returns a `bool` saying whether the flow continues |
| Five events | `CommandAutomationStart`/`Completed`/`Finished`/`Error` and `WaitForEventSuccess`, fired on the bus from the previous post |

A few decisions I still think were right. JSON can be saved, handed to someone, versioned and diffed; of the four selling points of Command (queueing, logging, undo, macros), "a request as an object can be stored" is the one that actually paid off. Adding a kind of command means writing a class and adding one line to `_COMMANDS_MAP`; I left a comment in the code, "this is the key fix: let each command class's static from_config handle all its own parameters", because in an earlier version I had let the factory unpack them itself. `tkinter.messagebox` blocks the main thread, so `click_button_and_handle_popup` first starts a child process waiting for the pop-up title and sends `PostMessage(WM_CLOSE)` when it appears, and only then calls `widget.invoke()`: start the listener, then click. A handler returning `False`, a failed command construction and an exception in `execute` all fire `CommandAutomationError` and stop; there is no retry. Passwords never enter the script; `fill_secret_text` opens a prompt on the spot.

### Two: sixteen usable classes out of twenty-two

[![UML class diagram of the automation framework: the ICommand interface has execute and a static from_config; ITkWidgetCommand holds one widget, with FillText, InsertText, ClickButton, CheckboxSetting, OptionSelect and Scroll beneath it; the async commands WaitSecond, Login, GenerateFile, FindToplevel and ClickButtonAndHandlePopup implement ICommand directly, start a multiprocessing.Process in execute and hand over to runner.wait_for_async_result; the polling commands WaitForWidgetEnabled and WaitForEventTriggered poll with app.after and set runner._is_waiting directly; CommandFactory looks up _COMMANDS_MAP and calls from_config; AutomationRunner holds the command generator and an urgent queue, fires the CommandAutomation events and passes async results to IAsyncResultHandler; WidgetManager registers widgets in a static dict and a WeakValueDictionary.](assets/columns/aca/command-classes.svg)](assets/columns/aca/command-classes.svg)

A script can call the sixteen kinds registered in `_COMMANDS_MAP`, in three groups:

| Type | Commands | How it waits |
|:--|:--|:--|
| Synchronous, acts on a widget | `fill_text`, `insert_text`, `click_button`, `checkbox_setting`, `option_select`, `scroll`, `log_message`, `close_window`, `fill_secret_text` | Done when it returns |
| Asynchronous, child process | `wait_seconds`, `login`, `generate_file`, `find_toplevel`, `click_button_and_handle_popup` | A `multiprocessing.Process` plus a `Manager().dict()` as result container; the runner checks `is_alive()` every 100 ms |
| Polling, no process | `wait_for_widget_enabled`, `wait_for_event_triggered` | Re-checks itself with `app.after(100, …)` every 100 ms; on timeout fires `CommandAutomationError` |

`APICaller.py` (1,222 lines) actually holds 20 Command classes, 22 with the two bases. The unregistered ones say more about the state I was in that week than the registered ones: `LogMessageCommand` and `SystemLog` do the same thing and only the latter is registered; `InteractWithToplevelCommand` is written but not registered; `HandlePopupCommand` is marked deprecated, its docstring saying "from a YAGNI standpoint it should be deleted"; `TreeViewManipulatorCommand` is an empty shell whose docstring says "not developed for now, but the abstract interface is kept". Of 22, 16 work, 4 should not be there, 2 are interfaces.

### Three: the runner opens no second thread

[![Flowchart of the AutomationRunner main loop: start_automation enters _run_next_command; it first checks _task_queue for externally inserted tasks and, if any, pops the first and has CommandFactory build the command, otherwise takes the next from the generator, firing Finished and ending when the generator is exhausted; with a command in hand it fires Start and calls execute; if _is_waiting is not True it fires Completed and schedules the next run with app.after 10 or 500 ms; if waiting, it checks every 100 ms whether the child process is alive, then looks up _ASYNC_COMMAND_HANDLERS_MAP and calls handler.handle, firing Completed and continuing on True, firing Error and stopping on False or any exception.](assets/columns/aca/runner-loop.en.svg)](assets/columns/aca/runner-loop.en.svg)

The usual way is a background thread running the script, hopping back to the main thread with `after_idle` whenever it touches a widget. The way I chose schedules the whole flow with `app.after`: `RUN` mode spaces commands 10 ms apart, `DISPLAY` mode 500 ms so a person can watch the screen move; every kind of waiting (is the child process alive, is the widget enabled, has the event arrived) re-schedules itself every 100 ms.

The two differ in how they fail. A background thread that forgets to hop back shows up as an intermittent `RuntimeError: main thread is not in main loop` or a screen that silently stops updating, only under some timings; an `after` chain fails deterministically, one callback raising stops at that step and fires `CommandAutomationError`; that holds for the synchronous and polling commands, while for the five subprocess commands the main loop does not decide when they end. The cost is that every kind of wait becomes a small state machine that re-schedules itself, and `_run_next_command` has three `after` exits in one method (10, 500 and 100 ms), harder to read than one `for` loop.

## How far it is verified

- The framework runs: the five demo Toplevels under `api/tests/` can all be driven by a script, and scripts load three ways (command-line path, built-in default, file dialog).
- After wiring it into ACA I went back and checked once, and the result was awkward: the main window builds a `WidgetManager` only when `ON_AUTO_MODE` is true, and registers a single name, `"root"`; no Toplevel in ACA's production code inherits the automatable base `AutoCommandToplevelBase`, module D's window inherits `tk.Toplevel`; the event that `wait_for_event_triggered` waits for is fired nowhere in production, only by one test script.
- ACA's own buttons have no names, so a script has nothing to grab. So "connectable" and "connected" are two different things: the framework is 100% complete and 0% useful to the product. That STOP is the moment I realised it, right as it connected: making it useful meant going back and turning every module window into a registrable base, while the simpler way (extract a service layer first) was already in view. The branch merged into `dev` a week later and was not touched again. What I do now is in the last section: extract a service layer first, and name widgets on the day the screen is written.
- Not done or never checked: cross-platform is out of reach (`FindToplevel` and pop-up closing go through `win32gui`, though the framework layer need not have been bound); whether any non-programmer would write JSON scripts, I never found out; `add_task(is_urgent=True)`, the cut-in, is used by only two handlers, which insert an `insert_text` after a login or file write to put a message into the on-screen log box.

## Costs and what is not done

- Waiting three seconds spawns two processes: `WaitSecondCommand` starts a `Process` to `time.sleep` and a `Manager()` just for one shared dict. `app.after(3000, …)` is one line; the same pattern is copied into `login`, `generate_file` and `find_toplevel`.
- Demo code lives in production modules: `LoginCommand`'s child process hard-codes test credentials, `GenerateFileCommand` writes a string to a file, `AuthManager` opens a `multiprocessing.Pool(4)` at construction that nothing uses.
- Private state leaks: the two polling commands set `self._runner._is_waiting = True` and call `_run_next_command()` directly; the runner should offer `wait_until(predicate, timeout)`.
- `events/UIEvents.py` imports `ICommand` for a type annotation, so events and api import each other, one of the reverse edges on the dependency graph in [the opening post](post:col-aca-1-why).
- Finding a Toplevel detours through Win32: both sides are in the same process, and `app.winfo_children()` would do.
- No undo, no macros; of Command's four selling points, one and a half are used.
- If I did it again today, I would extract the service layer first. Module D already has a function that never touches the screen, `main_outer_caller(df1, df2, config, …)`; scripts call it and the screen is just another caller. For the part that truly needs to drive the screen (regression tests), keep JSON and the naming, drop `multiprocessing`, and name widgets on the first day a screen is written.

## Next

What happens after the user presses "run" in module D is the hardest part of ACA and the place where I used the most patterns. [Next post](post:col-aca-4-rule-tree): a matching rule is a Composite tree, its leaves are strategies, data arrives through injected Contexts, and a second, differently shaped old tree has to be hung in.
