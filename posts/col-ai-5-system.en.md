The first four episodes each covered one project. Lined up, they invite a tidy diagram: the SDK at the bottom, the sign-in packages beside it, the timer on top of those, and the harness at the very top. One toolchain.

Half of that diagram is true. This episode separates the half that is true from the half that is not, then sets out the practices this year left behind and the questions that are still open.

## Time was not a straight line

The series is written in "the order the ideas appeared", but the five projects overlap in time:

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
| 12-04 | GitHub account renamed: the SDK, the three sign-in packages and the timer replace their hard-coded URLs on the same day and each gains a regression test |

That the two events of 10-15 fall on the same day is a fact in the git logs. I left no record saying "because of that incident I started a new project", so I will not write it that way. What can be said is that the things the timer gained after the incident (permissions not left to defaults, success not read from exit codes, evidence kept before acting) and the things mvp wrote as hard rules from day one are the same set.

[![The five projects overlap in time (2026)](assets/posts/col-ai-5-system/ink-year-timeline.en.svg)](assets/posts/col-ai-5-system/ink-year-timeline.en.svg)

## What is really connected

At the level of code, the real dependencies are only these:

| Who | Uses whom | How |
|:--|:--|:--|
| [ntu_easy_llm](https://github.com/ChouYangEn/ntu_easy_llm) | The three sign-in packages | Optional extras; only their shared `ask()` (interface version `"1"`) is used, and a package that is not installed shows as "unavailable" in the catalogue |
| ntu_easy_llm | The SDK of the model gateway I host | Optional; keys and signatures stay in that side's profile file, and only the profile name is stored here |
| [ClaudeTimerResetter](https://github.com/ChouYangEn/ClaudeTimerResetter) | [ClaudeLogin](https://github.com/ChouYangEn/ClaudeLogin) | The probe is sent through its `ask()` and the claude executable is located with it; the version is pinned and there are offline contract tests |
| SYNOX (an agent host) | ntu_easy_llm | The 0.5 agent API was written for it; I have no deployment record proving it runs that way in service |

The connections share a shape: **narrow**. One function, one capability table, one set of exit codes, JSON of a fixed shape. The extras do not name a package but pin the full URL of a GitHub Release, so that nobody can register the same name on a public index first; the price is that it cannot be published to PyPI and a new version means changing the URL by hand.

## What only looks connected

[mvpPipelineStudy](https://github.com/ChouYangEn/mvpPipelineStudy) imports none of the above. That is not an oversight but its first rule: it may not import any other repository and must be complete by itself, because "less" is exactly what it is testing.

Its relation to the earlier projects is that it **inherited the problems, not the code**:

- The timer's "a person fills in the time, and one `continue` is sent when it comes" became, in mvp, "resume once after the quota recovers", with the time read from a structured field in the stream events.
- The unimplemented `after` field in the timer's schema became mvp's linear pipeline and run-to-the-end.
- The timer's "never inherit bypass" became mvp's "no permission-skipping mode of any kind".
- The timer fights for one conversation by killing a process; mvp gives every run its own worktree and does not fight.

So the precise meaning of "one toolchain" is: the lower half (SDK, sign-in, timer) has real dependencies; the upper half (mvp) is a second implementation of the same lessons that deliberately shares no code.

[![What is really connected (solid = code dependency) and what only inherited the problem (dashed)](assets/posts/col-ai-5-system/ink-dependency-map.en.svg)](assets/posts/col-ai-5-system/ink-dependency-map.en.svg)

## What other people can use today

As it stands:

- **ntu_easy_llm**: MIT. Wheels are on GitHub Releases, not on PyPI. There is a getting-started guide for "someone who was only handed a .whl", a 12-step beginner tutorial, and a fake source that runs with no key and no network. But 0.6 is a pre-release and the real-service checklist is unticked.
- **The three sign-in packages**: MIT, with beginner tutorials. The Claude one has run on my machine; the other two have not been verified against the real CLIs, and their capability tables say so. The usage statement says that using a personal subscription to serve other people is not recommended.
- **ClaudeTimerResetter**: a Windows desktop program plus a command-line version whose every command prints JSON, with a skill description for agents to read. Windows only.
- **mvpPipelineStudy**: PolyForm Noncommercial licence. It has CLI documentation and a Docker deployment guide, but it is a single-user research tool, now in maintenance mode.

Between "others can use it" and "others can use it smoothly" there is still a gap. Both beginner walkthroughs (find someone who has never touched it and a clean computer, and follow the document) are still on the pending list.

## The practices this year left behind

Each one has a concrete event from the first four episodes behind it.

**1. What a failure means is harder than what a success looks like.** In the end the SDK's hard part was not unifying the return format but telling two kinds of 429 apart. The timer's incident was an exit code of 0 with everything blocked by permissions. What cost mvp the most effort was "the reason for stopping needs a type". Three projects ran into the same wall.

**2. Where it is a guess, mark it.** Error classification matches text and fails when a vendor rewords a message, so the rules are marked "assumed" beside them (19 places in the SDK). If it never ran against the real CLI, the capability table says `verified_with_real_cli: False`. This does not make the code more correct, but it tells the next person (or the next agent) what not to trust.

**3. Where the words are stronger than the mechanism, change the mechanism.** The "read-only template" could write files. "Approved" did not actually match. "Sent" actually exited within a second. The fix was the same each time: do not change the wording; make the program really judge, and make it block by default when the judgement itself breaks. Isolated mode refusing to run with one flag missing is the same idea.

**4. The cost is in the environment.** Without one character of the probe's prompt changing, its cost became a hundred times higher, because every call carries fourteen thousand tokens of global settings. In one mvp run my prompt was about 8K tokens and the project's own instruction file about 70K, counted every turn. Measure the whole first, then optimise the few lines you wrote.

**5. If it can be computed, do not hand it to the model.** Fetching, merging back, removing a worktree, closing a ticket: the conditions can all be computed before the button is pressed. If it can be computed it should not cost money, and the model should get no chance to answer wrongly. Of mvp's six stalled runs, not one was stuck on the work; all were stuck on the wrap-up, and wrap-up is now always done by the program.

**6. Two concepts should not share one rule.** The timer removed "check usage" from the resumer because that rule belongs only to the resetter. mvp wrote it as "one concept may have only one answer". The converse holds too: when the same concept is computed separately in three places, buttons appear that cannot be pressed.

**7. Acceptance comes in two lists.** The SDK, the three sign-in packages and the timer each have one list a machine can verify and one list a person must try by hand. Keeping them apart means "all tests pass" is not mistaken for "verified". The drawback is that the second list is easily left sitting, which is where I have done badly; see below.

**8. AI writes the code; a person is responsible for the lines.** Most commits in these repositories carry an AI co-author line: 52 of 83 in the SDK, nearly every one in the others, and the same for mvp's twelve hundred and more. My work is deciding what is not allowed, letting exceptions through one by one and by name, defining what counts as done, and reading the records afterwards. Most of the sentences in the first four episodes that say "I decided" are vetoes or restrictions, not code.

## Still open

- **Real-service verification.** The SDK's 0.6 adapters have only run against fake servers; the Codex and Copilot wrappers have never run against the real CLIs; the 10-item isolated-mode checklist is unticked; the complete flow at "the moment a quota really runs out" has not been verified by hand. This is the largest debt in the whole series, and all of it is the part I am supposed to do with my own hands.
- **The position on the usage endpoint.** In one repository I wrote "does not touch credentials", and in another I read a credential to query usage. Episode two covered it; it is listed again here because it is not resolved.
- **Whether native features replace it.** mvp already admits that the parts overlapping with Claude Code's native features are a lost race. My guess is that the timer's resumer is on the same road. What should last are the parts that do not depend on a particular tool: error kinds, permission judgement, measurement.
- **The sample.** All of it comes from one person, mostly on one Windows machine. For a number like mvp's 11%, I do not know what it would be with a different person or a different kind of project.
- **Documentation behind the code.** The timer's README version lags and its design documents keep the old cost figure; one entry in the SDK's changelog has a date that does not match git. Small things, but exactly the kind I ask others not to do.

## What a senior engineer would ask

**Why not gather it all into a monorepo or a framework?**
Because every time I merged the rules of two things I paid for it (the timer's usage gate is the clearest case). The price of keeping them apart is duplication: the three sign-in packages contain a passage that is identical line for line, and mvp rewrote things other repositories had already learned. I accept that duplication in exchange for being able to replace each piece alone. It is a trade-off, not a verdict.

**Does anyone use these?**
One person: me. That is a fact, and it is the premise of every number in this series.

**If you started over, which would you build first?**
I do not know, and I would rather not invent a neat answer. What hindsight does show is that error kinds and "success is not read from the exit code" were each learned by three projects hitting them separately.

**What is next?**
Finishing the verification that is owed matters more than writing something new. The lists are in these repositories' `HumanTestList.md` files.

## Closing

What this series wants to leave behind is not five tools but an order of working: write the problem down, pick the dumbest approach, wait for it to break, record what broke exactly as it was, and only then decide whether to add anything.

At this point the series is ongoing, not finished. As each item under "Still open" gets done, I will come back and revise the episode it belongs to.
