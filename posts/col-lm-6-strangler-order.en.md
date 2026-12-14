On 2026-11-09 a feature disappeared from the new platform's sidebar. It was still registered, still ran its daily validation, its job history still opened, search still found it. It was simply no longer listed. This episode is about one claim: when replacing a legacy system, **the order of the steps is itself the method**, and the "state" of every step has to be something you can write down.

[The previous episode](post:col-lm-4-rule-core) was about how the first-level authority-control core was ported verbatim, proven identical and sped up. This one steps back to look around it: in the autumn of 2026 the same job had four implementations at once, and the questions were who enters first, who is demoted, who is frozen, and what a freeze must say in writing. Then the same order is mapped onto the report layer, and the episode ends with a verification status table that has not been prettified.

## The problem

By the end of October 2026, "map an address to a first-level institution" had four coexisting implementations:

- The old system's VB/C#, in production, writing every period's output to the database.
- The tree route of another desktop tool from the same team: the dictionary flattened into a tree table, leaves matched by substring plus Levenshtein tolerance.
- The verbatim feature moved onto the new platform on 10-22, semantically identical to the old system.
- The "general matching core" the new platform wanted, which did not exist yet.

The textbook strangler pattern says: put a layer in front of the old system and route traffic to the new one bit by bit. But there is no "traffic" here. These are batch jobs a few people start a few times a period, and the risk is not load, it is **which answer people will trust**. Put three answers side by side in the sidebar and users trust whichever they click; and the comparison of 10-27 had already shown that the tree route's tolerance pairs 93% of its extra hits with differently named institutions on the real dictionary (previous episode). It cannot count as a hit.

The other constraint is people. One person ran this line while a dozen other features were being moved at the same time. Every implementation has to be maintained, validated, and have someone able to say "this is its current state".

## The options compared

**Write the general version directly and replace everything at once.** Skips the verbatim intermediate. The problem is that there is nothing to compare against: when the general version's output differs from the old system, you cannot tell whether the general version is wrong or whether generalisation was supposed to differ.

**List everything side by side and let users choose.** The fewest decisions. The cost is three answers and three sets of maintenance, and none of them ever retires, because nobody has grounds to say which one should go.

**Sequence the steps, give each a declared state, and declare states in code rather than by verbal agreement.** Verbatim first, core extracted, new version in parallel with tolerance demoted, old version unlisted but not deleted, dead ends frozen with written unfreeze conditions. Slow, and for a while the same job has two or three entry points.

## The decision and why

I took the third. Five steps, each with a date and evidence.

[![Five dated steps: port verbatim → extract the core → new version in parallel → unlist the old without deleting → freeze with conditions; beside each, the evidence at the time](assets/posts/col-lm-6-strangler-order/ink-order.en.svg)](assets/posts/col-lm-6-strangler-order/ink-order.en.svg)

**① 10-22: port verbatim as a feature, to serve as the ruler.** The old system's rule language and finder were ported line for line into three features on the new platform (first level, country, second level), with 128 automatic checks. Its purpose was not to be used by people but to be the ruler for every later version: only by comparing with it can you tell whose problem a "difference" is. The tree route was moved the same day (11 addresses as its oracle), because at that point nobody knew which route would win.

**② 10-28: extract the core, and the feature becomes an adapter.** The rule language and the finder moved into a core package with zero platform dependencies; the verbatim feature kept only its wiring, and its behaviour was re-proven at 19,999 of 20,000. The core was extracted **before** the new version appeared, not after: the new version was to use this core, not the verbatim feature.

**③ 11-03: the new version in parallel, with tolerance only in suggestions.** The new first-level authority control uses the rule core as its primary judgement; the tree route's Levenshtein tolerance was not thrown away, but it goes only into a "suggestions" bucket and never into "hits". The arrangement comes from the comparison of 10-27: of the 2,069 extra groups the tolerance produced, 93.3% were differently named institutions (the dictionary had a misspelt term registered under another institution, and the tolerance reconnected it to addresses with the correct spelling, amplifying a dictionary error into a result); yet it also genuinely rescued a few addresses with typos. So its value is "pointing at what the dictionary should fix", its place is the suggestions bucket, for a person to read. Both versions were visible in the sidebar at once, in two groups: rule-based, and rule-based (verbatim).

