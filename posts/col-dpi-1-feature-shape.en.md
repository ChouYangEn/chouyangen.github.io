The first outside engineer who wanted to hand a program to the platform asked me: "Do I have to define the format the platform accepts for return values first?" That he could ask at all meant I had nothing to give him. At the time the platform's contract covered only the input side. The `ctx` a feature receives when it runs (the runtime object the platform hands it, used to write logs, report progress and check for cancellation) existed only inside the platform itself, and outside the platform there was none.

This post is about what a feature looks like on this platform: features only declare, the runtime environment is swapped from outside, and dependencies point only downward. I cover which kind of breakage each of the three rules stops.

Some background for anyone who has not read the previous series. I work as a research assistant at a university research information unit, where I brought the unit's hand-relayed report scripts into a self-built internal platform. It runs on a single Windows machine with no CI. By mid-December the platform had 119 features registered: 72 built in and 41 from four colleagues' repos. I set the platform's positioning, every hard rule and the acceptance criteria; a lot of the code was written by an AI coding agent. [From report scripts to a research data platform](post:col-dp-1-workflow) covers what each layer is. This series digs further down: how each rule was derived, what was rejected, and where the implementation and the decision diverge.

## The problem

I first laid out the five report production lines and counted 45 places where a person has to step in:

| Type | Count | Examples | What the platform does |
|:--|--:|:--|:--|
| Mechanical operations | 21 | vlookup, removing duplicates, pasting columns, renaming files | Absorbs them entirely |
| Human judgment | 8 | Corrections, which department an address belongs to | Keeps them, adds assistance and memory |
| Human handoff | 9 | Handing over to the person with the permission to import | Becomes a state transition, controlled by the platform and supported directly by the feature page |
| Watching and waiting | 7 | Waiting for someone else to finish | Scheduling plus reminders |

If I only moved the tools onto web pages, I would get a pile of buttons you can press, yet still nobody would clearly know the boundaries and consequences, and in the end someone would still have to keep watch. That only moves the old complexity to a different place (for the related background, see the previous series: [From report scripts to a research data platform](post:col-dp-1-workflow)). The people using it would still need a long time of preparation before they could do the original work, and then the platform would mean nothing. If I only wrote automation scripts, I would get a pile of scripts with no isolation, no records, and no way for a person to supervise the process.

So what is needed is a platform, and the test is one sentence: cutting any single feature does not affect the other work, a person can step in almost at any time, handoffs are clear and transparent (you know the progress, the state of the files and where it is stuck), and updating a feature is easy.

Whether the platform holds depends on how cheap it is to write a feature. The original way of collaborating was "clone the whole platform, edit it, and I merge", and it broke as soon as more people joined: whenever I changed the platform, someone else's code broke; a colleague's existing program of ten thousand lines would have to be moved in by changing every place to the platform's style; and to test their own computation they had to stand up the entire platform first.

## The scope I decided

As the "Decision" above says, I chose the third and explicitly rejected the second (the upside and downside of the three approaches are in the decision card above). The platform has been built on this architecture ever since. What I did not decide: how each feature computes is the author's business; the platform runs on a single Windows workstation the unit provided; most of the SDK and the management layer was written by the agent, and what I review is whether the rules are being kept. I accepted the three roles (section three below) in November, and the decision record written for them is still a draft.

## What I built: the structural design

