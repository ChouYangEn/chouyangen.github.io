After the last three posts, Road A's answer is clear: with public price data, textbook rules and retail costs, I found nothing that reliably beats buy-and-hold. In mid-November I read the summary report of the first three research rounds and faced three choices.

The first was to keep expanding: open new research routes, move to new markets, try higher leverage. The second was to stop everything: put the money in the market ETF and archive the research code. The third was to narrow the scope: open no new large routes, and turn the validation machine into a tool for checking my own ideas.

The summary report recommended the third. This post covers the reasons, and the concrete things to do in that direction. What is written here is direction and method, not a promise; each item comes with "what counts as success, and when to stop".

## What I was thinking

Honestly, my first reaction on finishing the summary report was reluctance. Months of work and a whole set of tools, and the answer was "nothing yet". It is natural to think: maybe one more direction will do it?

But I could also see that "one more direction" was exactly what had been happening for months. Each time there was a perfectly reasonable reason, and each time the result was the same. If I watched a trader keep averaging down and say "this time is different" every time, I would tell him to stop first. Research is the same.

So the question I asked myself changed from "what is the next strategy?" to "what have I not tested yet that I actually have in hand?"

## Why not keep expanding

The biggest waste of this round was not buggy code; it was **opening routes too wide**. At one point I had six routes running at once, and several of them showed their conclusion after the first two or three strategies. Spending half a day on a cheap check before each route would probably have saved half the work.

Another cost was stopping and restarting. The research ran in several AI sessions in parallel, and when the budget ran out they had to stop; each restart meant rereading the rules and rebuilding context, and that start-up cost was paid again every time. With the same budget, finishing three routes is far better value than half-finishing six.

The more fundamental reason: this round's results pointed the same way as every earlier lab. Running a few more variants, switching timeframe or adding a filter has a low chance of overturning that. Expanding further would most likely end in "nothing passes" again, spending budget and my attention.

## Why not stop everything either

Because what this round rejected were **specific mechanisms**: certain kinds of indicators, certain kinds of timing, certain uses of leverage. Not every possible source of edge. Several things were never seriously tested, and they happen to be things I actually have and others do not necessarily have.

And I now have an unusual tool: no peeking at the future, real costs, a random-entry control, confidence intervals. Checking an idea with it is cheap. Archiving it would be a waste.

## Six things to do next

[![The path for a new idea from here: write it as a ticket → half-day premise check (does random entry win?) → seven gates (thresholds fixed first) → paper trading (inside the backtest range?) → small real money (with a stop rule). Failing any of the middle three steps closes the idea and records it in the ledger.](assets/posts/qtr-5-next/next-pipeline.en.webp)](assets/posts/qtr-5-next/next-pipeline.en.webp)

### 1. Every new idea first passes a half-day premise check

From now on a new idea does not open a research route directly. It is written as a ticket and queued behind current work. When its turn comes, it first gets a check that takes only half a day: under real costs and rules, **let random entry run 1,000 times and see whether the median expected value per trade is positive**.

The logic: if in this market, at these costs and this leverage, even random entry is bound to lose, any entry rule starts from a large handicap, and most ideas are not worth pursuing. The labs once used a similar method to rule out a whole class of high-leverage approaches quickly: when the stop-loss does not fit inside the forced-liquidation distance, random entry's expected value is negative.

Success: a non-negative expected value earns a full research budget. Stop: if it is negative, close it, record it, and do not open a route.

### 2. Test my own judgement, not rules

This is the one I think is most worth doing.

What this round rejected was what can be written as rules. But when I actually watch the market, I use a whole set of judgements: patterns, location, news, feel. Whether that judgement has an edge, there is currently **no data at all**.

The method is simple and the tool already exists. I built a trading simulator (the [trading simulator](post:col-sim-1-snapshot-protocol) series) that replays history one bar at a time and hides the future. From now on, for every practice trade, **I write down the reason and the expectation before entering**, and the system records it. After 100 trades, compare against two controls: random entry on the same day in the same stock, and the market ETF over the same period.

Each record is short: before entering, what I saw (for example "broke out of a consolidation range on rising volume"), what I expect (for example "up within three days; wrong if it falls below a certain level"), and how large a position I intend. After the exit, the system fills in the result. The point is that the reason is written **before** entry; reasons written after the exit always sound convincing.

