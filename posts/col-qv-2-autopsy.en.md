Of six test axes, only one cell was positive. A profit factor of 1.397.

It was the first strategy in a one-by-one re-examination of the old ones. Because that single cell was positive, the research even went on to design three fixes around it. Only after work on the fixes had started, while breaking down the profit and loss, did something look wrong: **3 trades together made more than the sum of all 26,214 trades.**

This episode is the other side of [the previous one](post:col-qv-1-ladder). The validation process governs people; this one governs the two things underneath the process: the data, and the engine.

(As before: no strategy rules, parameters or instruments are written here, nothing can be traded from it, and no strategy is claimed to be profitable. Attribution should be clear as well: tracing the false positive, auditing the old engine, and the plan to "build a new core beside it" were all proposed or carried out by AI sessions and approved by me. "I" below means the person who rules and accepts.)

## The problem

**Data.** Every number in a backtest rests on quotes. When a quote is wrong, the backtest raises no error; it just returns a number that looks very good or very bad.

**The engine.** An audit of the old backtest engine found 15 problems, for example: stops not filled at the stop price, no margin, and look-ahead in some indicators (using data that did not exist yet at the time). All of these change trade results. But more than 70 files depend on that engine. Fixing it in place would quietly change every existing number, and nobody would know which.

## Part one: autopsy of a false positive

[![Autopsy of a false positive: from the only positive cell, through the profit breakdown, the broken quote series and the recomputation after quarantine, to three guards](assets/posts/col-qv-2-autopsy/autopsy.en.svg)](assets/posts/col-qv-2-autopsy/autopsy.en.svg)

**It was found by breaking down the profit, not by looking at the data.** Total profit was concentrated in very few trades: 3 of them exceeded the whole sum. The single largest instrument accounted for 143% of total profit; with it removed, the total turned from positive to negative.

**The trail led to one mis-wired quote series.** One foreign-exchange quote series jumped back and forth between two levels many times apart. That currency is a managed float with a narrow real range, yet the series held values far outside it; a single-bar move beyond the threshold occurred 28 times.

**Recomputed with that series quarantined**: trades went from 26,214 to 25,469, the profit factor from 1.397 to 0.828, and all six axes were negative. The only positive cell did not exist.

