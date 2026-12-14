A tool described as "resume automatically when the quota comes back" has never once detected a quota running out. Search [ClaudeTimerResetter](https://github.com/ChouYangEn/ClaudeTimerResetter) for "session limit", "rate limit" or "429" and you find one hit, in a comment. It knows a reset time from only two sources: a usage endpoint, or a person.

What it does is two things: before I start work it makes the cheapest possible call so the quota clock starts early (the resetter), and at a time I fill in it sends "continue" to a stuck conversation (the resumer). This post is about why it ended up like that, the three times it broke in three months on my machine, and a two-cent budget cap that made the daily probe fail repeatedly; the failures were reported, and for two to three weeks nobody saw them.

A Claude subscription is a rolling 5-hour window; heavy work uses it up in two or three hours, and the rest of the time is spent waiting. The [previous episode](post:col-ai-2-login) let me run programmatic work on a subscription, and this problem came with it. ClaudeTimerResetter is a Windows desktop program plus a command-line version, and its only user is me; a session here means one Claude Code conversation. The first commit, in August 2026, was a 201-line probe; then fourteen weeks and 39 commits, every stage carrying AI co-author lines: AI coding agents did the implementation; where the line between the two tools runs and what had to be added after the incident were my decisions.

## The problem

Two different pains:

1. The quota runs out at an awkward moment. The window starts counting at the first call, so if I start at nine, it resets at fourteen.
2. One conversation is stuck halfway, and I have to sit at the computer waiting for it to recover so I can press continue.

## What was mine to decide

| Approach | Benefit | Cost |
|:--|:--|:--|
| One tool for both "start the window early" and "resume on time" | One program fewer | "Should usage be checked" is forced to become a shared rule |
| Two separate tools: the resetter checks usage and computes the time; the resumer takes a time from a person and sends on time | Clear responsibilities | A send is wasted when the reset comes later than announced; the resumer does not retry for quota |
| Parse the limit error message to detect quota exhaustion and the reset time | No person fills in a time | Guessing from text |

I took the second, and only after trying the first. At the end of August I gave the resumer a "usage gate": at the set time, check usage first and hold back if the window has not reset; a week later I removed the whole thing. The symptom was Claude saying the limit resets at a certain time while the tool computed for itself that four more hours were needed, and sat on a scheduled job. Merged into one tool, "should usage be checked" is forced to become a shared rule, and that rule belongs only to the resetter.

| | resetter | resumer |
|:--|:--|:--|
| What it does | Makes one cheapest-possible call before heavy use, so the window's clock starts early | At a given time, sends the stuck conversation onward |
| Who decides the time | The program | A person |
| Checks usage | Yes | No, the time a person set is final |
| Stays running | Yes | No, one shot |

Not mine to decide: how the window is counted and when it resets is Anthropic's; which fields the usage endpoint returns is undocumented, and I only observed it; the Windows Task Scheduler kills a task that exceeds its execution limit; Claude Code's session lock means "whoever's process is alive holds it", with no polite hand-over.

## What I did

### One: the resetter, where usage comes from and whether to fire the probe

[![Whether the resetter fires a probe: a very small table](assets/posts/col-ai-3-timer/ink-probe-decision.en.svg)](assets/posts/col-ai-3-timer/ink-probe-decision.en.svg)

The resetter's idea runs backwards: if the window counts from the first call, make the cheapest possible call a few hours before I start, so the next reset lands just as I am about to run out. For example, a call at six in the morning makes the window reset at eleven; I start at nine, the quota is nearly gone around eleven, and a fresh round arrives right then instead of at two in the afternoon. It reads the same endpoint that Claude Code's own `/usage` command uses, a plain HTTP GET that does not go through a model and costs no quota; from the response it takes two windows and two fields each: percentage used, and reset time. The premise: when the endpoint returns an empty `resets_at`, the window has not been opened by any call yet. That is my observation of an undocumented endpoint, not a vendor guarantee, and the whole tool's biggest bet is right there.

| Situation | Action | Reason |
|:--|:--|:--|
| Usage cannot be read | Fire | Better one extra call than a missed refresh |
| Window not open yet, or just expired | Fire | The clock only starts when a call is made |
| Less than 15 minutes to reset | Wait until 20 seconds after the reset, then fire | Firing now only lands in the old window |
| Window running, reset still far away | Do not fire | The clock is already running |

The first row is deliberately fail-open; the price is that when the endpoint is broken or the token has expired, every trigger pays for one probe. Calling the endpoint requires the subscription's access token, which the program reads from `CLAUDE_CODE_OAUTH_TOKEN` or from Claude Code's credential file; when the token expires the program does not refresh it, and I have to open Claude Code once so the official program renews it.

This conflicts with what the previous episode says. In ClaudeLogin's documentation I wrote that extracting the subscription's OAuth token and calling the API yourself is explicitly prohibited, and that repository indeed does not do it; this endpoint returns only usage, does not go through a model and is not billed, and it is the same one Claude Code's own `/usage` uses, but it is not a publicly documented API. "Read-only and no model involved" is a technical description, not the same as permitted by the terms; in no repository did I write down why I believe this falls inside the line, and it is still unresolved.

### Two: waiting is done with "the next trigger", not sleep

[![Why not sleep: under a scheduler, waiting is done with the next trigger](assets/posts/col-ai-3-timer/ink-trigger-not-sleep.en.svg)](assets/posts/col-ai-3-timer/ink-trigger-not-sleep.en.svg)

"Wait a little when the reset is under 15 minutes away" sounds like one `sleep`. But it runs under the Windows Task Scheduler, where I gave the task a 5-minute execution limit, and sleeping 15 minutes gets it killed. So waiting is done with the next trigger: "this trigger is handled" is written to disk before the probe fires, so a probe that crashes midway is not fired twice; if the verdict is "wait", the state is rolled back so the next trigger judges again; each time point gets a small extra window in the schedule, "repeat every 10 minutes for 30 minutes", and a catch-up run that finds the work done ends in under a second without calling any API. This way the scheduler does not kill it; the cost is that rollback, repeated triggers and save-first are three pieces of logic that must all be right, and if one is wrong a probe is fired twice or missed.

### Three: the resumer, send on time, with take-over rules added after the incident

At the given time the resumer starts a separate non-interactive process and runs `claude --resume <id> --print "continue"` against the same session id. The time comes from a person: when Claude Code is blocked it says when the limit resets, and I paste that time in.

In the small hours of a day in mid-October, a "take over by force when the time comes" job cut an editor conversation in the middle of its work. Every Claude Code conversation has its own permission mode; the process that took over carried no permission parameters, which meant taking over with the strictest headless default, and every command outside the allowlist was refused; after 55 seconds it exited with code 0 and was recorded as "sent". Four rules grew out of that night; I set them, and the implementation was left to the agent:

- A take-over inherits the permission mode, model and effort from the last time a person interacted with that conversation; `bypassPermissions` (the mode that skips every permission prompt) is never inherited and is always lowered to `auto`.
- Only idle conversations opened by a person are taken over; busy ones are not killed, and neither are ones opened by a program.
- Success is judged from the result JSON (whether it errored, how many turns ran, how many kinds of command were denied), not from the exit code; "finished but blocked everywhere" is a result of its own.
- Before taking over, the working directory is saved as a git snapshot: a commit written through a temporary index, hung under a ref that `push` does not carry, leaving the working directory, the staging area and branches untouched, with the newest 20 kept.

In the end a take-over still kills the old process; now it only kills idle conversations a person opened, and takes a snapshot first.

## How far it is verified

- 55 offline tests, all with a fake claude.
- Three months and more on a real machine, three breakages, each with a fix. First: the time came and nothing happened, because the child process got no working directory (`--resume` in another directory cannot find the conversation) and "sent" was recorded as soon as the process started; the fix watches for 60 seconds after sending and counts an instant exit as failure. Second: the incident above that cut off a conversation. Third: two processes writing the schedule file at once, the later write replacing the earlier one, and a read at the instant the other side swapped the file being treated as empty and written back, wiping the whole thing; the fix is a cross-process file lock, atomic writes and read retries.

The most instructive one: the failure was in fact reported, and nobody saw it. The probe has a per-call budget cap of US$0.02, and one probe normally costs about US$0.00025, far below it. From mid-November the daily refresh failed on and off, from the end of the month it failed every time, and I fixed it only in early December.

The root cause: every call of the claude CLI carries the user's global CLAUDE.md and auto-memory, about fourteen thousand tokens on my machine, and the flag that turns this off works only with an API key; writing that bundle into the prompt cache alone costs about US$0.03, over the cap, so the CLI ended with "budget exceeded". Not one character of the prompt changed and the cost became about a hundred times higher; what changed was the environment (on a subscription this is a quota conversion, not money paid, but it fails the call all the same). The fix raised the cap to 0.10, added flags so the probe loads no skills and no MCP servers, put "possibly over the per-call cap" into the failure message, and locked these in with offline tests. Throughout, every failure was reported with exit code 1, and nobody looked for two to three weeks.

Not verified: the complete flow at the real moment a quota runs out, which is on the manual test list; whether `--fork-session` actually gets around the lock; the scheduled task runs under the user's interactive sign-in, and by that setting I infer it does not fire when signed out, which I have not verified case by case.

## Costs and what is not done

- It cannot detect "the quota ran out" itself, and it cannot get the exact recovery time for this occurrence; a person supplies it.
- It sends one `continue` and ends when that run ends; if the quota is hit again, something is blocked, or a person has to decide, there is no next step.
- The schedule's data structure has a field called `after`, with a comment saying "reserved: run only after another job is done"; it is not implemented.
- It depends on an observed behaviour and an undocumented endpoint; the day that behaviour changes, the resetter is just a schedule that spends a little quota every day.
- Sending `continue` unattended relies on inheriting permissions and never inheriting bypass, with no sandbox; a job's content is hashed at creation and re-hashed at execution, which guards against "changed afterwards", not "who is allowed to schedule".
- Windows only.

## Next

What was added after the incident (permissions not left to defaults, success not read from exit codes, evidence kept before acting) is no longer a timer problem. On the same day I started another experiment that wrote the same things down as hard rules from day one: treating a piece of work, with its permissions, isolation, wrap-up and continuation, as one manageable unit. That is the [next episode](post:col-ai-4-mvp).
