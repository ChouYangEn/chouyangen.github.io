A bar is only four numbers: open, high, low, close. The user has a long order in this bar with a stop above the low and a target below the high, and both are reachable. Historical data cannot say which of high and low came first, but the simulator must give an answer, and the same bar played twice must give the same answer, or the practice record means nothing.

This post is about the invariants the backend keeps when it expands a bar into a run of ticks, how each of three playback paces walks, which way slippage goes, and which test guards which rule.

Background for anyone new here. This is a local trading-practice tool I built for myself (FastAPI backend, vanilla JS + Canvas frontend) that replays historical bars one at a time for order practice; the previous post covered the frontend only painting while state lives in the backend. There are no signals and no strategies here, only how a tool plays one bar. Most code was written by several Claude Code sessions; the invariants, the test list and the acceptance were mine. Dates follow the design documents; the bars come from sample data.

## The problem

Playing a bar is not throwing four numbers onto the screen. The user watches a forming bar: the price moves tick by tick, an order fills on one tick, a stop fires on another. The backend has to generate a run of ticks for every base bar and the frontend repaints per tick. How that run is generated decides three things: the fill price, which of stop and target fires first within one bar, and whether the practice result is reproducible.

Four constraints. There is no tick data; the source is minute or daily CSV, so the path in between is always synthetic. There are three playback paces: "direct close" finishes a bar in one tick, "fast convergence" visits the extremes but quickly, "virtual wobble" imitates intraday jitter, and the three mean different things. People react in real time: a backtest can settle it afterwards with a worst-case convention, a simulator cannot, because the person is placing orders while watching ticks, and the path is part of the practice. It must be reproducible, or "I got stopped out here last time" cannot be checked.

## What was mine to decide

Backtest frameworks usually handle "stop and target both reachable in one bar" with one of two conventions; I added a third:

| Approach | Cost |
|:--|:--|
| Assume the worst case (stop first) | An after-the-fact convention; it yields a number, not a path a person can watch |
| Guess a polyline from the open-to-close direction | Also after the fact, and still no "forming" process |
| Tie how the path walks to the playback pace: real-extreme paces walk a fixed order, only virtual wobble synthesises randomness | The order is a convention, not the truth; the random path is not calibrated to real ticks |

I took the third. The core judgement in one line: randomness belongs to the virtual-wobble mode and has nothing to do with the "real extremes" modes; a user who picks fast convergence wants the four prices this bar actually visited, not a dice roll.

Mine: the five invariants, the fixed extreme order, slippage always adverse, finishing the current bar on pause, one test per rule. Written by AI sessions: the two path functions, the `tick_delays` time allocation, resampling, the slippage formula; constants such as the 0.22 in `sigma` and the ×2.2 were tuned until they looked right.

## What I did

### Five invariants, two path functions

[![One base bar expanded into a tick path: on the left a bar that is only four numbers with the stop and target of a long trade, in the middle extremes_path walking four points in a fixed order, on the right the synthetic random tick_path, with the five invariants listed below](assets/posts/col-sim-2-tick-path-rules/ink-tick-path.en.svg)](assets/posts/col-sim-2-tick-path-rules/ink-tick-path.en.svg)

Every synthetic path must satisfy `path[0] == open`, `path[-1] == close`, `max(path) == high`, `min(path) == low`, and stay within `[low, high]` throughout. "Touches the high exactly, never exceeds it" does not hold naturally on a path with Gaussian noise; the last step has to force the extremes and requantise to the tick size.

`extremes_path` (shared by direct close and fast convergence): open → first extreme → second extreme → close, all four points the bar's real O/H/L/C with no synthetic points between. The order is fixed: a bullish bar probes the low before attacking the high, a bearish bar spikes high before selling off. The two paces differ only in timing, direct close with `spread=0` and a one-beat pause after the close, fast convergence with one beat divided by `fast_factor` and no pause. Computing the same bar twice gives the same path point for point.

`tick_path` (virtual wobble only): the same four anchors, with steps proportional to the move inserted between them, Gaussian noise of `sigma = (high − low) × intensity × 0.22`, clipped to `[low, high]`, each segment ending exactly on its anchor; a pullback anchor is inserted when the range is large enough. Timing comes from `tick_delays`: log-normal weights, a 10% chance of a pause, a longer look at the first tick of a bar (×2.2), and the day's opening bar slowed overall (budget ×1.6).

This split came from a fix. Before late October 2026, fast convergence flipped the extreme order with 35% probability, on the thinking that a little uncertainty looks more real; the result was that the same bar played twice hit the stop first once and the target first once. Two related things were fixed the same day: "direct close" used to run `tick_path` with delay 0, so fills were decided on a synthetic path nobody could see, and it now walks `extremes_path`; and `fast_factor` was adjustable on the panel while the playback loop never read it. The common root cause of all three was that the display names of the paces were changed first and the semantics caught up later; the internal keys were not changed (`direct` / `wobble` / `fast`), which makes it the easiest mistake to repeat.

