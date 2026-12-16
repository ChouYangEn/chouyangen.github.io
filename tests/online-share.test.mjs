// The player's side of the online board (games/shared/online.js) and the share card (games/shared/share.js). No network: fetch is faked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOnline, isConfigured, tokenNonce, cleanTop, cleanNick, newDeviceId, DEVICE_KEY, OPT_KEY, NICK_KEY, words as onlineWords } from '../games/shared/online.js';
import { LEADERBOARD } from '../games/shared/leaderboard-config.js';
import { GAME_INFO, titleOf, shareUrl, shareData, shareTargets, drawCard, fitSize, CARD_W, words as shareWords } from '../games/shared/share.js';
import { GAMES, gameOf } from '../games/shared/scores.js';
import { signToken } from '../cloud/leaderboard/leaderboard.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const SITE = 'https://chouyangen.github.io';
const ON = { endpoint: 'https://lb.example.workers.dev', turnstileSiteKey: '0x4AAAAAAAtestkey', origins: [SITE] };
function memory() {
  const m = new Map();
  return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

test('the shipped config is off (or, once filled in, a public https endpoint and site key only)', () => {
  const filled = LEADERBOARD.endpoint || LEADERBOARD.turnstileSiteKey;
  if (!filled) assert.equal(isConfigured(LEADERBOARD, SITE), false);
  else assert.equal(isConfigured(LEADERBOARD, SITE), true, 'both values must be filled in and valid');
  assert.doesNotMatch(read('games/shared/leaderboard-config.js'), /secret\s*:|TURNSTILE_SECRET|TOKEN_SECRET\s*=/i);
});

test('off means off: no adapter, and not a single request', () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response('{}'); };
  for (const config of [{ endpoint: '', turnstileSiteKey: '', origins: [SITE] }, { ...ON, endpoint: '' }, { ...ON, turnstileSiteKey: '' },
    { ...ON, endpoint: 'http://lb.example.com' }, { ...ON, endpoint: 'javascript:alert(1)' }, { ...ON, origins: [] }]) {
    assert.equal(createOnline({ config, origin: SITE, fetchImpl, storage: memory() }), null, JSON.stringify(config));
  }
  assert.equal(createOnline({ config: ON, origin: 'https://portal.example', fetchImpl }), null, 'another site never uses the board');
  assert.equal(createOnline({ config: LEADERBOARD.endpoint ? { ...LEADERBOARD, endpoint: '' } : LEADERBOARD, origin: SITE, fetchImpl }), null);
  assert.equal(calls, 0);
  assert.equal(isConfigured({ ...ON, endpoint: 'http://127.0.0.1:8787', origins: ['http://127.0.0.1:8000'] }, 'http://127.0.0.1:8000'), true, 'a local Worker while testing');
});

test('on: start token, Turnstile bound to its nonce, score with the device id, nickname kept, next token fetched', async () => {
  const token = await signToken('s'.repeat(40), { g: 'snack-train', t: 1, n: 'N'.repeat(22) });
  assert.equal(tokenNonce(token), 'N'.repeat(22));
  assert.equal(tokenNonce('v1.bad.sig'), null);
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    if (url.endsWith('/v1/start')) return new Response(JSON.stringify({ ok: true, token }));
    if (url.endsWith('/v1/score')) return new Response(JSON.stringify({ ok: true, rank: 3, nickname: { zh: '快樂的水獺', en: 'Happy Otter' }, day: '2026-12-16' }));
    return new Response(JSON.stringify({ ok: true, day: '2026-12-16', entries: [{ rank: 1, nickname: { zh: '害羞的企鵝', en: 'Shy Penguin' }, score: 500 }] }));
  };
  const asked = [];
  const storage = memory();
  let t = 1e6;
  const online = createOnline({ config: ON, origin: SITE, fetchImpl, storage, now: () => t, human: async (key, nonce) => { asked.push([key, nonce]); return 'cf-ok'; } });
  assert.ok(online);
  assert.equal(await online.prepare('snack-train'), true);
  assert.equal(calls[0].url, 'https://lb.example.workers.dev/v1/start');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.deepEqual(calls[0].body, { game: 'snack-train' });
  t += 500;
  assert.equal(await online.prepare('snack-train'), true);
  assert.equal(calls.length, 1, 'a token already in hand is kept');
  const res = await online.submit({ game: 'snack-train', score: 120, time: 30, daily: true });
  assert.deepEqual(res, { ok: true, rank: 3, nickname: { zh: '快樂的水獺', en: 'Happy Otter' } });
  assert.deepEqual(asked, [['0x4AAAAAAAtestkey', 'N'.repeat(22)]]);
  const sent = calls.find(c => c.url.endsWith('/v1/score')).body;
  assert.deepEqual(Object.keys(sent).sort(), ['daily', 'device', 'game', 'score', 'time', 'token', 'turnstile']);
  assert.equal(sent.device, storage.m.get(DEVICE_KEY));
  assert.match(sent.device, /^[A-Za-z0-9_-]{22}$/);
  assert.deepEqual(online.nickname, { zh: '快樂的水獺', en: 'Happy Otter' });
  assert.ok(storage.m.has(NICK_KEY));
  await new Promise(r => setTimeout(r, 0));
  assert.equal(calls.filter(c => c.url.endsWith('/v1/start')).length, 2, 'a new token for the next round');
  const board = await online.top('snack-train');
  assert.equal(board.entries[0].nickname.en, 'Shy Penguin');
  assert.match(calls.at(-1).url, /\/v1\/top\?game=snack-train$/);
});

