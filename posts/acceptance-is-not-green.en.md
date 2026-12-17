I am responsible for accepting the work on a research data platform: an internal platform that moves the unit's report scripts, once run by people handing work from one to the next, onto the web; the development team and a few more colleagues use it to produce 15 fixed reports a year, and it carries 22 features migrated from older tools. Most of the code is not written by me: as of 2026-12-11 the repo has 1,775 commits, 1,721 of them carrying an AI co-author trailer, 97.0%. That number is usually read as "the code was written by AI"; I read it as: the one who writes is not the one who verifies, and acceptance is my responsibility. Which leaves one question: what exactly does acceptance have to check.

This post is only about that segment, recorded up to mid-December. How the work is divided, how it is isolated and how a baseline is recorded are in [One person, many agents](post:col-dp-4-ai-lanes) and [Gates Matter More Than Agent Count](post:gates-over-agent-count); this one picks up where they stop: once every gate is green, what is still missing.

Most of the platform's features do authority control: mapping institution addresses, written many different ways in publication data, onto standard codes. Level-1 authority works at the university and company level, level 2 at the college and department level, and country authority maps country codes.

## What a green light proves

The platform has no test framework and no CI. Each package ships a `validate_*.py` (99 of them by December, counting the main entry script), and one command runs them all. The merge gate is a comparison with the baseline, and its rule is one sentence: "the item count may not drop, and green may not turn red" (since late October). Features migrated from older tools also have golden parity: the same input, compared cell by cell for the same output; [the parity post](post:col-dp-9-parity) of the research-data-platform series is devoted to it.

One number here is easy to misread. On 2026-12-11 I ran the full set once in a Linux sandbox: of 98 scripts, 75 green and 23 red, 6,478 items passed. All 23 reds are environment: no database driver reachable, colleagues' repos not cloned, a real database needed; another 3 background-process timing checks and 15 workflow validations were also red in the sandbox. That run is not the merge gate; it answers "on another machine, which checks cannot run". The merge gate is the full set run on the platform's machine at integration time, compared with the baseline. There is no record from the production machine for that day, so only the sandbox numbers are given here, not "all green".

The green lights of validate and parity prove two kinds of **equivalence**, and only on the inputs they ran: equivalent to the previous version, and equivalent to the code before it was migrated. That real data will look the way the program assumes, that the screen can actually be clicked, that the result matches the old system: they prove none of these three. The three cases below each caught one: real data, a real screen, and things joined together.

## What is usually done, and what I did

The usual acceptance is green CI plus code review plus QA. I have no QA team, and my colleagues are users, not testers; and tests written by an agent go wrong together with the code written by an agent, the same misunderstanding written twice, green both times.

I split acceptance in half. **The machine half checks equivalence**: validate, parity, smoke tests; fast, and runnable at every merge. **The human half checks with real data**; it is slow, feasible only a few times per feature, and has two layers of its own: comparing with the old system's output answers "did the migration break it", which is still equivalence, only with real input; comparing with human answers or business rules is what answers "was it right in the first place". Then I force myself to write the human half down as a table, with the "not yet verified" column filled in honestly.

## Case one: one table before go-live

[![One table before go-live: 22 migrated features sorted into 3 verified, 5 fix first, 10 usable but unverified, 4 not verified, each with three columns: verified, not verified, priority](assets/posts/acceptance-is-not-green/ink-acceptance-table.en.svg)](assets/posts/acceptance-is-not-green/ink-acceptance-table.en.svg)

Reporting to colleagues on 2026-11-17, I sorted the 22 features migrated from the old tools into four categories: 3 verified, 5 fix first, 10 usable but unverified, 4 not verified. "Verified" had a fixed definition: run on real data, compared with the old system or human answers, no open problems.

A few numbers. Level-1 authority over a full period against the old system: 815,065 of 815,111 addresses got the same matched codes; each of the 46 differences has a known cause, 22 of them dictionary terms with full-width spaces at the ends that the old system cannot recognise, and the semantic difference is 0. One-to-one mapping against last year's human answers: 250 of 250. The term-adoption judgement (whether an external database's institution terms should be taken into the dictionary) matched the original tool's output cell for cell.

