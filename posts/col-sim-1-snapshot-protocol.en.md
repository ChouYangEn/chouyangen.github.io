I built a trading-practice tool for myself: it replays past market data one stretch at a time, and on top of it I place pretend orders, set stops, draw trend lines and review afterwards. The earliest version kept producing the same kind of error: a line drawn on 5-minute bars no longer lined up with the bars after switching to 15-minute bars; after jumping back to an earlier time, trade markers stayed where they had been; after a brief network drop and reconnect, the same bar was counted twice. (A bar, or candlestick, is one period's open, high, low and close drawn as a single column; 5-minute bars mean one every 5 minutes.)

This post is about the one rule that closed that class of error: state lives only in the backend, that is the server, and the screen in the browser (the frontend) receives only two kinds of message, "here is everything, repaint it all" or "here is one small change, apply it". The series title, "the frontend is the brush, the backend is the hand that draws", names that division of labour: which bar playback has reached, at what price an order fills and where a line is kept are all decided and stored by the backend, and the frontend only draws them.

Background for anyone new here. The tool runs on my own computer: a FastAPI + WebSocket backend (a connection over which the server can push messages to the browser), a vanilla JavaScript + Canvas frontend, zero external dependencies. It generates no signals and validates no strategies; that belongs to another series, [the validation ladder](post:col-qv-1-ladder). Most code was written by several Claude Code sessions; which rules may not break, which tests must exist and what counts as accepted were mine. The public repo is a single version rebuilt after a cleanup, with no development history, so dates follow the design and handover documents. The three posts are ordered by layer, not by time: the timeframe split in the tick-path post happened in August, the reconnect handling in this post settled only in October, and the opening wizard in the registries post came in late October. Screenshots come from sample data and my own practice records.

[![The simulator's main screen: 5-minute bars from sample data, the tool column on the left, the order panel on the right, the trade log at the bottom, with a resistance line, a rectangle and one demo long trade on the chart](assets/posts/col-sim-1-snapshot-protocol/main-dark.webp)](assets/posts/col-sim-1-snapshot-protocol/main-dark.webp)

## The problem

A practice session holds four kinds of state with different lifetimes: bars, thousands loaded at once and completed one at a time during playback; the playhead, which records where playback is and moves on a seek back, a timeframe switch or a fork switch; trades, meaning pending orders, positions and closed rounds; and drawings, saved as soon as they are drawn.

The earliest version kept each of the four in the frontend and synchronised them item by item over WebSocket messages, and by the third message type it produced the three errors above. Each was fixable, and each fix was one more special case.

Five constraints. The frontend has zero dependencies; all state is one `State` object and a few Canvases. The same account opening two sessions in two browser tabs is normal use. Close the laptop lid and the WebSocket drops. Bars use a sliding window: a session may span months, and the backend loads only a stretch around the playhead (1,500 base bars, the unit the engine steps in, capped at 4,000 by default), so when the window moves every "bar number" index is invalid. A session has several forks: parallel practice lines from the same starting point, each with its own playhead and trades.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Both sides keep a full copy of state; the backend pushes a message per changed field and the frontend updates by field | The habit of most single-page web apps, and my first version; it assumes both sides are always in sync, and each of the five constraints breaks that |
| Rebuild the big, delta the small: five kinds of large change get a full snapshot from the backend and a complete frontend rebuild; only ticks and trade events are pushed as WebSocket deltas, each tagged with its fork | Every large change repaints everything, at an unmeasured cost; once the protocol is set it should rarely change |

I took the second, with two consequences: drawings are stored as (ts, price), that is "time, price", and converted to pixels only when drawn; sessions (a practice session's state in the backend) are keyed by (account, tab). These three rules and the matching list of tests were mine; the routes, the `applySnapshot()` implementation and the reconnect queue were written by AI sessions and accepted by me.

## What I did

### Rebuild the big, delta the small

[![Three-layer data flow: backend state machine, large state changes go through a full REST snapshot that the frontend rebuilds from with applySnapshot, small changes go through WS deltas each tagged with its fork, the frontend Canvas repaints by (ts, price)](assets/posts/col-sim-1-snapshot-protocol/ink-dataflow.en.svg)](assets/posts/col-sim-1-snapshot-protocol/ink-dataflow.en.svg)

"Big" means five things: opening a session, seek, timeframe switch, fork switch, reconnect. All use an ordinary HTTP request, `GET /api/session/snapshot`, returns a full snapshot and the frontend's `applySnapshot()` throws away the old `State` and rebuilds it, keeping only the user's pan, zoom and price scale. A snapshot carries at most 800 completed practice bars (the timeframe the user sees); earlier ones are fetched only when the user drags left.

"Small" means a tick (one step of price), a bar close, an order fill, a drawing added or removed. These go over WebSocket, each tagged with `fork`. A message with `msg.fork !== State.activeFork`, one that does not belong to the current fork, is dropped on arrival: a fork switch is itself big and rebuilds, and after the rebuild the old fork's tail messages are still in flight, so dropping them is the only correct handling.

Reconnect was the hardest and settled last: after `hello` (the first message the server sends once connected), the frontend queues incoming WebSocket messages, fetches the snapshot and rebuilds, then drops any queued tick whose timestamp is not later than the snapshot's last bar. Without that step the first bar after reconnect is counted twice, which was a real bug.

### Drawings positioned by (ts, price); the backend does not know drawings

Since the frontend gets rebuilt wholesale, drawings cannot store "bar number, pixel". Every drawing object is `{id, type, data}`, where `data` holds timestamps `t1/t2` and prices `p1/p2`, or a single `ts`; only at draw time do `iForTs(ts) → x` and `yForP(price) → y` turn them into pixels.

[![The same session on 5-minute and 15-minute bars stacked: the rectangle, horizontal line and entry marker land on the same time and price in both timeframes](assets/posts/col-sim-1-snapshot-protocol/tf-switch.webp)](assets/posts/col-sim-1-snapshot-protocol/tf-switch.webp)

The figure shows the same session before and after a timeframe switch: the rectangle, the horizontal line and the entry marker drawn on 5-minute bars land on the same time and price on 15-minute bars. The program does no conversion; the lines only ever recorded time and price.

The backend deliberately does not know drawing types: `data` is opaque JSON to it, and a new frontend tool needs no backend change. The one exception is a shape check: `type` must be a non-empty string and `data` an object, otherwise 400. The cause was a `{"type":"line","data":null}` that got stored; on reopening that exercise the frontend read `d.data.t1`, threw a TypeError, and the whole exercise would not open.

The playhead also has one truth: the timestamp `fork.cursor_ts`. `fork.cursor` is its index within the currently loaded window, only a cache, recomputed with `bisect_left` from `cursor_ts` whenever the window moves. Any backend code that writes `cursor` without writing `cursor_ts` is a bug.

### Sessions keyed by (account, tab)

Closing the laptop for the night and carrying on playback the next morning depends on this section. The session key is (account, tab). The frontend keeps the tab id in sessionStorage and sends it on HTTP requests in an `X-TSIM-Tab` header; WebSocket and `<a download>` cannot set headers, so they use a `?tab=` query parameter.

When a tab closes, its last WebSocket drops and the backend waits a 60-second grace period; if nobody returns it pauses with reason "tab closed" and saves. A session that is not playing, has no connection and has been idle over 30 minutes is saved and released from memory; the next snapshot request gets a 400 and the frontend automatically calls `POST /api/session/resume` to restore from the save.

## How far it is verified

These tests guard the rules in this post:

- `tests/tabs_test.py`: two tabs each open a session without overwriting each other.
- `tests/lifecycle_test.py`: tab closed → grace → pause and save → idle reclaim → after resume `cursor_ts` equals the value before reclaim; a failed save forbids reclaim.
- `tests/extend_test.py`: after the bars are extended forward, no existing bar's ts may change.
- `tests/drawings_guard_test.py`: a malformed drawing gets a 400.
- `tests/e2e_test.py`: starts a real server and walks a full user flow over HTTP and WebSocket.
- `tests/smoke_test.py`: every save goes through `fsutil.atomic_write_text`; code calling `write_text` directly is blocked.

`tests/run_all.py` runs 29 items in 2 to 4 minutes (the October figure). These tests catch someone breaking a rule; they cannot catch a rule that was wrong to begin with.

Not verified:

- The two rules that actually failed have no dedicated test: the first bar after reconnect counted twice, and the frontend dropping another fork's messages. None of the tests above reproduces them on its own.
- The cost of a full rebuild was never measured: an 800-bar snapshot plus a `State` rebuild shows no perceptible delay on my machine, but there is no number and no test on an old phone; snapshots of tens of thousands of bars might force this rule to change.

## Costs and what is not done

- Geometry is still in the frontend: "where does this line go" is computed in the browser, so "the backend is the hand that draws" is only half true for drawings. I count these judgements as the core asset, and they were to move to the backend along with a future split into an open and a paid version; the split was postponed and the move is frozen, as the end of the registries post explains.
- The protocol is frozen: the snapshot format and WebSocket message types have not changed since they settled; changing the meaning of an existing field means changing the snapshot, the frontend rebuild and every test together.
- The backend still does not interpret drawing content; the shape check only blocks data that would stop an exercise from opening.
- An old client that sends no tab id falls into the default tab.

## Next

The [next post](post:col-sim-2-tick-path-rules) is the most critical stretch of the backend's drawing hand: how a bar that is only four numbers is expanded into a run of ticks, and which fires first when both the stop and the target are reachable inside the same bar.
