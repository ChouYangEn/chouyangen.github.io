A full re-run of first-level authority control: 264,463 addresses in the paper database against 87,397 rules in the authority table, deciding which first-level institution each address belongs to. Multiplied out, about 23.1 billion pairs. Extrapolating the single-thread rate measured on the first version gave 2,615 days.

This post is about how I costed it first, then made five cuts, and ended with an ETA of 9 days on the screen. Definitions first: nobody actually finished the 23.1 billion pairs, and 9 days is the progress bar's estimate; what was really measured were two scales, 1.2 million pairs and 400 million pairs. Every number below is marked as estimate or measurement.

Background first. Authority control maps the institution names in an address onto standard codes; first level is the school or company layer. Rules are written in an authority-term language, a term plus constraints, with And, Or, Not, substring and fuzzy matching; the desktop tool assembles each institution's rule set into a tree, constraints in the left subtree, terms in the right. The legacy metrics system did this in C# inside its own flow; the new flow uses Python and the desktop tool's rule tree. The hardware is one 20-core workstation, and the data may not leave the unit's internal network. It was the end of October 2025.

## The problem

An address against a rule is not string equality; it walks a tree, so one comparison does not cost one hash. The [bucketing](post:col-er-4-patent-bucketing) trick does not apply here: bucketing relies on a key that can be computed ahead, such as the first character of a name, while a rule can hit anywhere in the address and carries wildcards, and at the time I could not break it into an indexable key.

Where 2,615 days came from: the first version submitted pair by pair and wrote row by row; I measured that rate and multiplied by 23.1 billion. It is an upper bound; after tiering, far fewer pairs actually enter fuzzy matching, but how many fewer was unknown then.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Change language | Reference table: C at 1×, C# 1.5 to 2×, Python 5 to 10×; getting all of it back turns 2,615 days into 260, an order of magnitude short |
| Change algorithm | Exact matching is about 1× across the board, fuzzy 100 to 500×; the fuzzy layer is where the cost is, and any pair exact matching can absorb must not enter it |
| Buy machines, use a cluster | None; the data may not leave the internal network |
| Build an index first | Considered, not done: wildcards and constraints left me unsure how to tokenise without missing matches |

The language and algorithm figures come from the literature and package documentation; I did not measure them.

[![The summary table of exact and fuzzy matching: category, example implementation, core algorithm, per-pair and batch complexity, relative speed and use cases, exact about 1×, fuzzy 100 to 500×](assets/posts/col-er-6-231-billion/deck-algo-table.webp)](assets/posts/col-er-6-231-billion/deck-algo-table.webp)

I chose five cuts on this machine. Not mine: the rule language and the rule table belong to the legacy system; writing back to the database as update only, no insert and no delete, is the database side's rule; the hardware is what exists. Not building the index was my judgement at the time; a year later it looks like the cut that should have come first.

## What I did

[![The five cuts into 23.1 billion pairs: complexity tiering (estimate), multiprocessing (estimated about 20×), 5,000 pairs per batch (measured 1.2 million pairs in 30.28 seconds), batched I/O (measured 138.71×), one-to-many output (design); time estimate 2,615 days to 9 days, both estimates](assets/posts/col-er-6-231-billion/ink-complexity-tiers.en.svg)](assets/posts/col-er-6-231-billion/ink-complexity-tiers.en.svg)

### One: compute less, complexity tiering

Run the exact-match layer first; only misses enter fuzzy matching. In the implementation this is how the rule tree is walked: the constraints in the left subtree prune first, and only what survives walks the terms in the right subtree. This cut was not measured on its own.

### Two: compute faster, multiprocessing, 5,000 pairs per batch, batched I/O

What this part does is hand the work to every core of the workstation at once, and in batches rather than one pair at a time. Multiprocessing uses `ProcessPoolExecutor` with as many workers as cores; under Windows spawn mode a child process re-imports the modules, so the function handed to the pool must be top-level and picklable. Ideal 20×, not measured on its own.

Submitting pair by pair costs little in computation and a lot in the submission itself: serialising arguments, inter-process communication, scheduling. I changed it to batches of 5,000 pairs, capped the futures in flight at twice the core count, and pickled the whole rule tree into the child once per batch. Measured: 8,000 × 150 = 1.2 million pairs, 16 workers, 30.28 seconds.

[![Console output of the parallel comparison: N equals 8000, M equals 150, 1.2 million pairs in total, 16 workers, progress bar and ETA, total elapsed 28.71 seconds, run time 30.29 seconds](assets/posts/col-er-6-231-billion/shot-pool-run.webp)](assets/posts/col-er-6-231-billion/shot-pool-run.webp)

