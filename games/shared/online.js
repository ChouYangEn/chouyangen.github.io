// The online leaderboard on the player's side: the ScoreAdapter described at the end of scores.js, talking to cloud/leaderboard/.
// OFF until games/shared/leaderboard-config.js has an endpoint and a Turnstile site key: createOnline() then returns null, so there is
// no request of any kind and Turnstile is never loaded. scoreboard.js calls it only after the run is saved on this device.
//
// When it is on:
//   - prepare(game)   asks the Worker for a start token (at page load, at GameScores.round(), and again after each submit), at most every 3 s
//   - submit(run)     after a finished round: runs Turnstile (invisible unless Cloudflare wants a click), then POSTs the score with the token
//                     and this device's random id, and keeps the nickname the server gave back
//   - top(game, day)  today's best runs (one per device), for the "Online" tab
// The device id is 16 random bytes kept in localStorage (`gamescores.device`); the server stores only a keyed hash of it, so the same
// device keeps the same nickname. The player can turn uploading off in the panel (`gamescores.online` = 'off'). Any network trouble is
// swallowed: the game and the local board never wait for it or break because of it. No innerHTML; the panel shows names with textContent.
import { LEADERBOARD } from './leaderboard-config.js';

export const DEVICE_KEY = 'gamescores.device';
export const OPT_KEY = 'gamescores.online';
export const NICK_KEY = 'gamescores.nick';
export const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TIMEOUT = 8000;

const LOCAL = ['127.0.0.1', 'localhost'];
/** Is the online board configured for a page at this origin? Needs an https endpoint (http only for a local Worker), a site key and the origin on the list. */
export function isConfigured(config, origin) {
  if (!config || typeof config.endpoint !== 'string' || typeof config.turnstileSiteKey !== 'string') return false;
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(config.turnstileSiteKey)) return false;
  let url;
  try { url = new URL(config.endpoint); } catch { return false; }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL.includes(url.hostname))) return false;
  if (url.search || url.hash || url.username) return false;
  return Array.isArray(config.origins) && config.origins.includes(origin);
}

const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** A new random device id (16 bytes, base64url). */
export const newDeviceId = (random = b => crypto.getRandomValues(b)) => b64u(random(new Uint8Array(16)));
/** The nonce inside a start token (Turnstile is bound to it), or null. The client does not trust the token, it only reads it. */
export function tokenNonce(token) {
  const m = /^v1\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$/.exec(typeof token === 'string' ? token : '');
  if (!m) return null;
  try {
    const s = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const n = JSON.parse(atob(s + '='.repeat((4 - (s.length % 4)) % 4))).n;
    return typeof n === 'string' && /^[A-Za-z0-9_-]{22}$/.test(n) ? n : null;
  } catch { return null; }
}

const plain = (v, max) => (typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, '').slice(0, max) : '');
/** A nickname as the server sent it ({ zh, en }), cleaned; null when unusable. */
export function cleanNick(n) {
  const zh = plain(n?.zh, 24), en = plain(n?.en, 40);
  return zh && en ? { zh, en } : null;
}
/** The /v1/top answer, checked field by field: { day, entries: [{ rank, nickname, score, time?, daily? }] }, or null. */
export function cleanTop(json) {
  if (!json || typeof json !== 'object' || !Array.isArray(json.entries) || typeof json.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(json.day)) return null;
  const entries = [];
  for (const e of json.entries.slice(0, 50)) {
    const nickname = cleanNick(e?.nickname);
    if (!nickname || typeof e.score !== 'number' || !Number.isFinite(e.score) || e.score < 0) continue;
    const row = { rank: entries.length + 1, nickname, score: e.score };
    if (typeof e.time === 'number' && Number.isFinite(e.time) && e.time >= 0) row.time = e.time;
    if (e.daily === true) row.daily = true;
    entries.push(row);
  }
  return { day: json.day, entries };
}

export const words = {
  online: { zh: '線上', en: 'Online' },
  onlineToday: { zh: '線上今日榜（{day}，UTC）', en: 'Online today ({day}, UTC)' },
  loading: { zh: '讀取中…', en: 'Loading…' },
  failed: { zh: '現在連不上線上榜，等一下再試。', en: 'The online board cannot be reached right now. Try again later.' },
  retry: { zh: '再試一次', en: 'Try again' },
  emptyOnline: { zh: '今天還沒有人上榜，搶第一！', en: 'Nobody on today\'s board yet. Be the first!' },
  you: { zh: '你在線上叫「{name}」', en: 'Online you are "{name}"' },
  youNot: { zh: '玩完一局就會拿到線上暱稱（自動產生）。', en: 'Finish a run to get your online nickname (picked for you).' },
  upload: { zh: '把我的分數送到線上榜', en: 'Send my scores to the online board' },
  uploadOn: { zh: '開', en: 'On' },
  uploadOff: { zh: '關', en: 'Off' },
  privacy: {
    zh: '線上榜只存分數、遊戲、日期和一個自動產生的暱稱，不存名字、IP 或帳號；30 天後刪除。送出前用 Cloudflare Turnstile 確認不是機器人。',
    en: 'The online board keeps only the score, game, date and a nickname picked for you; no name, IP address or account. Deleted after 30 days. Cloudflare Turnstile checks you are not a bot before sending.',
  },
  sending: { zh: '正在送到線上榜…', en: 'Sending to the online board…' },
  sent: { zh: '線上今日第 {n} 名 · {name}', en: '#{n} online today · {name}' },
  notSent: { zh: '這局沒有送到線上榜。', en: 'This run did not reach the online board.' },
  closed: { zh: '線上榜暫停收分數。', en: 'The online board is not taking scores right now.' },
};

