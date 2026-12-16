A few months after the platform went live, every feature on it was still written on my side. But two colleagues on the team each wrote and maintained their own report and query programs, with their own repos, their own Python environments and dependencies unlike the platform's.

Their code had to come onto the platform, and I did not want to move it in; to meet the deadlines, though, at first I moved it in anyway.

This post covers three things: the SDK that is the platform's outward surface, how a colleague's repo becomes a form on the platform, and how I actually got them connected. It is the part of the platform where I changed my mind most often, three ways of connecting in three months, so I tell it in the order the decisions changed.

One term first: "plugin" here is this platform's own mechanism for mounting an outside program and running it (fetching an external repo with git and running it as a platform feature).

To me it has much in common with a main site handing work to another cloud service, or an AI's main session handing a task to a subagent or a tool: the host defines the interface, the other side gets the work done in its own environment, and only the result comes back.

Background for anyone who has not read the earlier posts: this is the internal platform I built as a research assistant in a lab at National Taiwan University, on one machine with no CI, much of the code written by AI coding agents and the rules and acceptance mine. The first two posts covered [workflows](post:col-dp-1-workflow) that hand off files and the [contract gate](post:col-dp-2-contract-gate) on each input port.

## The problem

The programs to be connected had four properties:

- The algorithms were written and maintained by colleagues, who know better than I do why they compute the way they do.
- Sooner or later their dependencies will differ from the platform's, and the Python version is not guaranteed to match. So room for that had to be left from the start, before the runtime or the dependencies became the thing everything got stuck on.
- They need to run on their own machines first, without coming to me for a deployment after every changed line. So the SDK has to simulate the platform's runtime locally and draw the form too, letting them see roughly what it will look like on the platform.
- The platform must not break because of someone else's push. So after a colleague pushes a new version and the platform fetches it, there has to be a way to check that the package is complete and actually runs.

## What was mine to decide

| Approach | Cost | My view |
|:--|:--|:--|
| Copy the code into the platform repo | From that moment there are two copies; the colleague edits theirs, I edit mine, and nobody knows which is right | A bad approach, but early on I chose this trade-off on purpose, as controlled technical debt that let me deliver in the short term ([how I think about and control technical debt](post:tech-debt-deliberate)). |
| In-process plugin: the platform reads the repo's declaration file and imports it | Their dependencies must be installed into the platform's environment, and their code runs inside the platform's process | Importing directly ties the platform to the external project; not a clean split. As with the row above, it was controlled technical debt I took on early, on purpose. |
| Subprocess plugin: their code runs in its own virtual environment, and only JSON and stdout cross the process boundary | One more protocol, one more process; stopping midway for human review is hard | The approach I consider ideal: platform and outside code decoupled as cleanly as they can be. This is how pyDMS (this platform) connects colleagues' repos today, but at the start it was too far off for a small lab like ours. |

These three are the three stops I passed through, in order, over three months: the first two are debt I took on deliberately to deliver, the third is what it looks like with the debt repaid.

I will not repeat the implementation details of the first two; a short section first on how the decision changed, then the third: what it took, and how in the end a colleague only has to paste their repo's URL on the platform to use their code there directly.

## What I did

### One: how the decision got to subprocesses

| When | The approach then | Why it changed |
|:--|:--|:--|
| September to October | Copy the colleagues' code into the platform, with AI coding agents rewriting it in the platform's style | The reports shipped, but the same report engine existed in the platform as two copies from two points in time; every update from the colleague meant I merged it in again |
| October to mid-November | In-process plugin: the platform fetches the repo with git, reads the declaration file and imports it; external projects share the platform's virtual environment | No more copy-paste, but the dependencies were tied together; what was mounted was still the rewritten copy on my machine |
| Late November | Subprocess: the colleague's code runs in its own environment, the platform neither copies nor rewrites it; forms hand-written on the platform side for now | The environments were separate, but each form was written twice, and a renamed parameter on their side broke the platform's form |
| Two days later | The form's home moves into the colleague's repo: they declare it with the SDK and the platform draws it from the declaration | This is how it is now; in December the workflows were rewired to it and the old implementation marked for removal |

The first stop was my deliberate choice. The SDK was then only a contract layer for the platform's own features, not something I could hand to colleagues, and the report deadlines were right in front of me. I copied first and wired things up first, and set a date for repaying the debt: once the reports were about ninety percent delivered, go back and deal with it.

Taking stock in late November, I finally saw it clearly: I had been maintaining, on behalf of two colleagues, a rewritten version that existed only on my machine; it and the colleagues' own copies evolved separately, and every version change and reconciliation was done by me, by hand. So I changed the standard from "the platform tidies everyone's code into one style" to "good enough to use": responsibility for the code goes back to its author, and the platform guards three things only: the call interface matches, the output can be collected, and environment variables are supplied by the platform.

The environments had to be separate as well: an early version of one report engine computed by loading a C# DLL from Python, and the package it needed had clashed with the platform's versions.

The SDK's design was overturned once along the way too. I first meant to have the platform pass live objects straight to the colleague's package, both sides in one runtime, the platform drawing their screens for them.