### Three timeframes: source, base, timeframe

The engine originally hard-coded 1-minute bars: data in 1-minute bars, stepping in 1-minute bars, the practice bars the user sees aggregated from 1-minute bars. In August of the same year stock data went in and the semantics broke, because Taiwan equities only come in 5, 10, 30, 60-minute and daily bars. The fix split it into three timeframes with the rule `source_tf` (the file itself) ≤ `base_tf` (the unit the engine steps and generates movement in) ≤ `timeframe` (the practice bar the user sees), and base must divide practice evenly.

[![Toolbar: 5-minute bars, 1-minute base, 30 reference bars; one of three playback paces (direct close, virtual wobble, fast convergence)](assets/posts/col-sim-2-tick-path-rules/topbar.webp)](assets/posts/col-sim-2-tick-path-rules/topbar.webp)

The toolbar shows exactly these three: 5-minute practice bars, 1-minute base, a 30-bar reference window. Three rules follow. Aggregation aligns to the wall clock (`ts // 60 // n`), so missing minutes and market closures never shift a bar, and each practice bar carries `src=(start, end)` back to base indices. The number of practice bars may not be computed as base bars divided by the ratio: with gaps in the data, the base bars covered by one practice bar do not equal `timeframe / base_tf`, and a measured stretch of crypto data needed 90 five-minute bars where division would cut 122. Each base bar's time budget is `bar_interval_sec ÷ the base bars this practice bar actually covers`.

### Slippage always adverse; pause finishes the bar

The fill rules are written at the top of `backend/trading.py`: slippage = `(tick_size + recent mean tick move × U(0.5, 2)) × slip_factor`, so the faster the tape, the more chasing costs; market and breakout orders fill at the current tick plus adverse slippage; a true limit order fills at its own price and is never improved; a triggered stop exits as a market order and pays slippage, a target behaves as a limit and pays none; within one tick the stop is checked first and the target second, and if the stop fires the target is not looked at.

Decimal places were a trap: `tick_size` derives from the price's decimal places, and the old version "guessed from the first 500 bars", so an adjusted price such as `33.42904281616211` was read as 6 places, `tick_size` became 0.000001 and slippage was zero. Decimal places now come from the instrument profile, with `instruments.detect_decimals` only as a fallback when the profile omits them.

A round is "flat → in a position → flat again"; when the position returns to zero `round_closed` is emitted, the engine sets the pause reason to `round_review` and stops for the person to review, and the frontend resumes only after the review queue is cleared. On pause the current base bar is played out immediately rather than stopped mid-bar, otherwise resuming replays the same bar and pending orders trigger twice; that rule is written at the top of `engine.py`, older than any test.

## How far it is verified

- Five invariants → `test_tick_path_invariants`, `test_extremes_path_invariants`, 300 random OHLC sets each; the latter also checks the same bar twice is identical and that direct close and fast convergence give the same path (`assert fp == dp`).
- Time budget sums to the budget → `test_tick_delays`.
- Market-order slippage adverse → `test_market_order_slippage_adverse`; breakout orders and stops → `test_stop_order_and_sl`; targets pay no slippage → `test_tp_no_slippage`.
- Wall-clock alignment, incremental extension equals full recompute → `test_resample_alignment`, `test_incremental_append_matches_full_resample`.
- Practice-bar count is not a division (90 vs 122) → `tests/instruments_test.py`.
- Round lifecycle and lot budget → `test_round_lifecycle`, `test_round_budget_rejects_pending`; only the active fork advances → `test_fork_independence`.

`smoke_test.py` finishes with 4,132 assertions (the December 2026 figure on my machine).

Not verified: the extreme order "bullish probes the low first" is a heuristic, and without tick data I cannot measure how often it is wrong; its value is reproducibility rather than correctness. Virtual wobble's noise and pauses were never calibrated against real tick data.

## Costs and what is not done

- The slippage model is coarse: no volume, no partial fills, no order book; it only guarantees the direction is adverse and the size tracks volatility.
- The 35% flip was put in deliberately, not a bug; only later did I accept that "looks real" and "reproducible" conflict in this mode and the mode should take the latter.
- Constants such as `intensity`, 0.22 and ×2.2 have no basis beyond looking right.
- The three paces keep their old internal keys, so the mapping from display name to meaning has to be remembered in documents.

## Next

The [next post](post:col-sim-3-registries-and-wizard) leaves the engine for the frontend: how 66 tools and 19 settings were collected into three registries without a framework, and why a 4-step wizard replaced the tabs. The previous post is [the snapshot protocol and (ts, price) positioning](post:col-sim-1-snapshot-protocol).