test('on, but the player turned uploading off, or the network fails: nothing breaks, nothing is sent', async () => {
  const storage = memory();
  storage.setItem(OPT_KEY, 'off');
  let calls = 0;
  const online = createOnline({ config: ON, origin: SITE, storage, fetchImpl: async () => { calls++; throw new Error('offline'); }, human: async () => 'x' });
  assert.equal(await online.prepare('paper-boat'), false);
  assert.deepEqual(await online.submit({ game: 'paper-boat', score: 3 }), { ok: false, reason: 'off' });
  assert.equal(calls, 0);
  online.setUploading(true);
  assert.equal(await online.prepare('paper-boat', true), false, 'offline: no token');
  assert.deepEqual(await online.submit({ game: 'paper-boat', score: 3 }), { ok: false, reason: 'no-token' });
  assert.equal(await online.top('paper-boat'), null);
});

test('what the server sends back is checked before it is shown', () => {
  assert.equal(cleanTop(null), null);
  assert.equal(cleanTop({ day: 'x', entries: [] }), null);
  const top = cleanTop({ day: '2026-12-16', entries: [
    { nickname: { zh: '快樂的‮水獺', en: 'Happy Otter' }, score: 9 }, { nickname: { zh: '', en: 'x' }, score: 5 }, { nickname: { zh: 'a', en: 'b' }, score: 'NaN' },
    { nickname: { zh: '安靜的狐狸', en: 'Quiet Fox' }, score: 4, time: 12.5, daily: true, extra: '<img>' },
  ] });
  assert.deepEqual(top.entries, [{ rank: 1, nickname: { zh: '快樂的水獺', en: 'Happy Otter' }, score: 9 }, { rank: 2, nickname: { zh: '安靜的狐狸', en: 'Quiet Fox' }, score: 4, time: 12.5, daily: true }]);
  assert.equal(cleanNick({ zh: 'x'.repeat(99), en: 'y' }).zh.length, 24);
  assert.notEqual(newDeviceId(), newDeviceId());
  for (const [k, w] of Object.entries(onlineWords)) assert.ok(w.zh && w.en, k);
});

test('share: every score game has a title and page that match the site data, and the link carries no player data', () => {
  const { projects } = JSON.parse(read('data/lab-projects.json'));
  const bases = [...new Set(Object.keys(GAMES).map(gameOf))];
  assert.deepEqual(Object.keys(GAME_INFO).sort(), bases.sort());
  for (const slug of bases) {
    const p = projects.find(x => x.slug === slug);
    assert.ok(p, slug);
    assert.equal(GAME_INFO[slug].zh, p.title.zh, slug); assert.equal(GAME_INFO[slug].en, p.title.en, slug);
    assert.equal(GAME_INFO[slug].path, p.url, slug);
  }
  assert.equal(shareUrl('sky-hop-patrol'), 'https://chouyangen.github.io/games/sky-hop/?ref=share');
  assert.equal(shareUrl('catch-star'), 'https://chouyangen.github.io/playground/crazy-game/?ref=share');
  assert.deepEqual(titleOf('sky-hop-patrol').mode, { zh: '天空巡邏', en: 'Sky Patrol' });
  assert.equal(titleOf('paper-boat').mode, null);
});