The 5 "fix first" features are the point of the table: **all of them were green in their own automated checks.** Country authority read the country code "NA" as a missing value and halted the whole batch (Namibia's code happens to be the default missing-value marker of the table library); level-1 and level-2 authority filled the country column of the corresponding author's row wrong, 195 rows and 15 rows; the database-reading level-2 authority matched the old system on 97.3% (1,965 of 2,020 rows), and 33 of the differences were letter case, which the platform distinguishes and the old system does not; the generic matcher failed on the whole real dictionary. Every one of these is "real data does not look the way the program assumed", and the small samples used by validate contain no Namibia.

It was not the first time. In the round two weeks earlier, in early November, the item counts of the 58 validate scripts there were then matched the baseline one by one, parity was 23 of 23, the headless-browser screen tests all passed, and I still caught two reds on a real screen with real data: the dropdown in the highly-cited-authors report workflow listed nothing; and level-1 authority writing a full period exceeded Excel's limit of 1,048,576 rows, producing 0 output files. One needs a real browser and a real click, the other a real full-period data volume; validate touches neither.

## Case two: green on the branch, a regression caught only after the merge

On 2026-12-09, after merging a branch for "write-effect warnings", the headless-browser script that exercises the start gate, which had passed 123 of 123, turned up reds. Every validate on the branch was green, and they had been run before the merge too.

The root cause was in the backend: to label each feature in the sidebar with "used in which workflow", it asked "which feature is this" once for each of a hundred-odd nodes, expanding roughly 13,000 declarations per catalog build, 2 to 4 seconds; and the catalog was rebuilt on every request. The check endpoint went past 2.5 seconds, and the front end let a stale response replace the "report a false block" button. After the fix the write-effects endpoint takes 0.01 seconds, 123 of 123.

This one belongs to "joined together": each side was correct on its own, and only slow when joined. Two lessons, both written into the rules: smoke tests run on the merged tree, not on the branch; and a time limit is a hard red, not a warning. Another smoke test went live the same day: every feature's pre-run check is called with default parameters, and an exception, a wrong signature or more than 20 seconds is red; the known-exceptions list may only shrink, never grow.

## Case three: a final screen of 8 features, including a SQL injection

The day before, in the final screening, I reviewed 8 features on real data and found a problem in every one: a resume-and-rerun handing back the previous run's hits, a parameter list cut to its first item, an uploaded file overwritten by an AI checkpoint, seven spots in shared screens…; and the last one, **the database-preparation feature concatenated table and database names straight into SQL and the connection string**.

The last one is a security hole. The table name is a free-text field on the form, and when the feature was migrated from the old tool in September its original string-building came along. The platform's only database-writing tool has long enforced "table-name allowlist plus parameterisation"; this feature did not take the same path. Its validate was green, because validate uses a fake connection and checks the shape of the output. In the screen each of the 8 features got one fix, the injection included; as of 12-11, some of those fixes are merged into the main line and the rest sit on a branch waiting to be merged.

A table name cannot be parameterised the way an ordinary value can, so the right fix is an allowlist. Static analysis tools will usually flag string-built SQL like this, too, which makes them a very cheap layer of checking.

**Parity guards "same as the original program", the original program built SQL this way, so parity is green forever.** An equivalence check preserves the original's holes intact; this is the cheapest example of "a green light only proves equivalence".

## A block must say why

Half of acceptance is what the user sees. Feature status is shown in the sidebar and in the Ctrl+K search: internal trial, in development, to be removed. A user knows which kind they are using before they click.

![The first three rows of the Ctrl+K search, each with a status badge on the right: internal trial, in development, to be removed](assets/posts/acceptance-is-not-green/ctrlk-stage-badges.webp)

*The first three rows of the Ctrl+K search (a real screen, cropped to drop rows that carry a project code name). The badge is declared by the feature itself; without a declaration it is not registered.*

A block always says why: add the file name, the file cannot be read, the cache has expired, the check timed out at 90 seconds; and each one has a "report a false block" button. In the post-merge regression above, that button was exactly what broke.

## What is not done

First what is done: 3 of the 22 are verified on real data; the causes of the 5 "fix first" are all found and their fixes scheduled; each of the 8 features caught in the screen got one fix. What is not done:

- The 10 "usable, unverified" and the 4 "not verified" are still in those columns as of mid-December.
- Only part of the fixes from the 8-feature screen is merged into the main line.
- No CI. On another machine 23 scripts cannot run, and which reds are environment and which are real breakage is something I look at every time.
- The smoke tests cover only the pre-run check and the start gate, not a full run to the end.
- Real-data acceptance is manual every time; the pre-launch table has not been mechanised.

## What a senior engineer would ask

**Why not pytest plus CI?**
Hooking up CI is not hard, about a day by my estimate; it is not done because I put it further down the list. The platform's Windows machine has no CI runner installed yet, and the price is that every run depends on someone remembering it: me, or the agent merging under the rules. The validate scripts are already collections of assertions; what is missing is a runner that runs them on its own. It is a known gap.

**Can't the agent write its own tests?**
It can, and it does. But the same misunderstanding gets written twice, which is why the human half is compared against real data, the old system and human answers, not against the code.

**Whose fault is a hole the AI wrote?**
Mine. 97% is the share of writing, not the share of responsibility. I signed off that SQL injection in September and caught it in December.

**Why is all-green parity still not enough?**
Because parity's reference is the original program, so the original's mistakes pass through untouched. Parity answers "did the migration break it", not "was it right to begin with".

Context: when to stop adding mechanisms is in [Three questions before adding a mechanism](post:mechanism-brake-three-questions); the map of the whole series is in [How I direct coding agents](post:how-i-direct-coding-agents).
