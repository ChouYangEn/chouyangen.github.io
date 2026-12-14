When a bibliometric number is computed wrongly, nothing raises an error. The report still prints; the numbers in it are just quietly wrong.

This post is about two tools: one makes the old system emit reference answers by itself, the other compares old and new cell by cell. How far it goes, up front: only the first slice (one analysis and one span of years, run from the configuration file all the way to a comparison report) matches cell by cell so far, 4 metrics times 10 years, 40 cells in all.

Background for those who have not read the rest. What this legacy bibliometrics system is and what my role was are at the start of the series, in "[IDs first, rescue the only copies, then talk about rewriting](post:col-lm-1-inventory)"; in short, a C# and VB bibliometrics program of about 165,000 lines with almost no tests, and I was preparing the ground for a Python rewrite; that inventory produced a replacement order. The next step was to move analyses to Python, and there was no way to prove that the new code computed the same as the old: the only check at the time was a person clicking through the screens, exporting to Excel and comparing by eye. This was July 2026; much of the code was implemented with AI coding agents, and the design, trade-offs and acceptance were mine.

## The problem

The thing I needed is called a test oracle, the reference answer a test uses to judge right from wrong: it must be produced automatically and be trustworthy. It has to satisfy three things:

- It equals what a person gets by operating the screens, or the comparison means nothing.
- It does not change the old analysis code. Once changed, it is no longer "the old system's answer".
- Unfinished parts must not look finished. The two languages differ in floating-point formatting and row order, so a naive comparison is a wall of false reds; a setting that is not implemented yet and gets silently ignored produces a false green. A false green is more dangerous than a false red.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Click through the screens by hand and compare Excel exports | cannot be re-run automatically; every change means another round of clicking |
| Use the existing Web API as the reference | patents only; calls the metric functions directly and skips the orchestration; advanced filters return empty values; may not have kept up with later changes |
| Add a headless command-line tool that goes through the same run entry point as the screens | building the target and the filters is a rewrite that mirrors the screen logic, so it can drift when the screens change |

I took the third and demoted the Web API to a second opinion. The precondition was one thing confirmed while reading the source: the analysis core does not depend on any screen component, so a new command-line project can reference the old code and bring no screens of its own.

Constraints that were not my choice: the old program's working directory held 358 uncommitted files and could not be touched directly, so command-line development went on a new branch. Not one old analysis program was changed: old analysis source files modified, 0 (checked against git's list of changed files).

