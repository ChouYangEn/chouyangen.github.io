A dozen AI researchers with no memory start work at the same time, and each produces numbers. The question is how to record them so that nobody overwrites someone else's at merge time, and nobody three months later cites a number that was already voided.

This post is about the research ledger: a set of folders, fixed file names, rules for who may write which file, and one git worktree per route.

Background for anyone new here. This is my own personal quant research platform; its subject is how to reject an idea, it claims no strategy is profitable, and the strategy names, instruments and parameters in the ledger never appear here. The researchers are Claude Code sessions: a session has no memory and reads files from zero at every start; several run at once; like a person it is tempted by a good-looking number, but it cannot even remember how many times it has tried. [The post on the seven-gate validation ladder](post:col-qv-1-ladder) says "what fails is cut"; the ledger makes sure "it was cut" stays on record and is not redone by the next session. The structure was drafted by an AI session and revised line by line and settled by me; the code was written by AI sessions and accepted by me.

## The problem

On 15 September 2026 the research was re-cut into 14 routes (later 18), and the same day two sessions nearly overwrote each other in the main project folder. The ledger has to solve three things at once: handover (how far the last run got, why a variant was cut), isolation (two sessions must not write the same file), and counting (the number of attempts cannot be denied).

## What was mine to decide

| Approach | Cost |
|:--|:--|
| One shared folder and a naming convention | Simplest; a convention is kept by people and not checkable by a program, and a collision is found after the fact |
| An experiment-tracking database (MLflow and the like) | Easy to query; one more store to lock, back up and align with git, and merging a route means tracking separately which rows are its |
| The folders are the ledger: fixed layers and file names, one worktree and branch per route, numbers written by the program, the full table regenerated | Everything in git and a merge is a branch merge; the structure must be designed first, there are many rules, and querying is weak |

I took the third, for one reason: git is the only memory these sessions share, and anything outside git does not exist for the next session.

Mine: the four-layer structure, who writes which file, numbers written only by the program, handover only via committed state files, the merge rules. Carried over: the worktree isolation is the same as in another project of mine ([one worktree per agent](post:one-worktree-per-agent)); layers and fixed file names are the usual shape of data management in scientific projects. By AI: drafting the contract, the worktree-creation script, the code by which the core writes the ledger.

## What I did

### Four layers, fixed names, numbers written by the program

