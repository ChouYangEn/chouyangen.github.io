I work as a research assistant in a lab at National Taiwan University. Since July 2026 I have been turning a set of report scripts, run by people handing work from one to the next, into an internal research data platform: a single machine, no CI, used by the development team and a few more colleagues to produce 15 fixed reports a year, with 22 features migrated from an old desktop tool and the university's existing systems.

Most of the code is written by coding agents; the platform's purpose, every hard rule, the rules and gates for what goes into the main line, and what counts as accepted are decided by me. Hand the code to coding agents and writing it becomes fast; the hard part becomes something else: with this much code I did not type myself, which parts can be trusted, on what grounds, and how do I check that the details are right.

This series is about how I handle that, the evidence, and what I have not done yet. The evidence for the practices is only my own projects: the research data platform, this website, and a harness I wrote myself, described at the end; where a post cites other people's research, it gives the source. This post is the map. The other seven each cover one thing:

- [One Worktree per Agent](post:one-worktree-per-agent): how several agents work at once without overwriting each other.
- [One Supervising Session, Many Agents](post:parallel-agents-git-history): the real branch graph, from this site's git history.
- [Gates Matter More Than Agent Count](post:gates-over-agent-count): the checks every merge must pass.
- [Three questions before adding a mechanism](post:mechanism-brake-three-questions): how to brake when building gets too fast.
- [Acceptance is not a green run](post:acceptance-is-not-green): what still has to be checked with real data once every check passes.
- [What writing my own agent loop taught me](post:own-agent-loop) and [Five takeaways on context engineering](post:curated-context-engineering): notes from reading and trying, which explain why work orders are written the way they are.

## I used to think the point was the prompt

I used to think that how well an agent does depends mainly on how well the prompt is written.

A good prompt does matter. Spell out the need, the boundaries and the acceptance criteria, and the agent is more likely to get it right; the work order in section 3 below is itself a carefully written prompt. What I no longer believe is something else: that if the sentences are polished enough, the agent will see the whole job through.

I ran into this myself. In one task the agent needed to run a command, the permission rules blocked it, it stopped to ask me, and I approved. A little later it stopped to ask me about the same command again. It was blocked five times, I approved it five times, and not one approval helped.

The cause was how the permission rules compare: they look at the text of a command, not at what the command does. The command in question looked like this (path omitted):

```sh
export PYTHONIOENCODING=utf-8; PY=…/python.exe; $PY -X utf8 tests/test_agent_progress.py > .mvp-tmp-progress.log 2>&1
```

To a person, this just runs a test. But it does several things in one line: it sets an environment variable, stores the program's path in a variable, runs the test through that variable, and saves the output to a file. I approved it, yet the rule the system recorded did not match the whole line; the agent ran it again as it was, and it was blocked again as a command nobody had approved.

Writing a better prompt does not solve this. What did help was a piece of checking code that runs before every tool call: it first takes the command apart to see what it will actually do, then decides whether to allow it, ask me, or deny it. The full story is in [Is less machinery enough?](post:col-ai-4-mvp).

This made me notice something: I look at the meaning while the rules look at the text, so we can judge the very same command completely differently. A prompt can tell an agent what I want, but it cannot control how the agent will write things each time. So the finer the control I want over an agent, the more it has to be paired with clear rules, and even checks by a program before anything runs become indispensable.

There are plenty of videos online about writing better prompts, as if the right wording were enough to make the AI comply. Those techniques help, but I came to see that what I was missing more often was something else: when it does not do as told, what is there to stop it?

## The point turned out to be what surrounds the agent

It made me stop and think: each time an agent hands in work, how confident am I that I can merge it straight in? The question slowly became: **do I dare merge this into the main line?**

What helps me answer is four things around the agent: where it works, how the work is divided, what rules it reads, and what checks the work once it is done. That goes well beyond writing one clear prompt so that it finishes a task.

### 1. One worktree per agent, and I set the merge rules

When several agents change one project at the same time, I worry about two things: that they overwrite each other's files, and that something unchecked slips into the main line.

**First, let each work on its own.** Every agent has its own worktree, which is another working folder of the same project. What it changes there does not overwrite anyone else's files and does not touch the main line.

**Then keep "done" and "merged" apart.** When an agent finishes, it only hands in its work; it may not merge into the main line the moment it is done. That waits until the automated checks (validation scripts, cell-by-cell comparison, hooks, gates) have passed. I set the merge rules and gates: routine changes that pass the automated checks are merged by the agents and spot-checked afterwards; high-risk changes — schema changes, deletions, cut-overs and releases — go through me first. So "do I dare merge this" has a definite moment and a definite set of conditions.