Doing it showed how messy that was: objects cannot cross a process boundary, and the two sides' versions end up locked together. So I rewrote the SDK substantially: how a form is drawn and in what order a run proceeds are things the SDK does by itself, a colleague sees the same screen on their own machine without the platform, and only data passes between the platform and the colleague.

### Two: a single zero-dependency SDK as the only outward surface

The platform's outward surface is one SDK. It uses only Python's standard library; its third-party dependency list is empty, and that is a hard rule: a validation script walks every import with an AST (the syntax tree, which lists every import without running the code) and allows only the standard library.

The reason is practical. The SDK gets installed into colleagues' environments and must not fight the packages already there, so a clean base matters.

The SDK holds three kinds of thing. First, constructors for declaring forms, from file and text to table. The colleague declares the inputs and the platform draws the form; out of the same declaration grow a pre-check that says before the button is pressed "here is what will happen if you run it this way", and the "⓪ reference" tab. Second, the contracts of [the previous post](post:col-dp-2-contract-gate). Third, local tools for colleagues:

| Tool | What it does |
|:--|:--|
| `init` | Generates a skeleton: declaration file, form and run function, tests. Runs without changing a character |
| `check` | Runs the same code the platform runs at load. Pass here, pass on the platform |
| `describe` | Prints the declaration the platform will read, as one line of JSON |
| `web` | Opens a local web page whose form and run screen match the platform's |
| `run_local()` | Runs the feature straight from the console |

Local console, local web page and platform share one lifecycle function. What a colleague sees on their own machine is what will happen on the platform.

![A form grown from a declaration: single-line text, multi-line text, number, dropdown, checkbox and file upload, each with a note underneath](assets/posts/col-dp-3-plugin-sdk/form-from-declaration.webp)

*The ① setup tab of the example feature that demonstrates "every input type". Not one line of front-end code; the whole form grows from the SDK declaration, down to the note under each field.*

![The ⓪ reference tab: five steps of "roughly what will happen" and a table of "the defaults and why"](assets/posts/col-dp-3-plugin-sdk/reference-page.webp)

*The "⓪ reference" tab of another feature: roughly what will happen if you run it this way, and why each default is what it is. Declaring a `Reference` produces this page; the author writes no separate manual, and there are no two copies to drift apart.*

What a colleague hands over is often not one program but a main program plus a few small ones that run before or after: merge the earlier half-years first in October, top up the integration codes in this period's database before producing a report.

I did not wrap each as its own feature, and I did not add nodes to the workflow. The approach is companion steps: declared on the main feature, run in order inside the same job, each followed by a check, and if the check fails the main program does not run; the form offers "run only this step"; a step that writes the database must pass the write permission.

To the colleague, their small program is still their small program, with one more line of declaration.

In early December the SDK moved into its own repo: colleagues install the SDK and not the platform, so its version number has to advance on its own. The current version is 0.17.0.

### Three: colleagues' code runs in its own process, and every version change passes a gate

