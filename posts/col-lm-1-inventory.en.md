Halfway through the inventory I found that the newest project files of this system pointed at source files that were not in version control. They existed only in the working directory of one computer.

This post is about the five things I did before touching any analysis code in a legacy system with no tests and no documents: assign IDs, map dependencies, rescue the only copies, remove the noise, sequence the replacement.

Background for those who have not read the rest. I am a research assistant in a university lab. I took over a legacy bibliometrics system that several people had built up since 2019: a C#/.NET desktop program for bibliometric and patent analysis, about 165,000 lines in close to 30 projects, with almost no tests or architecture documents. The job was to prepare the ground for a Python rewrite, in July and August 2026. Much of the code and documentation was implemented with AI coding agents (16 of my 17 commits in the old main program's repository carry an AI co-author trailer); what to do, in what order, and how to accept it were mine, and I did not change a line of the old analysis logic. The migration itself is not finished; not one legacy workflow has been retired.

## The problem

| Item | Number | How it was counted |
|:--|--:|:--|
| Source | about 165,000 lines, 1,069 files | a read-only script over C# and VB, excluding build outputs, restored packages, backups and a sibling system; three counts fell between 164,778 and 165,232 |
| Projects | close to 30 | project files |
| Analyses mounted on screens | 42 (21 patent, 15 paper, 6 others) | registration calls, not classes in a folder |

Size itself was not the hard part. Three things stacked up: no tests to tell me whether a change broke something; no documents to tell me who depends on whom; and it was doubtful whether a fresh checkout could even be built.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Start rewriting right away, one analysis at a time | no idea which piece is the foundation; without reference answers a port cannot be proven correct |
| Clean the repository first: rewrite history, remove build outputs for good (about forty percent of tracked files) | every existing branch and remote stops matching, and this system still has to serve as the comparison baseline |
| Inventory and rescue first, changing no analysis code | slow, and at first there is no feature to hand over |

I took the third, in this order: IDs, dependency map, rescue the only copies, remove noise, sequence the replacement. During a handover I put preservation and reversibility first; repository size was a price I was willing to pay.

Not mine to decide this time: the old analysis logic was written by my predecessors, I changed none of it, and problems I found were only marked; version unification went into the plan and was not carried out; in early August the patent and paper modules were handed to the colleague taking over, and the order after that was out of my hands.

## What I did

### One: everything gets an ID, read along two lines

[![Five steps from taking over to a replacement order](assets/posts/col-lm-1-inventory/steps.en.svg)](assets/posts/col-lm-1-inventory/steps.en.svg)

Packages, modes, analyses, interfaces, metrics and databases each got a numbering scheme, written into four documents that reference one another: a component register, a dependency map, the data flow, and structure and entry points. From then on a migration discussion could point at an ID and say which piece to replace.

Reading ran along two lines. One follows the main flow from the entry point: start-up, choosing a mode, registering analyses, submitting, running, output; about 7 files give the skeleton. The other reads no logic: it parses project files and package configurations to count who is depended on by the most projects, then scans every SQL reference to list which databases each mode needs at run time. The first tells me how the system moves; the second tells me where not to touch.

![Layered dependency map: analysis bodies on top, services in the middle, shared libraries at the bottom, import relations only](assets/posts/col-lm-1-inventory/dep-graph.webp)

*The dependency map from the first week's deck, drawing only "who imports whom"; data flow is drawn separately. The most-depended-on shared library at bottom right was named after a person; here it carries a role name.*

The most glaring cell in the map: that shared library is referenced by 13 of the 17 package configuration files, yet pinned to 5 different versions; another importer is referenced under a fake 99.x version. So the first migration step, as I wrote it, is "unify the versions".

The documents were produced with AI, so every item was checked against the source: the list of analyses follows the registration calls, and each inheritance chain was confirmed by opening the files. The checking found problems that were in no document: analyses built but never mounted on a screen; the paper-author analysis inheriting the type of a patent inventor list; duplicate files with the same name. I did not fix them; they went into the documents marked "ask before rewriting".

### Two: rescue the only copies, then remove the noise

I compared the compile items listed in the project files with the files that actually exist in version control: 7 source files and 3 resource files existed only in a local working directory (6 source files plus 3 resources in the main program, 1 in the Web API project; the commit message at the time says 5, counted differently). Separately, the in-house packages could not be found on any public source and existed on one machine only. Both went into version control in two commits (the package commit adds 30 files), followed by protection tags for the handover.

Cleaning came after the rescue. New ignore rules took 1,426 mistakenly tracked build outputs out of the index; tracked files went from 3,558 to 2,132. The files stay on disk, history is untouched, and DLLs with the same name but different content were kept.

The replacement order follows blast radius: a single analysis is the smallest unit, so those move first; the shared library the most projects depend on is the foundation, so it moves last. This is strangler-style piecewise replacement, with "which piece drags the least with it" measured first.

### Three: sequence diagrams, and a find that rewrote the plan

![A UML sequence diagram of one use case: the order of calls between user, screens, Web API and database](assets/posts/col-lm-1-inventory/sequence.webp)

*One of the six sequence diagrams. Table names are masked.*

Each of the six major use cases got a sequence diagram: the order of calls between the person, the screens, the Web API and the database. The dependency map gives static structure; the sequence diagrams give who calls whom at run time; together they show which path is the main flow and which analyses nobody reaches.

While drawing them I found an old Web API / command-line interface still in place, with Swagger. It rewrote the development plan: from "rewrite from the screens down" to three tasks — first turn the old system into a command-line tool, then write the Python version, then verify three ways.

![The development plan of three tasks by four domains: C# command line, Python command line, three-way verification](assets/posts/col-lm-1-inventory/three-tasks.webp)

*The development plan from the deck two weeks later.*

In April and May of the same year I had done the same to a desktop matching tool I maintain myself: 51 packages inventoried row by row, five levels of need, extraction in 17 stages. Same skeleton; this time two steps were added, the rescue and the item-by-item check of the documents, because the code was not mine.

## How far it is verified

- Every list in the documents follows something countable in the source (registration calls, project-file references, package configurations) and was checked item by item. That proves the checked items are right, not that nothing is missing.
- That the ignore rules cover every removed path: checked.
- The inventory documents first entered the repository as 57 files and 2,422 lines (the statistics of that commit).
- Not verified: "a fresh checkout would not build" is an inference from compile lists pointing at files absent from version control; I never cloned and built. The dependency map and the database matrix come from static parsing, so dependencies decided at run time are invisible. The line count excludes the sibling system, about 190,000 with it; the first week's deck says about 172,000, an estimate on a different basis. Whether the work continued in this order after the handover cannot be seen from the repositories I hold.

## Costs and what is not done

- The repository did not get smaller: the build outputs are no longer tracked, but they are still in history.
- The documents are a snapshot of one day; once the source changes they must be rescanned.
- Version unification is planned only, not carried out.
- No feature was delivered; what was delivered is four documents, the only copies in version control, and a replacement order.
- The problems found while checking the documents were marked, not fixed.

## Next

With an order, I know which analysis to port first; to prove a port correct I still need reference answers. The [next post](post:col-lm-2-oracle) is about making a legacy system with no tests emit its own.
