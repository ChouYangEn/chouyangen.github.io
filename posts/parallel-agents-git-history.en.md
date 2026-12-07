The way I work now: one supervising session, plus several sub-agents and cloud sessions working at the same time, each on its own branch or git worktree. [One Worktree per Agent](post:one-worktree-per-agent) explains why isolation matters; this post covers how the pieces fit together, what the branch graph looks like, and how to manage it.

The evidence is this site's own git history. I decide the architecture, write the briefs, check the results and decide what gets merged; most of the code and writing was done by AI agents working from those briefs. My other projects have histories of the same shape, but this post uses numbers from this repository only.

## How it fits together: three layers

- **Me**: I decide what to build, how to split it, which pieces can run at the same time, and, once the checks come back, whether it gets merged.
- **The supervising session**: it turns my decisions into briefs, starts sub-agents, collects their reports, runs the checks, and merges once I agree. It has its own branch too, for example `claude/friendly-ride-y22lwx`.
- **The workers**, of two kinds:
  - **Sub-agents** started by the supervising session: each gets a git worktree and a `feat/<month-day>-<topic>` branch, for example `feat/1207-tradeoff`.
  - Separately started **cloud sessions**: each clones the repository and works on `claude/<session name>`; when the same session takes on another task it adds a suffix, for example `claude/magical-mendel-cj2uyj-scores`.

There is one rule: one worker, one branch. Workers commit and push their own branch only; they never merge into main.

## The numbers

Counted up to commit `158e05f` on main. All times are Taipei time.

| Item | Number |
|:--|:--|
| Period | First commit 2026-12-02 17:33, last counted 12-08 01:14 |
| Commits | 318, of which 92 are merge commits |
| Kinds of merge | 84 merged a branch in; 8 merged main into another line |
| Branch names in merge messages | 79: `feat/` 59, `claude/` 11, `fix/` 4, `chore/` 3, `docs/` 2 |
| main's first-parent line | 92 commits, 78 of them merges. Only 14 direct commits: 5 from before branches were used at all, 3 automated activity-data refreshes, 6 small edits to checklists and comments |
| Busiest day (12-07) | 179 commits, 50 merges |
| Most branch merges in one hour | 9 (12-04 00:00–01:00; four design-draft branches all merged within 5 minutes) |
| Commits brought in per branch merge | median 2; 35 of the 84 brought in exactly 1; the most was 10 |
| Merges that needed hand-resolved conflicts | 13 of 92. 8 of them touched `data/*.json`, 4 touched the shared test checklist `HumanTestList.md` |

"Needed hand-resolved conflicts" is measured with `git show --remerge-diff`: git redoes the merge on its own, and if the result differs from the actual merge commit, it counts.

## One evening's branch graph

Real commits from 12-07 22:10 to 12-08 01:14; the horizontal axis is commit time.

[![One evening's branch graph: at the top, four short branches from a cloud session, one commit each, merged straight into main; two feature branches merge into main at 23:32 and 23:33; the supervising session's branch merges main back in at 22:57, three sub-agents fork from the same commit 5d7f71e, make one commit each and merge back into the supervising branch at 23:32, 23:51 and 00:09; at 01:14 the supervising session merges main in once more and then merges into main](assets/posts/parallel-agents-git-history/ink-branch-graph.en.svg)](assets/posts/parallel-agents-git-history/ink-branch-graph.en.svg)

How to read it:

- **main only receives merges.** main gets 7 commits in this window, and all of them are merges.
- **7 branch merges between 23:00 and 24:00**: the cloud session's `-scores`, `-rating` and `-zoo4` and two column branches go into main; the sub-agents' `feat/1207-tradeoff` and `feat/1207-dp-practice` go into the supervising branch.
- **The three sub-agents start from the same commit.** `5d7f71e` is the commit right after the supervising session merged main back in. Each sub-agent produced something different (one essay, two column series), delivered one commit, and was merged back in turn.
- **Dashed lines are main being merged back in.** Before merging into main, the supervising session merged main in once more (`43b0a34` at 01:14), so the final merge into main, `158e05f`, had no conflicts at all.

The sub-agent part looks like this in `git log --graph --oneline` (long messages cut short):

```text
*   56a3ea3 Merge branch 'feat/1207-dp-atlas' into claude/friendly-r…
|\
| * f5d248f Add the design-pattern atlas column so a pattern can be…
* |   9133d69 Merge branch 'feat/1207-dp-practice' into claude/frie…
|\ \
| * | 3a3ac03 Explain why design patterns matter instead of re-teaching them
| |/
* |   752338d Merge branch 'feat/1207-tradeoff' into claude/friendl…
|\ \
| |/
|/|
| * 1fe747c Add a Writing essay on trade-offs over perfect architecture
|/
* 5d7f71e Unlink the foundation-SDK log entry from the LLM SDK episode…
```

## How to manage it

Each rule below comes with what it looks like in the history.

### 1. Branch names say who and what

Sub-agents use `feat/<month-day>-<topic>`; cloud sessions use the `claude/<session name>` the platform gives them, with a suffix per task. Bug fixes use `fix/`, chores `chore/`, documents `docs/`. Reading the history later, the merge messages alone tell you which worker did which piece.

