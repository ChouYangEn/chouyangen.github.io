Scan many strategies at once and luck alone produces a batch of winners. My ledger registers 107 strategy variants; 62 failed at the first gate, the baseline, and only 1 went through all seven. Its verdict is "barely alive": not yet rejected, which is not the same as making money.

This post is about that seven-gate validation ladder: the pass condition of every gate is fixed before the run, what fails is cut, every act of selection is counted as a trial automatically, and the final sealed stretch of data may be examined once.

Background for anyone new here. This is my own personal quant research platform; its protagonist is a process for rejecting ideas; strategy rules, parameters, instruments and returns are never written here. A variant is one fix or one change of scope of a strategy, each with its own spec. Division of labour: the hypotheses, cost assumptions, directional rulings and acceptance are mine; the code, backtests and reports were mostly produced by several Claude Code sessions (AI conversation instances with no memory), and most of the core's methods were proposed by AI and approved by me. The research contract was fixed in mid-September 2026; the variant counts were computed from the ledgers at the November close.

## The problem

A backtest misleads in at least three places. Multiple comparisons: try a hundred combinations and a few look good on history. A filter amplifying the market: a higher hit rate after a filter may only mean the sample was moved into periods when the market did well, which is beta (overall market return) and has nothing to do with the strategy. The researcher: a person changing rules while looking at results; walk-forward (validating forward year by year) constrains parameters, not repeated attempts.

This project adds one condition: the research is run by several AI sessions with no memory, working in parallel. A session cannot see what it tried last time, so it is more easily tempted by results than a person. The rules therefore cannot live in anyone's head; they have to live in files a program can check.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| If the backtest looks good, keep going | Fastest; all three problems taken as they are |
| Walk-forward out-of-sample validation only | Constrains parameters; does not stop a person who has seen results from trying one more variant |
| Gates like a clinical trial, pass and fail fixed beforehand, a sealed period at the end that may be examined once | Strict; a narrow edge may be killed by mistake; the process is heavy |

The usual choice is the first or second plus "researcher discipline". I took the third, because discipline cannot be checked by a program.

Mine: the order and thresholds of the seven gates, the variant budget, "every selection counts as a trial", and the three mechanisms that make the sealed exam one-shot. From the literature: Deflated Sharpe, PBO, walk-forward and a sealed holdout all come from the Bailey and López de Prado line of work; what I did was arrange them into one sequence with thresholds a program can check. By AI: drafting the contract, the audits, the code, the backtests and the reports.

## What I did

### Seven gates, thresholds fixed first

[![The seven-stage validation ladder: from stage 0 registration to stage 6 verdict, one line of criteria per stage, and where each of the 107 variants stopped](assets/posts/col-qv-1-ladder/ink-ladder.en.svg)](assets/posts/col-qv-1-ladder/ink-ladder.en.svg)

The ladder runs from 0 to 6, and each gate's conditions are in the research contract before the run starts. A summary follows; the numbers are all thresholds, with no strategy content:

- **0 Registration**: write the hypothesis, a negative control (a version that should fail) and the variant budget before the first number is run.
- **1 Baseline**: positive expectancy after real costs, and better than the benchmark (buy-and-hold or cash); trade-based strategies also need enough trades spread over enough years.
- **2 Diagnostics**: remove the single largest contributing instrument, or the best 1% of trading days, and the result must stay positive. This gate stops returns propped up by a few trades, and comes from the case in [the false-positive autopsy post](post:col-qv-2-autopsy): the only positive result of the time was carried by 3 trades.
- **3 Robustness**: five sub-conditions, all required. Split the universe (the set of instruments under study) in half, both halves same sign and the weaker half keeps most of the edge; dose monotonic (a stricter condition must not make the effect jump around); shift the core parameter a quarter each way and most of the neighbourhood holds; the negative control actually fails; costs times 1.5 still positive.
- **4 Full-history out-of-sample**: after walk-forward, most years positive, no significant downward slope in year-by-year Sharpe (return divided by volatility), recent years positive; Deflated Sharpe (Sharpe corrected downward for the number of attempts) over threshold; PBO (probability of backtest overfitting) when there are enough variants.
- **5 Sealed exam**: one exam on data sealed in advance and untouched during research; the result may not fall below the 10th percentile of the research-period bootstrap (resampled) distribution.
- **6 Verdict**: L0 no edge, L1 barely alive, L2 may go to paper trading, L3 small position. Gates 4 and 5 are only walked to claim L1 or above; a variant that failed earlier may be sent straight to gate 6 as L0. After the verdict there is paper trading outside the research ("after" in the figure).

The order follows cost: cheap first, the baseline alone cuts sixty percent; expensive later, walk-forward recomputes the whole history many times; irreversible last, the sealed exam is gone once used.

What fails is cut, and parameters are not tuned to rescue it. To fix something, open a new variant, state which defect it fixes, and start again from gate 1. Each strategy's variant budget is capped (at most 8 fixes, at most 6 scope changes), and four variants in a row without progress end it.

