In one run on Project A, the same command was blocked five times. I approved it five times, and none of the approvals had any effect. The screen said that run had cost 23 dollars; later it turned out even that number was wrong.

This post is about a Claude Code harness experiment that deliberately did less (a harness: the shell that gets an agent running, opens the session, grants permissions, collects the result). The title's question answered up front: a dependency graph between tasks (a DAG) was not needed once in four weeks; what was not enough was permission judgement, the git steps of wrap-up, and "how the next step is decided", each of which grew into a module of sixteen hundred to two thousand lines. What shrank was the orchestration machinery, not the amount of code.

[mvpPipelineStudy](https://github.com/ChouYangEn/mvpPipelineStudy) is a set of templates plus a web app that turns "template + project + branch + one sentence" into a real Claude Code session and then reads that session's state back out. A template is the prompt for one kind of work (developing, merging and resolving conflicts, and so on) plus the allowlist of commands it may run. Four weeks, 1,205 commits, one user, me; the real projects it operated are called "Project A" and "Project B" here, and amounts are mostly the equivalent value under a subscription quota, not a bill. Nearly every commit carries an AI co-author line: AI coding agents implemented the code, and part of it was this tool changing itself; which mechanisms were forbidden, whether each exception was allowed and what counted as done were my decisions.

## The problem

Before this I had a heavier orchestration tool. To send one agent to change one branch you had to register the project, declare the commands it may run, generate a DAG, have a person approve it, freeze the spec, let a scheduler pick a node, pre-check capabilities, and only then open a session. "I want an agent to change this branch" became something that took a long time to think through.

In mid-October 2026 I wrote the doubt down: what I actually do is four kinds of work (develop, develop in a worktree, merge and resolve conflicts, investigate and plan), which is really four templates. The long chain in between exists to support "any DAG", not these four things.

## What was mine to decide

| Approach | Benefit | Cost |
|:--|:--|:--|
| Keep the full orchestration machinery (DAG, registry, approval, scheduler) | Any topology can be expressed | An everyday task takes a long time to think through |
| Keep only templates, git actions and a folder of records; before adding a mechanism, write down where it hurt without it | Fast to start, every mechanism has a provenance | Walls get hit one at a time, and deterministic code keeps growing |
| No tool; use Claude Code's native features directly | Zero maintenance | No records or measurements of my own; from November of the same year the parts overlapping with native features took this position |

I took the second, with hard rules: no DAG, no scheduler, no budget, no registry, no approval state machine; before adding one, write an entry in `docs/findings.md` saying "what I ran into, and which missing mechanism made it hurt". That notebook is the real output of this project; by mid-November it had 68 entries; an error record is never deleted, and once fixed it only gets a closing mark. Every number below comes from it or from the measurement records.

Not mine to decide: that Claude Code's permission rules are string-prefix matches, that its reported cost is a whole-session total, and how its session lock works are all behaviour of the official CLI, and I can only work around it from outside; how large Project A's or B's own CLAUDE.md is belongs to those projects. How well the agent writes code inside a run is Claude Code's responsibility, not this layer's.

## What I did

### One: each mechanism replaced by the dumbest substitute

[![Each removed mechanism, replaced by the dumbest thing that works](assets/posts/col-ai-4-mvp/ink-removed-vs-kept.en.svg)](assets/posts/col-ai-4-mvp/ink-removed-vs-kept.en.svg)

| Removed | What it was for | What is used here |
|:--|:--|:--|
| Project registry, command registry | Valid paths; stop the model composing commands freely | Scan one level of folders, a git repo is a project; an allowlist in the template |
| DAG, approval, frozen spec | Multi-node dependencies and re-planning | No dependencies: one run is one thing |
| Scheduler, concurrency, budget | Do not open too many, do not burn quota | A person presses, and the full command is printed next to the button |
| Capability pre-check, heartbeat, stuck detection | Do not hit a permission wall halfway; know whether it died | The allowlist is fixed in the template; is the process alive, is the transcript growing |

Three things stayed: templates, a handful of git actions, and a folder of records.

The first two days turned up two good things. The merge template first uses `git merge-tree` to compute, without touching the working tree, which files will conflict, and writes them straight into the prompt, so "you find out when you hit it" becomes "you know before you start". Giving `--session-id` a self-generated uuid at start guarantees the transcript lands at a computable, append-only path, so "reading an agent's state out" becomes a path formula and a tail. Chaining steps needs no DAG either: linear steps, each resuming the same session, each preceded by a gate that can be computed. I really ran a whole feature flow and created a conflict on purpose midway; the agent stopped and asked me, resolved it after my answer, and the whole chain cost 0.038 dollars.

### Two: a string prefix is not a boundary, so judge every tool call for real

[![A string prefix is not a boundary: judge every tool call before it runs](assets/posts/col-ai-4-mvp/ink-permission-judge.en.svg)](assets/posts/col-ai-4-mvp/ink-permission-judge.en.svg)

Back to the opening. Five approvals did nothing because Claude Code's Bash allowlist is string-prefix matching: the agent wrote the same command with an environment-variable prefix, with a variable standing in for the executable, with a redirect added, and every variation is a new string, while what I had approved was the previous spelling. The official documentation itself says such rules are not a security boundary.

Hence the guard: a hook attached before every tool call that first normalises the command (splits chains, strips environment prefixes, restores variables, expands sub-commands) and then sorts it into deny, allow or ask. The decisions:

- One copy of the rules. "What an agent may run" is written in a single file, and the permission table shown to people is computed from it.
- Broken means blocked. If the guard errors, cannot start or times out, it blocks; the official default is to let the call through, so that is explicitly set to block.
- It runs the program snapshot from the moment the session opened. Another session merged a new template format into main midway and every tool call of the run in progress was blocked from then on; since then the guard runs only the copy made at start and reads only the permissions frozen at start, at the price that a fix takes effect only in the next segment.
- A chain is rejected whole. If any part of an `&&` chain needs a person, the whole chain is denied and the agent is told to run that part alone.
- Reaching anywhere outside the run's own worktree asks a person once; what is approved is a folder, not a command, and files such as `.env` or private keys stay untouched even after approval.
- Never granted: permission-skipping modes; the agent may not touch the target branch and may never push. Merging back and acceptance are deterministic steps the program performs, and push is always a person pressing a button.

The first time the guard ran for real, it turned up three misjudgements of its own. The 23 dollars were traced the same day: the cost claude reports is the cumulative value for the whole session, reported from the start again on every resume, and I had added it once more for every segment; the run resumed five times really cost 4.48 dollars, the screen showed 23.06, and four runs showed three to five times their real cost. The real bulk was not in my prompt (about 8K tokens) but in Project A's own CLAUDE.md: 142 KB, about 70K tokens, counted on every turn. One more that is harder to admit: a template I told people was "read-only" could in fact write files through a redirect. The notebook's wording: what I said promised more than the program enforced.

### Three: one concept, one answer; wrap-up done by the program

In late October I wanted it to run by itself all night, and it could not finish. The next day I replayed 21 runs and 84 results and found the same "result" computed separately in three or four places: does blocked count as failed, does hitting the quota count as waiting for me, does dying midway count as done; there were buttons on the screen that did nothing.

From that day, status is computed in one place, whether I need to act in one place, whether the next step can be pressed in one place, and codes are compared, never text. This later grew into types: 83 codes for why something stopped, each assigned to one layer (environment, the tool itself, the template, assembly, result handling) and naming who can handle it; then into one principle, that only six situations may stop and wait for a person, and a code outside the six is not allowed by the tests to stop. The test sentence: if I were doing this myself in an editor, would I get stuck here.

"Never open a session automatically" ended up with five exceptions: resuming after the quota recovers (replacing the tool from the [previous episode](post:col-ai-3-timer), with the recovery time now read from a structured field in the stream events), run to the end (once ticked, it does not stop at each step for me to press), schedules, a submit queue, and walking through written steps one session at a time; a linear pipeline and a capacity gate grew as well, each with a notebook entry in front of it. The capacity gate's entry: four runs at once across two projects, the machine's 11.85 GB of memory down to 0.35 GB available, the web app itself dead, and after a restart it intended to start all four again together.

Another entry from the same day is the finding I value most: I went through six stopped runs one by one, and not one was stuck on the work; all were stuck on the wrap-up. In four of them the work had long been done with clean commits (23 in total), stuck on merging back, handing over and closing tickets (a ticket: a self-contained task description handed to an agent). So wrap-up was later moved entirely into the program, without opening a session. What was added has a common shape: it touches only what a person ticked, does not choose a path for the person, and does not retry on failure.

## How far it is verified

A measurement was taken in early November (107 runs, 83 of them with run-to-the-end ticked; 124 of 142 tickets closed):

| What was measured | Result |
|:--|:--|
| Median run | 9 steps, 27.7 minutes, an equivalent of 6.1 dollars |
| Rounds of "the check says fix, fix, check again" before converging | 0 rounds in 55 runs, 1 in 20, 2 in 3, 3 or more in 5; the "at most 2 rounds" rule covers 94% |
| Ticked run-to-the-end, yet still needed a person | 31 runs; in 22 the work was already done and only waited for a person to press finish. Runs that truly needed a decision: 9, about 11% |
| Times a person approved a command | 102, concentrated in 13 runs; 93 of them before the guard went live |
| The 33 runs in which the tool changed itself | 0 approvals |

[![Rounds of 'check says fix, fix, check again' before convergence (measured 2026-11-09, 83 sessions)](assets/posts/col-ai-4-mvp/ink-convergence.en.svg)](assets/posts/col-ai-4-mvp/ink-convergence.en.svg)

The first version of the measurement said "37% need a person"; taken apart, most of that was a person wrapping up, not deciding. The first version also could not tell which layer a run stopped in, because only the last stop code was kept at the time. The guard and the six kinds of stop are covered by tests: close to 1,600 in the whole project, about an hour for the full suite on my machine.

Not verified: the sample is all me, mostly on one Windows machine, and three of the seven projects have only one or two runs, so with a different person or a different kind of project I do not know what the numbers would be. The guard is not a sandbox, and the documentation lists what it does not cover: reading files through a variable is invisible to it, `xargs`, and a recursive search over an approved folder will read `.env`. The review behind "auto-approve" is a brand-new session (empty folder, no tools, one turn, seeing only that command and the last few things I said), it only saves me key presses and is not a security boundary. Status is inferred from the transcript and breaks when Claude Code changes the format, and it has broken: the cost off by three to five times, and a session that ended inside a Linux container showing "running" forever.

## Costs and what is not done

- On the day of the measurement I narrowed its role to a "patch board": the session resume, scheduling, cloud sessions, sub-agents and workflows a harness was meant to provide were all made native by Claude Code in these six months, and every part that overlaps with them is a race already lost. The work inside each run is handed back to Claude Code, and this tool only connects one run to the next, gathers what needs my consent into a single question, and leaves the results as measurable data.
- This thing called an MVP has 116 Python files and forty-two thousand lines; the machinery did not become a DAG, but it became three modules of sixteen hundred to two thousand lines each: permission judgement, git steps, and "how the next step is decided".
- Alarms, a queue, schedules and a capacity gate add up to a very small scheduler, and the table that decides the next step has 30 gates; each piece has a record saying "it hurts without this" and none chooses a path, but calling it close to an implicit state machine is fair criticism.
- Linear is enough, and the pain of parallelism sits outside the pipeline: runs stealing the main checkout from each other, full test suites dragging each other down, memory, two runs merging back into the same main line.
- The last day's notebook entry: one ticket picked up and returned eight times, each time costing money, and not once did anyone or any program judge why it could not be done; the six kinds of stop came from that entry.
- To this day there is no DAG, no registry and no approval state machine, and in four weeks not one notebook entry was written for lack of them.

## Next

Put side by side, the five projects are one line. The [closing episode](post:col-ai-5-system) gathers them: what really connects, what only looks connected, and what is still open.
