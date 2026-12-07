// Local scoreboard logic for the small games: no DOM, no network, no libraries, so `node --test` covers it (tests/scores.test.mjs).
// The panel that shows it lives in scoreboard.js; the games hub reads the personal best from here too.
//
// What is kept, per game, in this browser only (localStorage key `gamescores.v1.<slug>`):
//   { v: 1, u: unit, all: [entry…], day: { key: 'YYYY-MM-DD', list: [entry…] } }
//   u    — the unit the runs were measured in (GAMES[slug].unit when saved); a board in another unit is not read (see `was` below)
//   all  — the 10 best runs ever on this device ("歷來 / All-time"; all[0] is the personal best)
//   day  — the 10 best runs of one UTC day ("今日 / Today"); a new day starts an empty list
//   entry — { s: score, t?: seconds (tie-break, fewer wins), at: epoch ms, day: 'YYYY-MM-DD' (UTC), daily?: true, x?: { combo? } }
// Days follow UTC, the same day the daily seed uses, so "today" and "today's run" always agree for everyone.
// Anything odd in storage (not JSON, wrong shape, NaN, huge) is dropped entry by entry; a board that cannot be read starts empty.
//
// A later online leaderboard plugs in beside this, never instead of it: see the ScoreAdapter notes at the end of this file.

export const VERSION = 1;
export const KEY_PREFIX = `gamescores.v${VERSION}.`;
/** Runs kept per list (all-time and today). */
export const MAX = 10;
/** A stored board larger than this is treated as damaged and ignored (10 + 10 entries fit in well under 3 KB). */
export const MAX_BYTES = 8192;
const SCORE_MAX = 1e9, TIME_MAX = 1e6, EXTRA_MAX = 1e6;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The games that keep a scoreboard. order: 'high' (more is better) or 'low' (less is better, e.g. a time trial);
 * unit: how the score reads ('points', 'time' in seconds, 'seeds' with a time tie-break); daily: the game offers "today's run".
 * Adding a game: one line here, then core/README.md "加一個遊戲" step 7.
 * of: this row is another mode of that game (its own board, same page); the page switches with GameScores.mode().
 * was: the unit this game's board used before its unit changed. Boards saved without `u` are taken to be in it, and a board whose unit
 *   is not the current one is read as empty (old best times are not points), so the next run starts a fresh board over it.
 */
export const GAMES = {
  'sky-hop': { order: 'low', unit: 'time', daily: false },
  'tiny-drive': { order: 'high', unit: 'points', daily: false, was: 'time' },
  'paper-boat': { order: 'high', unit: 'points', daily: false },
  'snack-train': { order: 'high', unit: 'points', daily: true },
  'catch-star': { order: 'high', unit: 'points', daily: true },
  'sprout-crew': { order: 'high', unit: 'points', daily: false, was: 'seeds' },
  'sky-hop-patrol': { order: 'high', unit: 'points', daily: true, of: 'sky-hop' },
  'castle-clash': { order: 'high', unit: 'points', daily: true },
  'egg-kitchen': { order: 'high', unit: 'points', daily: true },
  'nest-escape': { order: 'high', unit: 'points', daily: false },
};
export const configOf = slug => (Object.hasOwn(GAMES, slug) ? GAMES[slug] : null);
export const keyOf = slug => KEY_PREFIX + slug;
/** A game's boards: its own slug first, then the rows that are its other modes. */
export const modesOf = slug => (configOf(slug) ? [slug, ...Object.keys(GAMES).filter(k => GAMES[k].of === slug)] : []);

/* ---------- days and the daily seed ---------- */

/** The UTC calendar day of a time, 'YYYY-MM-DD'. */
export function dayKey(when = Date.now()) {
  const d = new Date(typeof when === 'number' ? when : when.getTime());
  return d.toISOString().slice(0, 10);
}
/** A 32-bit hash of a string (FNV-1a, then a murmur3-style finaliser so close inputs land far apart). */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
/** Today's seed for one game: the same number for everyone on the same UTC day, a different one for each game. */
export const dailySeed = (slug, when = Date.now()) => hashString(`${slug}|${dayKey(when)}`);
/** A small seeded generator (mulberry32): returns a function giving numbers in [0, 1), like Math.random. */
export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- entries and boards ---------- */

const num = (v, max) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
const int = (v, max) => (num(v, max) !== null && Number.isInteger(v) ? v : null);

