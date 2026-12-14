Everyone writes code with AI now. "I use AI" is no longer a sentence that carries information; what differs is how. This post gathers the practices scattered across my other posts onto one page, and each item links to the post where it was actually built.

It is an index, not a tutorial. And the only evidence I have is my own projects: one person, a few machines.

## What I assumed

I assumed the point was how well the prompt is written, and how many agents run at once.

## What actually happened

What decides the outcome is what surrounds the agent: where it works, who may merge, whether the rules it reads are the original text, and what checks it after it says "done". The six items below are all of that kind.

### 1. One worktree per agent, and only a person merges

Each agent works in its own git worktree and branch; it commits, and does not merge or push. Merging is the moment I confirm "put together, the checks still all pass"; I use `--no-ff`, so undoing is undoing a whole block.

Written up in [One Worktree per Agent](post:one-worktree-per-agent); what it looks like in this site's own git history is in [One Supervising Session, Many Agents](post:parallel-agents-git-history); the worked example with four lanes and one integration desk is in [One person, many agents](post:col-dp-4-ai-lanes).

### 2. Roles by responsibility, models by cost

I do not let one conversation plan, implement and accept. There are three kinds:

- **The dispatcher (PL)**: read-only, and produces only a plan for me to approve.
- **The worker**: does one assigned thing and touches only its own worktree.
- **The checker**: always a fresh session that cannot see the worker's conversation and gets only the task, the acceptance criteria and the diff.

They do not pass transcripts to each other, only things in a fixed format. Model and reasoning effort are chosen by two things: how much data has to be read, and how costly a mistake is. Architecture and review, where errors flow downstream, get the high tier; inventories and running validation get the cheap one.

Written up in [Is less machinery enough?](post:col-ai-4-mvp) (roles) and [One person, many agents](post:col-dp-4-ai-lanes) (allocation by cost of failure).

### 3. Let an agent operate the tool: a JSON CLI plus a Skill

In my orchestration harness every button has a matching CLI verb, and every verb returns one line of JSON in a fixed shape: whether it was done, a code, data, `next` (the verb to call next) and `needs` (which parameter is missing and what the choices are). A Skill then teaches another agent to use it, with one rule above the others: **decide by the code, never by matching text.**

To be clear: it is a Skill inside the repo; I have not packaged it as an installable Claude Code plugin.

![The harness screen: the agent stops to ask a person, with options, a recommendation and a free-text field](assets/posts/how-i-direct-coding-agents/decision-card.webp)

*The card the harness shows when it stops to ask. This image uses throwaway repos made for the screenshot and a fake claude script; no real session was started, and the question and cost are fake data.*

### 4. The permission boundary is in a hook, not in string rules

I listed 37 command spellings that should be stopped and ran a simulation: at least 28 get through a deny list based on string matching. That is a walk-through of the official matching rules, not a live test. So the main boundary moved to a PreToolUse hook generated for each run: normalise the command first, then sort it into allow, ask a person, or deny; if the hook itself errors or times out, it blocks.

The cost is that when the guard breaks the whole run stops. Nor is it an operating-system-level sandbox.

Written up in [Is less machinery enough?](post:col-ai-4-mvp).

### 5. The interface between person and agent is documents

An agent starts every session from zero, so the real interface between it and me is three kinds of document:

- **Decision records**: append-only; an agent may draft one but cannot make it take effect.
- **Specs and hard rules**: each with "how to verify" attached.
- **Self-contained work orders**: fixed sections (my original words, the problem in one sentence, context, options, acceptance, what not to do), written as if for someone who has never seen the project.

When several lanes are open at once there is a fourth kind: **a mailbox across worktrees**. Anything meant for another lane does not go into the repo; it goes as a handoff note into `_inbox/<receiving lane>/` one level above all the worktrees, in fixed sections (from whom to whom, what this is, what the other lane should do, where the artefacts are, what not to do, how to accept), with the artefacts copied in rather than asking the other lane to read my worktree; once handled, the whole folder moves to `_done/`. The rule that matters most: **a note is a notification, not a decision.** Decisions are written separately into the decision log, because the mailbox has no version history.

Written up in [One person, many agents](post:col-dp-4-ai-lanes); why to write this way is in [Curated note: context engineering](post:curated-context-engineering). Writing an agent loop by hand once also showed me what frameworks decide on my behalf: [What writing my own agent loop taught me](post:own-agent-loop).

### 6. Gates, and a ledger that gets recounted

More agents add output, not confidence. So every piece of work has checks to pass: a baseline before starting, an acceptance checklist, and no merge unless everything passes. Data is the same: the [data-contract gate](post:col-dp-2-contract-gate) does the same job with files in place of code.

Written up in [Gates Matter More Than Agent Count](post:gates-over-agent-count). Two things were added later: migrated code is held to golden parity, "same input, same output", in [the parity post of the data-platform series](post:col-dp-9-parity); and before adding a mechanism I answer three questions and do not build if two have no answer, in [Three questions before adding a mechanism](post:mechanism-brake-three-questions), because when capacity is in surplus a brake is a gate too. What is still missing once everything is green is in [Acceptance is not a green run](post:acceptance-is-not-green).

The last item is newer: I keep a cross-machine ledger of my projects. It is produced by an inventory prompt that can be rerun, on each machine, for each project. Every number is labelled either "counted this time" or "the document's own statement", with how it was counted; each project also has a "do not say it this way" list. Some of the sourced numbers in these posts come from that ledger. It does not have a post of its own yet.

## What I will do from here

- Decide who may merge and what the checks are first, and how many agents to run afterwards.
- Keep one original copy of each rule; everywhere else only points to it.
- Do not give a model what a program can determine (git, formats, acceptance).
- Numbers come with a source; anything not counted says "the document's own statement".
- Write down what cannot be done. Every project in these posts still has unfinished parts, each listed in its own post.