### Every selection counts as a trial

Every run used to make a choice is recorded as a trial in that strategy's ledger, written by the program, not filled in by a person. The Deflated Sharpe uses the effective trial count (highly correlated trials merged first), so the more you try, the higher the bar. Every baseline-gate run of every variant counts, including a "quick look".

It does not stop anyone from trying, but the number of tries can no longer be denied.

### The sealed period is examined once

The sealed period is all data from a fixed date onward, sealed for good and never moved later as research progresses. The contract positions it as the receipt used to check the answer at the end, never for research; examine it twice and it becomes data for picking winners, no longer an unseen exam. There is one rule, one exam per lineage (a variant and the child variants fixed from it), held by three mechanisms:

1. **One lineage, one exam.** Examined lineages are recorded in the ledger; a child variant belongs to the same lineage and cannot sit again. If every variant could sit once, the sealed period would be used for selection.
2. **The exam token can only be minted inside the exam function.** To sit, freeze the variant first (its spec hash is locked), then call the function; the token it returns is valid for that one call. No other path in the research code reaches the sealed data.
3. **Mark as used, then run.** The function writes "this lineage has been examined" to the ledger first and computes afterwards; a crash halfway still counts as used. The usual order is run first and record after, but then one "accidental" crash buys a second exam.

### Beat random entry first

Beyond the gates, every result that "looks effective" has to pass a set of statistical tests. Each cell (one market times one bar timeframe) is after-cost excess return over the benchmark. A random-entry control is built: same stocks, trade count, direction and holding period, only the entry time is random, resampled at least 500 times, with the same filter applied; if random entry also improves under the filter, the improvement is market beta. Confidence intervals come from a block bootstrap (history cut into contiguous blocks and resampled), and the same batch of tests gets a BH-FDR correction (controlling the share of false "significant" findings across many tests).

## How far it is verified

The variant counts come from the ledgers of 5 market routes. Each variant is counted once, by the gate where it first failed:

| Item | Count |
|:--|--:|
| First failure at gate 1, baseline | 62 |
| First failure at gate 2 diagnostics / 3 robustness / 4 full-history | 11 / 13 / 1 |
| No failure on record | 20 |
| Total: variants registered (5 routes, 31 strategies) | 107 |

Of the 20 with no failure on record, 6 were registered but had not run gate 1 (the figure shows 107 registered, 101 run at gate 1), 1 passed every gate from 0 to 6, and the other 13 passed the gates they ran and had not gone further. Reaching gate 6 is a different count: 18, of which 17 failed earlier and were sent to be ruled L0 (already among the 62+11+13+1=87 with a failure on record), and 1 is the one that went all the way. The sealed exam was used once across all routes. The ledger holds 18 route folders; of the 7 that ran and merged back, 5 are strategy routes, and 107 is the number for those 5.

One example of the tests run on the new core: a class of filters, 394 cells against random entry with BH correction, 29 cells significantly better and 73 significantly worse; the route concluded it is unfavourable overall across these cells, and the favourable cells are listed in the ledger.

The 1 variant that went through all seven gates was ruled L1 (barely alive), not L2. The summary report lists it as a paper-watch candidate and states its weaknesses: returns concentrated in a few years, a sealed exam that barely cleared the line, no cross-instrument confirmation, and an edge over buy-and-hold that has almost vanished in recent years. It could pass gates 2 and 4 because gate 2 removes the largest instrument and the best 1% of trading days, and gate 4 only asks for most years positive; returns concentrated in a few years is a kind of concentration the ladder does not stop. The November summary concludes that no research line is confirmed to beat buy-and-hold under retail costs.

Not verified:

- The test figures from the old labs were pre-cost, on the old harness (the code that ran backtests and statistics back then); I did not rerun them on the new core and read them as direction only. They are in [the post on the three labs that were shut down](post:col-qv-8-old-lab-negatives).
- One old headline number I no longer quote: it comes from a retired framework that deducted costs twice.
- An earlier document on my machine lists a few "deployable edges" from single train/test splits. Those do not count.

## Costs and what is not done

- Strict standards; a narrow edge may be killed by mistake.
- The sealed period is weak evidence for low-frequency strategies, so it is one pass condition among several, never the sole judge.
- A heavy process: the research runs in several memoryless AI sessions in parallel, which needs a separate set of worktree and handover rules (the same approach as [one worktree per agent](post:one-worktree-per-agent)), written up in [the post on how memoryless researchers keep a ledger](post:col-qv-3-research-ledger).
- In hindsight, the first wave opened too many routes at once; a half-day premise check should have come before a full budget.
- The output of this research is a list of priors and a process that rejects ideas cheaply; there is no return figure to report.

## Next

A process can hold people back; it cannot hold back broken data or a broken engine. [The post on the false-positive autopsy and the new backtest core](post:col-qv-2-autopsy) traces the only positive cell of the time to a mis-spliced quote series, and shows how the new backtest core proved it had not broken anything by comparing bit for bit. The false-positive part happened before the ladder was set.
