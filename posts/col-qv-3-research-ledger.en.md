A dozen researchers with no memory start work at the same time, and every one of them produces numbers. The problem is not how the numbers are computed; it is how they are recorded, so that nobody overwrites someone else's at merge time, and nobody three months later cites a number that has long been voided.

This post is about the research ledger: a set of folders, fixed file names, and rules about who may write which file. It is what makes the [validation ladder](post:col-qv-1-ladder) workable: the ladder says "what fails is cut"; the ledger makes sure "cut" stays on record and is not redone by the next session.

(As usual: no strategy content; the strategy names, instruments and parameters in the ledger do not appear here. The structure was drafted by an AI session, revised by me line by line, and finalised by me; the code was written by AI sessions and accepted by me.)

## The problem

The researchers in this project are Claude Code sessions. Three of their properties decide what the ledger looks like:

- **No memory.** Every start is a cold read of the files. Where the last session got to, and why it cut a variant, did not happen unless it is in a file.
- **Many at once.** On 2026-09-15 the research was re-cut into 14 routes (18 later), with several running at the same time. On that same day two sessions in the main project folder nearly overwrote each other.
- **Tempted by results.** Like people, a session that sees a nice number wants to try one more. But a person at least remembers how many times they tried.

So the ledger has to solve three things at once: handover, isolation, counting.

## The options compared

**1. One shared folder and a naming convention.** The simplest. But a convention is kept by people, and a session is not a person; a convention cannot be checked by a program, and two sessions writing the same file is only discovered afterwards.

**2. An experiment-tracking database** (the MLflow kind). Numbers in one place, easy to query. But it is one more thing to lock, back up and keep aligned with git; a record a session writes to the database has no natural correspondence to the code it commits. When a route is merged, which rows in the database belong to it has to be recorded separately.

**3. The folders are the ledger: fixed layers, fixed file names, one route per git worktree and branch, numbers written by the program and never by hand, a full table regenerated from the numbers.** Everything is in git, and a merge is a branch merge; but the structure has to be designed up front, and there are many rules.

The usual choice is 1 or 2. I chose 3 for one reason: **git is the only memory these sessions share.** Anything not in git does not exist for the next session.

## The decision: four layers, fixed names, numbers written by the program

