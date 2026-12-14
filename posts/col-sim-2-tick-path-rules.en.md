A bar is only four numbers: open, high, low, close. The user has a long position inside this bar, with the stop above the low and the target below the high, so both are reachable. When the bar finishes playing, did they win or lose?

The historical data holds no answer; four numbers cannot tell you which extreme came first. But the simulator must give an answer, and the same bar played twice must give the same answer, or the practice record means nothing. This post is about the most critical piece of the backend's "drawing": the iron rules a base bar must obey when expanded into a tick path, how the three playback paces each walk it, which direction slippage goes, and which test guards which rule.

As usual, three things first: most of the code was written by several Claude Code sessions; the invariants, the test list and acceptance were mine. Dates follow the design documents. The bars in this post come from sample data. And this is not quant research: there are no signals and no strategies here, only "how the tool plays one bar".

## The problem: what happened between the four numbers

Playing a bar is not throwing four numbers onto the screen. The user watches a bar "forming": the price moves tick by tick, a pending order fills on one of those ticks, a stop fires on another. The backend has to generate a sequence of ticks for every base bar, and the frontend repaints on each one.

How that sequence is generated decides three things: the fill price, which of stop and target fires first inside the same bar, and whether the practice result can be reproduced.

## Constraints

- **No tick data.** The sources are minute or daily bars in CSV; the path in between is necessarily synthetic.
- **Three playback paces.** "Direct close" finishes a bar in one jump, "fast convergence" walks through the extremes quickly, "virtual wobble" imitates intraday jitter. Their meanings differ and cannot be served by one random generator.
- **A person reacts in real time.** A backtest can settle things afterwards with a "worst case" convention; a simulator cannot, because the person is placing orders while watching the ticks, and the path itself is part of the practice.
- **Reproducibility.** The same question, the same bar, played a second time must match the first, or "I got stopped out here last time" cannot be checked.

## Five invariants

However a path is synthesised, every path must satisfy five conditions:

[![One base bar expanded into a tick path: on the left a bar that is only four numbers with the stop and target of a long trade, in the middle extremes_path walking four points in a fixed order, on the right the synthetic random tick_path, with the five invariants listed below](assets/posts/col-sim-2-tick-path-rules/ink-tick-path.en.svg)](assets/posts/col-sim-2-tick-path-rules/ink-tick-path.en.svg)

`path[0] == open`, `path[-1] == close`, `max(path) == high`, `min(path) == low`, and never outside `[low, high]`. These are written in the backend's AGENTS.md, both path functions must obey them, and `tests/smoke_test.py` runs each against 300 random OHLC sets. They look obvious, but "the maximum touches high exactly and never exceeds it" is not naturally true of a path with Gaussian noise; it has to be forced in a final step that pins the extremes and re-quantises to the tick size.

## What is usually done, and what I did

Backtesting frameworks handle "both stop and target touched in the same bar" with one of two conventions: assume the worst case (stop first), or guess a polyline from the open-to-close direction. Both are **after-the-fact** conventions; they yield a number, not a path that can be played for a person.

I tied "how the path walks" to "the playback pace" and split it into two functions:

**`extremes_path`** (shared by direct close and fast convergence): open → first extreme → second extreme → close, where all four points are the bar's real O/H/L/C and there is no synthetic point in between. The order is **fixed**: a bullish bar probes the low first and then attacks the high, a bearish bar spikes up first and then sells off. The two paces differ only in how time is allocated: direct close uses `spread=0` and pauses one beat after finishing; fast convergence uses `spread = one beat ÷ fast_factor` with no pause. Computing the same bar twice yields the same path point by point, and the test asserts `fp == dp` directly.

**`tick_path`** (virtual wobble only): the same four anchors, but between them it inserts a number of steps proportional to the move, adds Gaussian noise with `sigma = (high − low) × intensity × 0.22`, clips to `[low, high]`, and makes the end of every segment land exactly on its anchor; when the move is violent enough it inserts pullback anchors. Timing comes from `tick_delays`: log-normal weights, a 10% chance of a pause, a longer look at the first tick after a bar opens (×2.2), and the first bar of the day slowed down overall (budget ×1.6).

The contrast between the two is the core judgement of this post: **randomness belongs to the wobble mode, not to the "real extremes" modes.** When the user picks fast convergence they want "the four prices this bar really went through", not a dice roll.

## The fix of 2026-10-29: the 35% flip

That judgement was not there from the start. Before 2026-10-29 the path used by fast convergence flipped the extreme order with 35% probability; the thinking at the time was "a little uncertainty feels more real". The result was that the same bar played twice could hit the stop once and the target once, the practice result was not reproducible, and the definition of "fast" was supposed to be "the real extremes" anyway.

Two related things were fixed the same day. Direct close used to run `tick_path` with every delay set to zero, which meant fills were judged on a **synthetic** path that the person simply could not see; it now walks `extremes_path`, and fills are judged only against the four real prices. And `fast_factor` was a dead setting: adjustable in the panel, never read by the playback loop. After the fix it is a real multiplier.

The common root cause of all three: the "display name" and the "meaning" of a playback pace are two different things, and the display names were changed first while the meanings caught up later. The hand-over document puts this item first because the internal keys were never renamed (still `direct` / `wobble` / `fast`), which makes it the easiest mistake to repeat.

