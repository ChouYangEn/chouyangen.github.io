Halfway through a research route, the core engine turns out to be charging one financing night too few. The fastest fix is to change that line. The rule in this project is that you may not: a route can only file a change request with a minimal reproduction, then go and do something else.

This post is about that rule, "a route may not change the core", and the set of things around it: three roles, how a request flows, what a version number means, how merges are done, and how, after a fix, you know which existing conclusions need recomputing.

Background for anyone new here. This is my own personal quant research platform; its subject is how to reject an idea, it claims no strategy is profitable, and the content of requests is given here by category only. Several research routes share one core engine; the routes are run by memoryless AI sessions, and the reviewers are AI sessions too. [The post on how memoryless researchers keep a ledger](post:col-qv-3-research-ledger) governs a route's own numbers; this one governs the boundary between route and core. The protocol was fixed with the contract in mid-September 2026 and used at scale for the first time in mid-November. Role isolation, the one-way flow and the meaning of the version number are mine; the process details were proposed by AI sessions and approved by me; the fixes and the reviews were done by AI sessions.

## The problem

The core is the ruler; the routes measure with it. If the people measuring can adjust the ruler on the side, three things happen: once the ruler changes, no number measured with the old one can be compared with the new, and nobody knows which were measured with the old; two routes each change it once, and either the merge conflicts or the merged ruler is one nobody has validated; and the adjuster is the one being measured, so fixing bugs while looking at results naturally bends the ruler in its own favour. Never changing the core is not an option either; the defects routes hit are real.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Anyone may change it, with code review afterwards | Works in a human team because reviewers have memory and context; here they have neither |
| Freeze the core | Numbers stay comparable; not fixing means measuring with a wrong ruler |
| Role isolation with a one-way flow: three roles each writing only their own things, requests flowing one way, every change with a machine-readable record | Slow, many documents, my decisions become a bottleneck |

I took the third. Its shape is an ordinary PR (pull request) flow, with only three differences: routes may not even read the core's source, the changelog is machine-readable, and a bit-for-bit comparison precedes the merge. My three rules: a route may not change the core; the first digit of the version says whether numbers changed; merges are done by the supervising role, always `--no-ff`. Proposed by AI and approved by me: the step checklists, the record formats, the `git merge-tree` rehearsal. In mid-November I also gave one thing up, covered below.

## What I did

### Three roles, one-way flow

[![Three swimlanes of research governance: a route session may only file requests; the supervising session reads, records, opens decision sheets and merges; the core maintenance session fixes on its own branch and merges only after review and a full self-test; a route editing the core directly is forbidden](assets/posts/col-qv-4-change-requests/ink-cr-flow.en.svg)](assets/posts/col-qv-4-change-requests/ink-cr-flow.en.svg)

The route session researches in its own worktree on its own branch. Its rule file lists what it may not read, and the core's source is on that list; the only way it knows the core is through the API document. When it hits a core problem it appends one request to the request file in its own folder (append only, never edit old ones), with a minimal reproduction, expected versus actual, and the affected variants; blocked variants are marked "waiting on this request" and it does other work. Working around the problem inside the route is forbidden.

The supervising session sits on trunk and does no research. It reads each route branch's requests with `git show branch:path`, never checkout, because checkout changes the working tree and only one session at a time may touch trunk. It records them in a status table (accepted / deferred / returned / done). Anything needing a human opens a decision sheet: one question per file, options listed, a recommendation marked; I answer with an option, and without an answer the recommendation is followed and noted. Which version digit to bump, and the final merge, are decided here.

The core maintenance session fixes on a fix branch, one commit per request; a change that touches data updates three documents in the same commit. Locally it runs only the fast self-check; the full self-test runs only in the cloud (about 90 minutes). Before merge it passes an independent review: another session, read-only, tracing call paths.

The three roles cannot be the same session; the writable scopes in the rule files do not overlap.

### The version number says whether numbers changed

