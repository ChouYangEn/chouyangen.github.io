Between 16 July and 11 September 2026 I opened three labs and closed three labs. All three were negative results.

This post is about why they were shut down. Not for nostalgia: every later line of defence on the platform, the diagnosis gate of the [validation ladder](post:col-qv-1-ladder), the [three data guards](post:col-qv-2-autopsy), the random-entry control, "only the program writes numbers", was first bitten in one of these three labs before it became a rule. Negative results are this project's most useful output; this post is their account.

(As usual: no strategy rules, parameters or instruments, and nothing about which kind of signal "looks more promising". The research reports of these three labs contain a lot of that; none of it is quoted here. The labs were designed and run mostly by AI sessions; the questions and the decisions to close them were mine; "I" below is the person who ruled. Also: the harness these labs used was later audited and found to have defective cost accounting, so every performance number in this post indicates direction only, never a precise value; I flag it at every point.)

## The problem

At the time there was a batch of old strategies: the desktop tool's ranking listed over a hundred, each with a win rate and a return, some of them very good-looking. There was only one question: **how much of those numbers is real?**

"Real" has three layers, and each lab hit one:

1. Is there anything in the signal itself, or is the market just rising (the old-indicator lab).
2. Do the "sounds cool" ideas, entering only when the market direction is right, requiring several indicators to agree, mechanical scaling in and out, survive a control (the market lab).
3. Are the data and the engine under the numbers correct (the old boundary lab).

[![Timeline of three labs from July to September 2026: the old-indicator lab, the market lab and the old boundary lab, when each ran and why it was shut; below, the three appearances of one false positive](assets/posts/col-qv-8-old-lab-negatives/ink-labs-timeline.en.svg)](assets/posts/col-qv-8-old-lab-negatives/ink-labs-timeline.en.svg)

## What is usually done, and what I did

The usual practice: when a lab closes, delete it and keep the good-looking numbers for the slide deck.

I did the reverse: **keep the lab read-only, together with its lessons file and defect notes; quote its numbers only with the note attached.** All three folders are still in the repo, marked as no longer updated; every later research topic must check their conclusions before starting, and no budget may be spent on what they already refuted. It is more trouble than deleting, but "we tried that before and it did not work" only counts when a file backs it up.

## The first: the old-indicator lab (07-16 to 08-04)

**The question**: if the edge in technical indicators has all been arbitraged away, why do some strategies "win sometimes"?

**The method**: this lab built the control set every later experiment shared: a random-entry baseline (same instruments, same number of trades, same direction, same holding period, only the entry time random, resampled at least 500 times), block-bootstrap confidence intervals, grouping by market regime, and samples under 30 treated as leads, never conclusions. That toolkit is the most valuable thing it left behind.

**Result one (07-21)**: by the end, the lab had stacked up a "strongest" meta-filter: take only the trades it scored highly, and the out-of-sample win rate after fees rose clearly. The report was written with excitement. Then it did what had to be done: compared it with buy-and-hold of the index ETF. **It lost.** The filter raised the win rate by concentrating trades in the periods when the market was good; what it filtered out were bad-beta days, not bad-signal trades. The report added a "major update" at the top marking all its earlier conclusions as superseded. This got a name in the project later: anti-alpha. You think you are picking trades; you are picking days.

**Result two (08-04)**: ask the other way round: no timing, only stock selection, equal weight, periodic rebalancing; does it beat the index ETF? The first version said yes. The second version made the selection point-in-time (each rebalance uses only what was known at the time) and widened the universe to the whole market, and it **lost across the board**. "Peeking at later data when selecting" alone had inflated the result by about half a Sharpe, enough to eat the whole margin and turn it negative. There was no local data on delisted stocks, so survivorship was handled with a sensitivity bound: it can only make things more negative, never flip them.

**Why it closed**: both data sources, the price layer and the holdings layer, had been falsified with the fullest guards. The report's last line: "long-only has no price alpha either". Its control tools stayed; its conclusions were archived.

**Where it bit me**: "compare with buy-and-hold" is not an optional step; it is step one. Gate 1 of the later ladder is the baseline.

## The second: the market lab (08-01 to 08-04)

**The question**: take the ideas that were "heard of, felt promising, never strictly tested" and run each against a control. Four tracks: condition entry on market direction; enter only when several indicators agree; mechanical scaling (grids, doubling); index-level hedging.

**Two additions to the method**, which became rules for every later experiment:

- **Report oracle and causal separately.** Oracle means "assume perfect foresight of market direction": that is the upper bound. Causal is a predictor that can actually be built from data up to yesterday. Both numbers must be reported, side by side.
- **Every result must answer: beta or alpha?** The before-and-after difference of a filter must also be applied to random entry; if random entry improves too, it is beta. Exposure is capped at 1.0×, and leverage may not be used to amplify beta into "performance".

**Results**, all gross of fees, old harness, direction only:

