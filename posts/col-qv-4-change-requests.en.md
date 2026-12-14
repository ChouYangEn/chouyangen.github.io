Halfway through a research route, the session finds that the core engine undercounts overnight interest by one night. The fastest fix is to change that line. The rule in this project is: **not allowed.** The route may only file a change request with a minimal reproduction, and then go do something else.

This post is about that rule, "a route may not change the core", and the whole apparatus around it: how a request flows, what a version number means, who fixes on which branch, how merges happen, and how, after a fix, you know which existing conclusions need recomputing. It is the other half of [the research ledger](post:col-qv-3-research-ledger): the ledger governs a route's own numbers; this governs the boundary between a route and the core.

(As usual: no strategy content. The content of the requests is given by category only. The protocol was set in mid September together with the contract, the concurrency rules in October, and it was used at scale for the first time in mid November, when 27 requests were collected into three major versions.)

## The problem

Several routes share one core. The core is the ruler; the routes are the people measuring things with it. If the people measuring may also adjust the ruler, three things happen:

- Once the ruler changes, nothing measured with the old one can be compared with the new, and nobody knows which numbers the old ruler measured.
- Two routes each change it once: if they touch the same place, the merge conflicts; if different places, nobody has validated the merged ruler.
- The person adjusting the ruler is the person being measured. There is an incentive to adjust it in one's own favour; not malice, just the natural tendency to fix bugs while looking at results.

Yet never changing the core is not an option either: the defects the routes hit are real, and not fixing them means measuring with a wrong ruler.

## What is usually done, and what I did

The usual answer is code review: anyone may change it, and someone looks afterwards. That works in a human team because the reviewer has memory and context.

Here the researchers are AI sessions with no memory, and so are the reviewers. So I changed it to **role isolation plus a one-way flow**: three roles, each allowed to write only its own things; requests flow in one direction only; and every change to the core carries a machine-readable record from which a program can compute who is affected.

[![Three swimlanes of research governance: a route session may only file requests; the supervising session reads, records, opens decision sheets and merges; the core maintenance session fixes on its own branch and merges only after review and a full self-test; a route editing the core directly is forbidden](assets/posts/col-qv-4-change-requests/ink-cr-flow.en.svg)](assets/posts/col-qv-4-change-requests/ink-cr-flow.en.svg)

## Three roles

**The route session** researches in its own worktree on its own branch. Its rule file lists what it may not read, and the core's source is on that list; the only way it knows the core is the API document. On hitting a core problem it appends a request to the request file in its own folder (append only, never edit old ones), with the required attachments: a minimal reproduction, expected versus actual, the affected variants. Blocked variants are marked "waiting on this request", and the session works on something else. Working around it inside the route is forbidden: a workaround is a secret adjustment to the ruler.

**The supervising session** sits on the trunk and does no research. It reads the requests on each route branch with `git show branch:path`, without checkout, because a checkout changes the working directory's state and only one session may touch the trunk at a time. It records each request in the status table (accepted / deferred / rejected / done). Anything needing a human decision gets a decision sheet: one question per file, the options listed, a recommendation marked; the owner picks an option, and if there is no reply the recommendation is followed and noted. Which digit of the version to bump is decided here too. Finally, it merges.

**The core maintenance session** fixes on a fix branch, one commit per request; a change that touches data updates three documents in the same commit. Locally it runs only the quick self-test; the full one runs only in the cloud (about 90 minutes). Before merging it must pass independent review: another session, read-only, tracing call paths.

The three roles may not be the same session. This is not "preferably not"; the writable scopes in the rule files simply do not overlap.

## What a version number means

Here a version number is not "how many releases" but "did the numbers change":

- **Third digit**: a bug fix, numbers unchanged.
- **Second digit**: a new feature, existing numbers unchanged.
- **First digit**: existing numbers change.

Every changelog entry carries three fixed machine-readable lines: which request it answers; whether it changes numbers; which routes, venues, timeframes and conditions it affects. A core command reads those three lines, compares them against a route's variant ledger, and lists the variants to recompute. The first thing a route does on its next start is recompute those.

Two further rules sit beside it: every ledger row records the core version; and walk-forward raises an error if one verdict mixes numbers from two core versions. So "comparing old and new definitions side by side" is impossible at the program level.

1.0.0 is the exception: it bumped the first digit because the API was frozen, not because numbers changed. The record says so.

## Walked once for real: 27 requests into three major versions

On 13 November the five routes finished their first round, and the requests had accumulated to twenty-odd (27 after de-duplication on the route side: 2 to 7 from each of the five strategy routes, plus 3 from a tooling line). What happened that day:

1. The supervising session read the requests on every branch and opened 9 decision sheets. The next day the owner changed the sheets to "authorised to follow the recommendation": I had gone through all 9 questions, and not one needed its recommendation changed.
2. The core collected the fixes on a fix branch as 2.0.0: 13 entries, 8 changing numbers (categories: fill semantics, the expectancy denominator, cost stress including funding, the broker's interest nights, a fake-volume mask, price scaling, and so on).
3. An independent reviewer did a read-only re-check and found 6 items.
4. The full self-test ran in the cloud: the 2,148-cell comparison against the old engine was still bit-identical. Compatibility mode touches none of the changed paths, so what this step proves is "nothing that should not have moved was moved".
5. Before merging, a rehearsal with `git merge-tree`: six branches into the trunk, 0 conflicts, 0 overreach. Then always `git merge --no-ff`, never rebase: the history must keep the shape of "this was one merge".
6. The routes started, recomputed the affected variants, sixty-odd of them, and **not one verdict flipped**.

3.0.0 (11-28) and 3.1.0 (12-01) followed the same path. For 3.1.0 the review was raised to three reviewers plus a judge; the first round rejected 14 items, the second found 3 guarded by no test, and 27 mutations were confirmed one by one to turn red; that part is in [the autopsy post](post:col-qv-2-autopsy).

[![The core engine's version line: 14 versions, 41 changes, 13 of which change numbers; how 2.0.0 landed](assets/posts/col-qv-2-autopsy/ink-core-versions.en.svg)](assets/posts/col-qv-2-autopsy/ink-core-versions.en.svg)

## Concurrency rules

Several of these were set only after being hit:

- **Only one session at a time may work on the core in the main project folder.** On 15 September two sessions nearly overwrote each other.
- **Route worktrees share one root, at most 4 at a time.** Set on 7 October, for machine load.
- **A fixed merge order**: tooling lines first, the new core second, the routes next, and finally the routes sync the trunk.
- **Watch the state, not just the commits.** A route's state file says "closed", "blocked" or "stopped"; that is what the supervising session reads, not the commit count.
- **Process violations are recorded; history is not rewritten.** In 3.0.0, two data commits were not in the same commit as their documents, and the record itself notes the violation of the data-change checklist.

## Consequences

What it bought:

- Every change to the core comes with three things, a request, a record and an affected list, and it does not merge without all three.
- "Which version of the ruler measured this number" can always be answered.
- A route cannot adjust the ruler, so a route's conclusion has no preference about the core; the reviewer is read-only, so the reviewer has no preference about the fix either.

What it cost:

- Slow. After hitting a defect, a route waits for the request to travel the whole path before continuing that variant; in between it can only do other things.
- Many documents. Requests, the status table, decision sheets, the changelog, review records: five kinds of file, each with a fixed format.
- "One decision sheet per question" was fine at 9; with more, the owner's decisions become the bottleneck, which is why on 14 November it changed to "authorised to follow the recommendation". That is a concession, and I know it.

## Not yet verified

- "Sixty-odd variants, 0 flips" is the 2.0.0 record. I have not counted flips again for the recomputations after 3.0.0 and 3.1.0.
- The request counts differ in scope (27 de-duplicated on the route side; 28 rows in the core's table, 27 done), which is why I write "about 27".
- The independent reviewer is another AI session. It uses the same model as the session that made the fix; "independent" means no shared context and read-only, not a different mind. That limitation I cannot remove.

## What a senior engineer would ask

**Isn't this just an ordinary PR process?**
Similar in shape. Three differences: a route may not even read the core's source; the changelog is machine-readable and a program computes the affected variants; and a bit-for-bit comparison is required before merging. An ordinary PR process relies on the reviewer's memory; here nobody has one.

**Why `git show` and not a checkout?**
Because only one session at a time may touch the trunk's working directory. `git show` reads objects without touching it.

**Why `--no-ff`?**
After a rebase you can no longer see that "this batch came in as one merge". And "this batch" is exactly the unit for deciding which variants to recompute.

**Changing the decision sheets to "the AI follows its own recommendation": isn't that giving up governance?**
What was given up is the act of me nodding at each one, not the record. Every decision sheet is still there, with its recommendation and reasoning, and I can read them one by one afterwards. I conceded time, not traceability.

**Did you do this, or did the AI?**
Role isolation, the one-way flow, and "the version number says whether numbers changed": those three were mine. The details of the process (the step lists, the record formats, the merge-tree rehearsal) were proposed by AI sessions and approved by me. The fixes themselves and the reviews were done by AI sessions.

## Next

These posts have all been about the platform from September onward. [The next post](post:col-qv-8-old-lab-negatives) goes back to the three labs shut down between July and September: all of them negative results, and every later line of defence was first bitten there.
