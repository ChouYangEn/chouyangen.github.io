In one run on Project A, the same command was blocked five times. I approved it five times. None of the approvals had any effect. The screen said that run had cost 23 dollars.

Later it turned out that even the 23 dollars was wrong.

This happened inside a tool I described as "deliberately doing less". It is [mvpPipelineStudy](https://github.com/ChouYangEn/mvpPipelineStudy): a set of templates plus a web app that turns "template + project + branch + one sentence" into a real Claude Code session and then reads that session's state back out. It was never a product. It is an experiment with one question: **with that machinery removed, is it still enough?**

Four weeks and 1,205 commits later the answer is neither "yes" nor "no". It is more useful than either.

(Real projects operated by this tool are called "Project A" and "Project B" throughout. Amounts are mostly the equivalent value under a subscription quota, not a bill. Nearly every commit carries an AI co-author line: AI coding agents implemented the code, and part of it was this tool changing itself; which mechanisms are forbidden, whether each exception is allowed and what counts as done were my decisions.)

## The doubt at the start

Before this I had a heavier orchestration tool. To send one agent to change one branch you had to register the project, declare the commands it may run, generate a DAG, have a person approve it, freeze the spec, let a scheduler pick a node, pre-check capabilities, and only then open a session. Together they turned "I want an agent to change this branch" into something that took a long time to think through.

On 2026-10-15 I wrote the doubt down: what I actually do is four kinds of work (develop, develop in a worktree, merge and resolve conflicts, investigate and plan), which is really four templates. The long chain in between exists to support "any DAG", not these four things.

So I removed it, replacing each piece with the dumbest possible substitute:

| Removed | What it was for | What is used here |
|:--|:--|:--|
| Project registry | Valid paths, metadata | Scan one level of folders; a git repo is a project |
| Command registry | Stop the model composing commands freely | An allowlist in the template |
| DAG, approval, frozen spec | Multi-node dependencies and re-planning | No dependencies: one run is one thing |
| Scheduler, concurrency, budget | Do not open too many, do not burn quota | A person presses, and the full command is printed next to the button |
| Capability pre-check | Do not hit a permission wall halfway | The allowlist is fixed in the template |
| Heartbeat, stuck detection | Know whether it died | Is the process alive, and is the transcript growing |

Three things stayed: templates, a handful of git actions, and a folder of records.

[![Each removed mechanism, replaced by the dumbest thing that works](assets/posts/col-ai-4-mvp/ink-removed-vs-kept.en.svg)](assets/posts/col-ai-4-mvp/ink-removed-vs-kept.en.svg)

## The discipline: before adding machinery, write down where it hurts

An experiment needs a control to mean anything, so the rule is strict: no DAG, no scheduler, no budget, no registry, no approval state machine. Before adding one, write an entry in `docs/findings.md`: "what I ran into, and which missing mechanism made it hurt."

**That notebook is the output of this project.** By 11-11 it had 68 entries and 1,947 lines. The rule is that an error record is never deleted; once fixed it only gets a closing mark, and later it is rewritten as a handover document for someone who was not there.

Every number below comes from that notebook or from the measurement records.

## Two good things I hit first

**Find out the facts before opening a session.** The merge template first uses `git merge-tree` to compute, without touching the working tree, which files will conflict, and writes them straight into the prompt. "You find out when you hit it" becomes "you know before you start". That is the half of capability pre-checking that is actually valuable, and it needs no registry.

**Decide the session id yourself.** Give `--session-id` a self-generated uuid at start and the transcript is guaranteed to land at a computable path, append-only. I had assumed that "reading an agent's state out" needed a layer of heartbeats and claims; in fact it is a path formula and a tail.

The second day (10-16) added one more: **chaining steps does not need a DAG**. Linear steps, each one resuming the same session, each preceded by a gate that can be computed, are enough. I really ran a whole feature flow and created a conflict on purpose in the middle: the agent did not pick a side on its own, it stopped and asked me; after my answer it resolved the conflict. The whole chain cost 0.038 dollars. That day's note says: a case that truly needs a DAG did not come up even once.

## Then those 23 dollars

Back to the run from the opening. Why did five approvals do nothing?

Because Claude Code's Bash allowlist is **string-prefix matching**. The agent wrote the same command with an environment-variable prefix, with a variable standing in for the executable, with a redirect added, and every variation is a new string. What I had approved was the previous spelling. The official documentation itself says such rules are not a security boundary.

The title of the 10-20 entry is the conclusion: string rules are not a boundary; the judgement has to really happen before every call.

Hence the guard: a hook attached before every tool call. It first normalises the command (splits chains, strips environment prefixes, restores variables, expands sub-commands) and then sorts it into deny, allow or ask. The decisions I consider important:

- **There is one copy of the rules.** "What an agent may run" is written in a single file; how to walk a command is another file with no lists in it. The permission table shown to people is computed, not a second copy maintained by hand.
- **Broken means blocked.** If the guard itself errors, it blocks. If the guard cannot even start, or times out, the official default is to let the call through, so that is explicitly set to block as well.
- **It runs the program snapshot from the moment the session opened.** On 10-22 another session merged a new template format into main midway, and from then on every tool call of the run in progress was blocked. Since then the guard runs the copy of the program made at start, and permissions are read only from what was frozen at start. The price is that a fix takes effect only in the next segment; one night I fell into the same hole all night because of it.
- **A chain is rejected whole.** If any part of an `&&` chain needs a person to look, the whole chain is denied and the agent is told to run that part alone. What a person approves is always one clean command.
- **Reaching outside this cell asks a person once.** What is approved is a folder, not a command. Files such as `.env` or private keys stay untouched even after approval.
- **Never granted.** Permission-skipping modes are forbidden; the agent may not touch the target branch and may never push. Merging back and acceptance are deterministic steps the program performs; push is always a person pressing a button.

The first time the guard ran for real, it caught three misjudgements of its own. However fine the rules, they have to be tested against a real session.

As for the 23 dollars: the same day the spend looked unreasonably high to me, so I checked, and found that the cost claude reports is the **cumulative value for the whole session**, reported from the start again on every resume, and I had been adding it once more for every segment. The run that was resumed five times really cost 4.48 dollars; the screen showed 23.06. The displayed values for four runs were three to five times the real ones. The real bulk was not in my prompt either (about 8K tokens): Project A's own CLAUDE.md is 142 KB, about 70K tokens, counted on every turn. It is the same lesson as the two cents in the previous episode, only larger: the cost is in the environment, not in the few lines I wrote.

And one more that is harder to admit: I later found that a "read-only" template could in fact write files through a redirect, while what I told people was "read-only". The notebook's wording: **the words were stronger than the mechanism.**

[![A string prefix is not a boundary: judge every tool call before it runs](assets/posts/col-ai-4-mvp/ink-permission-judge.en.svg)](assets/posts/col-ai-4-mvp/ink-permission-judge.en.svg)

## One concept, one answer

On the evening of 10-21 I wanted it to run by itself all night. It could not finish. The next day I replayed 21 runs and 84 results and found that the same "result" was being computed separately in three or four places: does blocked count as failed, does hitting the quota count as waiting for me, does dying midway count as done. There were buttons on the screen that did nothing when pressed.

From that day there is a rule: one concept may have only one answer. Status is computed in one place; whether I need to act is computed in one place; whether the next step can be pressed is computed in one place. When a decision depends on "which kind is it", the code is compared, never the text.

This later grew into types. There are 83 codes for why something stopped, each assigned to one layer (environment, the tool itself, the template, assembly, result handling) and each naming who can handle it. Later still (11-11) it was distilled into a higher principle: only six situations are allowed to stop and wait for a person, and a code that fits none of the six is not allowed by the tests to stop. The test sentence is: if I were doing this myself in an editor, would I get stuck here? If not, the tool may not get stuck either.

## The list of exceptions is the experimental result

The rule "never open a session automatically" ended up with five exceptions: resuming after the quota recovers (which replaced the separate tool from the [previous episode](post:col-ai-3-timer), with the recovery time now read from a structured field in the stream events and text only as a fallback), run to the end, schedules, a submit queue, and walking through written steps one session at a time. A linear pipeline and a capacity gate grew as well.

Each has a notebook entry in front of it. The clearest is the capacity gate.

In the small hours of 10-23, four runs were going at once across two projects. The machine has 11.85 GB of memory; available memory fell to 0.35 GB and the web app itself died of a memory error. Worse, "died midway" was classified as a transient error at the time, which is retried automatically. So after a restart it intended to start all four again together.

Another entry from the same day is the finding I value most in this experiment. I went through six stopped runs one by one: **not one was stuck on the work; all were stuck on the wrap-up**. In four of them the work had long been done with clean commits (23 commits in total), and they were stuck on merging back, handing over, and closing tickets.

So wrap-up was later moved entirely into the program, without opening a session.

That answers half the question. To this day there is no DAG, no registry and no approval state machine. What was added has a common shape: it only touches what a person ticked, it does not choose a path for the person, and it does not retry on failure.

## Numbers

The first measurement was taken on 2026-11-09 (107 runs, 83 of them with run-to-the-end ticked; 124 of 142 tickets closed):

| What was measured | Result |
|:--|:--|
| Median run | 9 steps, 27.7 minutes, an equivalent of 6.1 dollars |
| Rounds of "the check says fix, fix, check again" before converging | 0 rounds in 55 runs, 1 in 20, 2 in 3, 3 or more in 5. The "at most 2 rounds" rule covers 94% |
| Ticked run-to-the-end, yet still needed a person | 31 runs; in 22 of them the work was already done and only waited for a person to press finish. Runs that truly needed a decision: 9, about 11% |
| Times a person approved a command | 102, concentrated in 13 runs; 93 of them before 10-23 |
| The 33 runs in which the tool changed itself | 0 approvals |

The first version of the measurement said "37% need a person"; taken apart, most of that was a person wrapping up, not a person deciding. That difference was only measured in the second version. The first version also could not measure "which layer did it stop in", because at the time only the last stop code was kept.

The limits of the sample must be stated: it is all me, mostly on one Windows machine, and three of the seven projects have only one or two runs.

[![Rounds of 'check says fix, fix, check again' before convergence (measured 2026-11-09, 83 sessions)](assets/posts/col-ai-4-mvp/ink-convergence.en.svg)](assets/posts/col-ai-4-mvp/ink-convergence.en.svg)

## Repositioning: a patch board

On the day of the measurement I also changed what it claims to be. The sentence in the README is: **it is a patch board, not a harness.**

The reason is blunt. In these six months Claude Code made session resume, scheduling, cloud sessions, sub-agents and workflows native features. Every part of this tool that overlaps with them is a race that is already lost.

So the work inside each cell is handed back to Claude Code, which guarantees its own quality. This tool does three things only: connect cell to cell, gather the places where a person must nod into one, and leave the results as data that can be measured. Everything else is sorted into three piles: keep investing, repair only, keep but do not invest.

## So, is less machinery enough?

The answer has three layers:

- **Orchestration topology** (DAG, dependencies, choosing paths): not needed. In four weeks not one notebook entry was written for lack of it.
- **Boundaries and wrap-up** (permissions that are really judged, a single answer for status, git wrap-up done by the program, resource gates): needed, and far more than I expected.
- **Whether the agent does the work well**: not this layer's business.

The cost has to be written down too. This thing called an MVP now has 116 Python files and forty-two thousand lines, close to 1,600 tests, and the full suite takes about an hour on my machine. The machinery did not become a DAG, but it became three modules of sixteen hundred to two thousand lines each: permission judgement, git steps and "how the next step is decided". The experiment in removing machinery ended up paying many lines of deterministic code.

## What a senior engineer would ask

**You say no scheduler, yet you have alarms, a queue, schedules and a capacity gate. Is that not a scheduler?**
It is: a very small subset, and slowly growing. The table that decides the next step now has 30 gates. I can defend only two points: each piece has a record in front of it saying "it hurts without this", and none of them decides which run to open or chooses a path. Saying it is close to an implicit state machine is fair criticism.

**Is a home-made shell parser really safe as a permission boundary?**
Not completely. The documentation lists what is not covered yet: reading files through a variable is invisible to it, `xargs`, and a recursive search over an approved folder will read `.env`. Its position is "a better judgement than string prefixes", not a sandbox. Real isolation comes from worktrees, allowlists, deny rules and people, stacked in layers.

**"Auto-approve" can be ticked. Is that not a model approving a model?**
Only when a person ticked it for that one run before it opened. The review is a brand-new session: empty folder, no tools, one turn, seeing only that command and the last few things I said in this run; it cannot touch anything already denied. It is a convenience, not a boundary.

**Status is inferred from the transcript. What if Claude Code changes the format?**
It breaks, and it has: the cost off by three to five times described above, and a session that ended inside a Linux container showing "running" forever. This is the most fragile layer, and after the repositioning it sits in the "keep but do not invest" pile.

**Is linear enough? What about parallelism?**
Parallelism happens outside the pipeline: several runs at once. The pain is not expressing dependencies but shared resources: runs stealing the main checkout from each other, full test suites dragging each other down, memory, two runs merging back into the same main line.

**One ticket was picked up and returned eight times, each time costing money?**
Yes, the last notebook entry, on 11-11. Not once did anyone (or any program) judge why it could not be done. The six kinds of stop and "only four exits when work cannot continue" came from that entry. It also shows the tool was still hitting walls on its last day.

## Next

Put side by side, the five projects are one line. The [final episode](post:col-ai-5-system) gathers them: what really connects, what only looks connected, and what is still open.
