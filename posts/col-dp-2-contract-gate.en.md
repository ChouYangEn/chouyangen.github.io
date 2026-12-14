The rule in the [previous episode](post:col-dp-1-workflow) was "nodes exchange files only". It makes the flow connect, and it puts an old question on the table: is the file that was handed over right?

Files filled in by hand, and files handed back by external programs, tend to fail in the same ways: a few rows missing, a few rows swapped, a wrong column. These used to be found only after downstream had finished computing, sometimes after the report was filed. This episode is about the lock I put on every input port: the data-contract gate.

## The problem

What has to be stopped is not "the program has a bug" but "what the previous step handed over does not match what the next step assumes". This kind of error has three properties:

- It happens at the hand-off, where each side on its own "did nothing wrong".
- The later it is found, the more it costs. Raising after downstream has computed everything, compared with never letting it start, differs by that whole wasted stretch.
- Blocking wrongly costs more than missing an error. If the gate stops a file that was in fact correct even once, nobody trusts it afterwards and people start going around the whole workflow.

The third point decides almost everything that follows.

## Options compared

**Write asserts inside the run function.** The least effort, but three things become impossible: checking a file without running the feature (a person has just handed a file in, or a setting changed and you want to re-check); levels and human waivers; and reporting more than the first error.

**Make the gate understand the business and predict "this period should have N rows".** It looks the smartest and is the most dangerous. Business numbers move, and one wrong prediction is one false block. I deliberately did not do this.

**One lock per input port, holding clauses one by one.** Clauses are separate from the feature's code, can run on their own, and each has its own level. This is what I chose.

## The decision: the lock sits on the input port

**Every input port has a lock.** A lock with no clauses always passes, but it is still drawn, so the chart distinguishes "deliberately not blocking" from "forgot to install one".

**Declaration and implementation are separate.** A flow declaration only names a checker and gives it options; every checker returns a result of the same shape: pass or not, a one-line summary, a table, and a hint for fixing it. The screen knows only this one shape, so a new checker needs no front-end change.

**There are 15 checkers** (counted from the registration lines at the end of the file):

| Group | Count | What it does |
|:--|:--|:--|
| Static file checks | 11 | File exists, sheets and headers, row count, text encoding, layout markers, row-count conservation, key conservation, columns that must (or must not) be filled, fields of a parameter file, the manifest of a whole archive, one column against a list |
| Dynamic precheck | 1 | Asks a feature's own precheck (for example, whether that period has been loaded into the database); not cached, and asked again every 30 seconds while failing |
| Feature contract | 2 | Clauses declared by the feature's author, attached automatically at registration |
| Permanent lock | 1 | "Connected, but not allowed to run yet" |

**The level is written on the clause, not on the checker.** The same check should block in one flow and only remind in another. There are three levels:

- `block`: a failure stops the node from starting.
- `warn`: flagged yellow, and the flow continues.
- `info`: only shows the numbers and takes no part in the verdict.

A `block` clause must be able to state its `why`, pointing at the downstream line that would break; a validation script checks that it is there.

[![The data-contract gate on an input port: clauses, checkers, three levels and five outcomes](assets/posts/col-dp-2-contract-gate/gate.en.svg)](assets/posts/col-dp-2-contract-gate/gate.en.svg)

A lock looks like this when written down (a rewritten, generic example, not a real flow):

```python
GateSpec("g_list", "Can this list be read?", checks=(
  Check("text_marker",  {...}, level="warn",
        why="a missing layout marker usually means copy-paste, but the data may still be usable"),
  Check("excel_schema", {"required_columns": [...]}, level="warn",
        why="the same export feeds several flows that need different columns"),
  Check("excel_schema", {"forbid_empty": ["name"]}, level="block",
        why="downstream reads this column on its first line; empty always raises"),
  Check("row_reconcile", {"mode": "equal"}, refs=("upstream_node.handed_out_file",),
        level="warn", why="this step only fills columns: rows in must equal rows out"),
))
```

Only one of the four clauses blocks. The fewer clauses block, the more each one has to stand up.

## A crashing checker must be visible

A checker is a program too, and it can fail. When it throws, the gate neither lets the file through quietly nor pretends the data is at fault: the exception is turned into a visible red gate whose message says "this is the checker's problem, not the data's".

The person handling the report sees red and needs to know whether to go to whoever handed in the file, or to me.

## Deliberately not predicting row counts

The conservation checks implement only three invariants that need no business knowledge: equal, must not grow, must not shrink. Key conservation adds two more: how many unique keys there are, and whether both sides hold the same set of keys.

The discipline I set for checkers is: only check what downstream code **actually reads**, and be able to point at the line. The gate does not know how many rows this period should have. It only knows "the rows handed out to have a column filled in must be the rows that come back". When that is wrong, it is really wrong.

There is a counter-principle holding this up: **an invented rule will block the whole line the day the data changes legitimately.** An export gains a column, a university changes its name, this period happens to have one field fewer: none of these is an error, but a clause written because "I felt it should be so" will stop them. One wrong block and nobody trusts the gate again. So every blocking clause has to answer, when it is written, "which downstream line breaks because of this"; if there is no answer, it is downgraded to `warn` or deleted.

## Features carry their own contracts

Clauses written by hand on a flow govern hand-offs on "this line". The other half is what a feature's author knows best: what my input must look like, and what I guarantee about my output. The SDK lets the author write that as ordinary functions (a simplified sketch below):

```python
@clause("every row has a name", level="block")
def names_filled(table): ...

@clause("row count unchanged after filling columns", level="warn")
def same_row_count(before, after): ...

requires("list_file", names_filled)       # what my input must satisfy
ensures("enriched_file", same_row_count)  # what my output guarantees
```

