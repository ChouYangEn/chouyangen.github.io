Of six test axes, only one cell was positive. Profit factor 1.397.

That was the first strategy in the one-by-one re-examination of the old strategies. Because that single cell was positive, the research went on to design three repairs around it. Only after the repairs had started, when the profit was broken down, did it become clear something was wrong: **3 trades together made more than the sum of all 26,214 trades.**

This post is the other side of [the previous one](post:col-qv-1-ladder). The validation process governs people; this one governs the two things underneath the process: the data, and the engine. In time it actually comes before the ladder: the false-positive hunt was August 2026, and the new core started in mid September, on the same day the research contract was re-cut.

(As usual: no strategy rules, parameters or instruments here, nothing tradeable, and no claim that any strategy is profitable. Attribution too: the false-positive hunt, the audit of the old engine and the "build the new core beside it" plan were all proposed or executed by AI sessions and approved by me. "I" below means the person who ruled and accepted.)

## The problem

**Data.** Every number in a backtest rests on quotes. When a quote is wrong, the backtest raises no error; it just returns a number that looks very good or very bad.

**Engine.** An audit of the old backtest engine found 15 problems that change trade results. But the project documents counted 85 files importing this engine: a minute-bar lab, desktop tools, old experiments, older experiments, spread over six folders. Fixing it in place would quietly change every existing number, and nobody would know which.

## Part one: autopsy of a false positive

[![Autopsy of a false positive: from the only positive cell, breaking down the profit, finding the bad quote, quarantining and recomputing, to three guards](assets/posts/col-qv-2-autopsy/autopsy.en.svg)](assets/posts/col-qv-2-autopsy/autopsy.en.svg)

**It was found by breaking down the profit, not by looking at the data.** Total profit was highly concentrated in very few trades: 3 exceeded the sum of all of them. The single largest contributing instrument accounted for 143% of total profit; remove it and the total turns from positive to negative.

**Following it down led to one mis-wired quote series.** The same FX quote jumped back and forth between two levels many times apart. That currency is a managed float with a narrow real range, yet the series contained values far outside it; single-bar moves beyond the threshold occurred 28 times. The project already had a splice-repair tool by then, but it was applied only to Taiwan equities; this FX series was outside its coverage.

**Recomputing after quarantining that series**: trades went from 26,214 to 25,469, the profit factor from 1.397 to 0.828, and all six axes were negative. The only positive cell did not exist.

