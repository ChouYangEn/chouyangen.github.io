A trend line on the screen can be stored as "bar number, pixel" or as "time, price". When the first line is drawn there is no difference; when the user switches timeframe, seeks back or closes the tab and reopens it, it is the difference between "the line is where it was" and "the line has drifted".

This post is about the simulator's lowest rule: state lives only in the backend, and the frontend receives only two kinds of message, "here is everything, repaint" or "here is one delta, apply it".

Background for anyone new here. This is a local trading-practice tool I built for myself: a FastAPI + WebSocket backend, a vanilla JavaScript + Canvas frontend, zero external dependencies. It replays historical bars one at a time so a person can practise placing orders, stops and drawings. It is not a quant research tool; it generates no signals and validates no strategies, which belongs to another series ([the validation ladder](post:col-qv-1-ladder)); this one is only about getting the tool right. Most code was written by several Claude Code sessions; which things are invariants, which tests must exist and what counts as accepted were mine. The repo has a single orphan commit from December 2026, so dates follow the design and handover documents. Screenshots come from sample data and my own practice records.

[![The simulator's main screen: 5-minute bars from sample data, the tool column on the left, the order panel on the right, the trade log at the bottom, with a resistance line, a rectangle and one demo long trade on the chart](assets/posts/col-sim-1-snapshot-protocol/main-dark.webp)](assets/posts/col-sim-1-snapshot-protocol/main-dark.webp)

## The problem

A practice session holds four kinds of state with different lifetimes: bars (historical data, thousands loaded at once, "completed" one at a time as the playhead advances), the playhead (where playback is; seek, timeframe switch and fork switch all move it), trades (pending orders, positions, closed rounds; triggered by frontend events, decided by the backend), and drawings (trend lines, rectangles, horizontal lines, text notes; saved as soon as drawn, still there after a tab switch).

The earliest version kept each of the four in the frontend and synchronised them item by item over WebSocket messages. Things broke by the third message type: trade markers left in the old place after a seek, drawings misaligned with bars after a timeframe switch, a tick applied on top of a snapshot after reconnect counting one bar twice. Each was fixable, and each fix was one more special case.

Five constraints. The frontend has zero dependencies; all state is one `State` object and a few Canvases. The same account opening two sessions in two browser tabs is normal use. Close the laptop lid and the WebSocket drops. Bars use a sliding window: a session may span months, and the backend loads only a stretch around the playhead (1,500 base bars, cap from the instrument profile, default 4,000), so when the window moves every "bar number" index is invalid. A session has several forks: parallel practice lines from the same starting point, each with its own playhead and trades.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| A full state tree in the frontend; the backend pushes a message per changed field and a reducer updates by field | The habit of most SPAs, and my first version; it assumes both sides are always in sync, and each of the five constraints breaks that |
| Rebuild the big, delta the small: five kinds of large change go through a full REST snapshot and a complete rebuild; ticks and trade events go through WS deltas, each tagged with its fork | Rebuild cost unmeasured; once the protocol is set it should rarely change |

I took the second, with two consequences: drawings are stored as (ts, price) and converted to pixels only when drawn; sessions are keyed by (account, tab). These three rules and the matching list of tests were mine; the REST and WS routes, the `applySnapshot()` implementation and the reconnect queue were written by AI sessions and accepted by me.

## What I did

### Rebuild the big, delta the small

[![Three-layer data flow: backend state machine, large state changes go through a full REST snapshot that the frontend rebuilds from with applySnapshot, small changes go through WS deltas each tagged with its fork, the frontend Canvas repaints by (ts, price)](assets/posts/col-sim-1-snapshot-protocol/ink-dataflow.en.svg)](assets/posts/col-sim-1-snapshot-protocol/ink-dataflow.en.svg)

"Big" means five things: opening a session, seek, timeframe switch, fork switch, reconnect. All take the same path: `GET /api/session/snapshot` returns a full snapshot and the frontend's `applySnapshot()` throws away the old `State` and rebuilds it, keeping only the user's view (pan, zoom, price scale). A snapshot carries at most 800 completed practice bars; earlier ones come through a paging API, fetched only when the user drags left.

"Small" means a tick, a bar close, an order fill, a drawing added or removed. These go over WebSocket, each tagged with `fork`. A message with `msg.fork !== State.activeFork` is dropped on arrival, with no judgement and no queue: a fork switch is itself big and rebuilds, and after the rebuild the old fork's tail messages are still in flight, so dropping them is the only correct handling.

Reconnect was the hardest and settled only in October of the same year: after `hello`, queue incoming WebSocket messages, fetch the snapshot and rebuild, then drop any queued tick whose timestamp is not later than the snapshot's last bar. Without that step the first bar after reconnect is counted twice, which was a real bug, not a hypothetical.

### Drawings positioned by (ts, price); the backend does not know drawings

Since the frontend gets rebuilt wholesale, drawings cannot be stored as "bar number, pixel". Every drawing object is `{id, type, data}`, where `data` holds `t1/t2` (timestamps) and `p1/p2` (prices), or a single `ts`; only at draw time do `iForTs(ts) → x` and `yForP(price) → y` turn them into pixels.

[![The same session on 5-minute and 15-minute bars stacked: the rectangle, horizontal line and entry marker land on the same time and price in both timeframes](assets/posts/col-sim-1-snapshot-protocol/tf-switch.webp)](assets/posts/col-sim-1-snapshot-protocol/tf-switch.webp)

The figure shows the same session before and after a timeframe switch: the rectangle, the resistance line and the long-entry marker drawn on 5-minute bars land on the same time and price on 15-minute bars. This is not achieved by recomputing at the switch; no pixel was ever stored.

The backend deliberately does not know drawing types: no whitelist, `data` is opaque JSON to it, and a new frontend tool needs no backend change. One exception was added later, a shape check only: `type` must be a non-empty string and `data` an object, otherwise 400. The cause was a `{"type":"line","data":null}` stored as is; on reopening that exercise the frontend read `d.data.t1`, threw a TypeError, and the whole exercise would not open.

The playhead also has one truth: `fork.cursor_ts` (a timestamp). `fork.cursor` (the index within the currently loaded window) is only a cache, recomputed with `bisect_left` from `cursor_ts` whenever the window moves. Any backend code that writes `cursor` without writing `cursor_ts` is a bug.

### Sessions keyed by (account, tab)

The session key is (account, tab). The frontend keeps the tab id in sessionStorage and sends it on HTTP requests in an `X-TSIM-Tab` header; WebSocket and `<a download>` cannot set headers, so they use a `?tab=` query parameter. Restarting a session in one tab replaces only that tab's slot.

When a tab closes, its last WebSocket drops and the backend waits a 60-second grace period; if nobody returns it pauses with reason "tab closed" and saves. A session that is not playing, has no connection and has been idle over 30 minutes is saved and released from memory; the next snapshot request gets a 400 and the frontend automatically calls `POST /api/session/resume` to restore from the save. Closing the laptop for the night and continuing the next morning thereby becomes the normal path.

## How far it is verified

Each rule maps to one test:

- `tests/tabs_test.py`: two tabs each open a session without overwriting each other.
- `tests/lifecycle_test.py`: tab closed → grace → pause and save → idle reclaim → after resume `cursor_ts` equals the value before reclaim; F5 within the grace period resumes playback; a failed save forbids reclaim.
- `tests/extend_test.py`: after a static full chart is extended, no existing bar's ts may change.
- `tests/drawings_guard_test.py`: a malformed drawing gets a 400.
- `tests/e2e_test.py`: starts a real server and walks a full user flow over HTTP and WebSocket.
- `tests/smoke_test.py`: every save goes through `fsutil.atomic_write_text`; code calling `write_text` directly is blocked.

`tests/run_all.py` runs all 29 in 2 to 4 minutes (the October figure). These tests only prove that someone shouts when a rule is broken; they do not prove the design correct.

Not verified: the cost of a full rebuild was never measured. An 800-bar snapshot plus a `State` rebuild shows no perceptible delay on my machine, but there is no number and no test on an old phone; snapshots of tens of thousands of bars might force this rule to change.

## Costs and what is not done

- Geometry is still in the frontend: the "where does this line go" computation runs in the browser, so "the backend holds the pen" is only half true for drawings, with the backend storing and the frontend computing. Moving it to the backend has been frozen since September of the same year; the reason is in the third post.
- The protocol is frozen: the snapshot format and WS message types have not changed since October; changing the meaning of an existing field means changing the snapshot, the frontend rebuild and every test together.
- The shape check is the smallest concession to "the backend does not know drawings": check the shape, do not read the content.
- An old client that sends no tab id falls into the default tab.

## Next

The [next post](post:col-sim-2-tick-path-rules) is the most critical stretch of the backend's pen: how a bar that is only four numbers is expanded into a tick path, and which fires first when both the stop and the target are reachable inside the same bar.
