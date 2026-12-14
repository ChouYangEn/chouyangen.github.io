The task at the end of October 2025 was to rerun first-level authority control from scratch: every address string in the paper database, against every rule in the authority table, to decide which first-level institution it belongs to. 264,463 addresses, 87,397 rules, about 23.1 billion pairs. The legacy bibliometric system did this in C# inside its own pipeline; the new pipeline was to do it in Python with the desktop tool's rule tree, and the single-thread rate measured on the first version extrapolated to 2,615 days.

The usual reactions are two: change the language, or buy machines. What I did was work out the cost first, then make five cuts: complexity tiers, multiprocessing, batches of 5,000 pairs, batched I/O, and one-to-many output. The estimate on the screen at the end was 9 days.

The accounting first, because this post is nothing but performance figures: **nobody actually ran the 23.1 billion pairs to completion**; 9 days is the ETA on a progress bar, not a measurement. What was genuinely measured were two sizes, 1.2 million pairs and 400 million. Every number below is marked as an estimate or a measurement.

## The problem

One address against one rule is not a string equality. Rules are written in the authority-term language: a term plus constraints, with And/Or/Not, substrings and fuzzy matching; the desktop tool assembles each institution's rule set into a tree whose left subtree holds the constraints and whose right subtree holds the terms. So the cost of one comparison is "walking a tree", not one hash lookup.

The trick from the [bucketing post](post:col-er-4-patent-bucketing) does not apply here. Bucketing relies on a key like "the first character of a name" that can be computed in advance; a rule can hit anywhere in an address and carries wildcards, and at the time I had no way to break it into an indexable key. That was solved only a year later — see the postscript.

Where 2,615 days came from: the first version submitted pair by pair and wrote the result row by row; its rate, multiplied by 23.1 billion. It is an upper bound — after tiering, far fewer pairs actually reach the fuzzy stage — but at that point nobody knew how many fewer.

## Options compared

**Change the language.** I put together a table of reference values: with C as 1×, C# 1.5 to 2×, Python 5 to 10×, Cython 1.5 to 5× (run times for algorithms such as Levenshtein and Jaro-Winkler, taken from the literature and package documentation, not measured by me). Even clawing back all of Python's 10× turns 2,615 days into 260 — the gap is an order of magnitude. Language was not the main cause.

**Change the algorithm.** Another table lined up exact matching (naive, KMP, Boyer–Moore, automaton, bit-parallel) and fuzzy matching (FuzzyRatio, Jaro-Winkler, Levenshtein, three kinds of LCS, Jaccard, token_set_ratio) by per-pair complexity and relative speed: the exact methods are all roughly 1× of each other, the fuzzy ones 100 to 500×, LCS about 300×. The conclusion of that table was not "which algorithm to choose" but that **the fuzzy tier is where the whole cost sits** — any pair that exact matching can dispose of first must never reach the fuzzy stage.

[![The summary table of exact versus fuzzy matching: category, example implementation, core algorithm, per-pair time complexity, batch complexity, relative speed and suitable use; exact about 1x, fuzzy 100 to 500x](assets/posts/col-er-6-231-billion/deck-algo-table.webp)](assets/posts/col-er-6-231-billion/deck-algo-table.webp)

**Buy machines, use a cluster.** None available. What I had was one 20-core workstation, and this line's data cannot leave the unit's internal network.

**Build an index first.** Considered, not done: the wildcards and constraints in the rule language left me unsure how to cut tokens without missing hits. Looking back a year later, this is the cut that should have come first — see the postscript.

## The decision and the reasons

[![The five cuts on 23.1 billion pairs: complexity tiers (estimated), multiprocessing (estimated about 20x), batches of 5,000 pairs (measured: 1.2 million pairs in 30.28 s), batched I/O (measured 138.71x), one-to-many output (design); time estimate from 2,615 days to 9 days, both estimates](assets/posts/col-er-6-231-billion/ink-complexity-tiers.en.svg)](assets/posts/col-er-6-231-billion/ink-complexity-tiers.en.svg)

**Cut one: complexity tiers.** Do the exact tier first, and let only what did not hit reach the fuzzy tier. This cut was not measured separately, because in the implementation it is the way the rule tree is walked: the left subtree (constraints) prunes first, and only what survives walks the right subtree.

**Cut two: multiprocessing.** `ProcessPoolExecutor`, as many workers as cores. This is where Windows bit: under spawn, the child process re-imports the modules, so anything handed to the pool must be a top-level, picklable function, decorated functions have to be wrapped into a picklable shape, and the entry point must be guarded or the child runs the whole program again. The commit message of 10 November reads "we have to encapsulate them in a much safer expression". Ideal 20×, not measured separately.

**Cut three: batches of 5,000 pairs.** The cost of submitting pair by pair to a pool is not the computation, it is the submission itself: serialising arguments, inter-process communication, scheduling. Submitting 5,000 pairs per batch instead, with at most twice the core count of futures in flight, and pickling the whole rule tree into the child once per batch. Measured: 8,000 × 150 = 1.2 million pairs, 16 workers, 30.28 seconds.

[![Console output of the parallel comparison: N equals 8000, M equals 150, 1.2 million pairs in total, 16 workers, progress bar and ETA, total elapsed 28.71 seconds, run time 30.29 seconds](assets/posts/col-er-6-231-billion/shot-pool-run.webp)](assets/posts/col-er-6-231-billion/shot-pool-run.webp)

**Cut four: batched I/O.** Results were originally appended to a CSV as soon as each pair was done. Changed to accumulating inside the worker, returning in bulk, writing in bulk. This cut is the most clearly measured: 1 million pairs, 24 workers, 3,695.09 seconds submitting item by item, 26.64 seconds with batch throttling, 138.71×; 10 million pairs from 2,393.7 seconds to 227.1. The multiples differ a lot between the two sizes (138× and 10×) because the 1-million baseline was the slowest row-by-row version, while the 10-million baseline already had part of the optimisation in.