Third digit: a bug fix, numbers unchanged. Second: a new feature, existing numbers unchanged. First: existing numbers change. Every changelog entry carries three fixed machine-readable lines: which request it answers, whether it changes numbers, and which routes, venues, timeframes and conditions it affects. A core command reads those lines against the routes' variant ledgers and lists the variants to recompute; a route's first step at its next start is to recompute them. Two rules sit beside this: every ledger row records the core version, and walk-forward raises an error when one verdict mixes numbers from two core versions. 1.0.0 is the exception, a first-digit bump for the API freeze, as the record states.

### One real pass: 27 requests into three major versions

[![The core engine's version line: 14 versions, 41 changes, 13 of which change numbers; how 2.0.0 landed](assets/posts/col-qv-2-autopsy/ink-core-versions.en.svg)](assets/posts/col-qv-2-autopsy/ink-core-versions.en.svg)

In mid-November the five routes finished their first round and the requests had piled up to twenty-odd (27 after route-side deduplication). That round went in this order:

1. The supervising session read every branch's requests and opened 9 decision sheets. The next day I switched them to "authorised to follow the recommendation"; I went through all 9 and none needed a different answer.
2. The core collected them on the fix branch as 2.0.0: 13 entries, 8 of which change numbers (categories: fill semantics, expectancy denominator, cost stress, broker financing nights, fake-volume mask, price scale). The independent reviewer, read-only, found 6 items.
3. The cloud full self-test showed the 2,148-cell old-engine comparison still bit-identical, which proves nothing outside the intended paths was touched.
4. Before merging, `git merge-tree` rehearsed six branches into trunk with 0 conflicts and 0 out-of-scope changes; then everything merged `--no-ff` with no rebase, so the history keeps the shape of "this was one merge".
5. Each route recomputed its affected variants at its next start.

The overnight-interest request from the opening is the "broker financing nights" entry in 2.0.0: nights are now counted by the broker's rules, daylight saving included; it changes existing numbers, so it landed in 2.0.0, a first-digit bump. 3.0.0 and 3.1.0 followed the same road, and the 3.1.0 review was upgraded to three reviewers plus a judge, written up in [the post on the false-positive autopsy and the new backtest core](post:col-qv-2-autopsy).

The concurrency rules were each set after being hit: only one session at a time does core work in the main project folder (after two sessions nearly overwrote each other); at most 4 route worktrees open at once (machine load); a fixed merge order of tooling lines first, the new core version second, then the routes, and finally routes syncing trunk; supervision reads the route state file's "closed / blocked / stopped", not commit counts; process violations are recorded, not rewritten, and 3.0.0 has two data commits that were not in the same commit as their documents, which the record notes itself.

## How far it is verified

- After 2.0.0 landed, the routes recomputed sixty-odd variants and not one verdict flipped.
- 2.0.0's cloud full self-test: the 2,148-cell comparison bit-identical; the six-branch rehearsal 0 conflicts, 0 out of scope.

Not verified:

- "Sixty-odd variants, 0 flips" is the 2.0.0 record; I did not count flips again after 3.0.0 and 3.1.0.
- The request count differs by scope (27 after route-side deduplication; 28 rows in the core's table, 27 done), and the title uses the route-side 27.
- The independent reviewer is another AI session running the same model as the one that fixed; "independent" means no shared context and read-only, not a different brain. That limit I cannot remove.

## Costs and what is not done

- Slow: a route that hits a defect waits for the request to travel the whole road before continuing that variant.
- Many documents: requests, status table, decision sheets, changelog, review records, five kinds of file each with a fixed format.
- "One question per decision sheet" was fine at 9; at more I become the bottleneck, so it became "follow the recommendation". I no longer nod at each sheet, but every recommendation and its reason is still kept and can be checked afterwards.

## Next

These posts have all been about the platform after September. [The post on the three labs that were shut down](post:col-qv-8-old-lab-negatives) goes back to three labs shut down between July and September: all negative results, and every later line of defence was bitten there first.
