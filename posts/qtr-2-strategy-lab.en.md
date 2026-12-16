Once the system was tidying up the data every day, I started wanting to hand my trading ideas to the computer. The trouble was that most of my ideas sounded like this: "it tends to rise when the moving average turns up", "it bounces after a deep fall". I understood those sentences; the computer did not, and I could not say whether they were true.

This post is about the strategy-design tool I built from late April to late May 2026: how it turned a vague sentence into a rule that could be checked, how it helped me evaluate step by step, and how in the process I found out for the first time that backtests lie.

This post covers only the tool and the method. Strategy rules, parameters and instruments I designed myself are not written here.

## First, make a rule into a file

The first job was to give an "idea" a fixed form.

I designed a very simple condition language, saved as JSON (a data format written with braces and colons). A condition has three parts: left side, comparison, right side.

The textbook idea "the MACD line crosses above its signal line" becomes two conditions: yesterday's MACD line was at or below yesterday's signal line, and today's MACD line is above today's signal line.

The number in square brackets means "how many bars back": 0 is today, -1 is yesterday. Conditions combine with AND, OR and NOT, and exits come in a few fixed forms, such as stop-loss, take-profit, or exit after holding a number of days.

The benefit is that a strategy is a file. It can be saved, compared, copied with one change, and a program can read a hundred of them at once. Indicators need not be precomputed: whatever indicator a condition mentions, the backtest engine computes it.

The cost is that some ideas resist this format, such as "this candle looks strong". I later added some more complex forms to the tool, but "looks like" judgements remained the hardest part to turn into rules.

## The evaluation tool: six screens an idea has to pass

