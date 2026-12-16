The last post set up the experiment: an environment matching orders under Taiwan market rules, two learning algorithms (off-policy DQN and on-policy PPO), a switch to show or hide my strategy signals from the model, and a training tool with a queue and resume. This post covers the results.

The conclusion first: **the model did not learn to make money reliably.** In 2025, a year it had never seen, most models lost money or broke even; moved to a stock it had never seen, it either lost money or did not dare buy all year.

This post covers what I saw, what I think caused it, and how I would do it if I tried again.

## What results I have

Between 28 April and 6 May, the repo kept the settings, models and evaluation results of 11 training jobs.

After each job finished training, the system automatically evaluated it on 2025 (a year unseen in training) for each stock it was trained on, recording the model's return and, as a reference, the return of a traditional technical strategy on the same stock in the same year.

Across the 11 jobs there were 37 "one stock, one year" tests. Eight jobs used PPO and three used DQN; most let the model see strategy signals.

## Result one: in 37 tests, the model beat the reference 9 times

[![Scatter plot of 37 tests. The horizontal axis is the return of a classic indicator strategy on the same stock in the same year; the vertical axis is the DRL model's return in the 2025 test year; the dashed line marks equality. PPO (on-policy): 34 tests; DQN (off-policy): 3 tests. Most dots fall below the dashed line, meaning the model lost to the reference; the model beat the reference 9 times and made money 11 times.](assets/posts/qtr-7-drl-results/drl-scatter.en.webp)](assets/posts/qtr-7-drl-results/drl-scatter.en.webp)

Each dot is one test. Above the dashed line the model beat the reference strategy; below it, it lost.

- **Of 37 tests, the model beat the reference only 9 times**, and made money only 11 times.
- Across PPO's 34 tests the median return was about −6%; 20 lost money, and 4 did not buy anything all year.
- One dot stands out high: on one stock the model made over 50%, but the reference strategy also made over 40%, meaning that stock had a very large rally that year.

To be clear, the "reference" here is a traditional technical strategy, not buy-and-hold. I did not record buy-and-hold returns for the same period at the time, so I cannot compare directly. That is a gap in the evaluation design, which I come back to below.

## Result two: on-policy or off-policy, which was better?

This is the question I most wanted to answer, and the data cannot answer it.

DQN had only 3 tests, and all three DQN jobs trained for only about 50 episodes. DQN has an exploration mechanism: at first it chooses actions almost entirely at random, and each episode lowers the chance of random choices a little.

After 50 episodes it was still choosing at random more than 70% of the time. In other words, **these DQN models had not finished training**. Their training-period returns were mostly −80% to −90%, the picture of trading in and out at random until costs ground the account down.

So when one DQN model made 39% in the test year, I do not think it means anything. The same model identifier was later evaluated on the same year three more times, each around −3%; I did not keep enough records to tell whether the model had been trained further in between or whether the evaluation differed.

For a model that still chooses at random 70% of the time, wide swings are no surprise.

PPO trained more, from a dozen or so episodes to over thirty thousand. Its training-period returns were often unreasonably large: over the training history the account grew anywhere from a few times or a few dozen times to thousands or hundreds of thousands of times. Then in 2025 the same models' median return was negative.

That gap has two possible explanations; I did not establish which, and both may apply:

1. **The model memorised history.** Trained thousands of times on the same history, it can remember "a big rally follows this day" and look perfect on the training data, but that memory is useless in a new year. This is called overfitting.
2. **The data itself had bad points.** More than two months later, the labs found over six hundred impossible single-day jumps and drops in the Taiwan adjusted price data (dividend-adjustment errors). If the training data contained a day where a stock "rose a hundredfold out of nowhere", a model need only learn to hold before that day to collect an astronomical return.

Either way, the training-period numbers cannot be trusted; the test-year numbers are the real ones.

So on on-policy versus off-policy, all I can honestly say is: **DQN did not finish training, so no conclusion; PPO trained enough but had no edge on unseen data.** That is not "PPO is worse than DQN" or "DQN is better than PPO".

## Result three: did showing the model my strategy signals help?

Strictly, I cannot fully answer this either: most jobs let the model see signals, and there was only one job without them to compare against, so I cannot say whether the signals made it better or worse.

What I can say is: **models that saw the signals mostly still lost to the reference strategy, whose own signal was among the signals the model could see.**

What I had imagined was that the model, seeing dozens of strategies saying "buy" or "don't buy" at once, could learn when to listen to whom and combine them into a judgement better than any single one. In practice it did not learn that.

This connects with Road A: if those strategies' signals have almost no edge after costs on their own (chapter 3's conclusion), stacking sixty-odd "almost no edge" signals does not automatically produce an edge; it gives the model more noise to memorise.

## Result four: a stock the model had never seen

This is the test I cared about most. A model that has really learned to trade should be useful beyond the stocks it was trained on.

I took four models and evaluated them on a large, heavily weighted stock that none of them saw in training, again over 2025. The stock rose over that year, and a traditional moving-average cross strategy made about 18% on it.

[![Returns of four models on a large stock they had never seen, which rose over 2025, against a traditional moving-average strategy. A PPO model trained on another single stock: −21.8%. A DQN model trained on another single stock: −5.7%. A PPO model trained on a group of shipping and airline stocks, and a PPO model trained on three large ETFs: both 0, never buying all year. The reference strategy made +17.9% and +18.2%.](assets/posts/qtr-7-drl-results/cross-stock.en.webp)](assets/posts/qtr-7-drl-results/cross-stock.en.webp)

Result: two models lost money (−21.8% and −5.7%), and the other two did not buy anything all year, returning 0. None of the four made money, in a year when simply buying and holding would have earned a decent return.

"Never bought" is especially telling. On the stocks it trained on, the model traded; on a new stock it did nothing at all.

What it learned was not "how to judge an entry" but "on those few stocks, over those stretches of history, when to buy". On a different stock none of that memory matched, and it did not know what to do.

This is one stock and one year, a very small sample, and not a rigorous conclusion. But it points the same way as every earlier observation.

## My conclusion

Putting it together, my conclusion has three layers.

**First, about this experiment itself:** the model did not learn a trading ability that carries over to new data. Its training results were unreasonably good; on unseen years and unseen stocks it had no edge.

**Second, about method:** my experimental design had several clear gaps that would have made even a positive result hard to judge:

- **The wrong control.** I used a traditional strategy as the reference but did not compare with buy-and-hold or with random buying. Chapter 4 says those two controls should come first.
- **The test period was too short.** One year, 2025. A single year's return is largely luck.
- **One run each.** Reinforcement-learning results are very sensitive to the random seed (the random number that sets the initial weights and exploration order); the same settings with another seed can differ greatly. I ran each setting only once.
- **DQN never finished training**, so the two algorithms were never compared fairly.
- **The data was not checked first.** The bad points in the training data were found more than two months later.

**Third, and most important:** this road and Road A hit the same wall.

Road A found that public price data plus common technical rules has almost no alpha after costs. Road B used the same data and the same costs, only replacing "write rules" with "let the model find rules".

If the data does not contain much to find, no learning method, however clever, will find it; all it can do is memorise history more thoroughly. **Reinforcement learning cannot conjure a signal out of data that has none.**

That is also why the labs later set this road aside. When the research priors were compiled in September, "AI and DRL going through a strict out-of-sample process" was listed among the directions never seriously tested; the November research plan also wrote that past DRL attempts had produced no robust results, and that nothing should be designed for it until a new research direction found a signal first.

## If I did it again

I have not abandoned this road, but the order would be completely different.

**1. Test first on a simulated market with a planted answer.** Chapter 3 used a simulated market whose daily moves are entirely random. I can deliberately plant a known pattern in such a market (for example, after a certain situation the next day is more likely to rise) and let the model learn.

If it cannot learn even a planted pattern that certainly exists, there is no point spending time on real data; if it can, I can also measure how strong a pattern must be before it learns it. The check is cheap and should come first.

**2. Put DRL through the same validation ladder.** Like Road A's strategies: write down the hypothesis and controls first, compare with buy-and-hold and a random agent, use multiple random seeds, roll forward across several test years, and sit the sealed data only once at the end.

**3. Clean the data first.** Chapter 4's rule 11: data integrity comes before any analysis.

**4. Ask DRL a different question.** Road A taught me that "when to enter" has almost no answer in public price data. But "once I have decided to hold, how large should the position be and when should I trim it" may be a different matter.

The labs found that structural choices such as which kind of exit to use were among the few things that held up across periods. Having the model learn position size and risk control, rather than guess direction, may be a more promising use.

**5. Move to another layer of data.** If the institutional-flow or fundamental data in chapter 5 turns up something with simpler methods, then it makes sense to let a model learn how to use it. The order is signal first, then a model to amplify it, not hoping a model creates something from nothing.

## Both roads, walked

Back to the question the series started with: can the computer trade for me?

On Road A, I designed the rules and the computer checked them. The answer: for common rules, most of the good result came from the market, and little was left after removing it. On Road B, I gave no rules and let a model learn. The answer: what it learned was to memorise history, not to judge the future.

Both roads give the same answer: **with public price data and retail costs, beating buy-and-hold is much harder than I imagined.** It is not the answer I wanted, but I confirmed it step by step with my own tools and my own data.

Now, for any "sure-win strategy", I first ask: compared with buy-and-hold? Compared with random entry? On data it has not seen?

Back to the [series entry](post:qtr-1-workbench), or start Road A from [chapter 2](post:qtr-2-strategy-lab).
