Scan many strategies and filters at once, and luck alone will produce a batch of winners.

That is the most basic thing about backtesting, and the easiest to forget. This series is about my personal quant research platform, but its protagonist is not any strategy; it is a validation process: the pass and fail conditions are fixed in advance, and what does not pass is cut. So far, of the 107 strategy variants registered in the ledgers, 62 stopped at the first gate, the baseline; only 1 went through all seven gates, and it is listed only as something to watch on paper.

Three things up front.

- **I do not claim that any strategy is profitable.** What this platform has produced so far is negative results that can be re-run and traced. The 1 variant that went through all seven gates means "not rejected yet", not "makes money".
- **Nothing here can be taken away and traded.** No entry or exit rules, no parameters, no instruments, and no return figures. This is not investment advice.
- **Most of the code is not written by me.** This is a personal project. I set the hypotheses, the cost assumptions and the direction, and I do the acceptance; the code, the backtests and the reports are mostly produced by several Claude Code sessions, and the core approach was also mostly proposed by AI and approved by me.

This post is about the research contract fixed in mid September 2026; the variant statistics quoted in it were computed from the ledgers when the routes closed in November. Writing it up happened in December.

## The problem

A backtest can mislead in at least three places.

**Multiple comparisons.** Try a hundred combinations and a few will always look good on historical data.