The same function is used in four places with an identical verdict:

1. The author's own pytest (through `assert_clause`).
2. When the author runs the feature in a local console.
3. When the feature runs on its own on the platform.
4. In the workflow's locks: at registration, the upstream `ensures` and the downstream `requires` are merged into the same lock automatically.

The fourth is the point: someone writing a feature does not have to understand workflows; their contract shows up on the edge by itself. For a node started by a workflow, the contract on the worker side switches to check-only, because the lock has already judged it once.

## Expected values taken from ① setup

One class of clause has no constant expected value: "which tables this delivery needs" or "which universities this run covers" is what the user chose in ① setup, and it can differ on every run. The usual way is to hard-code a list in the clause and then forget to change the clause when the settings change next period.

The approach tried on 2026-10-01 lets a clause say "this expected value comes from this field of ① setup" (`configref.cfg()`), and the value is substituted at the moment the lock runs. So the lock checks "is what was handed over the one ① setup asked for", not "is it the same as what I wrote last time"; change ① setup and the lock changes with it and re-checks. It substitutes values only and computes nothing; anything that needs computing (such as "has this period been imported into the database") goes to the dynamic pre-check, so that this mechanism does not grow into another expression language.

An honest postscript: the next day, once feature contracts were connected (point four of the previous section), most of the clauses on that report line that had been bound to ① setup were replaced by the features' own contracts, because a clause already reads that node's parameters, and that node's parameters are ① setup, so there is no need for the detour. The mechanism is now used in exactly one place, kept because only the flow knows that "these two nodes' parameters are really the same set". Tried, mostly superseded by a better approach, the remaining use justified: all three are written at the top of its document.

## After a lock fails

The node does not start, the status line says "lock failed", and the inspector lists each clause with the location, the actual value, the expected value and a hint. There are three ways out:

- **Fix upstream and check again.**
- **Inject a file on the edge.** This is the only path for manual intervention; a reason is required and the operator is recorded; the upstream node is marked "not used" automatically.
- **Waive.** A reason is required, the person is recorded, and it is written into that run's log.

Only a permanent lock cannot be waived. Opening it means changing the flow declaration, through version control.

The permanent lock has its own origin. On 2026-11-03 three newly written authority-control features were to be connected to the production report flows, and they produce import files meant for the database; the project lead's decision was "first put an explicit lock on every one of them in the workflow, meaning cannot run, and review their safety one by one later". So one more checker exists, `always_lock`: it never passes, and the waiver function refuses it outright. On the screen it is a third thing, distinct from "forgot to install a lock" and "a clause failed": connected, visible, but not yet allowed to run. Opening it means editing the declaration to remove that clause, in a commit, which stays in the version history.

![The gate blocks a bad file: a required column is missing and there are too few rows; the node shows "lock failed"](assets/posts/col-dp-2-contract-gate/gate-blocked.webp)

*A demo flow on synthetic survey data (not a real report flow; the interface is in Chinese). A file with a column missing and only 5 rows is handed in on purpose: two blocking clauses fail, the next node does not start, and the panel says what is missing, the actual and allowed range, and how to fix it.*

![The same lock on a good file: blocking clauses pass, a non-blocking clause flags two rows](assets/posts/col-dp-2-contract-gate/gate-warning.webp)

*The same lock on a normal file of 51 synthetic rows: the two blocking clauses pass, the non-blocking one is only flagged yellow, and the flow continues.*

Verdicts are cached by "the fingerprint of the clause declaration, the file, and the relevant parameters"; if none of the three changed, the check is not rerun.

## Consequences and costs

Gains: a bad hand-off stops at the door, with a message that says which row is wrong and who to talk to. Waivers leave a trace, so "why did this period go through like that" can be answered later.

Costs and boundaries, as the repository's own known limits state them:

- Some conservation clauses currently only warn and do not block.
- Checkers live in the workflow layer, so **a feature run on its own cannot use them** (the contracts a feature carries itself are the exception).
- The file specification on the reference page and the clauses on the gate are still two declarations and can drift apart.

## Numbers

- 15 checkers: 11 static, 1 dynamic, 2 feature contract, 1 permanent lock (counted from the registration lines). Binding expected values to ① setup was tried on 2026-10-01; the permanent lock is a decision of 2026-11-03.
- 26 contract clause functions written in production features and shared by tests and the platform, across 6 files; 5 more in the SDK's examples and scaffold (searched with `^@clause`, then classified file by file).
- How many real errors the gate has stopped, and how many times it blocked wrongly: I have no statistic I can cite, so I am not writing one.

## Not verified yet

- "One false block and nobody trusts it" is a design judgement, not a measured conclusion.
- Whether three levels are fine-grained enough will take more flows to tell.
- Golden-sample regression is a separate line of defence; it can only prove "unchanged", not "right to begin with".

## What a senior engineer would ask

**What if the gate is wrong and blocks correct data?**
A person can waive it, but must write a reason, and the name is recorded. Without a waiver people would go around the whole workflow, which is worse.

**Why not just use an existing schema validator?**
Structure checks are a small part of the 15. I care more about conservation across files (the relation between what went out and what came back) and about levels, waivers and traces, the parts that involve people.

**Won't `warn` turn into a yellow light nobody looks at?**
That risk is real, and I have no data on whether anyone looks. Putting the level on each clause is what lets this be tuned clause by clause without touching the checker.

**Can waivers be abused?**
A waiver does not stop anyone; it leaves a trace: the reason and the operator go into that run's log. That is a deliberate trade-off: I chose to make exceptions visible rather than pretend they do not exist.

## Next

Up to here, every feature on the platform was written on my side. The [next episode](post:col-dp-3-plugin-sdk) is about getting colleagues' code onto it without moving their code into the platform.
