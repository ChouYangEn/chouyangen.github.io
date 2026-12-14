As of 2026-12-11 the research data platform's repo has 1,775 commits, 1,721 of them carrying an AI co-author trailer: 97.0%. That number is usually read as "the code was written by AI". I read it as something else: **the one who writes is not the one who verifies, and 100% of the acceptance responsibility is mine.** Which leaves one question: what exactly does acceptance have to check.

This post is only about that segment. How the work is divided, how worktrees are isolated and how a baseline is recorded are in [One person, many agents](post:col-dp-4-ai-lanes) and [Gates Matter More Than Agent Count](post:gates-over-agent-count); this one picks up where they stop: once every gate is green, what is still missing.

## What a green light proves

The platform has no test framework and no CI. Each package ships a `validate_*.py` (99 of them by December), one command runs them all, and the baseline rule is one sentence: "the item count may not drop, and green may not turn red" (since 2026-10-22). Features migrated from older tools also have golden parity: the same input, compared cell by cell for the same output (the DP series has [a post](post:col-dp-9-parity) devoted to it).

All of that green proves two kinds of **equivalence**: equivalent to the previous version, and equivalent to the code before it was migrated. It does not prove three things: that real data will look the way the program assumes; that the screen can actually be clicked; that the result matches the old system. The three gaps each have a name: equivalent is not correct, code is not the screen, one piece is not the whole. The three cases below each caught one of them.

## What is usually done, and what I did

The usual acceptance is green CI plus code review plus QA. I have no QA team, and my colleagues are users, not testers; and tests written by an agent go wrong together with the code written by an agent, the same misunderstanding written twice, green both times.

What I did was split acceptance in half. **The machine half checks equivalence**: validate, parity, smoke tests; fast, and runnable at every merge. **The human half checks correctness**: real data, the old system's output, human answers; slow, and feasible only a few times per feature. Then I force myself to write the human half down as a table, with the "not yet verified" column filled in honestly.

## Case one: one table before go-live

[![One table before go-live: 22 migrated features sorted into 3 verified, 5 fix first, 10 usable but unverified, 4 not verified, each with three columns: verified, not verified, priority](assets/posts/acceptance-is-not-green/ink-acceptance-table.en.svg)](assets/posts/acceptance-is-not-green/ink-acceptance-table.en.svg)

Reporting to colleagues on 2026-11-17, I sorted the 22 features migrated from the old tools into four categories: 3 verified, 5 fix first, 10 usable but unverified, 4 not verified. "Verified" had a fixed definition: run on real data, compared with the old system or human answers, no open problems. Each category has three columns: what has been verified, what has not (written honestly), and priority.

A few numbers, with how they were counted. Level-1 institution authority over a full period against the old system: 815,065 of 815,111, 46 rows off (one full period of the old system, 2026-11). One-to-one mapping against last year's human answers: 250 of 250. The term-adoption judgement matched the original tool's output cell for cell.

