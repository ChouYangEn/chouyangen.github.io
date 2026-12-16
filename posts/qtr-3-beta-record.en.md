At the end of the last post, my strategy leaderboard held over a hundred strategies, many with win rates above half and attractive returns. This post asks the question I did not ask at the time: **how much of these good results belonged to the strategy, and how much was simply the market going up?**

The answer first: going long with common technical indicators, most of the good results came from the market. After removing the market, very little was left, and often it was negative. This post is about how I came to see that, step by step.

## Two words first: beta and alpha

Suppose Taiwan stocks as a whole rose 100% over some period. If you did nothing but buy an ETF that tracks the market and held it, you made that 100%. This is called buy-and-hold, the cheapest and least effortful approach there is.

A strategy that holds stocks most of the time rises when the market rises. That part of its return is not the strategy being clever; the market handed it over, and in finance it is called **beta**. What the strategy earns through its own judgement, the piece left after removing beta, is called **alpha**.

So evaluating a strategy means asking two questions, not just how much it made:

1. Compared with simply buying and holding, is it better?
2. Where it is better, is that because its judgement is good, or because it happened to be in the market while the market rose?

My leaderboard asked neither. It only ranked strategies against each other.

## An experiment that needs no history: running strategies in a market nobody can predict

To see this clearly, I started with a thought experiment and then ran it as a program.

Imagine a market whose daily moves are completely random: whether it rises today has nothing to do with any past information, except that over the long run it drifts up a little each year. In such a market no technical indicator can have predictive power, because there is nothing to predict.

What happens if I run common strategies there, such as "hold only while the price is above its 200-day moving average"?

[![Simulated illustration, not historical data: 200 simulated markets with no predictability at all. Left: the horizontal axis is time in the market multiplied by the market's annual return, the vertical axis is the strategy's annual return; the dots for three textbook strategies (200-day moving average, 12-month momentum, RSI mean reversion) lie along the diagonal. Right: the distribution of annual alpha after removing beta; all three strategies sit around zero.](assets/posts/qtr-3-beta-record/synthetic-beta.en.webp)](assets/posts/qtr-3-beta-record/synthetic-beta.en.webp)

The chart shows 200 such simulated markets, each about 26 years long. All three strategies use textbook default parameters, untuned; signals use the close and fill at the next open, with a 0.1% cost per trade.

The left panel says: **what a strategy earns is almost exactly its share of time in the market multiplied by what the market paid over that period.** A strategy that is in the market half the time, in a market that makes 8% a year, makes about 4%. In some markets a strategy earns a lot simply because that market happened to rise a lot.

The right panel says: once beta is removed, the remaining alpha sits around zero, some positive, some negative, with the middle at or slightly below zero, because trading costs still have to be paid.

In a market that cannot be predicted, this is exactly what you would expect. The experiment's use is to give the real data a ruler: **if results in real markets look like this chart, the strategy is not much better than "unpredictable".**

## Real data, part one: timing the market ETF, 2009 to 2026

In mid-July 2026 I opened a lab dedicated to the question "why do technical indicators sometimes win?". One of its experiments was the simplest: take daily bars for the Taiwan 50 ETF (which tracks the 50 largest companies on the Taiwan market) and compare three approaches, all after trading costs and with no look-ahead.

[![Taiwan 50 ETF, 2009 to 2026, three approaches after trading costs: buy-and-hold 17.5% a year, Sharpe 0.86, maximum drawdown −33.8%; 200-day moving-average timing 11.7% a year, Sharpe 0.83, maximum drawdown −23.6%; 50/200 moving-average cross 10.3% a year, Sharpe 0.70, maximum drawdown −31.2%.](assets/posts/qtr-3-beta-record/timing-benchmark.en.webp)](assets/posts/qtr-3-beta-record/timing-benchmark.en.webp)

Each panel says one thing:

- **Annual return**: both timing approaches earned noticeably less, by more than five or six percentage points a year.
- **Maximum drawdown**: 200-day timing did shrink the worst fall, from over 30% to over 20%.
- **Sharpe** (return divided by volatility; higher means more return per unit of risk): almost unchanged.

Together they mean: timing did not become smarter; it simply **spent less time in the market**. Less time in the market means falling less in the falls and rising less in the rises.

Risk and return shrink together, and the return per unit of risk stays about the same, which is exactly the "time in market times market return" pattern from the simulation.

Year by year it is clearer (these yearly figures come from a version of the 200-day rule with a small buffer band). In 2022, when Taiwan stocks fell hard, buy-and-hold lost about 21% while the timing version lost about 8%. But in the V-shaped rebound of 2020, buy-and-hold made 31% while the timing version made 20%, because it was shaken out near the low and did not get back in quickly.

Timing helps in long, persistent bear markets and hurts in sharp drops followed by sharp recoveries.

That does not make timing worthless. If what you care about most is sleeping at night and not seeing your account down 30%, it is a useful tool. But it is not alpha; it trades return for calm.

## Real data, part two: 25 instruments, 28 strategies, 6 timeframes

