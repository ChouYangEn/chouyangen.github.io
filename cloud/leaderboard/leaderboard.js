// The online leaderboard for the small games: one Cloudflare Worker + one D1 database + Turnstile. No npm packages, no build step.
// This file is the logic; worker.js is the Worker's entry (only a default export, as Workers expect) and imports it — wrangler bundles both.
// It implements the ScoreAdapter spec at the end of games/shared/scores.js; the threat model is docs/research/20261207-game-scoreboard.md,
// the step-by-step setup (in Traditional Chinese) is docs/guides/cloud-leaderboard-setup.md.
//
// Routes (anything else is 404):
//   POST /v1/start  { game }                                   → { token, expires }   a signed start token; writes nothing anywhere
//   POST /v1/score  { game, score, time?, daily?, token, turnstile, device? }
//                                                               → { ok, rank, nickname: { zh, en }, day }
//   GET  /v1/top?game=<slug>&day=YYYY-MM-DD                     → { game, day, entries: [{ rank, nickname: { zh, en }, score, time?, daily? }] }
//
// What a score has to get through, cheapest first (any failure is a refusal; nothing fails open):
//   origin on the allow list → writes switched on (WRITES_ENABLED and the `writes` flag row) → body ≤ 2 KB of JSON → game on the list →
//   start token signed by us, for this game, not expired, old enough for the game's minimum play time → score an integer under the game's cap
//   (or a time inside its range), no faster than the clock allows → device not banned → under today's total cap → under this address's
//   rate limit → Turnstile siteverify passes with our hostname, action "score" and the token's nonce as cData → the nonce was never used
//   (one atomic INSERT) → stored.
// Stored per run: game, UTC day, score, optional time, daily flag, a keyed hash of the device id (never the id itself), the nickname index,
// the time. Never an IP address, a user agent, a cookie or any text a player typed. Rows older than 30 days are deleted by the cron.
//
// Everything here is exported so tests/leaderboard-worker.test.mjs can run it under Node 22 (WebCrypto, Request and Response are built in).

export const VERSION = 'v1';
/** How long a start token is good for, and the longest round we believe in. */
export const TOKEN_TTL_MS = 4 * 60 * 60 * 1000;
export const KEEP_DAYS = 30;
export const MAX_BODY = 2048;
export const SITE_ORIGIN = 'https://chouyangen.github.io';
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEVICE_RE = /^[A-Za-z0-9_-]{22,64}$/;
const TOKEN_RE = /^v1\.[A-Za-z0-9_-]{10,200}\.[A-Za-z0-9_-]{43}$/;

/**
 * The games with an online board. Keep the slugs and `order` in step with GAMES in games/shared/scores.js (a test checks it).
 * points games: cap = the highest score accepted; perSec = most points per second of play since the start token (null: no such check).
 * time games (score is seconds, lower is better): min / max = the range of believable run times.
 * minSec = the shortest believable round, counted from the start token. daily = the game has a daily run.
 * The caps are generous first guesses: once you know your own best, set cap to about 3× it (see the setup guide, "調整上限").
 */
export const GAMES = {
  'sky-hop': { order: 'low', unit: 'time', min: 8, max: 3600, minSec: 8, daily: false },
  'sky-hop-patrol': { order: 'high', unit: 'points', cap: 1_000_000, perSec: null, minSec: 10, daily: true },
  'tiny-drive': { order: 'high', unit: 'points', cap: 1_000_000, perSec: null, minSec: 5, daily: true },
  'paper-boat': { order: 'high', unit: 'points', cap: 1_000_000, perSec: null, minSec: 5, daily: false },
  'snack-train': { order: 'high', unit: 'points', cap: 1_000_000, perSec: null, minSec: 5, daily: true },
  'catch-star': { order: 'high', unit: 'points', cap: 1_000_000, perSec: null, minSec: 60, daily: true },   // a round is 75 s
  'sprout-crew': { order: 'high', unit: 'points', cap: 1_000_000, perSec: null, minSec: 10, daily: false },
  'castle-clash': { order: 'high', unit: 'points', cap: 5_000_000, perSec: null, minSec: 20, daily: true },
  'egg-kitchen': { order: 'high', unit: 'points', cap: 1_000_000, perSec: null, minSec: 10, daily: true },
  'nest-escape': { order: 'high', unit: 'points', cap: 1_000_000, perSec: null, minSec: 10, daily: false },
  'nest-escape-duo': { order: 'high', unit: 'points', cap: 1_000_000, perSec: null, minSec: 10, daily: false },
  'castle-realm': { order: 'high', unit: 'points', cap: 5_000_000, perSec: null, minSec: 120, daily: false },   // endless; a reign lasts minutes
};
export const gameOf = slug => (typeof slug === 'string' && Object.hasOwn(GAMES, slug) ? GAMES[slug] : null);