Results were originally appended to a CSV as each pair finished. I changed it to accumulate inside the worker, return as a batch and write as a batch. This cut has the clearest measurement: 1 million pairs, 24 workers, 3,695 seconds submitting row by row, 26.64 seconds batched, 138.71×; 10 million pairs from 2,393.7 seconds to 227.1. The two multiples differ a lot because the 1 million baseline was the slowest row-by-row version, while the 10 million baseline already had some optimisation.

[![Performance summary: 1 million tasks, 24 worker cores, unoptimised single submission 3,695.089 seconds, optimised batch throttling 26.640 seconds, a 138.71× improvement](assets/posts/col-er-6-231-billion/shot-batch-io.webp)](assets/posts/col-er-6-231-billion/shot-batch-io.webp)

### Three: do not decide for people, one-to-many output

After a full run an address may hit several rules and several codes. I did not pick the top score in the program; the output has a column "match type", 1 to 1, 1 to many, 1 to 0, plus a sort key so that people see 1 to many first. 1 to 1 goes straight into the database; 1 to many is judged by a person and then written back; 1 to 0 is kept for review. First-level authority control writes back to the database, and one wrong row that a person later has to hunt down costs far more than one more look. The top score is also not necessarily right: when an address hits both the university's rule and its affiliated hospital's, the higher score is usually the longer string.

## How far it is verified

| Scale | Pairs | Single thread | Parallel | Basis |
|:--|--:|--:|--:|:--|
| 8,000 × 150 | 1.2 million | est. 1 day | 30.28 s (16 workers) | parallel measured |
| 80,000 × 5,000 | 400 million | est. 37 days | 3 h 23 min | parallel measured |
| 264,463 × 87,397 | 23.1 billion | est. 2,615 days | est. 9 days (25 workers) | both estimates |
| Batched I/O, 1 million pairs | — | 3,695.09 s | 26.64 s (24 workers) | 138.71×, measured |
| Batched I/O, 10 million pairs | — | 2,393.7 s | 227.1 s | measured |

The single-thread column needs careful reading. It extrapolates the rate of the pair-by-pair, row-by-row version, so its gap to the parallel measurement includes the effect of batched I/O and is not a multiple of the core count. The three estimates do not convert into each other either: scaled by pair count, 1.2 million pairs at 1 day becomes more than nineteen thousand days at 23.1 billion, over seven times the 2,615; they are progress-bar readings from different times and different versions, and the decks did not record which was which. When I write performance figures now, the first question is always which version the baseline is; this table is where I learnt it.

The 9-day arithmetic: 23.1 billion ÷ 1.2 million × 30.28 seconds is about 6.7 days, plus margin for I/O and uneven bucket sizes. It is an extrapolation like the 2,615 days, only from a different baseline. Whether it finished is not recorded in the decks.

A year later I ported the legacy system's authority-term language and finder verbatim into a platform library, as told in [the rule-core post of the series on taking over the legacy system](post:col-lm-4-rule-core): the syntax trees parsed from the rules are identical tree for tree to the original system, the primary verdict on 20,000 addresses the original had really run is 19,999 of 20,000, the one difference a full-width space; on the full set 815,065 of 815,111. The verbatim port without an index ran a full period of 815,111 addresses in about 48 minutes; with a candidate-set reverse lookup plus an index on the rarest required token it took 15 seconds, and the three routes produce identical output down to the order.

The baseline needs to be set straight here. The 9 days of this post and the 48 minutes there are not the same job made faster. The 9 days estimate the desktop tool's rule tree: every pair walks a tree in Python, with fuzzy matching at the leaves. The legacy rule language has no fuzzy matching, its leaves are only segment equality and string containment, and ported verbatim to Python without an index it takes 48 minutes. So the route these five cuts produced was about two orders of magnitude slower than the legacy approach it was meant to replace; the baseline I used for every multiple was my own first version, never the legacy approach. The address counts also differ (264,463 against 815,111), and the decks do not record how the two relate.

Not verified:

- No completion record for the full 23.1 billion pairs.
- The multiple from parallelism alone was not measured; no comparison with a fixed batch size and only the worker count varied.
- The batch size of 5,000 was found by trial; 1,000 and 10,000 were not swept.
- The number of pairs that actually entered fuzzy matching after tiering was not counted.

## Costs and what is not done

- The whole rule tree is pickled once per batch; a rule table ten times longer would not work.
- One-to-many pushes the judgement to people; how many 1-to-many rows there were, the decks did not record.
- No Cython or C rewrite of the hot spot: the language table gives back 10× at most, the problem needed 300×.
- Four of the five cuts were about computing faster and only one about computing less; the order of magnitude was always in the latter.

## Next

The one-to-many section pushed the problem onto people, and when people judge they are not looking at strings; they ask whether this hospital counts as that university, and which college this department belongs to. Where those facts live, and why the current authority table cannot hold them, is the [next post](post:col-er-7-why-authority-is-hard).
