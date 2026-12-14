When I took over, the institution's data work was a dozen scripts, each running on a colleague's own computer. Halfway through a run there was no progress to see, only waiting; a failure left a traceback, read by someone who was not the programmer; two people on the same machine fought over memory; outputs were scattered across folders, and three months later nobody could say which parameters produced which file; cancelling meant closing the window.

This post is about the bottom block of the platform: what a job goes through from pressing "run" to its end. The shape was fixed by the first commit in July 2026 and has not changed through December; workflows, human review and the write paths are all layered on top of it.

Background for anyone who has not read the earlier posts: I am a research assistant in a lab at National Taiwan University, and I turned those scripts into an internal research data platform: FastAPI plus SQLite plus a worker process pool, workflows that hand off files, data-contract gates, and a zero-dependency SDK for colleagues; single machine, no CI, most of the code written by AI coding agents, with the positioning, rules and acceptance mine. The previous four posts covered the upper layers; this one digs down.

## The problem

None of the faults above is in the algorithms; they are all in "once it is running". I listed six things the platform is responsible for: registration, isolated execution, live observation, cancellation, records, replay. A feature is responsible only for "how this is computed". The test is one sentence: remove any feature and the platform still stands. That boundary was later written down as a decision record.

The constraints first: one Windows workstation, no Redis, no CI, non-engineer users; most jobs are pandas running for tens of minutes, a few call an LLM.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Celery or RQ with a broker | One more service to install, on Windows; for a unit with no operations staff, one more thing that can break is one more thing nobody will fix |
| A thread pool | Heavy pandas work under the GIL blocks everyone else, and a thread cannot be killed from outside |
| The database as a queue, the browser polling for status | Events have nowhere to live: which step a feature is on, what the preview table looks like, what it asked the LLM, none of it fits in a status column |
| A modular monolith, process-isolated execution, events written as lines in a file | One machine; the event file is never rotated; cancel needs the feature's cooperation |

I took the fourth. Not mine: how a feature computes is its author's business; the Windows workstation and the database account were given by the unit; once the three decisions were set, the process pool, event file, SSE and screens were mostly implemented by agents.

## What I did

### One: events go to a file, not to memory

Every job has a folder `runs/<job_id>/` holding an `events.jsonl`. In the worker process the feature calls five methods: `ctx.log()`, `ctx.data()`, `ctx.api_call()`, `ctx.api_resp()`, `ctx.progress()`; each call appends one JSON line and flushes. The web layer's SSE endpoint does one thing: every 0.4 seconds it looks for new lines at the end of the file and pushes them to the browser. The three panels in the browser (log, data preview, API round trips) are driven entirely by those events and hold no state of their own.

[![The life of a job: the browser submits the form, the web layer creates the job and writes SQLite, JobRunner pickles the spec into the process pool, the worker loads the registry and fetches the handler, the handler writes events through the five ctx methods, the SSE endpoint tails the event file back to the three panels](assets/posts/col-dp-5-job-platform/ink-job-life.en.svg)](assets/posts/col-dp-5-job-platform/ink-job-life.en.svg)

The decision buys four things: cross-process without a broker, the worker writes the file and the web process reads it with no shared memory between them; persistence, the events survive a service restart, and a job from a month ago opens with its three panels exactly as they were; replay, debugging reads the file instead of rerunning; and observation for free, a feature author who calls those five methods gets a live screen, and one who does not gets only a start line and an end line.

[![The three panels of the run screen: log, data preview and API round trips, all driven by the event file](assets/posts/col-dp-5-job-platform/three-panels.webp)](assets/posts/col-dp-5-job-platform/three-panels.webp)

*The run screen: the log on the left, data preview and API round trips on the right. The three panels have no state of their own; close and reopen, and they are rebuilt from the event file.*

One ordering is worth writing down. On failure the worker first writes the traceback as a `log` event, then the terminal `status`, and only then `error`; the SSE endpoint closes the stream when it sees `error` or a terminal status. Written the other way round, the most useful part, the traceback, is cut off before the browser receives it. That was learned by running it once, so it lives as a comment in the code.

### Two: this run in `runs/`, this round in the ledger

Under `runs/<job_id>/` are four things: `input/` (uploads), `result/` (downloadable artifacts), `events.jsonl`, `cancel.flag`. Zero global mutable state. The job's metadata (who, when, current status) is kept in SQLite, but that is only an index; the folder is the truth.

In September of that year the rule met something it could not answer: some things accumulate across runs. The AI verdict cache, a checkpoint halfway through a computation, "this year's set" of input files belong not to this run but to this round. Put them in `runs/` and the next run cannot see them; make them global and the rule above is broken. My answer was one more folder, `var/ledger/<feature>/<work line>/`, reached by the feature through `ctx.ledger`. "Continue" on the result page is the next run of the same work line: a new job_id, the same parameters and uploads, the checkpoint read back from the ledger. A job runs exactly once; that rule holds.

[![How runs and the ledger divide the work: three runs each have their own runs folder and share the ledger of one work line; continuing is a new job_id reusing parameters and uploads](assets/posts/col-dp-5-job-platform/ink-runs-vs-ledger.en.svg)](assets/posts/col-dp-5-job-platform/ink-runs-vs-ledger.en.svg)

The work line's name is a field on the form, defaulting to `default`. Only someone who needs this year and last year to run apart needs to know the field exists; everyone else keeps the default, and behaviour is as if the ledger were not there.