(Both profit factors come from the old framework, whose cost accounting is defective. So what can be quoted is the difference before and after quarantine and the debugging process; 0.828 is not that strategy's precise performance.)

### The approaches compared

**Delete suspicious quotes automatically by threshold.** The least effort. But none of the other 9 candidates flagged by the same scan could be ruled bad data outright: a volatility index moving 15% in an hour is normal, and crypto and energy each have their own normal jumps. Deleting data by threshold is the same mistake in the opposite direction: this time it removes real market moves.

**Check at the result end.** No need to know in advance how the data will break; it still gets caught.

### The decision: three guards

1. **Source scan**: flag suspicious series as candidates only; never delete automatically.
2. **Concentration check**: when computing a result, remove the single largest contributor and see whether the conclusion survives. This later became gate 2, "diagnosis", of the validation ladder.
3. **Cache fingerprint**: when the quarantine list changes, cached results built on the old list are automatically invalidated.

The third was added only after being bitten a second time. The timeline:

- **08-10**: that batch of cells was computed into the cache, before any quarantine mechanism existed.
- **08-11**: the profit breakdown caught the false positive; the series was quarantined and the first two guards went into the repo.
- **08-14**: the second strategy reused the cells in the cache directly. The same false positive came back, out of the old cache. Of 932 FX cache cells, 928 had been computed before the quarantine mechanism existed; all of them had to be voided.
- **08-26**: the cache fingerprint went into the repo. The cache key carries a fingerprint of the quarantine list; change the list and the old cells become unreadable.

(The project document records the third guard as "added" on 08-14; the commit that put the implementation into the repo is dated 08-26. I give both dates, because one is when it was decided and the other is when it landed.)

Relying on someone remembering to clear the cache is not reliable. The lesson was later written down as one line: fixing the source does not invalidate its existing derivatives.

### Which conclusions survived the contamination

Anything of the mean-and-total kind was voided and recomputed.

What survived was a shape: one kind of exit was recorded as a trailing take-profit; it had 5,733 trades and a win rate of only 2.4%. Its actual function was a stop loss. That judgment rests on a win rate over thousands of trades, and 3 outliers cannot move it.

## Part two: a new core, compared bit for bit

### The old engine's 15 problems

The audit listed 15; I give categories only, not the findings. They fall into three kinds:

- **Money computed wrong**: costs charged twice, the wrong tax rate for day trades, commission on one side only, no costs at all.
- **Time computed wrong**: data published after the close used for entry the same day (look-ahead); an after-the-fact split passed off as out-of-sample; the return on the roll day dropped; an inner join during merging that discarded days; breaks in adjusted prices; the close fixed but not the open.
- **Statistics computed wrong**: a sparse ledger annualised by √252 directly; returns taken of returns; a builder silently ignoring a cap parameter; a universe that was not point-in-time and let in another market; inconsistent benchmarks.

Every one of the 15 changes trade results. But 85 files use it.

### The options compared

**Fix the old engine in place.** One codebase to maintain. But the numbers in the 85 dependent files would change together with nobody watching.

**Write a new engine outright and ignore the old.** The semantics can be made right in one go. But when old and new results differ, there is no telling a correction from a broken move. And the project already had four parallel engines; starting another would make five.

**Leave the old engine alone and build a new core beside it; the new core first reproduces the old engine in a compatibility mode, then turns on the correct semantics.** Two engines coexist, and maintenance costs more.

### The decision

The third. The principle is one sentence: **add beside, do not change inside.** Not a character of the old engine moves, the 85 files keep running; the new core is used only by the new research lines.

[![The new core: a compatibility mode reproduces the old engine's 2,148 cells bit for bit; only the new mode turns on the correct semantics](assets/posts/col-qv-2-autopsy/parity.en.svg)](assets/posts/col-qv-2-autopsy/parity.en.svg)

- The strategy-language layer is reused read-only; the execution and accounting layer is rewritten, event-driven.
- **Compatibility mode**: the new core must reproduce the old engine's results bit for bit, including the old engine's mistakes. The reference is a frozen set of 2,148 cells: 179 legacy specs × 6 datasets × 2 execution modes (2,026 cells with trades, 38 with none, 84 raising exceptions; the exception text is part of the reference too, so that what breaks must break the same way). Each cell records every trade at full precision, the repr of the statistics, a data fingerprint and a hash of the old engine's source tree; the cutoff date is pinned and does not drift with data updates. One comparison takes about 15 minutes.
- **New mode**: only here are the correct fill, cost and margin semantics used. All 16 semantic differences between old and new are on record, one self-test each.
- **Look-ahead protection** in three layers: the strategy interface only gets data "up to now"; every indicator is as-of audited, with the result required to be unchanged after the future is cut off, plus a shuffled-order audit; and 6 canary tests cheat on purpose to confirm the audit catches them. Some indicators were rejected as a result, and some were marked "backtest and live disagree".
- Three independently written simulators, built from the spec alone, reconcile against the engine to 1e-9.

Prove "nothing broke in the move" first, then talk about "fixed right". Two separate claims, each with its own evidence.

### What each later version changed

[![The core engine's version line and three reference bases: 14 versions, 41 changes, 13 of which change numbers; how 2.0.0 landed](assets/posts/col-qv-2-autopsy/ink-core-versions.en.svg)](assets/posts/col-qv-2-autopsy/ink-core-versions.en.svg)

From 0.1.0 to 3.1.0 there are 14 versions and 41 changelog entries, 13 of them marked "changes numbers". The first digit of the version means "existing numbers change"; that is a rule, not a convention:

| Version | Date | What changed (category) |
|:--|:--|:--|
| 0.1.0 | 09-15 | skeleton; compatibility mode bit-identical on 2,148 cells |
| 0.2–0.13 | 09-16 to 22 | fills, cost packs, ledger, measures, sealed exam; several versions a day |
| 1.0.0 | 09-22 | infrastructure done, API frozen; full self-test 67 checks, about 90 minutes |
| 1.0.1 | 11-13 | crash fixes (third digit: numbers unchanged) |
| 2.0.0 | 11-14 | 13 entries, 8 changing numbers; the change requests accumulated after the routes' first round |
| 3.0.0 | 11-28 | 8 entries, 4 changing numbers |
| 3.1.0 | 12-01 | new venues, a position-sizing engine; three review rounds |

Of the number-changing entries in 2.0.0, three I find most representative (categories only):

- **The denominator of expectancy** changed from a per-trade average to capital-weighted (Σ net P&L ÷ Σ capital deployed). The same strategy's expectancy under the old and new definitions cannot be compared, so every ledger row records the core version.
- **After a fill within a bar, only post-fill prices are considered**; a limit order on the other side is always treated pessimistically. This is fill semantics, and it changes every entry and exit price directly.
- **The broker's interest nights** follow the broker's rules, daylight saving included. One overnight night undercounted changes a low-frequency strategy's result.

Every number-changing entry states the routes, venues and timeframes it affects; one command compares it against the variant ledger and lists the variants to recompute. After 2.0.0 landed, the routes recomputed sixty-odd variants, and not one verdict flipped.

### Every change to the core afterwards

Several research routes share one core. Fixing one mistake in the core can quietly invalidate dozens of existing conclusions. So:

- A research route may not change the core itself; it may only file a change request with a minimal reproduction. That governance is big enough for [a post of its own](post:col-qv-4-change-requests).
- One verdict may not mix numbers from two versions; walk-forward raises an error on mixed versions.
- Version 3.1.0 was reviewed by three independent reviewers plus a judge, and the first round rejected 14 items. After the fixes, all 14 were declared corrected; the second-round re-review found that for 3 of them, on the replay path, no test would catch a revert to the old behaviour. So mutation testing followed: break each fix in turn and confirm the tests go red. By the third round, 27 mutations were confirmed to go red. One reviewer also proposed 43 mutation cases, and the record notes of itself that those 43 were not rerun as written, only covered by category.

**All tests passing only means nothing was hit.** Only when breaking the fix turns a test red do you know the test is guarding that line.

## Consequences

What it bought:

- The risk of the refactoring can be measured: old and new compared cell by cell.
- Every result can be traced to the core version that computed it.
- About 27 change requests: 27 after de-duplicating on the route side, 28 rows in the core's status table with 27 done (the two counts differ slightly in scope, hence "about").

What it cost:

- Two engines coexist.
- A full self-test run takes about 90 minutes, of which the 2,148-cell comparison alone is 80.
- The process is heavy.

## Not yet verified

- **The bit-for-bit comparison is on record only up to 2.0.0.** "2,148 cells, 0 divergences" is the record at the 1.0.0 freeze (the cell count is from the reference manifest; the 0 divergences from the project's API document), and the 2.0.0 changelog also records bit-identical. The 3.x versions are guarded by a quick subset and fixed hashes; the full comparison was skipped in the cloud environment for lack of data, and the make-up check is on the project's to-test list. **I do not say the current version has been fully verified.**
- The core has a hundred-odd registered self-tests: 116 counted statically (67 in full mode at the 1.0.0 freeze, 105 in 3.0.0's quick mode). That is a count, not evidence that they were run while writing this.
- The numbers in the false-positive section (26,214, 25,469, 143%, 928 of 932, 5,733 and 2.4%) are as recorded in the project documents; I have not recomputed them.
- The source scan flags candidates only. Bad data it does not flag has to be caught at the result end by the concentration check; how much slips past both, I do not know.

## What a senior engineer would ask

**How do you know it was bad data and not a real move?**
That currency is a managed float with a narrow real range, yet the series contained values far outside it, and jumped repeatedly. The other 9 flagged candidates were not deleted by the same threshold.

**How do you prevent look-ahead?**
The three layers above, plus the canaries: the audit mechanism itself has to be tested.

**The core is at version 3 now. Does the bit-for-bit comparison still hold?**
The full one is on record only up to 2.0.0. The 3.x versions rely on the subset and the hashes. I will not blur that difference.

**Why mutation testing when all tests pass?**
Because the second-round re-review actually found 3 fixes that were "declared fixed, but guarded by no test".

**Isn't golden-master comparison an old technique?**
Yes. Checked against the literature afterwards, this is what Feathers calls a characterization test: existing behaviour as the spec. What I did differently was to write "exceptions must break the same way" and "a hash of the old engine's source tree" into the reference, and to keep it separate from the "new mode computes differently" line, so one comparison answers both "nothing broke in the move" and "what changed".

**How much of this did you do?**
The rulings and the acceptance. The hunt, the audit and the implementation were mostly executed by AI sessions. The principle "do not change the old engine" was mine; the concrete plan of building a new core beside it was proposed by AI and approved by me.

## Next

The engine can be compared bit for bit because there is only one of it. There are more than a dozen research lines, each producing its own numbers; [the next post](post:col-qv-3-research-ledger) is about how those numbers are kept in a ledger so they do not overwrite each other at merge time.
