Halfway through the inventory I found that the newest project files of this system pointed at source files that were not in version control at all. They existed only in the working directory of one computer.

It is a legacy bibliometrics system that several people had built up since 2019: a C#/.NET desktop analytics platform for bibliometric and patent analysis. My job on taking it over was to prepare the ground for a Python rewrite. It had almost no tests and no architecture documents, and nobody could say what else would break if one place changed.

This series has three episodes, in the order the work was done: this one is the inventory and the rescue, [the second](post:col-lm-2-oracle) builds reference answers for the old system, and [the third](post:col-lm-3-spec) folds nearly three hundred analysis options into one specification. The boundary of the conclusion first: **the migration itself is not finished.** What was finished and handed over is the inventory, the rescue, the reference-answer tool, the comparison harness and the specification; not one legacy workflow has been retired.

(The work ran from July to August 2026. Much of the code and documentation was implemented with AI coding agents: in the old main program's repository, 16 of my 17 commits carry an AI co-author trailer. The design, trade-offs and acceptance are mine; the old analysis logic was written by my predecessors, and I did not change a line of it.)

## The problem

Measure the size first, to know what you are dealing with:

- About 165,000 lines of source in 1,069 files (C# and VB). This was counted with a read-only script, excluding build outputs, restored packages, backup folders and a sibling system next to it. It was counted three times, with results between 164,778 and 165,232; the difference comes from what was excluded.
- Close to 30 projects.
- 42 analyses actually mounted on the main program's screens (21 patent, 15 paper, 6 others). That number is not a count of classes in a folder; it is a count of the actual registration calls.

Size was not the hard part. Three things stacked up were: no tests to tell me whether a change broke something; no documents to tell me who depends on whom; and (as comes below) it was doubtful whether a fresh checkout could even be built.

## The options compared

**Start rewriting right away, one analysis at a time.** The fastest way to show results. But moving without knowing the dependencies means not knowing which piece is the foundation, and without reference answers there is no way to prove a port is correct.

**Clean the repository first: rewrite history and remove the build outputs for good.** About forty percent of the tracked files were build outputs, so the repository would shrink a lot. The cost is that every existing branch and remote stops matching, and this old system still has to serve as the baseline the new version is compared against.

**Inventory and rescue first, changing no analysis code.** Slow, and at first there is no "feature" to hand over. What it buys is that every later step has a basis and can be undone.

## The decision and why

I took the third, in this order: assign IDs, map dependencies, rescue the only copies, remove the noise, sequence the replacement.

[![Five steps from taking over to a replacement order](assets/posts/col-lm-1-inventory/steps.en.svg)](assets/posts/col-lm-1-inventory/steps.en.svg)

**1. Everything gets an ID.** Packages, modes, analyses, interfaces, metrics and databases each got their own numbering scheme, written into four documents that reference one another: a component register, a dependency map, the data flow, and structure and entry points. After that, when people discussed the migration they could point at an ID and say which piece to replace, instead of "the one that computes rankings".

**2. Read along two lines in parallel.** One follows the main flow from the entry point: start-up, choosing a mode, registering analyses, submitting, running, output. About 7 files are enough for the skeleton. The other reads no logic at all: it parses project files and package configurations to count who is depended on by the most projects, then scans every SQL reference to list which databases each mode needs at run time. The first line tells me how the system moves; the second tells me where not to touch.

**3. The documents were produced with AI, so every item was checked against the source.** The list of analyses follows the registration calls, and each inheritance chain was confirmed by opening the files. The checking turned up problems that were in no document: analyses that were built but never mounted on a screen; the paper-author analysis inheriting the type for a patent inventor list; duplicate files with the same name. I did not fix these. They went into the documents, marked "ask before rewriting".

**4. Rescue the only copies before cleaning anything.** I compared the compile items listed in the project files with the files that actually exist in version control: in the latest version before the rescue, 7 source files and 3 resource files existed only in a local working directory (6 source files plus 3 resources in the main program, 1 in the Web API project; the commit message at the time says 5, counted differently). Separately, the in-house packages could not be found on any public source and existed on one machine only. I committed the two in two separate commits (the package one adds 30 files), then set protection tags for the handover.

**5. Remove the noise, without rewriting history.** With new ignore rules, 1,426 build outputs that had been tracked by mistake were removed from the index: tracked files went from 3,558 to 2,132. The files stay on disk, history is untouched, and DLLs with the same name but different content were kept. I verified that the ignore rules cover every path that was removed.

**6. Sequence the replacement by blast radius.** The smallest unit of replacement is a single analysis, so those move first; the shared library that the most projects depend on is the foundation, so it moves last. This is strangler-style piecewise replacement, except that "which piece drags the least with it" was measured first.

The most glaring cell in the dependency map: that most-depended-on shared library is referenced by 13 of the 17 package configuration files scanned, yet pinned to 5 different versions; another importer is referenced under a fake 99.x version number. So the first step of the migration, as I wrote it, is "unify the versions first".

## How the inventory was done: three steps, and another case

The six steps above are what was done this time. The method of the inventory itself can be reduced to three steps, and two months earlier I had used it once on another system.

**Step one: one code per project.** The projects in 8 folders were numbered P01 to P13, with one register recording category (analysis body, data preparation, shared library), framework, .NET version, approximate line count, one-sentence responsibility, and whether still in use. From then on every deck and document could point at a P code instead of describing.

**Step two: the dependency map draws only "who imports whom", never data flow.** Layered: analysis bodies on top, services in the middle, shared libraries at the bottom. Data flow is drawn separately; mixed into one diagram, it would answer two questions at once and neither clearly.

![Layered dependency map: analysis bodies on top, services in the middle, shared libraries at the bottom, import relations only](assets/posts/col-lm-1-inventory/dep-graph.webp)

*The dependency map from the deck of 2026-07-07. The most-depended-on shared library at bottom right was originally named after a person; here it carries a role name.*

**Step three: one sequence diagram per major use case, six in all.** The order of calls between the person, the screens, the Web API and the database, one diagram per scenario. The dependency map gives the static structure; the sequence diagrams give who calls whom at run time; only together do they show which path is the main flow, and which analyses nobody actually reaches.

![A UML sequence diagram of one use case: the order of calls between user, screens, Web API and database](assets/posts/col-lm-1-inventory/sequence.webp)

*One of the six sequence diagrams. Table names are masked.*

The inventory had one unexpected find: an old Web API / command-line interface still existed, with Swagger. It rewrote the development plan on the spot: instead of rewriting from the screens all the way down, three tasks — first turn the old system into a command-line tool, then write the Python version, then verify three ways. That is where the next episode starts.

![The development plan of three tasks by four domains: C# command line, Python command line, three-way verification](assets/posts/col-lm-1-inventory/three-tasks.webp)

*The development plan from the deck of 2026-07-21.*

**Another case: 51 items, five levels.** In April and May of the same year I had done the same to a desktop matching tool I maintained myself, in a slightly different shape: 51 packages inventoried row by row, each with its parent folder, a one-sentence description, degree of need (five levels: essential, high, medium, low, not needed), estimated days with a risk multiplier, and current status; two dependency maps sorting things into five colours (architecture, tools, modules, projects, requirements); then extraction on the repository step by step under stage numbers, 17 stages, the last one "archive old projects". That time the code being inventoried was my own, so there was no rescue step and no document-checking step. The skeleton the two share is: IDs first, dependencies first, then the order. The step the second inventory added over the first — the documents were produced by AI, so every item is checked — exists because the second time the code was not mine.

## Consequences

Gains:

- "Nobody dares touch it" became a list of risks that can be sorted.
- The only copies are in version control; any clean-up after that can be undone.
- The inventory documents first entered the repository as 57 files and 2,422 lines (the statistics of the commit of 2026-07-13).

Costs:

- The repository did not get smaller. The build outputs are no longer tracked, but they are still in history. I wrote this in the commit message.
- The documents are a snapshot of one day. Once the source changes, they have to be rescanned.
- Version unification is planned only; it was not carried out.

## Not yet verified

- **"A fresh checkout would not build" is an inference, not a test.** The basis is that the compile lists point at files absent from version control; I never made a separate clone and actually built it.
- The dependency map and the database matrix come from static parsing and a full scan. Dependencies decided only at run time are invisible to this method.
- The line count excludes the sibling system; with it the total is about 190,000 lines. Separately, the deck of 2026-07-07 says about 172,000 lines; that was the estimate of the first week of the inventory, while the 165,000 in the text was counted afterwards with a read-only script, so the two numbers are on different bases.
- From 2026-08-06 the patent and paper modules were handed to the colleague taking over. Whether the work continued in this order afterwards cannot be seen from the repositories I hold.

## What a senior engineer would ask

**With a legacy system this large, where do you start reading?**
The two lines above. Seven files of main flow gave me the skeleton, and the dependency counts gave me the no-go areas. Neither requires understanding all 42 analyses first.

**The documents were largely produced by AI. Why would you trust them?**
I do not, so every item was checked. Any list follows something countable in the source (registration calls, references in project files, package configurations), not an AI's summary. The problems found during checking show the practice is useful; but it only proves that the checked items are right, not that nothing is missing.

**Why not simply rewrite history?**
During a handover I put preservation and reversibility first. Rewriting history breaks every existing branch and remote, and this system is about to serve as a comparison baseline, so I would not take that risk. Repository size is a price I was willing to pay.

**After the inventory, what feature was delivered?**
None. What was delivered is four documents, the only copies safely in version control, and a replacement order. Their value shows only at the next step: with an order, I know which analysis to port first; to prove a port correct, I still need reference answers. That is [the next episode](post:col-lm-2-oracle).