[![The four layers of the research ledger: route, cell, strategy, variant, with each layer's fixed file names, how an id is composed, and who writes which file](assets/posts/col-qv-3-research-ledger/ink-ledger.en.svg)](assets/posts/col-qv-3-research-ledger/ink-ledger.en.svg)

Four layers. A route is one market type times one direction (long or short); its folder holds an outline, a state machine (what is next, what is blocking), an append-only log, the single outward-facing conclusion file, and change requests for the core. A cell is one market (a set of instruments) times one timeframe, not a single instrument, because a single instrument's result is too easily carried by one trade. A strategy is one mechanism hypothesis; its opening report has eight fixed chapters, and the first must state "where this is expected to fail". A variant is one fix or one scope change, each with its own spec file. Ids compose by layer: C1-001-S02-V03, for example, is the 3rd variant of the 2nd strategy in cell 001 of route C1, so an id read aloud tells you its layer and its parent.

Who writes which file is deliberately asymmetric. The route session writes the outline, cell descriptions, research reports, log, conclusion, spec files and change requests, only inside its own route folder, never the core, never another route. The core program writes the variant ledger (registering variants, computing spec hashes, counting trials), a manifest in every result folder, the full table, the board and the sealed-exam record. The rule file is blunt: every number in a report must come from a result file; do not hand-write numbers.

Numbers may not be written by hand because a session does not slip; it follows the document, and where the document is silent it guesses. If a report's numbers could be hand-written, it would copy in numbers it had seen elsewhere; a copied number cannot later be traced to the spec, core version and data that produced it, and nobody notices when it is voided. Every row the program writes carries those three.

Two supporting pieces. Spec freeze: when a variant's spec file is saved, the core computes a hash into the variant ledger; a variant must be frozen before the sealed exam, and after that changing one character breaks the hash and the exam function refuses. Regenerated full table: one row is one variant's result at one gate; nobody maintains it by hand; it is regrown each time by the core's check command from the variant ledgers and result files, 294 rows across the 5 completed routes. To change it, change what produces it.

### One worktree per route

Isolation rests on the file system as well as on rules. git is a version-control tool: a branch is an independent line of changes, a commit records one change on a branch, and a merge brings a branch back into the trunk; a worktree is another working folder of the same repo, each on its own branch, so they cannot change each other's files. Each route runs in its own worktree on its own branch, named after the route. The research-specific parts:

- A script creates the worktree: the virtual environment is a link back to the main project, the config is copied with a shared cache directory added (several routes use the same data, so the cache is computed once). Removal also goes through the script; deleting the folder directly takes the main project's virtual environment behind the link with it, which happened.
- At most 4 open at a time, for machine load. Close one before opening the next.
- Route sessions only commit, never merge. Merges follow the rules I set: always `--no-ff`, after checking the diff touches only that route's folder; anything outside is sent back.
- Only one session at a time may do core work in the main project folder.

Start and finish follow checklists rather than judgement. Seven start steps: is the core version present, is the branch right (if not, stop), was anything left half-done, does every cell, strategy and spec file the state file names still exist, merge trunk in, run the core's fast self-check (red means requests only, no research), did the core change numbers (if so, recompute the affected variants first). The last message at finish has a fixed structure: what was done, where the route stands, what awaits a decision, which prompt to paste next time; then commit, no merge. Whatever was said in conversation is invisible to the next session, so handover recognises only committed state files.

Pruning is also accounted for: no Cartesian product (every instrument × every timeframe × every parameter) is allowed, heuristic pruning is, but every cut goes into the state file's pruning list with a reason. The budget lives there too: roughly cells × strategies = 7 per route, 3 to 5 rounds per strategy, 10 to 20 leaves per route; when it is spent, the route closes.

## How far it is verified

- Clean-worktree bit-for-bit rerun, done in full only once, on one tooling line (risk and position) in November, and on no strategy route: the last commit is rerun in full in a new worktree with an empty cache and the result files are compared. Result: 191 files in the main comparison identical bit for bit; 13 other files differed only in one provenance key (which worktree computed it), with no difference in numbers. This step answers "are the numbers the conclusion cites really what this spec and this core version produce"; a cell cached under an old list, or a hand-edited number, would be caught.
- Completeness gate: before close, the core checks that every variant either has a stage record or a reason in the pruning list; the conclusion may cite only numbers present in result files; only a state of "closed" is allowed to merge.

Not verified:

- The 5 strategy routes closed with the completeness gate above, without an empty-cache full rerun.
- "At most 4 at a time" is a load heuristic; the difference between 4 and 6 was never measured.
- Spec files are still written by sessions; if a session puts the wrong thing in one (a parameter hard-coded to a value seen in results), the ledger cannot stop it, and only the ladder's neighbourhood scan can show it indirectly.

## Costs and what is not done

- Structure before research: the day the routes were re-cut went on the contract, with no numbers run.
- Many rules: in the rehearsal, six simulated scenarios each listed 16 to 20 points where the reader gets stuck; that round fixed documents only.
- Fixed file names plus fixed chapters are dull to write, but a reader with no memory needs the same thing in the same place every time.
- Weak querying; a cross-route comparison needs the full table regenerated first.
- Route sessions may not read the core's source, so they do not debug; a core problem means a request with a minimal reproduction, then other work.

## Next

The ledger governs a route's own numbers. What a route does when it hits a problem in the core, forbidden to fix it and allowed only to file a request, is [the post on routes that may only file change requests](post:col-qv-4-change-requests).