[![The four layers of the research ledger: route, cell, strategy, variant, with each layer's fixed file names, how an id is composed, and who writes which file](assets/posts/col-qv-3-research-ledger/ink-ledger.en.svg)](assets/posts/col-qv-3-research-ledger/ink-ledger.en.svg)

### Four layers

- **Route**: one market type times one direction. A route folder holds the outline (hypothesis seeds, budget), a state file (what is next, what it is blocked on), an append-only log, the single external conclusions file, and the change requests to the core.
- **Cell**: one market (a set of instruments) times one timeframe. **Never a single instrument**: that was changed in the 09-15 round, because a single-instrument result is too easily carried by one trade.
- **Strategy**: one mechanism hypothesis. The study report opened for it has eight fixed chapters, and the first must state "where this is expected to fail".
- **Variant**: one repair (of a named defect) or one change of scope (a different instrument set, timeframe or venue). One spec file per variant.

An id is composed by layer: route-cell-strategy-variant, and the full table's primary key adds a stage. Read an id aloud and you know which layer it is on and who its parent is.

### Who writes which file

This is the heart of the design, and it is deliberately asymmetric:

- **The route session writes**: outline, cell descriptions, study reports, logs, conclusions, spec files, change requests. Only inside its own route folder; never the core, never the contract, never another route.
- **The core (the program) writes**: the variant ledger (registering variants, hashing specs, counting trials), each result folder's manifest, the full table, the board, the sealed-exam record. The rule file is blunt: every number in a report must come from a result file; **do not write numbers by hand**.

Why may a person not write numbers? Because a session has no notion of "a slip"; it has only "follow the document" and "the document does not say, so guess". If numbers could be written by hand, it would copy the number it saw, and at that moment the number would come loose from the spec, the core version and the data fingerprint that produced it. In a program-written ledger, every row carries all three.

### Spec freezing

The moment a variant's spec file is saved, the core computes a hash and records it in the variant ledger. To sit the sealed exam, the variant must first be frozen; change one character of the spec after that and the hash no longer matches, and the exam function refuses. This is the other half of "the token can only be minted inside the exam function" from [the ladder post](post:col-qv-1-ladder): the token is bound to the hash, not the file name.

### The full table is regenerated, not maintained

One row of the full table is "one variant at one stage". It is not a spreadsheet someone maintains; the core's check command regrows it from the variant ledgers and result files every time. The 5 completed routes come to 294 rows. To ask "which variants stopped at gate 2", query this table; to change it, change what generates it.

## One route, one worktree

Isolation does not rest only on "the rules say no"; it also rests on the file system: every route runs in its own git worktree, on its own branch, named after the route code. This is the same practice as in another project of mine ([one worktree per agent](post:one-worktree-per-agent)), with a few research-specific additions:

- A script creates the worktree: the virtual environment is a link back to the main project (no reinstall); the settings file is copied with a shared cache directory added (several routes use the same data, so the cache is computed once); all worktrees sit under one root. Removal also goes through a script: deleting the folder directly takes the main project's virtual environment behind the link with it, which has happened.
- **At most 4 at a time.** Set on 7 October, for machine load, not theory. Close one, then start the next in the queue.
- **A route session commits; it never merges.** I merge, always with `--no-ff`, after checking that the diff touches only that route's folder; anything beyond is sent back.
- Only one session at a time may work on the core in the main project folder. This rule was added after the near-overwrite on 09-15.

### The checks at every start, and the handover at every close

A session has no memory, so start and close are checklists, not judgment.

At start, in order: does the core version exist; is the branch right (if not, stop and change nothing); is there a half-finished job from last time; does every cell, strategy and spec file named in the state file still exist; merge the trunk in; run the core's quick self-test (red means no research, only a change request); did the core change any numbers (if so, recompute the affected variants first). All seven green before any work.

The last message at close has a fixed structure too: what was done (which gate each variant reached, which commits), where the route stands (how many cells, strategies, how much budget used), what is waiting for a decision, and which prompt to paste next time. Then commit, no merge.

Handover recognises only committed state files. What was said in a conversation is invisible to the next session, so it does not count.

### Pruning is recorded too

The rules forbid a Cartesian product (every instrument × every timeframe × every parameter); heuristic pruning is allowed, but every cut goes into the state file's pruning list with a reason. The budget lives there as well: per route, roughly cells times strategies equals 7, 3 to 5 rounds per strategy, 10 to 20 leaf nodes for the whole route. When the budget is spent the route closes; it is not topped up.

## How I knew it was right

**A bit-for-bit rerun in a clean worktree.** When a route closes, its final commit is rerun in full in a fresh worktree with an empty cache, and the result files are compared. The risk-and-sizing tooling line did this on 27 November: 191 files in the main comparison, numbers bit-identical; 13 further files differed, and the only difference was one provenance key (recording which worktree computed it), with no difference in numbers.

This step answers the question "are the numbers the conclusions file cites really what this spec and this core version produce today". A cell lurking in the cache from an old quarantine list, or a number someone edited by hand, is caught here.

**The integrity gate.** Before closing, the core checks: every variant either has a stage record or a reason in the pruning list; the conclusions file cites only numbers present in result files; the state must be "closed" before a merge is allowed.

## Consequences

What it bought:

- Merging a route is merging a branch; no separate work to find "where this route's numbers are".
- Any number can be traced up: which variant, which spec (hash), which core version, which data (fingerprint).
- "How many times did you try" cannot be denied; the ledger records it automatically.

What it cost:

- Structure before research. The whole of 09-15 went into re-cutting the routes and revising the contract; no numbers were run.
- Many rules. In the rehearsal, six simulated scenarios each listed 16 to 20 places where "a reader gets stuck here", and that round fixed nothing but documents.
- Fixed file names plus fixed chapters are dull to write. The dullness is deliberate: a reader with no memory needs to find the same kind of thing in the same place every time.

## Not yet verified

- The bit-for-bit rerun has been done in full exactly once, on one tooling line. The 5 strategy routes went through the core's integrity check at close, not a full empty-cache rerun.
- "At most 4 at a time" is an empirical load figure; the difference between 4 and 6 was never measured.
- The variant ledger is written by the core, but the spec files are still written by the session; if a session puts the wrong thing in a spec (say, hard-coding a parameter to a value it saw in a result), the ledger cannot stop it, and only the ladder's neighbourhood scan can show it indirectly.

## What a senior engineer would ask

**Isn't this just MLflow plus git?**
There is overlap in function. The difference is "the only truth is in git": no second store to synchronise, and a merge is a merge. The price is weak querying; comparing across routes means regenerating the full table first.

**Why not let the sessions merge?**
Because the merge is the only action that touches other people's work. A diff that oversteps (another route, the core) is only visible before the merge.

**A route session may not read the core's source. How does it debug?**
It does not. It may read only the API document; on a core problem it files a change request with a minimal reproduction and does something else. That is the subject of [the next post](post:col-qv-4-change-requests).

**Did you invent this structure?**
Not the layers and fixed names; data management in scientific projects looks like this. "Only the program writes numbers", "handover recognises only committed state", and "the spec hash is bound to the sealed exam" were added for researchers with no memory, and I have not seen the whole set elsewhere.

## Next

The ledger governs a route's own numbers. What happens when a route hits a problem in the core, where it may not fix anything and may only file a request, is [the next post](post:col-qv-4-change-requests).