With a way to write rules, I built a desktop tool (opened from the terminal interface's algorithmic-trading button) that splits evaluating an idea into several screens.

[![The strategy tool's evaluation flow: idea → condition evaluator (where the condition fires on the chart) → single-asset backtest (trades drawn on the candles) → batch run (the same rule on every stock) → trade scoring (quality, not just return) → daily monitor (what to watch tomorrow, after the close). Every step asks the same question: does the idea still hold where I have not looked?](assets/posts/qtr-2-strategy-lab/eval-flow.en.webp)](assets/posts/qtr-2-strategy-lab/eval-flow.en.webp)

**Condition evaluator.** Conditions only, no trading. It marks every day the condition holds with a small diamond on the candlestick chart. I used it to confirm that what the computer understood was what I meant.

Mistakes show at a glance: if I meant "just crossed" but wrote "is above", the diamonds light up from start to finish.

**Single-asset backtest.** Simulate trading by the rules on one stock, draw every entry and exit on the candles, shade wins and losses in different translucent colours, and list the number of trades, win rate, total return, annual return, maximum drawdown (how far the account fell from its peak) and profit factor (total gains divided by total losses).

Double-clicking a trade jumps to that day on the chart so I can see why it entered.

**Batch backtest across the market.** Run the same rule on every stock in the database and rank the results in a table. This step matters: looking good on one stock may only mean that stock happened to rise.

**Strategy designer.** Edit conditions on the left and the chart on the right updates immediately. Later I added "three-stage entry" here: one condition turns a light on; while the light is on, the tool waits for another condition to confirm before entering; if it waits too long or an opposite signal appears, the light goes off. This lets me write ideas of the form "first see a situation, then wait for a better moment".

Many people read charts in two steps: first decide "this is a time to look for an entry", then wait for a concrete trigger. A single layer of conditions cannot express that; it either enters too early or merges the two into one very strict condition that almost never fires.

**Trade scoring.** Return tells only half the story. Two strategies both make 30%: one sits through deep paper losses on every trade before recovering, the other rarely dips after entry. The second is clearly better.

I built a scoring system. It splits into a swing style and a short-term style because they want different things: swing trading cares whether compounding survives over time and whether drawdowns get too deep; short-term trading cares about each trade's expected value and how efficiently capital turns over.

The same number means different things to each. So each style looks at four aspects, weighted, and ends with a score from 0 to 100 and a grade.

**Daily monitor.** After the close it scans the stocks I follow and tells me which showed an entry signal today and which are still being held. Signals use the close, so "appeared today" means "consider it at tomorrow's open".

Besides this desktop tool I also built a "smoke batch": every strategy times every stock in one run, to make sure a new strategy does not break the program, and as a side effect it produced a leaderboard.

## Walking one textbook example through

Take the most common one, the "golden cross": buy when a short moving average crosses above a long one, sell when it crosses back below. It is in every book. No numbers below, only what each screen showed me.

In the **condition evaluator**, the first thing I saw was that the signal comes later than I expected. A moving average is the average of the past few dozen days; by the time it crosses, the price has usually already travelled some distance. It made me realise that a moving-average cross confirms a trend that has already happened rather than predicting one.

In the **single-asset backtest**, I saw what its profits looked like: most trades small wins and small losses, a few riding a long trend for big gains. Whether the total was good depended almost entirely on those few.

In the **batch run**, the same rule did well on some stocks and lost steadily on others. My first reaction at the time was to pick out the good ones as "stocks that suit this strategy".

Only later did I learn that this is exactly where it is easiest to fool yourself: among hundreds of stocks, luck alone guarantees a batch that look well suited. Telling luck apart needs a control group, not a ranking.

What I took from this round was not an answer to "is this strategy good", but a habit: **whenever I see a good number, find out which trades, which stocks and which years it came from.** That habit later became a formal rule in the labs.

## The strategy library kept growing

At the end of April I studied a large batch of common technical-analysis methods in one go: moving-average crosses, channel breakouts, overbought and oversold rebounds, price-volume divergence, candlestick patterns and more, and wrote each one as a strategy file.

By the end of April the library held over sixty; eventually the repo held more than 170 strategy files, grouped as long, short, and both.

Many strategies on the leaderboard looked decent: win rates above 50%, attractive returns. My feeling at the time was that with a few more strategies and a bit more tuning, I would be able to pick out some that worked.

That feeling turned out to be wrong. The first thing that made me suspicious was a small question of timing.

## The first time I caught a backtest lying: the signal exists only at the close

On 11 May I found a very basic problem in the backtest engine: strategy conditions were computed from today's close, yet the backtest let them buy today.

Think about the real situation. Before today's close, I do not know today's closing price, so I do not know whether the condition will hold. Once the close arrives and the condition holds, the day is over; the earliest I can buy is tomorrow's open. Filling today lets the strategy peek at an answer that only exists hours later.

[![Fill timing: a signal on day t needs the closing price, so it can only be computed at the close; by default it fills at the open of day t+1. The wrong way fills at the open of day t, which peeks at that day's close.](assets/posts/qtr-2-strategy-lab/fill-timing.en.webp)](assets/posts/qtr-2-strategy-lab/fill-timing.en.webp)

This mistake is called look-ahead bias: using information in a simulation that was not yet known at that moment. It hides well, because the program raises no error and the numbers are not absurd enough to raise suspicion; each trade is just a little better, and that adds up.

That day I changed the backtest engine: the fill time is tied to the signal time, the default became "fill at the next open", and the old mode was kept and labelled as biased, for comparison only. I also added a slippage setting (the real fill is a little worse than you expect).

After the change, every number on the leaderboard had to be recomputed before I could tell which were real and which had been peeked. The fuller story is in [A close-of-bar signal cannot fill before the close](post:col-qv-0-exec-modes).

The experience left me with an uncomfortable question: if something this basic hid a mistake, how many of the good-looking numbers on the leaderboard were real?

## Tightening the evaluation: the late-May revision

In late May I rebuilt the backtest report card. Before, I looked only at total return and win rate; now it had more numbers for seeing a strategy clearly: how much the best 5% of trades contributed, how much the worst 10% dragged, the longest winning and losing streaks, the average holding period, and several ratios that look at return and risk together (Sharpe divides return by volatility, Sortino counts only downside volatility, Calmar divides return by the maximum drawdown), one of which compared against the Sharpe of the market ETF.

The batch report was rebuilt as well, showing the distribution of win rates and the best and worst stocks instead of only the average.

One thing this revision still did not do: at that point the backtest engine charged only optional slippage; fees and transaction tax were not yet included (the practice tool had them, the backtest engine did not).

Costs were only fully added later in the labs, and once they were, many strategies' edges disappeared. That is chapter 3's story.

In the same period I split strategies into long, short and both, and looked at each separately.

## What the tool achieved, and what it did not

Achieved:

- **Ideas got a fixed shape.** "The moving average turns up" became a file that can be copied, compared and run in batch.
- **Every trade is visible.** Not just a total return, but where each trade entered and exited, and why.
- **One rule across the whole market.** No more being fooled by one stock's good luck.
- **A first line of defence.** Fills may not come before signals; the report card shows whether returns depend on a few trades.

Not achieved, and it turned out to be the most important thing: **it never told me how much of these results was simply the market going up.**

A strategy that went long Taiwan stocks from 2009 to 2025 would look good even if its signal were useless, as long as it spent most of its time in the market, because Taiwan stocks rose a lot over that period.

The leaderboard compared strategies against each other. Although the report card had a Sharpe column against the market ETF, it did not answer two more direct questions: "after fees and tax, how does it compare with doing nothing and simply buying and holding?" and "how does it compare with entering at random times?"

That question is the subject of the next post.

## Looking back

The tool and the strategy files are still in the repo. If I opened it again today I would use it differently. Back then it was "build a new strategy, check the leaderboard"; now it would be "write down an idea, and first ask why it should beat buy-and-hold". The tool would not need to change much. What has to change is the question I ask.

Next: [how much of a common strategy's good result is left after removing the market](post:qtr-3-beta-record).
