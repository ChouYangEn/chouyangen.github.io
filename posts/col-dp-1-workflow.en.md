As a research assistant at National Taiwan University I inherited a set of scripts that produce institutional research statistics reports. Only when I drew one report line from end to end did I see what it really was: someone downloads files from an external system, someone imports them into a database, someone runs another program and sends the result back, someone corrects records one by one, and only in between are there a few steps where "the program just runs".

According to the platform's own table of flows, the share of steps the platform executes automatically is between 7% and 50% per flow (the document's own figures; I did not recompute each flow). In other words, more than half of this production line is people.

This series is about how I turned those scripts, and the legacy desktop system before them, into a research data platform. The first episode covers the workflow engine. The workflow was not the platform's first piece: the first version on 2026-07-03 had one dashboard, four status cards and a single feature with four tabs, sitting on a job process pool and an event file; the workflow was stacked on top two months later, and that lower layer has its own episode, [The life of a job](post:col-dp-5-job-platform). (Much of the code was implemented with AI coding agents; the positioning, the trade-offs, every hard rule and the acceptance were my decisions. How that split works is [episode four](post:col-dp-4-ai-lanes).)

## The problem

The old way hurt in three places, none of which was "not automated enough":

- **Nobody could say which step was stuck right now.** State lived on each person's machine and in conversations.
- **A bad hand-off only blew up one step later.** A manually filled file missing a few rows, or with a wrong column, was often found after downstream had finished computing, sometimes after the report was filed.
- **After an interruption nobody knew where to resume.** Rerun one step and no one was sure whether downstream used the new file or the old one.

So scheduling was not the whole requirement. I wanted the steps that are not automated yet to become things the system can see, with an owner.

## Options compared

**An existing workflow framework (Airflow, Prefect, n8n).** They schedule, retry and come with a graph. I did not adopt one, for two reasons: a line of a dozen steps on one machine is not worth operating a whole extra service for; and, more importantly, "wait for a person to put a file here" is not an exception in my case but the main case, and I needed it to be the same kind of thing as a program step. That is a judgement about my situation, not a claim that these frameworks are poor.

**A message queue with workers (Redis, Celery, RQ and the like).** This is the standard answer for background jobs. But the platform runs on one Windows machine with a low write volume. One more always-on service to install, watch and back up would buy throughput I have no use for.

**An event-driven version I drew myself first.** The planning deck of 2026-08-18 has a UML diagram: every processing step is a "processor unit" interface that consumes one kind of event and emits another, input and output wrapped in a generic envelope, units chained in memory into an ETL; underneath, five boxes by role: crawl, clean, compute, output, deliver. It never shipped. What was settled two weeks later was file hand-off: crossing processes, replay, and a person swapping a file are three things that in-memory event objects cannot give at all, and they were the real requirement. All that survived of the diagram is the five boxes, now the small role labels next to each node on the flow chart, and one comment line in the code.

[![The event-driven ETL abstraction I drew and then dropped: processor-unit interface, events, generic envelope, set against the three file hand-off rules that replaced it](assets/posts/col-dp-1-workflow/ink-etl-abstraction.en.svg)](assets/posts/col-dp-1-workflow/ink-etl-abstraction.en.svg)

**Set one rule and derive the rest from it.** This is what I chose.

## The decision: three hard rules

1. **Nodes exchange files only.** One step hands over files, the next reads files; there is no shared in-memory object.
2. **One node is one background job.** Each node that runs does so in its own process.
3. **A run has exactly one copy of its state.** It is `run.json` in that run's folder, written atomically (write a temporary file, then replace the whole thing), and nothing is kept in memory between requests.

The first rule buys the most. Resuming is "the files are still there; continue from the step that is not done". Rerunning a single step is "throw away this step's output and do it again". Replacing a file by hand is "put a different file in that place". None of the three needs an engine of its own.

[![Layers of the research data platform: browser, API layer, workflow layer, runtime orchestrator, job kernel, worker processes and files](assets/posts/col-dp-1-workflow/architecture.en.svg)](assets/posts/col-dp-1-workflow/architecture.en.svg)

## Human steps are nodes too

There are five kinds of node:

| Kind | Who does it | What counts as done |
|:--|:--|:--|
| Feature | The platform | A job really runs and its artifacts are collected into output ports |
| External | A person, using a program outside the platform | The output file is uploaded to the node's output port |
| Manual | A person | A file is uploaded, or "done" is pressed; a missing required output blocks it |
| Flag (confirm) | A person | A tick and a signature |
| Setup | A person filling the form | Added by the platform at the front; writes the parameters to a file |

A flow is a pure declaration: nodes, ports, and which port connects to which. At registration the platform adds four things by itself: it turns the form parameters into the first node, attaches each input port's lock to its edge, merges the contracts that features declare for themselves into those locks, and grows a confirm node, which a person must tick, in the middle of every control edge that only expresses order. A flow whose declaration is broken (a missing port, a cycle, an unknown checker) is recorded as an error for that flow only and does not stop the service from starting.

![Workflow run screen: three swim lanes, five nodes, stopped at the step a person has to do](assets/posts/col-dp-1-workflow/run-waiting.webp)

*The run screen (the interface is in Chinese). This is a demo flow written for the screenshot and run on synthetic survey data, not one of the platform's real report flows. The whole line is one chart, and the status bar says which step it is stopped at and whose turn it is.*

![The confirm node selected: the side panel offers "confirm done" and "skip this time"](assets/posts/col-dp-1-workflow/human-step.webp)

*The same demo run with the confirm node selected: a person ticks and signs, and only then does the flow move on.*

Drawing manual steps as nodes has a benefit I did not expect: **the automation ratio can be computed straight from the flow declaration.** That is where the 7% to 50% above comes from. It does not look good, but it is true.

