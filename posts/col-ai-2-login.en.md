The disappointing part first: there is not one line of OAuth in these three packages. No PKCE, no device code, no code that refreshes a credential, and not a single line that calls an HTTP endpoint at Anthropic, OpenAI or GitHub.

The title says "subscriptions as an API". What they actually do is something else: **use `subprocess` to run the official command-line tools that are already signed in on my own computer**, wrapped as one `ask()`. The credential is kept and refreshed by the vendor's program, and my code never touches it.

This episode has three things to make clear: why I took the less glamorous route, how far it really goes, and one contradiction of my own.

## The problem: keys cost extra, and the subscription is already paid

The SDK in the [previous episode](post:col-ai-1-sdk) defaults to API keys, billed by usage. But I already pay monthly for Claude, ChatGPT and Copilot. For light work such as tidying a short text or answering in one sentence, paying a second time felt wasteful.

What made this possible is that the vendors each shipped a local command-line tool: Claude Code, the Codex CLI, the Copilot CLI. They are installed on my machine, signed in with my account, and each has a non-interactive mode.

The three packages do not line up neatly in time, so here it is as it happened:

- [ClaudeLogin](https://github.com/ChouYangEn/ClaudeLogin) (package name `claude_subscription`) started on 2026-06-20, has 56 commits and is at 0.5.1. It is the oldest and the thickest: a single file of 1,741 lines.
- [ChatGPTLogin](https://github.com/ChouYangEn/ChatGPTLogin) and [GithubCopilotLogin](https://github.com/ChouYangEn/GithubCopilotLogin) were started on the same day (2026-11-13), with 14 commits and a little over three hundred lines each. Their whole history is three weeks.
- On 2026-11-23 the three were aligned on one interface (`ask()`, error classes with the same names, a `CAPABILITIES` table), and on the same day they were plugged into the SDK as `remote/subscription/*`.

Almost every commit in the three repositories carries an AI co-author line: AI coding agents did the implementation; where the lines are drawn, what is deliberately not done and what must be labelled "not verified" were my decisions.

## The approaches compared

| Approach | What it gives | Why not, or what it costs |
|:--|:--|:--|
| Read the OAuth credential the official CLI stores and call the API myself | Fastest, lightest, any parameter I like | My reading of Anthropic's terms at the time was "explicitly prohibited"; OpenAI's documentation treats that file as being as sensitive as a login secret, neither permitting nor plainly forbidding its use this way |
| Implement an OAuth client of my own and sign in | No dependency on the official CLI | It amounts to impersonating the official client, and I would have to store and refresh credentials myself. Not done, not planned |
| Drive the official CLI's non-interactive mode | Authorisation stays with the vendor's program; I hold no credential | Slow (one process per call), limited to the flags the CLI offers, and it breaks when the output format changes |
| Simply use an API key | Least controversial | Pay per use. This route has always been there: `auth="apikey"` |

I chose the third. To be clear: the descriptions of terms above are my **summary** from reading documentation and press reports in 2026, not legal advice, and these policies changed more than once during the year. I did not re-check them clause by clause for this article; the vendors' current terms are what counts.

## The Claude wrapper: the real substance is choosing the credential

Which billing `claude -p` uses is decided by environment variables. If `ANTHROPIC_API_KEY` happens to be set, headless mode prefers it, so you believe you are on your subscription while paying per use.

So the default, `auth="subscription"`, **removes** the API key from the child process environment, together with every variable that would redirect the request to another provider (Bedrock, Vertex, a custom base URL), and leaves only the one the subscription needs. That is the only place in the repository that "touches" a credential: adding and removing environment variables. The credential file is only checked with `.exists()`; it is never opened or parsed.

Every other default leans towards "cheap and hands-off": the model defaults to haiku, tools are off, the prompt goes through stdin rather than the command line, and a very short system prompt is supplied.

Why tools are off by default is something I measured on my own machine (single calls, haiku; these are my machine's numbers, not a reproducible benchmark):

| Scenario | Cost |
|:--|:--|
| Text in, text out | about US$0.0015 |
| Read tool on, one file read | US$0.013 |
| All tools on, no permission mode: the write is **blocked** | US$0.070 |
| With `acceptEdits`: the write succeeds | US$0.024 |
| Second turn of a resumed conversation | 8.5 times the first (every turn resends the full history) |

The failed call cost more than the successful one. That number comes back in episodes three and four.

[![Not one line of OAuth: my code only drives an already-logged-in official CLI](assets/posts/col-ai-2-login/ink-subprocess-boundary.en.svg)](assets/posts/col-ai-2-login/ink-subprocess-boundary.en.svg)

## Isolated mode: one missing flag and it refuses to run

0.4.0 (2026-11-18) added `isolated=True`, meant to be "a clean Claude Code": no user settings, no MCP servers, no slash commands, WebFetch disabled, a brand-new empty folder that is deleted afterwards, and an allowlist for environment variables.

There is one decision here I think was right. Some of these flags exist only in newer CLI versions. I was not willing to bet on what an older version does with a flag it does not know, so before each call the wrapper reads `claude --help` and confirms that every flag it is about to use is actually declared. **If any one is missing it raises an exception and never runs in a relaxed form.**

The other side must be said too: this is parsing another program's help text, which is fragile in itself. And the documentation states "**this is not a sandbox**": claude still runs as me and can read my home directory, which is where the sign-in credential lives. The real-machine checklist has 10 items, and none is ticked yet.

The next day (11-19) brought two rounds of review fixes (the commit message calls it a "two-judge review"): redacted error messages, stricter flag checks, model names and system prompts may not start with `-` (so they cannot be taken for flags), and a timeout kills the whole process tree.

## The other two: written from documentation, never run against the real CLI

This is where the episode most needs to be honest.

**ChatGPTLogin** drives `codex exec --json`; **GithubCopilotLogin** drives `copilot -p … -s`. On the day they were written, neither codex nor copilot was installed on that machine. Flags and event formats were written from the official documentation, and the tests use a fake runner. Both capability tables contain the line `verified_with_real_cli: False`, so that any program (or person) reading it knows.

They are therefore "implemented from documentation, with offline tests passing (24 and 19)", not "shown to work". Some parts are marked as guesses directly in the code comments: Codex's `-m` model flag is not on the documentation page I used, and "without pre-approval Copilot can only return text" is an inference from the documentation.

Side by side, the three differ more than I expected:

| | Claude | Codex | Copilot |
|:--|:--|:--|:--|
| How the prompt travels | stdin | stdin | **Command line** (30,000 character limit; over that is an error, not a truncation) |
| Can tools be switched off entirely | Yes (`--tools ""`) | **No**, only a read-only sandbox plus an empty folder | No approval flags are given, relying on it to refuse (inferred) |
| Output | JSON with cost and error status | JSONL events with token counts, no amount | Plain text, no usage at all |
| Kills the process tree on timeout | Yes | No | No, listed as untested |
| Run against the real CLI | Yes | No | No |

The Codex column deserves a second look: it is an agent, and there is no "give it no tools at all" option. Inside a read-only sandbox it may still decide to run read-only shell commands. So the capability table says `tools: False` (I offer no tool interface), not "guaranteed to return text only".

Copilot's prompt goes on the command line because stdin is ignored in `-p` mode. That means other processes on the same machine may be able to see the prompt in the process list. For Codex I explicitly wrote "not visible to other processes" as the reason for using stdin; for Copilot that is not possible, and I did not spell out the difference in the documentation. That needs fixing.

## The shared weakness: errors are guessed from words

All three packages decide "quota used up" and "sign-in expired" by matching regular expressions against error text: "usage limit", "rate limit", "run `claude login`" and the like. Claude is the relatively structured one because its JSON output carries an API error status; the other two are pure guesses, about messages I have never seen with my own eyes.

If any vendor rewords a message, classification silently goes wrong. The SDK from the previous episode labels these three sources "chat only" and fails loudly when called with tools instead of ignoring them, partly because this layer can promise so little.

## A contradiction of my own

In ClaudeLogin's documentation I wrote that extracting the subscription's OAuth credential and calling Anthropic's API yourself is explicitly prohibited. That repository indeed does not do it.

But in ClaudeTimerResetter, the project of the next episode, one file does something very close: it reads `CLAUDE_CODE_OAUTH_TOKEN` or Claude Code's credential file, takes the access token, and uses it for an HTTP GET to a usage endpoint.

The facts are these: that endpoint returns only the usage windows (percentage used, reset time); it does not go through a model, makes no inference request and is not billed; it is the same endpoint Claude Code's own `/usage` command uses; and it is not a publicly documented API, which I did write in the design document.

But "read-only and no model involved" is a technical description. **It is not the same as permitted by the terms.** In no repository did I write down why I believe this falls inside the line, so by my own standard this is a place where I said one thing, did something adjacent elsewhere, and did not account for it. Until I either write the position down or change it to go through the official CLI only, I can only list it honestly as unresolved rather than find a reasonable-sounding story for it.

## The four-point usage statement

All three READMEs carry the same statement: using a personal subscription to serve other people, resell or share is not recommended; check the terms yourself; the project only provides a technical interface; the code does not technically block any use, but **not being blocked does not mean the provider allows it**. It is a statement in documentation, not something the code enforces. Its counterpart in the SDK is a "for the owner's own use" label in the source catalogue.

## What a senior engineer would ask

**So is this compliant or not?**
I cannot answer that for you. What I can state is the design position: requests are always sent by the vendor's own program, I hold no credential, I do not serve others, and I keep the frequency low. The line differs per vendor and it moves. For a product, or for many users, each person bringing their own API key is the least controversial way, and the code has always kept that route.

**Does it not break the moment the official CLI changes?**
It does. The Claude wrapper has two lines of defence: the flag probe in isolated mode (missing means refuse) and offline contract tests. The other two have no equivalent defence, and have not even had their first run against the real CLI.

**One process per call: what about performance?**
Slow, and unmeasured. It is positioned for low-frequency, light work. With tools on, cost is 15 to 45 times that of plain text (again, my machine's numbers), so high-frequency or bulk work should not take this route.

**What happens when the subscription quota runs out?**
A dedicated error is raised, and on the Claude side it carries the reset time as the **original text** (the vendor only gives a clock time, so the "seconds to wait" field is currently always empty). And then? Then comes the [next episode](post:col-ai-3-timer).

**Can it be used to serve other people?**
I do not recommend it, and the statement says so. Technically nothing stops it, which is exactly why it has to be said.

## Not yet verified

- Everything about the Codex and Copilot wrappers: flags, event names, error strings, whether a timeout leaves processes behind.
- The 10-item real-machine checklist for Claude's isolated mode.
- The current state of each vendor's terms. Everything cited here is a summary from 2026.
- The position on the usage endpoint described above.
