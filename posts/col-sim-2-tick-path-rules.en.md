A bar is only four numbers: open, high, low, close. The user buys one contract inside this bar (a long position) and sets a stop and a target: if price falls to the stop the position closes at a loss automatically, if it rises to the target it closes at a profit. The stop sits above the low and the target below the high, so both are reachable. Historical data records only the high and the low, not which came first; yet hitting the stop first is a loss and hitting the target first is a gain. The simulator must give an answer, and the same bar played twice must give the same answer, or the practice record means nothing.

This post is about the invariants the backend keeps when it expands a bar into a run of ticks (one step of price each), how each of three playback paces walks, which way slippage goes, and which test guards which rule. The three timeframes were split in August, the three playback-pace fixes came in late October, and the test figures at the end are from December.

Background for anyone new here. This is a local trading-practice tool I built for myself that replays historical bars one at a time for order practice; the post on [the snapshot protocol and (ts, price) positioning](post:col-sim-1-snapshot-protocol) explains that the frontend only paints while state lives in the backend. Most code was written by several Claude Code sessions; the invariants, the test list and the acceptance were mine. The bars come from sample data.

## The problem

The user watches a forming bar: the price moves tick by tick, an order fills on one tick, a stop fires on another. The backend has to generate a run of ticks for every base bar (the bar the engine advances by at each step) and the frontend repaints per tick. How that run is generated decides three things: the fill price, which of stop and target fires first within one bar, and whether the practice result is reproducible.

Four constraints. There is no tick data; the source is minute or daily CSV, so the path in between is always synthetic. There are three playback paces: "direct close" finishes a bar in one tick, "fast convergence" visits the extremes but quickly, "virtual wobble" imitates intraday jitter, and the three mean different things. People react in real time: a backtest can settle it afterwards with a worst-case convention, a simulator cannot, because the person is placing orders while watching ticks, and the path is part of the practice. It must be reproducible, or "I got stopped out here last time" cannot be checked; for now only the direct-close and fast-convergence paces are backed by tests.

## What was mine to decide

Backtest frameworks usually handle "stop and target both reachable in one bar" with one of two conventions; I added a third:

| Approach | Cost |
|:--|:--|
| Assume the worst case (stop first) | An after-the-fact convention; it yields a number, not a path a person can watch |
| Guess a polyline from the open-to-close direction | Also after the fact, and still no "forming" process |
| Tie how the path walks to the playback pace: real-extreme paces walk a fixed order, only virtual wobble synthesises randomness | The order is a convention, not the truth; the random path is not calibrated to real ticks |

I took the third. Randomness belongs only to the virtual-wobble mode; a user who picks fast convergence wants the four prices this bar actually visited.

Mine: the five invariants, the fixed extreme order, slippage always adverse, finishing the current bar on pause, and that these rules be guarded by tests (the pause rule does not have one yet). Written by AI sessions: the two path functions and their constants, the `tick_delays` time allocation, resampling, and the slippage formula's implementation.

## What I did

### Five invariants, two path functions

[![One base bar expanded into a tick path: on the left a bar that is only four numbers with the stop and target of a long trade, in the middle extremes_path walking four points in a fixed order, on the right the synthetic random tick_path, with the five invariants listed below](assets/posts/col-sim-2-tick-path-rules/ink-tick-path.en.svg)](assets/posts/col-sim-2-tick-path-rules/ink-tick-path.en.svg)

Every synthetic path must satisfy `path[0] == open`, `path[-1] == close`, `max(path) == high`, `min(path) == low`, and stay within `[low, high]` throughout. A path with Gaussian noise does not naturally "touch the high exactly and never exceed it"; the last step has to force the extremes and requantise to the tick size.

`extremes_path`, shared by direct close and fast convergence: open → first extreme → second extreme → close, all four points the bar's real open, high, low and close with no synthetic points between. The order is fixed: a bullish bar (close above open) probes the low before attacking the high, a bearish bar spikes high before selling off. The two paces differ only in timing, direct close with `spread=0` and a one-beat pause after the close, fast convergence with one beat divided by `fast_factor` and no pause. Computing the same bar twice gives the same path point for point.

`tick_path`, for virtual wobble only: the same four anchors, with steps proportional to the move inserted between them, Gaussian noise of `sigma = (high − low) × intensity × 0.22`, clipped to `[low, high]`, each segment ending exactly on its anchor; a pullback anchor is inserted when the range is large enough. Timing comes from `tick_delays`: log-normal weights, a 10% chance of a pause, a longer look at the first tick of a bar (×2.2), and the day's opening bar slowed overall.

This split came from a fix. Before it, fast convergence reversed the order of the two extremes with 35% probability, a design meant to add a little uncertainty so it would look more real; the result was that the same bar played twice hit the stop first once and the target first once. The mistake was ranking "looks real" above "reproducible", so it was removed. The same day fixed two bugs where a display name had changed and the program's meaning had not followed: "direct close" used to run `tick_path` with delay 0, so fills were decided on a synthetic path nobody could see, and it now walks `extremes_path`; and the fast-convergence factor `fast_factor` was adjustable on the panel while the playback loop never read it. The internal keys of the paces were not changed (`direct` / `wobble` / `fast`), which makes this kind of mistake the easiest to repeat.

