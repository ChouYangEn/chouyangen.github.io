The disappointing part first: there is not one line of OAuth in these three packages. No PKCE, no device code, no code that refreshes a token, and not a single line that calls an HTTP endpoint at Anthropic, OpenAI or GitHub.

The title says "subscriptions as an API". What they actually do is use `subprocess` to run the official command-line tools already signed in on my own computer, wrapped as one `ask()`. This post is about why I took that route, how far it goes, and what has not been verified.

Background first. The SDK in the [previous episode](post:col-ai-1-sdk) folds several LLM providers into one package, with API keys, billed by usage, as the default source. This post is one family of its sources: three packages, [ClaudeLogin](https://github.com/ChouYangEn/ClaudeLogin) (package name `claude_subscription`), [ChatGPTLogin](https://github.com/ChouYangEn/ChatGPTLogin) and [GithubCopilotLogin](https://github.com/ChouYangEn/GithubCopilotLogin), each driving one vendor's official CLI: Claude Code, the Codex CLI, the Copilot CLI. The only user is me. Almost every commit in the three repositories carries an AI co-author line: AI coding agents did the implementation; where the lines are drawn, what is deliberately not done and what must be labelled "not verified" were my decisions.

## The problem

I already pay monthly for Claude, ChatGPT and Copilot. For light work such as tidying a short text or answering in one sentence, paying a second time through an API key felt wasteful. What made this possible is that the vendors each shipped a command-line tool that is installed locally, signed in with my account, and has a non-interactive mode.

The three packages do not line up in time. ClaudeLogin started in June 2026, has 56 commits and is a single file of 1,741 lines; the other two were started on the same day in November of that year, with 14 commits and a little over three hundred lines each; at the end of that month the three were aligned on one interface (`ask()`, error classes with the same names, a `CAPABILITIES` table) and plugged into the SDK as `remote/subscription/*` the same day.

## What was mine to decide

| Approach | What it gives | Cost |
|:--|:--|:--|
| Read the OAuth token the official CLI stores and call the API myself | Fastest, lightest, any parameter I like | My reading of Anthropic's terms at the time was "explicitly prohibited"; OpenAI's documentation treats that file as being as sensitive as a password |
| Implement an OAuth client of my own | No dependency on the official CLI | Amounts to impersonating the official client, and I would have to store and refresh tokens myself |
| Drive the official CLI's non-interactive mode | Authorisation stays with the vendor's program; I hold no credential | Slow (one process per call), limited to the flags the CLI offers, breaks when the output format changes |
| Use an API key | Least controversial | Pay per use |

I chose the third. The descriptions of terms above are my summary from reading documentation and press reports in 2026, not legal advice, and these policies changed more than once during the year; I did not re-check them clause by clause for this post, and the vendors' current terms are what counts.

Not mine to decide: which flags the CLI offers, what format it outputs and whether the prompt can travel through stdin are all set by the official CLI, and I can only choose within what it gives; how the credential is stored and refreshed is the vendor program's business. The fourth road has always been there (`auth="apikey"`).

## What I did

### One: the Claude wrapper, where the real substance is choosing the credential

[![Not one line of OAuth: my code only drives an already-signed-in official CLI](assets/posts/col-ai-2-login/ink-subprocess-boundary.en.svg)](assets/posts/col-ai-2-login/ink-subprocess-boundary.en.svg)

Which billing `claude -p` uses is decided by environment variables. If `ANTHROPIC_API_KEY` happens to be set, headless mode prefers it, so you believe you are on your subscription while paying per use. So the default, `auth="subscription"`, removes the API key from the child process environment, together with every variable that would redirect the request to another provider (Bedrock, Vertex, a custom base URL), and leaves only the one the subscription needs. That is the only place in the repository that touches a credential: adding and removing environment variables; the credential file is only checked with `.exists()`, never opened or parsed.

Every other default leans towards "cheap and hands-off": the model defaults to haiku, tools are off, the prompt goes through stdin rather than the command line, and a very short system prompt is supplied. Why tools are off is in the cost table under "How far it is verified" below.

### Two: isolated mode, where one missing flag means refusing to run

0.4.0 added `isolated=True`, meant to be a clean Claude Code: no user settings, no MCP servers, no slash commands, WebFetch disabled, a brand-new empty folder that is deleted afterwards, and an allowlist for environment variables.

Some of these flags exist only in newer CLI versions. I was not willing to bet on what an older version does with a flag it does not know, so before each call the wrapper reads `claude --help` and confirms that every flag it is about to use is declared; if any one is missing it raises an exception and never runs in a relaxed form. The other side: this is parsing another program's help text, which is fragile in itself; and the documentation states "this is not a sandbox", so claude still runs as me and can read my home directory, where the sign-in credential lives. Two rounds of review fixes the next day added more: redacted error messages, model names and system prompts may not start with `-` (so they cannot be taken for flags), and a timeout kills the whole process tree.

### Three: the other two, written from documentation, with differences larger than expected

ChatGPTLogin drives `codex exec --json`, GithubCopilotLogin drives `copilot -p … -s`. On the day they were written, neither codex nor copilot was installed on that machine. Flags and event formats were written from the official documentation and the tests use a fake runner; both capability tables contain the line `verified_with_real_cli: False`. Some parts are marked as guesses directly in the code comments: Codex's `-m` model flag is not on the documentation page I used, and "without pre-approval Copilot can only return text" is an inference from the documentation.

| | Claude | Codex | Copilot |
|:--|:--|:--|:--|
| How the prompt travels | stdin | stdin | Command line (30,000 character limit; over that is an error, not a truncation) |
| Can tools be switched off entirely | Yes (`--tools ""`) | No, only a read-only sandbox plus an empty folder | No approval flags are given, relying on it to refuse (inferred) |
| Output | JSON with cost and error status | JSONL events with token counts, no amount | Plain text, no usage |
| Kills the process tree on timeout | Yes | No | No, listed as untested |
| Run against the real CLI | Yes | No | No |

Codex is an agent with no "give it no tools at all" option, and inside a read-only sandbox it may still run read-only shell commands on its own, so the capability table says `tools: False` (I offer no tool interface), not "guaranteed to return text only". Copilot's prompt goes on the command line because stdin is ignored in `-p` mode, at the price that other processes on the same machine may see the prompt in the process list; for Codex I wrote "not visible to other processes" as the reason for using stdin, for Copilot that is not possible, and I did not spell out the difference in the documentation.

## How far it is verified

The Claude wrapper has run on my machine, and I measured its cost (single calls, haiku; my machine's numbers, not a reproducible benchmark):

| Scenario | Cost |
|:--|:--|
| Text in, text out | about US$0.0015 |
| Read tool on, one file read | US$0.013 |
| All tools on, no permission mode: the write is blocked | US$0.070 |
| With `acceptEdits`: the write succeeds | US$0.024 |
| Second turn of a resumed conversation | 8.5 times the first (every turn resends the full history) |

The failed call cost more than the successful one; with tools on, cost is 15 to 45 times plain text, which is why tools are off by default.

- Offline tests: 24 for Codex and 19 for Copilot, against a fake runner, all passing; the Claude wrapper has offline contract tests as well.
- When the quota runs out a dedicated error is raised, and on the Claude side it carries the reset time as the original text; the vendor only gives a clock time, so the "seconds to wait" field is currently always empty.

Not verified: everything about the Codex and Copilot wrappers (flags, event names, error strings, whether a timeout leaves processes behind); none of the 10 items on the real-machine checklist for Claude's isolated mode is ticked; performance is unmeasured, one process per call, positioned for low-frequency light work; the current state of each vendor's terms.

## Costs and what is not done

- All three packages decide "quota used up" and "sign-in expired" by matching regular expressions against error text, and any vendor rewording a message makes classification silently wrong; Claude's JSON output with an error status is the relatively structured one, the other two are pure guesses.
- This layer can promise little, so the SDK labels the three sources "chat only" and fails loudly when called with tools instead of ignoring them.
- A new version of the official CLI breaks it; Claude has two lines of defence, the flag probe and the contract tests, and the other two have no equivalent.
- All three READMEs carry the same statement: using a personal subscription to serve other people, resell or share is not recommended; the code does not technically block any use, but not being blocked does not mean the provider allows it. It is a statement in documentation, not something the code enforces.
- Whether this is compliant I cannot answer for the reader. The design position is: requests are always sent by the vendor's own program, I hold no credential, I do not serve others, and I keep the frequency low; for many users, each person bringing their own API key is the least controversial route.

There is also a contradiction of my own. In ClaudeLogin's documentation I wrote that extracting the subscription's OAuth token and calling the API yourself is explicitly prohibited, and that repository indeed does not do it; but ClaudeTimerResetter, the project of the next episode, has one file that reads `CLAUDE_CODE_OAUTH_TOKEN` or Claude Code's credential file, takes the access token, and sends a GET to a usage endpoint. That endpoint returns only the usage windows, does not go through a model and is not billed, and it is the same one Claude Code's own `/usage` command uses, but it is not a publicly documented API. "Read-only and no model involved" is a technical description, not the same as permitted by the terms; in no repository did I write down why I believe this falls inside the line, so by my own standard it is unresolved.

## Next

When the subscription quota runs out an error is raised, and then a person can only wait. How long, and how a stuck conversation can pick itself back up, is the [next episode](post:col-ai-3-timer).
