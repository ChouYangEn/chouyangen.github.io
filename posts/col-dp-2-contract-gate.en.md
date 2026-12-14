On a report line, the files people back-fill by hand and the files external programs send back share the same faults: a few rows missing, a few rows swapped, the wrong columns. These used to surface after the downstream had computed, sometimes after the report was filed; the whole wasted stretch is the price of that kind of error.

This post is about the lock I put on every input port: the data-contract gate. How a lock is declared, how levels are assigned, what a person can do when it fails, and how a feature author's own checks plug in.

Background for anyone who has not read the earlier posts: I am a research assistant in a lab at National Taiwan University. From July 2026 I turned a set of hand-relayed report scripts into an internal research data platform, single machine, no CI, with most of the code written by AI coding agents and the rules and acceptance mine. The rule of [the previous post](post:col-dp-1-workflow) was "nodes exchange files only"; it made the line connect, and it put "is the file that came across right" on the table.

## The problem

What has to be stopped is not "the program has a bug" but "what the upstream step produced does not match the downstream step's assumptions". That kind of error has three properties:

- It happens at the hand-off, and neither side did anything wrong on its own.
- The later it is found, the more it costs. Raising after the downstream has computed everything, versus never letting it start, differs by the whole wasted stretch.
- Blocking wrongly costs more than missing. Once the gate stops a file that was in fact correct, nobody trusts it again, and people start routing around the whole workflow.

The third point drove almost every design decision that follows.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| An assert inside the feature's run function | A file cannot be checked without running the feature; no levels, no human waiver; only the first error is reported |
| A gate that knows the business and predicts "this period should have N rows" | Business numbers change; one wrong prediction is a false block |
| A lock on every input port, carrying clauses one by one | Clauses must be written and maintained by people; one more layer of screen to learn |

I took the third, and set one discipline for clauses: check only what the downstream program really reads, and be able to point at the line. The gate does not know how many rows this period should have; it only knows "N rows went out to be filled in, N should come back". Invented rules block the whole line the day the data changes legitimately: an export gains a column, a school renames itself, this period happens to lack one field. None of those is an error.

Not mine to decide this time: the content of each clause is written by whoever owns that feature; I set the shape and the levels. "Lock all three new features first and audit them one by one later" was the project lead's decision (below). The checkers and the screens were mostly implemented by agents.

## What I did

### One: a lock on every input port, the level written on the clause

Every input port has a lock. A lock with no declared clauses always passes, but it is drawn, so the chart distinguishes "deliberately not blocking" from "forgot to install one".

The flow declaration names only the checker and its options; every checker returns a result of the same shape: pass or fail, a one-line summary, a table, a fix hint. The screen knows only that shape, so a new checker needs no front-end change. There are 15 checkers:

| Category | Count | What it does |
|:--|:--|:--|
| Static file checks | 11 | file exists, sheets and headers, row count, text encoding, layout markers, row conservation, key conservation, required fields filled, parameter-file fields, the manifest of a whole archive, one column against one list |
| Dynamic precheck | 1 | asks a feature's own precheck (for example, has this period been imported into the database); never cached, re-asked every 30 seconds while failing |
| Feature contracts | 2 | clauses declared by the feature author, attached automatically at registration |
| Permanent lock | 1 | connected, but not yet allowed to run |

The conservation checks are only three invariants that need no business knowledge: same count, may not grow, may not shrink; key conservation also looks at how many unique keys there are and whether the two key sets are the same.

The level is written on the clause, not on the checker: the same check should block in one flow and only warn in another. `block` fails and the node does not start; `warn` is flagged yellow and the flow continues; `info` only shows the numbers. A `block` clause must carry a `why` that points at the downstream line that would break, and the validation script checks that it is there.

[![The data-contract gate on an input port: clauses, checkers, three levels and five outcomes](assets/posts/col-dp-2-contract-gate/gate.en.svg)](assets/posts/col-dp-2-contract-gate/gate.en.svg)

A lock reads like this (a rewritten generic example):

```python
GateSpec("g_list", "Is this list readable?", checks=(
  Check("text_marker",  {...}, level="warn",
        why="layout marker missing, usually a paste; the data may still be usable"),
  Check("excel_schema", {"forbid_empty": ["name"]}, level="block",
        why="downstream reads this column on its first line; empty always raises"),
  Check("row_reconcile", {"mode": "equal"}, refs=("upstream_node.file_out",),
        level="warn", why="this step only fills columns; rows in must equal rows out"),
))
```

Only one of the three blocks. The fewer clauses that block, the more each one has to stand up.

