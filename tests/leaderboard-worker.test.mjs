// The online leaderboard Worker (cloud/leaderboard/leaderboard.js, entry worker.js) run under Node: tokens, run checks, nicknames, and the whole request path
// against a real SQLite database with schema.sql applied (node:sqlite stands in for D1) and a fake Turnstile. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAMES, ADJECTIVES, ANIMALS, NICKNAMES, nicknameOf, nickIndex, b64u, unb64u, signToken, verifyToken, checkRun, readableDay, dayKey,
  isTestSecret, verifyTurnstile, settings, handle, cleanup, TOKEN_TTL_MS, newNonce,
} from '../cloud/leaderboard/leaderboard.js';
import { GAMES as LOCAL } from '../games/shared/scores.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const SECRET = 'test-secret-that-is-long-enough-0123456789';
const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);
const ORIGIN = 'https://chouyangen.github.io';

test('the online games are exactly the local score games, in the same order', () => {
  assert.deepEqual(Object.keys(GAMES).sort(), Object.keys(LOCAL).sort());
  for (const [slug, g] of Object.entries(GAMES)) {
    assert.equal(g.order, LOCAL[slug].order, slug);
    assert.equal(g.daily, LOCAL[slug].daily, `${slug} daily`);
    assert.ok(g.minSec > 0, slug);
    if (g.unit === 'time') assert.ok(g.min > 0 && g.max > g.min, slug); else assert.ok(Number.isInteger(g.cap) && g.cap > 0, slug);
  }
});

test('nicknames come from the two fixed lists, zh and en, and the same hash always gives the same one', () => {
  assert.equal(ADJECTIVES.length, 32); assert.equal(ANIMALS.length, 32); assert.equal(NICKNAMES, 1024);
  assert.deepEqual(nicknameOf(0), { zh: '快樂的水獺', en: 'Happy Otter' });
  assert.deepEqual(nicknameOf(NICKNAMES - 1), { zh: '元氣滿滿的鼴鼠', en: 'Lively Mole' });
  for (const bad of [-1, NICKNAMES, 1.5, '3', null]) assert.equal(nicknameOf(bad), null);
  const bytes = new Uint8Array([200, 17, 99, 4]);
  assert.equal(nickIndex(bytes), nickIndex(bytes));
  assert.ok(nickIndex(bytes) >= 0 && nickIndex(bytes) < NICKNAMES);
  for (const [zh, en] of [...ADJECTIVES, ...ANIMALS]) assert.match(`${zh}|${en}`, /^[\p{Script=Han}]+\|[A-Za-z ]+$/u);
});

test('base64url round-trips bytes', () => {
  for (const n of [0, 1, 2, 3, 16, 33]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 73 + 5) & 255);
    assert.deepEqual(unb64u(b64u(bytes)), bytes);
    assert.doesNotMatch(b64u(bytes), /[+/=]/);
  }
});

test('start tokens: signed, tamper-proof, expire, and are refused with another secret', async () => {
  const n = newNonce();
  assert.match(n, /^[A-Za-z0-9_-]{22}$/);
  const token = await signToken(SECRET, { g: 'snack-train', t: NOW, n });
  const ok = await verifyToken(SECRET, token, NOW + 60000);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.payload, { g: 'snack-train', t: NOW, n });
  assert.equal((await verifyToken('another-secret-that-is-long-enough-xx', token, NOW)).ok, false);
  assert.equal((await verifyToken(SECRET, token, NOW + TOKEN_TTL_MS + 1)).reason, 'expired');
  assert.equal((await verifyToken(SECRET, token, NOW - 60000)).ok, false, 'issued in the future');
  // change the game inside the payload, keep the signature
  const [v, body, sig] = token.split('.');
  const forged = JSON.parse(new TextDecoder().decode(unb64u(body)));
  forged.g = 'castle-clash';
  assert.equal((await verifyToken(SECRET, `${v}.${b64u(new TextEncoder().encode(JSON.stringify(forged)))}.${sig}`, NOW)).ok, false);
  for (const junk of [null, '', 'v1..', 'v2.abc.def', `${token}x`, 'v1.' + 'a'.repeat(300) + '.' + 'b'.repeat(43)]) assert.equal((await verifyToken(SECRET, junk, NOW)).ok, false);
});

