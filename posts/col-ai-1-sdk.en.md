HTTP 429 means two different things. One is "you are going too fast": wait a few seconds and send again. The other is "this month's quota is gone": no amount of waiting helps, and it is time to use another provider. Both come back with the same status code.

This post is about how I folded three LLM APIs into one Python package, and why the part that took the most effort in the end was telling failures apart.

Background first. [ntu_easy_llm](https://github.com/ChouYangEn/ntu_easy_llm) is my own package, used by me and by two other programs of mine, one of them SYNOX (an agent host that runs on your own computer). It started in January 2026; at the time of writing it has 83 commits, versions 0.1.0 through 0.6.0a5, still a pre-release. 52 of those commits end with an AI co-author line: much of the code was written by AI coding agents, while when to change approach, what the interface looks like, what not to do and how to accept it were mine.

## The problem

At the start the problem was small: the official SDKs for ChatGPT, Gemini and Claude all wanted to be called differently. Role names differ (OpenAI says `assistant`, Gemini says `model`); the system prompt goes in different places, and Anthropic insists on `max_tokens`; the text of the reply lives in a different field each time. On day one I wrapped this as functions like `ask_chatgpt(prompt) -> str`, and within half a year added web search, multi-turn sessions, batch calls and encrypted key storage. The return value was always a string.

In November of the same year I wanted SYNOX to use it as its LLM layer and wrote the requirements down as an inventory: an agent loop needs multi-turn messages, tool calls, token usage, a configurable `base_url` and error types that can be tested, and the old API had none of them. The sources had multiplied too: LM Studio or Ollama on the local machine, API keys, a company gateway, a model gateway I host myself, the official CLIs already signed in. To get "when a quota runs out, move to the next source", the program first has to know whether this failure is worth switching for, which brings back the 429 from the opening.

## What was mine to decide

Three roads were available:

| Approach | Benefit | Cost |
|:--|:--|:--|
| Keep wrapping the official SDKs and add tool calling | Least work; new SDK features arrive for free | Compatible endpoints only promise the `/chat/completions` JSON shape; importing loads three SDKs; tests have to mock someone else's SDK |
| Speak HTTP directly, with the Chat Completions shape as the common format | One code path covers every compatible endpoint; tests can inject a fake HTTP layer | SSE, accumulating tool-call fragments and every provider's error bodies become mine to maintain; no connection pool, no built-in retries |
| Use OpenAI's Responses API as the common format | Newest features | Only OpenAI speaks it |

I took the second. The reasons I wrote down are three: compatible endpoints only promise that JSON shape, I did not want an import to load three SDKs, and tests had to be injectable. I kept no record of a comparison with LiteLLM, LangChain or similar packages, so I cannot claim this is better; if all your sources are standard API keys, an existing package is probably the better deal.

Not mine to decide this time: company gateways and Ollama-style compatible endpoints only promise the `/chat/completions` shape, a condition set upstream; the requirements list came from SYNOX downstream; the old public functions do not change by one character, a promise to downstream I had made earlier and only kept here. The provider order, and whether dropping from a paid remote model to a local one is acceptable for privacy, the library does not judge; that is the user's configuration.

## What I did

### One: speak HTTP directly, with the differences in two converters

`agent.chat`, added in 0.5, uses only `urllib` from the standard library: OpenAI, Gemini and local servers share one `/chat/completions` path, and Anthropic uses its native `/v1/messages`. The provider differences are absorbed by two converter functions: Anthropic requires consecutive tool results to be merged into a single user message; OpenAI's tool arguments are a JSON string while Ollama's native format uses an object; Ollama's tool calls come back without an id, so one has to be made up; the length limit is `max_completion_tokens` at OpenAI and `max_tokens` at other compatible endpoints. Each one, if missed, is a bug that "works today and breaks some other day".

### Two: classify the error first; failover looks only at the kind

[![Failover keys on the kind of error, never on the status code](assets/posts/col-ai-1-sdk/ink-error-router.en.svg)](assets/posts/col-ai-1-sdk/ink-error-router.en.svg)

The first thing built in 0.6 was the error type `ErrorKind`, 16 kinds: quota exhausted, invalid key, rate limited, overloaded, context too long, model not found, tools unsupported and so on. Classification runs in two layers: provider-specific rules first, generic rules when those have no answer. Failover (moving to the next source after a failure) looks only at the kind, never at the status code.

The router's rules are deliberately conservative. It is off by default; off means the first source only, and errors are raised unchanged. When on, only three situations cause a switch by default: quota exhausted, invalid key, and a 429 that still fails after retries; a server 500, a bad request or a timeout does not switch. A 429 is retried first: 2 times by default, honouring `Retry-After`, otherwise 1, 2, 4 seconds; if the server asks for more than 30 seconds the retries count as used up. `trust` (an encryption or server-pinning check failed) is never allowed to trigger failover, and a test guards this. From the outside the router looks like a single source, so the layer above need not know whether failover exists.

Two smaller designs. Capabilities are three-valued: `tools` can be yes, no or unknown, because whether a local server supports tools depends on which model is loaded at the time. A config file may not contain a key itself: fields named like `api_key` or `token` are rejected outright, values that look like keys (`sk-…`, a PEM private key) are rejected too, and the error message names the field path without echoing the value.

### Three: three generations of API in one repository

[![Three generations of API stacked in one repo (0.1 → 0.6)](assets/posts/col-ai-1-sdk/ink-three-generations.en.svg)](assets/posts/col-ai-1-sdk/ink-three-generations.en.svg)

| Generation | Entry point | Transport | Returns | Versions |
|:--|:--|:--|:--|:--|
| First | `ask_chatgpt` and friends, `ask_many`, `LLMSession` | Official SDKs | A string | 0.1–0.4 |
| Second | `agent.chat` | HTTP, written by hand | Text, tool calls, usage | 0.5 |
| Third | Config file → adapter / router, CLI | Adapters sharing the second generation's converters | The same, plus finish reason and warnings | 0.6 |

Not one character of the old public functions changed, and the price is that the three generations are not equal in what they can do: web search, compressing old turns into a summary, and batch calls with a cache exist only in the first generation; on the new path Gemini goes through the compatible endpoint, so anything only the native API offers is gone. Anthropic's `max_tokens` has two defaults (1024 in the second generation, 4096 in the third), a fossil of how it grew.

## How far it is verified

- 16 test files. While writing this I re-ran them in a clean environment with no provider SDK installed: 363 passed, 6 skipped, 12 failed, 2 errored, and every failure was a first-generation test that needs the old SDKs. One test exists just to lock "importing loads no SDK".
- The fake HTTP used in tests makes any outbound connection fail: a test that reaches the network by accident goes red instead of passing silently.
- The package ships a scripted fake source (`local/fake`) so downstream projects can write their own tests with no key and no network.
- Acceptance is split into two lists: `VerifyList.json` for what a machine can verify, and `HumanTestList.md` for what a person has to try by hand.
- The only run with real keys on record is the first generation (0.3.0) in June of the same year: ChatGPT and Anthropic passed, and Gemini failed across the board that day because its key had been deleted.
- The first generation has run in production: another program of mine calls `ask()`. The second was written for SYNOX, but I have no deployment record.

Not verified: none of the items in `HumanTestList.md` is ticked. LM Studio, Ollama, real keys for the three providers, deliberately wrong keys, actually exhausting a quota, actually hitting a 429: all pending. The 0.6 HTTP adapters have only ever run against fake servers, and 19 places in the per-provider classification rules are marked "assumed" in my own comments. So the correct statement is "adapters and offline tests exist for these providers' protocols; the real-service checklist is unfinished", and that is also why the version stays at a5.

## Costs and what is not done

- Classification matches words inside error bodies, and fails when a provider rewords a message; every Gemini 429 says "exceeded your current quota", and telling a daily quota from a momentary rate limit takes another field, which is assumed as well.
- After a new release of the upstream model gateway, a disabled key came back with an error code that fell into "bad request" and would never trigger failover; fixed only in 0.6.0a4.
- A stream that fails halfway and then switches source may hand the caller half an answer from one provider plus a full one from the next; no guard, no test.
- Switching is not idempotent; it sends the same conversation again. Timeouts are not a trigger by default so nothing is resent, but that is a default holding the line.
- No jitter; cooldown lives in memory only, is cleared on restart and is not shared between processes; no performance measurement at all.
- The first generation's "encrypted key" is obfuscation grade: the SHA-256 of a passphrase as the key, a fixed IV, no authentication tag, so an offline dictionary attack is not stopped.
- Not built: structured output, cost conversion (only token counts), an async API on the new path, a connection pool, CI. The frozen interface is a written promise, and behaviour still changed between a1 and a5.

## Next

The config file has a family of sources called `remote/subscription/*`: no API key, just the subscription I already pay for, and text in and text out only. Where it came from and where its lines are drawn is the [next episode](post:col-ai-2-login).