/* ---------- nicknames: picked by the server from these two lists, never typed by a player ---------- */

export const ADJECTIVES = [
  ['快樂的', 'Happy'], ['勇敢的', 'Brave'], ['害羞的', 'Shy'], ['愛睏的', 'Sleepy'], ['調皮的', 'Cheeky'], ['安靜的', 'Quiet'],
  ['閃亮的', 'Shiny'], ['毛茸茸的', 'Fluffy'], ['好奇的', 'Curious'], ['迷路的', 'Lost'], ['認真的', 'Earnest'], ['悠哉的', 'Easygoing'],
  ['跑很快的', 'Speedy'], ['愛笑的', 'Giggly'], ['肚子餓的', 'Hungry'], ['溫柔的', 'Gentle'], ['神秘的', 'Mysterious'], ['開朗的', 'Cheerful'],
  ['圓滾滾的', 'Round'], ['小小的', 'Tiny'], ['聰明的', 'Clever'], ['冷靜的', 'Calm'], ['熱血的', 'Fiery'], ['迷糊的', 'Dreamy'],
  ['幸運的', 'Lucky'], ['優雅的', 'Elegant'], ['靈活的', 'Nimble'], ['可靠的', 'Trusty'], ['蹦蹦跳的', 'Bouncy'], ['亮晶晶的', 'Sparkly'],
  ['慢吞吞的', 'Unhurried'], ['元氣滿滿的', 'Lively'],
];
export const ANIMALS = [
  ['水獺', 'Otter'], ['企鵝', 'Penguin'], ['柴犬', 'Shiba'], ['貓頭鷹', 'Owl'], ['小熊貓', 'Red Panda'], ['刺蝟', 'Hedgehog'],
  ['海豹', 'Seal'], ['狐狸', 'Fox'], ['兔子', 'Bunny'], ['松鼠', 'Squirrel'], ['樹懶', 'Sloth'], ['無尾熊', 'Koala'],
  ['水豚', 'Capybara'], ['鴨子', 'Duck'], ['小貓', 'Kitten'], ['倉鼠', 'Hamster'], ['海獺', 'Sea Otter'], ['麻雀', 'Sparrow'],
  ['烏龜', 'Turtle'], ['鯨魚', 'Whale'], ['章魚', 'Octopus'], ['青蛙', 'Frog'], ['浣熊', 'Raccoon'], ['羊駝', 'Alpaca'],
  ['熊貓', 'Panda'], ['海豚', 'Dolphin'], ['蜜蜂', 'Bee'], ['小雞', 'Chick'], ['鸚鵡', 'Parrot'], ['獅子', 'Lion'],
  ['長頸鹿', 'Giraffe'], ['鼴鼠', 'Mole'],
];
export const NICKNAMES = ADJECTIVES.length * ANIMALS.length;
/** The nickname for an index (0 … NICKNAMES-1): { zh, en }, or null for anything else. */
export function nicknameOf(index) {
  if (!Number.isInteger(index) || index < 0 || index >= NICKNAMES) return null;
  const [az, ae] = ADJECTIVES[Math.floor(index / ANIMALS.length)], [nz, ne] = ANIMALS[index % ANIMALS.length];
  return { zh: az + nz, en: `${ae} ${ne}` };
}
/** A nickname index from hash bytes (the same device id always gets the same nickname). */
export const nickIndex = bytes => ((bytes[0] << 16) | (bytes[1] << 8) | bytes[2]) % NICKNAMES;