test('a run must fit its game: integer under the cap, not faster than the minimum round, time no longer than the clock', () => {
  const p = (g, secAgo) => ({ g, t: NOW - secAgo * 1000, n: 'x'.repeat(22) });
  assert.deepEqual(checkRun({ game: 'snack-train', score: 120, daily: true }, p('snack-train', 40), NOW), { ok: true, run: { game: 'snack-train', score: 120, time: null, daily: true } });
  assert.equal(checkRun({ game: 'paper-boat', score: 5, daily: true }, p('paper-boat', 40), NOW).run.daily, false, 'no daily board for this game');
  assert.equal(checkRun({ game: 'nope', score: 5 }, p('nope', 40), NOW).reason, 'game');
  assert.equal(checkRun({ game: 'snack-train', score: 5 }, p('paper-boat', 40), NOW).reason, 'token', 'token for another game');
  assert.equal(checkRun({ game: 'catch-star', score: 50 }, p('catch-star', 30), NOW).reason, 'too-fast', 'a 75 s round cannot end after 30 s');
  for (const score of [0, -3, 1.5, NaN, Infinity, '100', null, GAMES['snack-train'].cap + 1]) assert.equal(checkRun({ game: 'snack-train', score }, p('snack-train', 40), NOW).reason, 'score', String(score));
  assert.equal(checkRun({ game: 'snack-train', score: 10, time: 500 }, p('snack-train', 40), NOW).reason, 'time', 'a 500 s run in 40 s');
  assert.equal(checkRun({ game: 'snack-train', score: 10, time: 31.26 }, p('snack-train', 40), NOW).run.time, 31.3);
  assert.equal(checkRun({ game: 'snack-train', score: 10, daily: 'yes' }, p('snack-train', 40), NOW).reason, 'daily');
  // time trial: lower is better, within its range, and the run cannot take longer than the time since the token
  assert.equal(checkRun({ game: 'sky-hop', score: 42.37 }, p('sky-hop', 60), NOW).run.score, 42.4);
  assert.equal(checkRun({ game: 'sky-hop', score: 3 }, p('sky-hop', 60), NOW).reason, 'score', 'under the minimum time');
  assert.equal(checkRun({ game: 'sky-hop', score: 90 }, p('sky-hop', 60), NOW).reason, 'score', 'longer than the clock');
  // per-second cap, when a game has one
  const g = GAMES['paper-boat'], saved = g.perSec;
  g.perSec = 10;
  try {
    assert.equal(checkRun({ game: 'paper-boat', score: 300 }, p('paper-boat', 40), NOW).ok, true);
    assert.equal(checkRun({ game: 'paper-boat', score: 500 }, p('paper-boat', 40), NOW).reason, 'score');
  } finally { g.perSec = saved; }
});

test('only the last 30 days can be read, never the future, only real dates', () => {
  assert.equal(readableDay('2026-12-16', NOW), true);
  assert.equal(readableDay('2026-11-17', NOW), true);
  assert.equal(readableDay('2026-11-16', NOW), false);
  assert.equal(readableDay('2026-12-17', NOW), false);
  for (const bad of ['2026-02-30', '2026-12-1', 'today', '', null, '2026-12-16T00']) assert.equal(readableDay(bad, NOW), false, String(bad));
});

