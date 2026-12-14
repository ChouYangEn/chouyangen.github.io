A signal computed from the closing price: what is the earliest moment it can be filled?

The answer is dull: the open of the next bar. But before May 2026, my backtest engine's answer was "the open of this bar", that is, a fill at a moment when the signal did not yet exist. Every backtest number from that version carried an invisible rent: the rent of knowing the future.

This post is the prequel to the series. The validation ladder, the bit-for-bit comparison and the research ledger in the later posts are all from September onward; this one is about a single commit on 11 May, and it fixed the most basic thing of all: **a fill cannot happen before the moment the signal exists.**

(As usual: no strategy rules, parameters or instruments, and no claim that any strategy is profitable. That commit was implemented by an AI session; the problem was raised by me. "I" below means the person who decided and accepted.)

## The problem

The main loop of a daily-bar backtest looks roughly like this: for each bar, compute the indicators from the data up to this bar, evaluate the entry and exit conditions, then fill. The trouble is in the third step: **fill at which price?**

The laziest implementation fills on the same bar where the signal fires, at some price of that bar. If that price is the open, it goes wrong: the indicator was computed from this bar's close, and the close does not exist at the open. The trader is effectively deciding at nine in the morning while looking at the half-past-one closing price.

This mistake raises no error, and the equity curve does not look odd. It only makes every strategy a little better than it really is; how much better depends on how much the signal leans on the close. And "every one a little better" is exactly the kind of mistake that is hardest to notice, because there is no control.

How it was discovered survives only as the commit message: "prevent the trader cheating by looking at indicators computed from the close". I no longer remember which batch of results raised the suspicion, and the documents do not say. So what this post can cover is what was fixed, how, and what was not verified at the time.

## What is usually done, and what I did

A typical backtesting framework gives you a "fill price" option: open, close, average, custom. Which one is the user's business; the framework does not care when the signal was computed.

Two things I did differently:

1. **Tie "fill at which price of which bar" to "when the signal exists"**, as one parameter called the execution mode, with the most conservative one as the default.
2. **Keep the wrong mode, labelled WRONG, instead of deleting it.** Because the gap between old and new modes is itself a measurement: it tells me how much of a strategy's backtest return is rent paid for knowing the future.

## Three execution modes

[![Three execution modes: where the same close-of-bar signal gets filled](assets/posts/col-qv-0-exec-modes/ink-exec-modes.en.svg)](assets/posts/col-qv-0-exec-modes/ink-exec-modes.en.svg)

[![22 synthetic random-walk bars as an illustration (labels in Chinese): the same close signal on bar 9, and where each of the three modes fills; the figure states that the data is synthetic, not a real instrument](assets/posts/col-qv-0-exec-modes/demo-exec-modes.webp)](assets/posts/col-qv-0-exec-modes/demo-exec-modes.webp)

The signal is only known at the close of bar i. The three modes differ only in the fill moment:

- **next_open (default)**: fill at the open of bar i+1. In code it is a pending flag: when the signal fires at the close of bar i, nothing is filled, the flag is carried to the next bar; at the start of every bar, pending orders from the previous bar are settled first, and only then is this bar's new signal evaluated. The order cannot be reversed: evaluate first and settle after, and a signal and its fill can land on the same bar.
- **same_close (after-hours pricing)**: fill at the close of bar i. This is honest in one situation: a strategy that runs after the close and orders at the closing price anyway (markets have at-the-close order types for this). Stop and target checks use that bar's high and low, but the fill price stays the close; it does not pretend to exit at some intraday price.
- **same_open (legacy path)**: fill at the open of bar i. The code comment is blunt: WRONG, look-ahead bias, the close signal does not exist at the open; kept for comparison only. The console menu says the same: "has look-ahead bias, for comparison only".

Two more details:

- **A position still open when the data ends is not force-closed by default.** The usual practice is to close it at the last bar's close and count it in the P&L; here it is left open by default, because that "exit" never happened in the real world. Counting it is a deliberate choice, and the trade record then labels it "end of data" rather than a normal exit.
- **Slippage is always applied against the trader**: buys pay more, sells receive less, default 0. It is a parameter, not baked into the fill price, so that the effect of "cost" and of "fill semantics" can be told apart.