### Three: three layers with one-way dependencies, plus two hard limits

The code has three layers: the contract layer (the SDK: base class, interfaces, input declarations, the `ctx` interface), the feature layer (one folder per feature) and the runtime layer (registration, lazy loading, idle release, growing the forms), with the web layer outermost. Dependencies run one way: a feature imports only the contract layer, the runtime imports features, the web layer imports the runtime; a feature never imports the runtime. The runtime keeps one slot per feature, registers only the class and builds an instance on first use, and releases it once idle with no job in progress; a feature whose import fails is marked broken in place in the sidebar, with the reason, and the rest carry on. The value of this layer only shows fully in [the SDK post](post:col-dp-3-plugin-sdk): the same program runs locally and on the platform with only the `ctx` object swapped and not a character of code changed.

The first hard limit is spawn. `ProcessPoolExecutor` on Windows starts processes with spawn, so a worker is a fresh Python that re-imports everything. A job handler must therefore be a top-level, importable, named function with picklable arguments; closures, lambdas and nested functions are out. The worker entry point first imports the registration module to fill the registry, and only then looks up the handler by `spec.type`. This is the trap most often stepped into on the platform, and it sits at the top of the entry document.

The second is cancel: cooperative, not a forced kill. Pressing cancel only writes a `cancel.flag`; the handler must call `ctx.check_cancel()` inside long loops, and it raises `JobCancelled` when it sees the flag. At first that was a subclass of `Exception`; in early September one feature wrapped its whole loop in `except Exception`, the cancel was swallowed, and a half-finished result was marked "done". Two things changed that day: `JobCancelled` became a `BaseException`, and the worker reconciles once more after the handler returns normally, judging "cancelled" rather than "done" if the flag is still there, with a note in the log telling the author to look for an `except Exception`. That check deliberately ignores the exception type and looks only at the flag. In mid-October one more rule: after a service restart the old worker is not killed; it finishes the job in hand and exits on its own. Killing it would leave a half-finished result, and the new service already has its own pool.

Three more small platform-level rules. Some features start child processes of their own; the platform pool defaults to 4 workers, and 4 features each starting 4 makes 16 processes fighting over one machine, so `ctx.parallel_budget()` answers "how many more may this feature start", computed as (cores − 1) ÷ platform worker count, at least 1; the feature asks, it does not decide. Permissions are checked at the job-creation endpoint: does the role exist, is the feature on its allowed list, is there concurrent-job quota left (10 for ordinary users, 1 for the restricted role), is its SQL permission level sufficient; the greyed-out button on the screen is incidental. Success or failure is read from exceptions, not return values: a normal `return` is success, a `raise` is failure, and `return {"ok": False}` counts as success, the second most common trap when old scripts are moved over.

[![The first dashboard on 2026-07-03: one feature and one table of events](assets/posts/col-dp-5-job-platform/dashboard-v0-1-0.webp)](assets/posts/col-dp-5-job-platform/dashboard-v0-1-0.webp)

*The v0.1.0 dashboard (2026-07-03). Process pool, event file and the three SSE panels were already there, with one feature on top.*

[![The dashboard in 2026-12: workflow cards, sidebar sections, the same event stream](assets/posts/col-dp-5-job-platform/dashboard-2026-12.webp)](assets/posts/col-dp-5-job-platform/dashboard-2026-12.webp)

*The same dashboard five months later. Workflow cards along the top, sidebar sections on the left; the job lifecycle underneath is the same as the first version's.*

## How far it is verified

- The evidence that the shape never changed is the two screenshots above and the git history: the first commit's message is "modular monolith + worker process pool", and the first dashboard screenshot is from the next day.
- The cancel reconciliation at the exit and the orphan worker after restart were both added after real incidents, not foreseen at design time.
- The upload filename sanitiser is the sole defence against path traversal (strip the path, keep the extension, replace illegal characters); it has its own validation script, marked "security line" in the validation list. Idle release has a validation script too.
- A job has six states: queued, running, awaiting review, done, failed, cancelled.
- Not verified: multi-machine was never run; `runs/` on a shared file system, SQLite replaced, the tail turned into a push from the worker, each is understood and none is built. Tail performance on a very large event file was not measured; the largest job so far opens, but "opens" is not a number. What happens to jobs still queued at a service restart was never specifically checked; the workflow layer has its own reconnection, a single job does not. Idle release was never observed on a memory curve in production use.

## Costs and what is not done

- One machine. `runs/` and `var/` are local paths, SQLite has one writer at a time; the first-stage goal is a working monolith.
- SSE tails one file per open tab; ten people watching one job is ten tails, growing linearly.
- The event file is neither compressed nor rotated; a feature that made thousands of LLM calls grows it to tens of MB, and its history page is slow.
- Cancel needs the feature's cooperation; a loop without `check_cancel()` runs to its end, and all the platform can do is the reconciliation at the exit.
- The spawn limit stays forever; every newcomer steps on "closures cannot be pickled" once.
- On Linux, fork would remove the spawn limit; I keep the spawn-compatible style deliberately because it is the stricter one. Nothing in the design depends on anything but Windows, and nothing has been prepared for multiple machines.

## Next

One kind of job is unlike the others: it writes outside the platform. [The next post](post:col-dp-7-write-paths) is about the only two paths that write anything, to the database and to the file server, and why one only adds and the other never deletes.
