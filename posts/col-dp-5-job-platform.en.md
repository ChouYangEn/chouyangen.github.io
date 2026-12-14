The first four episodes of this series covered the upper layers of the platform: the workflow, the gate, the SDK for colleagues, and one person with AI lanes. This one digs down to the bottom block: what a job passes through from the moment someone presses "run" until it ends. That block took its shape in the very first commit in July 2026 and has not changed through December; the workflow, the human-review page and the write paths are all stacked on top of it.

The conclusion first: **a modular monolith, a worker process pool, and an event stream that lives in files.** Three clauses, and behind each one there is a "what people usually do" that I turned down.

## The problem

When I took over, the data-preparation work consisted of a dozen or so scripts, each running on a colleague's own computer. Their common trouble was not the algorithms but "what happens once it is running":

- Halfway through you could not see progress, only wait; on failure there was a traceback, and the person reading it was not the person who wrote the code.
- Two people on the same machine at the same time fought over memory, and sometimes one side died for no visible reason.
- Outputs were scattered across personal folders; three months later nobody could say which parameters produced which file.
- The only way to cancel was to close the window, and then nobody knew how far it had written.

I listed six things the platform would own: **registration, isolated execution, live observation, cancellation, records, replay.** A feature owns only "how this is computed". The dividing line was later written into a decision record (2026-08-12, platform first) with a single test: remove any one feature and the platform must still stand.

The constraints also need saying up front: one Windows workstation, no Redis, no CI, users who are not engineers; most of the work is pandas running for tens of minutes, and a few features call an LLM.

## Options compared

**Celery or RQ with a broker.** The usual answer. The reason for turning it down is concrete: it means installing one more service, on Windows; for a unit with no operations staff, one more thing that can break is one more thing nobody will fix.

**A thread pool.** The least work, but heavy pandas under the GIL blocks everyone else, and a thread cannot be killed from outside.

**A database as the queue, with the browser polling status.** Many internal systems end up here. Its problem is that "events" have nowhere to live: status is a column, but which step a feature has reached, what the preview table looks like, what it asked the LLM, none of that fits in a column.

I chose a fourth shape: **all the code in one process (a modular monolith), execution isolated in processes, events written as one line per file entry.**

## Decision one: events live in files, not in memory

Every job has a folder, `runs/<job_id>/`, with an `events.jsonl` in it. Inside the worker process the feature calls five methods, `ctx.log()`, `ctx.data()`, `ctx.api_call()`, `ctx.api_resp()` and `ctx.progress()`, and each call appends one line of JSON, flushed on every write. The web layer's SSE endpoint does exactly one thing: it tails the file (checking for new lines every 0.4 seconds) and pushes them to the browser. The three panels in the browser, the log, the data preview and the API round trips, are driven entirely by these events; the panels themselves hold no state.

[![The life of a job: the browser submits the form, the web layer creates the job and writes SQLite, JobRunner pickles the spec into the process pool, the worker loads the registry and fetches the handler, the handler writes events through the five ctx methods, the SSE endpoint tails the event file back to the three panels](assets/posts/col-dp-5-job-platform/ink-job-life.en.svg)](assets/posts/col-dp-5-job-platform/ink-job-life.en.svg)

This decision buys four things:

- **No broker between processes.** The worker writes a file, the web process reads it; there is no shared memory in between.
- **Persistence.** After a service restart the events are still there; open a job from a month ago and the three panels look exactly as they did then.
- **Replay.** Debugging does not need a re-run; reading the file is enough.
- **Observation is free.** A feature author who calls those five methods gets a live screen for nothing; one who does not gets only a start line and an end line.

[![The three panels of the run screen: log, data preview and API round trips, all driven by the event file](assets/posts/col-dp-5-job-platform/three-panels.webp)](assets/posts/col-dp-5-job-platform/three-panels.webp)

*The run screen (interface in Chinese): the log on the left, the data preview and API round trips on the right. These panels have no state of their own; close and reopen and they are rebuilt from the event file.*

One detail is worth writing down because its order matters. On failure the worker first writes the traceback as a `log` event, then the terminal `status`, and only then `error`; the SSE endpoint closes the stream when it sees `error` or a terminal status. Written the other way round, the most useful part, the traceback, is cut off before the browser receives it. This was learned by running it once, so it lives as a comment in the code rather than in a document.

## Decision two: all of a job's state in one folder

Under `runs/<job_id>/` there are four things: `input/` (uploaded files), `result/` (downloadable artifacts), `events.jsonl` and `cancel.flag`. **Zero global mutable state.** The job's metadata (who, when, current status) is kept separately in SQLite, but that is only an index; the folder is the truth.