/** One entry as stored, or null when it is not usable. Unknown fields are dropped. */
export function cleanEntry(e, config) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
  const s = num(e.s, config?.unit === 'time' ? TIME_MAX : SCORE_MAX), at = int(e.at, 8.64e15);
  if (s === null || at === null) return null;
  if (config?.unit === 'points' && !Number.isInteger(s)) return null;
  if (config?.unit === 'time' && s === 0) return null;
  const out = { s, at, day: typeof e.day === 'string' && DAY.test(e.day) ? e.day : dayKey(at) };
  const t = num(e.t, TIME_MAX);
  if (t !== null) out.t = t;
  if (e.daily === true) out.daily = true;
  if (e.x && typeof e.x === 'object') {
    const x = {};
    for (const k of ['combo']) { const v = int(e.x[k], EXTRA_MAX); if (v !== null) x[k] = v; }
    if (Object.keys(x).length) out.x = x;
  }
  return out;
}

/** Sort order for one game: the better run first; equal scores go to the faster time, then to the earlier run. */
export function compare(config) {
  const sign = config?.order === 'low' ? 1 : -1;
  return (a, b) => (a.s - b.s) * sign || (a.t ?? Infinity) - (b.t ?? Infinity) || a.at - b.at;
}
/** True when run a beats run b (strictly). */
export const beats = (config, a, b) => !b || compare(config)(a, b) < 0;

const tidy = (list, config) => (Array.isArray(list) ? list : []).map(e => cleanEntry(e, config)).filter(Boolean).sort(compare(config)).slice(0, MAX);

export const emptyBoard = () => ({ v: VERSION, all: [], day: { key: '', list: [] } });

/** A board from stored text: never throws; damaged parts are dropped, a damaged whole gives an empty board. */
export function parseBoard(text, config) {
  if (typeof text !== 'string' || !text || text.length > MAX_BYTES) return emptyBoard();
  let raw;
  try { raw = JSON.parse(text); } catch { return emptyBoard(); }
  if (!raw || typeof raw !== 'object' || raw.v !== VERSION) return emptyBoard();
  if (config && (typeof raw.u === 'string' ? raw.u : config.was ?? config.unit) !== config.unit) return emptyBoard();   // runs in another unit
  const key = typeof raw.day?.key === 'string' && DAY.test(raw.day.key) ? raw.day.key : '';
  return { v: VERSION, all: tidy(raw.all, config), day: { key, list: key ? tidy(raw.day.list, config).filter(e => e.day === key) : [] } };
}
export const serialize = board => JSON.stringify(board);

/** Today's runs (best first): empty once the UTC day has moved on. */
export const todayOf = (board, now = Date.now()) => (board.day.key === dayKey(now) ? board.day.list : []);
/** The personal best on this device, or null. */
export const bestOf = board => board.all[0] ?? null;

/**
 * Adds one finished run. run: { score, time?, daily?, combo? }. A score of 0 (points or seeds) is not a run worth keeping.
 * Returns { board (a new object), entry, rankAll, rankToday (1-based, 0 = not in the top 10), newBest, prevBest } or null for an unusable score.
 */
export function addRun(board, config, run, now = Date.now()) {
  const entry = cleanEntry({ s: run?.score, t: run?.time, at: Math.round(now), day: dayKey(now), daily: run?.daily === true, x: { combo: run?.combo } }, config);
  if (!entry || (config?.unit !== 'time' && entry.s === 0)) return null;
  const cmp = compare(config), prevBest = bestOf(board);
  const place = list => [...list, entry].sort(cmp).slice(0, MAX);
  const all = place(board.all), today = place(todayOf(board, now));
  const next = { v: VERSION, all, day: { key: entry.day, list: today } };
  return { board: next, entry, rankAll: all.indexOf(entry) + 1, rankToday: today.indexOf(entry) + 1, newBest: beats(config, entry, prevBest), prevBest };
}

/* ---------- reading and writing one game's board (storage is localStorage or anything with getItem/setItem/removeItem) ---------- */

