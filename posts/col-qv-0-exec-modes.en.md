A backtest replays a trading strategy on historical prices to see what it would have made. A good number need not come from the strategy itself. It may be luck: try a hundred combinations and a few look good on history by chance. It may be the market rising while the strategy rides along, which is beta (the market's overall return). Or the program may have peeked at the future. What remains after removing all of that, the return that belongs to the strategy itself, is alpha. This series is about how I separated them, layer by layer.

This is my own personal quant research platform. It backtests on daily bars, claims no strategy is profitable, and never writes strategy rules, parameters or instruments. Most code was written by sessions of the AI coding tool Claude Code (one conversation is one instance with no memory); the rules, rulings and acceptance are mine. My standard of success was not finding a profitable strategy but being able to say, for any number, which engine version, which data and which gate it has not yet been rejected at, with the number of attempts impossible to deny. What I reached: each of the 107 strategy variants in the ledger can be traced to the gate where it stopped and why; the only positive result in the old labs was traced to a mis-spliced quote series; the new backtest core reproduces 2,148 results of the old engine bit for bit. At the November close no research line was confirmed to beat buy-and-hold under retail costs, so what the project produced is a process that rejects ideas cheaply and a list of directions no longer worth trying.

The six posts are ordered by layer, not by time. In time: in May I fixed the fill moment (this post); from July to September three labs closed with negative results, written up in [the three labs that were shut down](post:col-qv-8-old-lab-negatives), which is where to start if you want to see why the process took this shape; in mid-September the seven-gate ladder, the new backtest core and the research ledger were set; in November the first round of research finished and was summarised. This post deals with the lowest kind of false return: peeking at the future.

## The problem

The main loop of a daily backtest: for each bar (one bar holds one day's open, high, low and close), compute indicators from data up to this bar, evaluate entry and exit conditions, then fill. The problem is step three, which price to fill at.

A signal computed from the close can fill, at the earliest, at the next bar's open. My engine filled it at the same bar's open, like deciding at nine in the morning while looking at the 1:30 pm close. This is look-ahead bias: using data that could not be known at the moment of the decision. Every backtest number from that version carried a rent for peeking at the future.

The error raises nothing and does not make the curve look odd. It only makes every strategy a little better than real, by an amount that depends on how much the signal leans on the close. No record of how I came to suspect it survives, only the message of the fixing commit (one recorded change in git): "stop the trader from peeking at close-based indicators".

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Fill price as a user option (open, close, average); the framework ignores signal timing | What ordinary backtest frameworks do; the error becomes the user's responsibility and nobody notices |
| Keep one correct fill mode, delete the rest | Clean; the gap between modes, and so the share of return that is look-ahead, can no longer be measured |
| Tie the execution mode to the signal moment, default to the most conservative, label the wrong one WRONG and keep it as a control | Honest default, measurable gap; a cheating path stays in the code |

I took the third. The default is the most conservative because I am a retail trader on daily bars: before the open I cannot see the close, after the close I cannot place that day's order, so filling at the next open is the only mode I can actually execute. The wrong mode stayed because the plan was to use the gap between modes to measure how much of a strategy's return was rent paid by look-ahead; that measurement was never made.

Not mine to decide this time: the main loop and the indicator engine were kept from the old code; the execution modes were implemented by an AI session and accepted by me.

## What I did

### Three execution modes

[![Three execution modes: where the same close-of-bar signal gets filled](assets/posts/col-qv-0-exec-modes/ink-exec-modes.en.svg)](assets/posts/col-qv-0-exec-modes/ink-exec-modes.en.svg)

[![22 synthetic random-walk bars as an illustration (labels in Chinese): the same close signal on bar 9, and where each of the three modes fills; the figure states that the data is synthetic, not a real instrument](assets/posts/col-qv-0-exec-modes/demo-exec-modes.webp)](assets/posts/col-qv-0-exec-modes/demo-exec-modes.webp)

The signal exists only at the close of bar i; the three modes differ only in the fill moment. The second figure shows it on synthetic data: the signal appears at the close of bar 9, next_open fills at the open of bar 10, same_close at the close of bar 9, and same_open at the open of bar 9, before the signal exists.

- **next_open (default)**: fill at the open of bar i+1. Implemented as a pending flag: when the signal fires at the close of bar i, nothing fills; the flag carries into the next bar, and each bar first settles the previous bar's pending order, then evaluates this bar's new signal. The order cannot be reversed; evaluate first and settle second, and signal and fill can land on the same bar.
- **same_close (priced after hours)**: fill at the close of bar i. Honest only for strategies that already run after hours and send at-close orders.
- **same_open (the old path)**: fill at the open of bar i. The code comment and the console menu both mark it as look-ahead, for comparison only.

Also, a position still open when the data ends is not force-closed by default, because that closing trade never happened in the real world; slippage is always added in the adverse direction and is a separate parameter, not folded into the fill price.

### The instruction that looks into the future

The same commit dealt with the indicator engine's shift operation: looking back n bars is normal use, and it also accepts a negative number, looking forward. The code comment labels a negative shift a future-data leak and keeps it unblocked.

The reason is the same as for keeping same_open: keep a deliberately cheating control. The idea later grew into the canary tests in [the post on the false-positive autopsy and the new backtest core](post:col-qv-2-autopsy): plant look-ahead on purpose and confirm the checks catch it.

## How far it is verified

Verification at the time was thin: the same batch of strategies produced different results under next_open and same_open, seen by eye, not kept as a test, and the size of the gap was not recorded. No automated test proved the three modes give different results; the gap is written in the project's "not done yet" list.

Not verified:

- The reason for keeping same_open was to measure the look-ahead rent, and that was never measured. The new core later refused same_open outright, which closed that path.
- No random-entry control (a control group with entry times randomised and everything else unchanged). Whether anything was left in the strategies after the fix was unknown until the old-indicator lab added a control.
- Repainting indicators (those that use later highs and lows to move earlier turning points) were not blocked. That look-ahead happens inside the indicator, so it survives next_open; it was caught later by the new core's audit (cut off future data, and the indicator result must not change).

The textbook prescription is exactly "signal at t, fill at t+1"; what I did was turn it from the user's responsibility into the default in my own engine.

## Costs and what is not done

- The default became conservative and every old strategy's numbers got worse together; for a while it looked as if I had broken the platform.
- Keeping same_open and the negative shift means keeping two cheating paths.
- The new core's compatibility mode computes same_open in order to reproduce the old engine bit for bit; the new mode raises. "Keep it as a ruler" was a transitional decision.
- same_close must be chosen deliberately and stated in the report; it checks stops against the high and low but fills at the close, which understates stop slippage on volatile instruments, unmeasured.

## Next

With the fill moment fixed, a strategy is no longer guaranteed to cheat; that does not mean there is anything in it. [The post on the seven-gate validation ladder](post:col-qv-1-ladder) is about how "is there anything in it" later became a ladder of seven gates, each with its conditions fixed in advance.