(Both profit factors come from the old framework, whose cost calculation is flawed. So what can be cited is "the difference before and after quarantine" and the debugging process itself; 0.828 is not that strategy's precise performance.)

### The approaches compared

**Delete suspicious quotes automatically by threshold.** The least effort. But of the other 9 candidates flagged by the same scan, none was ruled bad data outright: a volatility index moving 15% in an hour is normal. Deleting data by threshold is the same mistake in the opposite direction: this time real market moves get deleted.

**Check at the result end.** It catches the problem without knowing in advance how the data will be broken.

### The decision: three guards

1. **A source scan**: finds suspicious series and only flags candidates; it deletes nothing automatically.
2. **A concentration check**: when computing a result, remove the single largest contributor and see whether the conclusion is still there.
3. **A cache fingerprint**: when the quarantine list changes, cached results built on the old list are recomputed automatically.

The third was added only after being bitten a second time. The same false positive came back later, this time out of an old cache. There were 932 cached foreign-exchange cells in all, 928 of them computed before the quarantine mechanism existed, and all of those had to be invalidated. Relying on a person to remember to clear a cache does not hold.

### After contamination, which conclusions still stand

Conclusions of the mean-and-sum kind were all voided and recomputed.

What stands is a shape: one kind of exit was treated in the records as a trailing take-profit, with 5,733 trades and a win rate of only 2.4%. What it actually does is act as a stop-loss. That judgement rests on a win rate over thousands of trades, and 3 outliers cannot move it.

## Part two: a new core, compared bit for bit

### The options compared

**Fix the old engine in place.** Only one code base to maintain. But the numbers in the 70-odd files that depend on it would all change with nobody watching.

**Write a new one outright and ignore the old.** The semantics can be made right in one go. But when old and new results differ, there is no telling "a correction" from "broken in the move".

**Leave the old engine alone and build a new core beside it; the new core first reproduces the old engine in a compatibility mode, then turns on the correct semantics.** Two engines coexist, at a higher maintenance cost.

### The decision

The third.

[![The new core: compatibility mode reproduces the old engine's 2,148 cells bit for bit, and only the new mode turns on correct semantics](assets/posts/col-qv-2-autopsy/parity.en.svg)](assets/posts/col-qv-2-autopsy/parity.en.svg)

- The strategy-language layer is reused read-only; the execution and accounting layer is rewritten as event-driven.
- **Compatibility mode**: the new core must reproduce the old engine's results bit for bit, the old engine's errors included. The reference is a frozen set of 2,148 cells (2,026 with trades, 38 without trades, 84 exceptions).
- **New mode**: only here are the correct fill, cost and margin semantics used. Every semantic difference between old and new is registered, each with its own self-test.
- **Look-ahead protection** has three layers: the strategy interface can only reach data "up to now"; every indicator goes through an as-of audit, where cutting off future data must not change the result, plus a shuffled-order audit; and 6 canary tests cheat on purpose to confirm the audit mechanism itself catches it. Some indicators were refused as a result, and some were marked "backtest and live disagree".
- There are also three independently written simulators that look only at the specification and are reconciled against the engine.

Prove "not broken in the move" first, and only then talk about "made right". The two are kept apart, each with its own evidence.

### Every change to the core afterwards

Several research routes share one core. One bug fix in the core can quietly invalidate dozens of existing conclusions. So:

- A research route may not change the core itself; it can only open a change request, with a minimal reproduction attached.
- The first digit of the version number means "this changes existing numbers".
- The changelog is machine-readable and states which routes, venues and timeframes are affected; a command checks it against the variant ledgers and lists the variants that need recomputing. One ruling may not mix numbers from two versions.
- Version 3.1.0 was reviewed by three independent reviewers plus a judge, and the first round rejected 14 items. After fixing, all 14 were declared corrected; yet the second-round review found that for 3 of them, on the replay path, no test would catch a revert to the old behaviour. So mutation testing followed: break each fix on purpose and confirm that a test turns red. 27 mutations in all.

**All tests passing only means nothing was hit.** Only when breaking a fix turns a test red do I know the test really guards that line.

## Consequences

Gains:

- The risk of the refactoring can be measured: old and new compared cell by cell.
- Every result can be traced to the core version that computed it.
- 27 of 28 change requests are complete. Version 2 recomputed sixty-odd variants and not one ruling flipped.

Costs:

- Two engines coexist.
- One full run of the self-tests takes about 90 minutes.
- The process is heavy.

## Not yet verified

- **The bit-for-bit comparison holds only up to 2.0.0.** "2,148 cells, 0 divergences" is the record at the 1.0.0 freeze (the cell count was counted from the reference manifest; the 0 divergences is what the project's API document records), and the 2.0.0 changelog also says bit-identical. The 3.x versions are guarded by a fast subset and fixed hashes; the full comparison was skipped in the cloud environment for lack of data, and making it up is on the project's to-test list. **I do not say the current version has been verified in full.**
- The core registers 130 self-tests. That is a static count (full mode at the 1.0.0 freeze was 67), and does not mean they were run when this was written.
- The figures in the false-positive part (26,214, 25,469, 143%, 928 of 932, 5,733 and 2.4%) are all as recorded in project documents; I did not recompute them.
- For the number of files depending on the old engine, the documents say 85; a static count of imports at the same point in time, excluding the engine itself and the new plan, gives 75. So I say only "more than 70".
- The source scan only flags candidates. Bad data it does not flag has to be caught at the result end by the concentration check; how much gets past both, I do not know.

## What a senior engineer would ask

**How do you know the data was broken rather than a real market move?**
That currency is a managed float with a narrow real range, yet the series held values far outside it and jumped repeatedly. The other 9 candidates the scan found were not deleted by the same threshold.

**How do you prevent look-ahead?**
The three layers above, plus the canaries: the audit mechanism itself has to be tested too.

**The core is at version 3 now. Does the bit-for-bit comparison still hold?**
The full one is on record only up to 2.0.0. 3.x relies on a subset and hashes. I will not blur that difference.

**Why mutation testing when all tests pass?**
Because the second-round review actually caught 3 fixes that were "declared fixed but guarded by no test".

**How much of this did you do?**
The rulings and the acceptance. The tracing, auditing and implementation were mostly carried out by AI sessions. The principle "do not modify the old engine" is mine; the concrete plan for a core built beside it was proposed by AI and approved by me.

## Where this series stands

The two episodes together make one claim: before saying a strategy works, one has to be able to say on which engine version, which data and which gate it has not yet been rejected.

So far no strategy has reached a point where I am willing to say "it works". That is not modesty; it is the current state of the ledgers.
