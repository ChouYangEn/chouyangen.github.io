The old boundary lab stress-tested a strategy along six directions (how many times the cost, which exit removed, which set of instruments and so on, called six test axes), and only one cell was positive, with a profit factor (total gains divided by total losses; above 1 means making money) of 1.397. The research designed three fixes around it, and only after work had started did a profit breakdown show that 3 trades together made more than all 26,214 trades combined, which means the other twenty-odd thousand lost money in sum.

This post is about two things: how that false positive was traced to a mis-spliced quote series and which three guards were added afterwards; and why, once an audit of the old backtest engine listed 15 problems, I did not fix it in place but built a new core beside it that first reproduces the old engine bit for bit and only then turns on correct semantics.

Background for anyone new here. This is my own personal quant research platform; its subject is how to reject an idea, it claims no strategy is profitable, and strategy rules, parameters and instruments are never written. [The post on the seven-gate validation ladder](post:col-qv-1-ladder) governs people; this one governs what sits under the process, the data and the engine. In time it came before the ladder: the false positive was traced in August 2026, and the date at the top is the day that tracing closed; the new core started in mid-September, and its versions run into early December. The tracing, the engine audit and the "build beside it" plan were proposed or executed by AI sessions; the rulings and acceptance were mine.

## The problem

Data: every backtest number rests on quotes. A wrong quote raises no error; the backtest just returns a number that looks very good or very bad.

Engine: the audit of the old engine found 15 problems that change trade results, in three kinds. Wrong money: costs charged twice, the wrong day-trade tax rate, commission on one side only. Wrong time: data published after the close used to enter the same day, after-the-fact splits posing as out-of-sample, the return on roll days dropped, an inner join discarding dates when merging, breaks in adjusted prices. Wrong statistics: a sparse ledger annualised by √252, returns of returns, a universe containing markets that did not belong. The project documents counted 85 files importing this engine across six folders. Fixing it in place would quietly change every existing number.

## What was mine to decide

Two roads for the data: delete suspicious quotes by threshold, or check at the result end. None of the other 9 candidates the same scan flagged (a volatility index, cryptocurrencies, energy) was bad data; a volatility index moving 15% in an hour is normal. Deleting by threshold deletes real market moves. I chose the result end; the source scan only flags candidates.

Three roads for the engine:

| Approach | Cost |
|:--|:--|
| Fix the old engine in place | One codebase to maintain; the numbers of 85 dependent files change with nobody watching |
| Write a new engine and ignore the old one | Semantics right in one go; when results differ there is no telling a correction from a broken move, and the project already had four parallel engines |
| Leave the old engine alone, build a new core beside it; the new core first reproduces the old engine in a compatibility mode, then turns on correct semantics | Two engines coexist; higher maintenance |

I took the third, under one principle: add beside, never change inside. The old engine is untouched and the 85 files keep running; only the new research lines use the new core. Against the literature, afterwards: compatibility mode is what Feathers calls a characterization test (existing behaviour as the spec); what I added was writing "exceptions must fail identically" and the hash of the old engine's source tree into the baseline, and keeping it separate from "the new mode computes differently".

Mine: do not change the old engine, prove nothing broke before discussing what is fixed, the source scan only flags. Proposed by AI and approved by me: the concrete plan for the new core, the implementation of the three guards, the 15-item audit. The strategy-language layer was kept read-only from the old code.

## What I did

### Autopsy of a false positive, and three guards

[![Autopsy of a false positive: from the only positive cell, breaking down the profit, finding the bad quote, quarantining and recomputing, to three guards](assets/posts/col-qv-2-autopsy/autopsy.en.svg)](assets/posts/col-qv-2-autopsy/autopsy.en.svg)

It was found by breaking down the profit. Total profit was highly concentrated: 3 trades exceeded the total of all trades, and the single largest instrument accounted for 143% of total profit (over 100% because the other instruments together lost money); remove it and the total turned negative. Tracing led to a mis-spliced FX quote series: a managed-float currency with a narrow real range, yet the series bounced between two levels many times apart, with single-bar moves over threshold 28 times. The project had a seam-repair tool at the time, but it was applied to Taiwan equities only.

Recomputed with that series quarantined, trades went from 26,214 to 25,469, the profit factor from 1.397 to 0.828, and all six axes were negative. Both profit factors come from the old framework with its flawed cost calculation, so what can be quoted is the before-and-after difference, not a precise performance.

Three guards: a source scan that only flags candidates and deletes nothing; a concentration check that removes the largest contributor when computing a result to see whether the conclusion survives, later gate 2 of the ladder; and a cache fingerprint, so that when the quarantine list changes, cached results built on the old list are invalidated automatically.

The third was added only after a second bite. That batch of cells was computed into the cache before any quarantine existed; the next day the false positive was caught, the series quarantined and the first two guards committed; three days later a second strategy reused the cached cells and the same false positive came back, with 928 of the 932 FX cache cells computed before quarantine, all of them void; the cache fingerprint did not land in the repo until 26 August. I had fixed the quote, without realising that results computed from the bad quote and stored in the cache were still there for the next strategy to pick up.

What survived the contamination was a shape: one exit type recorded as a trailing take-profit, 5,733 trades with a 2.4% win rate, actually functioned as a stop-loss. A win rate over thousands of trades is not moved by 3 outliers.