In September 2026 this rule met a question it could not answer: some things accumulate across runs. The AI verdict cache, a checkpoint halfway through a computation, "this year's" set of input files, none of these belong to "this run"; they belong to "this round". Put them in `runs/` and the next run cannot see them; make them global and the rule above is broken.

My answer was one more folder: `var/ledger/<feature>/<work line>/`, reached by the feature through `ctx.ledger`. **`runs/` is this run; the ledger is this round.** The "continue" button on the result page is the next run of the same work line: a new job_id, reusing the parameters and the uploaded files, reading the checkpoint back from the ledger. It is not "the same job run twice"; a job runs once, and that line is not crossed.

[![How runs and the ledger divide the work: three runs each have their own runs folder and share the ledger of one work line; continuing is a new job_id reusing parameters and uploads](assets/posts/col-dp-5-job-platform/ink-runs-vs-ledger.en.svg)](assets/posts/col-dp-5-job-platform/ink-runs-vs-ledger.en.svg)

The work line's name is a field on the form, defaulting to `default`. This is deliberate: only the person who needs "this year" and "last year" to run separately needs to know the field exists; everyone else keeps the default and gets exactly the behaviour they had before the ledger existed.

## Decision three: three layers, dependencies in one direction

The code is in three layers: the **contract layer** (the SDK: base class, interfaces, input declarations, the `ctx` interface), the **feature layer** (one folder per feature) and the **orchestration layer** (the runtime: registration, lazy loading, idle release, growing the form). The web layer sits outside. Dependencies run one way: features import only the contract layer, the runtime imports features, the web layer imports the runtime. **A feature never imports the runtime.**

The first of these was a decision on 2026-07-31 (the feature plug-in model); the runtime's rules (lazy init and idle release) followed three days later. The runtime keeps one slot per feature; registration records the class only and builds no instance; the instance is built the first time someone uses it; after a period of idleness it is released, on the condition "idle and no job in progress". Load failures are isolated per feature: if one feature blows up on import, the sidebar marks it broken in place and prints the reason, and the others carry on.

The value of this layer only comes into full view in [the SDK episode](post:col-dp-3-plugin-sdk): because a feature knows only the contract layer, the same program runs locally and on the platform with only the `ctx` object swapped, and not one character of code changed.

## Two hard limits: spawn and cooperative cancel

**Spawn.** On Windows `ProcessPoolExecutor` starts processes by spawn: the worker is a brand-new Python that imports everything again. So a job handler must be a top-level, importable, named function, with picklable arguments; closures, lambdas and nested functions are out. The first thing the worker entry point does is import the registry module to fill the registry; only then does it look up the handler by `spec.type`. This is the single most common trap on the platform, which is why it sits at the top of the onboarding document.

**Cancellation is cooperative, not a forced kill.** Pressing cancel only writes a `cancel.flag`; the handler has to call `ctx.check_cancel()` inside its long loops, and that call raises `JobCancelled` when it sees the flag. At first `JobCancelled` was a subclass of `Exception`; then on 2026-09-02 a feature wrapped its whole loop in `except Exception`, the cancel was swallowed, and a half-finished result was marked "done". That day's decision did two things: `JobCancelled` became a `BaseException`, and the worker now **reconciles once more after the handler returns**: if the flag is still there, the verdict is "cancelled", not "done", and the log gets a line saying "if this is your feature, check whether the long loop is wrapped in `except Exception`". That check deliberately looks at the flag and not at the exception type; whatever way a feature makes the cancel disappear, this catches it.

One more piece came in October: after a service restart, the old worker process is not killed; it finishes the job in its hands and then exits on its own (`_watch_parent`, 2026-10-16). Not killing it is because a kill means a half-finished result; exiting afterwards is because the new service has already started its own pool.

## Child processes ask for a budget

Some features start their own child processes (matching two tables, calling the LLM in parallel). The usual way is to hard-code "open 4" inside the feature. The platform's pool defaults to 4 workers, so 4 × 4 is 16 processes fighting over one machine. Hence `ctx.parallel_budget()`, which answers "how many more may this feature open": `(cores − 1) ÷ NDMS_MAX_WORKERS`, integer division, never below 1; `NDMS_FEATURE_MAX_WORKERS` overrides it. The feature asks for a budget instead of deciding; how the budget is computed is the platform's business.

## Permissions are enforced at the endpoint, not on the screen

The one function that creates a job (`authorize_start`) asks four questions in order: does this role exist, is this feature on its allowed list, does it still have concurrent-job quota (10 for an ordinary user, 1 for the restricted role), and is its SQL tier high enough. Greying out a button on the screen is only a courtesy; the address bar cannot be hidden. A password belongs to a role, not a person (the unit shares accounts), so the quota counts "active jobs of that role", not of a person.

## Two small rules for feature authors

