A few months after the platform went live, every feature on it was still written on my side. But two colleagues each wrote and maintained their own report and query programs, with their own repos, their own Python environments and dependencies unlike the platform's. Their code had to come onto the platform, and I did not want to move it in.

This post covers three things: the SDK that is the platform's outward surface, how a colleague's repo becomes a form on the platform, and how I actually got them connected. One term first: "plugin" here is this platform's own mechanism for mounting an outside program and running it (fetching an external repo with git and running it as a platform feature). To me it has much in common with today's agent architectures and cloud services: in each, the platform defines the interface and different programs come in carrying their own environments, getting the work done inside one runtime's scheduling and screens.

Background for anyone who has not read the earlier posts: this is the internal platform I built as a research assistant in a lab at National Taiwan University, on one machine with no CI, much of the code written by AI coding agents and the rules and acceptance mine. The first two posts covered [workflows](post:col-dp-1-workflow) that hand off files and the [contract gate](post:col-dp-2-contract-gate) on each input port.

## The problem

The programs to be connected had four properties:

- The algorithms were written and maintained by colleagues, who know better than I do why they compute the way they do.
- Sooner or later their dependencies will differ from the platform's, and the Python version is not guaranteed to match. So room for that had to be left from the start, before the runtime or the dependencies became the thing everything got stuck on.
- They need to run on their own machines first, without coming to me for a deployment after every changed line. So the SDK has to simulate the platform's runtime locally and draw the form too, letting them see roughly what it will look like on the platform.
- The platform must not break because of someone else's push. So once new code (tst-code) is deployed, there has to be a way to check that the package is complete and actually runs.

## What was mine to decide

| Approach | Cost | My view |
|:--|:--|:--|
| Copy the code into the platform repo | From that moment there are two copies; the colleague edits theirs, I edit mine, and nobody knows which is right | A bad approach, but early on I chose this trade-off on purpose, as controlled technical debt that let me deliver in the short term ([how I think about and control technical debt](post:tech-debt-deliberate)). |
| In-process plugin: the platform reads the repo's declaration file and imports it | Their dependencies must be installed into the platform's environment, and their code runs inside the platform's process | Importing directly ties the platform to the external project; not a clean split. As with the row above, it was controlled technical debt I took on early, on purpose. |
| Subprocess plugin: their code runs in its own virtual environment, and only JSON and stdout cross the process boundary | One more protocol, one more process; stopping midway for human review is hard | The approach I consider ideal: platform and outside code decoupled as cleanly as they can be. This is how pyDMS (this platform) connects colleagues' repos today, but at the start it was too far off for a small lab like ours. |

I will not repeat the details of the first two here and go straight to the third: what it took, and how in the end a colleague only has to paste their repo's URL on the platform to use their code there directly.

## What I did

### One: a single zero-dependency SDK as the only outward surface

The platform's outward surface is one SDK. It uses only Python's standard library; its third-party dependency list is empty, and that is a hard rule: a validation script walks every import with an AST (the syntax tree, which lists every import without running the code) and allows only the standard library. The reason is practical. The SDK gets installed into colleagues' environments and must not fight the packages already there, so a clean base matters.

The SDK holds three kinds of thing. First, 13 constructors for declaring forms, from file and text to table. The colleague declares the inputs and the platform draws the form; out of the same declaration grow a pre-check that says before the button is pressed "here is what will happen if you run it this way", and the "⓪ reference" tab. Second, the contracts of [the previous post](post:col-dp-2-contract-gate). Third, local tools for colleagues:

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

What a colleague hands over is often not one program but a main program plus a few small ones that run before or after: merge the earlier half-years first in October, top up the integration codes in this period's database before producing a report. I did not wrap each as its own feature, and I did not add nodes to the workflow. The approach is companion steps: declared on the main feature, run in order inside the same job, each followed by a check, and if the check fails the main program does not run; the form offers "run only this step"; a step that writes the database must pass the write permission. To the colleague, their small program is still their small program, with one more line of declaration.

In early December the SDK moved into its own repo: colleagues install the SDK and not the platform, so its version number has to advance on its own. The current version is 0.16.0.

### Two: colleagues' code runs in its own process, and every version change passes a gate

