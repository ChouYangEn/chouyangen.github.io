// The online leaderboard's settings. While endpoint or turnstileSiteKey is empty the online board is OFF: games/shared/online.js then makes
// no network request at all and never loads Turnstile; the scoreboard stays "this device only", exactly as before.
// To switch it on, follow docs/guides/cloud-leaderboard-setup.md, then fill in the two values below and push.
// Both are public by design (every visitor's browser needs them): put NO secret here. The secrets live in the Cloudflare Worker only.
export const LEADERBOARD = Object.freeze({
  // the Worker's address, e.g. 'https://games-leaderboard.<your-subdomain>.workers.dev' (no trailing slash)
  endpoint: '',
  // the Turnstile widget's site key from the Cloudflare dashboard (starts with 0x…); NOT the secret key
  turnstileSiteKey: '',
  // the pages that may use it; add 'http://127.0.0.1:8000' only while testing locally (the Worker needs DEV_ORIGIN for it too)
  origins: ['https://chouyangen.github.io'],
});
