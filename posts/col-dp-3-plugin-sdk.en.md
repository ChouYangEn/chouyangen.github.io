A few months after the platform went live, every feature on it was still written on my side. But two colleagues each wrote and maintained their own report and query programs, with their own repos, their own Python environments and dependencies unlike the platform's. Their code had to come onto the platform, and I did not want to move it in.

This post covers three things: the SDK that is the platform's outward surface, how a colleague's repo becomes a form on the platform, and how I actually got them connected. One term first: "plugin" here means this platform's own mechanism (fetching an external repo with git and running it as a platform feature); it has nothing to do with Claude Code plugins.

Background for anyone who has not read the earlier posts: I am a research assistant in a lab at National Taiwan University. From July 2026 I turned a set of hand-relayed report scripts into an internal research data platform, single machine, no CI, with most of the code written by AI coding agents and the rules and acceptance mine. The first two posts covered [workflows](post:col-dp-1-workflow) that hand off files and the [contract gate](post:col-dp-2-contract-gate) on each input port.

## The problem

The programs to be connected had four properties:

- The algorithms were written and maintained by colleagues, who know better than I do why they compute the way they do.
- Their dependencies differ from the platform's, and the Python version is not guaranteed to match.
- They need to run on their own machines first, without coming to me for a deployment after every changed line.
- The platform must not break because of someone else's push.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Copy the code into the platform repo | From that moment there are two copies; the colleague edits theirs, I edit mine, and nobody knows which is right |
| In-process plugin: the platform reads the repo's declaration file and imports it | Their dependencies must be installed into the platform's environment, and their code runs inside the platform's process |
| Subprocess plugin: their code runs in its own virtual environment, and only JSON and stdout cross the process boundary | One more protocol, one more process; stopping midway for human review is not possible |

The platform had the second first. For colleagues' repos I chose the third, decided in late November of that year; two days later it could be managed from the web: a platform admin pastes a repo URL, and it is checked before download, update, reinstall, disable or remove, with no shell on the host.

Mine: the SDK's zero dependencies, the four things allowed on the subprocess boundary, the three checks of the version gate, the rule sheet for colleagues. Not mine: how the algorithms compute belongs to the colleagues, and I never changed a line; when their repos merge my PRs is their call; the SDK internals, the subprocess shell and the admin page were mostly implemented by agents.

## What I did

### One: a single zero-dependency SDK as the only outward surface

The platform's outward surface is one SDK whose dependency list is empty, and stays empty: a validation script walks every import with an AST and allows only the standard library. The reason is practical. The SDK gets installed into colleagues' environments and must not fight the packages already there.

The SDK holds three kinds of thing. First, 13 constructors for declaring forms: file, text, multi-line text, number, choice, checkbox, date, prompt, table, sheet, column, pick, section. The colleague declares the inputs; the platform draws the form. Three things grow out of the declaration: `precheck()`, which lets a feature say before the button is pressed "here is what will happen if you run it this way", in only four kinds of sentence, block, warn, inform, disable ("your data has no such column, so this option is unavailable", greying the field rather than failing afterwards); declaring a `Reference` adds a "⓪ reference" tab; and a file field can carry a tidying recipe, so that when a file has the wrong shape the recipe picks the sheet, sets the header row and maps the column names, and the feature contains no tolerant file-reading code. Second, the contracts of [the previous post](post:col-dp-2-contract-gate). Third, local tools for colleagues:

| Tool | What it does |
|:--|:--|
| `init` | Generates a skeleton: declaration file, form and run function, tests. Runs without changing a character |
| `check` | Runs the same code the platform runs at load. Pass here, pass on the platform |
| `describe` | Prints the declaration the platform will read, as one line of JSON |
| `web` | Opens a local web page whose form and run screen match the platform's |
| `run_local()` | Runs the feature straight from the console |

Local console, local web page and platform share one lifecycle function. What a colleague sees on their own machine is what will happen on the platform.

![A form grown from a declaration: cards, a grid, conditional display, and the sheets and columns listed automatically next to the file field](assets/posts/col-dp-3-plugin-sdk/form-from-declaration.webp)

*The ① setup tab of one feature. Not one line of front-end code; the whole form grows from the SDK declaration, and once a file is chosen the sheet and column dropdowns fill themselves.*

![The ⓪ reference tab: file specifications, what each step does, the flow chart](assets/posts/col-dp-3-plugin-sdk/reference-page.webp)

*The "⓪ reference" tab of the same feature. Declaring a `Reference` produces this page; the author writes no separate manual, and there are no two copies to drift apart.*

What a colleague hands over is often not one program but a main program plus a few small ones that run before or after: merge the earlier half-years first in October, top up the integration codes in this period's database before producing a report. I did not wrap each as its own feature, and I did not add nodes to the workflow. The approach is companion steps: declared on the main feature, run in order inside the same job, each followed by a check, and if the check fails the main program does not run; the form offers "run only this step"; a step that writes the database must pass the write permission. To the colleague, their small program is still their small program, with one more line of declaration.

