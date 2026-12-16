I work as a research assistant in a lab at National Taiwan University. Since July 2026 I have been turning a set of report scripts, run by people handing work from one to the next, into an internal research data platform: a single machine, no CI, used by four colleagues to produce 15 fixed reports a year, with 22 features migrated from an old desktop tool and the university's existing systems. Most of the code is written by coding agents; the platform's purpose, every hard rule, which changes may go into the main line, and what counts as accepted are decided by me.

Hand the code to coding agents and writing it becomes fast; the hard part becomes something else: with this much code I did not type myself, which parts can be trusted, on what grounds, and how do I check that the details are right. This series is about how I handle that, the evidence, and what I have not done yet. The evidence for the practices is only my own projects: the research data platform, this website, and a harness I wrote myself, described at the end; where a post cites other people's research, it gives the source.

This post is the map. The other seven each cover one thing:

- [One Worktree per Agent](post:one-worktree-per-agent): how several agents work at once without overwriting each other.
- [One Supervising Session, Many Agents](post:parallel-agents-git-history): the real branch graph, from this site's git history.
- [Gates Matter More Than Agent Count](post:gates-over-agent-count): the checks every merge must pass.
- [Three questions before adding a mechanism](post:mechanism-brake-three-questions): how to brake when building gets too fast.
- [Acceptance is not a green run](post:acceptance-is-not-green): what still has to be checked with real data once every check passes.
- [What writing my own agent loop taught me](post:own-agent-loop) and [Five takeaways on context engineering](post:curated-context-engineering): notes from reading and trying, which explain why work orders are written the way they are.

## I used to think the point was the prompt

Like many people, I used to think the point was how well the prompt is written, and how many agents run at once.

A good prompt does matter. Spell out the need, the boundaries and the acceptance criteria, and the agent is more likely to get it right; the work order in section 3 below is itself a carefully written prompt. What I no longer believe is something else: that if the sentences are polished enough, the agent will see the whole job through.

An example of my own: in one task the same command was blocked five times, I approved it five times, and not one approval helped. The permission rules compare strings, and each time the agent spelled the command differently it counted as a new one. No prompt, however good, fixes that kind of problem (the full story is in [Is less machinery enough?](post:col-ai-4-mvp)).

## The point turned out to be what surrounds the agent

A prompt can make an agent right more often, but what I have to decide every day is something else: **do I dare merge this piece of work into the main line?** That is answered by what surrounds the agent: what checks it after it says "done", where it works, who decides on the merge, how the work is divided, and whether the rules it reads are clear. The four items below are those things, and they run through the whole series.

### 1. One worktree per agent, and I decide what merges

A worktree is another working directory of the same git repo in another folder, sharing the same history. Each agent works in its own worktree and branch; it commits and does not merge. A cloud session also pushes its own branch, because that is how its work gets back to me.

Merging happens in one place: once the checks have run and I agree, the supervising session (or I) merges into the main line. That is the moment to confirm "put together, the checks have not got worse". I use `--no-ff` to leave a merge commit, so the work can be undone as a whole block.

Written up in [One Worktree per Agent](post:one-worktree-per-agent) and [One Supervising Session, Many Agents](post:parallel-agents-git-history); the worked example on the research data platform is in [One person, many agents](post:col-dp-4-ai-lanes) in another series.

### 2. Roles by responsibility, models by cost

I do not let one conversation plan, implement and accept. There are three kinds:

- **The planner**: read-only, and produces only a plan for me to approve.
- **The worker**: does one assigned thing and touches only its own worktree.
- **The checker**: a separate, fresh session that cannot see the worker's conversation and gets only the task, the acceptance criteria and the diff.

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

So who looks at the details of the code? Honestly, I do not read line by line how an agent implements something within its scope. I look at three things: whether the checks pass, whether the rules were kept, and whether the results on real data are right. That leaves gaps, and something has slipped through: a SQL injection carried over from an old tool, green in every check, was only caught in a screening three months later. What happened and what I learned is in [Acceptance is not a green run](post:acceptance-is-not-green).

Written up in [Gates Matter More Than Agent Count](post:gates-over-agent-count). Migrated legacy code is also held to golden parity, "same input, same output", in [the parity post of the data-platform series](post:col-dp-9-parity); answering three questions before adding a mechanism is in [Three questions before adding a mechanism](post:mechanism-brake-three-questions); what is still missing once every check passes is in [Acceptance is not a green run](post:acceptance-is-not-green).

## Two things this series does not cover

The next two come from another project: a harness I wrote myself, meaning the outer layer that makes an agent run (opening sessions, granting permissions, collecting results). The details are in [Is less machinery enough?](post:col-ai-4-mvp) in the "Making AI more usable" series; here I only say what they are.

### Let an agent operate the tool: a JSON CLI plus a Skill

Every button in the harness has a matching CLI verb, and every verb returns one line of JSON in a fixed shape: whether it was done, a code, data, `next` (the verb to call next) and `needs` (which parameter is missing and what the choices are). A Skill, an operating guide an agent can read, then teaches another agent to use it. One rule matters above the others: decide by the code, never by matching text.

![The harness screen: the agent stops to ask a person, with options, a recommendation and a free-text field](assets/posts/how-i-direct-coding-agents/decision-card.webp)

*The card the harness shows when it stops to ask. The agent does not need to read this screen; it reads the option codes listed in `needs`. This image uses throwaway repos made for the screenshot and a fake claude script; the question and cost are fake data.*

### The permission boundary is in a hook, not in string rules

Claude Code's built-in permission rules compare the text of a command, so the same command spelled differently can be treated differently: a deny rule may miss it, and an allow rule keeps asking again. The main boundary therefore moved to a PreToolUse hook, a piece of code called each time before the agent runs a tool: normalise the command first, then sort it into allow, ask a person, or deny.

When the hook itself errors or times out, Claude Code's default is to let the call through; in this harness I set it to always block. The cost is that when the guard breaks the whole run stops, and it is not an operating-system-level sandbox.

## What I will do from here

- Decide who may merge and what the checks are first, and how many agents to run afterwards.
- Keep one original copy of each rule; everywhere else only points to it.
- Do not give a model what a program can determine (git, formats, acceptance).
- Numbers come with a source; anything not counted says "the document's own statement".
- Write down what cannot be done. Every project in these posts still has unfinished parts, each listed in its own post.
