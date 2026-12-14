For a while now I have let several coding agents work on the same repository at the same time: one fixes a page, one writes tests, one reworks a data file. The first attempts went badly in a very ordinary way. Two agents edited the same file and one overwrote the other. A third ran the test suite halfway through someone else's change. Nothing was wrong with any single agent. The setup was wrong.

This is a reflection on what changed, not a step-by-step guide. The commands are the easy part.

## What I expected

I expected the hard problem to be coordination: agents telling each other what they were touching, some kind of lock, maybe one "manager" agent that schedules the rest.

## What actually happened

Coordination turned out to be the expensive option. What worked was **isolation**: every agent gets its own git worktree on its own branch. A worktree is another checkout of the same repository in a separate folder, sharing one history. Each agent sees a clean tree, runs its own tests, and cannot step on anyone else's files.

Once agents are isolated, most of the coordination problem disappears. What is left moves to two places: the brief before the work, and the merge after it.

[![One worktree per agent: where isolation is, where merging is](assets/posts/one-worktree-per-agent/ink-worktrees.en.svg)](assets/posts/one-worktree-per-agent/ink-worktrees.en.svg)

## The brief has to stand on its own

An agent in a fresh worktree knows nothing about the conversation that produced the task. Everything it needs has to be in the brief: what to read first, what not to touch, how to check its work, what "done" means.

Anthropic's write-up on their multi-agent research system ([link](https://www.anthropic.com/research/multi-agent-research-system)) reached a similar conclusion from a different direction: vague instructions led subagents to duplicate work or drift, and the fix was detailed task descriptions with clear boundaries. They also report that multi-agent runs use many times more tokens than a single chat, which is a good reason not to split a task that one agent can finish.

My briefs now always include:

- the files to read before starting;
- the areas another agent owns ("do not touch the games folder");
- the exact checks that must pass before and after;
- what to report back: what changed, what was checked, what blocked it.

When a brief misses one of these, the result usually goes wrong exactly there.

## Commit, don't merge

The second rule: an agent commits on its own branch and stops. It does not merge into main. Merging is the point where someone (me, or a gate I trust) checks that the tests still pass on the combined result. When I merge, I use a merge commit (`--no-ff`), so each agent's work stays visible as one unit in the history and can be reverted as one unit.

There are exceptions. Sometimes I explicitly ask an agent to merge once its checks pass, because the change is small and the gates are good. But that is a decision I make for that task, not the default.

## Cleaning up

Worktrees pile up. Every finished task leaves a folder and a branch behind. A short closing routine (merge or discard, remove the worktree, delete the branch) keeps the repository from turning into an archaeology site. I treat it as part of the task, not something for "later".

## What I will keep doing

- One task, one worktree, one branch. No shared working folders.
- Write the brief as if the reader has never seen the project, because it hasn't.
- Agents commit; merges go through checks.
- More agents only help when the gates are good. That is the topic of a later post.

What these rules look like in a real git history, with numbers, is in [One Supervising Session, Many Agents: What This Site's Git History Looks Like](post:parallel-agents-git-history).

A related note: [Curated: Five Takeaways on Context Engineering](post:curated-context-engineering), on why briefs and handoff notes work the way they do.
