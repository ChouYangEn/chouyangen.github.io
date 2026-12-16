The last post's conclusion was blunt: the good results of common technical strategies came mostly from the market. Knowing that, I had two options. One was to keep searching: more complex indicators, more filters, finer parameters; sooner or later something would look good on history. The other was to stop and think first: **how do I make sure the next good-looking number is not lying to me?**

I chose the second. This post covers the rules and statistics that remained after several labs rejected round after round of ideas between July and November 2026. They are not strategies. They are the checks any idea of mine now has to pass before I take it seriously.

No strategy rules, parameters or instruments appear here; every number is an aggregate.

## An experience that changed how I worked

In mid-July I opened a lab with a plain goal: find genuinely tradable edges across Taiwan stocks, currencies and crypto, for both swing trading and day trading, with the benchmark "if it cannot beat buy-and-hold of the Taiwan 50 ETF, it is not worth trading".

Within a few days the lab produced a report listing several "validated, deployable" edges, some with striking annual returns. I was excited, and started planning which accounts to open and how to automate orders.

Looking back, each of those conclusions had been through only one train/test split: find the rule on an earlier stretch of data, confirm it once on a later stretch.

That sounds reasonable, but it has a hole: if I try a hundred rules, some will happen to look good on the test stretch too. Once the test stretch has been used to choose even once, it is no longer unseen data.

That list was not accepted as evidence under the stricter process that came later. It taught me that the problem was not how hard I searched; it was that **the way I evaluated was itself manufacturing winners**. From then on I spent more time on how to evaluate than on finding strategies.

## How the rules were put together

