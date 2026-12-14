[SYNOX](https://github.com/ChouYangEn/SYNOX) is the agent loop I wrote myself. An agent resends its whole context on every request, and once it runs on my Claude subscription, the usage drains fast. I already had a model on my own GPU; it just listened to that one computer. So I built [LocalLLMOutsiderProvider](https://github.com/ChouYangEn/LocalLLMOutsiderProvider) (the command is `llmop`): it serves a local model to users outside, including my own agents on other machines.

Similar tools already exist. This post does not rank them, and it is not a setup guide (that lives in the repo). It records why my design looks the way it does, what each layer buys, and what it costs.

## The problem

The conditions are ordinary: one home computer, one GPU, no fixed IP, and no wish to open a port. Three things had to hold:

- People outside can get in, but only as far as the API.
- One GPU serves a few conversations at a time, so no single user may fill it.
- Conversations should not be readable by the network equipment they pass through.

## Three layers and what each buys

**The tunnel buys "no open ports".** Both listeners bind to `127.0.0.1` only: the local one carries the admin page, the public one carries nothing but the API. The gateway stays local, and the single Cloudflare Tunnel points at the public listener: outside traffic is routed in over Cloudflare's network, and the admin page has no route to the outside. The tunnel process itself connects from loopback, so judging a request by its source address would mistake the internet for localhost; the check reads headers instead, and any forwarding header marks a request as external. In front of the API sits a random secret path, and a miss is a plain 404. It is a doorplate, not a credential: the API key is still required. What it adds is that a leaked link can be replaced on its own.

**The gateway buys "one GPU, shared fairly".** Limits are per key: a rolling five-hour window, with input and output tokens counted separately. The numbers follow how agents actually behave: a request carries about 100,000 input tokens and returns only one or two thousand. Past the limit the answer is a 429 that says how many seconds remain. Global slots are queued by tier, but at least one grant in six goes to the longest-waiting request in the lower tiers, so a low tier is never starved.

**The encrypted relay buys "nobody in the middle reads the content".** Routing through Cloudflare's network means TLS terminates there, so on the direct route both Cloudflare and the gateway can read plaintext. In encrypted mode the client seals each request with HPKE to the decryptor's public key and signs it with Ed25519; the reply is sealed to a one-time key for that request. The gateway is only a relay: it verifies the signature, meters, queues and forwards ciphertext, and holds no private key. The decryptor dials out to the gateway over WebSocket and listens on nothing, so the model can sit on another computer behind NAT.

Both routes live on the same gateway, and each key says whether encryption is required. The direct route needs nothing installed and works with any OpenAI-compatible tool; the encrypted route needs a local proxy or the SDK on the client.

[![Three layers: tunnel, gateway, encrypted relay](assets/posts/local-llm-behind-a-tunnel/ink-three-layers.en.svg)](assets/posts/local-llm-behind-a-tunnel/ink-three-layers.en.svg)

## What it costs

- **Encryption protects a bounded area.** A model must see plaintext to run, so the decryptor machine sees everything. When the gateway and the decryptor share one computer, encryption shields against the tunnel and the logs, not against that computer's owner. The gateway still sees metadata: which key, which model, token counts, and ciphertext size in 1 KiB blocks.
- **Requests have no forward secrecy.** They are sealed to the decryptor's long-term key; recorded ciphertext opens if that private key leaks later. The remedy is rotating keys and deleting old private keys.
- **Trust starts out of band.** The client pins the public key by the fingerprint the decryptor itself displays. Accepting the key the gateway offers means trusting the gateway.
- **The tunnel has rules of its own.** Cloudflare answers 524 when a non-streaming request gets no response for about 100 seconds. The encrypted route therefore accepts the request first and lets the client poll, at the price of no true streaming. A quick tunnel's address changes on every start; a stable one needs a domain of your own.
- **Every layer is one more thing to operate.** Encrypted mode brings three kinds of keys and a client plugin, and handing them over in the wrong order means no connection. In the [report on the first real-machine round](https://github.com/ChouYangEn/LocalLLMOutsiderProvider/blob/master-init/docs/FIELD_REPORT_2026-12.md), several of the incidents sit here.

[![What each layer buys and what it costs](assets/posts/local-llm-behind-a-tunnel/ink-buy-and-pay.en.svg)](assets/posts/local-llm-behind-a-tunnel/ink-buy-and-pay.en.svg)

## Deploying when resources are limited

Looking back, what is worth keeping from this project is less any piece of code than a few judgements:

- **Decide who can see what before choosing technology.** The security boundary is written down as one passage in the docs, including what it does not protect.
- **Design around the limits instead of patching them later.** Quotas follow real agent traffic; the 100-second rule directly shaped the encrypted route.
- **Attack your own deployment before going live.** An audit command checks that every entrance that should refuse does refuse, then sends one encrypted request carrying a random marker and verifies that the marker appears in neither the database nor the logs.
- **The consuming side stays unchanged.** The API is OpenAI-compatible, so SYNOX only needs a different `base_url`; for encryption it points at the local proxy.

## Not yet verified

- Only a first round on real machines: one computer, a quick tunnel. CI covers neither a real tunnel nor a real model.
- `image_url` in messages is forwarded to the backend as-is; with a backend that fetches URLs, a key holder could make it reach into the internal network. The documented remedy is a backend that does not fetch remote images, or handing keys only to trusted people.
- It is still a pre-release alpha: a single administrator, a few users, not a commercial-grade service.
