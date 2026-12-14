On the screens of the old bibliometrics system, three analysis modules together offer about 278 tickable items. Each one is written on its own.

For a Python rewrite, the most direct approach is to copy: 278 items, ported one by one. That amounts to writing the old system's repetition all over again, unchanged.

This episode is about another road: converging those options into 9 parameterised operations. The most important sentence first: **this is a specification, not code.** The query-engine layer that would fetch the data has not been started.

## The problem

The three modules handle patents and two kinds of paper data. The inventory ([episode one](post:col-lm-1-inventory)) told me which analyses they have; [episode two](post:col-lm-2-oracle) made a port verifiable. But if the unit of the rewrite is "one option at a time", the workload is several hundred items, and each one has to be checked against reference answers separately.

The question to answer: among those hundreds of options, how many are really different?

## The options compared

**Copy item by item.** Needs the least thought, maps one to one onto the old system, and reconciles easily. The cost is carrying the repetition over, and a new dataset later still means changing every item.

**Build a taxonomy first and sort the options into layers.** This is where I started. Among the 11 commits of 2026-07-29 and 30, one message reads "remove the over-layered taxonomy": taken literally, the first version was divided too finely, and I removed it.

**Go back to the source and break each option into a few fixed components.** Slow, since it means reading file by file; but the components that come out are things that really exist in the code.

## The decision and why

The third. Another message in the same batch of commits reads "converged into a big table and a small table after verifying against the C# code file by file".

The method:

1. The unit is an option actually visible on a screen, checked against the source file by file.
2. Each option is broken into three things: **how the data is fetched** (the fetch shape), **how it is computed** (the computation module), and **which table it joins** (the configuration).
3. Fetch shapes fall into 7 kinds. Three of them (single table, joined to a dimension table, with an added condition) are really one query with different optional parameters.
4. Options with the same shape and the same computation module merge into one class, converging at last into 9 operations with fixed signatures: counting, ranking, citation relations and the like. A different dataset means different parameters only.
5. Reconcile tab by tab: how many tickable items each mounted tab has, counted in the source and assigned one by one to one of the 9.

[![About 278 options split into three components and converging into 9 operations; exceptions listed apart, current implementation status below](assets/posts/col-lm-3-spec/nine-ops.en.svg)](assets/posts/col-lm-3-spec/nine-ops.en.svg)

What does not fit is not forced in. Graph-theoretic analyses such as main-path analysis and the co-inventor network are listed explicitly as exceptions that need individual implementation. The reconciliation also corrected a few outputs that had been overlooked earlier.

Breaking things down showed one more thing: 5 groups of operations can be shared by all three modules; and whatever both the patent module and the aggregate paper module have, the paper-detail module has too. So the common baseline should be the paper-detail module, not patents.

![Commonality matrix of nine responsibilities × three data sources (patents, WoS, ESI)](assets/posts/col-lm-3-spec/matrix.webp)

*The commonality matrix from the deck of 2026-07-28: rows are the nine responsibilities — counting, listing, share, ranking, average, citation relations, weighted counting, change over time, field score — columns are the three data sources, marking what is shared and what is unique. The ESI column was to stay as it was, not rewritten. The deck calls them "nine responsibilities" and the specification document "9 operations"; I treat them as the same thing, and the list is the deck's.*

The output is two tables and a three-layer report: the big table maps every option to "fetch shape × computation module × the source of truth for its configuration"; the small table says which operations are shared three ways among the modules, which two ways, which are unique, and what has to be injected when the mode changes. The report has three layers because its readers differ: managers read the overview, engineers read the big table column by column.

## Consequences

Gains:

- The scope of the rewrite went from several hundred items to 9 operations plus a parameter bundle, plus an explicit list of exceptions.
- The colleague taking over and the new platform's side can work against the same contract. That is why the contract came first.

What it did not buy, stated plainly:

- **Not one of the 9 operations has been written as code.** It is a contract at the specification level. Only two things exist as code: 13 computation modules (post-processing such as share, rank and h-index), and the one verified slice from episode two. And those 13 modules, as episode two said, are not wired into an analysis and have not passed the two-way comparison.
- Graph-theoretic analyses are outside the 9 and still have to be written one by one.
- Version unification (the first migration step written in episode one) was not carried out. No legacy workflow has been retired.

## Not yet verified

- **The three numbers 278, 7 and 5 are all the specification document's own reconciliation.** When this record was compiled, the reconciliation table was confirmed to be in the document and the relevant sections were read, but nothing was recounted. 278 itself is approximate (about 130, about 69, plus 79).
- The evidence for "9 is enough" is a completeness reconciliation: every option has a home. That proves nothing is missing; it does not prove the 9 signatures are comfortable to implement, which will be known only when the query engine is written and has passed the two-way comparison.
- The 278 here covers the three analysis modules only. The size of the whole migration is a different number: 8 modes, about 363 options. The two should not be mixed.
- From 2026-08-06 this part was handed to the colleague taking over. Whether it was implemented to this specification afterwards cannot be seen from the repositories I hold. Nor do I have a record I can cite on whether the new platform uses this package, so I do not say it was adopted.

## What a senior engineer would ask

**How do you prove 9 operations are enough and nothing is missing?**
By a completeness reconciliation: about 278 items across three modules, each assigned to one of the 9 or placed on the exception list. What does not fit is not forced in.

**Are these 9 APIs written as code today?**
No. The query-engine layer is on the to-do list. What exists as code is the computation modules and one slice.

**A specification with no implementation: how is that a result?**
It is not a "finished feature" and I do not report it as one. Its use is that the work can be divided: without it, whoever takes over faces 278 options each written on its own; with it, they face 9 signatures, a parameter table and an exception list. Whether this is the right cut has to be tested by implementation, and that step is not in my hands.

**Why was the first taxonomy dropped midway?**
The commit message leaves only the words "over-layered" and no longer review, and I will not write one for it after the fact. The approach that stayed was to check the source file by file and divide by components that really exist in the code.

## The three episodes together

IDs and a dependency map answer "where to move first". Reference answers and a two-way comparison answer "was the port correct". A specification of 9 operations answers "how many things are there to port, really".

All three were handed over. The migration itself is not finished: the two-way comparison covers only 4 patent metrics, the query engine is not implemented, and version unification was not carried out. This series is about laying the road, not opening it to traffic.
