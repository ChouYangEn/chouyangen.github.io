In mid-April 2026 I opened a new repo (the place that holds the code and its change history). The first day held a single commit: "project init". Two days later it could download Taiwan stock prices and update them every day, and its face was an interface running inside a terminal window.

By December the repo had more than 1,300 commits (each commit is one saved change) and had grown a backtest engine, a strategy-design tool, a reinforcement-learning trainer, and several research labs.

This series is about what I built and what I was thinking during that time. The answer comes first: I did not find a strategy that reliably makes money. What the series tells is how I confirmed that step by step, and what I built along the way.

This post is the entry point. It covers how the terminal interface came about, how it made the various features work for me, and ends with a map: starting from this system, I walked two roads.

## The starting problem: data everywhere, every task from scratch

Before this project, watching the market and doing research were separate chores. Downloading prices was one script, charting another, indicators a third, and practising chart reading meant opening yet another program. Each had its own folder and its own file format.

To answer a tiny question, such as "what did this stock's moving average look like over the last three months?", I first had to remember where the data lived, whether it was current, and whether the format was right.

The problem was not that any single tool was badly written. It was that they had no common foundation. I needed one place I could open every day and know: the data is fresh, and the tools are all here.

## What I chose: a central terminal interface first

I considered three approaches. One: keep a pile of scripts and run whatever I need. Least effort, but the daily routine depends entirely on my remembering the order.

Two: build a full desktop application straight away. Best-looking, but I did not yet know which features belonged in it; fixing the layout that early would mean a rewrite for every new feature.

Three: build an interface inside the terminal (a TUI, text user interface: screens laid out with text and coloured blocks that run in a command-line window), turn the common chores into buttons, and hand heavier work to separate windows or background processes.

I chose the third. The reasons were practical: a terminal interface is quick to write and quick to change, it starts instantly, and when I need a chart I open a separate chart window.

I used Python's Textual library, and two days after opening the repo the first version could download and run the daily update. The same day I also added a desktop entry point; both share the same backend, and this post is about the terminal one.

[![The ISD Stock Manager terminal interface: a sidebar on the left (dashboard, data collection, daily briefing, portfolio, charting, algorithmic trading, AI training, intraday practice) and the dashboard page on the right, with five market tabs: Taiwan stocks, Taiwan futures, overseas stocks, overseas futures and crypto. The screenshot was taken in a clean environment with no data loaded, so every count is 0. The interface itself is in Chinese.](assets/posts/qtr-1-workbench/tui-dashboard.webp)](assets/posts/qtr-1-workbench/tui-dashboard.webp)

The screenshot above comes from re-running the program in the background for this post. The environment had no price data, so every number is 0, but the layout is what I saw every day: functions down the left, the current page on the right, and a log at the bottom telling me what just happened and whether it worked.

## What grew in the first week

Looking back at the commit history, the first week moved fast. Almost every day added one more feature whose job was to make me do one thing less:

| Date | What was added | The chore it removed |
|:--|:--|:--|
| 15 April | Repo opened | Scattered scripts gathered in one place |
| 17 April | Terminal interface, download and daily update | No more remembering which scripts to run each day |
| 18 April | Market tabs, portfolio page, indicators, AI training panel | Non-Taiwan assets fit the same data layout |
| 21 April | Daily briefing, industry filter on the dashboard | No more scanning the movers list by hand after the close |
| from 23 April | Algorithmic trading tool | Ideas could be written as rules and backtested (chapter 2) |
| from 25 April | Reinforcement-learning training | Let a model learn by itself (chapter 6) |

Much of this code I wrote together with an AI coding tool: I decided what each feature was for, how the screen should look and what counted as done; the AI wrote the code; I used it and changed it.

That way of working is what made a week like this possible for one person, and it also planted the later problem of "several ways to do the same thing".

## Making features serve me: it does the chores before I sit down

The core idea of the interface: **I should not have to remember any routine step; the system remembers for me.**

So the first finished feature was data collection. It puts download, update, check, repair and indicator calculation on one page, with one group of buttons for "everything at once" and another for "just this one stock".

[![The data collection page: the top row holds global actions (daily update, intraday update, full history re-download, integrity check for everything, auto-repair for everything, compute all indicators); the middle holds single-stock actions (enter a code, then query status, update, download intraday bars, fill history, check and repair); below is the indicator selection area. The interface is in Chinese.](assets/posts/qtr-1-workbench/tui-data.webp)](assets/posts/qtr-1-workbench/tui-data.webp)

My routine looked roughly like this:

1. **After the close, run the daily batch once.** It refreshes the stock list, updates each stock's daily bars, builds the day's movers briefing, and updates intraday bars. The same thing is one button in the interface. The system remembers the last update date, so a re-run does not download twice.
2. **Open the dashboard and check health.** It lists which stocks were never downloaded, which data is stale, which indicators are missing. If something is wrong, run the integrity check and auto-repair. Only later did I appreciate that this step matters more than any strategy: if the data is wrong for one day, every number downstream is wrong with it.
3. **Read the daily briefing.** The system has already gathered the day's big movers and volume leaders into a file for that date; I just read it.
4. **With an idea, go to charting.** Type any code and a separate chart window opens with moving averages, Bollinger bands, MACD, RSI and the other usual indicators. The chart draws in another process, so the main interface never freezes.
5. **To practise, open the practice tools.** There is one for daily bars and one for 5-minute bars. They release history one bar at a time and hide the future, so I decide to buy or sell as if the market were live, and the system keeps the books with real fees, transaction tax and 1,000-share lots. That practice tool later grew into a separate project, the [trading simulator series](post:col-sim-1-snapshot-protocol).

