This legacy bibliometrics system computes a university's paper and patent statistics: how many were published, how often they are cited, which institution each author belongs to. That last one is called authority control: one university can be written dozens of ways in the address field of a paper (full name, abbreviation, former name, a department tacked on), and authority control maps them all to one standard code. The authority table is older than the code: more than 2,000 institutions, maintained by hand by librarians for twenty years; part of the data behind the university's statistical reports also comes out of this system's flows. The program itself is a C# and VB desktop application built up by several people since 2019, about 165,000 lines with almost no tests or documents, and nobody dared touch it.

This series covers the two stretches of work after I took it over. The first, in July and August 2026, was the analysis modules: an inventory, a tool that checks answers automatically, and nearly three hundred analysis options folded into one specification; that part was later handed to a colleague, and the migration is not finished. The second, in October and November of the same year, was authority control: I ported its rule engine verbatim into Python, and over a full period of 815,111 addresses old and new differ in only 46, each with a traceable cause; then the full period went from 48 minutes to 15 seconds with not one result changed. The last post is about which version goes in first, which is unlisted and which is frozen while old and new coexist.

Two more things appear in the text. The desktop matching tool is an authority-control desktop program I wrote in Python the year before (the [ACA series](post:col-aca-1-why) is about it); it has a tree route for authority control. The research data platform is an internal platform I started at the same time as the first stretch, turning report scripts relayed by hand into resumable workflows ([a separate series](post:col-dp-1-workflow) is about it). During the second stretch the platform began taking in programs from the desktop tool and the old system, authority control among them; "the new platform" anywhere in this series means this one. My position is research assistant in a university lab: what to do, in what order and how to accept it were mine; much of the code and documentation was implemented with AI coding agents (16 of my 17 commits in the old main program's repository carry an AI co-author trailer).

This post is the first step of the first stretch. Halfway through the inventory I found that the newest project files pointed at source files that were not in version control; they existed only in the working directory of one computer. So before touching any analysis code I did five things: assign IDs, map dependencies, rescue the only copies, remove the noise, sequence the replacement.

## The problem

| Item | Number | How it was counted |
|:--|--:|:--|
| Source | about 165,000 lines, 1,069 files | a read-only script over C# and VB, excluding build outputs, restored packages, backups and a sibling system |
| Projects | close to 30 | project files |
| Analyses mounted on screens | 42 (21 patent, 15 paper, 6 others) | registration calls, not classes in a folder |

The hard part was three things stacked up: no tests to tell me whether a change broke something, no documents to tell me who depends on whom, and doubt whether a fresh checkout could even be built.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Start rewriting right away, one analysis at a time | no idea which piece is the foundation; without reference answers a port cannot be proven correct |
| Clean the repository first: rewrite history, remove build outputs for good (about forty percent of tracked files) | every existing branch and remote stops matching, and this system still has to serve as the comparison baseline |
| Inventory and rescue first, changing no analysis code | slow, and at first there is no feature to hand over |

I took the third. During a handover I put preservation and reversibility first; repository size was a price I was willing to pay.

Not mine to decide this time: the old analysis logic was written by my predecessors, I changed none of it, and problems I found were only marked; version unification went into the plan and was not carried out; in early August the patent and paper modules were handed to the colleague taking over, and the order after that was out of my hands.

## What I did

### One: everything gets an ID, read along two lines

[![Five steps from taking over to a replacement order](assets/posts/col-lm-1-inventory/steps.en.svg)](assets/posts/col-lm-1-inventory/steps.en.svg)

Packages, modes, analyses, interfaces, metrics and databases each got a numbering scheme, written into four documents that reference one another: a component register, a dependency map, the data flow, and structure and entry points. From then on, a migration discussion could point at an ID and say which piece to replace.

Reading ran along two lines. One follows the main flow from the entry point: start-up, choosing a mode, registering analyses, submitting, running, output; about 7 files give the skeleton. The other reads no logic: it parses project files and package configurations to count who is depended on by the most projects, then scans every SQL reference to list which databases each mode needs at run time. The first shows how the system moves; the second shows where not to touch.

![Layered dependency map: analysis bodies on top, services in the middle, shared libraries at the bottom, import relations only](assets/posts/col-lm-1-inventory/dep-graph.webp)

*The dependency map from the first week's deck, drawing only "who imports whom". The most-depended-on shared library at bottom right was named after a person; here it carries a role name.*

The most glaring cell in the map: that shared library is referenced by 13 of the 17 package configuration files, yet pinned to 5 different versions; so the first migration step, as I wrote it, is "unify the versions".

The documents were produced with AI, so every item was checked against the source: the list of analyses follows the registration calls, and each inheritance chain was confirmed by opening the files. The checking found problems that were in no document: analyses built but never mounted on a screen; the paper-author analysis inheriting the type of a patent inventor list; duplicate files with the same name. I did not fix them; they went into the documents marked "ask before rewriting".

### Two: rescue the only copies, then remove the noise

I compared the compile items listed in the project files with the files that actually exist in version control: 7 source files and 3 resource files existed only in a local working directory. Separately, the in-house packages could not be found on any public source and existed on one machine only. Both went into version control in two commits (the package commit adds 30 files), followed by git tags for the handover.

Cleaning came after the rescue. Build outputs are files generated at compile time that should never be in version control; new ignore rules took 1,426 mistakenly tracked build outputs out of the index; tracked files went from 3,558 to 2,132. The files stay on disk, history is untouched, and DLLs with the same name but different content were kept.

The replacement order follows blast radius: a single analysis is the smallest unit, so those move first; the shared library the most projects depend on is the foundation, so it moves last. This is strangler-style piecewise replacement (the old system keeps running while new pieces take over one at a time), with "which piece drags the least with it" measured first.

### Three: sequence diagrams, and a find that rewrote the plan

![A UML sequence diagram of one use case: the order of calls between user, screens, Web API and database](assets/posts/col-lm-1-inventory/sequence.webp)

*One of the six sequence diagrams. Table names are masked.*

Each of the six major use cases got a sequence diagram. The dependency map gives static structure; the sequence diagrams give who calls whom at run time; together they show which path is the main flow and which analyses nobody reaches.

While drawing them I found an old Web API / command-line interface still in place, with Swagger. It rewrote the development plan, from "rewrite from the screens down" to three tasks — first turn the old system into a command-line tool, then write the Python version, then verify three ways (screen export, C# command line and Python command line compared against one another).

![The development plan of three tasks by four domains: C# command line, Python command line, three-way verification](assets/posts/col-lm-1-inventory/three-tasks.webp)

*The development plan from the deck two weeks later.*

## How far it is verified

- Every list in the documents follows something countable in the source (registration calls, project-file references, package configurations) and was checked item by item; what is written down matches, but this method cannot show whether anything was left out.
- That the ignore rules cover every removed path: checked.
- Not verified: "a fresh checkout would not build" is an inference from compile lists pointing at files absent from version control; I never cloned and built. The dependency map and the database matrix come from static parsing, so dependencies decided at run time are invisible. The line count excludes the sibling system (about 190,000 with it). Whether the work continued in this order after the handover cannot be seen from the repositories I hold.

## Costs and what is not done

- The repository did not get smaller: the build outputs are no longer tracked, but they are still in history.
- The documents are a snapshot of one day; once the source changes they must be rescanned.
- No feature was delivered; what was delivered is four documents, the only copies in version control, and a replacement order.

## Next

With an order, I know which analysis to port first; to prove a port correct I still need reference answers. The [next post](post:col-lm-2-oracle) is about making a legacy system with no tests emit its own.