**④ 11-09: unlist the old, do not delete it.** Once the new version was tested, `listed` on the three verbatim features was set to `False`: their group disappears from the sidebar, but the features stay registered, daily validation and the cell-by-cell comparison keep running, history still opens, and Ctrl+K still finds them. Unlisting and deletion are two separate acts, and the time between them is there for "someone is still using it" to surface. On 12-10 one more layer was added: a platform-side list of "to be removed", and a feature on it carries a small badge in the sidebar, in search and on the home-page cards, while a workflow node wired to it is drawn with a dashed frame. **It is only a mark**: nothing is hidden, nothing is blocked, no feature's code is touched. Actually removing it is a separate commit.

![In Ctrl+K search results, marked features carry a "to be removed" badge and can still be clicked](assets/posts/col-lm-6-strangler-order/ctrlk.webp)

*Marked features can still be found and clicked; the badge tells you their state before you press. Screen from 2026-12.*

**⑤ 11-02: freeze, with the conditions written in the document.** The tree-route feature was marked `frozen` on 11-02. The reason can be stated: the tree table is a lossy intermediate form, the three boundaries (`$`, `*`, segment equality) collapse into one, and in a 20,000-row sample alone 80 hits were lost because of it; the tolerance mismatches 93%. But a freeze is not a deletion; it is a pause with conditions. Its document lists three unfreeze conditions (any one of them means come back and look): the new version's suggestions bucket goes live and the tree semantics are wanted as a third comparison; the old system switches to maintaining the tree directly instead of flattening it from the term list, so the tree table is no longer lossy; or the business side decides the tree-table route is to stay supported. The platform mechanism supports this: a feature whose `stage` is `frozen` is collected automatically into a "frozen area" in the sidebar, with its original location printed; the declaration stays where it is, and on unfreezing it returns by itself.

Taken together, the five steps were an exercise in making "state" into data: listed or not, in development, internal trial, frozen, to be removed, each a field the feature declares or a platform-side list, with the screen drawn from it. Not one state depends on verbal agreement or on reading commit messages.