Between July and early September I opened several labs one after another: one searching for edges across markets, one moving daily-bar strategies to minute bars, one asking why technical indicators work at some times and not others, one testing "cool-sounding" approaches (calling the market's direction, multi-indicator consensus, doubling down, hedging), and one trying to find where each old strategy's edge stopped.

Nearly all ended with negative results.

On 11 September, before the next round of research, I did a full consolidation: read every lab's conclusions and condense them into a set of "generalisations that can be cited directly".

I deliberately made this laborious. Several AI sessions first read the source files separately and extracted 82 candidate conclusions; other sessions then did nothing but look for errors, checking every number back against the source files, 131 numbers and 51 cost calculations in all, downgrading whatever failed.

In the end only conclusions reproduced independently by at least two labs became generalisations.

Why so laborious? Because the labs' conclusions changed as later checks came in.

The lab studying technical indicators later added two "major update" sections at the top of its summary, reclassifying what had been its strongest result as unable to beat the market. Had the next round simply quoted the original "most promising", the mistake would have propagated. Whether a conclusion can be cited depends on whether its numbers still stand when traced back to the source.

Most of the rules below come from that consolidation; some were added later in the validation process. I group them in four.

## Group one: first ask "compared with what?"

**1. Compare with buy-and-hold, and with the same thing.** Going long an instrument, compare with simply holding that instrument; going short, compare with holding cash.

One lab once got this wrong: it used the Taiwan market ETF as the benchmark for crypto strategies, and most long crypto combinations showed a "win" that was only crypto rising more than Taiwan stocks.

**2. Beat random entry first.** Build a control: same instrument, same number of trades, same direction, same holding period, only the entry times random, resampled at least 500 times.

If random entry does just as well, the strategy's good result came from the market. I later applied this control to every result that "looked like it worked".

**3. First assume you can see the future, and see how high the ceiling is.** Some ideas need a step that calls the market's direction. Instead of building a predictor first, assume the prediction is perfect and see how good the strategy can possibly get. Many ideas are not good enough even with perfect foresight, so there is no need to go further.

## Group two: costs and frequency

**4. Costs are set by how often you trade.** The same logic on shorter bars trades more and loses more to costs.

The labs compiled a set of numbers: on 1-minute bars only about 3% of combinations made money at all; on 1-hour bars about 12%; on daily bars nearly 60%. The cliff is caused by trading too much, not by bars being too fine, so approaches that trade rarely on fine bars are not necessarily subject to it.

**5. The less you trade, the easier it is to beat holding.** The same rules on weekly bars beat holding noticeably more often than on daily bars, again because they trade an order of magnitude less. But lowering the frequency cannot rescue a rule with no edge: lowering costs only lets a slight edge surface; it cannot turn no edge into one.

## Group three: when the numbers look good, doubt them first

**6. A high win rate is often a warning sign.** As the last post showed, a filter that pushed the win rate near 60% actually earned about 9% a year less.

High win rates commonly come from two places: picking very calm stocks that barely move, or removing the stop-loss so that many small wins come with an occasional big loss that simply has not happened yet.

**7. Choosing parameters by past performance often reverses in the future.** One lab test found that the parameter form ranked first in the training period fell to seventh in validation; filtering by "made money in training" actually lowered the validation-period annual return.

The only choices that held up across periods were structural ones (such as which kind of exit to use), not any particular number.

**8. Returns live in the right tail.** A strategy's average return is often held up by a few big winners. Two consequences: remove the best few trades and the result may flip; and on a distribution like that, comparisons of the form "this subset is better than that one" are mostly noise.

**9. Timing's value is lower drawdown, not higher return.** Adding "go to cash when the market is weak" shrinks drawdowns and shrinks returns with them. Useful if the goal is sleeping at night, useless if the goal is earning more.

**10. Leverage only amplifies what is already there.** A strategy with a real edge can trade a little leverage for more return; a strategy without one just loses faster. And leverage has a ceiling: if the worst day in history fell a little over 8%, anything above eleven or twelve times leverage goes to zero that day.

## Group four: doubt the data and the ruler first

**11. Data integrity comes before any analysis.** The labs found over six hundred days in the Taiwan adjusted price data (prices adjusted for dividends) with single-day moves beyond 15%, impossible under Taiwan's 10% daily limit; they were dividend-adjustment errors. Before cleaning, the market ETF's historical return was computed as only about a quarter of the true figure.

Another time, the only result that looked profitable turned out to rest on a mis-spliced currency quote; the story is in [The only positive cell did not exist](post:col-qv-2-autopsy).

**12. Validate the ruler before measuring.** Backtest code can be wrong too. The labs later required that before measuring any strategy, the tool first pass a set of tests with known answers. For example, a strategy deliberately built to have zero edge must measure as zero.

**13. No peeking at the future, including when selecting stocks.** Chapter 2 covered fill timing; selection is the same. Using today's trading-volume ranking to pick stocks ten years ago amounts to knowing which companies would grow large.

## Turning rules into a process: seven gates

In mid-September I condensed these rules into an ordered validation process, the "validation ladder".

It has seven gates, from "write down the hypothesis and the controls first", through "beat the benchmark", "not carried by a few trades", "stable when the scope changes" and "full-history out-of-sample test", to a final stretch of data sealed in advance that nobody touched during research, which each lineage of a strategy may sit only once. Every gate's pass condition is fixed before the run; fail and the variant is cut, with no tuning to rescue it.

One more rule I consider especially important: **every run used to make a choice is recorded as a trial.** The more trials, the higher the later thresholds automatically become. It cannot stop anyone from wanting to try again, but the number of tries can never be denied.

The details are in [107 variants, 1 through all seven gates](post:col-qv-1-ladder). Here are only the results.

[![Where each of 107 strategy variants stopped: 62 failed gate 1 (did not beat the benchmark); 11 failed gate 2 (carried by a few trades); 13 failed gate 3 (not robust to a change of scope); 1 failed gate 4 (failed full-history out-of-sample); 19 have no failure yet and have not finished; 1 went through all seven gates, with the verdict "barely alive".](assets/posts/qtr-4-principles/ladder.en.webp)](assets/posts/qtr-4-principles/ladder.en.webp)

When November wrapped up, the ledger held 107 strategy variants (one modification or one change of scope of a strategy is one variant). More than half failed the first gate: after costs, they did not beat buy-and-hold.

Only one went through all seven gates, with the verdict "barely alive", which means not yet rejected, not that it makes money; its weaknesses are written down too: returns concentrated in a few years, and its advantage over buy-and-hold nearly gone in recent years.

Two more numbers are worth remembering. First, during the research the research lines filed 27 change requests against the backtest core, gathered into three major versions; afterwards more than sixty variants were all recomputed, and not a single verdict flipped. That makes me more confident the "nothing" is real and not a bug.

Second, the November summary report wrote one sentence: **no research line, at the retail costs I can actually get, was confirmed to beat buy-and-hold.**

The summary also listed three things that kept recurring, which I treat as the most condensed conclusion of this round:

- Timing mostly just reduced time in the market, and exits often missed the best few days.
- Adding to positions and leverage only amplify what is already there; they do not create an edge.
- Lowering costs (for example by moving to weekly bars) cannot save a rule that had no edge to begin with.

## The price of these rules

Strict rules have a price.

Narrow edges may be wrongly killed. An approach that works only on certain instruments or certain years will likely fail the "stable when the scope changes" gate.

The process is heavy. Every idea needs a hypothesis, controls and a variant budget before the first number is allowed. Since most of the research ran in several AI sessions in parallel, it also needed bookkeeping and division-of-labour rules, covered in [How researchers with no memory keep a ledger](post:col-qv-3-research-ledger) and [A route may not change the core, only file a request](post:col-qv-4-change-requests).

From July to November there was not one result I was willing to call "working". That is the answer I least wanted.

But I slowly accepted an idea: **a negative result is also an output.** Every rejected direction goes into the ledger; next time anyone, including me, has the same idea, checking the ledger saves spending the budget again. When deciding the next step in November, I used that list of "directions not worth trying again" to cross out a good number of options.

Beyond that, I came away with something else: a validation machine that does not peek at the future, charges real costs, has confidence intervals (the range a result could plausibly fall in, estimated by resampling) and negative controls (controls that ought to fail).

Its value is not finding the holy grail but **rejecting bad ideas cheaply**. It saved me from spending real money to test ideas that "sounded very reasonable".

Next: [with this machine in hand, what comes next](post:qtr-5-next).