test('settings default to the site origin, writes off, and refuse the Turnstile test secrets', () => {
  const s = settings({});
  assert.deepEqual(s.origins, [ORIGIN]);
  assert.equal(s.writes, false);
  assert.equal(s.secretOk, false);
  assert.equal(isTestSecret('1x0000000000000000000000000000000AA'), true);
  assert.equal(isTestSecret('2x0000000000000000000000000000000AA'), true);
  assert.equal(isTestSecret('0x4AAAAAAABkMYinukE8nzYS'), false);
  assert.equal(settings({ TURNSTILE_SECRET: '1x0000000000000000000000000000000AA' }).turnstileOk, false);
  assert.equal(settings({ TURNSTILE_SECRET: '1x0000000000000000000000000000000AA', ALLOW_TEST_SECRET: 'true' }).turnstileOk, true);
  assert.deepEqual(settings({ DEV_ORIGIN: 'http://127.0.0.1:8000' }).origins, [ORIGIN, 'http://127.0.0.1:8000']);
  assert.equal(settings({ TOP_N: '9999' }).topN, 20, 'out of range falls back');
});

test('Turnstile passes only with success, our hostname, action "score" and the nonce; anything else fails closed', async () => {
  const answer = body => async () => new Response(JSON.stringify(body), { status: 200 });
  const base = { secret: 's', token: 't', nonce: 'N', hostnames: ['chouyangen.github.io'] };
  const good = { success: true, hostname: 'chouyangen.github.io', action: 'score', cdata: 'N', 'error-codes': [] };
  assert.equal(await verifyTurnstile({ ...base, fetchImpl: answer(good) }), true);
  for (const bad of [{ ...good, success: false }, { ...good, hostname: 'example.com' }, { ...good, action: 'login' }, { ...good, cdata: 'other' },
    { ...good, 'error-codes': ['timeout-or-duplicate'] }]) assert.equal(await verifyTurnstile({ ...base, fetchImpl: answer(bad) }), false, JSON.stringify(bad));
  assert.equal(await verifyTurnstile({ ...base, fetchImpl: async () => { throw new Error('down'); } }), false);
  assert.equal(await verifyTurnstile({ ...base, fetchImpl: async () => new Response('oops', { status: 500 }) }), false);
  assert.equal(await verifyTurnstile({ ...base, token: '', fetchImpl: answer(good) }), false);
});

/* ---------- the whole Worker against SQLite ---------- */

let sqlite = null;
try { process.removeAllListeners('warning'); sqlite = await import('node:sqlite'); } catch { sqlite = null; }

