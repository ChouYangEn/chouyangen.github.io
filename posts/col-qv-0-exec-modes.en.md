A signal computed from the closing price can fill, at the earliest, at the next bar's open. Before May 2026 my backtest engine filled it at the same bar's open, that is, before the signal existed. Every backtest number from that version carried a rent for knowing the future.

This post is the series prequel. It is about one commit that May: tie the fill moment to the signal moment, default to the most conservative mode, and keep the wrong mode as a control.

Background for anyone who has not seen this series. This is my own personal quant research platform; it backtests strategies on daily bars, and its subject is how to reject an idea. It claims no strategy is profitable, and strategy rules, parameters and instruments are never written here. Most code was written by AI coding-agent sessions; I raised the problem and set the direction of the fix and the acceptance criteria. The validation ladder, the new core and the research ledger in later posts all came after September of the same year.

## The problem

The main loop of a daily backtest: for each bar, compute indicators from data up to this bar, evaluate entry and exit conditions, then fill. The problem is step three, which price to fill at.

The easiest code fills at some price of the bar on which the signal appears. If that price is the open while the indicator was computed from this bar's close, the trader is deciding at nine in the morning while looking at the 1:30 pm close.

The error raises nothing and does not make the curve look odd. It only makes every strategy a little better than real, by an amount that depends on how much the signal leans on the close. With no control, "every one is a little better" is the hardest kind of error to notice. How I came to suspect it is lost; the record is one commit message, "stop the trader from peeking at close-based indicators", and I no longer remember.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Fill price as a user option (open, close, average); the framework ignores signal timing | What ordinary backtest frameworks do; the error becomes the user's responsibility and nobody notices |
| Keep one correct fill mode, delete the rest | Clean; the gap between modes, and so the share of return that is look-ahead, can no longer be measured |
| Tie the execution mode to the signal moment, default to the most conservative, label the wrong one WRONG and keep it as a control | Honest default, measurable gap; a cheating path stays in the code |

I took the third. The default is the most conservative because I am a retail trader on daily bars: before the open I cannot see the close, after the close I cannot place that day's order, so filling at the next open is the only mode I can actually execute. The wrong mode stays because the gap between modes is itself a quantity: it says how much of a strategy's backtest return was rent paid by look-ahead.

Not mine to decide this time: the backtest main loop and the indicator engine were kept from the old code; the execution-mode code was implemented by an AI session and I accepted it.

## What I did

### Three execution modes

[![Three execution modes: where the same close-of-bar signal gets filled](assets/posts/col-qv-0-exec-modes/ink-exec-modes.en.svg)](assets/posts/col-qv-0-exec-modes/ink-exec-modes.en.svg)

[![22 synthetic random-walk bars as an illustration (labels in Chinese): the same close signal on bar 9, and where each of the three modes fills; the figure states that the data is synthetic, not a real instrument](assets/posts/col-qv-0-exec-modes/demo-exec-modes.webp)](assets/posts/col-qv-0-exec-modes/demo-exec-modes.webp)

The signal exists only at the close of bar i. The three modes differ only in the fill moment:

- **next_open (default)**: fill at the open of bar i+1. Implemented as a pending flag: when the signal fires at the close of bar i, nothing fills; the flag carries into the next bar, and each bar first settles the previous bar's pending order, then evaluates this bar's new signal. The order cannot be reversed; evaluate first and settle second, and signal and fill can land on the same bar.
- **same_close (priced after hours)**: fill at the close of bar i. Honest for one kind of strategy only, the kind that runs after hours and sends at-close orders. Stops and targets are checked against that bar's high and low, but the fill price is still the close.
- **same_open (the old path)**: fill at the open of bar i. The code comment says WRONG, look-ahead bias; the console menu says "has look-ahead bias, for comparison only".

Two more details. A position still open when the data ends is not force-closed by default, because that closing trade never happened in the real world; counting it is a deliberate choice, and the trade log marks it "end of data". Slippage is always added in the adverse direction (buys up, sells down, default 0) and is a separate parameter, not folded into the fill price, so the effect of cost and the effect of fill semantics can be told apart.

### The instruction that looks into the future

The same commit dealt with the indicator engine's shift operation: looking back n bars is normal use, but it also accepts a negative number, looking forward n bars. The code comment labels a negative shift a future-data leak and keeps it unblocked.

The reason is the same as for keeping same_open: I need a deliberately cheating control to measure what cheating buys. If a strategy's backtest return is close to its cheating version's, the return most likely comes from cheating. The idea later grew into the canary tests in the [new-core post](post:col-qv-2-autopsy): plant look-ahead on purpose and confirm the audit catches it.

## How far it is verified

Verification at the time was thin:

- After the change, the same batch of strategies produced different results under next_open and same_open. That was the only difference I could see at the time, by eye; it was not kept as a test, and the size of the gap was not recorded.
- The commit touched 5 files, +152/−26 lines; another commit the same day made the mode a parameter. No automated test proved the three modes give different results; the gap is written in the project's "not done yet" list.

Not verified:

- No random-entry control. I knew the execution mode was now right; I did not know whether anything was left in the strategies after the fix. That was added in August of the same year.
- Repainting indicators (those that use later highs and lows to move earlier turning points) were not blocked. That look-ahead happens inside the indicator, not at the fill, so it survives next_open; the as-of audit caught it later. Other look-ahead sources were only audited systematically in mid-September, which listed 15 of them.
- same_close checks stops against the high and low but fills at the close, which understates stop slippage on volatile instruments. I know; I did not measure it.

Against the literature, afterwards: backtest textbooks call this look-ahead bias, and the standard prescription is exactly "signal at t, fill at t+1". All I did was turn it from the user's responsibility into the default in my own engine, and keep the wrong path as a ruler.

## Costs and what is not done

- The default became conservative and every old strategy's numbers got worse together; for a while it looked as if I had broken the platform.
- Any old number quoted later has to be checked first for which mode produced it.
- Keeping same_open and the negative shift means keeping two cheating paths.
- The new core in September of the same year refuses same_open outright: compatibility mode computes it in order to reproduce the old engine bit for bit, the new mode raises. "Keep it as a ruler" was a transitional decision.
- same_close must be chosen deliberately, and the choice has to be stated in the report.

## Next

With the fill moment fixed, a strategy is no longer guaranteed to cheat; that does not mean there is anything in it. The [next post](post:col-qv-1-ladder) is about how "is there anything in it" later became a ladder of seven gates, each with its conditions fixed in advance.
