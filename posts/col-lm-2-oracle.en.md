When a bibliometric number is computed wrongly, nothing raises an error. The report still prints; the numbers in it are just quietly wrong.

[The previous episode](post:col-lm-1-inventory) produced a replacement order. But to move the old bibliometrics system's analyses to Python, one thing was still missing: after a port, how do I know the new code computes the same as the old? The old system had no tests and no specification. The only way to verify at the time was for a person to click through the screens, export to Excel and compare by eye.

This episode is about two tools: one makes the old system emit reference answers by itself, the other compares old and new cell by cell. How far it goes, up front: **only the first slice matches cell by cell so far, 4 metrics times 10 years, 40 cells in all.**

## The problem

The thing I needed is called a test oracle: a "correct answer" that can be produced automatically and can be trusted. It has three conditions.

- It must equal what a person gets by operating the screens, or the comparison means nothing.
- It must not change the old analysis code. Once changed, it is no longer "the old system's answer".
- Unfinished parts must not look finished. The two languages differ in floating-point formatting and in row order, so a naive comparison is a wall of false reds; and the other way round, a setting that is not implemented yet and gets silently ignored produces a false green. A false green is more dangerous than a false red.

## The options compared

| Approach | Upside | Problem |
|:--|:--|:--|
| Click through the screens by hand and compare Excel exports | Closest to what users see | Cannot be re-run automatically; every change means another round of clicking |
| Use the existing Web API as the reference | Already there, callable from code | Patents only; calls the metric functions directly and skips the orchestration; advanced filters return empty values; and it may not have kept up with later changes |
| Add a headless command-line tool that goes through the same run entry point as the screens | Same code path as the screens for the computation; zero changes to old analyses | Building the target and the filters is a rewrite that mirrors the screen logic, so it can drift when the screens change |

## Where the decision came from