How the isolation works is in [One Worktree per Agent](post:one-worktree-per-agent); the branch graph of it running is in [One Supervising Session, Many Agents](post:parallel-agents-git-history); the example on the research data platform is in [One person, many agents](post:col-dp-4-ai-lanes).

### 2. Roles by responsibility, models by cost

I do not let one conversation plan, implement and accept. The work is split among four roles:

- **The planner**: read-only, and produces only a plan for me to approve.
- **The worker**: does one assigned thing and touches only its own worktree.
- **The checker**: a separate, fresh session that cannot see the worker's conversation and gets only the task, the acceptance criteria and the diff.
- **The reviewer**: another fresh session, which judges whether the checker's findings hold up and decides between "send it back" and "clear to pass".

"Clear to pass" only means the work has cleared this step: a routine change is then merged by the agents under the rules and spot-checked afterwards, and a high-risk change still goes through me first. The roles do not pass whole transcripts to each other, only things in a fixed format.

Model and reasoning effort depend on two things: how much data has to be read, and how costly a mistake is. I am a heavy Claude user, and at the moment I usually split it like this:

| Work | What I usually use | Why I choose it |
|:--|:--|:--|
| Architecture, review | Fable 5.1 | A mistake here carries into everything after it, and architecture ties together logic from many areas, so it needs a smarter model that handles a lot of information well |
| Development | Opus 5.5 | The code has to be solid, with some debugging now and then, so it leans high; but checks still come after it, so it does not need the very top |
| Inventories, running validation | Sonnet 5.5, high reasoning effort | There is a lot to read and the steps are clear, so the cheaper one is enough |

Worked examples of choosing a model by the cost of a mistake, and of two independent reviews plus a ruling, are in [One person, many agents](post:col-dp-4-ai-lanes); how many rounds of rework it usually takes to converge after a check is measured in [Is less machinery enough?](post:col-ai-4-mvp).

### 3. Write down what was agreed; don't rely on the conversation

An agent does not remember the last conversation. Whatever we agreed yesterday, a new session today knows nothing about it. So I do not leave important things in the conversation only; I also write them into documents that it reads each time before it starts work.

There are three kinds of document for agents to read, and each answers one question:

- **Decision records: why was it decided this way?** The industry usually calls these ADRs (Architecture Decision Records). When an agent in a later session meets the same question, it can look up what I decided last time, without asking again and with less guessing. It may help draft a record, but the record counts only once I approve it.
- **Hard rules: what must never be done?** For example, "the database may be read, never written". I usually put these in the project's or the global `CLAUDE.md`; if a project also uses AI tools from other companies, I write the rules in `AGENTS.md` and have `CLAUDE.md` point to it with one line, `@AGENTS.md`, so there is only one copy. Every rule comes with a way to check it, so whether it was kept can be looked up rather than taken on the agent's word.
- **Work orders: what is this piece of work?** They spell out the problem to solve, what counts as done, and what not to do. I write them as if for someone who has never seen the project, because a new session really has not.

There is one more distinction among hard rules: **what is written in a document is a reminder; only what a program blocks is enforced.** `CLAUDE.md` is like a notice on the wall: the agent reads it, but may still forget it in the middle of the work. Anything that must not be broken even once goes to a hook.

A hook is a small program that Claude Code runs automatically at fixed moments, and one of those moments is right before the agent does anything. Say my rule is that an agent may not `git push`:

1. The agent is about to run `git push`.
2. Claude Code first shows the command to the hook.
3. The hook recognises a push and answers "no", and the command does not run.

None of this depends on whether the agent remembers the rule or feels like following it. So the better division is this: what needs judgement goes into a document; what must never be broken is blocked by a hook. As it happens, hooks have weaknesses of their own too, which "The permission boundary is in a hook" at the end of this post comes back to.

In the other direction, when an agent reports to me or takes stock of something, I ask it to make an artifact, which is a web page that Claude generates. A page can have sections and tables, so I read it faster than a long stretch of chat. Once I have read it and decided it is worth keeping, it is saved as a document in the project, because what the next session's agent reads is the files in the project, not the page I looked at.

How the first three are used in practice, and how several agents working at once hand things over to each other, is in [One person, many agents](post:col-dp-4-ai-lanes); why to write only what matters instead of handing the agent everything is in [Five takeaways on context engineering](post:curated-context-engineering).

### 4. Gates: the checks every merge must pass