Why compare against random entry on the same day and stock? Because the stretch I practise on might happen to be a bull market where any purchase wins. Only a random choice in the same environment separates my judgement from the market of that period.

Success: after costs my judgement beats random entry, and the confidence interval of the difference (the plausible range estimated by resampling) excludes zero, meaning luck is an unlikely explanation. Stop: if after 100 trades it cannot beat random entry, I accept that this judgement currently has no measurable edge.

### 3. Move to another layer of data: flows and fundamentals

The price layer has hit the wall several times under the most complete checks. Two other layers are available to Taiwan retail investors and have not been tested the right way.

**Institutional buying and selling data.** The labs showed it has a little predictive power, but that little was eaten by the transaction tax on sales. The earlier tests used it as an entry and exit signal, trading frequently. The next step is a **low-turnover use**: only to decide whether to add to or trim positions already held.

**Financial statements and monthly revenue.** This is information beyond price and volume. But to test it honestly you must use the version as published at the time, not later revised numbers; otherwise it is peeking at the future again. That requires building the data first, an infrastructure job rather than an afternoon's experiment.

**Chart structure.** When I watch charts I rely heavily on drawing lines: trend lines, ranges, turning points. I have separately built tools for an AI to learn how I draw, but never answered a more basic question: do the drawn structures predict later prices? If not, a model that draws exactly like me is useless. So before spending time on labelling and compute on training, use the rule-based line-drawing code that already exists, replay history without looking ahead, and see whether returns after a structure appears beat random entry. The check needs no labels and is cheap; only if it passes is further investment worthwhile.

### 4. The single survivor: observe only, no more research on it

The one variant that went through all seven gates goes to paper trading for at least four weeks next: generate signals daily by the rules, record "the price it would have filled at if I had really placed the order", and see whether actual results fall within the range the backtest predicts.

No new variants for it. It has been studied enough; changing it further would only pick winners on the same history again. Its weaknesses are stated clearly, with returns concentrated in a few years and its advantage over buy-and-hold nearly gone recently, so the reasonable expectation is "a little less volatility", not "more return".

### 5. Face the benchmark itself

One structural fact ran through the research: the Taiwan 50 ETF is weighted by market value, and a large part of its return comes from a few of the largest companies. Any diversified stock selection, in a bull market led by a few giants, is almost bound to lag.

So I first have to answer a question no program can: do I want to "beat the market ETF", or to "not depend on the returns of a single company"? The two goals need different benchmarks, and only I can choose.

### 6. Rerun the textbook strategies on the new ruler

Chapter 3's real numbers came from the July labs, whose backtest code was later found to mis-charge costs. The backtest core used for research now has passed a full set of self-tests. I want to use it to rerun several textbook strategies (200-day moving average, moving-average cross, momentum, mean reversion) on market-index data since 2000, with default parameters throughout, reporting alpha after removing beta, split into an early and a late period to see whether they agree.

This will not change the direction of the conclusion, but it will turn chapter 3's numbers from "the direction at the time" into "exact values on today's ruler". The rerun code is written; what is missing is that stretch of data.

## The research itself needs a stop-loss

The last item is a stop-loss for the whole research effort. It comes from trading: every trade needs a plan for being wrong, and so does research.

- **Deadline**: three months.
- **Success**: at least one candidate (any of items 2, 3 or 4 above), at my actual costs, has statistically solid evidence of an advantage over its benchmark, and paper or small real-money results fall within a reasonable range of the backtest distribution.
- **Stop**: if nothing passes after three months, **stop the systematic strategy search**. Money goes into the market ETF, and the research code stays only as a checking tool, used when someone asks me whether an idea could work.
- **Budget**: set the monthly budget and hours in advance; when they run out, stop, with no top-ups.

Two working rules go with it: run at most two or three research lines at once, and start one only when the budget to finish it is certain, queueing rather than stopping halfway; only decisions that are truly mine (broker, capital, whether to go live) become decision tickets, and everything else follows the recommendation without blocking progress.

## One direction not yet finished: letting a model learn

Road A pauses here. But in the same month I started writing rules, I also tried another road: give no rules, and let a reinforcement-learning model try things and learn to buy and sell by itself. Its result echoes this road's conclusion in an interesting way.

The next post starts Road B: [letting a model learn to trade, and how the DRL experiment was set up](post:qtr-6-drl-setup).