[![Performance summary: 1 million total items, 24 worker cores, non-optimised single-item submission 3,695.089 seconds, optimised batch throttling 26.640 seconds, a 138.71x speed-up](assets/posts/col-er-6-231-billion/shot-batch-io.webp)](assets/posts/col-er-6-231-billion/shot-batch-io.webp)

**Cut five: one-to-many output.** After the full run, one address may hit several rules and several codes. I did not pick the top score inside the program; the output carries a "match type" column — 1-to-1, 1-to-N, 1-to-0 — plus a sort key, so that people look at the 1-to-N section first. 1-to-1 can go straight into the database; 1-to-N is judged by a person and written back through the upload helper; 1-to-0 is kept for review or left alone. First-level authority gets written back to the database, and finding one wrong row afterwards costs far more than one extra look. Write-back takes the "update only" path: no inserts, no deletes.

## Consequences

| Size | Pairs | Single thread | Parallel | Accounting |
|:--|--:|--:|--:|:--|
| 8,000 × 150 | 1.2 M | est. 1 day | 30.28 s (16 workers) | parallel measured |
| 80,000 × 5,000 | 400 M | est. 37 days | 3 h 23 min | parallel measured |
| 264,463 × 87,397 | 23.1 B | est. 2,615 days | est. 9 days (25 workers, on-screen ETA 9:05–9:07) | both estimates |
| Batched I/O, 1 M pairs | — | 3,695.09 s | 26.64 s (24 workers) | 138.71×, measured |
| Batched I/O, 10 M pairs | — | 2,393.7 s | 227.1 s | measured |

The deck's summary at the time was "parallel (20 cores) about 20×, batched I/O 10 to 100×". Note that "est. 1 day" against "30.28 s" in the table is not 16×, it is nearly three thousand — because the single-thread estimate extrapolates the rate of the pair-by-pair, row-by-row version, so the gap between it and the parallel measurement **includes the batched-I/O effect** and is not a multiple of the core count. This is why, whenever I write a performance figure now, I first ask "which version is the baseline".

Whether the 9-day run ever finished, the decks do not record; the same week the workstation shut down unexpectedly and I wrote a separate troubleshooting SOP, but I have no evidence of whether the long run was interrupted by it. The deck also has a line ">100 days → 3 days" that matches no screenshot; it is not used here.

What it cost:

- The whole rule tree is pickled once per batch. Negligible while the tree is small; not so if the rule table grows tenfold.
- Spawn constrained the shape of the program: everything handed to the pool must be importable at top level. I stepped on this once more on the platform later, and it became the "Windows / spawn hard limits" section of the platform's guidance file.
- One-to-many pushes the judgement onto people. How many 1-to-N rows the full run produced, the decks did not record.

## Not yet verified

- No completion record for the full 23.1 billion pairs; 9 days is an ETA.
- The multiple from parallelism alone was not measured (no comparison holding batch size fixed and varying only the worker count).
- The batch size of 5,000 was found by trial; 1,000 and 10,000 were not swept.
- How many pairs actually reached the fuzzy tier after tiering was not counted.

## What a senior engineer would ask

**Why not build an inverted index on the authority terms first and compare only the candidate set?**
Should have. At the time I was stuck on the wildcards and constraints in the rule language and had not, in November, worked out "which tokens are mandatory". A year later it was done on the platform: candidate-set lookup plus an index on "the rarest mandatory token", and 815,111 addresses from another period went from 48 minutes to 15 seconds, with the three routes agreeing even in order. That cut is what actually dissolved the 23.1 billion pairs — not more cores, but not comparing.

**Why 5,000 per batch?**
Trial. No sweep.

**Why not rewrite the hot spot in Cython or C?**
The language table gives back at most 10×; the problem asked for 300×. And the hot spot was not the single comparison but submission and writing.

**Why not just take the top score for 1-to-N?**
Because the cost of a wrong write-back is high, and the top score is not the right answer: when one address hits the rules of both a university and its affiliated hospital, the higher score is usually the longer string, not the correct institution. Right and wrong there depend on institutional relations, not on strings — the subject of the [seventh post](post:col-er-7-why-authority-is-hard).

**Can an ETA of 9 days go into a report?**
Yes, marked "estimate". My arithmetic: 23.1 billion ÷ 1.2 million × 30.28 s ≈ 6.7 days (16 workers), plus headroom for I/O and uneven bucket sizes; 9 days is a reasonable extrapolation. It is an extrapolation just like 2,615 days, only from a different baseline.

## Postscript: October 2026, the same job on the platform

The legacy system's authority-term language and lookup were moved verbatim into a library on the platform on 28 October 2026: the syntax trees parsed from the rules are identical tree for tree to the original system's, the primary verdicts agree with the original system's real run on 20,000 addresses at 19,999/20,000 (the one difference is a full-width space), and on the full set at 815,065/815,111. The performance cut is the default route of "candidate-set lookup plus rarest-mandatory-token index": the full set from 48 minutes to 15 seconds, with the outputs of the three routes (legacy system, verbatim port, indexed) identical even in order.

Looking back at November 2025: four of the five cuts dealt with "how to compute 23.1 billion pairs fast", and only the first with "how to compute fewer". The real order of magnitude was always in the latter.

## Next

The one-to-many section pushed the problem onto people, and what people look at when they judge is not strings — it is whether this hospital counts as that university, which college this department belongs to. Where those facts live, and why the current authority table cannot hold them, is the [next post](post:col-er-7-why-authority-is-hard).
