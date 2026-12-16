On a report line, the files people back-fill by hand and the files external programs send back share the same faults: a few rows missing, a few rows swapped, the wrong columns. These used to surface after the downstream had computed, sometimes after the report was filed; the whole wasted stretch is the cost of that kind of error.

The most annoying case I ran into was tidying authority-control terms (the terms used to map inconsistently written institution names onto standard codes), the kind of file that goes through many computation steps: if some data went missing in the middle, the whole chain usually had to be recomputed.

This post is about the lock I put on every input port (the entrance where a node receives files): the data-contract gate. How a lock is declared, how levels are assigned, what a person can do when it fails, and how a feature author's own checks plug in.

Background for anyone who has not read the earlier posts: this is the internal platform I built as a research assistant in a lab at National Taiwan University, turning a hand-relayed report line into workflows on a web page, on one machine with no CI, much of the code written by AI coding agents and the rules and acceptance mine.

The rule of [the previous post](post:col-dp-1-workflow) was "nodes exchange files only"; it made the line connect, and it put "is the file that came across right" on the table.

## The problem

What has to be stopped is not "the program has a bug" but "what the upstream step produced does not match the downstream step's assumptions". That kind of error has three properties:

- It happens at the hand-off, and neither side did anything wrong on its own.
- The later it is found, the more it costs. Raising after the downstream has computed everything, versus never letting it start, differs by the whole wasted stretch. And once a program starts, everyone expects it to finish; if it breaks halfway, it causes trouble for people and holds up the whole team. If the cause is an IO detail or a parameter that could have been settled before the run, that is just silly.
- Blocking has to be done right too. Blocking wrongly, blocking without a clear reason (so others cannot fix it themselves), and missing a bad file are all serious. In a healthy automated flow the gate stays flexible and still stops data that breaks the rules and would break the computation. That is what keeps features running correctly, and when something goes wrong, users can see how to fix it without asking the engineering team to debug every time.

So much of the design that follows is about getting these three kinds of blocking right. Not everyone on our team is an engineer, and not everyone has experience tracking down problems, so the tool has to be designed so that the people using it can keep up.

I do not treat "fix it when it breaks" as an option. I set the platform's rules; if errors at hand-offs are not stopped, colleagues end up running for nothing and engineers get called in to debug. So what I want is to build on the right foundation from the start, not to patch holes afterwards.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| An assert inside the feature's run function | A file cannot be checked without running the feature; no levels, no human waiver; only the first error is reported |
| A gate that knows the business and predicts "this period should have N rows" | Business numbers change; one wrong prediction is a false block |
| A lock on every input port, carrying clauses (one check rule each) one by one | Clauses must be written and maintained by people; one more layer of screen to learn |

I took the third, but where the checks should sit was something I converged on step by step. At first I let colleagues each take responsibility for their own work while I concentrated on building the platform. Then I found that this meant nobody was responsible for the hand-offs, so I required both inputs and outputs to be checked and added nodes dedicated to checking outputs.

Building it showed me that what the output looks like matters less than I thought; what matters is that the next feature can run. So I changed it to "check the input, let the output pass": before each node runs, check whether the incoming data is valid, and only then let it run.

The guarantee about the output was not thrown away; it was merged into the lock at the next node's entrance, and the node itself only records its own check when it finishes, without blocking a second time (more in part three). When a feature runs on its own on the platform, outside a workflow, its output is still checked when it finishes.

The content of each clause is written by whoever owns that feature; what I run is the platform and the SDK framework, which is the "clear ownership" from the previous post. That is what lets me set only the API's shape, the permission levels, the runtime and the platform.

Only after the rules were clear and written up as an ADR (architecture decision record: a note of why a decision was made) did I have several agents start implementing.

## What I did

### One: a lock on every input port, the level written on the clause

Every input port has a lock. A lock with no declared clauses always passes, but it is drawn, so the chart distinguishes "deliberately not blocking" from "forgot to install one".

A clause contains no checking code; it only names which checker (a ready-made program for one kind of check) to use and its options.

Every checker returns a result in the same format: pass or fail, a one-line summary, a detail table, a fix hint; the screen knows only that format, so a new checker needs no front-end change. There are 16 checkers:

| Category | Count | What it does |
|:--|:--|:--|
| Static file checks | 11 | file exists, sheets and headers, row count, text encoding, layout markers, row conservation, key conservation, required fields filled, parameter-file fields, the manifest of a whole archive, one column against one list |
| Dynamic checks | 2 | ask about the current state of the outside world: a feature's own precheck (for example, has this period been imported into the database), or one column against a list the platform looks up at that moment; never cached, re-asked every 30 seconds while failing |
| Feature contracts | 2 | clauses declared by the feature author, attached automatically at registration |
| Permanent lock | 1 | connected, but not yet allowed to run |

The conservation checks are only three invariants that need no business knowledge: same count, may not grow, may not shrink; key conservation also looks at how many unique keys there are and whether the two key sets are the same.

The level (whether it blocks) is written on the clause, not on the checker: the same check should block in one flow and only warn in another. `block` fails and the node does not start; `warn` is flagged yellow and the flow continues; `info` only shows the numbers.