The 5 "fix first" features are the point of the table: **all of them were green in their own automated checks.** Country authority read the country code "NA" as a missing value and halted the whole batch (Namibia's code happens to be the default missing-value marker of the table library); level-1 and level-2 authority filled the country column of the corresponding author's row wrong, 195 rows and 15 rows; the database-reading level-2 authority matched the old system on 97.3% (1,965 of 2,020 rows), and 33 of the differences were letter case, which the platform distinguishes and the old system does not; the generic matcher failed on the whole real dictionary. Every one of these is "real data does not look the way the program assumed", and the small samples used by validate contain no Namibia.

It was not the first time. In the 2026-11-04 round, the item counts of 58 validate scripts matched the baseline one by one, parity was 23 of 23, the headless-browser screen tests all passed, and I still caught two reds on a real screen with real data: the dropdown in the highly-cited-authors workflow listed nothing; and level-1 authority writing a full period exceeded Excel's limit of 1,048,576 rows, producing 0 output files. The first needs a real browser and a real click; the second needs a real full-period data volume; validate touches neither. For that round I wrote the verdicts as three kinds: pass, fail, discounted.

## Case two: a post-merge smoke test caught a regression, 60 of 64

On 2026-12-09, after merging a branch for "write-effect warnings", the headless-browser script that exercises the start gate dropped from 123 of 123 to 60 of 64. Every validate on the branch was green, and they had been run before the merge too.

The root cause was in the backend: to label each feature in the sidebar with "used in which workflow", it asked "which feature is this" once for each of a hundred-odd nodes, expanding roughly 13,000 declarations per catalog build, 2 to 4 seconds; and the catalog was rebuilt on every request. The check endpoint went past 2.5 seconds, and the front end let a stale response replace the "report a false block" button. After the fix the write-effects endpoint takes 0.01 seconds, 123 of 123.

This one is "one piece is not the whole": each side was correct on its own, and only slow when joined. Two lessons, both written into the rules: smoke tests run on the merged tree, not on the branch; and a time limit is a hard red, not a warning. Another smoke test went live the same day: for every feature, call its pre-run check with default parameters plus one minimal xlsx per file field; red means an exception, a wrong signature, or more than 20 seconds; the known-exceptions list may only shrink, never grow.

## Case three: a final screen of 8 features, including a SQL injection

On 2026-12-08 I screened the features one by one on real data, and 8 had problems: the flexible matcher's resume-and-rerun handed back the previous run's hits; table cleaning kept only the first parameter; the generic matcher failed on the whole real dictionary; the department-level refill's uploaded file was overwritten by an AI checkpoint; level-1 authority's country code NA; term adoption compared only the columns whose packages could be installed; seven spots in shared screens; and **the database-preparation feature concatenated table and database names straight into SQL and the connection string**.

The last one is a security hole. The table name is a free-text field on the form, and when the feature was migrated from the old tool in September its original string-building came along. The platform's only database-writing tool has long enforced "table-name allowlist plus parameterisation"; this feature did not take the same path. Its validate was green, because validate uses a fake connection and checks the shape of the output. As of 12-11, some of the 8 fixes are merged into the main line and the rest sit on an unmerged branch.

This is where the boundary of parity has to be stated plainly: **parity guards "same as the original program", the original program built SQL this way, so parity is green forever.** An equivalence check preserves the original's holes intact. It is the cheapest example of "equivalent is not correct".

## A block must say why

The other half of acceptance is what the user sees. Feature status is shown in the sidebar and in the Ctrl+K search: internal trial, in development, to be removed. The "usable, unverified" column is not only in my table; it is visible on the screen, so a user knows which kind they are using before they click.

![The first three rows of the Ctrl+K search, each with a status badge on the right: internal trial, in development, to be removed](assets/posts/acceptance-is-not-green/ctrlk-stage-badges.webp)

*The first three rows of the Ctrl+K search (a real screen, cropped to drop rows that carry a project code name). The badge is declared by the feature itself; without a declaration it is not registered.*

A block always says why: add the file name, the file cannot be read, the cache has expired, the check timed out at 90 seconds; and each one has a "report a false block" button. In the 60-of-64 regression above, that button was exactly what broke.

## Numbers

- 1,775 commits, 1,721 with an AI co-author trailer (97.0%), counted in the repo on 2026-12-11.
- 99 validate scripts; the run-everything command covers 98, 75 green and 23 red (all reds are environment, timing or sandbox), 6,478 items passed (inventory of 2026-12-11).
- The 11-17 table: 22 features, 3 / 5 / 10 / 4. The 11-04 round: 58 validate scripts with matching item counts, parity 23 of 23, 2 reds caught on real data.
- The 12-09 regression: 123/123 to 60/64 to 123/123; check endpoint from over 2.5 s to 0.01 s.
- The 12-08 screen: 8 features with problems, 1 of them a SQL injection.

## What is not done

- The 10 "usable, unverified" and the 4 "not verified" are still in those columns as of 12-14.
- Only part of the fixes from the 8-feature screen is merged into the main line.
- No CI. The 23 reds in validate_all are themselves the "needs a person" column, and that person is me every time.
- The smoke tests cover only the pre-run check and the start gate, not a full run to the end.
- Real-data acceptance is manual every time; the 11-17 table has not been mechanised.

## What a senior engineer would ask

**Why not pytest plus CI?**
A single Windows machine, and verification has to reach a database on the campus network that no CI runner can reach. The validate scripts are already collections of assertions; what is missing is the runner. That is a trade-off, not a virtue.

**Can't the agent write its own tests?**
It can, and it does. But the same misunderstanding gets written twice, which is why the human half is compared against real data, the old system and human answers, not against the code.

**Whose fault is a hole the AI wrote?**
Mine. 97% is the share of writing, not the share of responsibility. I signed off that SQL injection in September and caught it in December.

**Why is all-green parity still not enough?**
Because parity's reference is the original program, so the original's mistakes pass through untouched. Parity answers "did the migration break it", not "was it right to begin with".

Context: when to stop adding mechanisms is in [Three questions before adding a mechanism](post:mechanism-brake-three-questions); the overview of the six practices is in [How I direct coding agents](post:how-i-direct-coding-agents).
