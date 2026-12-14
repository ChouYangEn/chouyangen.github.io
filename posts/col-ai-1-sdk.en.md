HTTP 429 means two different things. One is "you are going too fast, slow down": wait a few seconds and send again. The other is "this month's quota is gone": no amount of waiting helps, and it is time to use another provider. Both come back with exactly the same status code.

It took me eleven months to arrive at that sentence. At the start I thought the job was only "write three call styles once instead of three times".

This is the first episode of the series. The project is [ntu_easy_llm](https://github.com/ChouYangEn/ntu_easy_llm), a Python package: first commit on 2026-01-07, last one at the time of writing on 2026-12-04, 83 commits, versions 0.1.0 through 0.6.0a5 (still a pre-release). 52 of those commits end with an AI co-author line: much of the code was implemented by AI coding agents, while I own the architecture, the trade-offs and the acceptance. Every decision below can be traced to a document or a file in the repository.

## The beginning: three SDKs, three dialects

In January 2026 the problem was small. The official SDKs for ChatGPT, Gemini and Claude all wanted to be called differently:

- Role names differ. OpenAI says `assistant`, Gemini says `model`.
- The system prompt goes in different places. Anthropic wants it at the top level and insists on `max_tokens`.
- The text of the reply lives in a different field each time.

On day one (01-07) I wrapped this as `ask_chatgpt(prompt) -> str` and `ask_gemini(prompt) -> str`, from nothing to a buildable wheel. Claude joined at the end of the month. Over the next half year came web search, multi-turn sessions, batch calls and encrypted key storage. Up to this point it was an "SDK wrapper", and the return value was always a string.

## The turn: downstream wanted a protocol, not an SDK

In November I wanted SYNOX (another project of mine, an agent host that lives on your own computer) to use it as its LLM layer. I wrote the requirements down as an inventory (`docs/AGENT_NOTES-2026-11-10.md`) and it did not look good: an agent loop needs multi-turn messages, tool calls, token usage, a configurable `base_url` and error types that can be tested. The old API had none of them. The one program actually using it at the time flattened its conversation into a single prompt and passed that to `ask()`.

There were three ways forward.

| Approach | Benefit | Cost |
|:--|:--|:--|
| Keep wrapping the official SDKs and add tool calling | Least work; new SDK features arrive for free | Company gateways and servers like Ollama only promise the `/chat/completions` JSON shape; importing the package loads three SDKs; tests have to mock someone else's SDK |
| Speak HTTP directly, with the Chat Completions shape as the common format | One code path covers every compatible endpoint; tests can inject a fake HTTP layer | SSE, accumulating tool-call fragments and every provider's error bodies become mine to maintain; no connection pool, none of the SDKs' built-in retries |
| Use OpenAI's Responses API as the common format | Newest features (built-in search and so on) | Only OpenAI speaks it; Gemini, Ollama and gateways do not |

I took the second. `agent.chat`, added in 0.5 (2026-11-09), uses only `urllib` from the standard library: OpenAI, Gemini and local servers share one `/chat/completions` path, and Anthropic uses its native `/v1/messages`.

One thing has to be said plainly about this choice: I kept no record of a comparison with LiteLLM, LangChain or similar packages, so I cannot claim this is better. The reasons I wrote down are three: compatible endpoints only promise that JSON shape, I did not want an import to load three SDKs, and tests had to be injectable.

The heart of the translation is two converter functions that absorb the differences:

- Anthropic requires consecutive tool results to be merged into a single user message.
- OpenAI's tool arguments are a JSON **string**; Ollama's native format uses an object.
- Ollama's tool calls come back without an id, so one has to be made up.
- OpenAI's length limit is `max_completion_tokens`; other compatible endpoints call it `max_tokens`.

None of these is hard. Each one, if missed, is a bug that "works today and breaks some other day".

## The hard part is what a failure means

With the formats unified I thought I was done. Then 0.6 was meant to support "one config file lists every source, and when a quota runs out it moves to the next one": LM Studio or Ollama on the local machine, API keys, a company gateway, a model gateway I host myself, and the official CLIs already signed in on my own computer (the subject of the next episode).

To switch sources automatically, the program has to know **whether this failure is worth switching for**. Which brings back the 429 from the opening.

So the first thing built in 0.6 (2026-11-23) was not the router but the error types: `ErrorKind` has 16 kinds, such as quota exhausted, invalid key, rate limited, overloaded, context too long, model not found and tools unsupported. Classification runs in two layers: provider-specific rules first, generic rules when those have no answer. Fallback looks only at the kind, never at the status code.

I wrote the router's rules to be deliberately conservative:

- It is **off** by default. Off means the first source only, and errors are raised unchanged.
- When on, only three situations cause a switch by default: quota exhausted, invalid key, and a 429 that still fails after retries. A server 500, a bad request or a timeout does **not** switch; it is raised as is.
- A 429 is retried first (2 times by default, honouring `Retry-After`, otherwise 1, 2, 4 seconds). If the server asks for more than 30 seconds, the router does not wait and treats the retries as used up.
- One kind is **never** allowed to trigger fallback: `trust` (an encryption or server-pinning check failed). A security event must not be quietly bypassed by "try the next one". A test guards this.
- The library ships no default provider order and does not judge whether dropping from a paid remote model to a local one is acceptable for privacy. The order is the user's configuration.

From the outside the router looks exactly like a single source, so the layer above does not need to know whether fallback exists.

Two smaller designs I think were worth it:

- **Capabilities are three-valued, not boolean.** `tools` can be "yes", "no" or "unknown". Whether a local server supports tools depends on which model happens to be loaded, and the program cannot know that in advance.
- **A config file may not contain a key.** Fields named like `api_key` or `token` are rejected outright; values that look like keys (`sk-…`, `ghp_…`, a PEM private key) are rejected too, and the error message names the field path without echoing the value. It is best-effort matching; a key in a custom format slips through.

[![Failover keys on the kind of error, never on the status code](assets/posts/col-ai-1-sdk/ink-error-router.en.svg)](assets/posts/col-ai-1-sdk/ink-error-router.en.svg)

## Three generations of API in one repository

The result is one package with three generations living side by side:

| Generation | Entry point | Transport | Returns | Versions |
|:--|:--|:--|:--|:--|
| First | `ask_chatgpt` and friends, `ask_many`, `LLMSession` | Official SDKs | A string | 0.1–0.4 |
| Second | `agent.chat` | HTTP, written by hand | Text, tool calls, usage | 0.5 |
| Third | Config file → adapter / router, CLI | Adapters sharing the second generation's converters | The same, plus finish reason and warnings | 0.6 |

Not one character of the old public functions changed. That is my promise to downstream code, and it has a price: the three generations are **not equal** in what they can do. Web search, compressing old turns into a summary with the same model, and batch calls with a cache exist only in the first generation; on the new path Gemini goes through the compatible endpoint, so anything only the native API offers is gone. The same project even has two different defaults for Anthropic's `max_tokens` (1024 in the second generation, 4096 in the third), a fossil of how it grew.

[![Three generations of API stacked in one repo (0.1 → 0.6)](assets/posts/col-ai-1-sdk/ink-three-generations.en.svg)](assets/posts/col-ai-1-sdk/ink-three-generations.en.svg)

## The evidence, and where it stops

- 16 test files. While writing this I re-ran them in a clean environment with **no provider SDK installed**: 363 passed, 6 skipped, 12 failed, 2 errored, and every failure was a first-generation test that needs the old SDKs. Read the other way, the 0.6 code passes entirely without any SDK, and one test exists just to lock "importing loads no SDK".
- The fake HTTP used in tests makes any outbound connection fail: a test that reaches the network by accident goes red instead of passing silently.
- The package ships a scripted fake source (`local/fake`) so downstream projects can write their own tests with no key and no network.
- Acceptance is split into two lists: what a machine can verify (`VerifyList.json`) and what a person has to try by hand (`HumanTestList.md`).

That second list is the boundary: **none of its items is ticked yet**. LM Studio, Ollama, real keys for the three providers, deliberately wrong keys, actually exhausting a quota, actually hitting a 429: all pending. The 0.6 HTTP adapters have only ever run against fake servers. In the per-provider classification rules, 19 places are marked "assumed" in my own comments (written from public documentation or community reports). The only run with real keys on record is the first generation (0.3.0) on 2026-06-24: ChatGPT and Anthropic passed, and Gemini failed across the board that day because its key had been deleted.

So the correct statement is not "supports these providers" but "has adapters and offline tests for these providers' protocols; the real-service checklist is unfinished". That is also a reasonable explanation for why it is still a5 rather than 0.6.0, although I never wrote that causal link down anywhere.

## What broke, and what is not there

- Classification matches words inside error bodies. When a provider rewords a message, the rule fails. Every Gemini 429 says "exceeded your current quota", and it takes another field to tell a daily quota from a momentary rate limit; that rule is assumed as well.
- After a new release of the upstream model gateway, a disabled key came back with an error code that fell into "bad request", so it would **never trigger fallback**. Fixed in 0.6.0a4. It is a concrete case of "classify one cell wrong and fallback quietly stops working".
- Not built: structured output (JSON mode), cost conversion (only token counts are returned), an async API on the new path, jitter, a connection pool. There is no CI.
- What a personal project really looks like: wheels committed to version control, a test script with a misspelled filename, and a commit whose own message says "untested" for a file that is still there.

## What a senior engineer would ask

**Why not just use LiteLLM?**
I never ran a proper comparison, so I cannot claim this beats an existing package. The reasons I have are the three above, plus two kinds of source that existing packages are unlikely to cover: subscription CLIs signed in on my own machine, and a gateway I host myself. If all your sources are standard API keys, an existing package is probably the better deal.

**Has it run in production?**
The first generation, yes: another program of mine calls `ask()`. The second was written for SYNOX, but I have no deployment record to show you. The third is all pre-release.

**What happens when a stream fails halfway and the router switches?**
This is a concern from reading the code, not something I have reproduced: the router hands the same `on_delta` callback to every source and has no "already emitted text, so do not switch" guard. In theory a caller could receive half an answer from one provider followed by a full answer from the next. No test covers it yet.

**Can switching bill twice?**
There is no idempotency. Switching means sending the same conversation again. Timeouts are not a trigger by default, so by default a request that "actually succeeded but was not waited for" is not resent; but that is a default holding the line, not a mechanism.

**Is there jitter on retries? Where does cooldown state live?**
No jitter. Cooldown lives in memory only, is cleared on restart and is not shared between processes. That is enough for one person at low frequency; I have never claimed it suits high concurrency, and there are no performance measurements at all.

**How safe is the "encrypted key"?**
Obfuscation grade. The first generation's AES uses the SHA-256 of a passphrase as the key, a fixed IV and no authentication tag, so the same passphrase and plaintext always give the same ciphertext, and an offline dictionary attack is not stopped. Its job is to keep a key from sitting in `.env` as plain text. Do not treat it as a vault.

**Is the "frozen interface" really frozen?**
It is a written promise (public names are only added, never changed), not something the language enforces. Between pre-releases a1 and a5 behaviour still changed (the error code above, for one).

## Next

The config file has a family of sources called `remote/subscription/*`: no API key, just the subscription I already pay for. The sign-in is not implemented by this package, it is text in and text out only, and a call with tools fails loudly. Where that came from and where its lines are drawn is the [next episode](post:col-ai-2-login).
