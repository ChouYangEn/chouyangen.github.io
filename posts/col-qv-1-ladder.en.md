Scan many strategies and filters at once, and luck alone will produce a batch of winners.

That is the most basic thing about backtesting, and the easiest to forget. This series is about my personal quant research platform, but its protagonist is not any strategy; it is a validation process: the pass and fail conditions are fixed in advance, and what does not pass is cut. So far, of the 107 strategy variants registered in the ledgers, 62 stopped at the first gate, the baseline; only 1 went through all seven gates, and it is listed only as something to watch on paper.

Three things up front.

- **I do not claim that any strategy is profitable.** What this platform has produced so far is negative results that can be re-run and traced. The 1 variant that went through all seven gates means "not rejected yet", not "makes money".
- **Nothing here can be taken away and traded.** No entry or exit rules, no parameters, no instruments, and no return figures. This is not investment advice.
- **Most of the code is not written by me.** This is a personal project. I set the hypotheses, the cost assumptions and the direction, and I do the acceptance; the code, the backtests and the reports are mostly produced by several Claude Code sessions, and the core approach was also mostly proposed by AI and approved by me.

## The problem

A backtest can mislead in at least three places.

**Multiple comparisons.** Try a hundred combinations and a few will always look good on historical data.

**A filter amplifies the market, not the signal.** A higher win rate after adding a filter may only mean the filter moved the sample to periods when the market was better. That is beta (the market's overall return), not the value of the strategy itself.

**The researcher.** The biggest risk is a person changing the rules while looking at the results. Walk-forward validation (stepping forward year by year) can constrain parameters; it cannot constrain a person's repeated attempts.

## The options compared

**1. If the backtest looks good, keep going.** The fastest, and the sum of the three problems above.

**2. Walk-forward out-of-sample validation only.** Much better than the first. But what it constrains is parameters; a person who has seen the results and wants to "try one more variant" is not stopped by it.

**3. Gates as in a clinical trial, with pass and fail conditions fixed beforehand and a sealed period at the end that may be examined once only.** The standard is strict, so a narrow edge may be killed by mistake; and the process is heavy.

## The decision and why

The third.

### Seven gates

[![The validation ladder: 107 variants registered, 62 stopped at the baseline gate, 1 through all seven gates and only on watch](assets/posts/col-qv-1-ladder/ladder.en.svg)](assets/posts/col-qv-1-ladder/ladder.en.svg)

The ladder has seven gates. The ones the project records name are:

- **Registration in advance**: write down the hypothesis, the negative control and the budget before running the first number.
- **Baseline**: conditions such as expectancy after fees.
- **Diagnosis**.
- **Robustness**: the parameter plateau (does the good result appear only at one isolated parameter?), the negative control, and whether it still stands with costs multiplied by 1.5.
- **Year-by-year out of sample**.
- **A one-time sealed exam**.

What does not pass is cut, with no parameter tuning to rescue it. Where each variant stopped and why is in a machine-readable record. The numbers below are counted from those variant ledgers:

| Item | Count |
|:--|--:|
| Registered variants (5 routes, 31 strategies) | 107 |
| First failure at the baseline gate | 62 |
| Of the 18 variants ruled on, judged at the lowest level (no edge) | 17 |
| Through all seven gates | 1 |
| Times the sealed exam was used, across all routes | 1 |

### The sealed period is a receipt, not tuning data

The sealed period is a stretch of data set aside in advance and normally untouched. The rule: **one lineage may sit the exam only once.**

If every variant could sit it once, the sealed period would be used for selection, and child variants would fit to it indirectly. So attempts are counted per lineage; the token for the exam is generated only inside the exam function; and it is **marked as used first, then run**. A crash halfway still counts as used.

In addition, every act of selection is automatically added to the number of trials, which feeds the Deflated Sharpe (a Sharpe ratio that also accounts for how many things were tried). The more that is tried, the higher the bar.

### Beat random entry first

Apart from the gates, there is a set of statistical tests that every result that "looks effective" has to pass:

- Each cell is computed as excess return over the benchmark, after fees.
- Build a **random-entry control**: the same stocks, the same number of trades, the same direction, the same holding period, with only the entry time random. Apply the same filter to it. If random entry also improves under the filter, that improvement is market beta.
- Estimate confidence intervals with a block bootstrap.
- Apply a BH-FDR (false discovery rate) correction to tests in the same batch.
- First assume perfect foresight of the market's direction as an upper bound; then compare with a causal predictor that can really be built (using data up to the previous day only).

The results of these tests below are all figures from the project's research records; I did not re-run them for this post:

- Assuming perfect foresight of the market's direction, of 25 strategies only 2 still had a confidence-interval lower bound that held and beat random entry after the same filter was applied (before fees, a single draw, 148,827 backtest trades in all).
- With a predictor that can really be built, the out-of-sample accuracy is 55.1%. The upper bound is 100%. The two are far apart.
- For one class of filter conditioned on a reward-to-risk ratio, 394 cells against random entry after correction: 29 significantly better, 73 significantly worse. More got worse than got better.
- Four variants of "enter only when several indicators agree" were all significantly worse than random entry (test statistic z between −4.9 and −6.2).

## Consequences

Gains:

- "Is there an edge" became a question that can be falsified.
- A list of priors that can be cited directly: which directions are already falsified, which hold conditionally, which were never tested seriously. Checking it before starting a new topic keeps research budget away from what has already been rejected.
- The conclusion of the November summary report: no research line is confirmed to beat buy-and-hold under retail costs.

As for the 1 variant through all seven gates, the summary report places it as something to watch on paper, and gives its reasons bluntly: the returns are concentrated in a few years; the sealed exam landed barely over the line; it was not confirmed across instruments; and its edge over buy-and-hold has almost vanished in recent years. I would not trade it.

Costs:

- The standard is strict, and a narrow edge may be killed by mistake.
- The sealed period is weak evidence for low-frequency strategies, so it is only one of the pass conditions and never decides alone.
- The process is heavy. The research is run in parallel by several AI sessions with no memory, which needs another set of rules: one route is one worktree and one branch and writes only to its own folder (the same practice as [one worktree per agent](post:one-worktree-per-agent)); handover accepts only committed state files, not conversational memory. Before starting, simulated sessions walk through using the documents alone: the rehearsal completed 6 scenarios (2 more were interrupted) and found 8 classes of gaps in the documents.
- In hindsight, the first wave opened too many routes at once. Half a day of checking the premise should have come before a full budget.

## Not yet verified

- The test figures above are relayed from research records. Of them, "2 of 25" is a before-fees, single-draw result.
- There is an older headline number I no longer cite: it comes from a retired framework, and the project documents note that the framework deducted costs twice, so it has to be recomputed before being quoted.
- Some experiments that reuse old caches carry a selection bias: the shared stock-selection function once let in instruments that should have been out of scope. One experiment was re-run with its own filtered version; the others need a check against the defect list before being cited.
- 18 research lines are registered in the ledgers, and 7 are closed and merged back to the trunk (5 strategy routes, 2 tooling lines). The rest have no results to cite.
- On my own machine there is still an earlier write-up listing a few "deployable edges". They went through a single train/test split only, and they contradict the November summary. **Those do not count.**
- For the full list of the seven gates, the records I hold name only the gates above; the figure and the list follow the record, and I did not fill in the rest myself.

## What a senior engineer would ask

**Only 1 passed. Would you trade it?**
No. Passing the gates means not rejected yet.

**Almost everything failed. What is the output of this research?**
The list of priors, and a process that can reject ideas cheaply.

**Why is a random-entry control needed? Is the win rate before and after the filter not enough?**
A filter changes the market environment the sample sits in. Only by applying the same filter to random entry can the improvement be attributed to the signal or to the market.

**What did you do, and what did the AI do?**
I propose hypotheses, set cost assumptions, rule on direction, and accept the work. Audits, code, backtests and reports are mostly produced by AI sessions. So I can explain why each test is needed and how far a conclusion holds; I will not say I wrote the code line by line.

**Is this not packaging "it does not make money" as an achievement?**
If the achievement is defined as returns, then there is none. What I want is something else: when an idea comes in, to find out cheaply and reproducibly whether it stands. Every "no" keeps its record and can be re-run.

## Next

The process can stop a person; it cannot stop broken data or a broken engine. [The next episode](post:col-qv-2-autopsy) covers two things: how the only positive cell at the time was traced to a mis-wired quote series, and how the new backtest core was shown, bit for bit, not to have been broken in the move.