A `block` clause must carry a `why`, and the validation script rejects one without it; what the `why` says must point at the downstream line that would break, and that is a review rule.

[![The data-contract gate on an input port: clauses, checkers, three levels and five outcomes](assets/posts/col-dp-2-contract-gate/gate.en.svg)](assets/posts/col-dp-2-contract-gate/gate.en.svg)

A lock reads like this (a rewritten generic example). Of the three rules only "the name column may not be empty" blocks the file, because the downstream reads that column on its first line; the other two only warn:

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

Checkers can fail too. When one raises, the gate neither quietly passes nor pretends the data is wrong: the exception becomes a visible red gate whose message says "this is the checker's problem, not the data's". The clerk who sees red then knows whether to call the person who delivered the file, or me.

### Two: three exits after a lock fails

The node does not start, the status bar says "lock failed", and the inspector lists, clause by clause, the location, the actual value, the expected value and a fix hint.

Then there are three exits: one, fix the upstream and recheck; two, swap a file in directly on the line (injection), with a mandatory reason, the operator recorded, and the upstream automatically marked "not used"; three, waive by hand, with a mandatory reason, the person recorded, written into this run's log. A waiver stops nobody, but it always leaves a trace.

![The gate blocks a bad file: a required column is missing and there are too few rows; the node shows "lock failed"](assets/posts/col-dp-2-contract-gate/gate-blocked.webp)

*A demonstration flow on synthetic survey data. A file deliberately missing a column and holding only 5 rows: the two blocking clauses fail, the next step does not start, and the panel says what is missing, the actual value against the allowed range, and how to fix it.*

![The same lock on a good file: blocking clauses pass, a non-blocking clause flags two rows](assets/posts/col-dp-2-contract-gate/gate-warning.webp)

*The same lock on a normal 51-row synthetic file: the two blocking clauses pass, the non-blocking one only flags yellow, and the flow continues.*

Only the permanent lock cannot be waived. It dates from early November of that year: three newly written authority-control features (doing exactly the institution-name mapping from the opening) were to join the production report flow, and their output is an import file destined for the database.

I decided to lock all of them in the workflow first, marked as not executable, and audit their safety one by one later. So a checker `always_lock` was added: it never passes, and the waiver function rejects it too.

On the screen it is a third state, distinct from "no lock installed" and "clause failed". Opening it means editing the declaration to remove that clause, through a commit, in the version history.

Verdicts are cached: if the fingerprints (a hash computed from the content, which changes whenever the content does) of the clause declaration, the file and the relevant parameters are all unchanged, the check does not rerun.

### Three: features bring their own contracts

Hand-written clauses in a flow govern the hand-offs of that line. The other half is what the person writing a feature knows best: what my input should look like, what I guarantee about my output. The SDK lets the author write these as ordinary functions (a simplified sketch):

```python
@clause("every row has a name", level="block")
def names_filled(table): ...

@clause("row count unchanged after filling", level="warn")
def same_row_count(before, after): ...

requires("list_file", names_filled)       # what my input must satisfy
ensures("enriched_file", same_row_count)  # what my output guarantees
```

The same function is used in four places with an identical verdict: the author's own pytest, the author running the feature in a local console, the feature running alone on the platform, and the workflow's lock.

The last one is the point: when a feature registers, the upstream's `ensures` and the downstream's `requires` are merged automatically into the same lock, so whoever writes a feature need not understand workflows.

For a node started by a workflow, on the side of the worker (the background process that actually runs the feature) the contract only verifies and does not block, because the lock at the entrance has already judged once.

In early October I also tried a kind of clause whose expected value comes from what the user picked in the form (the ① setup tab). The next day, once feature contracts were connected, it was mostly replaced; it is still used in one place.

## How far it is verified

- There are currently 16 checkers; production features have 26 contract clause functions (one copy shared by tests and the platform), across 6 files (both counted on 2026-12-15). The SDK's examples and skeleton hold another 5.
- A `block` clause without a `why` is rejected by the validation script, which is a programmatic check; whether the `why` names the right downstream line is left to review.
- The two screenshots above are a demonstration flow on synthetic data, not a real report flow.
- Not yet verified: how many times the gate has blocked in real runs and how many times it blocked wrongly; I have no count. During the stretch of frequent updates it certainly stopped things, I just did not count them; what I care about is whether this architecture keeps hand-off errors at the entrance, not how many blocks it has piled up. Whether `warn` becomes a yellow light nobody reads, there is no data yet either; whether three levels are fine-grained enough will only be known once more flows use them.

## Costs and what is not done

- Some conservation clauses currently only warn, not block.
- The checkers live in the workflow layer; a feature run on its own cannot use them, its own contracts excepted.
- The file specification on the reference page and the clauses on the gate are still two separate declarations and can drift apart.
- The other line of defence is the golden-sample regression comparison (fixed inputs and the outputs accepted at the time, rerun and compared after every change; see [the golden parity post](post:col-dp-9-parity)). It can only prove the result is "unchanged", not "right in the first place".

## Next

Up to here, every feature on the platform was written on my side. [The next post](post:col-dp-3-plugin-sdk) is about connecting colleagues' code without moving it into the platform.
