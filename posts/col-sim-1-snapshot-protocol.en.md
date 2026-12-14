Is the trend line on the screen stored as "bar number N, pixel X", or as "this timestamp, this price"? The choice does not matter when the first line is drawn. It is the whole difference between "the line is still there" and "the line has drifted somewhere else" the moment the user switches timeframe, seeks backwards, or closes the tab and opens it again.

This series is about a trading-practice simulator I built for myself: a local FastAPI + WebSocket backend, a frontend in vanilla JavaScript and Canvas, zero external dependencies. It replays historical bars one at a time so a person can practise placing orders, setting stops and drawing structure. It is **not** a quant research tool; it produces no signals and validates no strategies. That belongs to another series ([the research contract](post:col-qv-1-ladder)), and the two problems have nothing in common. This series is only about how the tool is made.

Three things first. Most of the code was written by several Claude Code sessions; what counts as an invariant, which tests must exist, and what passes acceptance were my decisions. The repo has a single orphan commit dated 2026-12-06, so the dates in these posts come from the design and hand-over documents, not from git. The screenshots use sample data and my own practice records; nobody else's data appears.

[![The simulator's main screen: 5-minute bars from sample data, the tool column on the left, the order panel on the right, the trade log at the bottom, with a resistance line, a rectangle and one demo long trade on the chart](assets/posts/col-sim-1-snapshot-protocol/main-dark.webp)](assets/posts/col-sim-1-snapshot-protocol/main-dark.webp)

This post is about the lowest rule of the whole thing: **the frontend is the brush; the backend is the hand that draws.** State lives only in the backend. The frontend never receives "please update field three"; it receives either "here is everything, repaint" or "here is one delta, apply it".

## The problem: four kinds of state, four lifetimes

A practice session holds more than one kind of state, and they do not live equally long:

- **Bars**: historical data, a few thousand loaded at once, "completed" one by one as the playhead advances.
- **The playhead**: where playback currently is; seek, timeframe switch and fork switch all move it.
- **Trades**: pending orders, the open position, closed rounds, each triggered by a frontend event and judged by the backend.
- **Drawings**: trend lines, rectangles, horizontal lines, text notes; saved the moment they are drawn, expected to survive a tab change.

The earliest version kept a copy of each of these in the frontend and synchronised them item by item over WebSocket messages. Things started breaking around the third message type: trade markers left behind after a seek, drawings misaligned with bars after a timeframe switch, a tick applied on top of a snapshot after reconnect so one bar was counted twice. Each could be fixed, and each fix was "one more special case".

## Constraints

- **Zero frontend dependencies.** No React, no state library; the entire state is one `State` object and a few canvases.
- **Multiple tabs.** The same account running two practice sessions in two browser tabs is normal use, and they must not overwrite each other.
- **Connections drop.** Close the laptop lid and the WebSocket is gone; after reconnect the screen must agree with the backend.
- **Bars live in a sliding window.** One session can span months of data, and the backend only loads a stretch around the playhead (`LOOKAHEAD_BASE = 1500` base bars, capped by the instrument profile, default 4000). Whenever the window moves, every "bar number N" index is invalid.
- **One session has several forks.** The same starting point can branch into parallel practice lines, each with its own playhead and trades.

## What is usually done, and what I did

The usual approach is a full state tree in the frontend; every time the backend changes a field it pushes a message and a frontend reducer updates that field. That is the habit of most single-page apps, and it was my first version too. It assumes the two sides are always in sync, and every one of the five constraints above breaks that assumption.

The rule I replaced it with is one sentence: **big changes are rebuilt, only small ones are deltas.**

[![Three-layer data flow: backend state machine, large state changes go through a full REST snapshot that the frontend rebuilds from with applySnapshot, small changes go through WS deltas each tagged with its fork, the frontend Canvas repaints by (ts, price)](assets/posts/col-sim-1-snapshot-protocol/ink-dataflow.en.svg)](assets/posts/col-sim-1-snapshot-protocol/ink-dataflow.en.svg)

"Big" means five things: opening a session, seek, timeframe switch, fork switch, reconnect. They all take the same road: `GET /api/session/snapshot` returns a full snapshot, and the frontend's `applySnapshot()` throws away the old `State` and rebuilds it, keeping only the user's view (pan, zoom, price scale). A snapshot carries at most 800 completed practice bars (`SNAPSHOT_BARS`); older ones are paged in with `GET /api/session/bars?before_ts=…&count=1500`, and only when the user drags left.

"Small" means a tick, a bar closing, an order filling, a drawing added or removed. These go over WebSocket, and every message carries a `fork`. A message whose `msg.fork !== State.activeFork` is dropped on arrival, with no judgement and no queue. This is one of the invariants in the backend's AGENTS.md, and the reason is simple: switching fork is itself "big" and triggers a rebuild; trailing messages from the old fork are still in flight after the rebuild, and dropping them is the only correct handling.

Reconnect is the hardest part of this rule and only settled on 2026-10-22: after `hello`, queue incoming WebSocket messages, rebuild from the snapshot, then discard any queued tick whose timestamp is not newer than the snapshot's last bar. Without that step the first bar after reconnect is counted twice. That is a bug that actually happened, not a hypothetical.

## Drawings are positioned by (ts, price); the backend does not know what a drawing is

The second rule follows from the first: if the frontend can be rebuilt wholesale, drawings cannot be stored as "bar N, pixel X". Every drawing object is `{id, type, data}`, where `data` holds `t1/t2` (timestamps) plus `p1/p2` (prices), or a single `ts`. Pixels are computed only at paint time: `iForTs(ts) → x`, `yForP(price) → y`.

[![The same session on 5-minute and 15-minute bars stacked: the rectangle, horizontal line and entry marker land on the same time and price in both timeframes](assets/posts/col-sim-1-snapshot-protocol/tf-switch.webp)](assets/posts/col-sim-1-snapshot-protocol/tf-switch.webp)

The screenshot above is the same session before and after a timeframe switch: the rectangle, the resistance line and the long-entry marker drawn on 5-minute bars land on the same time and price on 15-minute bars. This is not achieved by "re-converting on switch"; pixels were simply never stored.

The backend deliberately does **not** know drawing types. It keeps no whitelist; `data` is opaque JSON to it, and adding a new tool on the frontend needs no backend change. One exception was added on 2026-11-29: a shape check only. `type` must be a non-empty string and `data` must be an object, otherwise 400 (`engine.drawing_problem`). The trigger was a `{"type":"line","data":null}` that was stored as-is; the annotation file counted it as one line, and the next time that question was opened the frontend read `d.data.t1`, threw a TypeError, and the whole question would not open. Checking the shape without interpreting the content is the smallest concession I was willing to make.

## The playhead has one truth

Bars live in a sliding window, so "bar N" changes. The single truth for the playhead is `fork.cursor_ts`, a timestamp; `fork.cursor`, the index into the currently loaded window, is only a cache. When the window moves, `Session._rebuild` recomputes the index from `cursor_ts` with `bisect_left`; `ensure_window()` loads the next file and releases the earliest one. Any backend code that writes `cursor` without writing `cursor_ts` is a bug, and that is also what the tests guard.

## Sessions are keyed by (account, tab)

Since 2026-08-11 the session key is (account, tab). The tab id is generated by the frontend and kept in sessionStorage; HTTP requests carry it in an `X-TSIM-Tab` header, and because WebSocket and `<a download>` cannot set headers, they use a `?tab=` query parameter instead. Old clients that send nothing fall into `DEFAULT_TAB`. Reopening a session from the same tab replaces only that tab's slot.

What happens when a tab is closed? The last WebSocket drops, the backend waits a 60-second grace period (`TSIM_WS_GRACE_S`), and if nobody comes back it calls `pause(reason="tab_closed")` and saves (2026-09-11). A session with no connection, not playing, idle for more than 30 minutes is saved and released from memory; a later snapshot request gets a 400, and the frontend automatically calls `POST /api/session/resume` to restore it from disk. This stretch is what turns "close the laptop overnight, open it tomorrow, continue" into the normal path rather than a special case.

## Verification

Every rule in this post has a matching test. They are listed so that "it held" has a source:

- `tests/tabs_test.py`: two tabs each open a session and do not overwrite each other.
- `tests/lifecycle_test.py`: tab closed → grace → pause and save → idle reclaim → `cursor_ts` after resume equals the value before reclaim; coming back within the grace (an F5) must keep playing; if saving fails, reclaim is forbidden.
- `tests/extend_test.py`: after extending a static full chart backwards, not a single existing bar's ts may change, because drawings are positioned by (ts, price).
- `tests/drawings_guard_test.py`: a drawing with a bad shape gets a 400.
- `tests/e2e_test.py`: starts a real server and walks a full user flow over HTTP plus WebSocket.
- `tests/smoke_test.py`: every save goes through `fsutil.atomic_write_text`; code that calls `write_text` directly is blocked.

The full run is the 29 items of `tests/run_all.py`, 2 to 4 minutes (figure from 2026-10-22). These tests do not prove the design is right; they prove that somebody shouts when a rule is broken.

## Costs, and what was not done

**The cost of a full rebuild was never measured.** An 800-bar snapshot plus a `State` rebuild is imperceptible on my machine, but I have no numbers, and I never tried it on an old phone. If snapshots of tens of thousands of bars are ever needed, this rule may have to change.

**Geometry is still in the frontend.** The computation of "where does this line go" (`geometry.js`) still runs in the browser, so "the backend is the hand that draws" is only half true for drawings: the backend stores, the frontend computes. Moving it to the backend has been frozen since 2026-09-09; the reason is in the third post.

**The protocol is frozen.** The snapshot format and the WebSocket message types have not changed since 2026-10. Adding a field is fine; changing the meaning of an existing one means changing the snapshot, the frontend rebuild and every test at once. That is deliberate: the protocol is the thing in this project that should move least.

The next post is about the most critical piece of the backend's "drawing": how a bar that is only four numbers is expanded into a tick path, and which fires first when both the stop and the target are reachable inside the same bar — [tick-path iron rules and the three timeframes](post:col-sim-2-tick-path-rules).
