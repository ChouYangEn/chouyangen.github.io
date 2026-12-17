I am a research assistant in a lab at National Taiwan University. When I took this over in July 2026, the campus's report and data work was a dozen-odd scripts on colleagues' own computers: no visible progress, errors only the programmer could read, outputs scattered across personal folders.

There were two things to handle. One was features: bringing those scripts, one by one, into a single platform. The other was flows: draw one report line from end to end and most of it is not a program at all. Someone downloads files from an external system, someone imports them into a database, someone corrects records one by one, with only a few program steps in between.

With the human steps on the flow too, you can see what can be automated and what still needs a person. Counting the 18 flows registered on the platform on 2026-12-15: of 421 steps, programs run 115, about 27%.

This series is about how I gathered all that into an internal research data platform: colleagues press "run" on a web page, the program runs in the background, the screen shows progress live, and every run leaves a record; the steps people do are placed on the same flow.

The development team is four people (me and three colleagues), and about two more colleagues use it; more than 60 feature modules have been registered on it (some are being retired), from report data to authority-control matching (authority control: mapping the many spellings of an institution's name to one standard code).

The positioning, every hard rule, the merge rules and gates, and acceptance are mine; much of the code was written by AI coding agents, and the division of labour is in [one person, many agents](post:col-dp-4-ai-lanes). The platform is still in its first stage: one machine, no CI yet (a pipeline that runs the checks automatically on every push).

Each of the eight posts covers one layer: the first four run from the workflow to how it was built, the next four dig down to the base. One approach runs through all of them: I set the platform's boundaries, and each boundary has a script guarding it.

This post is about the workflow: how a line that is mostly people became a flow visible in the system, the three rules I set, how human steps became nodes (a node: one step on a flow), what was verified and what was not. The oldest part of the platform is the job layer underneath (a job: one background run); workflows were layered on two months later, and the base is written up in [the life of a job](post:col-dp-5-job-platform).

## The problem

The old way had three pains, none of them about "not enough automation":

- Nobody could say which step the line was stuck at. State lived in people's computers and chats.
- A bad hand-off only blew up at the next step. A manually back-filled file with a few rows missing or the wrong columns was usually noticed after the downstream had computed, sometimes after the report was filed.
- After an interruption nobody knew where to resume. Rerun one step, and nobody was sure whether the downstream used the new file or the old one. And the private steps each engineer took along the way were unknowns: hidden coupling.

So what I wanted was not just scheduling. I wanted the steps that were not yet automated to become visible, owned things inside the system, and the data that should be clear to be made transparent. To me that is the first building block of "automating" anything.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| An existing workflow framework (Airflow, Prefect, n8n) | A dozen-step line on one machine would carry a whole extra service; "wait for a person to drop a file in" is an exception there and the main case here; and I need many of the lab's traditional checkpoints and ad-hoc data injections, which their architecture does not fit |
| A message queue plus workers (Celery, RQ and the like) | One more resident service to install, watch and back up, in exchange for throughput I do not need (the reason recorded then; it is also painful on Windows); looking back, nor could I be sure of tracing every IO through the layers to run my own gates, and the transparency I need might end up sealed inside the package |
| The event-driven ETL I had drawn myself | Processing units chaining event objects in memory; it gives none of cross-process, replay or manual file replacement |
| Nodes hand off files only | One machine; a run advances one node at a time; many intermediate files on disk |

I took the fourth. The third was my own earlier drawing: the planning deck of that August had a UML diagram in which every step was a "processing unit" interface consuming one event and emitting one. Two weeks later the decision was file hand-off; all that survived of the drawing were five roles, fetch, clean, compute, output and deliver, now small labels next to each node on the flow chart.

[![What passes between steps: in the 2026-08 sketch each step was a program object chained by events in memory, with no place for a human step; from 2026-09-04 steps hand over files only, people and programs are both nodes, and resume, single-step rerun and manual replacement need no separate engine; only five role labels survived from the sketch](assets/posts/col-dp-1-workflow/ink-etl-abstraction.en.svg)](assets/posts/col-dp-1-workflow/ink-etl-abstraction.en.svg)

The three hard rules:

1. Nodes exchange files only. The upstream step writes files, the downstream step reads them, with no shared in-memory object.
2. One node is one job, each running in its own process.
3. One run has exactly one copy of its state: the `run.json` in that run's folder, written atomically, with no in-memory state kept between requests.

Of the three, the first is the most useful. Resume is "the files are still there, continue from the step not yet done"; single-step rerun is "throw away this step's output and do it again"; manual replacement is "put a different file in that place". None of the three needs a separate engine.

My first aim here was transparency and clear ownership. The file each step hands over works like an API the front and back ends agreed on beforehand: a contract settled in advance, and when I split work on the platform I cut it along these files.

With that agreement, who produces the file, and whether it is right, has a clear owner. It becomes harder to say "someone else handled that, so I don't know the result", and whoever implements a step has to work out how and in what order its files are produced. With ownership clear, I could draw the ETL graph and take a clean inventory of which steps on each report line are done by people and which by external systems (that is how the business works; I drew it as it is).

Once the three rules were set, most of the engine, canvas and inspector were implemented by agents, and what I reviewed was whether the rules held.

## What I did

[![Layers of the research data platform: browser, API layer, workflow layer, runtime orchestrator, job kernel, worker processes and files](assets/posts/col-dp-1-workflow/architecture.en.svg)](assets/posts/col-dp-1-workflow/architecture.en.svg)

The workflow layer (as opposed to the job layer below it) sits on top of the job kernel: it only decides who runs next, and the running is left to the jobs below. Feature code does not know this layer exists; delete the whole layer and every feature still works.

### One: human steps are nodes too

There are five kinds of node:

| Kind | Who does it | What counts as done |
|:--|:--|:--|
| Feature | the platform | a job really runs and its artifacts land in the output port |
| External program | a person, with a program outside the platform | the output file is uploaded to the node's output port |
| Manual | a person | upload a file, or press "done"; a missing required output is refused |
| Confirm (flag) | a person | tick and sign |
| Setup | a person filling a form | added automatically at the front; writes the parameters out as a file |

A flow is a pure declaration: nodes, ports, which port connects to which. At registration the platform adds four things: it turns the form parameters into the first node, attaches each input port's lock to the line, merges the contracts a feature declares for itself into those locks, and handles the edges that only express order. Some steps pass no file along, only "B may start once A is done"; such an edge grows a confirm node in the middle that a person must tick, so that someone owns "A really is done".

![Workflow run screen: three swim lanes, five nodes, stopped at the step a person has to do](assets/posts/col-dp-1-workflow/run-waiting.webp)

*The run screen. A demonstration flow written for the screenshot, running on synthetic survey data. The whole line is one picture; the status bar says which node it is stopped at and whose turn it is.*

![The confirm node selected: the side panel offers "confirm done" and "skip this time"](assets/posts/col-dp-1-workflow/human-step.webp)

*The same demonstration run with the confirm node selected: tick and sign when done, and only then does the flow continue.*

Drawing human steps as nodes had a benefit I had not planned for: the automation ratio can be counted straight from the flow declarations. The 27% in the opening was counted that way.

[![Five kinds of node and the lock on each input port: counting the registry on 2026-12-15, 18 flows and 421 nodes, with at least 455 locks that carry clauses and at least 1,156 clauses; by kind, external 120, feature 115, manual 92, confirm 76, setup 18](assets/posts/col-dp-1-workflow/ink-nodes-gates.en.svg)](assets/posts/col-dp-1-workflow/ink-nodes-gates.en.svg)

### Two: the engine is a function you can call again

There is no separate scheduler service. The engine is just a function, `tick()` (calling it again does no harm, so it is safe whoever calls it and however often), which does the same few things each time: confirm the setup node, collect results and artifacts of finished jobs, pick up manually uploaded files, evaluate locks, and only then start the feature nodes that can run now. "This node can run" and "stuck" are never stored; both are computed each time from `run.json` and the files on disk.

It is called from the job-finished callback: the run's id goes into a queue and one background thread ticks them one by one. On startup the service re-queues every whole run not yet finished, so closing the browser or logging out does not stop a flow. What gets re-queued is the run, not the job running at that moment; what happens to that job is under the costs below.

[![Lifecycle of one run: parameters, manual upload, locks, background jobs, confirm nodes, downloading the artifacts](assets/posts/col-dp-1-workflow/lifecycle.en.svg)](assets/posts/col-dp-1-workflow/lifecycle.en.svg)

Rerunning one node resets every downstream node to "not run" by default, because the most dangerous state is "looks right, actually used the old file". Changing a parameter midway works the same way: the platform lists which nodes already ran on the old value, a person chooses rerun or keep, and the kept nodes are marked "ran on old parameters".

![The workflow canvas with the inspector on the right: a node is selected and the panel lists its input ports, the lock verdicts and the available actions](assets/posts/col-dp-1-workflow/canvas-inspector.webp)

*The canvas of a production flow (node names replaced with generic ones). The right-hand panel is everything about one node: what the locks on its input ports decided, where the outputs are, which actions are available.*

Every action is appended to that run's `log.jsonl`: who waived what, and for what reason, can be looked up afterwards.

## How far it is verified

- The 27% in the opening is my direct count of the registry (counted on 2026-12-15): 18 flows, 421 nodes, 115 of them feature nodes, the rest 120 external, 92 manual, 76 confirm and 18 setup. The denominator includes the confirm and setup nodes the platform grows by itself; without them, programs run 115 of 327, about a third. The project's flow table also gives a per-flow figure of 7% to 50%, which I did not recount, so I do not use it as evidence.
- Of the 18 flows, 12 are originals (report and name-authority flows), and 6 are side-by-side copies kept from the switch-over, marked for removal now that the originals are rewired.
- The two run screenshots above are a demonstration flow on synthetic data, not a real report flow.
- Not verified: multi-machine workers are a direction only, not built; one machine, SQLite and low write volume are the current boundary, and what happens at scale was never measured; the table of legal state transitions is defined, but the checking function currently has no caller, so I will not call it a runtime-enforced state machine.

## Costs and what is not done

- Within one run, the workflow advances one node at a time: the next starts only after the previous one finishes and the locks on its input ports pass. This is deliberate: with two nodes lit at once, a person cannot tell which one to watch. The cost is that two unrelated branches never run at the same time. Other work on the platform still runs in parallel.
- The lock on `run.json` holds within a single process only; several web service processes would be unsafe.
- On a service restart, the workflow layer and the job layer are not yet joined up. The old worker is not killed and finishes its job (see [the life of a job](post:col-dp-5-job-platform)), but the workflow layer has already marked that node failed for a manual rerun, and the old job's record still says "running". The rerun gets a new job number, so the late finish does not overwrite the new output; the trouble is that the states disagree and someone has to tidy up.
- Cancel cannot force a stop. A feature that does not check the flag runs to its natural end.
- The "external program" node does not execute any external program; it only waits for a person to bring the output file back.
- A run is not bound to a snapshot of the flow declaration and parameters as they were at the time.
- No CI pipeline yet (nothing like GitHub Actions checking every push); verification relies on running one validate entry script by hand and comparing against a baseline.

## Next

File hand-off solved "it connects", not "what came across is right". [The next post](post:col-dp-2-contract-gate) is about the lock on every input port.