[![How an external repo comes onto the platform: self-check and push in the colleague's repo, fetched by git, a separate venv, the version gate, and only then the form](assets/posts/col-dp-3-plugin-sdk/onboarding.en.svg)](assets/posts/col-dp-3-plugin-sdk/onboarding.en.svg)

The platform fetches the colleague's repo with git, pins it to one commit, and builds it a separate virtual environment. At run time:

1. The platform writes a JSON command file (parameters, paths) and, according to the needs the repo declares, hands over only the environment variables and credentials it requires.
2. It starts a child process. The shell inside that process is sent in by the platform and uses only the standard library, so the repo's Python or SDK version does not affect the format.
3. Their run function runs in their environment. Progress, data and the record of outbound calls come back as marker lines on stdout.
4. The platform reads the marker lines, the exit code and the files in the result folder.

[![An external project at run time: the platform writes a command file, a child shell, their run function, back to the platform; only JSON, stdout, environment variables and files cross the boundary](assets/posts/col-dp-3-plugin-sdk/runtime.en.svg)](assets/posts/col-dp-3-plugin-sdk/runtime.en.svg)

Only four things cross the process boundary: JSON, stdout, environment variables, files. To the user it looks like a built-in feature, with progress and the three panels, and a workflow node can reference it.

After a colleague pushes a new version, the platform does not switch to it directly. The version gate has three checks: run `check` in their environment; read `describe` and confirm the declaration is readable and the feature id collides with nobody; for the few whose forms are hand-written on the platform side, compare the signatures of the colleague's functions. Only when all three pass is the declaration cache updated, and the new form appears after a restart. If any check fails, the platform rolls back to the old commit and writes a ticket saying where it got stuck. The test server updates automatically; production only fetches and never switches on its own.

![Background checks on the platform admin page: one row each for the platform and every external project, with version, last check time and pass or fail](assets/posts/col-dp-3-plugin-sdk/background-check.webp)

*The background checks under "is anything broken right now" on the platform admin page: checks that run in the background after an external project changes version, one row each for the platform and every external project, saying whether it passed; a project that fails has its features held back. Colleagues' repo names are replaced with code names.*

### Three: how I actually connected the colleagues

The protocol was the easy part. The hard part was two people's long-lived code whose habits differed from the platform's rules.

Round one: the platform as the shell, the algorithm with its original author. The split was: the platform owns the form, database credentials, progress, workflow and human-review screens; the colleague's code owns only the algorithm. Within a week the report-data engine, three Word reports plus one, and a set of 7 query tools were connected. Where something broke the rules I did not edit their repos directly. The approach was demonstration commits on a copy: one rule per commit, a comment in the code giving the reason, and the colleague applying it with `git am`. Ten for the report-data engine, 39 across the other three repos, 49 in total.

The rules that mattered:

- Credentials never enter version control; once in the history, the password is rotated.
- Import does nothing: loading a module may not connect to a database.
- A failed connection raises; it does not return `False`.
- Progress goes through the reporter the platform provides, not `print`.
- The dependency list is ASCII only, with pinned versions.
- Say so before changing a seam: function names, parameter names, output file names, sheet names, form keys, feature ids. A seam table is kept in the README.
- Real data never enters the repo.

Round two: pushing the SDK. Each repo was split into a few small PRs: rules, the SDK wheel, form declarations, seam documentation, small fixes. The PRs were opened in their repos, I did not merge on their behalf, and when to merge is their decision; 18 in total. Their content is now all on the main line of the colleagues' repos, and the platform follows that main line. The rule sheet for colleagues has 21 rules, each with "what happens if broken, how to fix".

## How far it is verified

- The platform has the two colleagues' 4 repos registered, all running in subprocess mode, their forms grown from their own SDK declarations. The deployment rehearsal record lists 14 declarative features usable (the document's own figure, not rerun).
- The handoff note of the time: the three repos' own tests at 85, 68 and 45 items, a 54-item smoke test that touches no database; the platform's full validation at 74 scripts green (plus 1 that was already red and unrelated), 7 workflows building.
- The SDK's zero dependencies are guarded by the AST import scan; on the platform side another 22-item validation guards "what is used is the installed copy": version sufficient, source not the repo tree, the platform's `ctx` satisfying the SDK interface, all 149 names the platform imports present in the installed SDK.
- Before the SDK 0.14.0 release it went through two independent reviews; the outcome is in [one person, many agents](post:col-dp-4-ai-lanes).
- Not verified: the version gate's only evidence is my own record of deliberately breaking a version; there is no count of production interceptions. The cost of one extra process start was not measured. There are only two colleagues; whether this approach is too heavy for ten, I do not know.

## Costs and what is not done

- Subprocess mode does not support "stop midway and wait for review", nor the platform's SQL interface.
- Every read of a declaration spawns another process.
- The gate looks at declarations and loading, not at algorithm results; whether the algorithm is right is still for the colleagues' own tests to show.

## Next

Three posts have described what the platform looks like. [The next](post:col-dp-4-ai-lanes) is about how it was built: one person and many AI agents, where the rules live, who may merge, and how to know nothing broke.