**A filter amplifies the market, not the signal.** A higher win rate after adding a filter may only mean the filter moved the sample to periods when the market was better. That is beta (the market's overall return), not the value of the strategy itself.

**The researcher.** The biggest risk is a person changing the rules while looking at the results. Walk-forward validation (stepping forward year by year) can constrain parameters; it cannot constrain a person's repeated attempts.

There is one more condition particular to this project: the research is not done by me sitting at a computer, but by several AI sessions with no memory, working in parallel. A person is tempted by results; a session with no memory is more so, because it cannot see what it already tried last time. So the rules cannot live in anyone's head. They have to live in files, and a program has to be able to check them.

## The options compared

**1. If the backtest looks good, keep going.** The fastest, and the sum of the three problems above.

**2. Walk-forward out-of-sample validation only.** Much better than the first. But what it constrains is parameters; a person who has seen the results and wants to "try one more variant" is not stopped by it.

**3. Gates as in a clinical trial, with pass and fail conditions fixed beforehand and a sealed period at the end that may be examined once only.** The standard is strict, so a narrow edge may be killed by mistake; and the process is heavy.

The usual practice is the first or the second, plus "researcher discipline". I chose the third, because discipline is not something a program can check.

## The decision and why

### Seven gates, each with its passing condition fixed in advance

[![The seven-stage validation ladder: from stage 0 registration to stage 6 verdict, one line of criteria per stage, and where each of the 107 variants stopped](assets/posts/col-qv-1-ladder/ink-ladder.en.svg)](assets/posts/col-qv-1-ladder/ink-ladder.en.svg)

The ladder runs from 0 to 6, seven gates in all, and the conditions for each are written in the research contract before anything runs. A summary of the conditions follows (the numbers are thresholds, not strategy content):

- **0 Registration**: write down the hypothesis, the negative control (a control version that ought to fail) and the variant budget, and only then run the first number.
- **1 Baseline**: expectancy after real costs must be positive, and must beat the benchmark (buy-and-hold or cash). Trade-based strategies also need enough trades spread over enough years, otherwise the statistics that follow mean nothing.
- **2 Diagnosis**: remove the single largest contributing instrument, or the best 1% of trading days, and the result must still be positive. This gate is aimed squarely at "returns concentrated in a few trades"; the next post is about the first case where it did its job.
- **3 Robustness**: five sub-conditions, all required. Split the universe in half: both halves must have the same sign and the weaker half must keep most of the edge; the dose must be monotone (a stricter condition cannot make the effect jump around); move the core parameter a quarter either way and most points in the neighbourhood must still hold; the negative control must actually fail; costs times 1.5 must still be positive.
- **4 Full-history out-of-sample**: after walk-forward, most years positive, no significant downward slope in year-by-year Sharpe, the most recent years positive; the Deflated Sharpe over its threshold; PBO (probability of backtest overfitting) when there are enough variants.
- **5 Sealed exam**: one examination on a stretch of data sealed in advance and untouched during research; the result may not fall below the 10th percentile of the research-period bootstrap distribution.
- **6 Verdict**: L0 no edge, L1 barely alive, L2 paper watch, L3 small size. Only a claim of L1 or above needs gates 4 and 5; a variant that stopped early goes straight to gate 6 as L0.

The order is not arbitrary. Cheap first: the baseline alone cuts six in ten, and nothing expensive needs to run for them. Expensive later: walk-forward recomputes the whole history many times. Irreversible last: the sealed exam is spent once used.

What fails is cut; no parameter is tuned to rescue it. To repair, open a new variant, state which defect it repairs, and walk from gate 1 again. Each strategy's variant budget is capped (at most 8 repairs and 6 changes of scope), and four variants in a row without improvement means stop.

The numbers below are computed from the variant ledgers of the 5 market routes:

| Item | Count |
|:--|--:|
| Variants registered (5 routes, 31 strategies) | 107 |
| First failure at gate 1, baseline | 62 |
| First failure at gate 2 diagnosis / gate 3 robustness / gate 4 full-history OOS | 11 / 13 / 1 |
| Variants reaching gate 6, of which ruled L0 (no edge) | 18, of which 17 |
| Sealed exams used across all routes | 1 |
| Passed every gate from 0 to 6 | 1 (verdict L1) |

### Every selection counts as a trial

Every run that is used to make a choice is recorded as one trial in that strategy's ledger, and the program records it; nobody fills it in. The Deflated Sharpe uses the effective count (highly correlated trials are merged first): the more you try, the higher the bar. The rule is spelled out: every baseline-gate run of every variant counts, including the "just a quick look" kind; only two things do not count: the neighbourhood scan of the robustness gate itself (unless one of its points is adopted afterwards), and a rerun of an unchanged spec because the core was upgraded.

The point is to give "let's run one more variant" a price. It does not stop anyone from trying; it makes the number of tries impossible to deny.

### The sealed period is a receipt, not tuning data

The sealed period is data set aside in advance and not touched during research: everything from a fixed date onward is sealed for good, and the boundary does not move with the research. The contract puts it plainly: the sealed period is a receipt, not a research split.

It has one rule: **one lineage, one exam.** Three mechanisms hold it:

1. **One exam per lineage.** Examined lineages are recorded in the ledger. A child variant is the same lineage and cannot sit again. If every variant could sit once, the sealed period would become a selection tool, and child variants would fit it indirectly.
2. **The exam token can only be minted inside the exam function.** To sit, first freeze the variant (its spec hash is locked), then call the exam function; the token it returns is good for that one run. Research code has no other path to the sealed data.
3. **Mark as used first, then run.** The first thing the function does is write "this lineage has sat" into the ledger; only then does it compute. A crash halfway still counts as spent. This order is deliberately backwards: the obvious design runs first and records afterwards, but then one "accidental" crash buys a second exam.

None of this relies on anyone remembering. I know of no off-the-shelf backtesting framework that makes "once only" a restriction at the program level; most treat the holdout as a split that can be called as often as you like.

### Beat random entry first

Beyond the gates, there is a set of statistical tests every "looks like it works" result must pass:

- Each cell is excess return after fees, relative to the benchmark.
- Build a **random-entry control**: same stocks, same number of trades, same direction, same holding period, only the entry time is random (at least 500 resamples). Apply the same filter to it. If random entry also improves under the filter, the improvement is market beta.
- Confidence intervals by block bootstrap.
- BH-FDR (false discovery rate) correction across a batch of tests.
- First assume perfect foresight of market direction, as an upper bound; then compare against a causal predictor that can actually be built (using only data up to the previous day).

These tests have run in two eras, and the numbers are kept apart.

**August 2026, the old labs (market-direction experiments).** This batch is gross of fees and computed on the old harness of the time, so it indicates direction and cannot be quoted as precise values:

- Assuming perfect foresight of market direction, only 2 of 25 strategies kept a confidence-interval lower bound above random entry under the same filter (148,827 backtest trades, a single draw).
- Switching to a causal predictor that can actually be built, out-of-sample accuracy was 55.1%. The upper bound is 100%. They are far apart.
- Four "enter only when several indicators agree" schemes were all significantly worse than random entry (test statistic z between −4.9 and −6.2).

**November 2026, the new core (risk and position-sizing tooling line).** After fees, on the new core:

- One class of filter conditioned on reward-to-risk, 394 cells against random entry after BH correction: 29 significantly better, 73 significantly worse. More got worse than better. The route's conclusion also says something I find important: this does not mean that class of filter is "ineffective"; it means it is unfavourable overall across these 394 cells, and the cells where it helps are listed in the ledger.

## Consequences

What it bought:

- "Is there an edge" became a falsifiable question.
- A prior list that can be cited directly: which directions are falsified, which hold conditionally, which were never seriously tested. Every new topic checks it before starting, so research budget is not spent where the answer is already no.
- The conclusion of the November synthesis report: no research line is confirmed to beat buy-and-hold at retail costs.

The 1 variant that went through all seven gates is positioned by the synthesis report as a paper-watch candidate, for stated reasons: returns concentrated in a few years; the sealed exam landed just over the line; no cross-instrument confirmation; and its edge over buy-and-hold has almost vanished in recent years. I will not trade it.

What it cost:

- The standard is strict, and a narrow edge may be killed by mistake.
- The sealed period is weak evidence for low-frequency strategies, so it is only one of the passing conditions and never decides alone.
- The process is heavy. The research is run in parallel by several AI sessions with no memory, which needs a second set of rules: one route is one worktree and one branch, writing only its own folder (the same practice as [one worktree per agent](post:one-worktree-per-agent)); handover recognises only committed state files, never conversation memory. That rule set is big enough to get [its own post on the research ledger](post:col-qv-3-research-ledger).
- Before work began, simulated sessions walked the documents alone. The rehearsal ran 6 scenarios, each listing 16 to 20 friction points where "a reader gets stuck here" (107 in total) and 5 to 9 files it "wanted to read but the rules forbid" (39 in total). That round fixed documents, not code.
- In hindsight, the first wave of routes opened at once was too wide. A half-day premise check should have come before the full budget.

### What the 18 routes are

I said "5 routes" above, but 18 route folders are registered in the ledger. A route code is a letter plus a number: the letter is the market type (A intraday, B swing, C fixed leverage, D high leverage, plus a fifth category with two routes that I do not write about here), the number is only a serial, and direction and market are stated in each route's outline; the two routes starting with N are tooling lines (an owner toolkit, and risk and position sizing). Of the 18 folders, 7 were run to the end, closed and merged back to the trunk: 5 strategy routes (in categories B, C and D) and 2 tooling lines. The other 11 have only a registration or an outline, and one is explicitly marked as paused pending data. So "107 variants" is the figure for 5 routes, not 18.

## Not yet verified

- The August 2026 test numbers (2 of 25, 55.1%, z −4.9 to −6.2) are gross of fees and from the old harness; I have not rerun them on the new core. They tell me the direction, not the precise values.
- There is an old headline number I no longer quote: it comes from the retired old framework, and the project documents note that the framework double-charged costs, so it must be recomputed before use.
- Some experiments that reused old caches carry a selection bias: a shared universe function once let in instruments that should not have been in scope. One experiment has been rerun with its own filtered version; the others must be checked against the defect list before being quoted.
- There is an older explanatory document on my machine listing several "deployable edges". They were only ever tested with a single train/test split, and contradict the November synthesis. **Those do not count.**

## What a senior engineer would ask

**Only 1 passed. Will you trade it?**
No. Passing the gates means not rejected yet.

**Almost everything failed. What did this research produce?**
That prior list, and a process that rejects ideas cheaply.

**Why a random-entry control? Why not compare win rates before and after the filter?**
A filter changes the market regime the sample sits in. Only by applying the same filter to random entry can you tell whether the improvement came from the signal or from the market.

**Why mark the sealed exam as used before running it? Isn't the other order more natural?**
The other way round, one crash is one free retake. This order makes "accidents" worthless.

**Did you invent these gates?**
Not their components: the Deflated Sharpe, PBO, walk-forward and a sealed holdout are all in the literature (checked afterwards: the Bailey and López de Prado line of work). What I did was arrange them into one ordered line with thresholds a program can check, and add the self-cheating guards: one exam per lineage, marked used first. That part I have not seen in an existing framework.

**What did you do, and what did the AI do?**
I proposed hypotheses, set the cost assumptions, made the directional rulings, and did the acceptance. The audits, code, backtests and reports were mostly produced by AI sessions. So I can explain why each test is needed and how far each conclusion carries; I will not say I wrote the code line by line.

**Isn't this just packaging "doesn't make money" as a result?**
If a result is defined as a return, then it has none. I wanted something else: when an idea comes in, can I find out cheaply and reproducibly whether it stands. Every "no" keeps its record and can be rerun.

## Next

The process holds people; it does not hold broken data or a broken engine. [The next post](post:col-qv-2-autopsy) covers two things: how the only positive cell at the time was traced to a mis-wired quote series, and how the new backtest core proved, bit for bit, that nothing was broken in the move.
