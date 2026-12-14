Between mid-July and mid-September 2026 I opened three labs and shut three. All three were negative results.

This post is about why they were shut and what each left behind: every later line of defence on the platform was bitten first in one of these three labs before it became a rule.

Background for anyone new here. This is my own personal quant research platform; its subject is how to reject an idea, it claims no strategy is profitable, and strategy rules, parameters, instruments and which kind of signal "looks promising" are never written here. These labs predate the validation ladder and the new core of the later posts; they belong to the time before the platform was re-cut. The topics and the decisions to shut were mine; the labs' design and execution were mostly done by AI sessions. Their harness (the code that runs backtests and statistics) was later audited and found to have a flawed cost calculation, so the performance figures in this post are direction only, not precise values.

## The problem

At the time there was a batch of old strategies; the desktop tool's leaderboard listed over a hundred, each with a hit rate and a return, some of them very good. The question was how much of those numbers was real. "Real" has three layers, and each lab hit one: whether the signal itself contains anything or the market was simply rising; whether the "cool-sounding" approaches, timing the market before entering, multi-indicator consensus, mechanical scaling in and out, survive a control; and whether the data and engine under the numbers are right.

[![Timeline of three labs from July to September 2026: the old-indicator lab, the market lab and the old boundary lab, when each ran and why it was shut; below, the three appearances of one false positive](assets/posts/col-qv-8-old-lab-negatives/ink-labs-timeline.en.svg)](assets/posts/col-qv-8-old-lab-negatives/ink-labs-timeline.en.svg)

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Delete a lab when it closes and keep the good numbers for the slides | Easy; "we tried that, it failed" has no file behind it, and the same mistake gets tried again |
| Keep labs read-only with their lesson files and defect notes; quote numbers only with the note; check them before any new topic | More trouble; refuted directions get no more budget, and every defence has a provenance |

I took the second. All three folders are still in the repo, marked no longer updated; every later research topic has to check their conclusions before starting. Mine: the topics, when to shut, how to keep them. By AI: the design of the control methods, the execution, the lesson files; the false positive was found by an AI session breaking down the profit, not by me.

## What I did

### The old-indicator lab: something in the signal, or a rising market

Question: if the edge in technical indicators has been arbitraged away, why do some strategies win some of the time.

This lab built the controls every later experiment shares: a random-entry baseline (same instrument, trade count, direction and holding period, only the entry time random, resampled at least 500 times), block-bootstrap confidence intervals, grouping by market regime, samples under 30 treated as hints only.

Result one: by the end it had stacked up a "strongest" meta-filter that took only the trades it scored highly, and the out-of-sample after-cost hit rate rose clearly. Then it was compared with buy-and-hold on a market ETF, and lost. The filter raised the hit rate by concentrating trades in periods when the market did well; what it filtered out were days with bad beta, not trades with bad signals. The report added a "major update" at the top marking all earlier conclusions as corrected. The project later called this anti-alpha: you think you are picking trades, you are picking days.

Result two: the other direction, no timing, stock selection only, equal weight, periodic rebalancing. Version one said it beat the market. Version two made the selection point-in-time (each rebalance uses only data known at the time) and widened the universe to the whole market, and it lost across the board. Peeking at later data during selection alone had pumped in about 0.5 of Sharpe. Survivorship bias from delisted stocks had no local data and was handled with a sensitivity bound, which only makes it more negative.

Shut because both data sources, prices and holdings, were refuted; the control tools stayed. Where it bit me: comparing with buy-and-hold is step one, not an optional step; gate 1 of the later ladder is the baseline.

### The market lab: do the cool approaches survive a control

Four tracks: timing the market before entering, multi-indicator consensus, mechanical scaling (grids, doubling down), index-level hedging. Two methods were added and became rules for every experiment. Report oracle and causal separately: oracle assumes perfect foresight of market direction, the upper bound; causal is a predictor actually buildable from data up to yesterday. Every result has to answer beta or alpha: the before-and-after difference of a filter is applied to random entry too, exposure is capped at 1.0, and leverage may not inflate beta into "performance".

All results pre-cost, old harness, direction only:

- Market direction as a condition: with the oracle as filter, the overall hit rate rose from 38.7% to 42.9% (148,827 backtest trades). But of 25 strategies, only 2 kept a confidence-interval lower bound above random entry under the same filter; the other 23 improved exactly as much as random entry did, pure beta. With a buildable causal predictor, out-of-sample accuracy was 55.1%, against a ceiling of 100%.
- Multi-indicator consensus: four consensus gates, all significantly worse than random entry, z between −4.9 and −6.2. This track also caught a data problem: the shared stock-picking function included non-Taiwan instruments, 47 of 60 were Taiwan stocks; the track built its own filtered version and reran.
- Mechanical scaling: everything grids and doubling "won" is explained by average exposure becoming 2×, beta again; at 2× leverage doubling blew up 2 of 6 instruments.
- Index hedging: adding shorts in weakness did shrink drawdowns, but only down to about the risk level of buy-and-hold, not extra protection.

