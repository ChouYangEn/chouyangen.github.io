// The colony save: one versioned JSON object in localStorage. Reading never throws: anything odd is dropped field by field,
// and a save that cannot be made sense of as a whole reads as { ok: false, reason: 'corrupt' }. No DOM, so Node tests it.
import { RES, BUILD } from './world.js';

export const SAVE_KEY = 'sproutcrew.colony.v1', BAD_KEY = 'sproutcrew.colony.bad', SAVE_VERSION = 1;
export const SAVE_MAX = 600000;
export const TRAITS = ['swim', 'climb', 'fly', 'fire', 'build', 'fight', 'carry'];
export const MISSION_KINDS = ['bring', 'spawn', 'upgrade', 'night', 'build', 'reach', 'regions', 'kills', 'hut'];
const MODS = ['bridge', 'path', ...Object.keys(BUILD).filter(k => k !== 'bridge' && k !== 'path')];

const num = (v, lo, hi, d = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v, lo, hi, d = lo) => Math.round(num(v, lo, hi, d));
const isInt = (v, lo, hi) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const resObj = (v, hi = 1e7) => { const o = {}; for (const r of RES) o[r] = int(v?.[r], 0, hi, 0); return o; };
const WORLD = 500000;

/** A clean copy of a parsed save, or null when the core of it (seed, revealed land) is not usable. */
export function cleanSave(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.v !== SAVE_VERSION) return null;
  if (!isInt(raw.seed, 0, 0xffffffff)) return null;
  const revealed = arr(raw.revealed, 20000).filter(p => Array.isArray(p) && isInt(p[0], -40000, 40000) && isInt(p[1], -40000, 40000)).map(p => [p[0], p[1]]);
  if (!revealed.length) return null;
  const units = arr(raw.units, 12).filter(u => u && typeof u === 'object' && Number.isFinite(u.x) && Number.isFinite(u.z)).map(u => ({
    k: int(u.k, 0, 63, 0), t: [...new Set(arr(u.t, 2).filter(t => TRAITS.includes(t)))],
    x: num(u.x, -WORLD, WORLD), z: num(u.z, -WORLD, WORLD), hp: num(u.hp, 0.5, 99, 10), en: num(u.en, 0, 100, 100),
  }));
  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const built = {}; for (const b of Object.keys(BUILD)) built[b] = int(st.built?.[b], 0, 1e6, 0);
  const ms = raw.missions && typeof raw.missions === 'object' ? raw.missions : {};
  const active = arr(ms.active, 3).filter(m => m && MISSION_KINDS.includes(m.kind)).map(m => {
    const out = { kind: m.kind, n: int(m.n, 1, 1e6, 1), base: int(m.base, 0, 1e7, 0), reward: resObj(m.reward, 1000) };
    if (m.kind === 'bring') { if (!RES.includes(m.res)) return null; out.res = m.res; }
    if (m.kind === 'build') { if (!Object.hasOwn(BUILD, m.what)) return null; out.what = m.what; }
    if (m.kind === 'reach') { if (!Array.isArray(m.target) || !isInt(m.target[0], -WORLD, WORLD) || !isInt(m.target[1], -WORLD, WORLD)) return null; out.target = [m.target[0], m.target[1]]; }
    return out;
  }).filter(Boolean);
  return {
    v: SAVE_VERSION, seed: raw.seed, at: int(raw.at, 0, 8.64e15, 0),
    time: num(raw.time, 0, 1e8, 0), day: int(raw.day, 1, 1e5, 1), dayT: num(raw.dayT, 0, 1e4, 0), night: raw.night === true,
    res: resObj(raw.res), seen: Object.fromEntries(RES.map(r => [r, raw.seen?.[r] === true || r === 'seed'])),
    stats: {
      got: resObj(st.got), spawned: int(st.spawned, 0, 1e6, 0), upgrades: int(st.upgrades, 0, 1e6, 0), nights: int(st.nights, 0, 1e6, 0),
      built, kills: int(st.kills, 0, 1e7, 0), lost: int(st.lost, 0, 1e6, 0), reached: int(st.reached, 0, 1e6, 0),
    },
    hut: { level: int(raw.hut?.level, 1, 3, 1), hp: num(raw.hut?.hp, 1, 1000, 80) },
    missions: { next: int(ms.next, 0, 1000, 0), gen: int(ms.gen, 0, 1e6, 0), done: int(ms.done, 0, 1e6, 0), active },
    tips: arr(raw.tips, 64).filter(t => typeof t === 'string' && /^[a-z]{1,16}$/.test(t)),
    units,
    mods: arr(raw.mods, 20000).filter(m => Array.isArray(m) && isInt(m[0], -WORLD, WORLD) && isInt(m[1], -WORLD, WORLD) && MODS.includes(m[2])).map(m => [m[0], m[1], m[2]]),
    nodes: arr(raw.nodes, 20000).filter(n => Array.isArray(n) && isInt(n[0], -WORLD, WORLD) && isInt(n[1], -WORLD, WORLD)).map(n => [n[0], n[1], int(n[2], 0, 99, 0), num(n[3], 0, 1e8, 0)]),
    revealed,
    cam: Array.isArray(raw.cam) ? [num(raw.cam[0], -WORLD, WORLD, 0), num(raw.cam[1], -WORLD, WORLD, 0)] : [0, 0],
    gardenT: num(raw.gardenT, 0, 1000, 0),
  };
}
/** Stored text to a save: { ok: true, data } or { ok: false, reason: 'none' | 'corrupt' }. */
export function readSave(text) {
  if (text == null || text === '') return { ok: false, reason: 'none' };
  if (typeof text !== 'string' || text.length > SAVE_MAX) return { ok: false, reason: 'corrupt' };
  let raw;
  try { raw = JSON.parse(text); } catch { return { ok: false, reason: 'corrupt' }; }
  const data = cleanSave(raw);
  return data ? { ok: true, data } : { ok: false, reason: 'corrupt' };
}