In early December the SDK moved into its own repo: in the previous 90 days, 68 of its 89 commits had also touched the platform, the two were tightly bound, but colleagues install the SDK and not the platform, so its version number has to advance on its own. The next day the installation method changed as well: platform and colleagues alike download the wheel, put it in their own repo's `vendor/` and install by relative path, after anonymous pip on the production host got a 404 fetching the private repo's release. The current version is 0.16.0.

### Two: colleagues' code runs in its own process, and every version change passes a gate

[![How an external repo comes onto the platform: self-check and push in the colleague's repo, fetched by git, a separate venv, the version gate, and only then the form](assets/posts/col-dp-3-plugin-sdk/onboarding.en.svg)](assets/posts/col-dp-3-plugin-sdk/onboarding.en.svg)

The platform fetches the colleague's repo with git, pins it to one commit, and builds it a separate virtual environment. At run time:

1. The platform writes a JSON command file (parameters, paths) and, according to the needs the repo declares, hands over only the environment variables and credentials it requires.
2. It starts a child process. The shell inside that process is sent in by the platform and uses only the standard library, so the repo's Python or SDK version does not affect the format.
3. Their run function runs in their environment. Progress, data and the record of outbound calls come back as marker lines on stdout.
4. The platform reads the marker lines, the exit code and the files in the result folder.

[![An external project at run time: the platform writes a command file, a child shell, their run function, back to the platform; only JSON, stdout, environment variables and files cross the boundary](assets/posts/col-dp-3-plugin-sdk/runtime.en.svg)](assets/posts/col-dp-3-plugin-sdk/runtime.en.svg)

Only four things cross the process boundary: JSON, stdout, environment variables, files. To the user it looks like a built-in feature, with progress and the three panels, and a workflow node can reference it.

After a colleague pushes a new version, the platform does not switch to it directly. The version gate has three checks: run `check` in their environment; read `describe` and confirm the declaration is readable and the feature id collides with nobody; for the few hand-written front ends, compare signatures. Only when all three pass is the declaration cache updated, and the new form appears after a restart. If any check fails, the platform rolls back to the old commit and writes a ticket saying where it got stuck. The test server updates automatically; production only fetches and never switches on its own.

![Diagnostics on the external-project admin page: check a URL before adding, the project list, and for each problem what was seen, whose it is and the next step](assets/posts/col-dp-3-plugin-sdk/plugin-diagnostics.webp)

*Diagnostics on the external-project admin page. The two projects shown are fictional demonstrations not downloaded in the screenshot environment, so both read "broken"; the point is that every problem is written as "what was seen, whose it is, the next step".*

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

Round two: pushing the SDK. Each repo was split into a few small PRs: rules, the SDK wheel, form declarations, seam documentation, small fixes. The PRs were opened in their repos, I did not merge on their behalf, and when to merge is their decision; 18 in total. The rule sheet for colleagues has 21 rules, each with "what happens if broken, how to fix".

## How far it is verified

- Old and new side by side: old and new versions ran in parallel on the same parameters, 4 and 6 reports of two kinds, with identical numbers.
- The platform's external-project registry has 6 entries: 4 subprocess mode with declarative forms, 1 in-process library, 1 disabled; 2 owners (counted from the registry file). The deployment rehearsal record lists 14 declarative features usable (the document's own figure, not rerun).
- The handoff note of the time: the three repos' own tests at 85, 68 and 45 items, a 54-item smoke test that touches no database; the platform's full validation at 74 scripts green (plus 1 that was already red and unrelated), 7 workflows building.
- The SDK's zero dependencies are guarded by the AST import scan; on the platform side another 22-item validation guards "what is used is the installed copy": version sufficient, source not the repo tree, the platform's `ctx` satisfying the SDK interface, all 149 names the platform imports present in the installed SDK.
- Before the 0.14.0 release, two independent reviews and one adjudication: 7 high-severity items all fixed, 21 medium all handled, of 23 low 9 changed and 14 recorded as will-not-fix (the review adjudication document's record).
- Not verified: the version gate's only evidence is my own record of deliberately breaking a version; there is no count of production interceptions. Whether the colleagues have applied the demonstration commits and rotated the passwords is not confirmed in the handoff documents, and I will not claim it for them. The cost of one extra process start was not measured. There are only two colleagues; whether this approach is too heavy for ten, I do not know.

## Costs and what is not done

- Subprocess mode does not support "stop midway and wait for review", nor the platform's SQL interface.
- Every read of a declaration spawns another process.
- The workflows using colleagues' repo versions coexist as copies alongside the originals; nothing has been switched over.
- The decision record for subprocess mode still says "proposal" in its status while the registry already uses it; the documentation lags the code.
- The 18 PRs were not yet merged when the documents were written.
- The gate looks at declarations and loading, not at algorithm results; correctness rests on the side-by-side runs.

## Next

Three posts have described what the platform looks like. [The next](post:col-dp-4-ai-lanes) is about how it was built: one person and many AI agents, where the rules live, who may merge, and how to know nothing broke.