/** The small part of the D1 API the Worker uses, over node:sqlite. */
function d1() {
  const db = new sqlite.DatabaseSync(':memory:');
  db.exec(read('cloud/leaderboard/schema.sql'));
  const stmt = (sql, args = []) => ({
    sql, args,
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return {
    raw: db,
    prepare: sql => stmt(sql),
    batch: async list => {
      db.exec('BEGIN');
      try { for (const s of list) db.prepare(s.sql).run(...s.args); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}
function memoryCache() {
  const m = new Map();
  return { m, match: async req => (m.has(req.url) ? new Response(m.get(req.url)) : undefined), put: async (req, res) => { m.set(req.url, await res.text()); } };
}

test('end to end: start, score, top, one use per token, rate limits, kill switch, bans, origin, cleanup', { skip: !sqlite && 'node:sqlite not available' }, async () => {
  const DB = d1();
  const env = { DB, TOKEN_SECRET: SECRET, TURNSTILE_SECRET: '0x-real-looking-secret', WRITES_ENABLED: 'true', RATE_PER_10MIN: '5', DAILY_WRITE_CAP: '8' };
  let human = true;
  const turnstileCalls = [];
  const fetchImpl = async (url, init) => {
    turnstileCalls.push(url);
    const cdata = JSON.parse(lastCdata);
    return new Response(JSON.stringify({ success: human, hostname: 'chouyangen.github.io', action: 'score', cdata, 'error-codes': [] }));
  };
  let lastCdata = '""';
  const cache = memoryCache();
  let now = NOW;
  const call = (method, path, body, { origin = ORIGIN, ip = '203.0.113.9', type = 'application/json' } = {}) => handle(new Request(`https://lb.example${path}`, {
    method, headers: { ...(origin ? { origin } : {}), 'content-type': type, 'cf-connecting-ip': ip }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  }), env, { now, fetchImpl, cache });
  const startRound = async game => {
    const res = await call('POST', '/v1/start', { game });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
    const { token } = await res.json();
    lastCdata = JSON.stringify(JSON.parse(new TextDecoder().decode(unb64u(token.split('.')[1]))).n);
    return token;
  };
  const submit = async (game, score, token, { ip, ...extra } = {}) => call('POST', '/v1/score', { game, score, token, turnstile: 'cf-token', ...extra }, ip ? { ip } : {});

  // /start writes nothing
  const t1 = await startRound('snack-train');
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS c FROM nonces').get().c, 0);
  now += 30000;
  let res = await submit('snack-train', 120, t1, { device: 'deviceAAAAAAAAAAAAAAAAAAAA', time: 28 });
  assert.equal(res.status, 200);
  const first = await res.json();
  assert.equal(first.ok, true); assert.equal(first.rank, 1); assert.equal(first.day, '2026-12-16');
  assert.ok(first.nickname.zh && first.nickname.en);
  // the same token again: refused (nonce used)
  res = await submit('snack-train', 120, t1, { device: 'deviceAAAAAAAAAAAAAAAAAAAA' });
  assert.equal(res.status, 409);
  // same device later: same nickname; another device with a better score goes first
  const t2 = await startRound('snack-train'); now += 30000;
  assert.deepEqual((await (await submit('snack-train', 90, t2, { device: 'deviceAAAAAAAAAAAAAAAAAAAA' })).json()).nickname, first.nickname);
  const t3 = await startRound('snack-train'); now += 30000;
  assert.equal((await (await submit('snack-train', 500, t3, { device: 'deviceBBBBBBBBBBBBBBBBBBBB', ip: '198.51.100.7' })).json()).rank, 1);
  // nothing stored about the address or the device id itself
  const row = DB.raw.prepare('SELECT * FROM scores LIMIT 1').get();
  assert.doesNotMatch(JSON.stringify(row), /203\.0\.113|deviceAAAA/);
  assert.doesNotMatch(JSON.stringify(DB.raw.prepare('SELECT * FROM rate').all()), /203\.0\.113/);

  // top: one row per device, best first, cached
  res = await call('GET', '/v1/top?game=snack-train&day=2026-12-16');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'public, max-age=60');
  const board = await res.json();
  assert.deepEqual(board.entries.map(e => e.score), [500, 120]);
  assert.equal(board.entries[1].time, 28);
  assert.equal(cache.m.size, 1);
  await call('GET', '/v1/top?game=snack-train&day=2026-12-16&junk=1');
  assert.equal(cache.m.size, 1, 'extra parameters do not make new cache entries');
  for (const q of ['game=nope', 'game=snack-train&day=2026-10-01', 'game=snack-train&day=2027-01-01', 'game=snack-train&day=x']) assert.equal((await call('GET', `/v1/top?${q}`)).status, 400, q);

  // a time trial board is lowest first
  const ts = await startRound('sky-hop'); now += 60000;
  assert.equal((await submit('sky-hop', 41.2, ts)).status, 200);

  // refusals that never reach Turnstile
  const before = turnstileCalls.length;
  const t4 = await startRound('snack-train');
  res = await submit('snack-train', 120, t4); assert.equal(res.status, 400, 'too fast');
  now += 30000;
  assert.equal((await submit('snack-train', 1.5, t4)).status, 400);
  assert.equal((await submit('castle-clash', 100, t4)).status, 400, 'token for another game');
  assert.equal((await call('POST', '/v1/score', 'not json')).status, 400);
  assert.equal((await call('POST', '/v1/score', { game: 'snack-train' }, { type: 'text/plain' })).status, 400);
  assert.equal((await call('POST', '/v1/score', { game: 'snack-train', pad: 'x'.repeat(3000) })).status, 400, 'body too big');
  assert.equal((await call('POST', '/v1/start', { game: 'snack-train' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('POST', '/v1/start', { game: 'snack-train' }, { origin: null })).status, 403);
  assert.equal((await call('GET', '/v1/start')).status, 404);
  assert.equal((await call('GET', '/admin')).status, 404);
  assert.equal(turnstileCalls.length, before);
  // Turnstile says no: refused, and the token is still unused
  human = false;
  assert.equal((await submit('snack-train', 120, t4)).status, 403);
  human = true;
  assert.equal((await submit('snack-train', 120, t4)).status, 200);

  // burst limit per address (5 per 10 minutes in this env; this address already sent 4: t1, t2, the time trial, t4)
  const t5 = await startRound('snack-train'); now += 30000;
  assert.equal((await submit('snack-train', 10, t5)).status, 200);
  const t6 = await startRound('snack-train'); now += 30000;
  assert.equal((await submit('snack-train', 10, t6)).status, 429);
  // daily total cap (8 in this env; 6 stored so far): another address fills it
  for (let i = 0; i < 2; i++) { const t = await startRound('paper-boat'); now += 10000; assert.equal((await submit('paper-boat', 9, t, { ip: '192.0.2.1' })).status, 200); }
  const t7 = await startRound('paper-boat'); now += 10000;
  assert.equal((await submit('paper-boat', 9, t7, { ip: '192.0.2.2' })).status, 503);

  // ban a device: its next run is refused
  env.DAILY_WRITE_CAP = '100';
  const player = DB.raw.prepare('SELECT player FROM scores WHERE score = 500').get().player;
  DB.raw.prepare('INSERT INTO banned VALUES (?, ?)').run(player, now);
  const t8 = await startRound('snack-train'); now += 30000;
  assert.equal((await submit('snack-train', 600, t8, { device: 'deviceBBBBBBBBBBBBBBBBBBBB', ip: '198.51.100.7' })).status, 403);

  // kill switches: the flag row, then the environment variable
  DB.raw.prepare("INSERT OR REPLACE INTO flags VALUES ('writes', 'off')").run();
  assert.equal((await call('POST', '/v1/start', { game: 'snack-train' })).status, 503);
  DB.raw.prepare("DELETE FROM flags").run();
  env.WRITES_ENABLED = 'false';
  assert.equal((await call('POST', '/v1/start', { game: 'snack-train' })).status, 503);
  assert.equal((await call('GET', '/v1/top?game=snack-train')).status, 200, 'reading still works');
  // preflight
  assert.equal((await call('OPTIONS', '/v1/score')).status, 204);
  assert.equal((await call('OPTIONS', '/v1/score', undefined, { origin: 'https://evil.example' })).status, 403);

  // the cron forgets runs after 30 days and old counters
  await cleanup(env, NOW + 31 * 86400000);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS c FROM scores').get().c, 0);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS c FROM rate').get().c, 0);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS c FROM nonces').get().c, 0);
});

test('the Worker folder holds no secrets or account ids, and wrangler.toml itself is ignored by git', () => {
  for (const f of ['cloud/leaderboard/worker.js', 'cloud/leaderboard/leaderboard.js', 'cloud/leaderboard/schema.sql', 'cloud/leaderboard/wrangler.toml.example']) {
    const text = read(f);
    assert.doesNotMatch(text, /0x4AAAA[A-Za-z0-9_-]{10,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|account_id\s*=/i, f);
  }
  assert.match(read('.gitignore'), /^\/cloud\/leaderboard\/wrangler\.toml$/m);
  assert.equal(dayKey(NOW), '2026-12-16');
});

test('the Worker entry only has the default export with fetch and scheduled', async () => {
  const entry = await import('../cloud/leaderboard/worker.js');
  assert.deepEqual(Object.keys(entry), ['default']);
  assert.equal(typeof entry.default.fetch, 'function');
  assert.equal(typeof entry.default.scheduled, 'function');
});
