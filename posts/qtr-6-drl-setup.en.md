In late April 2026, while I was writing rules one by one in the strategy tool, a thought came up: every one of these rules came from books or from my own experience. **What if I gave the computer no rules and let it try things itself? Would it find something I could not think of?**

That is Road B. This post is about how I set up the experiment: let a model practise buying and selling on historical prices over and over, and learn to trade from whether it made or lost money. The next post covers the results.

## What reinforcement learning is

Reinforcement learning is a way for a program to learn to make decisions by itself. Nobody needs to tell it the right answer; it needs only three things:

- **An environment**: a world it can interact with. Here, historical prices played forward one day at a time.
- **Actions**: the choices available at each step. Here, one of three: hold, buy with everything, sell everything.
- **A reward**: after each action the environment returns a score saying how good the step was. Here, how much the total account grew since yesterday.

At first the program knows nothing and buys and sells at random. Gradually it notices that buying in certain situations leads to higher rewards later, and selling in others avoids losses. After thousands or tens of thousands of playthroughs it may learn a trading style of its own.

Game-playing AIs for chess and video games use methods of this kind. When the model is a deep neural network, it is called deep reinforcement learning (DRL).

The idea appealed to me because it does not require me to know the answer first. If the market really has patterns, the model should have a chance of finding them itself.

## The environment: as close to real as possible

I spent the most effort on the environment, because **a model will exploit every unrealistic thing in its environment**. If the simulation has no fees, it learns to trade like mad; if it can see tomorrow's price, it learns to peek.

[![The reinforcement-learning loop: the environment (replayed daily bars, showing the model data only up to today, with fees, transaction tax and slippage, whole lots only) sends the state (the last N days of prices plus cash share, whether a position is open, and open profit or loss) to the agent (a neural network; DQN relearns stored past experience, PPO learns only from the fresh run); the agent returns an action (hold, buy all, sell all); the environment returns a reward (the log change in account value). Below, the date split: 2000 to 2024 for training, 2025 for testing, 2026 onward held back.](assets/posts/qtr-6-drl-setup/drl-loop.en.webp)](assets/posts/qtr-6-drl-setup/drl-loop.en.webp)

The environment matches orders under Taiwan market rules:

- Starting capital of one million; trading in lots of 1,000 shares, so if a whole lot is unaffordable it cannot be bought.
- A 0.1425% fee on both buys and sells, a further 0.3% securities transaction tax on sells, plus a little slippage.
- At each step the model sees only data up to today, never tomorrow.

The state the model sees has two parts: price and volume over a recent window, and its own account: how much is cash, whether it holds shares, and whether the open position is up or down.

The reward is the daily change in total account value, taken as a logarithm (so the rewards over consecutive days add up exactly to the total return over the period).

## The data has to be transformed before the model can use it

The most obvious approach is to feed the model each day's open, high, low, close and volume directly. But there is a problem: one stock trades at 20 dollars and another at 1,000, so what the model learns on one may not carry over to the other. It tends to learn "roughly what number the price sits near" rather than "how the price moves".

So I prepared three transformations to compare: the raw numbers (as a baseline), the difference of logarithms (approximately how many percent today moved from yesterday), and the growth rate (today divided by yesterday). The last two make the model look at change rather than level.

## How time was split

I split the data into three parts: 2000 to 2024 for training, where the model practises over and over; 2025 for testing, a year the model never sees during training; and 2026 onward held back, for possible later "fine-tune on the newest data every so often" work.

During evaluation the model stops exploring at random and always picks the action it thinks best, running from the first day of 2025 to the last, and we see how much it made.

## Why only three actions

From the start I limited the actions to three: do nothing, buy everything, sell everything. Real trading is finer, of course: buy half, scale in. I deliberately left that out, for two reasons.

First, more choices means more for the model to learn and more practice needed. Before knowing whether it could learn "when to be in the market", I did not want it also learning "how much to hold".

Second, three actions make the result easy to compare directly with traditional strategies, which are also "in or out"; drawn on the same chart, the two can be compared at a glance.

Position sizing went onto the list of future directions, and it has stayed there.

## An idea: let the model see what my strategies are saying

At this point I realised Road A's work could be used. My strategy library held dozens of technical strategies, and each one says every day whether to enter.

