A tool described as "resume automatically when the quota comes back" has never once detected a quota running out.

That is not self-mockery; it is the design. Search [ClaudeTimerResetter](https://github.com/ChouYangEn/ClaudeTimerResetter) for "session limit", "rate limit" or "429" and you find one hit, in a comment. No branch of the program acts because it saw a limit error. It knows a reset time from only two sources: a usage endpoint, or a person.

This episode is about why it ended up like that, where it broke, and the two cents that left it quietly out of service for two to three weeks.

## The problem: halfway through, and all you can do is wait

The [previous episode](post:col-ai-2-login) let me run programmatic work on a subscription. The price showed up at once: the subscription is a rolling 5-hour window (plus a 7-day one). Heavy work uses it up in two or three hours, and the rest of the time is spent waiting for the window to reset.

There are really two different pains here:

1. The quota runs out at an awkward moment. The window starts counting at the first call, so if I start work at nine, it resets at fourteen.
2. One conversation is stuck halfway, and I have to sit at the computer waiting for it to recover so I can press continue.

The first commit, on 2026-08-26, was just a 201-line probe whose purpose was to confirm, as cheaply as possible, "can Claude be used right now". The next day both tools appeared together. Then fourteen weeks and 39 commits, every stage carrying AI co-author lines (several models over that time): AI coding agents did the implementation; where the line between the two tools runs and what had to be added after the incident were my decisions.

## Two tools with opposite answers

| | resetter | resumer |
|:--|:--|:--|
| What it does | Makes one cheapest-possible call **before** heavy use, so the window's clock starts early | At a given time, sends the stuck conversation onward |
| Who decides the time | The program | **A person** |
| Should it check usage | Yes, that is its job | No, the time a person set is final |
| Stays running | Yes | No, one shot |

The resetter's idea runs backwards: if the window counts from the first call, make that call a few hours before I start, so the next reset lands just as I am about to run out.

It rests on one premise: when the usage endpoint returns an empty `resets_at`, the window has not been opened by any call yet. That is my observation of how an **undocumented** endpoint behaves, not a vendor guarantee. The whole tool's biggest bet is right there.

## Where the usage comes from

The resetter reads the same endpoint that Claude Code's own `/usage` command uses. It is a plain HTTP GET that does not go through a model, so it costs no quota. From the response I take only two windows and two fields each: percentage used, and reset time.

What the previous episode said has to be repeated here: calling this endpoint requires the subscription's access token, and the program reads it from an environment variable or from Claude Code's credential file. Next to what I wrote in ClaudeLogin about "not touching credentials", that is a contradiction, and no document of mine explains why I think it is inside the line. It is not a publicly documented API and its fields may change at any time; when the credential expires the program does not refresh it, and I have to open Claude Code once so the official program renews it.

With usage in hand, whether to fire the probe is a very small table:

| Situation | Action | Reason |
|:--|:--|:--|
| Usage cannot be read | Fire | Better one extra call than a missed refresh |
| Window not open yet, or just expired | Fire | The clock only starts when a call is made |
| Less than 15 minutes to reset | Wait until 20 seconds after the reset, then fire | Firing now only lands in the old window and is wasted |
| Window running, reset still far away | Do not fire | The clock is already running |

The first row is deliberately fail-open. The price is that when the endpoint is broken or the credential has expired, every trigger pays for one probe.

[![Whether the resetter fires a probe: a very small table](assets/posts/col-ai-3-timer/ink-probe-decision.en.svg)](assets/posts/col-ai-3-timer/ink-probe-decision.en.svg)

## Why not just sleep

"Wait a little when the reset is under 15 minutes away" sounds like one `sleep`. The catch is that it runs under the Windows Task Scheduler, where I gave the task a 5-minute execution limit. Sleeping 15 minutes gets it killed by the system.

So under the scheduler, waiting is done with "the next trigger", not with sleep:

- "This trigger is handled" is written to disk first, and only then is the probe fired. If the probe crashes midway, the same trigger is not fired twice.
- If the verdict is "wait", the state is **rolled back** so the next trigger judges again.
- Each time point gets a small extra window in the schedule: "repeat every 10 minutes for 30 minutes". A normal catch-up run that finds the work already done ends in under a second and calls no API.

What this buys is not being killed. What it costs is complexity: rollback, repeated triggers and save-first all have to agree.

[![Why not sleep: under a scheduler, waiting is done with the next trigger](assets/posts/col-ai-3-timer/ink-trigger-not-sleep.en.svg)](assets/posts/col-ai-3-timer/ink-trigger-not-sleep.en.svg)

## The resumer: send on time, and do not try to be clever

What the resumer does is blunt: at the given time it starts a separate non-interactive process and runs `claude --resume <id> --print "continue"` against the same session id. The transcript is the same file, so the continued part is visible in the editor afterwards.

The time comes from a person. When Claude Code is blocked it says when the limit resets, and I paste that time in.

One decision here was added and then removed. On 2026-08-28 I gave the resumer a "usage gate": at the set time, check usage first, and hold back if the window has not reset. It sounded thorough. A week later (09-04) I removed the whole thing. The reason is in the commit: the resumer's role is "the reset point is known, send on time"; importing the resetter's "check usage, hold if not reset" overrides the time the user set. The actual symptom was Claude saying the limit resets at a certain time while the tool computed for itself that four more hours were needed, and sat on a job that had been scheduled.

This is also why they are two separate programs: merged into one, "should usage be checked" is forced to become a shared rule, and that rule belongs to only one side.

I accepted the cost: if the server in fact lets requests through a few minutes later than announced, that send is wasted. It does not retry for quota (retries exist only for "the conversation is held by someone else").

## Three times it broke

**The first version: the time came and nothing happened.** The batch of problems fixed on 08-28 had one thing in common: none of them made a sound. The program was packaged without a console, so exceptions had nowhere to go.

| Problem | Consequence |
|:--|:--|
| No working directory for the child process | `--resume` in another directory cannot find the conversation (the main cause) |
| No stdin | The background process inherits an invalid handle |
| "Sent" was recorded as soon as the process started | It starts, exits within a second, and nobody knows |
| Nobody catches the exceptions | Everything disappears silently |

The core of the fix is one sentence: **"sent" needs visible evidence**. Watch for 60 seconds after sending; an instant exit counts as failure, and the tail of the log is shown.

**2026-10-15 03:51: cutting off a conversation that was working.** A "take over by force when the time comes" job cut an editor conversation in the middle of its work. The process that took over carried no permission parameters, got the headless default, and had every command outside the allowlist refused. After 55 seconds it exited with code 0 and was recorded as "sent".

What grew out of that night:

- A take-over **inherits** the permission mode, model and effort from the last time a person interacted with that conversation.
- `bypassPermissions` is never inherited; it is always lowered to `auto`.
- Only idle conversations opened by a person are taken over. Busy ones are not killed, and neither are ones opened by a program.
- Success is judged from the result JSON (whether it errored, how many turns ran, how many kinds of command were denied), **not from the exit code**. "Finished but blocked everywhere" is a result of its own.
- Before taking over, the working directory is saved as a git snapshot: a commit written through a temporary index, hung under a ref that `push` does not carry, leaving the working directory, the staging area and branches untouched, with the newest 20 kept.

I did not originally want the snapshot. The design document still holds what I said at the time: "I don't like dirtying git backups for this, but it is somewhat better than losing all the data."

To be honest about it: a take-over is still **killing a process**. Claude Code's session lock means "whoever's process is alive holds it", and there is no polite hand-over. All I did was narrow down when killing is allowed and what is kept beforehand, to a point I can accept.

**Several processes writing one file.** In early October I added a command-line version so another program could call it (every command prints JSON, exit codes written as a contract). It then turned out that when two processes wrote the schedule file at once, the later write replaced the earlier one; worse, a read that happened at the instant the other side swapped the file was treated as an empty file, and writing that back **wiped the whole thing**. I found it while chasing why another project's integration test failed now and then. The fix: a cross-process file lock, atomic writes, read retries, and a corrupted file is renamed and kept as evidence.

## Two cents

The most instructive failure was the tool quietly stopping by itself.

The probe has a per-call budget cap, originally US$0.02. Early measurements put one probe at about US$0.00025, so the cap was absurdly generous. I even put effort into shortening the prompt and squeezing the reply down to one character, which saved about a third.

From 2026-11-14 the daily refresh began to fail on and off. From 11-26 it failed **every single time**. I fixed it on 12-01.

The root cause: every call of the claude CLI carries the user's global CLAUDE.md and auto-memory, about fourteen thousand tokens on my machine. The flag that turns this off only works with an API key, not with a subscription account. Writing that bundle into the prompt cache alone costs about US$0.03, over the cap, so the CLI ended with "budget exceeded" and the tool reported "call failed".

In other words the cost went from US$0.00025 to about US$0.03, roughly a hundred times, without one character of my prompt changing. What changed was the environment. The third I optimised away was the small visible part; the real cost was where I was not looking.

(On a subscription account that amount is a conversion of quota, not money actually paid. It makes the call fail all the same.)

The fix raised the cap to 0.10, added flags so the probe loads no skills and no MCP servers, put "possibly over the per-call cap" into the failure message, and added offline tests that lock these things in. Still unfinished: the design documents keep the old cost figure, and the version in the README lags behind the real one.

What deserves more scrutiny is that the failure was reported (exit code 1), and **nobody looked for two to three weeks**. For a tool scheduled in the background, a failure nobody looks at is the same as no failure message.

## What it cannot do

- It cannot detect "the quota ran out" itself, and it cannot get the exact recovery time for this occurrence; a person supplies it.
- It sends one `continue`. When that run ends, it ends; if the quota is hit again, something is blocked, or a person has to decide, there is no next step.
- The schedule's data structure has a field called `after`, with a comment saying "reserved: run only after another job is done". It is not implemented. That is the most direct evidence: I saw the need for "one thing after another", and it stopped in the schema.
- Windows only. The scheduled task runs under the user's interactive sign-in; by that setting I infer it does not fire when signed out (I have not verified each case).
- All 55 offline tests use a fake claude. The complete flow at the real moment a quota runs out is something I have not yet verified by hand; it is on the manual test list.

## What a senior engineer would ask

**Why not parse the reset time out of the error message?**
As the previous episode said, that is guessing from text. The resumer chose to trust the time a person saw, in exchange for a clear responsibility. In the project of the next episode, the reset time is taken from a structured field in the stream events, with text only as a fallback; that is what "automating the person who fills in the time" really looks like.

**Is "starting the clock early" reliable?**
It depends on an observed behaviour and an undocumented endpoint. The day that behaviour changes, the resetter is just a schedule that spends a little quota every day. I cannot vouch for the premise.

**Is sending `continue` unattended safe?**
It relies on inheriting permissions and never inheriting bypass; there is no sandbox. A job's content is hashed at creation and re-hashed at execution, and a mismatch refuses to run; but that only guards against "changed afterwards", not "who is allowed to schedule". The latter is explicitly left to the caller.

**Why not use `--fork-session` to avoid fighting for the lock?**
The option exists, but whether it actually gets around the lock is something I have not tested, and the documentation says so.

**The GUI and the command line each have their own send flow?**
Yes. What they share is "how to build the arguments, how to start the process, how to read the result", but the sequence of checks before that is written twice. That technical debt is still there.

## Next

Looking back, everything this tool gained after October (permissions cannot be left to defaults, results cannot be read from exit codes, keep evidence before acting, two concepts should not share one rule) is no longer a "timer" problem. The real need is to treat a piece of work, with its permissions, isolation, wrap-up and continuation, as one manageable unit. That is the [next episode](post:col-ai-4-mvp).