### The new core: reproduce bit for bit first, then turn on correct semantics

[![The new core: a compatibility mode reproduces the old engine's 2,148 cells bit for bit; only the new mode turns on the correct semantics](assets/posts/col-qv-2-autopsy/parity.en.svg)](assets/posts/col-qv-2-autopsy/parity.en.svg)

Compatibility mode must reproduce the old engine's results bit for bit, its errors included. The baseline is a frozen set of 2,148 cells: 179 old specs × 6 datasets × 2 execution modes; 84 of them are exceptions, and the exception strings are part of the baseline, so a failure has to fail identically. Each cell records every trade at full precision, the repr of every statistic, the data fingerprint and the hash of the old engine's source tree; the cutoff date is pinned so it does not drift with data updates.

Only the new mode adopts correct fill, cost and margin semantics. The 16 semantic differences between old and new are all registered, each with its own self-test. Look-ahead protection has three layers: the strategy interface can only reach data "up to now"; every indicator gets an as-of audit, where truncating future data must not change the result, plus a shuffled-order audit; and 6 canary tests cheat on purpose to confirm the audit itself catches it. Three independently written simulators, working from the spec alone, reconcile against the engine to 1e-9.

### What each later version changed

[![The core engine's version line and three reference bases: 14 versions, 41 changes, 13 of which change numbers; how 2.0.0 landed](assets/posts/col-qv-2-autopsy/ink-core-versions.en.svg)](assets/posts/col-qv-2-autopsy/ink-core-versions.en.svg)

From 0.1.0 to 3.1.0 there are 14 versions and 41 change entries, 13 marked "changes numbers". The first digit of the version means existing numbers change, and that is written as a rule:

| Version | Date | What changed (category) |
|:--|:--|:--|
| 0.1.0 | 09-15 | Skeleton; compatibility mode bit-identical on 2,148 cells |
| 0.2–0.13 | 09-16 to 22 | Fills, cost packs, ledger, measurement, sealed exam; several versions a day |
| 1.0.0 | 09-22 | Infrastructure complete, API frozen; full self-test of 67 items, about 90 minutes |
| 1.0.1 | 11-13 | Crash fix (third digit: no numbers change) |
| 2.0.0 | 11-14 | 13 entries, 8 change numbers; the requests accumulated by the routes' first round |
| 3.0.0 | 11-28 | 8 entries, 4 change numbers |
| 3.1.0 | 12-01 | New trading venue, position engine; three review rounds |

Three of the number-changing entries in 2.0.0. The expectancy denominator moved from per-trade average to capital-weighted, so the same strategy cannot be compared across the two definitions, which is why every ledger row records the core version. After a fill within a bar, only prices after the fill are considered, and the limit order on the other side is always treated pessimistically. Broker financing nights follow the broker's rule, daylight saving included. Every number-changing entry states which routes, venues and timeframes it affects, and one command compares it against the variant ledgers and lists the variants to recompute.

How the core changes after that, with routes forbidden to edit it and allowed only to file requests, is in [the post on routes that may only file change requests](post:col-qv-4-change-requests).

## How far it is verified

- Bit-for-bit comparison: 0 divergences on 2,148 cells at the 1.0.0 freeze (the cell count is from the baseline manifest; the 0 is recorded in the project's API document); the 2.0.0 changelog also records bit-identical, because compatibility mode passes through none of the changed paths.
- After 2.0.0 landed, the routes recomputed sixty-odd variants and not one verdict flipped.
- 3.1.0 was reviewed by three independent reviewers plus a judge; the first round rejected 14 items. After the fixes, all 14 were declared fixed; the second review found that 3 of them, on the replay path, had no test that would catch a reversion. So mutation testing: break each fix in turn and confirm a test turns red; by the third round 27 mutations were confirmed red. All tests passing only means nothing was hit; a test that turns red when the fix is broken is what shows it guards that line.
- One full self-test run takes about 90 minutes, of which the 2,148-cell comparison takes 80.

Not verified:

- The record of full bit-for-bit comparison stops at 2.0.0. 3.x is guarded by a fast subset and fixed hashes; the full comparison was skipped in the cloud environment for lack of data, and the catch-up is on the to-test list. I do not claim the current version is fully verified.
- A static count of the self-tests gives 116 (67 in 1.0.0's full mode, 105 in 3.0.0's fast mode); it is a count, not a run made while writing this.
- The false-positive figures (26,214, 25,469, 143%, 928/932, 5,733, 2.4%) are as recorded in project documents; I did not recompute them.
- The further 43 mutation cases a reviewer proposed were not rerun as written; only their categories were covered.
- The source scan only flags; how much bad data was neither flagged nor caught by the concentration check, I do not know.

## Costs and what is not done

- Two engines coexist.
- A full self-test run takes 90 minutes.
- A heavy process: every change to the core needs a request, a record and an affected list.
- The cache fingerprint has two dates: the project document gives the day it was decided, and it landed in git twelve days later.
- Conclusions of the mean-and-total kind were all voided and recomputed after the contamination.

## Next

The engine can be compared bit for bit because there is only one of it. There are a dozen research lines, each producing its own numbers; [the post on how memoryless researchers keep a ledger](post:col-qv-3-research-ledger) is about how those numbers are kept so that they do not overwrite each other at merge time.