What if those signals went into the state the model sees? The model would not start from zero; it could see "the moving-average strategy says buy, but the momentum strategy says no" and decide for itself whether to listen, and to whom.

I called this design "signal guidance". At first only one strategy's signal went in; later the whole library did, over sixty strategies' signals shown to the model at once.

So on 27 April I designed the first set of experiments, with three dimensions:

- **Scope**: train on one stock only, or on several stocks in rotation (one stock per round, hoping what the model learns is not specific to one stock).
- **State**: price and volume only, or price and volume plus strategy signals.
- **Transformation**: the three above.

Two times two times three: twelve combinations.

## Two learning algorithms, and something I mixed up

I used two learning algorithms.

The first is **DQN** (Deep Q-Network). It stores every step it has experienced (what it saw, what it did, the reward, what it saw next) in a large memory, and during training draws from that memory at random to learn from it again and again.

It also picks actions at random with a slowly decreasing probability, to make sure it explores things it has not tried. An algorithm that can relearn from old experience like this is called **off-policy**.

The second is **PPO** (Proximal Policy Optimization). Each round it runs through history with its current behaviour, updates itself from that fresh experience, throws the experience away and runs again.

Each update is capped in size, so it is less likely to lurch off course in one step. An algorithm that uses only experience generated by its current behaviour is called **on-policy**.

Here I once confused myself. In the settings I labelled the group that receives no strategy signals "OFF", and for a while I took that to mean off-policy; following from that, I thought on-policy meant "the model learns by following someone's strategy", that is, by following my strategy signals.

On 28 April I wrote a note specifically to straighten this out:

- **On-policy versus off-policy is about how the algorithm uses experience**: whether it can relearn from old experience. It has nothing to do with whose strategy the model follows.
- **Whether the model sees my strategy signals is a separate, independent switch.**

The two switches combine freely, so there are really four kinds: DQN without signals, DQN with signals, PPO without signals, PPO with signals. The kind used most in the later experiments was PPO with signals.

## A training tool that could keep running

Once the combinations multiplied, the command line was not enough. At the end of April I built a desktop tool for training:

- **Queue**: line up several training jobs and run them in order. Each job has an identifier recording which stocks, which algorithm, which strategy signals and which transformation it used, so the name says what the experiment is.
- **Resume**: stop training halfway and continue later from a checkpoint. Setting the number of episodes to 0 means train until I press stop.
- **Evaluation page**: pick any trained model, any stock and any period, run an evaluation, and get a four-panel comparison chart: the top two panels show a traditional technical strategy's trades and equity curve over the same period, the bottom two show the model's trades and equity curve. It can also evaluate every stock in the database at once and rank them in a table.

  That four-panel chart is what I looked at most. Numbers only say how much it made; the chart says how: whether the model traded in and out constantly, whether it happened to buy the day before a big drop, whether it sat still throughout. Many problems only showed up in the chart.
- **GPU**: on 29 April I added detection, so training uses a graphics card if one is present.

## What I added to help the model learn

The model often showed a bad habit: selling as soon as a stock paused a little, then watching it rally hard.

I added a "regret penalty": after the model sells, look ahead over a window; if the price rose a lot during that window, subtract from the reward at the selling step.

The penalty uses future prices during training, but it affects only the reward and never enters the state the model sees, so at the moment of deciding the model still cannot see the future.

In early May I added two more things. One was "trade-quality observations": seven scores such as rolling Sharpe, largest open loss, largest open gain and expected value per trade, placed in the state the model sees so it knows how well it has been trading lately. I deliberately kept them out of the reward, so the model would not try to game the scores instead of making money.

The other was pre-training a Transformer (a neural network good at sequences) on many stocks to compress a stretch of prices into a set of features, which the reinforcement-learning model then uses.

## With the experiment in place

By early May the experiment had these parts: an environment matching orders under Taiwan rules, two algorithms, signals on or off, three transformations, a training tool with a queue and resume, and an evaluation page that could switch stocks and periods.

The repo kept the settings, models and evaluation results of 11 training jobs, from ones trained on a single stock for a few dozen episodes to one trained on fourteen stocks for more than thirty thousand episodes in total.

What remained was the results: what did the model actually learn? Compared with the strategy signals it was shown, which was better? Moved to a stock it had never seen, what would happen?

Next: [on-policy and off-policy results, the unseen-stock test, and the verdict](post:qtr-7-drl-results).