The first three sections are preparation; this is the one that actually answers "do I dare merge this". An agent saying "done" does not count; passing the checks does. I call this step before a merge the gate, and it has three parts:

- **Before the work starts**, run the checks once and record how things stand.
- **When handing out the work**, write "what counts as done" as a list, and have both the worker and the checker go by the same one.
- **At merge time**, run the checks again and compare with the recorded state; if even one more thing is broken, it does not merge.

With this step in place I do not have to read every piece of code line by line to be fairly confident that the change has not broken something that used to work.

But a gate that passes completely only means nothing got broken, not that the work is right. One case I ran into: a feature that handles country codes passed every check, then stopped the whole batch as soon as it ran on real data. Namibia's code happens to be "NA", and the program took it to mean "no data"; the small sample used by the checks had no Namibia in it.

So there is one more step after the gate: run it on real data, then compare with the old system or with answers confirmed by a person. That step is slower, and I still have not finished it for everything.

How gates are set is in [Gates Matter More Than Agent Count](post:gates-over-agent-count); what still has to be verified after the gate is in [Acceptance is not a green run](post:acceptance-is-not-green); how to confirm that code moved from an old tool was not broken on the way is in [the parity post of the data-platform series](post:col-dp-9-parity).

## An addition: two of these I turned into a program

The four sections above are about ways of working. Some of them need more than an agreement, and in another project I turned those into a program. That project is a harness I built myself, a layer wrapped around the agent that opens conversations, manages permissions and collects results. Here are two parts of it that connect to what came before; the story of the whole project is in [Is less machinery enough?](post:col-ai-4-mvp).

### The permission boundary is in a hook, not in text rules

Section 3 said that what must never be broken should be blocked by a hook. That is what I do in the harness: each time the agent is about to run a command, the hook first takes the command apart to see what it will actually do, then decides whether to allow it, ask me, or deny it. That is how the "approved five times, and not one helped" problem at the start was solved.

Hooks do have two weaknesses, though:

- **The hook itself can break.** When a hook errors or times out, Claude Code's default is to let the command through. I changed mine to always block, at the price that when the hook breaks, the whole run stops.
- **It sees the command, not what the command does behind the scenes.** If the agent writes the same action into a script and runs that, the hook may not recognise it. So it is more like a guard at the door than a room that keeps the agent locked in.

### Not only I can operate the harness; an agent can too

Normally I am the one operating the harness: I open its web page, start new work there and see how far each piece has got. When an agent is partway through and reaches something I need to decide, it stops, lists the question, the options and its own recommendation on the page, and waits for me to choose:

![The harness screen: the agent stops to ask a person, listing options and a recommendation, with room for a free-text answer](assets/posts/how-i-direct-coding-agents/decision-card.webp)

*This image was prepared specially for the screenshot; the question and the cost in it are fake data.*

That screen is made for people to click. I wanted programs and other agents to be able to operate it as well, so for nearly every action that changes something I also made a matching command, which returns data in a fixed format when it runs. Looked up by command, the picture above comes back like this (some fields omitted):

```json
{
  "ok": true,
  "code": "ok",
  "data": {
    "kind": "decide",
    "decision": {
      "question": "Deleting a todo: hard delete or soft delete?",
      "recommended": "A",
      "options": [
        { "code": "A", "label": "Soft delete" },
        { "code": "B", "label": "Hard delete" },
        { "code": "C", "label": "No answer needed (carry on)" }
      ]
    }
  },
  "next": { "verb": "choose", "args": { "choice": "A" } },
  "needs": []
}
```

This says: the command succeeded, the work is waiting for a decision, the choices are A, B or C and A is recommended; to answer, the next command to use is `choose`. If something was left out, `needs` lists what is missing and what the choices are.

The agent only has to follow the codes and does not need to interpret the words on the screen; if those words change one day, it will not choose wrongly because of it. Note that `next` comes filled in with the recommended option, so which questions an agent may answer for me has to be settled beforehand.

The last piece is a set of operating instructions that teaches an agent which commands exist and when to use them. In Claude Code, instructions written for an agent like this are called a Skill. It is the same idea as section 3: whatever can be written down clearly should not be left for the agent to guess.

## What I will do from here

- Decide who may merge and what the checks are first, and how many agents to run afterwards.
- Keep one original copy of each rule; everywhere else only points to it.
- Do not give a model what a program can determine (git, formats, acceptance).
- Numbers come with a source; if I did not count them myself, I say which document they come from.
- Write down what cannot be done. Every project in these posts still has unfinished parts, each listed in its own post.