[![Five kinds of node and the lock on each input port: the registry counts 18 flows, 411 nodes, 393 locks, 1,214 clauses; by kind, external 120, feature 111, manual 86, confirm 76, setup 18](assets/posts/col-dp-1-workflow/ink-nodes-gates.en.svg)](assets/posts/col-dp-1-workflow/ink-nodes-gates.en.svg)

Another way to count is the registry itself (static count on 2026-12-14): 18 flows, 411 nodes, of which 111 are feature nodes, 27%; external 120, manual 86, confirm 76, setup 18. That 27% is not the same calculation as the document's 7% to 50%: the former puts confirm and setup nodes into the denominator, the latter is each flow's own ratio. Both are given, and I am not picking the prettier one.

![The workflow canvas with the inspector on the right: a node is selected and the panel lists its input ports, the lock verdicts and the available actions](assets/posts/col-dp-1-workflow/canvas-inspector.webp)

*The canvas of a production flow (interface in Chinese; node names replaced with generic ones). The panel on the right is everything about one node: what the locks on its input ports decided, where the outputs are, which actions can be taken.*

## The engine is an idempotent function

There is no separate scheduler service. The engine is a function, `tick()`, that can be called repeatedly and does the same few things each time: make sure the setup node exists, collect results and artifacts of finished jobs, pick up manually uploaded files, evaluate the locks, and only then start the feature nodes that can run now. "This step can run" or "blocked" is never stored; it is computed each time from `run.json` and the files on disk.

Who calls it? When a job ends, a callback in the job kernel puts the run's id into a queue, and one background thread ticks them one at a time. When the service starts, runs that were still going are queued again. So the flow keeps moving with the browser closed or the user logged out.

[![Lifecycle of one run: parameters, manual upload, locks, background jobs, confirm nodes, downloading the artifacts](assets/posts/col-dp-1-workflow/lifecycle.en.svg)](assets/posts/col-dp-1-workflow/lifecycle.en.svg)

Rerunning a step resets every downstream step to "not run" by default. There is one reason: the most dangerous state is "looks right but used the old file". Changing a parameter midway works the same way: the platform first lists which steps already ran with the old value, and a person chooses to rerun or keep them.

## No message queue

The job kernel runs jobs in a process pool from the standard library. Each job has a folder with its input, its artifacts, an `events.jsonl` and a cancel flag. The worker appends progress, data and errors to `events.jsonl` line by line; the web side tails the file over SSE and pushes it to the browser.

One file that only grows buys the two things a message queue would have given me here: crossing processes (the worker writes, the web service reads) and replay (the events are in a file, so opening a record later can play it again from the start). What it does not buy is multiple machines and high throughput, and I need neither. Job metadata lives in SQLite.

Cancellation is cooperative: a flag is written and the feature checks it at suitable points. So that a feature cannot swallow a cancellation as an ordinary error, the cancel exception does not inherit from the ordinary exception class; the worker also checks the flag once more on its way out.

## Consequences and costs

The gains are the ones above: resuming, single-step rerun and manual file replacement need no extra code; every action is appended to that run's `log.jsonl`, so who waived what, and why, can be looked up afterwards.

The costs have to be written down as well. All of these are in the repository's own "known limits":

- **One node runs at a time.** The concurrency limit is hard-coded to 1.
- **The lock on `run.json` only holds inside one process.** Running several web service processes would be unsafe.
- **On a service restart, the node that was running is marked failed and has to be rerun by hand**; its job record is also left as "running".
- **Cancellation cannot force termination.** A feature that never checks the flag runs to its natural end.
- **An "external" node does not actually execute the external program**; it only waits for a person to hand the output file back.
- A run is not bound to a snapshot of the flow declaration and parameters it started with.
- The table of legal state transitions is defined, but the function that checks it currently has no caller. I will not call it "a state machine enforced at run time".

## Numbers

- 18 registered workflows: 12 report flows plus 6 side-by-side copies that call colleagues' code instead (counted row by row from the registry). The same registry yields 411 nodes, 393 locks and 1,214 clauses (static count on 2026-12-14; there are fewer locks than nodes because setup nodes have no input port).
- 97 registered features (a static count).
- The four main files of the job kernel add up to 544 lines and define 6 states and 9 event types (`wc -l` and reading the files).
- The engine's validation script has 1,125 assertions. That is the document's own record; this inventory did not rerun it.
- There is no CI and no test framework; validation means running one entry script by hand. [Episode four](post:col-dp-4-ai-lanes) covers that.

## Not verified yet

- Multi-machine workers are a direction only; nothing is built.
- One machine, SQLite and a low write volume are the current boundary; what happens beyond it has not been measured.
- On its own roadmap the platform still rates itself at stage one, "a usable monolith".

## What a senior engineer would ask

**Why not just use Airflow or Prefect?**
A line of a dozen steps is not worth carrying a whole external service, and I wanted more than scheduling: I wanted the steps that are not automated yet to become visible data with an owner. If this ever has to span machines or run many flows in parallel, the decision should be revisited.

**Isn't file hand-off slow?**
The bottleneck of these flows is people and external systems, not the disk. In exchange, every step's input and output can simply be opened and looked at.

**What if `tick()` is called twice at once?**
Advancing goes through a single background thread, one run at a time, and state writes are atomic. But that is only correct inside one process, which is a known limit, not a solved problem.

**A parameter changes halfway through?**
The platform works out which steps ran with the old value and lists them. Choose rerun and those steps, with everything downstream, go back to "not run"; choose keep and those steps are marked "ran with old parameters".

## Next

File hand-off solves "the steps connect". It does not solve "what was handed over is right". The [next episode](post:col-dp-2-contract-gate) is about the lock on every input port.
