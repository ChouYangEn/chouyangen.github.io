The first four episodes each covered one project. Lined up, they invite a tidy diagram: the SDK at the bottom, the sign-in packages beside it, the timer on top of those, and the harness at the very top, one toolchain. Half of that diagram is true.

This post separates the half that is true from the half that is not, lists what other people can pick up today and how much verification is still owed, and sets out the few practices this year left behind.

Background first, for anyone who has not read the first four. All five projects are mine, built within 2026, and their only user is me. [ntu_easy_llm](https://github.com/ChouYangEn/ntu_easy_llm) folds several LLM APIs into one and can switch source when a quota runs out; three sign-in packages, [ClaudeLogin](https://github.com/ChouYangEn/ClaudeLogin), ChatGPTLogin and GithubCopilotLogin, drive the already-signed-in official CLIs through subprocess so that a subscription can be used like an API; [ClaudeTimerResetter](https://github.com/ChouYangEn/ClaudeTimerResetter) picks a stuck conversation back up after the quota resets; [mvpPipelineStudy](https://github.com/ChouYangEn/mvpPipelineStudy) is a Claude Code harness experiment that deliberately did less. Most of the code was written by AI coding agents (52 of the SDK's 83 commits carry a co-author line, and nearly every commit in the other repositories does); my work was deciding what is not allowed, letting exceptions through one by one and by name, defining what counts as done, and reading the records afterwards.

## The problem

The series is written in the order the ideas appeared, but the five projects overlap in time:

| Date | What happened |
|:--|:--|
| 2026-01-07 | The SDK's first commit: wrap three SDKs, return a string |
| 06-20 | ClaudeLogin starts: driving the official `claude -p` |
| 08-26 | ClaudeTimerResetter starts: a 201-line probe |
| 10-15 | In the small hours the timer cuts off a conversation that was working; the same day, the first commit of mvpPipelineStudy |
| 11-09 | SDK 0.5 (hand-written HTTP, tool calls); the same day, mvp is repositioned as a "patch board" |
| 11-13 | The Codex and Copilot wrappers, started on the same day |
| 11-23 | SDK 0.6 (error kinds, fallback); the three sign-in packages aligned on one interface |
| 12-01 | The budget cap that had kept the timer out of service for two to three weeks is fixed |

[![The five projects overlap in time (2026)](assets/posts/col-ai-5-system/ink-year-timeline.en.svg)](assets/posts/col-ai-5-system/ink-year-timeline.en.svg)

That the two events of 10-15 fall on the same day is a fact in the git logs; I left no record saying "because of that incident I started a new project", so I will not write it that way. What can be said is that the things the timer gained after the incident (permissions not left to defaults, success not read from exit codes, evidence kept before acting) and the things mvp wrote as hard rules from day one are the same set. The question to answer is how these five connect, which to keep, and which to stop.

## What was mine to decide

| Approach | Benefit | Cost |
|:--|:--|:--|
| Gather them into one framework or monorepo | Less duplication, one install | The rules of different things are forced to be shared (the timer's usage gate is the precedent) |
| Keep them separate, connected only by narrow interfaces | Each piece can be replaced alone | Duplication: the three sign-in packages contain a passage identical line for line, and mvp rewrote what had been learned elsewhere |
| Stop investing in the parts that overlap with native features | No race that is already lost | Code already written becomes repair-only |

I took the second, and for mvp the third as well. Every time I merged the rules of two things I paid for it; the price of keeping them apart is duplication, and I accept that in exchange for being able to replace each piece alone.

Not mine to decide: in these six months Claude Code made session resume, scheduling, cloud sessions, sub-agents and workflows native features, which changed where mvp and the timer stand; the behaviour and terms of the vendors' CLIs and APIs are not in my hands either.

## What I did

### One: what is really connected

[![What is really connected (solid = code dependency) and what only inherited the problem (dashed)](assets/posts/col-ai-5-system/ink-dependency-map.en.svg)](assets/posts/col-ai-5-system/ink-dependency-map.en.svg)

At the level of code, the real dependencies are only these:

| Who | Uses whom | How |
|:--|:--|:--|
| ntu_easy_llm | The three sign-in packages | Optional extras; only their shared `ask()` (interface version `"1"`) is used, and a package that is not installed shows as "unavailable" in the catalogue |
| ntu_easy_llm | The SDK of the model gateway I host | Optional; keys and signatures stay in that side's profile file, and only the profile name is stored here |
| ClaudeTimerResetter | ClaudeLogin | The probe is sent through its `ask()` and the claude executable is located with it; the version is pinned and there are offline contract tests |
| SYNOX (an agent host) | ntu_easy_llm | The 0.5 agent API was written for it; I have no deployment record |

The connections share a shape: narrow. One function, one capability table, one set of exit codes, JSON of a fixed shape. The extras do not name a package but pin the full URL of a GitHub Release, so that nobody can register the same name on a public index first; the price is that it cannot be published to PyPI and a new version means changing the URL by hand.

### Two: what inherited the problems, not the code

mvp imports none of the above. That is its first rule: it may not import any other repository and must be complete by itself, because "less" is exactly what it is testing. Its relation to the earlier projects is that it inherited the problems:

- The timer's "a person fills in the time, and one `continue` is sent when it comes" became, in mvp, "resume once after the quota recovers", with the time read from a structured field in the stream events.
- The unimplemented `after` field in the timer's schema became mvp's linear pipeline and run-to-the-end.
- The timer's "never inherit bypass" became mvp's "no permission-skipping mode of any kind".
- The timer fights for one conversation by killing a process; mvp gives every run its own worktree and does not fight.

So the precise meaning of "one toolchain" is: the lower half, SDK, sign-in and timer, has real dependencies; the upper half, mvp, is a second implementation of the same lessons that deliberately shares no code.

### Three: the practices that stayed

Each has a concrete event from the first four episodes behind it:

- What a failure means is harder than what a success looks like: the SDK's hard part was telling two kinds of 429 apart, the timer's incident was an exit code of 0 with everything blocked by permissions, and mvp spent the most effort on "the reason for stopping needs a type".
- Where it is a guess, mark it: classification rules are marked "assumed" beside them (19 places in the SDK); anything that never ran against the real CLI says `verified_with_real_cli: False` in its capability table.
- Where the words are stronger than the mechanism, change the mechanism: the "read-only template" could write files, "approved" did not match, "sent" exited within a second, and each fix made the program really judge and block by default when the judgement itself breaks.
- The cost is in the environment: the probe's prompt did not change and its cost became a hundred times higher; in one mvp run my prompt was about 8K tokens and the project's instruction file about 70K, counted every turn. Measure the whole first, then optimise the few lines you wrote.
- If it can be computed, do not hand it to the model: fetching, merging back, removing a worktree and closing a ticket can all be computed before the button is pressed; mvp's six stalled runs were all stuck on wrap-up, and wrap-up is now always done by the program.
- Two concepts should not share one rule: the timer removed "check usage" from the resumer; mvp wrote it as "one concept may have only one answer".
- Acceptance comes in two lists: one a machine can verify and one a person must try by hand, so that "all tests pass" is not mistaken for "verified"; the second list is easily left sitting, see below.

## How far it is verified

What other people can use today, as it stands:

- ntu_easy_llm: MIT, wheels on GitHub Releases, not on PyPI; a getting-started guide for "someone who was only handed a .whl", a 12-step beginner tutorial, and a fake source that runs with no key and no network. 0.6 is a pre-release.
- The three sign-in packages: MIT, with beginner tutorials. The Claude one has run on my machine; the other two have not been verified against the real CLIs, and their capability tables say so.
- ClaudeTimerResetter: a Windows desktop program plus a command-line version whose every command prints JSON, with a skill description for agents to read. Windows only.
- mvpPipelineStudy: PolyForm Noncommercial licence, with CLI documentation and a Docker deployment guide; a single-user research tool in maintenance mode.

Not verified: the SDK's 0.6 adapters have only run against fake servers; the Codex and Copilot wrappers have never run against the real CLIs; the 10-item isolated-mode checklist is unticked; the complete flow at "the moment a quota really runs out" has not been verified by hand. This is the largest debt in the whole series, and all of it is the part I am supposed to do with my own hands. Both beginner walkthroughs (find someone who has never touched it and a clean computer, and follow the document) are still on the pending list too. The sample is all me, mostly on one Windows machine; for a number like mvp's 11%, I do not know what it would be with a different person or a different kind of project.

## Costs and what is not done

- The position on the usage endpoint: in one repository I wrote "does not touch the token", and in another I read the token to query usage; episode two covered it, and it is not resolved.
- Whether native features replace it: mvp already admits the overlapping parts are a lost race, and my guess is that the timer's resumer is on the same road; what should last are the parts that do not depend on a particular tool: error kinds, permission judgement, measurement.
- Duplication: the three sign-in packages contain a passage identical line for line, and mvp rewrote what other repositories had already learned.
- Documentation behind the code: the timer's README version lags and its design documents keep the old cost figure; one entry in the SDK's changelog has a date that does not match git.
- Which to build first if I started over, I do not know; what hindsight does show is that error kinds and "success is not read from the exit code" were each learned by three projects hitting them separately.
- The next step is finishing the verification that is owed, which matters more than writing something new; the lists are in each repository's `HumanTestList.md`.

## Closing

The series is ongoing. As each item under "not verified" gets done, I will come back and revise the episode it belongs to.