[![Platform architecture overview: at the upper left the outward-facing SDK contract layer, at the lower left the external projects, in the middle from top to bottom the browser, the web layer, the management layer and the worker process pool, on the right the workflow and all the file-based state, and at the bottom the feature layer with its three roles of derived, parent and library; internal names other than the platform's have been replaced with neutral descriptions](assets/posts/col-dpi-1-feature-shape/shot-architecture.webp)](assets/posts/col-dpi-1-feature-shape/shot-architecture.webp)

The overall position is shown above. After taking stock of all the requirements, I think this is the design that suits us best. This post covers only the three rules on the feature side.

### 1. A feature only declares; the platform grows the form, prechecks and status

A feature inherits one base class and declares which inputs it takes; the form, the cards and the conditional display are all drawn by the platform from the declaration, and the author writes no front end. The declaration rules are detailed because each one corresponds to a pit I fell into: a field hidden by a condition does not count as required, and the value passed into the feature is `None`; the help text is one line, with details in an ⓘ that expands on click, because nobody reads a form where every field carries long help.

A feature can implement `precheck()`, which says "here is what happens if you run it like this" before you press run, in four kinds of message: block, warn, list numbers, and grey out an option that cannot be used with the reason. Whether a file has the right shape is written separately as a contract clause rather than in the precheck, because the workflow's gate has to be able to get at it ([part three](post:col-dpi-3-gate-trust) covers this).

Every feature must also declare a status: which stage it is in, who is responsible, and a one-line description; without one, the platform refuses to register it. Anything claimed usable must name the last commit that was verified, and the platform then uses git to work out "how many changes since it was verified", visible in the sidebar. Acceptance thus becomes a piece of data, not a verbal "should be fine". Success and failure are judged only by exceptions: a normal `return` is success, `raise` is failure, and the message is the red text the user sees; returning `{"ok": False}` is judged a success.

### 2. Swap the runtime environment, not the code

[![The same feature code gets a LocalContext when run locally and a JobContext on the platform; both satisfy the same interface, and the feature code does not change by a character](assets/posts/col-dpi-1-feature-shape/ink-ctx-swap.en.svg)](assets/posts/col-dpi-1-feature-shape/ink-ctx-swap.en.svg)

Run locally with `run_local()`, the same feature gets a `LocalContext`: logs print to the console, outputs are written to a local folder, and exceptions are thrown up unchanged so the traceback is easy to read. On the platform it gets a `JobContext`: logs become an event stream pushed to the web page, an exception becomes a failed state with red text, and cancellation relies on a flag file. What is swapped is the `ctx` object; the feature's code does not change by a single character.

I rejected "let the program detect where it is running". Every `if is_local():` is two paths, and the one never run locally is the one that breaks on the server. The `ctx` interface is written as a Protocol, deliberately without a runtime type check: the platform's `JobContext` conforms automatically without importing the SDK, and the two sides can evolve separately only because they do not know each other; when a check is wanted, call `check_context()`, which returns which members are missing.

This promise later caught a real mismatch, and it was broken on the platform's side: cancellation worked locally, but on the platform it was swallowed by the feature's `except Exception`, and a half-finished product was marked "done". The details are in [the life of a job](post:col-dp-5-job-platform).

The SDK may import only the Python standard library. It has to be installed into colleagues' environments and must not fight with their packages; this is enforced by a dependency-check script that uses the AST to compare against the standard-library list, not by discipline.

### 3. Dependencies point only downward: library, parent, derived

[![Three layers: at the bottom the SDK contract layer, allowed to use only the standard library; in the middle the feature layer, split into the three roles of library, parent and derived, with dependencies pointing only downward; at the top the management layer and the web layer](assets/posts/col-dpi-1-feature-shape/ink-three-layers.en.svg)](assets/posts/col-dpi-1-feature-shape/ink-three-layers.en.svg)

The code has three layers: the SDK contract layer, the feature layer and the management layer, with the web layer on the outside. A feature imports only the contract layer, the management layer imports features, and a feature never imports the management layer. Within the feature layer there are three roles:

| Role | What it is | May depend on |
|:--|:--|:--|
| Library | Sits at the repo root, zero platform dependencies, only computes | The standard library and other libraries |
| Parent | Registered, has a screen, a general tool that can be derived from | Libraries |
| Derived | A dedicated version with its parameters pinned | Exactly one parent |

A derived version may depend on a parent, but a parent may not depend on a derived one; peers may not depend on each other either, and to share something you extract it downward into a library. The general feature that writes to the database is a parent, available only to database editors and above; ordinary users use a derived version with the target, mode and primary key all pinned, and deriving has exactly one entry point, `fixed_params`.

Authors often hand in a main program plus a few small programs for "do this before running". Whether a small program should become a feature of its own, I decide by three tests: it is meaningless if the main feature is deleted, it reads the main feature's input or writes the main feature's output, and it ships together with the main feature from the same author. If all three hold, it is declared as an accompanying step of the main feature and runs in order within the same job; otherwise each goes off to be a feature or a workflow node on its own.

## What has been verified

- The dependency direction is guarded by a validation script: 16 rules, plus one that guards that "the platform uses the installed copy of the SDK".
- The platform side has another 22 checks: the SDK version is recent enough, the source is not the repo's raw code, `JobContext` satisfies the SDK's interface, and all 149 names the platform imports exist in the installed SDK. Registration and lifecycle have another 120.
- The opening 119 is the count in the feature catalog exported by the platform, and it includes those about to be removed.
- Not verified: according to the architecture overview, the three oldest tools have not yet moved into this feature model, 0 of 3.
- By the time the rules for the three roles were written into a decision record, there were already 23 peer-to-peer imports; I froze them on an allowlist that can only shrink, to be fixed the next time each feature is touched, so the checks are not all green yet.
- Screens that a declaration cannot draw are overridden with the feature's own template; this is a transitional measure, and the abstraction waits for a third case.

## Costs and what I did not do

- The declaration vocabulary has to keep growing: every new kind of screen need adds another constructor to the SDK.
- The SDK moved into its own repo in December. In the 90 days before the move, 68 of the 89 commits touching the SDK also touched the platform; after the move such a change has to be split into two commits.
- Cancellation needs the feature to insert `check_cancel()` itself, and the platform can only reconcile at the exit.
- Every new fixed purpose adds another derived version's declaration.
- Lateral imports frozen on the allowlist get fixed whenever that feature is next touched, which may be a long time.

## Next

Once the shape of a feature is settled, several features and manual steps have to be joined into one production line. [The next post](post:col-dpi-2-derived-state) covers why a workflow's state is computed rather than stored: manual injection, partial failure, and what to do after parameters change.