/** Loads Turnstile's script once (only ever called when the board is on and the player sends a score). */
let turnstileReady = null;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  turnstileReady ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TURNSTILE_SRC;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
    s.onerror = () => { turnstileReady = null; reject(new Error('turnstile')); };
    document.head.append(s);
  });
  return turnstileReady;
}
/** One Turnstile answer for this nonce: invisible unless Cloudflare wants a click, then a small box above the end card. */
async function humanToken(siteKey, nonce) {
  const ts = await loadTurnstile();
  const box = document.createElement('div');
  box.className = 'gs-turnstile';
  box.style.cssText = 'position:fixed;z-index:2147483100;left:50%;bottom:calc(12px + env(safe-area-inset-bottom));transform:translateX(-50%)';
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click']) box.addEventListener(type, e => e.stopPropagation());
  document.body.append(box);
  let id = null;
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 90000);
      const done = f => v => { clearTimeout(timer); f(v); };
      id = ts.render(box, {
        sitekey: siteKey, action: 'score', cData: nonce, appearance: 'interaction-only', 'response-field': false,
        callback: done(resolve), 'error-callback': done(() => reject(new Error('turnstile'))), 'expired-callback': done(() => reject(new Error('expired'))),
      });
    });
  } finally {
    try { if (id != null) ts.remove(id); } catch { /* already gone */ }
    box.remove();
  }
}

/**
 * The adapter, or null when the online board is off. deps (tests): { config, origin, storage, fetchImpl, now, human }.
 */
export function createOnline(deps = {}) {
  const config = deps.config ?? LEADERBOARD;
  const origin = deps.origin ?? (typeof location !== 'undefined' ? location.origin : '');
  if (!isConfigured(config, origin)) return null;
  const storage = deps.storage ?? null, now = deps.now ?? (() => Date.now());
  const fetchImpl = deps.fetchImpl ?? ((...a) => fetch(...a));
  const human = deps.human ?? humanToken;
  const base = config.endpoint.replace(/\/+$/, '');
  const get = k => { try { return storage?.getItem(k) ?? null; } catch { return null; } };
  const set = (k, v) => { try { storage?.setItem(k, v); } catch { /* blocked: this visit only */ } };
  let token = null, tokenGame = '', asked = 0, closed = false;   // closed: the Worker said writes are switched off

  const call = async (path, init = {}) => {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
      const res = await fetchImpl(base + path, { ...init, mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctrl.signal });
      let body = null;
      try { body = await res.json(); } catch { body = null; }
      return { status: res.status, body };
    } finally { clearTimeout(timer); }
  };
  const post = (path, data) => call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const device = () => {
    let id = get(DEVICE_KEY);
    if (!id || !/^[A-Za-z0-9_-]{22}$/.test(id)) { id = newDeviceId(); set(DEVICE_KEY, id); }
    return id;
  };

  const api = {
    get uploading() { return get(OPT_KEY) !== 'off'; },
    setUploading(on) { set(OPT_KEY, on ? 'on' : 'off'); if (!on) token = null; },
    /** The nickname the server gave this device last time, or null. */
    get nickname() { try { return cleanNick(JSON.parse(get(NICK_KEY) ?? 'null')); } catch { return null; } },
    /** Fetch a start token for this game (fresh: a new round started, so replace the old one). Never throws. */
    async prepare(game, fresh = false) {
      if (!api.uploading) return false;
      if (!fresh && token && tokenGame === game) return true;
      if (now() - asked < 3000 && tokenGame === game && !fresh) return !!token;
      asked = now(); tokenGame = game; token = null;
      try {
        const { status, body } = await post('/v1/start', { game });
        closed = status === 503;
        if (status === 200 && typeof body?.token === 'string' && tokenNonce(body.token) && tokenGame === game) token = body.token;
      } catch { /* offline: no token, no online score this round */ }
      return !!token;
    },
    /** Send one finished run. Resolves to { ok: true, rank, nickname } or { ok: false, reason }; never rejects. */
    async submit({ game, score, time, daily }) {
      if (!api.uploading) return { ok: false, reason: 'off' };
      if (!token || tokenGame !== game) return { ok: false, reason: closed ? 'closed' : 'no-token' };
      const used = token;
      token = null;   // one use, whatever happens next
      try {
        const turnstile = await human(config.turnstileSiteKey, tokenNonce(used));
        const run = { game, score, token: used, turnstile, device: device() };
        if (time != null) run.time = time;
        if (daily) run.daily = true;
        const { status, body } = await post('/v1/score', run);
        if (status === 200 && body?.ok) {
          const nickname = cleanNick(body.nickname);
          if (nickname) set(NICK_KEY, JSON.stringify(nickname));
          return { ok: true, rank: Number.isInteger(body.rank) ? body.rank : null, nickname };
        }
        return { ok: false, reason: status === 503 ? 'closed' : typeof body?.error === 'string' ? body.error : `http-${status}` };
      } catch { return { ok: false, reason: 'network' }; }
      finally { api.prepare(game, true); }   // the next round needs its own token
    },
    /** Today's (or a given UTC day's) best runs; null when it cannot be read. */
    async top(game, day) {
      try {
        const q = new URLSearchParams({ game });
        if (day) q.set('day', day);
        const { status, body } = await call(`/v1/top?${q}`);
        return status === 200 ? cleanTop(body) : null;
      } catch { return null; }
    },
  };
  return api;
}
