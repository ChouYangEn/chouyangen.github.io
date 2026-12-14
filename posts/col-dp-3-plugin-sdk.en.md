Up to the [previous episode](post:col-dp-2-contract-gate), every feature on the platform was written on my side. But two colleagues each write and maintain their own reporting and query programs, with their own repositories and their own Python environments.

This episode covers three things: the SDK that is the platform's outward-facing layer, how a colleague's repo becomes a form on the platform, and how I actually helped them get connected. One term first: "plugin" here means **this platform's own mechanism** (fetch an external repo with git and run it as a platform feature). It has nothing to do with Claude Code plugins.

## The problem

The programs to connect have a few properties:

- The algorithms are written and maintained by colleagues, who know better than I do why they compute what they compute.
- Their dependencies differ from the platform's, and the Python version is not guaranteed to match.
- They need to run things on their own machines first, not come to me for a deployment after every changed line.
- The platform must not break because of someone else's push.

## Options compared

**Copy the code into the platform's repository.** The fastest way to go live, but from that moment there are two copies; the colleague changes theirs, I change mine, and nobody knows which one is right.

**In-process plugin: the platform reads the declaration file in their repo and imports it directly.** This is the mode the platform had first. It is simple, but their dependencies must be installed into the platform's environment and their code runs inside the platform's process.

**Subprocess plugin: their code runs in its own virtual environment, and only JSON and standard output cross the process boundary.** One more protocol and one more process, in exchange for two environments that do not affect each other. For colleagues' repos this is what I chose (a decision of 2026-11-23; two days later it could be managed from the web as well: the platform administrator pastes a repo URL, and it is checked before being downloaded, updated, reinstalled, disabled or removed, without logging into the host to type commands).

The platform's registry of external projects currently has 6 entries: 4 in subprocess mode with a declared form, 1 in-process library, 1 disabled; the owner field has 2 distinct people (all counted from the registry file).

## Decision one: one zero-dependency SDK is the only outward surface

The platform has one outward surface, an SDK. Its dependency list is empty and "stays empty forever": a validation script walks every import with the AST and allows only the standard library. The reason is practical: the SDK gets installed into colleagues' environments, and I cannot let it fight with the packages they already have.

The SDK holds three kinds of things:

- **Constructors for declaring a form, 13 of them**: file, text, multi-line text, number, choice, checkbox, date, prompt, table, sheet, column, pick, section. The colleague declares inputs; the platform draws the form. Three more things grow out of the declaration: `precheck()` lets a feature say, before the button is pressed, "this is what will happen if you run it like this", in only four kinds of sentence, `block`, `warn`, `info` and `disable` ("your data has no such column, so this option is unavailable", greying the field out instead of failing afterwards); declaring a `Reference` adds a "⓪ reference" tab holding file specifications, a flow chart (a self-contained inline SVG, look but don't click) and what each step does; and the upload field can carry a tidying recipe (`Input.file(adapter=True)`) which, when a file has the wrong shape, picks the sheet, sets the header row and maps the column names, called by the platform and the local runner alike before the run starts, so that **no tolerant file-reading code is written inside the feature**.
- **Contracts**: `@clause`, `requires` and `ensures` from the [previous episode](post:col-dp-2-contract-gate).
- **Local tools for colleagues**, all reached through the SDK's command line:

| Tool | What it does |
|:--|:--|
| `init` | Generates a scaffold: declaration file, form and run function, tests. It runs without changing a word |
| `check` | The same code the platform runs when it loads the project. The principle: "if it passes here, it passes on the platform" |
| `describe` | Prints the declaration the platform will read, as one line of JSON |
| `web` | Opens a local web page whose form and run screen are the same as on the platform |
| `run_local()` | Runs the feature straight from a console |

The local console, the local web page and the platform share one lifecycle function. Of the whole design this is the point I care about most: **what a colleague sees on their own machine is what will happen on the platform.**

![A form grown from a declaration: cards, a grid, conditional display, and the sheets and columns listed automatically next to the file field](assets/posts/col-dp-3-plugin-sdk/form-from-declaration.webp)

*The ① setup tab of one feature (interface in Chinese). There is not one line of front-end code behind this form; all of it grows from the SDK declaration, and once a file is chosen the sheet and column drop-downs fill themselves.*

![The ⓪ reference tab: file specifications, what each step does, the flow chart](assets/posts/col-dp-3-plugin-sdk/reference-page.webp)

*The "⓪ reference" tab of the same feature (interface in Chinese). Declaring a `Reference` produces this page; the author writes no separate manual, and there are never two copies drifting apart.*

Releases have discipline too. After building the wheel, the build script opens it and checks file by file that it contains only the SDK; then it installs it into a clean virtual environment and runs the self-check. A colleague's declaration file states a version range, not a fixed version. The changelog has a section called "known, won't fix". Before 0.14.0 was released it went through two independent reviews plus one verdict: 7 high-severity findings all fixed, 21 medium all handled, and of 23 low, 9 changed and 14 deliberately left (as recorded in the review verdict document in the repo).

The SDK is now at 0.16.0 (2026-12-09). Counted from the wheel: 76 files, 48 of them `.py`, of which 28 are top-level modules, plus the `sql/` sub-package and the documents shipped inside the wheel. In December it moved into **its own repository** (decision of 2026-12-08): over the previous 90 days, 68 of the SDK's 89 commits also touched the platform, so the two are tightly bound, but colleagues install the SDK, not the platform, and its version number has to be able to move on its own. The installation method changed the next day (2026-12-09): **the platform and colleagues alike download the wheel, put it in their own repo's `vendor/` and install it by relative path**, no more pip install from a link. The cause was concrete: anonymous pip on the production host fetching a release from a private repo got a 404. On the platform side a 22-check validation now guards "what is used is the installed copy": the version is high enough, the source is not the repo tree, the platform's `ctx` satisfies the SDK's interface, and all 149 names the platform imports exist in the installed SDK. What 0.16.0 itself added is for "blocked without knowing why": at registration the platform first checks that `precheck()` accepts the arguments it will receive, the sentence for "the check program itself failed to run" is one copy shared by platform and local runner, and a card's display condition is pushed down to every field inside it.

## An author's helper scripts are companion steps, not separate features

What a colleague hands over is often not one program but a main program plus a few small ones that go "do this first" or "then do that": in October, merge the first-half-year files from previous years first; before producing the report, insert a few consolidation codes into this period's database. The usual answers are to wrap each as its own feature, or to draw a few more nodes on the workflow. I considered both and rejected both: the first makes the user click several times, the second adds several boxes for a person to confirm to every flow.

The decision of 2026-10-07 was the **companion step** (`Companion`): declared on the main feature and run in order inside the same job; each step is followed by a check, and if a `block` check fails the main program does not run (blocked in the workflow too); the ⓪ reference tab and the workflow node show whose step it is; the form has a "run only this step" button; a step that writes to the database must pass the write-permission check. For the colleague, their small script is still their small script, with one line of declaration added.

One more sentence was settled in the same period, and it comes back in [the write-paths episode](post:col-dp-7-write-paths): **generic tools are for developers; derived versions with pinned parameters are for production.** The mother can choose anything and needs a high role; the derived version has one field left and is open to ordinary users. The SDK's `fixed_params` exists for this.

## Decision two: colleagues' code runs in its own process

[![How an external repo comes onto the platform: self-check and push in the colleague's repo, fetched by git, a separate venv, the version gate, and only then the form](assets/posts/col-dp-3-plugin-sdk/onboarding.en.svg)](assets/posts/col-dp-3-plugin-sdk/onboarding.en.svg)

The platform fetches the colleague's repo with git, pins it to a commit and builds a separate virtual environment for it. At run time:

1. The platform writes a JSON command file (parameters, paths) and, according to the needs the project declares, gives it only the environment variables and credentials it needs.
2. A subprocess starts. The shell of that subprocess is shipped in by the platform and uses only the standard library, so whichever Python or SDK version they have does not affect the format.
3. Their run function executes in their environment. Progress, data and records of outbound calls come back as marker lines on standard output.
4. The platform reads the marker lines, the exit code and the files in the result folder.

[![An external project at run time: the platform writes a command file, a child shell, their run function, back to the platform; only JSON, stdout, environment variables and files cross the boundary](assets/posts/col-dp-3-plugin-sdk/runtime.en.svg)](assets/posts/col-dp-3-plugin-sdk/runtime.en.svg)

Only four things cross the process boundary: JSON, standard output, environment variables and files. To the user it has progress and the three panels like a built-in feature, and a workflow node can refer to it.

## Decision three: a version change has to pass a gate

After a colleague pushes a new version, the platform does not switch to it directly. The version gate has three checks:

1. Run `check` in **their environment**.
2. Read `describe`: the declaration must be readable and the feature id must not collide with anyone else's.
3. For the few features with a hand-written front end, compare whether the signature changed.

Only when all three pass is the declaration cache updated, and the new form appears after a restart. If any check fails, the platform goes back to the old commit and writes a ticket saying where it stopped. The test server updates automatically; the production server only fetches and does not switch by itself.

![Diagnostics on the external-project admin page: check a URL before adding, the project list, and for each problem what was seen, whose it is and the next step](assets/posts/col-dp-3-plugin-sdk/plugin-diagnostics.webp)

*The diagnostics view of the external-project admin page (interface in Chinese). The two projects are made-up demo entries that were never downloaded in the screenshot setup, so both show "broken"; the point is that every problem is written as "what was seen, whose it is, next step", not what a healthy state looks like.*

To be honest about it: the evidence for this gate so far is a recorded test in which I broke a version on purpose. I have no number for "how many times it stopped something in production".

## How I actually helped colleagues connect

The protocol is the easy part. The hard part is two people who have each written code for a long time, with habits that differ from the platform's rules.

**Round one: the platform is the shell, the algorithm stays with its author.** The split: the platform handles forms, database credentials, progress, workflows and the screens for human confirmation; the colleague's code handles only the algorithm. Within a week this connected a report-numbers engine, three plus one Word reports and a set of 7 query tools. **The platform did not change the colleagues' algorithms.**

Where their code did not fit the rules, I did not edit their repos directly. I made "demonstration commits" on copies: one rule per commit, with a comment in the code explaining why, for the colleague to apply with `git am`. Ten for the report-numbers engine and 39 across the other three repos, 49 in all.

The main rules:

- Credentials stay out of version control; if one ever got into history, change the password.
- Import does nothing: loading a module must not connect to a database.
- A failed connection raises an exception; it does not return `False`.
- Progress goes through the reporter the platform provides, not `print`.
- The dependency list is ASCII only, with pinned versions.
- Say so before changing a "seam": function names, parameter names, output file names, sheet names, form keys, feature ids. The README keeps a table of seams.
- Real data does not go into the repo.

**Round two: rolling out the SDK.** Each repo was split into a few small PRs: rules, the SDK wheel, form declarations, the seam document, small fixes. The PRs are opened in **their repo**; I do not merge on their behalf, and when to merge is their decision. The list has 18 in total. The rule table for colleagues has 21 rules, each stating "what happens if you break it, and how to fix it".

**Verification: old and new side by side.** The old and new versions were run in parallel with the same parameters; for two families of reports, 4 and 6 reports respectively, the numbers matched. On the platform side, the workflows that use colleagues' repos exist as copies alongside the originals and have not been cut over.

## Consequences and costs

Gains: colleagues' code stays in colleagues' repos and they maintain it; they can verify on their own machines first; by design, the platform is not dragged down by someone else's dependencies or one broken push.

Costs:

- Subprocess mode does not support "pause halfway for a person to review", and cannot use the platform's SQL interface.
- Every read of a declaration starts one more subprocess.
- Old and new front ends, and original and copied workflows, currently coexist; **nothing has been cut over yet**.
- The decision record for subprocess mode still says "proposed" in its status line while the registry already uses it. The document is behind the code.
- The rollout covers 2 colleagues and 4 repos; when the documents were written, those PRs had not been merged.

## Numbers

- 2 colleagues and 4 projects attached in subprocess mode (from the registry file); the deployment rehearsal record says 14 declared features were usable (the document's own statement, not rerun).
- 18 onboarding PRs (counted from the PR list file).
- 49 demonstration commits; the three repos' own tests had 85, 68 and 45 items, and the no-database smoke test 54; at the time the platform's full validation was 74 scripts all green (one more was already red and unrelated), and 7 workflows could be built. These come from the handoff note written then.
- Old and new reports matching: 4 and 6 (same source).
- The SDK 0.16.0 wheel: 76 files, 48 `.py`, 28 top-level modules (counted by unpacking the wheel, 2026-12-14); the installed-SDK validation has 22 checks and guards 149 names.

## Not verified yet

- Whether the colleagues have applied the demonstration commits, and changed the passwords that needed changing, is not confirmed in the handoff documents, and I will not claim it for them.
- The version gate has no record of stopping something in production.
- There are only two colleagues. Whether this way of connecting is too heavy for ten people is unknown.

## What a senior engineer would ask

**Why not have colleagues send PRs to the platform's repo?**
Then I would become the owner of the algorithms. I want them to be able to change their own things without understanding the platform; the platform only knows the declaration file and those few seams.

**Isn't a subprocess slower?**
It costs one more process start; I have not measured how much that is. What it buys is that the two environments can upgrade independently.

**Why marker lines on standard output rather than HTTP or a socket?**
The subprocess shell uses only the standard library, opens no port, and needs nothing from their environment. The downside is that the protocol is mine to define and to keep.

**What if a colleague renames a function?**
The agreement is to say so before changing a seam. If nobody says, the three checks of the version gate are what catches it, followed by a revert and a ticket. But the gate looks at declaration and loading, not at the algorithm's results; whether the results are right depends on the side-by-side comparison.

## Next

Three episodes on what the platform looks like. The [last one](post:col-dp-4-ai-lanes) is about how it got built: one person and many AI agents, where the rules are written, who may merge, and how to know nothing was broken.