### Three timeframes: source, base, timeframe

The engine originally hard-coded 1-minute bars for data, stepping and aggregation alike. Later stock data went in and the semantics broke, because Taiwan equities only come in 5, 10, 30, 60-minute and daily bars. The fix split it into three timeframes with the rule that the file's own `source_tf` ≤ the `base_tf` the engine steps and generates movement in (called the base bar below) ≤ the practice bar the user sees, `timeframe`, and the base timeframe must divide the practice timeframe evenly.

[![Toolbar: 5-minute bars, 1-minute base, 30 reference bars; one of three playback paces (direct close, virtual wobble, fast convergence)](assets/posts/col-sim-2-tick-path-rules/topbar.webp)](assets/posts/col-sim-2-tick-path-rules/topbar.webp)

The toolbar shows exactly these three: 5-minute practice bars, 1-minute base, a 30-bar reference window. Three rules follow. Aggregation aligns to the wall clock, grouping by `ts // 60 // n`, so missing minutes and market closures never shift a bar, and each practice bar carries `src=(start, end)` back to base indices. The number of practice bars may not be derived by a fixed ratio: with gaps in the data, the base bars covered by one practice bar do not equal `timeframe / base_tf`; a measured stretch of crypto data needed 90 five-minute bars, and taking 90 × 5 base bars by the ratio and aggregating them cut 122. Each base bar's time budget is `bar_interval_sec` (how many seconds one practice bar plays for) divided by the base bars this practice bar actually covers.

### Slippage always adverse; pause finishes the bar

Slippage is how far the fill price lands from the price on screen. The fill rules are written at the top of `backend/trading.py`: slippage = `(tick_size + recent mean tick move × U(0.5, 2)) × slip_factor`, so the faster the tape, the more chasing costs.

- Market and breakout orders (orders that trigger when price crosses a set level): fill at the current tick price plus adverse slippage.
- True limit orders: fill at their own price and are never improved.
- A triggered stop exits as a market order and pays slippage; a target behaves as a limit and pays none.
- Within one tick the stop is checked first and the target second, and if the stop fires the target is not looked at.

Decimal places were a trap: `tick_size` derives from the price's decimal places, and the old version "guessed from the first 500 bars", so an adjusted price such as `33.42904281616211` was read as 6 places, `tick_size` became 0.000001 and slippage was zero, meaning orders cost nothing. Decimal places now come from the instrument profile, with `instruments.detect_decimals` only as a fallback when the profile omits them.

A round is "flat → in a position → flat again"; when the position returns to zero `round_closed` is emitted, the engine sets the pause reason to `round_review` and stops for the person to review, and the frontend resumes only after the review queue is cleared. On pause the current base bar is played out immediately rather than stopped mid-bar, otherwise resuming replays the same bar and pending orders trigger twice. That rule is written at the top of `engine.py`; none of the tests listed below targets it.

## How far it is verified

- Five invariants → `test_tick_path_invariants`, `test_extremes_path_invariants`, 300 random OHLC sets each; the latter also checks the same bar twice is identical and that direct close and fast convergence give the same path (`assert fp == dp`).
- Time budget sums to the budget → `test_tick_delays`.
- Market-order slippage adverse → `test_market_order_slippage_adverse`; breakout orders and stops → `test_stop_order_and_sl`; targets pay no slippage → `test_tp_no_slippage`.
- Wall-clock alignment, incremental extension equals full recompute → `test_resample_alignment`, `test_incremental_append_matches_full_resample`.
- Practice-bar count is not derived by ratio (90 vs 122) → `tests/instruments_test.py`.
- Round lifecycle and lot budget → `test_round_lifecycle`, `test_round_budget_rejects_pending`; only the active fork advances → `test_fork_independence`.

`smoke_test.py` finishes with 4,132 assertions (on my machine); that counts assertions, a different measure from the "29 items" in the snapshot-protocol post.

Not verified:

- The scope of reproducibility: the tests prove that under direct close and fast convergence the same bar computed twice gives the same path point for point. Whether virtual wobble's noise and random pauses, and the random multiplier U(0.5, 2) in the slippage formula, give the same result on replay is not guarded by any test.
- The extreme order "bullish probes the low first" is a heuristic, and without tick data I cannot measure how often it is wrong; what it buys is reproducibility, with no claim of correctness.
- Virtual wobble's noise and pauses were never calibrated against real tick data.

## Costs and what is not done

- The slippage model is coarse: no volume, no partial fills, no order book; it only guarantees the direction is adverse and the size tracks volatility.
- Constants such as `intensity`, the 0.22 in `sigma` and ×2.2 have no basis beyond looking right.
- The three paces keep their old internal keys, so the mapping from display name to meaning has to be remembered in documents.

## Next

The [next post](post:col-sim-3-registries-and-wizard) leaves the engine for the frontend: how 66 tools and 19 settings were collected into three registries without a framework, and why a 4-step wizard replaced the tabs.
