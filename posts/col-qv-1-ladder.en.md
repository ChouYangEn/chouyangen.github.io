Scan many strategies and filters at once and luck alone produces a batch of winners. My ledger registers 107 strategy variants; 62 stopped at the first gate, the baseline, and only 1 went through all seven gates, and that one is listed as a paper-watch candidate only.

This post is about that seven-gate validation ladder: the pass condition of every gate is fixed before the run, what fails is cut, every act of selection is counted as a trial automatically, and the final sealed stretch of data may be examined once.

Background for anyone new here. This is my own personal quant research platform; its protagonist is not any strategy but a process for rejecting ideas. I claim no strategy is profitable; rules, parameters, instruments and returns are never written here. The 1 variant that passed all seven gates means "not yet rejected", not "will make money". The research is not done by me alone: the hypotheses, cost assumptions, directional rulings and acceptance are mine; the code, backtests and reports were mostly produced by several Claude Code sessions, and most of the core's methods were proposed by AI and approved by me. The research contract was fixed in mid-September 2026; the variant counts were computed from the ledgers at the November close.

## The problem

A backtest misleads in at least three places. Multiple comparisons: try a hundred combinations and a few look good on history. A filter amplifying the market: a higher hit rate after a filter may only mean the sample was moved into periods when the market did well, which is beta (overall market return), not the strategy's value. The researcher: a person changing rules while looking at results; walk-forward (validating forward year by year) constrains parameters, not repeated attempts.

This project adds one condition: the research is run by several AI sessions with no memory, working in parallel. A session cannot see what it tried last time, so it is more easily tempted by results than a person. The rules therefore cannot live in anyone's head; they have to live in files a program can check.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| If the backtest looks good, keep going | Fastest; all three problems taken as they are |
| Walk-forward out-of-sample validation only | Constrains parameters; does not stop a person who has seen results from trying one more variant |
| Gates like a clinical trial, pass and fail fixed beforehand, a sealed period at the end that may be examined once | Strict; a narrow edge may be killed by mistake; the process is heavy |

The usual choice is the first or second plus "researcher discipline". I took the third, because discipline is not something a program can check.

Mine: the order and thresholds of the seven gates, the variant budget, "every selection counts as a trial", and the three mechanisms that make the sealed exam one-shot. From the literature: Deflated Sharpe, PBO, walk-forward and a sealed holdout all come from the Bailey and López de Prado line of work; what I did was arrange them into one sequence with thresholds a program can check. By AI: drafting the contract, the audits, the code, the backtests and the reports.

## What I did

### Seven gates, thresholds fixed first

[![The seven-stage validation ladder: from stage 0 registration to stage 6 verdict, one line of criteria per stage, and where each of the 107 variants stopped](assets/posts/col-qv-1-ladder/ink-ladder.en.svg)](assets/posts/col-qv-1-ladder/ink-ladder.en.svg)

The ladder runs from 0 to 6, and each gate's conditions are in the research contract before the run starts. A summary follows; the numbers are thresholds, not strategy content:

- **0 Registration**: write the hypothesis, a negative control (a version that should fail) and the variant budget before the first number is run.
- **1 Baseline**: positive expectancy after real costs, and better than the benchmark (buy-and-hold or cash); trade-based strategies also need enough trades spread over enough years.
- **2 Diagnostics**: remove the single largest contributing instrument, or the best 1% of trading days, and the result must stay positive. This gate targets returns concentrated in a few trades; the next post covers the first case where it mattered.
- **3 Robustness**: five sub-conditions, all required. Split the universe in half, both halves same sign and the weaker half keeps most of the edge; dose monotonic (a stricter condition must not make the effect jump around); shift the core parameter a quarter each way and most of the neighbourhood holds; the negative control actually fails; costs times 1.5 still positive.
- **4 Full-history out-of-sample**: after walk-forward, most years positive, no significant downward slope in year-by-year Sharpe, recent years positive; Deflated Sharpe over threshold; PBO (probability of backtest overfitting) when there are enough variants.
- **5 Sealed exam**: one exam on data sealed in advance and untouched during research; the result may not fall below the 10th percentile of the research-period bootstrap distribution.
- **6 Verdict**: L0 no edge, L1 barely alive, L2 paper watch, L3 small position. Gates 4 and 5 are only walked to claim L1 or above; early-stopped variants go straight to gate 6 as L0.

The order follows cost: cheap first, the baseline alone cuts sixty percent; expensive later, walk-forward recomputes the whole history many times; irreversible last, the sealed exam is gone once used.

What fails is cut, and parameters are not tuned to rescue it. To fix something, open a new variant, state which defect it fixes, and start again from gate 1. Each strategy's variant budget is capped (at most 8 fixes, at most 6 scope changes), and four variants in a row without progress end it.

### Every selection counts as a trial