## Three timeframes: source, base, timeframe

Before 2026-08-09 the engine hard-coded "1-minute bars": the data was 1-minute, the engine advanced 1 minute at a time, and the practice bar the user saw was aggregated from 1-minute bars. The day stock data was fed in, the whole meaning broke: Taiwanese stocks come in 5, 10, 30, 60-minute and daily bars, with no 1-minute series.

The fix was to separate three timeframes and require `source_tf` (the file itself) ≤ `base_tf` (the unit the engine advances and generates movement in) ≤ `timeframe` (the practice bar the user sees), with base dividing practice evenly.

[![Toolbar: 5-minute bars, 1-minute base, 30 reference bars; one of three playback paces (direct close, virtual wobble, fast convergence)](assets/posts/col-sim-2-tick-path-rules/topbar.webp)](assets/posts/col-sim-2-tick-path-rules/topbar.webp)

The toolbar above shows exactly these three: a 5-minute practice bar, a 1-minute base, 30 bars of reference. Separating them brought three more rules with it:

- **Aggregation aligns to the wall clock** (`ts // 60 // n`), so missing minutes and market closures do not shift bars; every practice bar carries `src=(start, end)` pointing back to base indices, which the engine uses to cut the "forming" bar.
- **"How many practice bars" must never be computed as "base bars ÷ ratio".** When the data has gaps (weekends, closures, missing minutes), the number of base bars inside one practice bar is not `timeframe / base_tf`. A stretch of cryptocurrency data that measured 90 five-minute bars would have been cut into 122 by multiplication; that is my own measurement, and `tests/instruments_test.py` guards it.
- **The time budget per base bar** is `bar_interval_sec ÷ the number of base bars this practice bar actually covers`, not divided by the ratio.

## Slippage is always against the trader

How a fill price is computed is another set of iron rules, written at the top of `backend/trading.py`:

- Slippage = `(tick_size + mean recent tick move × U(0.5, 2)) × slip_factor`. The faster the market jumps, the more chasing costs; that is deliberate.
- Market and breakout orders fill at "the current tick price plus slippage in the adverse direction".
- A true limit order fills at its own price and is never given a better one.
- A triggered stop exits as a market order (takes slippage); a target exits as a limit (fills at the target price, no slippage).
- Within one tick the stop is checked before the target; if the stop holds, the target is not examined.

Decimal places were the trap in this area. `tick_size` derives from the price's decimal count, and the old version guessed it from "the first 500 bars"; on adjusted stock prices such as `33.42904281616211` it guessed 6 places, `tick_size` became 0.000001, and slippage was effectively zero. Decimals now come from the instrument profile (`instruments.detect_decimals` is only a fallback when the profile does not say), and guessing is forbidden.

## Rounds, and what pausing means

A round is "flat → entry → back to flat". When the position returns to zero, `process_tick` emits `round_closed`; the engine sets the pause reason to `round_review` and stops so the person can review the round; the frontend resumes only after the review queue is empty.

Pausing itself has a rule that is easy to miss: **when pausing, the current base bar is played to the end immediately (without sleeping)** rather than stopping halfway. Otherwise the same bar would replay on resume and pending orders would trigger twice. This is pinned in one sentence at the top of `engine.py`, earlier than any test.

## Verification: which rule belongs to which test

- The five path invariants → `test_tick_path_invariants`, `test_extremes_path_invariants` (300 random cases each; the latter also checks that the same bar twice is identical and that direct close and fast convergence share the path).
- Delays sum to the budget → `test_tick_delays`.
- Market-order slippage is adverse → `test_market_order_slippage_adverse`; breakout orders and stops → `test_stop_order_and_sl`; targets take no slippage → `test_tp_no_slippage`.
- Wall-clock aggregation, and incremental extension matching a full recompute → `test_resample_alignment`, `test_incremental_append_matches_full_resample`.
- Group counts are not divided out → `tests/instruments_test.py`.
- Round lifecycle and lot budget → `test_round_lifecycle`, `test_round_budget_rejects_pending`.
- Only the active fork advances → `test_fork_independence`.

A full `smoke_test.py` run is 4,132 assertions (as run on my machine on 2026-12-14).

## Costs, and what was not done

**The order is a convention, not the truth.** "A bullish bar probes the low first" is a heuristic; without tick data I cannot measure how often it is wrong. Its value is reproducibility, not correctness.

**Virtual wobble is synthetic.** Gaussian noise with log-normal pauses looks like intraday jitter, but it was never calibrated against any real tick data; constants such as `intensity`, `0.22` and `×2.2` were tuned until they looked right.

**The slippage model is crude.** No volume, no partial fills, no order book. It guarantees only that the direction is adverse and the size scales with volatility.

**The 35% was put there on purpose, not by accident.** It was added to "feel more real"; only later did I admit that "feels real" and "reproducible" conflict in this mode, and that this mode must choose the latter.

The next post leaves the engine and looks at how the frontend, without a framework, folds 66 tools and 19 settings into three registries, and why a 4-step wizard replaced the tabs — [three registries and the 4-step wizard](post:col-sim-3-registries-and-wizard). The previous post is [the snapshot protocol and (ts, price) positioning](post:col-sim-1-snapshot-protocol).