Shut: four tracks, four negative results, done in four days. Where it bit me: assume you can see the future and look at the ceiling first; many ideas are not good enough even under the oracle, so no predictor needs building.

### The old boundary lab: is the ruler under the numbers right

A different angle: where does each strategy's edge stop, at what cost multiple does it die, which exit removed kills it, which instrument set kills it. The plan was to go through a hundred and seventy-odd old strategies one at a time. Method: validate the ruler first. Before any run, the measurement tool had 31 known-answer checks (a strategy deliberately built with zero edge must measure zero, for instance), all green before any strategy was measured; this later became the core's self-test.

The first strategy failed. Six test axes, one positive cell; the research designed three fixes around it, and only after work began did the profit breakdown show 3 trades making more than all 26,214 combined. Tracing led to a mis-spliced FX quote series; with it quarantined, all six axes were negative. The full autopsy is in the [autopsy post](post:col-qv-2-autopsy); here is what came after.

The same false positive returned a second time: three days after the quarantine a second strategy started and reused cached cells computed before the quarantine. The cached version had 19,435 trades and a profit factor of 1.70; the clean recomputation 18,796 and 0.89. One lesson: fixing the source does not invalidate what was already derived from it; the third guard (the cache key carries the quarantine list's fingerprint) came from this. In between there was a self-inflicted wound: the cascade reset after voiding the baseline rewrote a file of human judgements from an empty dict, and the fallback write overwrote the fuller copy on disk; it was caught because the gatekeeper checks content rather than status, and all 18 downstream tasks failed with "fixes not defined". Lesson: scope a reset by what can be recomputed, and a fallback write must merge and never shrink.

The lab left 17 lessons, each with a date and a cost. The ones that became rules: data integrity before any analysis; exit attribution is the cheapest diagnosis of a broken result, with one exit type recorded as a trailing take-profit, 5,733 trades at a 2.4% win rate, actually a stop-loss; "the fix had no effect" and "the fix was never applied" look identical, so prove the fix is on first; optimising profit factor optimises you into the benchmark; removing the stop manufactures a high win rate out of structure, which is not an edge.

Shut: all three strategies ruled no edge; more to the point, the audit of the harness and old engine before the mid-September re-cut listed 15 problems that change trade results, and two hit this lab's numbers directly, costs charged twice and the wrong day-trade tax. With the ruler in question, the boundaries it measured cannot be quoted. The whole folder was renamed legacy and marked read-only; days later the research was re-cut into route → cell → strategy → variant, and core 0.1.0 started the same day. This lab bit me most: profit breakdown, concentration, flag-only source scan, cache fingerprint, exit attribution, ruler-first validation; almost all of the platform's later data defences come from these 23 days.

## How far it is verified

| Lab | Period | Question | Answer | What it left |
|:--|:--|:--|:--|:--|
| Old indicators | 07-16 → 08-04 | Is there anything in the signal | No; the strongest filter lost to buy-and-hold, and the selection win was look-ahead | Random-entry control, bootstrap, "compare with buy-and-hold first" |
| Market | 08-01 → 08-04 | Do the cool approaches survive a control | All four negative; the differences almost entirely beta | Oracle/causal reported separately, beta/alpha decomposition, exposure cap |
| Old boundary | 08-05 → 08-27, retired 09-11 | Are the data and engine under the numbers right | No; the only positive was a bad quote, and the harness charged costs twice | Three data guards, exit attribution, ruler-first validation, 17 lessons |

All three answers are "no", of different quality: the first compared with the right benchmark, the second built the right control, the third found the ruler itself had to be measured first. The later seven-gate ladder is these three kinds of "no" put in order. The November summary report cites this list of priors to decide which directions get no new route.

Not verified:

- Every performance figure here (1.397, 0.828, 1.70, 0.89, 148,827, 55.1%, the z values) comes from the old harness, which charged costs twice and taxed day trades wrongly. The directional conclusions (lost to buy-and-hold, the filter gain is all beta) do not depend on precise costs, since double-charging only makes a negative more negative; precise values would need recomputing on the new core, which I have not done.
- The market lab's consensus track fixed the stock-picking function for itself; the parts of the other three tracks that used the old function were not rerun.
- A few of the 17 lessons (pooled equity curves unreliable under high concurrency, subset comparisons on fat tails mostly noise) are observations from inside one lab, not confirmed on other data.

## Costs and what is not done

- Almost two months without a single positive result.
- Every old-harness number has to be quoted with a note, including every one in this post.
- The plan to go through a hundred and seventy-odd old strategies one by one stopped after three; they were never re-validated one by one, but re-registered as routes on the new platform, and most did not make the first wave.
- Each lab stopped once its question was answered; what failed was my expectation of a positive result.

## The series so far

Six posts make one claim: before saying a strategy works, you must be able to say on which engine version, which data and which gate it has not yet been rejected, and the number of attempts must be undeniable. So far no strategy has reached the point where I would say "it works"; that is the state of the ledger.