**Six rounds and 23 outputs.** This line was part of integrating the whole desktop tool. The integration ran in six rounds, each with acceptance: a shared skeleton, unified data in and out, general matching, old tools on the new foundation, wrap-up. The progress report of 11-03 says: 23 outputs cell-identical before and after the move, 58 automatic checks all passing (the deck's own statement; the cell-by-cell comparison mechanism is the subject of the ninth episode of the previous series). "Acceptance every round" and "a state for every step" above are the same principle at two scales.

**The report layer, same order.** Replacing the report pipeline used the same idea, expressed as a table: one row per report (15), one column per stage (understand the flow → connect to the new flow → port to Python → wire into modules → confirm and hand over → confirm the numbers), the owner written in the column header.

[![Status matrix of 15 reports × 6 stages; snapshot of 2026-10-20: two ESI reports complete in all six cells, two highly-cited reports skipping the Python port, three WOS reports wired up to the fourth cell, the rest not started](assets/posts/col-lm-6-strangler-order/ink-report-stages.en.svg)](assets/posts/col-lm-6-strangler-order/ink-report-stages.en.svg)

Two things about this table are deliberate. First, it is dual-track: on the left the old flow is frozen, untouched and still runnable as before; the dates on the table are for "connecting the new technology", not for delivering reports, so report delivery is not delayed by the progress of the new flow. That sentence appears twice in the deck of 10-20, because it was the precondition for the business side to agree to run in parallel. Second, not every report walks every stage: the two highly-cited reports needed no Python port (the author's program could be connected directly), so that cell is skipped, not empty. The snapshot of 10-20: two ESI reports completed all six cells on 9/17 with numbers confirmed; two highly-cited reports finished internal testing on 9/25, awaiting confirmation; three WOS reports reached "wired into modules" on 10/2, with the first direct output in October; the remaining ranking reports not started.

**The verification table, not prettified.** The progress report of 11-17 divided the 22 features moved over from the desktop tool into four colours, with the criterion in the header: "verified" means run on real data and compared with the old system or with human answers.

| State | Count | Examples (numbers are the project's own records) |
|:--|--:|:--|
| Verified | 3 | One-to-one mapping identical to last year's human answers on all 250; term intake judgement cell-identical to the desktop tool; table cleaning |
| Compared, needs fixing first | 5 | First level, full period 815,065 / 815,111; country on a small sample 6,939 / 6,939 and second level 1,058 / 1,062 (907 papers), but the country column of the corresponding-author row is wrong (195 rows at first level, 15 at second); country code "NA" read as null; the database-reading second level 1,965 / 2,020 (97.3%), the difference being that the platform compares addresses case-sensitively and the old system does not, so 33 groups were missed; general matching on the real dictionary blocked as a batch by 206 broken terms |
| Usable, not fully verified | 10 | Correct on small data, lacking real data or a full period: flexible comparison (1.34 million pairs in 58.6 s), dictionary health check (one full period, 246 s), new-institution term generation (1 success in 6 runs, connection drops), author department-level refilling (37 of 76 groups agree with the human answers), and others |
| Not verified | 4 | Automatic program checks only: table Q&A, department mapping table; the other two are retired old versions |

This table went into the external progress report instead of only the green rows. Keeping "usable" apart from "verified" is the organisational form of the five-status table in episode two (PASS, FAIL, XFAIL, missing baseline, error): not done yet, done wrong and not verified are three different things.

## Consequences

Gains:

- At any moment every feature can state its own status, and the status is a field in the code from which the screen is drawn. Whoever takes over does not have to read commit messages to guess which feature still works.
- The old version's cell-by-cell comparison kept running after it was unlisted, so every later change to the new version (for example splitting outputs that exceed the Excel limit on 11-09, with import files of 50,000 rows each) still had a ruler; the new version's own comparison case is also pinned at 19,999 of 20,000.
- A freeze has conditions, so it does not turn into silent abandonment: if any of the three conditions holds, someone knows to come back.

Costs:

- For over a month the same job had two or three entry points. Users did ask "which one should I click".
- The validation of all four implementations has to be maintained. After the verbatim version was unlisted, its 128 checks and its parity comparison still run every day, pure cost.
- Names were not changed. The old system's name remains in the three old features, the derived versions and the report-data features; the business side's view was that renaming achieves nothing, and findability relies on search aliases. For a newcomer these names are a layer of history that needs explaining.
- "To be removed" is only a mark. As of 12-14 there is no schedule for actually deleting anything.

## Not yet verified

- "23 outputs cell-identical, 58 checks passing" is the progress report's own statement of 11-03; the cell-by-cell comparison is implemented, but I did not recount the "23" here.
- For the five red features in the verification table, the causes were found and fixes scheduled as of 11-17; the full-period re-comparison after the fixes is a colleague's next task, and I did not have that result when writing this.
- For the frozen feature, none of the three unfreeze conditions had held as of 12-14. Nobody has gone back to it since it was frozen, which is both the intended outcome and a sign that this design has not been tested yet.
- Whether anyone actually went back to the old report flow after October, under the dual-track "still runnable" promise, is not recorded in the decks.

## What a senior engineer would ask

**Why not put both versions behind one entry point with a feature flag and split by percentage?**
Because there is no percentage to split. This is not request traffic, it is a few batch jobs per period, and the two versions' outputs are allowed to differ by design (the new one has an extra suggestions bucket). A feature flag answers "who computes the same answer"; the question here is "which answer can be trusted", and the answers have to be laid side by side for a person, not hidden behind a flag.

**Unlisted but not deleted, frozen but not deleted: isn't that accumulating dead code?**
Yes. So every such state carries an exit: the unlisted carry the "to be removed" list, the frozen carry unfreeze conditions, and both point to "a separate commit". The accumulated dead code is deliberate, listed and dated, unlike dead code nobody knows whether anyone still uses. As for when it is actually deleted, I wrote it above: not scheduled.

**What happens on Linux, or across machines?**
State is a declaration and has nothing to do with the runtime. The verbatim version, the core and the new version are pure Python and run on Linux; the frozen area and the removal badge are presentation-layer matters. What is really tied to Windows is the old system itself, and the whole point of this sequence is that it can be measured, compared and replaced piece by piece without being touched.

**Why port the verbatim version first instead of writing the new version and using the old system's output as the ruler?**
The old system's output is results only, with no intermediate state. The new version adds a suggestions bucket and history-first ordering, so its differences from the old output mix "supposed to differ by design" with "done wrong". The verbatim version is a ruler with exactly the same semantics: first prove it against the old output at 815,065 of 815,111, then compare the new version against it, and what differs is only the design. One extra step, in exchange for every step's differences being attributable.

## Next

This series pauses here. Where the core went after extraction (five matching methods folded into one pipeline, three buckets, a human veto) is in [episode nine](post:col-er-9-aca-core) of another series; how the 180,000 "unmatched" addresses from a 15-second full-period run were fed back into the dictionary is [episode ten](post:col-er-10-dictionary-gap).