Every run used to make a choice is recorded as a trial in that strategy's ledger, written by the program, not filled in by a person. The Deflated Sharpe uses the effective trial count (highly correlated trials merged first), so the more you try, the higher the bar. Every baseline-gate run of every variant counts, including a "quick look"; the only exclusions are the robustness neighbourhood scan itself (unless one of its points is later adopted) and a rerun of an unchanged spec after a core upgrade.

The rule makes "run one more variant and see" an action with a cost. It does not stop anyone from trying; it makes the number of tries impossible to deny.

### The sealed period is examined once

The sealed period is all data from a fixed date onward, sealed for good and never moved later as research progresses. The contract is explicit: it is a receipt, not a research split. There is one rule, one exam per lineage, held by three mechanisms:

1. **One lineage, one exam.** Examined lineages are recorded in the ledger; a child variant belongs to the same lineage and cannot sit again. If every variant could sit once, the sealed period would be used for selection.
2. **The exam token can only be minted inside the exam function.** To sit, freeze the variant first (its spec hash is locked), then call the function; the token it returns is valid for that one call. No other path in the research code reaches the sealed data.
3. **Mark as used, then run.** The function writes "this lineage has been examined" to the ledger first and computes afterwards; a crash halfway still counts as used. The usual order is run first and record after, but then one "accidental" crash buys a second exam.

I know of no off-the-shelf backtest framework that makes "examine once" a program-level constraint; most treat the holdout as a split that can be called repeatedly.

### Beat random entry first

Beyond the gates, every result that "looks effective" has to pass a set of statistical tests. Each cell is after-cost excess return over the benchmark. A random-entry control is built: same stocks, trade count, direction and holding period, only the entry time is random, resampled at least 500 times, with the same filter applied; if random entry also improves under the filter, the improvement is market beta. Confidence intervals come from a block bootstrap, and the same batch of tests gets a BH-FDR (false discovery rate) correction.

## How far it is verified

The variant counts come from the ledgers of 5 market routes:

| Item | Count |
|:--|--:|
| Variants registered (5 routes, 31 strategies) | 107 |
| First failure at gate 1, baseline | 62 |
| First failure at gate 2 diagnostics / 3 robustness / 4 full-history | 11 / 13 / 1 |
| Variants reaching gate 6, of which ruled L0 (no edge) | 18, of which 17 |
| Sealed exams used across all routes | 1 |
| Passed every gate from 0 to 6 | 1 (ruled L1) |

The ledger holds 18 route folders; 7 ran, closed and merged back to trunk: 5 strategy routes plus 2 tooling lines. The other 11 have only a registration or an outline. So 107 is the number for 5 routes.

One example of the tests run on the new core: in November, a class of filters conditioned on risk-reward, 394 cells against random entry with BH correction, 29 cells significantly better and 73 significantly worse. The route's conclusion states that this does not make the filter class "ineffective", only unfavourable overall across these 394 cells; the favourable cells are listed in the ledger.

The 1 variant that passed all seven gates is placed by the summary report on paper watch: returns concentrated in a few years, a sealed exam that barely cleared the line, no cross-instrument confirmation, and an edge over buy-and-hold that has almost vanished in recent years. The November summary concludes that no research line is confirmed to beat buy-and-hold under retail costs.

Not verified:

- The test figures from the old labs in August of the same year were pre-cost, on the old harness; I did not rerun them on the new core and read them as direction only. They are in the [negative-results post](post:col-qv-8-old-lab-negatives).
- One old headline number I no longer quote: it comes from a retired framework whose documentation notes that costs were deducted twice.
- Some experiments that reused old caches carry a selection bias: the shared stock-picking function once included instruments outside the intended scope, and only one experiment was rerun with its own filtered version.
- An earlier document on my machine lists a few "deployable edges" from single train/test splits, the opposite of the November summary. Those do not count.

## Costs and what is not done

- Strict standards; a narrow edge may be killed by mistake.
- The sealed period is weak evidence for low-frequency strategies, so it is one pass condition among several, never the sole judge.
- A heavy process: the research runs in several memoryless AI sessions in parallel, which needs a separate set of worktree and handover rules (the same approach as [one worktree per agent](post:one-worktree-per-agent)), written up in the [research-ledger post](post:col-qv-3-research-ledger).
- Before the start, simulated sessions walked 6 scenarios from the documents alone and listed 107 friction points ("the reader gets stuck here") and 39 files they wanted to read but were not allowed to; that round fixed documents.
- In hindsight, the first wave opened too many routes at once; a half-day premise check should have come before a full budget.
- The output of this research is a list of priors and a process that rejects ideas cheaply, not a return figure.

## Next

A process can hold people back; it cannot hold back broken data or a broken engine. The [next post](post:col-qv-2-autopsy) traces the only positive cell of the time to a mis-spliced quote series, and shows how the new backtest core proved it had not broken anything by comparing bit for bit.
