I work as a research assistant in a lab at National Taiwan University. Since July 2026 I have been turning a set of report scripts, run by people handing work from one to the next, into an internal research data platform: a single machine, no CI, used by four colleagues to produce 15 fixed reports a year, with 22 features migrated from an old desktop tool and the university's existing systems. Most of the code is written by coding agents; the platform's purpose, every hard rule, which changes may go into the main line, and what counts as accepted are decided by me.

Working this way, writing code becomes fast, and the hard part becomes something else: with this much code I did not type myself, which parts can be trusted, and on what grounds. This series is about how I handle that, the evidence, and what I have not done yet. The only evidence is my own projects: the research data platform, and this website itself (its repo is public, so the numbers can be checked).

This post is the map. [One Worktree per Agent](post:one-worktree-per-agent) covers how several agents work at once without overwriting each other; [One Supervising Session, Many Agents](post:parallel-agents-git-history) uses this site's git history to show the real branch graph; [Gates Matter More Than Agent Count](post:gates-over-agent-count) covers the checks every merge must pass; [Three questions before adding a mechanism](post:mechanism-brake-three-questions) covers how to brake when building gets too fast; [Acceptance is not a green run](post:acceptance-is-not-green) covers what still has to be checked with real data once every check passes. Two more are notes from reading and trying: [What writing my own agent loop taught me](post:own-agent-loop) and [Five takeaways on context engineering](post:curated-context-engineering), which explain why work orders are written the way they are.

## What I assumed

I assumed the point was how well the prompt is written, and how many agents run at once.

## What actually happened

What decides the outcome is what surrounds the agent: where it works, who may merge, whether the rules it reads are the original text, and what checks it after it says "done". The four items below run through the whole series.

### 1. One worktree per agent, and only a person merges

A worktree is another working directory of the same git repo in another folder, sharing the same history. Each agent works in its own worktree and branch; it commits, and does not merge or push. Merging is the moment I confirm "put together, the checks have not got worse"; I use `--no-ff` to leave a merge commit, so undoing is undoing a whole block.

Written up in [One Worktree per Agent](post:one-worktree-per-agent) and [One Supervising Session, Many Agents](post:parallel-agents-git-history); the worked example on the research data platform is in [One person, many agents](post:col-dp-4-ai-lanes) in another series.

### 2. Roles by responsibility, models by cost

I do not let one conversation plan, implement and accept. There are three kinds:

- **The planner**: read-only, and produces only a plan for me to approve.
- **The worker**: does one assigned thing and touches only its own worktree.
- **The checker**: always a fresh session that cannot see the worker's conversation and gets only the task, the acceptance criteria and the diff.

They do not pass transcripts to each other, only things in a fixed format. Model and reasoning effort are chosen by two things: how much data has to be read, and how costly a mistake is. Architecture and review, where errors flow downstream, get the high tier; inventories and running validation get the cheap one.

Written up in [Is less machinery enough?](post:col-ai-4-mvp) in another series (roles) and [One person, many agents](post:col-dp-4-ai-lanes) (allocation by cost of failure).

### 3. The interface between person and agent is documents

An agent starts every session from zero, so the real interface between it and me is three kinds of document:

- **Decision records**: append-only; an agent may draft one but cannot make it take effect.
- **Specs and hard rules**: each with "how to verify" attached.
- **Self-contained work orders**: fixed sections (my original words, the problem in one sentence, context, options, acceptance, what not to do), written as if for someone who has never seen the project.

When several lanes are open at once there is also a mailbox across worktrees: anything meant for another lane is written as a handoff note into a folder one level above all the worktrees, not into the repo. A note only tells the other lane there is something to handle; the actual decision is written separately into the decision record, because the mailbox has no version history.

Written up in [One person, many agents](post:col-dp-4-ai-lanes); why to write this way is in [Five takeaways on context engineering](post:curated-context-engineering).

### 4. Gates: the checks every merge must pass

More agents add output, not confidence. So every piece of work has checks to pass: record a baseline before starting, write the acceptance checklist into the work order, and at merge time be no worse than the baseline. Data is the same: the [data-contract gate](post:col-dp-2-contract-gate) does the same job with files in place of code.

Written up in [Gates Matter More Than Agent Count](post:gates-over-agent-count). Migrated legacy code is also held to golden parity, "same input, same output", in [the parity post of the data-platform series](post:col-dp-9-parity); answering three questions before adding a mechanism is in [Three questions before adding a mechanism](post:mechanism-brake-three-questions); what is still missing once every check passes is in [Acceptance is not a green run](post:acceptance-is-not-green).

## Two things this series does not cover

The next two come from another project: a harness I wrote myself, meaning the outer layer that makes an agent run (opening sessions, granting permissions, collecting results). The details are in [Is less machinery enough?](post:col-ai-4-mvp) in the "Making AI more usable" series; here I only say what they are.

### Let an agent operate the tool: a JSON CLI plus a Skill

Every button in the harness has a matching CLI verb, and every verb returns one line of JSON in a fixed shape: whether it was done, a code, data, `next` (the verb to call next) and `needs` (which parameter is missing and what the choices are). A Skill, an operating guide an agent can read, then teaches another agent to use it. One rule matters above the others: decide by the code, never by matching text.

![The harness screen: the agent stops to ask a person, with options, a recommendation and a free-text field](assets/posts/how-i-direct-coding-agents/decision-card.webp)

*The card the harness shows when it stops to ask. The agent does not need to read this screen; it reads the option codes listed in `needs`. This image uses throwaway repos made for the screenshot and a fake claude script; the question and cost are fake data.*

### The permission boundary is in a hook, not in string rules

Claude Code's built-in permission rules match strings, so the same command spelled differently can get through. The main boundary therefore moved to a PreToolUse hook, a piece of code called each time before the agent runs a tool: normalise the command first, then sort it into allow, ask a person, or deny; if the hook itself errors or times out, it blocks. The cost is that when the guard breaks the whole run stops, and it is not an operating-system-level sandbox.

## What I will do from here

- Decide who may merge and what the checks are first, and how many agents to run afterwards.
- Keep one original copy of each rule; everywhere else only points to it.
- Do not give a model what a program can determine (git, formats, acceptance).
- Numbers come with a source; anything not counted says "the document's own statement".
- Write down what cannot be done. Every project in these posts still has unfinished parts, each listed in its own post.