- **Market direction as a condition**: with the oracle (perfect foresight) as a filter, the overall win rate rose from 38.7% to 42.9% over 148,827 backtest trades. But of 25 strategies, only 2 kept a confidence-interval lower bound above random entry under the same filter; the other 23 improved exactly as much as random entry did: pure beta. Switching to a causal predictor that can actually be built, out-of-sample accuracy was 55.1%. Upper bound 100%, actual 55%; the gap between them is the whole room this idea has.
- **Indicator consensus**: four consensus gates, all significantly worse than random entry, z between −4.9 and −6.2. The 5-minute-bar version was negative across the board after fees. This track also caught a data problem in passing: the shared universe function had let in instruments that were not Taiwan stocks, 47 of 60; the track built its own filtered version and reran, and every other experiment using that function had to be rechecked.
- **Mechanical scaling**: everything the grid and doubling methods "won" could be explained by average exposure becoming 2×: beta again. Doubling at 2× leverage blew up 2 of 6 instruments.
- **Index hedging**: adding a short in weak regimes did shrink drawdowns, but only down to about the risk level of buy-and-hold on the index, not extra protection; an index can only hedge the common factor. The report itself split this track into "usable for convenience" and "a clear negative".

**Why it closed**: four tracks, four negative results, four days. The lab's README opens by saying that negative results are as valid an output as positive ones; all negative only nails "nothing but beta" more firmly.

**Where it bit me**: "first assume you can see the future and look at how high the ceiling is" is too useful. Many ideas are already not good enough under the oracle, and no predictor needs building.

## The third: the old boundary lab (08-05 to 08-27, retired 09-11)

**The question**: a different angle. Not "which strategy is good" but "where does each strategy's edge stop": at how many times the cost does it die, which exit removed kills it, which instrument set kills it. The plan was to go through the hundred-and-seventy-odd old strategies one by one.

**The method**: validate the ruler first. Before anything ran, the measurement tools had 31 known-answer checks (for instance, a strategy deliberately built with zero edge must measure as zero), and all had to be green before any strategy was measured. This later became the core's self-test.

Then the very first strategy went wrong.

### The only positive cell

Six test axes, one positive cell. The research designed three repairs around it. Only once the repairs were under way did the profit breakdown show it: 3 trades made more than the sum of all 26,214; the single largest contributing instrument accounted for 143% of total profit.

Following it down led to a mis-wired FX quote: a managed-float currency with a narrow real range, whose series jumped every day between two levels almost ten times apart, with 28 single-bar moves beyond the threshold. The project already had a splice-repair tool, but it was applied only to Taiwan equities; this series was outside its coverage.

Recomputing after quarantining that series: 26,214 trades became 25,469, the profit factor went from 1.397 to 0.828, all six axes negative. The old harness's cumulative return figures were more dramatic still, a four-digit positive percentage before quarantine and a three-digit negative one after, but those two numbers come from the defective cost accounting, so I give only the direction.

The same scan flagged 9 other candidates: a volatility index, several cryptocurrencies, energy, an equity index. **Not one was ruled bad data.** A volatility index moving 15% in an hour is normal. So the rule became: the source scan flags candidates only and never deletes; the real interception is at the result end: remove the single largest contributor and see whether the conclusion survives. That later became gate 2 of the ladder.

The full autopsy is in [the autopsy post](post:col-qv-2-autopsy). What this post adds is what came after.

### The same false positive, a second time

On 08-10 that batch of cells had been computed into the cache, before any quarantine mechanism existed. On 08-11 the false positive was caught, the series quarantined, two guards into the repo. On 08-14 the second strategy started and reused the cells in the cache directly, and the same false positive came back. The cached version had 19,435 trades and a profit factor of 1.70; the clean recomputation had 18,796 and 0.89. Of 932 FX cache cells, 928 had been computed before the quarantine; all voided.

The lesson became one line: **fixing the source does not invalidate its existing derivatives.** The third guard, a cache key carrying a fingerprint of the quarantine list, went into the repo on 08-26. In between there was also a self-inflicted wound (08-12): a cascade reset triggered by voiding the baseline rewrote a file that recorded human judgments (the three repairs and their reasoning) starting from an empty dictionary, and a fallback write overwrote the more complete copy on disk. It was caught because the gatekeeper checks content, not status: 18 downstream tasks all failed with "repair not yet defined" while the upstream status plainly said "done". The lesson: scope a reset by "can this be recomputed", and a fallback write must be a merge that never shrinks; a shrinking fallback is more dangerous than none.

### Seventeen lessons

This lab left a lessons file: 17 entries, each dated and priced. A few that later became rules (principle only, never the strategy that triggered it):