![The Git graph of the old program's repository: 358 uncommitted files in the working directory, command-line tool development on a new branch](assets/posts/col-lm-2-oracle/git-graph.webp)

*The Git graph from the deck of the inventory's second week: my predecessors' uncommitted changes left untouched where they were, the command-line tool on a branch of its own.*

## What I did

### One: a headless reference-answer generator

[![Three-way verification: screen export, C# command line, Python command line, compared pairwise](assets/posts/col-lm-2-oracle/ink-three-way.en.svg)](assets/posts/col-lm-2-oracle/ink-three-way.en.svg)

The overall verification design is three-way: the screen export is the anchor, the C# command line is the reference answer that can be re-run automatically, the Python command line is the thing under test; the three are compared pairwise, and any disagreement must be attributable to one side. This section is the C# command-line side; the screen-export side is still only a design, see "How far it is verified".

It does very little: read a JSON configuration, build the analysis target and filters, call the same run entry point the screens use, recursively pull the data table back out of the output control, and write it as CSV. It does not guess at unsupported combinations; it returns a dedicated exit code and lists the valid values, so that nobody receives a wrong number that looks normal.

The size can be counted: the tool itself is 891 lines in 9 files; the parameter layer currently defines 11 small patent metrics and 6 small paper-count metrics.

### Two: cell-by-cell comparison, with five result statuses

[![One configuration runs on both sides; a cell-by-cell comparison ends in one of five statuses](assets/posts/col-lm-2-oracle/two-way.en.svg)](assets/posts/col-lm-2-oracle/two-way.en.svg)

Old and new read the same JSON case, and the option names in the configuration are the same strings on both sides. An orchestration script runs the Python side and can also call the old system to regenerate a baseline file (the reference answer the old system emits) when needed; rows are then aligned and compared cell by cell, and a difference is reported with the row number in the original file.

What counts as "equal" for a cell is fixed by rule: exact string comparison by default; with tolerance on, relative error applies only when both cells are numbers; when both sides are integer-valued they must still be exactly equal (50.0 equals 50, 50 does not equal 51); text cells are always compared exactly. The comparator has its own tests, and one of them pins this down: a real difference must fail.

| Status | Meaning | Counts as green? |
|:--|:--|:--|
| PASS | Both sides agree cell by cell | Yes |
| FAIL | Both sides produced a result and they disagree: done wrong | No |
| XFAIL | This combination is not ported yet and the code raises explicitly: not done yet (the name is borrowed from pytest's "expected failure") | No |
| MISSING_GOLDEN | There is no baseline file to compare with | No |
| ERROR | The run itself failed | No |

"Not done yet" and "done wrong" are two different things, recorded separately, and neither is a green light. An unported feature raises an exception and is marked XFAIL, so a green light always means a real comparison happened. Each item's status goes into a coverage ledger with three columns: whether the old system can produce an answer, whether the Python side exists, whether the two-way comparison has passed. "Two-way ticked" is the only definition of done in that ledger.

### Three: the Python side only produces SQL and computes; the connection comes from outside

The core only produces SQL and does the computing, and never touches a connection; how data is read is injected by the caller, so the core's only run-time dependency is pandas. Because it connects to a production database, every SQL statement passes a read-only check before it is sent: comments, strings and bracketed identifiers are stripped before matching, and only a single statement starting with SELECT or WITH is let through. That check has 29 parametrised test cases (11 allowed, 18 blocked).

## How far it is verified

- The first slice went through the whole pipeline: patent metrics, 2015 to 2024, 4 metrics, matching cell by cell in both directions. This is my coverage ledger and commit record from the time; while writing this I checked that the baseline file is 10 rows with a year column and 4 metric columns, and did not run the comparison again.
- 114 test functions: 77 for metrics, 17 shared, 20 for the comparison machine (18 of them the comparator's self-tests). Counted.
- Not verified: that the command-line tool's result equals the on-screen result is not on record. The computation is the same path; the risk is in building the target and the filters. What exists is a cross-consistency check (the per-year values equal the values obtained with a date filter); comparing once against a screen export as an anchor is a design only. So I do not say three-way verification is complete.
- Not verified: the command-line tool runs the packaged build of the metric library, not the current source the Python port was written against. So these 40 cells prove that the Python version agrees with the packaged build; whether the packaged build differs from the source of the time has not been confirmed, and is listed as to-do.
- Run times are not compared between the two sides: the Python side has a query cache, so the bases differ.

## Costs and what is not done

- Only one slice. Another 13 metric modules are ported as pure functions, but they have only unit tests on synthetic data; they are not wired into an analysis and have not passed the two-way comparison, so by the rule they cannot be ticked.
- The paper-count slice did not pass: the baseline holds fractional-counting decimals, and the old-system side answers "unsupported" for an empty filter.
- Tolerance is one value for the whole table; it cannot be set per column.
- The read-only check is only an application-level keyword guard against accidents and stacked statements; the thorough fix is an account with read-only permission.
- The Python package is version 0.0.1 and unpublished; all of this sits on a feature branch not yet merged to the main line.
- The API was fixed early so that the new platform (the research data platform I was building at the same time) could develop in parallel; the risk is held in two places: return values are wrapped in a result object that only grows, and anything unsupported raises one and the same exception type. Signatures are not promised before 1.0.

## Next

The screens offer nearly three hundred tickable options. The [next post](post:col-lm-3-spec) is about folding them into 9 operations, and why that thing is only a specification.