Why is the most conservative one the default? Because I am a retail trader on daily bars. I cannot see the close before the open, and I cannot place today's order after the close. next_open is the only mode I can actually execute; the other two are "doable with a specific order type" and "not doable". The default should be the doable one; the others must be chosen deliberately.

## What look-ahead is: an instruction that looks forward

The same commit dealt with one more thing. The indicator engine has a "shift" operation: looking back n bars is the normal use. But it also accepts a negative number, looking forward n bars. The code comment marks this case: a negative shift is a future leak, kept "for backtesting awareness".

I did not block the negative shift. The reason is the same as for keeping same_open: I need a deliberately cheating control to measure how much cheating buys. If a strategy's backtest return is about the same as its cheating version, the return probably comes from the cheating; if they differ a lot, at least the signal itself has something in it. That idea later grew into the canary tests in [the second post](post:col-qv-2-autopsy): plant look-ahead on purpose and confirm the audit catches it.

## How I knew it was right

Verification at the time was thin, and I write it as it was:

- After the change, the same batch of strategies gave different results under next_open and same_open. That was the only difference I could see at the time, and I saw it by eye.
- The commit touched 5 files, 152 lines added and 26 removed; another commit the same day made the two modes a parameter. There was no automated test proving that the three modes give different results. That gap is written in the project document under "not done yet".
- There was no random-entry control. So I knew the execution mode was now right; I did not know whether, once it was right, the strategies had anything left. That came only in August.
- One class of indicator (the repainting kind, which uses later highs and lows to move earlier turning points) was not blocked in this version. Such indicators still look ahead under next_open, because the look-ahead happens inside the indicator, not at the fill. They were caught later, by the as-of audit.

Checked against the literature afterwards: this is in every backtesting textbook as look-ahead bias, and the standard prescription is "signal at t, fill at t+1". I invented nothing; in my own engine I turned it from the user's responsibility into the default, and kept the wrong path as a ruler.

## Consequences

What it bought:

- Every backtest number since is computed under next_open by default. To quote an old number, first check which mode computed it.
- "How much do the old and new modes differ" became a computable quantity, later used to drop several strategies whose entire return came from the fill moment.

What it cost:

- The default became conservative, and every old strategy's numbers got worse at once. For a while it looked as if I had broken the platform.
- Keeping same_open and the negative shift meant keeping two loaded guns. The new core (September) simply refuses same_open: compatibility mode computes it in order to reproduce the old engine bit for bit, and the new mode raises an error. "Kept as a ruler" in this post was a transitional decision, not the final shape.

## Not yet verified

- "The two modes give different results" was checked by eye and never captured as a test; how much they differed was not recorded either.
- The other look-ahead sources in the May version (repainting indicators, data published after the close) were not systematically surveyed; that was done in the engine audit before the mid-September re-cut of the platform, which listed 15 items.
- Under same_close's simplification (stops checked against the high and low, but filled at the close), stop slippage is underestimated for high-volatility instruments. I know this; I have not measured it.

## What a senior engineer would ask

**Isn't this backtesting 101?**
Yes. That is why it opens the series: every validation mechanism that follows rests on "no fill before the signal" being right first. It is 101, and before May my engine had it wrong.

**Why not just delete the wrong mode?**
Because the gap is information. Delete it and "how much of this strategy's return comes from look-ahead" can no longer be measured. Once better rulers existed (canaries, the as-of audit), it could go. The new core did remove it.

**Is same_close honest or not?**
Honest for strategies that place at-the-close orders after hours; not honest for the rest. So it is not the default, it must be chosen deliberately, and the choice must appear in the report.

**Did you do this, or did the AI?**
I raised the problem (how I found it is not on record); the direction of the fix (tie signal time to fill time, default to the most conservative, keep the wrong one as a control) was mine; the code was written by an AI session and accepted by me.

## Next

A correct fill moment only means the strategy is no longer cheating by construction; it does not mean there is anything there. [The next post](post:col-qv-1-ladder) is about how "is there anything there" later became a ladder of seven gates, each with its condition fixed in advance.
