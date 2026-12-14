A tool described as "resume automatically when the quota comes back" has never once detected a quota running out. Search [ClaudeTimerResetter](https://github.com/ChouYangEn/ClaudeTimerResetter) for "session limit", "rate limit" or "429" and you find one hit, in a comment. It knows a reset time from only two sources: a usage endpoint, or a person.

This post is about why it ended up like that, the three times it broke in three months on my machine, and the two cents that left it quietly out of service for two to three weeks.

Background first. A Claude subscription is a rolling 5-hour window (plus a 7-day one); heavy work uses it up in two or three hours, and the rest of the time is spent waiting. The [previous episode](post:col-ai-2-login) let me run programmatic work on a subscription, and this problem came with it. ClaudeTimerResetter is a Windows desktop program plus a command-line version, and its only user is me. The first commit, in August 2026, was a 201-line probe; then fourteen weeks and 39 commits, every stage carrying AI co-author lines: AI coding agents did the implementation; where the line between the two tools runs and what had to be added after the incident were my decisions.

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

The resetter's idea runs backwards: if the window counts from the first call, make the cheapest possible call a few hours before I start, so the next reset lands just as I am about to run out. It reads the same endpoint that Claude Code's own `/usage` command uses, a plain HTTP GET that does not go through a model and costs no quota; from the response it takes two windows and two fields each: percentage used, and reset time. The premise: when the endpoint returns an empty `resets_at`, the window has not been opened by any call yet. That is my observation of an undocumented endpoint, not a vendor guarantee, and the whole tool's biggest bet is right there.

| Situation | Action | Reason |
|:--|:--|:--|
| Usage cannot be read | Fire | Better one extra call than a missed refresh |
| Window not open yet, or just expired | Fire | The clock only starts when a call is made |
| Less than 15 minutes to reset | Wait until 20 seconds after the reset, then fire | Firing now only lands in the old window |
| Window running, reset still far away | Do not fire | The clock is already running |

The first row is deliberately fail-open; the price is that when the endpoint is broken or the token has expired, every trigger pays for one probe. Calling the endpoint requires the subscription's access token, which the program reads from an environment variable or from Claude Code's credential file; the previous episode said this contradicts "not touching the token". When the token expires the program does not refresh it, and I have to open Claude Code once so the official program renews it.

### Two: waiting is done with "the next trigger", not sleep

[![Why not sleep: under a scheduler, waiting is done with the next trigger](assets/posts/col-ai-3-timer/ink-trigger-not-sleep.en.svg)](assets/posts/col-ai-3-timer/ink-trigger-not-sleep.en.svg)

"Wait a little when the reset is under 15 minutes away" sounds like one `sleep`. But it runs under the Windows Task Scheduler, where I gave the task a 5-minute execution limit, and sleeping 15 minutes gets it killed. So waiting is done with the next trigger: "this trigger is handled" is written to disk before the probe fires, so a probe that crashes midway is not fired twice; if the verdict is "wait", the state is rolled back so the next trigger judges again; each time point gets a small extra window in the schedule, "repeat every 10 minutes for 30 minutes", and a catch-up run that finds the work done ends in under a second without calling any API. What this buys is not being killed; what it costs is that rollback, repeated triggers and save-first all have to agree.

### Three: the resumer, send on time, with take-over rules added after the incident

At the given time the resumer starts a separate non-interactive process and runs `claude --resume <id> --print "continue"` against the same session id. The time comes from a person: when Claude Code is blocked it says when the limit resets, and I paste that time in.

In the small hours of a day in mid-October, a "take over by force when the time comes" job cut an editor conversation in the middle of its work. The process that took over carried no permission parameters, got the headless default, and had every command outside the allowlist refused; after 55 seconds it exited with code 0 and was recorded as "sent". What grew out of that night:

- A take-over inherits the permission mode, model and effort from the last time a person interacted with that conversation; `bypassPermissions` is never inherited and is always lowered to `auto`.
- Only idle conversations opened by a person are taken over; busy ones are not killed, and neither are ones opened by a program.
- Success is judged from the result JSON (whether it errored, how many turns ran, how many kinds of command were denied), not from the exit code; "finished but blocked everywhere" is a result of its own.
- Before taking over, the working directory is saved as a git snapshot: a commit written through a temporary index, hung under a ref that `push` does not carry, leaving the working directory, the staging area and branches untouched, with the newest 20 kept.

A take-over is still killing a process. All I did was narrow down when killing is allowed and what is kept beforehand, to a point I can accept.

## How far it is verified

- 55 offline tests, all with a fake claude.
- Three months and more on a real machine, three breakages, each with a fix. First: the time came and nothing happened; the program was packaged without a console so exceptions had nowhere to go, the child process got no working directory (`--resume` in another directory cannot find the conversation), no stdin, and "sent" was recorded as soon as the process started; the fix watches for 60 seconds after sending, counts an instant exit as failure and shows the tail of the log. Second: the incident above that cut off a conversation. Third: two processes writing the schedule file at once, the later write replacing the earlier one, and a read at the instant the other side swapped the file being treated as empty and written back, wiping the whole thing; the fix is a cross-process file lock, atomic writes, read retries, and a corrupted file renamed and kept as evidence.

The most instructive one was the tool quietly stopping by itself. The probe has a per-call budget cap, originally US$0.02; early measurements put one probe at about US$0.00025, and I even shortened the prompt and squeezed the reply to one character, saving about a third. From mid-November the daily refresh failed on and off, from the end of the month it failed every time, and I fixed it only in early December.

The root cause: every call of the claude CLI carries the user's global CLAUDE.md and auto-memory, about fourteen thousand tokens on my machine, and the flag that turns this off works only with an API key; writing that bundle into the prompt cache alone costs about US$0.03, over the cap, so the CLI ended with "budget exceeded". Not one character of the prompt changed and the cost became about a hundred times higher; what changed was the environment (on a subscription this is a quota conversion, not money paid, but it fails the call all the same). The fix raised the cap to 0.10, added flags so the probe loads no skills and no MCP servers, put "possibly over the per-call cap" into the failure message, and locked these in with offline tests. The failure was reported, exit code 1, and nobody looked for two to three weeks.

Not verified: the complete flow at the real moment a quota runs out, which is on the manual test list; whether `--fork-session` actually gets around the lock; the scheduled task runs under the user's interactive sign-in, and by that setting I infer it does not fire when signed out, which I have not verified case by case.

## Costs and what is not done

- It cannot detect "the quota ran out" itself, and it cannot get the exact recovery time for this occurrence; a person supplies it.
- It sends one `continue` and ends when that run ends; if the quota is hit again, something is blocked, or a person has to decide, there is no next step.
- The schedule's data structure has a field called `after`, with a comment saying "reserved: run only after another job is done"; it is not implemented.
- It depends on an observed behaviour and an undocumented endpoint; the day that behaviour changes, the resetter is just a schedule that spends a little quota every day.
- Sending `continue` unattended relies on inheriting permissions and never inheriting bypass, with no sandbox; a job's content is hashed at creation and re-hashed at execution, which guards against "changed afterwards", not "who is allowed to schedule".
- Windows only.
- The GUI and the command-line version each have their own sequence of checks before sending; the design documents keep the old cost figure and the README version lags.

## Next

Everything added after the incident (permissions not left to defaults, success not read from exit codes, evidence kept before acting, two concepts not sharing one rule) is no longer a timer problem; the real need is to treat a piece of work, with its permissions, isolation, wrap-up and continuation, as one manageable unit, which is the [next episode](post:col-ai-4-mvp).