Earlier, in early July, I had widened the test: 25 instruments across currencies, stock indices, commodities and crypto, from 2016 to 2025, six bar sizes from 1 hour to 7 days, running 28 common technical strategies from my library. Separately I ran a Taiwan set: 9 individual stocks against the real Taiwan 50 ETF.

[![28 textbook strategies: the share of combinations that beat buy-and-hold of the same instrument after costs. One-hour day trading across 25 instruments: 3.2%. Swing trading on 1- to 7-day bars across 25 instruments: about 15 to 17%. Taiwan stock strategies against the Taiwan 50 ETF: 0.6%. All far below half.](assets/posts/qtr-3-beta-record/beat-rates.en.webp)](assets/posts/qtr-3-beta-record/beat-rates.en.webp)

In one sentence: **most combinations could not even beat buy-and-hold.** On 1-hour bars only 3.2% of combinations beat it, with a median annual return of minus 5%; on daily bars and longer it was better, but still only around 15%; the Taiwan set was lower still at 0.6%, with a median more than 17 percentage points a year behind the Taiwan 50 ETF.

But what taught me most in this report was not those shares. It was **who "won"**.

The biggest winners were a few currency pairs, with beat rates above half. At first glance currencies looked like the best home for these strategies.

Taken apart, those pairs had fallen steadily over the decade, so buy-and-hold lost money. A strategy only had to lose a little less to "beat" buy-and-hold, while still losing money itself.

Conversely, a few crypto assets rose enormously over the period, and the beat rate there was 0%; not because the strategies were especially bad there, but because the passive bar was so high that no entry and exit rule could keep up.

In other words, **the share that "beats buy-and-hold" is decided mainly by whether the instrument itself went up, not by the strategy.** Just as in the simulation: a strategy's result is dominated by the market it runs on.

## Real data, part three: the shorter the bar, the more costs bite

One more experiment stuck with me. I took strategies tuned on daily bars and ran them unchanged on 1-minute bars. Thirty-seven combinations; all thirty-seven lost money. How much they lost was determined almost entirely by how often they traded.

The reason is simple: on daily bars a strategy might trade a dozen times a year; on 1-minute bars the same logic trades hundreds or thousands of times, paying fees and spreads each time. If the signal has only a sliver of edge, costs eat it quickly.

The numbers compiled later look the same: on 1-minute bars only about 3% of combinations made money at all; on daily bars nearly 60% did (making money is not the same as beating buy-and-hold).

## Real data, part four: what raises the win rate often just picks the good days

The last example is the least intuitive.

By the end, the lab had built what looked like its strongest filter: a machine-learning model that scored every trade, and only the high-scoring trades were taken. Out of sample (on data the model had not seen in training) and after fees, the win rate rose from the low 40s to nearly 60%. At the time I thought I had finally found something.

Then we compared it with buy-and-hold of the Taiwan 50 ETF, and it lost, by a lot. The filter raised the win rate by concentrating trades in periods when the market was already doing well, or by picking very calm, low-volatility stocks.

What it filtered out was the market's bad days, which had nothing to do with whether the signal was good. Over the full cycle it actually earned about 9% a year less, and the lab later called this "anti-alpha".

The other example is stock selection. No timing, just an equally weighted basket of stocks, rebalanced periodically. The first version beat the market.

Later we found the selection used today's trading-volume ranking, which amounts to knowing in advance which companies would grow large. Once every selection used only information known at that time and the universe was widened to the whole market, it lost to the market across the board. That single peek alone had added about 0.5 to the Sharpe.

Both examples say the same thing: **a number that looks very good is often beta or peeking at the future, not judgement.**

## Why I believe this conclusion

All the real numbers in this post come from the findings files the labs left between July and early August 2026; I did not recompute them for this post. The backtest code of that time was later found by an audit to have flaws in how it charged costs (some charged twice), so the exact figures should be read as direction only.

The full story of those labs is in [Three labs shut down](post:col-qv-8-old-lab-negatives).

But the direction of the conclusion does not depend much on the exact values. Over-charging costs makes negatives more negative; it does not conjure positives. And the key observations, such as timing's Sharpe matching buy-and-hold, the beat rate following the instrument's own rise and fall, and the high-win-rate filter really picking the market's good days, look exactly like the "no predictive power" market in the simulation.

So my conclusion is a plain sentence: **for common technical strategies, most of the good result is beta. After removing beta and costs, very little alpha is left, and often it is negative.**

Beating "do nothing and buy the market" with public price data and textbook rules is much harder than I had imagined.

## What this post does not do

- I had wanted to rerun several textbook strategies on market-index daily bars since 2000, all on the same ruler. The rerun code is written, but I did not have that data at hand this time, so the real numbers in the charts are the July labs' findings, starting in 2009 or 2016 rather than 2000.
- The labs' Taiwan data has no delisted companies. That makes strategies look better than they really were, so reality can only be less favourable.
- All conclusions are limited to public price data and common technical indicators. They do not answer whether fundamentals, institutional flows or human judgement help; those are topics for later posts.

Next: [what rules remained after several labs rejected a round of ideas](post:qtr-4-principles).