The other two entries, algorithmic trading and AI training, open heavier tools in their own windows. They are where this series' two roads begin.

Why does "features serving me" matter so much? Because this is a one-person side project, and the time I can give it usually comes in scattered hours.

If every session started with half an hour of checking data, hunting for files and re-running yesterday's work, there would be no time left for thinking. The interface's value is giving me that half hour back.

## A few decisions that kept it standing

As features pile up, a system easily turns into a mess. A few decisions kept this one standing:

**The backend may not touch the interface.** All downloading, computing and bookkeeping code lives in a folder that knows nothing about screens. The terminal interface, the desktop interface and the plain command line all call the same backend.

The same task never gets three implementations, and I can run the daily update from a scheduler without opening any interface.

**Slow work goes to the background.** Downloads and computations can take minutes. The interface hands them to a background thread or another process and puts the result back on screen when done. The interface never freezes waiting for the network.

**Say where the data lives.** At first the data sat inside the project folder. Later several projects needed the same prices, so the data root became a setting. If it is not set, the program refuses to start with an error.

That looks unfriendly, but it blocks a hard-to-find mistake: two machines quietly reading different versions of the data, producing different results, and me blaming the code.

**One folder per stock.** Raw daily bars are stored one file per year; the cleaned data and each indicator are stored separately, next to an integrity record.

The very commit that introduced the first interface says "keep the download format compatible with the old one", because I already had a stock of previously saved data and did not want to throw it away.

## The later cleanup: one task, one implementation

The repo grew fast: more than 300 commits in April and May. I often opened a branch to try a feature and kept it if it worked.

By June the same task had several implementations: indicators computed separately in different tools, three versions of the practice tool, three generations of AI training code.

In June I started a major cleanup. The indicators were consolidated into one core file that everything else calls, with comparison tests confirming the old and new code produce the same numbers; the runnable tools moved into one folder. By August, more than thirty experiment branches had been merged back into a single main line.

That cleanup taught me something I later used again and again in research: **when two places compute the same number, sooner or later they disagree, and usually nobody notices.**

## Once the system existed, the question I wanted to ask

With data that updated itself every day, charts on demand and tools to practise with, the next question came naturally: **can the computer trade for me?**

I thought of two ways, and they became this series' two roads.

[![Series map: chapter 1, building the system, splits into two roads. Road A (I design the strategy) runs through chapter 2 strategy lab UI, chapter 3 the historical record, chapter 4 working principles, chapter 5 what comes next. Road B (let a model learn) runs through chapter 6 setting up DRL and chapter 7 results and verdict. Where both roads meet: public price data plus retail costs did not beat buy-and-hold.](assets/posts/qtr-1-workbench/two-roads-map.en.webp)](assets/posts/qtr-1-workbench/two-roads-map.en.webp)

**Road A: I design the strategy and the computer checks it.** I write the trading rules in my head as conditions a computer understands and backtest them on history.

On this road I first built a strategy-design interface, then found that most good-looking backtests came from the market itself, so I opened several labs whose job was to reject ideas, and ended up with a set of validation rules.

**Road B: give no rules and let a model learn.** Train a trading agent with reinforcement learning (a program that tries things over and over in a simulated environment and learns from rewards) and see whether it can work out when to buy and sell on its own.

At the end, both roads gave the same answer. But that comes later.

## Contents of this series

| Ch. | Topic | In one line |
|:--|:--|:--|
| 1 | Building the system (this post) | One terminal interface that ties data, charts, practice, backtests and AI into a daily workbench |
| 2 | [Strategy lab UI](post:qtr-2-strategy-lab) | How "I think it will go up" became something checkable |
| 3 | [The historical record](post:qtr-3-beta-record) | How much of a common strategy's good result is left after removing the market |
| 4 | [Working principles](post:qtr-4-principles) | What rules remained after several labs rejected a round of ideas |
| 5 | [What comes next](post:qtr-5-next) | Stop hunting for the holy grail; use the research code to check my own ideas |
| 6 | [Setting up DRL](post:qtr-6-drl-setup) | Letting a model learn to trade: environment, reward, training tool |
| 7 | [DRL results and verdict](post:qtr-7-drl-results) | On-policy versus off-policy, a stock the model had never seen, and what next |

Each post on Road A stands on its own, but reading in order is smoother; Road B is shorter and can be read from chapter 6.

For the details of the validation methods, such as how a backtest avoids peeking at the future or how the validation gates are designed, the separate [quant validation series](post:col-qv-0-exec-modes) goes deeper, and this series links to it where needed.

## Where the system stands now

As the repo stands today, the daily update, health check and briefing are still this system's job; the practice tool has moved out into its own project; the algorithmic-trading and AI-training tools are still there, though the research focus later moved elsewhere.

It also has things not done well.

Tests are mostly smoke tests (run once and see if anything breaks), not a full test suite; some tools still keep their own copy of indicator code instead of calling the core; multi-market data (US, Hong Kong, global indices) can be downloaded but is not part of the daily schedule. I know about all of these; they simply rank behind the research.

Looking back, the interface's most important contribution was not any button. It was that every day I worked on the same clean data. The conclusions on the two roads that follow were all reached on that data.
