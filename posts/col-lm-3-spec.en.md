On the screens of the old bibliometrics system, three analysis modules together offer about 278 tickable items, each written on its own. The most direct way to rewrite them in Python is to copy the 278 items, which writes the old system's repetition all over again.

This post is about another road: going back to the source, breaking each option into fixed components, and converging them into 9 parameterised operations. To be clear up front: this is a specification, not code. The query-engine layer that would fetch the data has not been started.

Background for those who have not read the rest. I am a research assistant in a university lab. I took over a legacy bibliometrics system of about 165,000 lines with almost no tests (C#/.NET), to prepare the ground for a Python rewrite. The two previous posts were the inventory (which produced a replacement order) and the reference answers (which made a port verifiable cell by cell). The three modules handle patents and two kinds of paper data. This was late July 2026; much of the code and documentation was produced with AI coding agents, and the decomposition and acceptance were mine.

## The problem

If the unit of the rewrite is "one option at a time", the workload is several hundred items, and each one has to be checked against reference answers separately. The question to answer: among those hundreds of options, how many are really different.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Copy item by item | carries the repetition over; a new dataset later still means changing every item |
| Build a taxonomy first and sort the options into layers | where I started: the first version was divided too finely and was removed two days later (commit message "remove the over-layered taxonomy") |
| Go back to the source and break each option into a few fixed components | slow, file by file; but the components that come out really exist in the code |

I took the third. Not mine to decide: the ESI data-source column was to stay as it was, not rewritten; in early August this part was handed to a colleague, and whether it was implemented to the specification is out of my hands; so is who starts the query-engine layer, and when.

## What I did

### One: each option split into three things, converging into 9

[![About 278 options split into three components and converging into 9 operations; exceptions listed apart, current implementation status below](assets/posts/col-lm-3-spec/nine-ops.en.svg)](assets/posts/col-lm-3-spec/nine-ops.en.svg)

1. The unit is an option actually visible on a screen, checked against the source file by file.
2. Each option is split into three things: how the data is fetched (the fetch shape), how it is computed (the computation module), and which table it joins (the configuration).
3. Fetch shapes fall into 7 kinds; three of them (single table, joined to a dimension table, with an added condition) are one query with different optional parameters.
4. Options with the same shape and the same computation module merge into one class, converging into 9 operations with fixed signatures: counting, listing, share, ranking, average, citation relations, weighted counting, change over time, field score. A different dataset means different parameters only.
5. Reconcile tab by tab: how many tickable items each mounted tab has, counted in the source and assigned one by one to one of the 9.

What does not fit is not forced in: graph-theoretic analyses such as main-path analysis and the co-inventor network are listed explicitly as exceptions needing individual implementation. The reconciliation also corrected a few outputs overlooked earlier.

### Two: the commonality matrix of the three modules

![Commonality matrix of nine responsibilities × three data sources (patents, WoS, ESI)](assets/posts/col-lm-3-spec/matrix.webp)

*The commonality matrix from the deck: rows are the nine responsibilities, columns the three data sources, marking what is shared and what is unique. The deck calls them "nine responsibilities" and the specification document "9 operations"; I treat them as the same thing.*

Breaking things down showed one more thing: 5 groups of operations can be shared by all three modules; and whatever both the patent module and the aggregate paper module have, the paper-detail module has too. So the common baseline should be the paper-detail module, not patents.

The output is two tables and a three-layer report: the big table maps every option to "fetch shape × computation module × the source of truth for its configuration"; the small table says which operations are shared three ways among the modules, which two ways, which are unique, and what has to be injected when the mode changes. The report has three layers because its readers differ: managers read the overview, engineers read the big table column by column.

## How far it is verified

- The evidence for "9 is enough" is a completeness reconciliation: each of the about 278 items is assigned to one of the 9 or placed on the exception list. That proves nothing is missing; it does not prove the 9 signatures are comfortable to implement, which will be known only when the query engine is written and has passed the two-way comparison.
- The three numbers 278, 7 and 5 are the specification document's own reconciliation; when compiling this I confirmed the table is in the document and read the relevant sections, without recounting. 278 is approximate (about 130, about 69, plus 79).
- The 278 covers the three analysis modules only; the size of the whole migration is a different number: 8 modes, about 363 options. The two should not be mixed.
- Not verified: whether it was implemented to this specification after the handover cannot be seen from the repositories I hold; nor do I have a record I can cite on whether the new platform uses this package.

## Costs and what is not done

- Not one of the 9 operations is written as code. What exists as code is 13 computation modules (post-processing such as share, rank and h-index) and the one verified slice from the previous post; those 13 modules are not wired into an analysis and have not passed the two-way comparison.
- Graph-theoretic analyses are outside the 9 and still have to be written one by one.
- Why the first taxonomy was dropped: the commit message leaves only "over-layered", and I will not write a review for it after the fact.
- Version unification (the first migration step from the first post) was not carried out; no legacy workflow has been retired.
- The use of the specification is that the work can be divided: whoever takes over faces 9 signatures, a parameter table and an exception list. Whether this is the right cut has to be tested by implementation, and that step is not in my hands.

## Next

The first three posts laid the road on the same legacy system's analysis modules: where to move first, whether a port is correct, how many things there are to port. The [fourth post](post:col-lm-4-rule-core) jumps to October and to another block of it: the rule engine, eighty thousand authority terms ported verbatim into Python.