### 2. Start from the same, current base

All three sub-agents branched from `5d7f71e`. The cloud-session branches did the same: the single commit on `-scores`, `-rating` and `-zoo4` each has the then-current tip of main as its parent. An old base just postpones the conflict to merge time.

### 3. Small branches, small commits

Of the 84 branch merges, 35 brought in a single commit; the median is 2. A small branch can be reviewed completely and reverted cleanly. Commit messages say why, not only what, for example `Unlink the foundation-SDK log entry from the LLM SDK episode; they are different projects`.

### 4. Always `--no-ff`

A cloud-session branch is often just one commit on top of the current main and could be fast-forwarded; I keep a merge commit anyway. That is why main's first-parent line is almost all merges: 78 of 92. Each worker's contribution is one block in the history, and `git revert -m 1` takes the whole block out.

### 5. Merge main back in before merging

There were 7 times in this repository when main was merged into a feature branch first, so conflicts were resolved and checked on the branch before it went into main. 6 of those 7 resolved conflicts at that step. The 7 belong to 6 branches; when those branches were later merged, 5 merges were completely clean and the remaining one only added a line to the shared test checklist. The conflicts don't go away; they move to a place where the tests still run and a mistake hurts nobody else.

### 6. Data-file conflicts: take the union, then run the formatter

The files that conflict most are registries such as the post list `data/posts.json` and the column list `data/columns.json`. Two sub-agents each add their own entries after the same spot in the list, and git cannot tell which goes first. `56a3ea3` is exactly that: `feat/1207-dp-practice` and `feat/1207-dp-atlas` each added their own series to both files.

The fix is always the same: keep both sides (the union), never pick one; rewrite the file with the repository's own formatter (here `format()` in `tools/content.mjs`); then run `node tools/check-site.mjs`. The history also has commits that only put a data file back into the formatter's layout, for example `Write posts.json in the repo formatter's layout` and `columns.json: canonical formatting for the new series`. When everyone writes the same layout, the next conflict has a small diff.

### 7. Only one place merges into main

At 21:52 on 12-07, in the same minute, two lines each merged into main: one merged `feat/works-real-shots`, the other merged the supervising session's branch. Three minutes later an extra `695f8f7 Merge origin/main` had to reconcile the two copies of main, with conflicts resolved by hand in three files.

So the rule is: sub-agents and cloud sessions push only their own branches; merging into main happens in one place, the supervising session (or me), and only after I have seen the results of the checks. Git cannot show who merged, because every commit uses the same noreply identity, so this rule has to be written into the briefs rather than left to habit.

### 8. Don't let two agents edit the same file

Split the work by file area: the three sub-agents each wrote their own post files and their own diagram folder, with no overlap. The only unavoidable overlap is the registry lists (rule 6), and those conflicts have a fixed shape that a union resolves. Briefs also say things like "in shared files, only add lines between existing lines, so the branch merges easily with the others". If two tasks really must change the same code file, run them one after the other, not at the same time.

### 9. A self-contained brief for every worker

Sub-agents and cloud sessions cannot see my conversation with the supervising session. This repository keeps 8 briefs in [`docs/handoff/`](https://github.com/ChouYangEn/chouyangen.github.io/tree/main/docs/handoff), all with the same sections: status and base branch, background, the task (including what not to do), setup starting from a blank clone, a verification checklist, and what to hand back. The branch name is in the brief, and every brief says not to merge on your own.

### 10. Verify before merging

The checklist is copied into every brief: record a test baseline before starting; afterwards `node --test` must show fail 0 and nothing worse than the baseline; `node tools/check-site.mjs` must print `ok:`; take headless-browser screenshots and look at them; search the diff and commit messages for personal paths and email addresses; write any check only a human can do into `HumanTestList.md`. Most checklists end with the same line: if any item fails, do not merge. When the supervising session accepts the work it runs the checks again itself instead of trusting the worker's report.

This post was made the same way: a sub-agent wrote it on the supervising session's branch, ran the checks, took the screenshots and committed; whether it gets merged is my decision.

### 11. Clean up worktrees and branches

The finish should be: merge or abandon, `git worktree remove`, delete the local and remote branches. This is the rule I follow worst. As I write this, the three sub-agents' worktrees are still there, and the remote still has 13 branches that were merged into main long ago and never deleted. Stale branches don't break anything, but the next person (or the next agent) wastes time guessing which ones are still alive.

## Limits of this evidence

- One repository, under six days, and it's a personal site, not a large codebase.
- Commit time is not working time. A cloud session's commit is often only minutes older than its merge, which says nothing about how long the work actually took.
- "At the same time" means "committed or merged within the same hour", not several agents typing in the same second.
- Git cannot tell who made a merge; "merge in one place only" is my rule, not something the history proves.

## Related

- [One Worktree per Agent](post:one-worktree-per-agent): why isolation is cheaper than coordination.
- [Gates Matter More Than Agent Count](post:gates-over-agent-count): why rule 10 is a hard rule.
- [How I direct coding agents](post:how-i-direct-coding-agents): where this fits in the overall practice.