In the second week of the inventory I found that an old Web API / command-line interface still existed, with Swagger; what colleagues called "the API" was this. It was the first time I saw that the old system's computation could be invoked without going through the screens. The development plan changed to three tasks as a result: task one, pull the screens' computation out to the command line, on the same engine (the C# command line); task two, the Python version (the Python command line); task three, verify that "the screens, the C# command line and the Python command line produce the same", with large-scale automated tests. Command-line development went on a new branch, because the old program's working directory held 358 uncommitted files (Git graph screenshot, the deck's own statement) and could not be touched directly.

![The Git graph of the old program's repository: 358 uncommitted files in the working directory, command-line tool development on a new branch](assets/posts/col-lm-2-oracle/git-graph.webp)

*The Git graph from the deck of 2026-07-14.*

The design of the three-way verification: the screen export is the anchor, the C# command line is the reference answer that can be re-run automatically, the Python command line is the thing under test; the three are compared pairwise, and any disagreement must be attributable to one side.

[![Three-way verification: screen export, C# command line, Python command line, compared pairwise](assets/posts/col-lm-2-oracle/ink-three-way.en.svg)](assets/posts/col-lm-2-oracle/ink-three-way.en.svg)

The rest of this episode is task one and half of task two; the first pair of task three (screens against the C# command line), as "Not yet verified" says, is a design with no record. The idea of "first make the old system a tool a program can call, then use it as the reference answer" was done once more later on the new platform, as the cell-by-cell comparison every ported feature has to pass ([episode nine of another series](post:col-dp-9-parity)); whether the two are one continuous line the decks do not say, and I treat it as the second implementation of the same idea.

## The decision and why

I took the third, and demoted the Web API to a second opinion.

What makes it possible is one thing confirmed while reading the source: **the analysis core does not depend on any screen component at all.** So a new Console project can reference the old code and bring no screens of its own.

It does very little: read a JSON configuration, build the analysis target and filters, call the same run entry point the screens use, recursively pull the data table back out of the output control, and write it as CSV. It does not guess at unsupported combinations: it returns a dedicated exit code and lists the valid values. Better no answer than a wrong one.

The size and the boundary can be counted:

- The tool itself is 891 lines in 9 files (per-file line counts added up, build output excluded).
- The 11 commits that built it touched, outside the tool's folder, only 5 documents and 1 solution file. Old analysis source files modified: 0 (checked against git's list of changed files).
- The parameter layer currently defines 11 small patent metrics and 6 small paper-count metrics.

**The comparison is the other half.** Old and new read the same JSON case, and the enumerated vocabulary is mirrored one to one on both sides. An orchestrator runs the Python side and can also call the old system to regenerate a baseline file when needed. Rows are then aligned and compared cell by cell; a difference is reported with the row number in the original file.

[![One configuration runs on both sides; a cell-by-cell comparison ends in one of five statuses](assets/posts/col-lm-2-oracle/two-way.en.svg)](assets/posts/col-lm-2-oracle/two-way.en.svg)

What counts as "equal" for a cell is fixed by rule:

- The default is exact string comparison.
- With tolerance switched on, relative error applies only when both cells are numbers.
- When both sides are integer-valued they must still be exactly equal: 50.0 equals 50, 50 does not equal 51.
- Text cells (N/A, for example) are always compared exactly.

The comparator has its own tests, and one of them pins this down: a real difference must fail.

**There are five result statuses, not two.**

| Status | Meaning | Counts as green? |
|:--|:--|:--|
| PASS | Both sides agree cell by cell | Yes |
| FAIL | Both sides produced a result and they disagree: done wrong | No |
| XFAIL | This combination is not ported yet and the code raises explicitly: not done yet | No |
| MISSING_GOLDEN | There is no baseline file to compare with | No |
| ERROR | The run itself failed | No |

This table is the point of the episode. "Not done yet" and "done wrong" are two different things and are recorded separately; and neither is a green light. An unported feature raises an exception and is marked as an expected failure, so a green light always means a real comparison happened. Each item's status goes into a coverage ledger with three columns: whether the old system can produce an answer, whether the Python side exists, and whether the two-way comparison has passed. **"Two-way ticked" is the only definition of done in that ledger.**

The Python side makes one more cut: the core only produces SQL and does the computing, and never touches a connection; how data is read is injected by the caller. So the core has exactly one run-time dependency, pandas, and database packages are optional extras. Because it connects to a production database, every SQL statement passes a read-only check before it is sent: comments, strings and bracketed identifiers are stripped before matching, and only a single statement starting with SELECT or WITH is let through. That check has 29 parametrised test cases (11 allowed, 18 blocked; the commit message says 28, and I go by the count from parsing the test file).

## Consequences

Gains:

- The first slice went through the whole pipeline: patent metrics, 2015 to 2024, 4 metrics, matching cell by cell in both directions. This is the project's own record (the coverage ledger and the commit message at the time). When this record was compiled, the baseline file was checked to be 10 rows with a year column and 4 metric columns; the comparison itself was not re-run.
- 114 test functions (77 for metrics, 17 shared, 20 for the comparison machine, 18 of which are the comparator's self-tests). This was counted.
- "Was the port correct?" went from looking with your eyes to a command that turns red.

Costs, and what was not reached:

- **Only one slice.** Another 13 metric modules have been ported as pure functions, but they have only unit tests on synthetic data; they are not wired into an analysis and have not passed the two-way comparison. By my own rule they cannot be ticked.
- The paper-count slice did not pass: the baseline holds fractional-counting decimals, and the old-system side answers "unsupported" for an empty filter.
- Tolerance is one value for the whole table; it cannot be set per column.
- The read-only check is only an application-level keyword guard against accidents and stacked statements. The code comment says so too: the thorough fix is an account with read-only permission.
- The Python package is still version 0.0.1 and unpublished; all of this work sits on a feature branch that has not been merged back to the main line.

## Not yet verified

- **That the command-line tool's result equals the on-screen result has not been put on record.** The computation is the same path; the risk is in building the target and the filters. By design, the first time each analysis is wired up it should be compared once against a screen export as an anchor. What exists so far is only a cross-consistency check (the per-year values equal the values obtained with a date filter); the anchor comparison is a design with no record. So I do not say "three-way verification between screens, command line and new code is complete".
- **The reference answers have a version trap that is still open.** The command-line tool runs the packaged build of the metric library, not the current source that the Python port was written against. The documents list it as to-do.
- I do not compare the run times of the two sides: the Python side has a query cache, so the two are not measured on the same basis.

## What a senior engineer would ask

**Only one slice went through. What is this project's result, exactly?**
Turning "a rewrite that cannot be verified" into "a migration that can be verified cell by cell and divided among people": the reference-answer generator, the comparison harness and the coverage ledger all work, and one slice proves the whole pipeline runs end to end. I will not say the migration is complete.

**How do you handle floating-point and formatting differences without letting real errors through?**
The four rules above. Tolerance is for decimals only; integer values are exact; text is exact; and a test pins "a real difference still fails".

**Why not trust the existing Web API?**
It does not take the path users take: it skips the orchestration and covers patents only. It can be a second opinion, not the reference.

**Fixing the API this early: are you not afraid of freezing something half-done?**
The roadmap originally put it after the full set of slices; it was moved earlier so that the new platform's side could develop in parallel. The risk is held in two places: return values are wrapped in a result object that only grows; anything unsupported raises one and the same exception type. The version is 0.0.1, and signatures are promised only from 1.0.

## Next

With reference answers and a comparison in place, what remains is scope: the screens offer nearly three hundred tickable options, so is each one to be copied by hand? [The third episode](post:col-lm-3-spec) is about folding them into 9 operations, and why that thing is only a specification.
