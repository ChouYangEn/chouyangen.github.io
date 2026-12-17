The way I work now: one supervising session, plus several sub-agents and cloud sessions working at the same time, each on its own branch or git worktree. [One Worktree per Agent](post:one-worktree-per-agent) explains why isolation matters; this post covers how the pieces fit together, what the branch graph looks like, and how to manage it.

The evidence is this site's own git history. I chose it because the repository is public, so every number below can be checked; the research data platform follows the same rules and its history has the same shape, but this post uses numbers from this repository only. I decide the architecture, write the briefs, check the results and set the merge rules; most of the code and writing was done by AI agents working from those briefs.

## How it fits together: three layers

- **Me**: I decide what to build, how to split it, which pieces can run at the same time, and the merge rules and gates; high-risk changes go through me first.
- **The supervising session**: it turns my decisions into briefs, starts sub-agents, collects their reports, runs the checks, and merges routine changes once they pass the gates; I spot-check afterwards. It has its own branch too, for example `claude/friendly-ride-y22lwx`.
- **The workers**, of two kinds:
  - **Sub-agents** started by the supervising session: each gets a git worktree and a `feat/<month-day>-<topic>` branch, for example `feat/1207-tradeoff`.
  - Separately started **cloud sessions**: each clones the repository and works on `claude/<session name>`; when the same session takes on another task it adds a suffix, for example `claude/magical-mendel-cj2uyj-scores`.

There is one rule: one worker, one branch, and workers never merge into main. Sub-agents only commit; a cloud session also pushes its own branch, because that is how its work gets back.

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

The last row is the one that says the most: with several workers running at once, git merged 79 of the 92 on its own; most of the 13 that needed a person landed on two kinds of file, the registry data lists and the shared test checklist. Rule 5 below exists because of them.

## One evening's branch graph

Real commits from 12-07 22:10 to 12-08 01:14; the horizontal axis is commit time.

[![One evening's branch graph: at the top, four short branches from a cloud session, one commit each, merged straight into main; two feature branches merge into main at 23:32 and 23:33; the supervising session's branch merges main back in at 22:57, three sub-agents fork from the same commit 5d7f71e, make one commit each and merge back into the supervising branch at 23:32, 23:51 and 00:09; at 01:14 the supervising session merges main in once more and then merges into main](assets/posts/parallel-agents-git-history/ink-branch-graph.en.svg)](assets/posts/parallel-agents-git-history/ink-branch-graph.en.svg)

How to read it:

- **main only receives merges.** main gets 7 commits in this window, and all of them are merges.
- **7 branch merges between 23:00 and 24:00**: the cloud session's `-scores`, `-rating` and `-zoo4` and two column branches go into main; the sub-agents' `feat/1207-tradeoff` and `feat/1207-dp-practice` go into the supervising branch.
- **The three sub-agents start from the same commit**, the one right after the supervising session merged main back in. Each sub-agent produced something different (one essay, two column series), delivered one commit, and was merged back in turn.
- **Dashed lines are main being merged back in.** Before merging into main, the supervising session merged main in once more at 01:14, so the final merge into main had no conflicts at all.

## How to manage it

Seven rules, each with what it looks like in the history.

### 1. Branch names say who and what, and branches start from the current base

Sub-agents use `feat/<month-day>-<topic>`; cloud sessions use the `claude/<session name>` that Claude Code assigns, with a suffix per task; bug fixes use `fix/`, chores `chore/`, documents `docs/`. Reading the history later, the merge messages alone tell you which worker did which piece.

Every branch starts from the latest commit of the line it will merge back into: the cloud session's three short branches go into main, so the parent of each is the then-current tip of main; the three sub-agents go back into the supervising session, so they all start from the same commit on its branch. An old base just postpones the conflict to merge time.

### 2. Keep branches small, always `--no-ff`

Of the 84 branch merges, 35 brought in a single commit; the median is 2. I took that to mean small, until I measured with another ruler: the median merge changed 451 lines, and 24 of them changed more than 1,000 (counted with `git diff --numstat`, including the Chinese and English posts and the data files). Few commits does not mean a small change, and this is a rule I have not met yet.

Commit messages say why, not only what, for example `Unlink the foundation-SDK log entry from the LLM SDK episode; they are different projects`.