test('share: the post text, the links and the picture', () => {
  const entry = { s: 1240, at: Date.UTC(2026, 11, 16), day: '2026-12-16', n: '小明' };
  const zh = shareData({ slug: 'snack-train', entry, rankToday: 2, rankAll: 5, newBest: true }, 'zh');
  assert.equal(zh.text, '我在「點心小火車」拿到 1,240 分（今日第 2 名）！你能超過我嗎？');
  assert.equal(zh.name, '小明');
  const en = shareData({ slug: 'sky-hop', entry: { s: 42.4, at: 1, day: '2026-12-16' }, rankToday: 1, onlineRank: 3, nickname: { zh: '快樂的水獺', en: 'Happy Otter' } }, 'en');
  assert.equal(en.text, 'I finished Sky Hop · Ring Run in 0:42.4 (#3 online today)! Can you go faster?');
  assert.equal(en.name, 'Happy Otter');
  assert.equal(shareData({ slug: 'nope', entry }, 'en'), null);
  const links = shareTargets(zh);
  assert.deepEqual(links.map(l => l.id), ['line', 'x', 'facebook', 'threads', 'telegram']);
  for (const l of links) { assert.match(l.href, /^https:\/\//); assert.ok(l.href.includes(encodeURIComponent(zh.url)), l.id); }
  assert.ok(links[0].href.startsWith('https://social-plugins.line.me/lineit/share?url='));
  // the picture: drawn on a stand-in context; every piece of text fits the card
  const texts = [];
  const ctx = new Proxy({ font: '10px x', measureText: s => ({ width: String(s).length * Number(/(\d+)px/.exec(ctx.font)[1]) * 0.6 }),
    fillText: (s, x) => texts.push([String(s), x]), createLinearGradient: () => ({ addColorStop() {} }) }, {
    get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; },
  });
  drawCard(ctx, zh);
  const shown = texts.map(([s]) => s);
  for (const want of ['點心小火車', 'Snack Train', '1,240', '新紀錄！', '今日第 2 名', '歷來第 5 名', '玩家　小明', '你能超過我嗎？', 'chouyangen.github.io/games/snack-train', '2026-12-16 UTC']) {
    assert.ok(shown.includes(want), want);
  }
  ctx.font = '10px x';
  assert.ok(fitSize(ctx, 'x'.repeat(200), 900, 200, CARD_W, 20) === 20);
  for (const [k, w] of Object.entries(shareWords)) assert.ok(w.zh && w.en, k);
});

test('the scoreboard, share and in-app code build no HTML from strings; only online.js talks to a network', () => {
  for (const path of ['games/shared/share.js', 'games/shared/scoreboard.js', 'games/shared/online.js']) {
    const code = read(path).replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|import\(/, path);
  }
  for (const path of ['games/shared/share.js', 'games/shared/scoreboard.js']) {
    assert.doesNotMatch(read(path).replace(/^\s*\/\/.*$/gm, ''), /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/, path);
  }
  // online.js loads Turnstile only from inside the adapter (created only when configured), and only from Cloudflare
  const online = read('games/shared/online.js');
  assert.equal(online.match(/createElement\('script'\)/g).length, 1);
  assert.match(online, /TURNSTILE_SRC = 'https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit'/);
  assert.match(read('games/shared/scoreboard.js'), /const online = createOnline\(/);
});

test('when the Worker has writes switched off, the player is told the board is paused', async () => {
  const online = createOnline({ config: ON, origin: SITE, storage: memory(), human: async () => 'x',
    fetchImpl: async () => new Response(JSON.stringify({ ok: false, error: 'off' }), { status: 503 }) });
  assert.equal(await online.prepare('paper-boat'), false);
  assert.deepEqual(await online.submit({ game: 'paper-boat', score: 3 }), { ok: false, reason: 'closed' });
});