/* ---------- bytes, base64url, HMAC (WebCrypto: the same in Workers and Node 22) ---------- */

const enc = new TextEncoder();
export function b64u(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(text) {
  const s = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));
}
export const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
const keys = new Map();
async function hmacKey(secret) {
  if (!keys.has(secret)) keys.set(secret, crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']));
  return keys.get(secret);
}
/** HMAC-SHA256 of a text with a secret, as bytes. */
export async function hmac(secret, text) {
  return new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(text)));
}
/** A random nonce: 16 bytes in base64url (22 characters, safe as Turnstile cData). */
export const newNonce = () => b64u(crypto.getRandomValues(new Uint8Array(16)));

/* ---------- start tokens: v1.<payload>.<signature>, payload { g: game, t: issued ms, n: nonce } ---------- */

export async function signToken(secret, payload) {
  const body = b64u(enc.encode(JSON.stringify({ g: payload.g, t: payload.t, n: payload.n })));
  return `v1.${body}.${b64u(await hmac(secret, `v1.${body}`))}`;
}
/** { ok: true, payload } or { ok: false, reason }. Checks the signature (constant time), shape and age; not the game or one-use. */
export async function verifyToken(secret, token, now = Date.now()) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return { ok: false, reason: 'token' };
  const [, body, sig] = token.split('.');
  let good = false;
  try { good = await crypto.subtle.verify('HMAC', await hmacKey(secret), unb64u(sig), enc.encode(`v1.${body}`)); } catch { good = false; }
  if (!good) return { ok: false, reason: 'token' };
  let p;
  try { p = JSON.parse(new TextDecoder().decode(unb64u(body))); } catch { return { ok: false, reason: 'token' }; }
  if (!p || typeof p.g !== 'string' || !Number.isInteger(p.t) || typeof p.n !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(p.n)) return { ok: false, reason: 'token' };
  if (p.t > now + 5000) return { ok: false, reason: 'token' };
  if (now - p.t > TOKEN_TTL_MS) return { ok: false, reason: 'expired' };
  return { ok: true, payload: p };
}

/* ---------- days ---------- */

export const dayKey = (when = Date.now()) => new Date(when).toISOString().slice(0, 10);
/** A day the board may be read for: YYYY-MM-DD, not in the future, at most KEEP_DAYS - 1 days back. */
export function readableDay(day, now = Date.now()) {
  if (typeof day !== 'string' || !DAY_RE.test(day)) return false;
  const t = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(t) || dayKey(t) !== day) return false;
  const today = Date.parse(`${dayKey(now)}T00:00:00Z`);
  return t <= today && today - t < KEEP_DAYS * 86400000;
}

/* ---------- is this run believable? ---------- */

const round1 = v => Math.round(v * 10) / 10;
/**
 * Checks one submitted run against its start token. body: { game, score, time?, daily? }; payload: the verified token's payload.
 * Returns { ok: true, run: { game, score, time (or null), daily } } or { ok: false, reason }.
 */
export function checkRun(body, payload, now = Date.now()) {
  const game = gameOf(body?.game);
  if (!game) return { ok: false, reason: 'game' };
  if (payload?.g !== body.game) return { ok: false, reason: 'token' };
  const age = (now - payload.t) / 1000;
  if (!(age >= game.minSec)) return { ok: false, reason: 'too-fast' };
  const s = body.score;
  if (typeof s !== 'number' || !Number.isFinite(s)) return { ok: false, reason: 'score' };
  let score;
  if (game.unit === 'time') {
    score = round1(s);
    if (score < game.min || score > game.max || score > age + 2) return { ok: false, reason: 'score' };
  } else {
    if (!Number.isInteger(s) || s < 1 || s > game.cap) return { ok: false, reason: 'score' };
    if (game.perSec != null && s > game.perSec * age) return { ok: false, reason: 'score' };
    score = s;
  }
  let time = null;
  if (body.time != null) {
    if (typeof body.time !== 'number' || !Number.isFinite(body.time) || body.time < 0 || body.time > age + 2) return { ok: false, reason: 'time' };
    time = round1(body.time);
  }
  if (body.daily != null && typeof body.daily !== 'boolean') return { ok: false, reason: 'daily' };
  return { ok: true, run: { game: body.game, score, time, daily: game.daily && body.daily === true } };
}

