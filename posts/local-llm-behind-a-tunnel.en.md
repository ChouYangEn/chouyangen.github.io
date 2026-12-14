[SYNOX](https://github.com/ChouYangEn/SYNOX) is an AI assistant I wrote that lives on my own computer; behind it is an agent loop that resends its whole context on every request, and once it runs on my Claude subscription, the usage drains fast. I already had a model on my own GPU; it just listened to that one computer.

This post records how I opened that model to the outside: what each of the three layers buys, what it costs, and how far it is verified. In this series it moves to a different machine, with the same principles as [rebuilding the lab server around a single entry](post:lab-server-rebuild): backends listen on localhost only, and there is a single way in from outside.

Background first. The project is [LocalLLMOutsiderProvider](https://github.com/ChouYangEn/LocalLLMOutsiderProvider) (the command is `llmop`): one home computer, one GPU, no fixed IP; the users are my own agents on other machines and a few people; a single administrator, still a pre-release alpha. This post is not a setup guide; that lives in the repo. The design and the security boundary are mine, and much of the implementation was done with AI agents.

## The problem

The conditions are ordinary: one home computer, one GPU, no fixed IP, and no wish to open a port. Three things had to hold: people outside can get in, but only as far as the API; one GPU serves a few conversations at a time, so no single user may fill it; conversations should not be readable by the network equipment they pass through.

## What was mine to decide

| Approach | Benefit | Cost |
|:--|:--|:--|
| Open the model server's port directly | Least work | The model server has no authentication, so anyone who can reach it can use the GPU, with no usage limit |
| Gateway plus tunnel, direct route only | Any OpenAI-compatible tool works and the client installs nothing | Traffic is routed through Cloudflare and TLS terminates there, so Cloudflare and the gateway can read the content |
| Gateway plus tunnel, plus an end-to-end encrypted relay | The gateway and the tunnel see only ciphertext and metadata | The client needs a plugin or the SDK, there is no true streaming, and keys have to be handed over and rotated |

I chose the second and the third together: both routes live on the same gateway, and each key says whether encryption is required. I first listed what Cloudflare, the gateway and the decryptor can each see, then decided which leg needs encryption; the security boundary is written down as one passage in the docs, including what it does not protect.

Not mine to decide: a Cloudflare Tunnel's timeout and address rules; a model must see plaintext to run, so the decryptor machine always sees everything; the SYNOX side only speaks an OpenAI-compatible API, so the shape of the interface is given.

## What I did

### One: the tunnel, with no open ports

[![Three layers: tunnel, gateway, encrypted relay](assets/posts/local-llm-behind-a-tunnel/ink-three-layers.en.svg)](assets/posts/local-llm-behind-a-tunnel/ink-three-layers.en.svg)

Both listeners bind to `127.0.0.1` only: the local one carries the admin page, the public one carries nothing but the API. The gateway stays local, the single Cloudflare Tunnel points at the public listener, outside traffic is routed in over Cloudflare's network, and the admin page has no route to the outside. The tunnel process itself connects from loopback, so judging a request by its source address would mistake the internet for localhost; the check reads headers instead, and any forwarding header marks a request as external. In front of the API sits a random secret path, and a miss is a plain 404; it is a doorplate, not a credential, the API key is still required, and what it adds is that a leaked link can be replaced on its own.

### Two: the gateway, so one GPU can be shared

Limits are per key: a rolling five-hour window, with input and output tokens counted separately. The numbers follow how agents actually behave: a request carries about 100,000 input tokens and returns only one or two thousand. Past the limit the answer is a 429 that says how many seconds remain. Global slots are queued by tier, but at least one grant in six goes to the longest-waiting request in the lower tiers, so a low tier is never starved.

### Three: the encrypted relay, so nobody in the middle reads the content

[![What each layer buys and what it costs](assets/posts/local-llm-behind-a-tunnel/ink-buy-and-pay.en.svg)](assets/posts/local-llm-behind-a-tunnel/ink-buy-and-pay.en.svg)

Routing through Cloudflare's network means TLS terminates there, so on the direct route both Cloudflare and the gateway can read plaintext. In encrypted mode the client seals each request to the decryptor with HPKE (sealed with the recipient's public key, openable only by the recipient) and signs it with Ed25519 to prove who sent it and that it was not altered on the way, and the reply is sealed to a one-time key for that request. The gateway is only a relay: it verifies the signature, meters, queues and forwards ciphertext, and holds no private key. The decryptor dials out to the gateway over WebSocket and listens on nothing, so the model can sit on another computer behind NAT. The direct route needs nothing installed and works with any OpenAI-compatible tool; the encrypted route needs a local proxy or the SDK on the client. The consuming side stays unchanged: SYNOX only needs a different `base_url`, and for encryption it points at the local proxy.

## How far it is verified

- Attacking my own deployment before going live: an audit command checks that every entrance that should refuse does refuse, then sends one encrypted request carrying a random marker and verifies that the marker appears in neither the database nor the logs.
- After the direct and encrypted versions were merged, an AI model that had implemented none of it reviewed it independently: 21 findings, none high-severity (from the docs).
- A first round on real machines: one computer, a quick tunnel. In the [report on that round](https://github.com/ChouYangEn/LocalLLMOutsiderProvider/blob/master-init/docs/FIELD_REPORT_2026-12.md), several of the incidents sit in the order the keys were handed over.

Not verified: CI covers neither a real tunnel nor a real model; the real-machine round was a single computer, and the route with the decryptor on another computer has no real-machine record yet; only a few people have used it. How much Claude usage this saved, and whether the local model can carry SYNOX's work, this post has no numbers for.

## Costs and what is not done

- Encryption protects a bounded area: the decryptor machine sees everything; when the gateway and the decryptor share one computer, encryption shields against the tunnel and the logs, not against that computer's owner; the gateway still sees metadata (which key, which model, token counts, ciphertext size in 1 KiB blocks).
- Requests have no forward secrecy: they are sealed to the decryptor's long-term key, and recorded ciphertext opens if that private key leaks later; the remedy is rotating keys and deleting old private keys.
- Trust starts out of band (over a channel that bypasses the gateway): the client pins the public key by the fingerprint the decryptor itself displays.
- The tunnel answers 524 after about 100 seconds without a response, so the encrypted route accepts the request first and lets the client poll, with no true streaming; a quick tunnel's address changes on every start, and a stable one needs a domain of your own.
- Encrypted mode brings three kinds of keys and a client plugin, and handing them over in the wrong order means no connection; every layer is one more thing to operate.
- `image_url` in messages is forwarded to the backend as-is; with a backend that fetches URLs, a key holder could make it reach into the internal network. The remedy is a backend that does not fetch remote images, or handing keys only to trusted people.

## Next

Back to the lab server: the manual route of its rebuild was written up as three operating manuals, and how the steps are ordered and which parts are untested is in the [post on the handover manuals](post:server-setup-notes).