[![How an external repo comes onto the platform: self-check and push in the colleague's repo, fetched by git, a separate venv, the version gate, and only then the form](assets/posts/col-dp-3-plugin-sdk/onboarding.en.svg)](assets/posts/col-dp-3-plugin-sdk/onboarding.en.svg)

The platform fetches the colleague's repo with git, pins it to one commit, and builds it a separate virtual environment. At run time:

1. The platform writes a JSON command file (parameters, paths) and, according to the needs the repo declares, hands over only the environment variables and credentials it requires.
2. It starts a child process. The shell inside that process is sent in by the platform and uses only the standard library, so the repo's Python or SDK version does not affect the format.
3. Their run function runs in their environment. Progress, data and the record of outbound calls come back as marker lines on stdout.
4. The platform reads the marker lines, the exit code and the files in the result folder.

[![An external project at run time: the platform writes a command file, a child shell, their run function, back to the platform; only JSON, stdout, environment variables and files cross the boundary](assets/posts/col-dp-3-plugin-sdk/runtime.en.svg)](assets/posts/col-dp-3-plugin-sdk/runtime.en.svg)

Only four things cross the process boundary: JSON, stdout, environment variables, files. To the user it looks like a built-in feature, with progress and the three panels, and a workflow node can reference it.

After a colleague pushes a new version, the platform does not switch to it directly. The version gate has four checks: run `check` in their environment; read `describe` and confirm the declaration is readable and the feature id collides with nobody; for the few whose forms are hand-written on the platform side, compare the signatures of the colleague's functions; and confirm that the field names, output names and check names the workflows use still exist in the new version.

The fourth was added in December when the workflows were rewired to the colleagues' packages: the flows now depend on names they declare, so a rename has to be seen at the version change.

Only when all four pass is the declaration cache updated, and the new form appears after a restart. If any check fails, the platform rolls back to the old commit and writes a ticket saying where it got stuck. The test server updates automatically; production only fetches and never switches on its own.

![Background checks on the platform admin page: one row each for the platform and every external project, with version, last check time and pass or fail](assets/posts/col-dp-3-plugin-sdk/background-check.webp)

*The background checks under "is anything broken right now" on the platform admin page: checks that run in the background after an external project changes version, one row each for the platform and every external project, saying whether it passed; a project that fails has its features held back. Colleagues' repo names are replaced with code names.*

### Four: how I actually connected the colleagues

The protocol was the easy part. The hard part was two people's long-lived code whose habits differed from the platform's rules.

Round one: the platform as the shell, the algorithm with its original author. The split was: the platform owns the form, database credentials, progress, workflow and human-review screens; the colleague's code owns only the algorithm. Within a week the report-data engine, three Word reports plus one, and a set of 7 query tools were connected.

Where something broke the rules I did not edit their repos directly: they maintain that code, and if I edited it there would be two versions and no saying whose fault a breakage was.

The approach was demonstration commits on a copy: one rule per commit, a comment in the code giving the reason, and the colleague applying it with `git am`; 49 in total. That way they can see why each one changes what it does, and apply them selectively. The rules were mine; the demonstration commits were made by AI coding agents following those rules.

The rules that mattered:

- Credentials never enter version control; once in the history, the password is rotated.
- Import does nothing: loading a module may not connect to a database.
- A failed connection raises; it does not return `False`.
- Progress goes through the reporter the platform provides, not `print`.
- The dependency list is ASCII only, with pinned versions.
- Say so before changing a seam: function names, parameter names, output file names, sheet names, form keys, feature ids. A seam table is kept in the README.
- Real data never enters the repo.

Round two: pushing the SDK. Each repo was split into a few small PRs: rules, the SDK wheel, form declarations, seam documentation, small fixes.

The PRs were opened in their repos, I did not merge on their behalf, and when to merge is their decision; 18 in total, whose content all ended up on the main line of the colleagues' repos; the last 3, opened after those, were still waiting for them to merge as of 15 December. The rule sheet for colleagues gives each rule with "what happens if broken, how to fix".

### Five: old and new side by side, compared before switching

Connected is not the same as switched over. The old implementation (the copy rewritten inside the platform) had already produced official reports, so I kept old and new side by side for a while: the colleagues' packages mounted alongside, the workflows still on the old implementation.

They were compared once when first connected: old and new run with the same parameters, 4 and 6 reports of the two kinds, the numbers identical.

Before the switch in December they were compared again. For the report-producing stage of six report workflows (two nodes: compute the data, produce the Word file), the new path and the old path each ran once with the same parameters, and Excel and Word were compared cell by cell; only at 0 cells different were the nodes rewired to the colleagues' packages.

Two known discrepancies remain, both traced to a cause: the row order of one Excel file differs from run to run with identical content; and one date field's default differs from before, for which a reminder was added. After the switch, the old implementation no longer serves any workflow; it is marked for removal, and its code is kept as a fallback.

This step also changed who owns the checks: the checks before and after a run used to be a copy the platform wrote for the colleagues; after the switch they live in the colleagues' own repos, and the platform only wires them onto the workflow's locks.

## How far it is verified

- The platform has the two colleagues' 4 repos registered, all running in subprocess mode, their forms grown from their own SDK declarations. At the deployment rehearsal in late November, 14 features grown from declarations were usable; I have not recounted since.
- At the first-round handoff: the three repos' own tests at 85, 68 and 45 items, a 54-item smoke test that touches no database; the platform's full validation at 74 scripts green (plus 1 that was already red and unrelated), 7 workflows building.
- The switch-over round ran on an isolated test server with the database read-only: besides the cell-by-cell comparison above, deliberately bad files were all stopped by the locks at node entry; 41 features each ran one case as an ordinary user, and all completed.
- The SDK's zero dependencies are guarded by the AST import scan; on the platform side another 22-item validation guards "what is used is the installed copy": version sufficient, source not the repo tree, the platform's `ctx` satisfying the SDK interface, all 149 names the platform imports present in the installed SDK.
- Before the SDK 0.14.0 release it went through two independent reviews; the outcome is in [one person, many agents](post:col-dp-4-ai-lanes).
- Not verified: the version gate's only evidence is my own record of deliberately breaking a version; there is no count of production interceptions. The cost of one extra process start has not been measured systematically. There are only two colleagues; whether this approach is too heavy for ten, I do not know.

## Costs and what is not done

- Subprocess mode does not support "stop midway and wait for review", nor the platform's SQL interface. The one report flow that has to stop midway for a person to confirm therefore stays on the platform's built-in version.
- Every read of a declaration spawns another process.
- The gate looks at declarations, loading and names, not at algorithm results; whether the algorithm is right is still for the colleagues' own tests to show.
- Three ways of connecting in three months is a cost in itself: at each change, the previous one's adapters and documents had to be cleared away. I do not regret the first two stops, since without them the reports would not have shipped; but "the rewritten version exists only on my machine" is something I should have treated as a warning sign sooner.

## Next

Three posts have described what the platform looks like. [The next](post:col-dp-4-ai-lanes) is about how it was built: one person and many AI agents, where the rules live, who may merge, and how to know nothing broke.