/* ---------- Turnstile ---------- */

/** Cloudflare's published test secrets (they pass or fail whatever the token): never accepted unless ALLOW_TEST_SECRET is "true". */
export const isTestSecret = secret => /^[123]x0{30,}AA$/.test(secret ?? '');
/**
 * Asks Turnstile whether the token is real. True only on success with one of our hostnames, action "score" and cdata equal to the
 * start token's nonce. Any error, timeout or odd answer is false (fail closed).
 */
export async function verifyTurnstile({ secret, token, ip, nonce, hostnames, fetchImpl = fetch }) {
  if (!secret || typeof token !== 'string' || !token || token.length > 2048) return false;
  try {
    const form = new FormData();
    form.append('secret', secret);
    form.append('response', token);
    if (ip) form.append('remoteip', ip);
    const res = await fetchImpl(SITEVERIFY, { method: 'POST', body: form, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return false;
    const out = await res.json();
    return out?.success === true && (out['error-codes'] ?? []).length === 0 && hostnames.includes(out.hostname) && out.action === 'score' && out.cdata === nonce;
  } catch { return false; }
}

/* ---------- configuration from the Worker environment ---------- */

const list = (text, fallback) => (typeof text === 'string' && text.trim() ? text.split(',').map(s => s.trim()).filter(Boolean) : fallback);
const intOr = (text, fallback, lo, hi) => { const n = Number(text); return Number.isInteger(n) && n >= lo && n <= hi ? n : fallback; };
export function settings(env = {}) {
  return {
    origins: [...list(env.ALLOWED_ORIGINS, [SITE_ORIGIN]), ...list(env.DEV_ORIGIN, [])],
    hostnames: list(env.TURNSTILE_HOSTNAMES, ['chouyangen.github.io']),
    writes: env.WRITES_ENABLED === 'true',
    secretOk: typeof env.TOKEN_SECRET === 'string' && env.TOKEN_SECRET.length >= 32,
    turnstileOk: typeof env.TURNSTILE_SECRET === 'string' && env.TURNSTILE_SECRET.length > 0 && (!isTestSecret(env.TURNSTILE_SECRET) || env.ALLOW_TEST_SECRET === 'true'),
    dailyCap: intOr(env.DAILY_WRITE_CAP, 2000, 1, 50000),
    perDay: intOr(env.RATE_PER_DAY, 300, 1, 100000),
    perBurst: intOr(env.RATE_PER_10MIN, 30, 1, 10000),
    topN: intOr(env.TOP_N, 20, 1, 50),
  };
}

/* ---------- HTTP ---------- */

function headers(origin, cfg, extra = {}) {
  const h = { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', vary: 'Origin', ...extra };
  if (origin && cfg.origins.includes(origin)) {
    h['access-control-allow-origin'] = origin;
    h['access-control-allow-methods'] = 'GET, POST, OPTIONS';
    h['access-control-allow-headers'] = 'content-type';
    h['access-control-max-age'] = '86400';
  }
  return h;
}
const reply = (status, body, origin, cfg, extra) => new Response(JSON.stringify(body), { status, headers: headers(origin, cfg, { 'cache-control': 'no-store', ...extra }) });

async function readJson(request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return null;
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BODY) return null;
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

async function writesOn(env, cfg) {
  if (!cfg.writes || !cfg.secretOk || !cfg.turnstileOk || !env.DB) return false;
  try {
    const row = await env.DB.prepare('SELECT v FROM flags WHERE k = ?').bind('writes').first();
    return row?.v !== 'off';
  } catch { return false; }
}

const better = order => (order === 'low' ? { agg: 'MIN', cmp: '<', dir: 'ASC' } : { agg: 'MAX', cmp: '>', dir: 'DESC' });

async function start(request, env, cfg, origin, now) {
  const body = await readJson(request);
  if (!body || !gameOf(body.game)) return reply(400, { ok: false, error: 'game' }, origin, cfg);
  if (!(await writesOn(env, cfg))) return reply(503, { ok: false, error: 'off' }, origin, cfg);
  const token = await signToken(env.TOKEN_SECRET, { g: body.game, t: now, n: newNonce() });
  return reply(200, { ok: true, token, expires: now + TOKEN_TTL_MS }, origin, cfg);
}

async function score(request, env, cfg, origin, now, fetchImpl) {
  if (!(await writesOn(env, cfg))) return reply(503, { ok: false, error: 'off' }, origin, cfg);
  const body = await readJson(request);
  if (!body) return reply(400, { ok: false, error: 'body' }, origin, cfg);
  const tok = await verifyToken(env.TOKEN_SECRET, body.token, now);
  if (!tok.ok) return reply(400, { ok: false, error: tok.reason }, origin, cfg);
  const checked = checkRun(body, tok.payload, now);
  if (!checked.ok) return reply(400, { ok: false, error: checked.reason }, origin, cfg);
  const { run } = checked, day = dayKey(now), db = env.DB, secret = env.TOKEN_SECRET;

  // who: a keyed hash of the device's random id (same device → same nickname), or of the nonce when there is none
  const device = typeof body.device === 'string' && DEVICE_RE.test(body.device) ? body.device : null;
  const playerBytes = await hmac(secret, device ? `player:${device}` : `once:${tok.payload.n}`);
  const player = hex(playerBytes).slice(0, 32), nick = nickIndex(playerBytes);
  // where from, for rate limits only: HMAC(today's salt, address); the salt changes daily and the rows are deleted after two days
  const salt = hex(await hmac(secret, `salt:${day}`));
  const ipKey = hex(await hmac(salt, request.headers.get('cf-connecting-ip') ?? '')).slice(0, 32);
  const burst = Math.floor(now / 600000);

  const [banned, total, perDay, perBurst] = await Promise.all([
    db.prepare('SELECT 1 AS x FROM banned WHERE player = ?').bind(player).first(),
    db.prepare('SELECT n FROM writes WHERE day = ?').bind(day).first(),
    db.prepare('SELECT n FROM rate WHERE k = ?').bind(`d:${ipKey}`).first(),
    db.prepare('SELECT n FROM rate WHERE k = ?').bind(`b:${ipKey}:${burst}`).first(),
  ]);
  if (banned) return reply(403, { ok: false, error: 'banned' }, origin, cfg);
  if ((total?.n ?? 0) >= cfg.dailyCap) return reply(503, { ok: false, error: 'full' }, origin, cfg);
  if ((perDay?.n ?? 0) >= cfg.perDay || (perBurst?.n ?? 0) >= cfg.perBurst) return reply(429, { ok: false, error: 'slow-down' }, origin, cfg);

  const human = await verifyTurnstile({ secret: env.TURNSTILE_SECRET, token: body.turnstile, ip: request.headers.get('cf-connecting-ip'), nonce: tok.payload.n, hostnames: cfg.hostnames, fetchImpl });
  if (!human) return reply(403, { ok: false, error: 'turnstile' }, origin, cfg);

  // one use per start token: the INSERT either adds the nonce or changes nothing
  const used = await db.prepare('INSERT INTO nonces (n, at) VALUES (?, ?) ON CONFLICT(n) DO NOTHING').bind(tok.payload.n, now).run();
  if (used?.meta?.changes !== 1) return reply(409, { ok: false, error: 'used' }, origin, cfg);

  const bump = 'INSERT INTO rate (k, day, n) VALUES (?, ?, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1';
  await db.batch([
    db.prepare(bump).bind(`d:${ipKey}`, day),
    db.prepare(bump).bind(`b:${ipKey}:${burst}`, day),
    db.prepare('INSERT INTO writes (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1').bind(day),
    db.prepare('INSERT INTO scores (game, day, score, t, daily, player, nick, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(run.game, day, run.score, run.time, run.daily ? 1 : 0, player, nick, now),
  ]);
  const b = better(gameOf(run.game).order);
  const ahead = await db.prepare(`SELECT COUNT(*) AS c FROM (SELECT ${b.agg}(score) AS s FROM scores WHERE game = ? AND day = ? AND player <> ? GROUP BY player) WHERE s ${b.cmp} ?`)
    .bind(run.game, day, player, run.score).first();
  return reply(200, { ok: true, rank: (ahead?.c ?? 0) + 1, nickname: nicknameOf(nick), day }, origin, cfg);
}

async function top(url, env, cfg, origin, now, cache) {
  const slug = url.searchParams.get('game'), day = url.searchParams.get('day') ?? dayKey(now);
  const game = gameOf(slug);
  if (!game || !readableDay(day, now)) return reply(400, { ok: false, error: 'query' }, origin, cfg);
  // one cache entry per (game, day): other query parameters cannot make new ones
  const key = new Request(`https://leaderboard.cache/v1/top?game=${slug}&day=${day}`);
  let body = null;
  const hit = await cache?.match(key);
  if (hit) body = await hit.text();
  else {
    const b = better(game.order);
    // each device's best run only (SQLite takes the other columns from the row holding the MAX/MIN)
    const rows = await env.DB.prepare(`SELECT nick, ${b.agg}(score) AS score, t, daily FROM scores WHERE game = ? AND day = ? GROUP BY player ORDER BY score ${b.dir}, t IS NULL, t ASC LIMIT ?`)
      .bind(slug, day, cfg.topN).all();
    const entries = (rows?.results ?? []).map((r, i) => {
      const e = { rank: i + 1, nickname: nicknameOf(r.nick), score: r.score };
      if (r.t != null) e.time = r.t;
      if (r.daily) e.daily = true;
      return e;
    });
    body = JSON.stringify({ ok: true, game: slug, day, entries });
    await cache?.put(key, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60' } }));
  }
  return new Response(body, { status: 200, headers: headers(origin, cfg, { 'cache-control': 'public, max-age=60' }) });
}

/**
 * The whole Worker. deps (tests only): { now, fetchImpl, cache }.
 */
export async function handle(request, env, deps = {}) {
  const cfg = settings(env), url = new URL(request.url), origin = request.headers.get('origin');
  const now = deps.now ?? Date.now(), fetchImpl = deps.fetchImpl ?? fetch, cache = 'cache' in deps ? deps.cache : globalThis.caches?.default;
  const route = `${request.method} ${url.pathname}`;
  const known = ['/v1/start', '/v1/score', '/v1/top'].includes(url.pathname);
  try {
    if (request.method === 'OPTIONS' && known) return new Response(null, { status: cfg.origins.includes(origin) ? 204 : 403, headers: headers(origin, cfg) });
    if (route === 'GET /v1/top') return await top(url, env, cfg, origin, now, cache);
    if (route === 'POST /v1/start' || route === 'POST /v1/score') {
      if (!origin || !cfg.origins.includes(origin)) return reply(403, { ok: false, error: 'origin' }, origin, cfg);
      return route === 'POST /v1/start' ? await start(request, env, cfg, origin, now) : await score(request, env, cfg, origin, now, fetchImpl);
    }
    return reply(404, { ok: false, error: 'not-found' }, origin, cfg);
  } catch {
    return reply(500, { ok: false, error: 'server' }, origin, cfg);
  }
}

/** The daily clean-up: runs older than KEEP_DAYS, used nonces past the token lifetime, rate rows from before yesterday. */
export async function cleanup(env, now = Date.now()) {
  const oldest = dayKey(now - (KEEP_DAYS - 1) * 86400000), yesterday = dayKey(now - 86400000);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM scores WHERE day < ?').bind(oldest),
    env.DB.prepare('DELETE FROM writes WHERE day < ?').bind(oldest),
    env.DB.prepare('DELETE FROM rate WHERE day < ?').bind(yesterday),
    env.DB.prepare('DELETE FROM nonces WHERE at < ?').bind(now - TOKEN_TTL_MS - 86400000),
  ]);
}