**Success or failure is read from exceptions, not return values.** A handler that returns normally has succeeded; one that raises has failed, and the exception message is the red text the user sees. `return {"ok": False}` counts as success, which is the second most common trap when old scripts are moved up, because those scripts were used to reporting errors through return values. The platform does not guess what a return value means, because the cost of guessing wrong is "the screen says done and the output is broken".

**Uploaded file names are sanitised first.** `runs/<job_id>/input/` is the only place where a user decides a file name, so `safe_upload_name()` is the single line of defence against path traversal: strip the path, keep the extension, replace illegal characters. It has its own validation script, marked "security line" in the validation list, meaning: know what you are doing before you touch it.

## Consequences and costs

- **One machine.** `runs/` and `var/` are local paths, and SQLite takes one writer at a time. This is an accepted limit, not an oversight; the goal of the first stage was a usable monolith.
- **Every open tab tails a file through SSE.** Ten people watching the same job is ten tails. At the current scale nobody notices, but it grows linearly.
- **Event files are neither compressed nor rotated.** A feature that called the LLM a few thousand times leaves an `events.jsonl` of tens of MB, and that job's history page is slow to open.
- **Cancellation needs the feature's cooperation.** A loop without `check_cancel()` only cancels once it finishes. All the platform can do is the reconciliation at the exit.
- **The spawn limit is permanent.** Every newcomer trips once over an unpicklable closure, however early the document mentions it.

[![The first dashboard on 2026-07-03: one feature and one table of events](assets/posts/col-dp-5-job-platform/dashboard-v0-1-0.webp)](assets/posts/col-dp-5-job-platform/dashboard-v0-1-0.webp)

*The v0.1.0 dashboard (2026-07-03, interface in Chinese). The process pool, the event file and the three SSE panels were already there, with a single feature on top.*

[![The dashboard in 2026-12: workflow cards, sidebar sections, the same event stream](assets/posts/col-dp-5-job-platform/dashboard-2026-12.webp)](assets/posts/col-dp-5-job-platform/dashboard-2026-12.webp)

*The same dashboard five months later (2026-12, interface in Chinese). Workflow cards on top, sidebar sections on the left; underneath, the job life cycle is the same one as in the first version.*

## Numbers

- First commit: 2026-07-02, with the message "modular monolith + worker process pool"; the first dashboard screenshot is from the next day.
- Size of the core (lines counted statically on 2026-12-14, comments and blank lines included): kernel 4,731 lines, orchestration layer 5,239, web layer 18,525, workflow layer 22,666. The kernel stayed this small over five months because the layers above took the work.
- Six job states: queued, running, awaiting review, done, failed, cancelled.
- SSE checks the file tail every 0.4 seconds; the pool defaults to 4 workers; an ordinary user may have 10 jobs at once, the restricted role 1.
- The cancel reconciliation is the decision of 2026-09-02, the orphan worker the fix of 2026-10-16, the ledger an addition from early September 2026.

## Not yet verified

- Nothing has run on more than one machine. Putting `runs/` on a shared file system, replacing SQLite, turning the SSE tail into a push from the worker: each is understood, none is done.
- The performance of tailing a very large event file has not been measured. The largest job so far opens, but "opens" is not a number.
- What happens to jobs still queued (PENDING) when the service restarts has not been tested on its own. The workflow layer has its own resume mechanism; a standalone job does not.
- Idle release has a validation script but has never been watched as a memory curve in real use.

## What a senior engineer would ask

**Why not Celery?** Not because I cannot use it, but because nobody in this unit would fix Redis. One more service is one more thing that, three months on, is down and nobody knows why. The process pool is in the standard library; when it breaks, the traceback is right there.

**Events in files: isn't that just replacing the broker with the file system?** Yes, and deliberately. The file system is the only "service" on this machine that someone already operates. The persistence and replay it gives are free; what it takes away is multi-machine, and multi-machine is not in the first stage.

**What happens on Linux, or across machines?** On Linux, fork would make the spawn limit disappear, but I keep the spawn-safe style on purpose because it is the stricter one. Across machines, three things change: `runs/` and `var/` must be shared, SQLite must be replaced, the tail must become a push. Nothing in the design depends on anything but Windows, and nothing in it has been prepared for several machines; both sentences have to be said.

**Why not asyncio?** The things to isolate are pandas and LLM calls: one eats CPU, the other waits on the network. asyncio helps the second and not the first, and a coroutine cannot be killed any more than a thread can. A process is the only unit that can be killed from outside and still take a core of its own.

**Can two processes write the same event file?** No, because one job has exactly one worker writing it; the web process only reads. That invariant is the other face of "a job runs once".

## Next episode

That is the life of a job, but one kind of job is unlike the others: it writes outside the platform. [The next episode](post:col-dp-7-write-paths) is about the only two paths on the platform that write anything, to a database and to a file server, and why one of them only inserts and the other never deletes.