export function load(storage, slug) {
  const config = configOf(slug);
  let text = null;
  try { text = storage?.getItem(keyOf(slug)) ?? null; } catch { /* storage blocked */ }
  return parseBoard(text, config);
}
/** Saves a board, marked with the game's unit; false when storage refuses (private mode, full, blocked frame): the run still shows for this visit. */
export function save(storage, slug, board) {
  const unit = configOf(slug)?.unit;
  try { storage.setItem(keyOf(slug), serialize(unit ? { v: board.v, u: unit, all: board.all, day: board.day } : board)); return true; } catch { return false; }
}
/** Records a finished run and saves it. Returns addRun's result plus { saved }, or null. */
export function record(storage, slug, run, now = Date.now()) {
  const config = configOf(slug);
  if (!config) return null;
  const result = addRun(load(storage, slug), config, run, now);
  if (!result) return null;
  return { ...result, saved: save(storage, slug, result.board) };
}
/** "Clear my scores": forgets this game's board on this device. */
export function clear(storage, slug) {
  try { storage.removeItem(keyOf(slug)); return true; } catch { return false; }
}
/** The personal best of a game straight from storage (the games hub uses this), or null. */
export const readBest = (storage, slug) => (configOf(slug) ? bestOf(load(storage, slug)) : null);
/**
 * A game's own older "best" key, carried into the board once so a returning player keeps their record.
 * Only when the board is still empty; the entry has no real date, so it gets at 0 (the panel shows it as "earlier").
 */
export function importLegacy(storage, slug, legacy) {
  const config = configOf(slug);
  if (!config || !legacy || legacy.score == null) return false;
  const board = load(storage, slug);
  if (board.all.length) return false;
  const entry = cleanEntry({ s: Number(legacy.score), t: legacy.time == null ? undefined : Number(legacy.time), at: 0 }, config);
  if (!entry || (config.unit !== 'time' && entry.s <= 0)) return false;
  return save(storage, slug, { ...board, all: [entry] });
}

/* ---------- words ---------- */

const mmss = (sec, tenths) => {
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${tenths ? s.toFixed(1).padStart(4, '0') : String(Math.floor(s)).padStart(2, '0')}`;
};
/** How a score reads: '1,240', '1:23.4' or '12 seeds · 2:05'. */
export function formatScore(config, entry, lang = 'en') {
  if (!entry) return '';
  if (config?.unit === 'time') return mmss(entry.s, true);
  if (config?.unit === 'seeds') {
    const seeds = lang === 'zh' ? `${entry.s} 顆種子` : `${entry.s} seed${entry.s === 1 ? '' : 's'}`;
    return entry.t == null ? seeds : `${seeds} · ${mmss(entry.t, false)}`;
  }
  return Math.round(entry.s).toLocaleString('en-US');
}

/*
 * ScoreAdapter — a later online leaderboard (NOT implemented; nothing here talks to a network).
 * The research in docs/research/20261207-game-scoreboard.md picked Cloudflare Workers + D1 + Turnstile for stage 1. When the owner has an
 * account, a separate module may provide an object of this shape and scoreboard.js would call it after the local record, never before:
 *
 *   submitScore({ game, score, time?, daily, day, startToken, turnstileToken }) → Promise<{ ok: boolean, rank?: number, nickname?: string }>
 *   fetchBoard({ game, day }) → Promise<{ day, entries: [{ nickname, score, time? }] }>   (read-only, top N, cached)
 *
 * Requirements it must meet (from the research; any that cannot be met means no online board):
 *   - Exactly two named POST actions: POST /v1/start (a stateless HMAC start token, no database write) and POST /v1/score; every other path 404.
 *   - One read-only GET /v1/top?game=&day= with a whitelisted game, a day within the last 30, top N only, cached about 60 s.
 *   - No free text from players: the server picks the nickname from a fixed list; the page shows it with textContent only.
 *   - Turnstile verified on the server (siteverify, hostname and action checked, fail closed); test secrets never in production.
 *   - Rate limit keyed on HMAC(daily salt, IP) plus the session nonce, and a daily total write cap in D1.
 *   - Plausibility checks (integer score under a per-game cap, a minimum play time) and a one-use start token (atomic nonce).
 *   - Kill switch: WRITES_ENABLED in the Worker environment (manual), and a flag row in D1/KV for scheduled shut-off.
 *   - No cookies, no accounts, no raw IP or user agent stored; entries kept 30 days; a short privacy note on the page.
 *   - No secrets in this repository (the Turnstile site key is public by design); secrets live in Worker secrets only.
 *   - Origin checked and CORS limited to the portfolio's own origin.
 * Until then the board is this device only, and the panel says so.
 */