Checkers are programs too and can fail. When one raises, the gate neither quietly passes nor pretends it is a data error: the exception becomes a visible red gate whose message says "this is the checker's problem, not the data's". The clerk who sees red needs to know whether to call the person who delivered the file, or me.

### Two: three exits after a lock fails

The node does not start, the status bar says "lock failed", and the inspector lists, clause by clause, the location, the actual value, the expected value and a fix hint. There are three exits: fix the upstream and recheck; inject a file on the line, with a mandatory reason, the operator recorded, and the upstream automatically marked "not used"; or waive by hand, with a mandatory reason, the person recorded, written into that run's log. A waiver stops nobody; it leaves a trace.

![The gate blocks a bad file: a required column is missing and there are too few rows; the node shows "lock failed"](assets/posts/col-dp-2-contract-gate/gate-blocked.webp)

*A demonstration flow on synthetic survey data. A file deliberately missing a column and holding only 5 rows: the two blocking clauses fail, the next step does not start, and the panel says what is missing, the actual value against the allowed range, and how to fix it.*

![The same lock on a good file: blocking clauses pass, a non-blocking clause flags two rows](assets/posts/col-dp-2-contract-gate/gate-warning.webp)

*The same lock on a normal 51-row synthetic file: the two blocking clauses pass, the non-blocking one only flags yellow, and the flow continues.*

Only the permanent lock cannot be waived. It dates from early November of that year: three newly written authority-control features (authority control: mapping inconsistently written institution names onto standard codes) were to join the production report flow, and their output is an import file destined for the database. The project lead's decision was to write a lock on all of them in the workflow first, marking them as not executable, and audit their safety one by one later. So a checker `always_lock` was added: it never passes, and the waiver function rejects it outright. On the screen it is a third thing, distinct from "no lock installed" and "clause failed". Opening it means editing the declaration to remove that clause, through a commit, in the version history.

Verdicts are cached by the fingerprint of the clause declaration, the file and the relevant parameters; if none of the three changed, nothing reruns.

### Three: features bring their own contracts

Hand-written clauses in a flow govern the hand-offs of that line. The other half is what the feature author knows best: what my input must look like, what I guarantee about my output. The SDK lets the author write that as ordinary functions (a simplified sketch):

```python
@clause("every row has a name", level="block")
def names_filled(table): ...

@clause("row count unchanged after filling", level="warn")
def same_row_count(before, after): ...

requires("list_file", names_filled)       # what my input must satisfy
ensures("enriched_file", same_row_count)  # what my output guarantees
```

The same function is used in four places with an identical verdict: the author's own pytest, the author running the feature in a local console, the feature running alone on the platform, and the workflow's lock. The last is the point: at registration, the upstream's `ensures` and the downstream's `requires` are merged automatically into the same lock, so whoever writes a feature need not understand workflows. For a node started by a workflow, the contract on the worker side only verifies and does not block, because the lock has already judged once.

One more kind of clause has a non-constant expectation: "which schools this time" is what the user picked in the ① setup form. In early October I tried letting a clause say "the expected value comes from this field of ① setup", resolved to this run's value the moment the lock runs; change the setup and the lock rechecks. The next day, once feature contracts were connected, most of those clauses on that report line were replaced by the features' own contracts, since a clause was reading the very parameter that the setup field holds. The mechanism is now used in one place, kept because only the flow knows that "these two steps' parameters are the same set".

## How far it is verified

- The 15 checkers are counted from the registration lines at the end of the file. Contract clause functions living in production features and shared by tests and the platform: 26, across 6 files; another 5 in the SDK's examples and skeleton (searched for `^@clause`, then classified file by file).
- A `block` clause without a `why` is caught by the validation script; that is a programmatic check, not a verbal agreement.
- The two screenshots above are a demonstration flow on synthetic data, not a real report flow.
- Not verified: how many real errors the gate has stopped and how many times it blocked wrongly; I have no statistic I can cite. "Block wrongly once and nobody trusts it" is a design judgement, not a measurement. Whether `warn` becomes a yellow light nobody reads, and whether anyone reads it, there is no data. Whether three levels are fine-grained enough will take more flows.

## Costs and what is not done

- Some conservation clauses currently only warn, not block.
- The checkers live in the workflow layer; a feature run on its own cannot use them, except for its own contracts.
- The file specification on the reference page and the clauses on the gate are still two declarations and can drift apart.
- "Expected value from ① setup" was tried, mostly superseded by a better approach, and survives in one place.
- The other line of defence is the golden-sample regression comparison ([the golden parity post](post:col-dp-9-parity)); it can only prove "unchanged", not "right in the first place".

## Next

Up to here, every feature on the platform was written on my side. [The next post](post:col-dp-3-plugin-sdk) is about connecting colleagues' code without moving it into the platform.
