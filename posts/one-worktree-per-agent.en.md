Over the months of building the research data platform and this website, I have often let several coding agents work on the same repository at the same time: one fixes a page, one writes tests, one reworks a data file. The first attempts went badly in a very ordinary way. Two agents edited the same file and one overwrote the other. A third ran the test suite halfway through someone else's change. Nothing was wrong with any single agent. The setup was wrong.

## What I first reached for: coordination

I expected the hard problem to be coordination: agents telling each other what they were touching, some kind of lock, maybe one "manager" agent that schedules the rest.

## What I switched to: isolation

I did not go down the coordination road; I switched to **isolation**: every agent gets its own git worktree on its own branch. A worktree is another checkout of the same repository in a separate folder, sharing one history. Each agent sees a clean tree, runs its own tests, and does not normally touch anyone else's files.

Once agents are isolated, files overwriting each other stops being a problem. What is left is another kind of conflict: two agents each correct on their own, whose work rests on contradictory assumptions once combined. A worktree cannot prevent that; it has to be handled in two places, the brief before the work and the merge after it.

Nor does a worktree separate everything: the stash and the branch records of one repository are shared, and so are the machine's ports and databases. If the agents run services at the same time, those have to be split separately.

[![One worktree per agent: where isolation is, where merging is](assets/posts/one-worktree-per-agent/ink-worktrees.en.svg)](assets/posts/one-worktree-per-agent/ink-worktrees.en.svg)

In the figure, three agents each work in their own worktree and branch, on their own files; they only commit, and work enters main (the main branch) only at the single point on the right, under conditions I set.

## The brief has to stand on its own

An agent in a fresh worktree knows nothing about the conversation that produced the task. Everything it needs has to be in the brief: what to read first, what not to touch, how to check its work, what "done" means.

Anthropic's write-up on their multi-agent research system ([link](https://www.anthropic.com/research/multi-agent-research-system)) reached a similar conclusion from a different direction: vague instructions led subagents to duplicate work or drift, and the fix was detailed task descriptions with clear boundaries. One caveat: that was a research system, and the same article says most coding work has fewer parts that can truly run in parallel. So I only split off pieces that are independent of each other.

My briefs now always include:

- the files to read before starting;
- the areas another agent owns ("do not touch the games folder");
- the exact checks that must pass before and after;
- what to report back: what changed, what was checked, what blocked it.

When a brief misses one of these, the result usually goes wrong exactly there.

## Commit, don't merge

The second rule: an agent commits on its own branch and stops. It does not merge into main the moment it is done. Merging is the point of confirming that, combined, the checks have not got worse, and it happens only after the automated checks have run. It uses a merge commit (`--no-ff`), so each agent's work stays visible as one unit in the history and can be reverted as one unit.

Reverting a whole unit has a trap: if you then fix the same branch and merge it again, the changes you reverted do not come back, because git considers them already merged. Revert the revert commit first, or start a new branch.

So "don't merge" means don't skip the checks, not that an agent may never merge. I set the merge rules and gates: routine changes that pass the automated checks (validation scripts, cell-by-cell comparison, hooks, gates) are merged by the agents and spot-checked afterwards; high-risk changes — schema changes, deletions, cut-overs and releases — go through me first.

## Cleaning up

Worktrees pile up. Every finished task leaves a folder and a branch behind. A short closing routine (merge or discard, remove the worktree, delete the branch) keeps the repository from turning into an archaeology site. I write it in as the last step of the task.

## What I will keep doing

- One task, one worktree, one branch. No shared working folders.
- Write the brief as if the reader has never seen the project, because it hasn't.
- Agents commit; merges go through checks.
- More agents only help when the gates are good; that is in [Gates Matter More Than Agent Count](post:gates-over-agent-count).

What these rules look like in a real git history, with numbers, is in [One Supervising Session, Many Agents: What This Site's Git History Looks Like](post:parallel-agents-git-history).

A related note: [Curated: Five Takeaways on Context Engineering](post:curated-context-engineering), on why briefs and handoff notes work the way they do.