A cloud-session branch is often just one commit on top of the current main and could be fast-forwarded; I keep a merge commit anyway. So 78 of the 92 commits on main's first-parent line are merges; each worker's contribution is one block in the history, and `git revert -m 1` can take the whole block out. This repository has not actually reverted one so far; if it comes to that, remember that the same branch cannot simply be merged again afterwards, for the reason given in [One Worktree per Agent](post:one-worktree-per-agent).

### 3. Merge main back in before merging

There were 7 times in this repository when main was merged into a feature branch first, so conflicts were resolved and checked on the branch before it went into main; 6 of those 7 resolved conflicts at that step. When those branches were later merged into main, 5 merges had no conflicts and the remaining one only added a line to the shared test checklist.

### 4. Only one place merges into main

This rule came from an incident. At 21:52 on 12-07, in the same minute, two lines each merged into main: one merged `feat/works-real-shots`, the other merged the supervising session's branch. Three minutes later an extra `Merge origin/main` had to reconcile the two copies of main, with conflicts resolved by hand in three files.

So the rule is: sub-agents and cloud sessions touch only their own branches; merging into main happens in one place, the supervising session (or me), and only after the gates pass; high-risk changes wait until I have looked at them. Git cannot show who merged, because every commit uses the same noreply identity, so this rule has to be written into the briefs rather than left to habit.

### 5. Don't let two agents edit the same file; union the lists you cannot avoid

Split the work by file area: the three sub-agents each wrote their own post files and their own diagram folder, with no overlap. Briefs also say "in shared files, only add lines between existing lines". If two tasks really must change the same code file, run them one after the other, not at the same time.

What cannot be avoided are the registry lists, such as the post list `data/posts.json` and the column list `data/columns.json`: two sub-agents each added their own series after the same spot, and git cannot tell which goes first. The fix is always the same: keep both sides (the union), never pick one; rewrite the file with the repository's own formatter (`format()` in `tools/content.mjs`); then run `node tools/check-site.mjs`. When everyone writes the same layout, the next conflict has a small diff.

### 6. A self-contained brief for every worker, and verification before merging

Sub-agents and cloud sessions cannot see my conversation with the supervising session. At that commit this repository kept 8 briefs in [`docs/handoff/`](https://github.com/ChouYangEn/chouyangen.github.io/tree/158e05f/docs/handoff), all with the same sections: status and base branch, background, the task (including what not to do), setup starting from a blank clone, a verification checklist, and what to hand back. The branch name is in the brief, and every brief says not to merge on your own.

The checklist is copied into every brief: record a test baseline before starting; afterwards `node --test` must show fail 0 and nothing worse than the baseline; `node tools/check-site.mjs` must print `ok:`; take headless-browser screenshots and look at them; search the diff and commit messages for personal paths and email addresses; write any check only a human can do into `HumanTestList.md`. If any item fails, do not merge. When the supervising session accepts the work it runs the checks again itself instead of trusting the worker's report.

This post went through the same process: I wrote the brief, a sub-agent followed it on the supervising session's branch to write the draft, run the checks, take the screenshots and commit; merging follows the same rules.

### 7. Clean up worktrees and branches

The finish should be: merge or abandon, `git worktree remove`, delete the local and remote branches. This is the rule I follow worst. As I write this, the three sub-agents' worktrees are still there, and the remote still has 13 branches that were merged into main long ago and never deleted. Stale branches don't break anything, but the next person (or the next agent) wastes time guessing which ones are still alive.

## Limits of this evidence

- One repository, under six days, and it's a personal site, not a large codebase.
- Commit time is not working time. A cloud session's commit is often only minutes older than its merge, which says nothing about how long the work actually took.
- "At the same time" means "committed or merged within the same hour", not several agents typing in the same second.
- Git cannot tell who made a merge; "merge in one place only" is my rule, not something the history proves.

## Related

- [One Worktree per Agent](post:one-worktree-per-agent): why isolation replaced coordination.
- [Gates Matter More Than Agent Count](post:gates-over-agent-count): why the verification in rule 6 is a hard rule.
- [How I direct coding agents](post:how-i-direct-coding-agents): where this fits in the overall practice.