- Data integrity comes before any analysis (price: one whole round of repair design wasted).
- A pooled equity curve under high concurrency is not a trustworthy portfolio metric.
- On fat-tailed distributions, comparisons between subsets are almost all noise.
- Exit attribution is the cheapest diagnosis of a broken strategy: one exit recorded as a trailing take-profit had 5,733 trades and a 2.4% win rate; it was really a stop loss. A win rate over thousands of trades is not moved by 3 outliers.
- When the fee-tolerance multiple is negative, stop repairing; compute the ceiling of an exit repair before deciding whether to make it.
- "The repair had no effect" and "the repair never took effect" look identical; first prove the repair was actually applied.
- Optimising the profit factor optimises you into the benchmark: profit factor and excess return can move in opposite directions.
- "Running it reversed" does not mean inverting the strategy; it means taking the opposite position on the same trigger. This one I wrote down after misreporting it myself once.
- Removing stops manufactures a high win rate out of structure; that is not an edge.

**Why it closed**: all three strategies were ruled no edge; more importantly, the audit of the harness and the old engine before the mid-September re-cut listed 15 problems that change trade results, two of which hit this lab's numbers directly: costs charged twice, and the wrong tax rate for day trades. When the ruler itself is wrong, the "boundaries" measured with it cannot be quoted. On 09-11 the whole folder was renamed legacy and marked read-only; on 09-15 the research was re-cut into route → cell → strategy → variant, and core 0.1.0 started the same day.

**Where it bit me**: the most. The profit breakdown, concentration, flag-only source scanning, the cache fingerprint, exit attribution, "validate the ruler first": almost every data defence on the later platform comes from these 23 days.

## The three labs together

| Lab | Question | Answer | What it left |
|:--|:--|:--|:--|
| Old indicators | Is there anything in the signal | No; the strongest filter lost to buy-and-hold, the selection win was look-ahead | Random-entry control, bootstrap, "compare with buy-and-hold first" |
| Market | Do the cool ideas survive a control | All four negative; the differences were almost all beta | Oracle/causal reported apart, beta/alpha decomposition, exposure cap |
| Old boundary | Are the data and engine under the numbers right | No; the only positive was a bad quote, and the harness charged costs twice | Three data guards, exit attribution, ruler validated first, 17 lessons |

All three answers are "no". But the quality of the three "no"s differs a lot: the first is a "no" from comparing with the right benchmark, the second from building the right control, the third from measuring the ruler itself first. The later seven-gate ladder is those three kinds of "no" put in order.

## Consequences

What it bought:

- A prior list. The November synthesis report cites it to decide which directions get no new route.
- A control toolkit (random entry, bootstrap, the oracle ceiling), later moved verbatim into the core's measurement layer.
- The three data guards and gate 2, diagnosis.

What it cost:

- Almost two months without a single positive result.
- Every number from the old harness must be quoted with a note, including every one in this post.
- The plan to go through the hundred-and-seventy-odd old strategies one by one stopped after three. They were never re-verified individually; they were re-registered as routes on the new platform, and most did not make the first wave.

## Not yet verified

- Every performance number in this post (1.397, 0.828, 1.70, 0.89, 148,827, 55.1%, the z values) comes from the old harness, which charged costs twice and taxed day trades wrongly. They point to directions; the precise values would need recomputing on the new core, and I have not done that.
- The old-indicator lab's "lost to buy-and-hold" was computed on that harness. I am confident in the direction (the beta mechanism explains it); I am not confident in the size.
- The consensus-gate track of the market lab fixed its own universe function; the parts of the other three tracks that used the old function were not rerun.
- Several of the 17 lessons (pooled equity, fat-tailed subsets, for instance) are observations inside one lab and have not been confirmed on other data.

## What a senior engineer would ask

**Three labs, forty-odd days, all negative. Why not stop earlier?**
Each lab stopped at the moment its question was answered. The old-indicator lab answered "is there anything in the signal", the market lab "do the cool ideas survive", the old boundary lab "is the ruler right". They did not stop because they failed; they stopped because they were done. What failed was my expectation of a positive result.

**The false positive was a data problem. Why count it as a lesson in method?**
Because the way it was found was method: the profit breakdown, the concentration check. There will always be data problems; the question is whether your process intercepts them before a conclusion goes out. On 08-11 it did; on 08-14 it did not, and the problem came back through the cache. The second time is the real lesson.

**The old labs' numbers charged costs twice, and you still quote them?**
With the note attached. The directional conclusions (lost to buy-and-hold; the filter's improvement was all beta) do not depend on the precise cost: charging twice only makes a negative more negative. I never treat the precise values as conclusions.

**Did you do this, or did the AI?**
The questions were mine, and so were the decisions to close; the control designs, the experiment runs and the lessons files were mostly done by AI sessions. The false positive was found by an AI session breaking down the profit, not by me.

## Where the series ends

Six posts, one claim: before saying a strategy works, you must be able to say on which engine version, which data and which gate it has not yet been rejected, and the number of attempts must be undeniable.

So far, no strategy has reached the point where I would say "it works". That is not modesty; it is the state of the ledger. The three labs that were shut down are its earliest pages.
