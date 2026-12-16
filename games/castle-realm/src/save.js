// The saved game, kept small: the map is regrown from its seed, so only what changed is stored (resource nodes that were used,
// the explored land as run lengths, buildings, units, the clock). snapshot() makes the plain object, cleanSave() checks one read
// back from storage field by field (anything odd is dropped or clamped; a save without its core reads as null). No DOM.
import { RES, MAP, UNITS, BUILDINGS, RESEARCH, ERAS } from './defs.js';

export const SAVE_VERSION = 1;
export const SLUG = 'castle-realm';
export const UK = Object.keys(UNITS), BK = Object.keys(BUILDINGS), RK = Object.keys(RESEARCH);
const NN = MAP * MAP;
const r1 = v => Math.round(v * 10) / 10;

/** Explored cells as alternating run lengths (starting with unexplored), base 36, comma separated. */
export function fogPack(a) {
  const out = []; let cur = 0, run = 0;
  for (let k = 0; k < a.length; k++) { const v = a[k] ? 1 : 0; if (v === cur) run++; else { out.push(run.toString(36)); cur = v; run = 1; } }
  out.push(run.toString(36));
  return out.join(',');
}
export function fogUnpack(s, n = NN) {
  const a = new Uint8Array(n);
  if (typeof s !== 'string' || s.length > 200000) return null;
  let k = 0, v = 0;
  for (const part of s.split(',')) {
    const run = parseInt(part, 36);
    if (!Number.isInteger(run) || run < 0 || k + run > n) return null;
    if (v) a.fill(1, k, k + run);
    k += run; v ^= 1;
  }
  return k === n ? a : null;
}

/** The game as a plain object for storage. cam: [x, z, distance] to restore the view. */
export function snapshot(G, cam = [0, 0, 30]) {
  const bIndex = new Map();
  const b = [];
  for (const x of G.buildings) {
    if (x.dead) continue;
    bIndex.set(x.id, b.length);
    b.push([BK.indexOf(x.kind), x.side, x.i, x.j, Math.ceil(x.hp), Math.round(x.prog * 1000), x.queue.map(k => UK.indexOf(k)), r1(x.qT),
      x.rally ? r1(x.rally[0]) : -1, x.rally ? r1(x.rally[1]) : -1, x.tier || 0, x.site ?? -1, x.chain ? 1 : 0]);
  }
  const u = [];
  for (const x of G.units) {
    if (x.dead) continue;
    let job = 0, a1 = 0, a2 = 0;
    if (x.job && x.job.type === 'gather') { job = 1; a1 = x.job.node; a2 = ['to', 'work', 'back'].indexOf(x.job.ph); }
    else if (x.job && x.job.type === 'build' && bIndex.has(x.job.b)) { job = 2; a1 = bIndex.get(x.job.b); }
    const st = x.st === 'move' ? (x.am ? 2 : 1) : 0;
    u.push([UK.indexOf(x.kind), x.side, r1(x.x), r1(x.z), Math.ceil(x.hp), job, a1, Math.max(0, a2), x.carry ? RES.indexOf(x.carry.r) : -1, x.carry ? x.carry.n : 0,
      x.wave || 0, x.camp && bIndex.has(x.camp) ? bIndex.get(x.camp) : -1, r1(x.gx), r1(x.gz), st]);
  }
  const nodes = [];
  for (let c = 0; c < NN; c++) if (G.map.amt[c] !== G.orig[c]) nodes.push(c, G.map.amt[c]);
  return {
    v: SAVE_VERSION, seed: G.seed, time: r1(G.time), score: Math.round(G.score), era: G.era,
    eraUp: G.eraUp ? [G.eraUp.to, r1(G.eraUp.t)] : null,
    research: RK.filter(k => G.research[k]),
    resUp: G.resUp && bIndex.has(G.resUp.at) ? [G.resUp.key, r1(G.resUp.t), bIndex.get(G.resUp.at)] : null,
    res: RES.map(r => Math.floor(G.res[r])),
    wave: [G.wave.n, r1(G.wave.next), G.wave.cleared, ...G.wave.active],
    stats: { kills: G.stats.kills, lost: G.stats.lost, got: RES.map(r => Math.floor(G.stats.got[r])), built: G.stats.built, trained: G.stats.trained, camps: G.stats.camps, bLost: G.stats.bLost },
    goal: [G.goal.i, G.goal.done, G.goal.gen ? G.goal.gen.n : 0],
    tips: G.tips.slice(0, 64),
    b, u, nodes, fog: fogPack(G.explored), cam: cam.map(r1),
  };
}

// ---------- reading back ----------
const isInt = (v, lo, hi) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const num = (v, lo, hi, d = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v, lo, hi, d = lo) => Math.round(num(v, lo, hi, d));
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

/** A checked copy of a parsed save, or null when its core (seed, a hall of ours) is missing or broken. */
export function cleanSave(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.v !== SAVE_VERSION) return null;
  if (!isInt(raw.seed, 0, 0xffffffff)) return null;
  const b = arr(raw.b, 900).filter(x => Array.isArray(x) && isInt(x[0], 0, BK.length - 1) && isInt(x[1], 0, 1) && isInt(x[2], 0, MAP - 1) && isInt(x[3], 0, MAP - 1)).map(x => {
    const kind = BK[x[0]], s = BUILDINGS[kind].s;
    if (x[2] + s > MAP || x[3] + s > MAP) return null;
    if ((kind === 'camp') !== (x[1] === 1)) return null;
    return {
      kind, side: x[1], i: x[2], j: x[3], hp: num(x[4], 1, 1e5, 1), prog: num(x[5], 0, 1000, 1000) / 1000,
      queue: arr(x[6], 6).filter(k => isInt(k, 0, UK.length - 1) && UNITS[UK[k]].from === kind).map(k => UK[k]),
      qT: num(x[7], 0, 120, 0), rally: num(x[8], -1, MAP, -1) >= 0 && num(x[9], -1, MAP, -1) >= 0 ? [num(x[8], 0, MAP), num(x[9], 0, MAP)] : null,
      tier: int(x[10], 0, 5, 0), site: int(x[11], -1, 99, -1), chain: x[12] === 1,
    };
  });
  // drop buildings whose footprints overlap an earlier one
  const occ = new Uint8Array(NN);
  const bs = b.map(x => {
    if (!x) return null;
    const s = BUILDINGS[x.kind].s;
    for (let j = x.j; j < x.j + s; j++) for (let i = x.i; i < x.i + s; i++) if (occ[j * MAP + i]) return null;
    for (let j = x.j; j < x.j + s; j++) for (let i = x.i; i < x.i + s; i++) occ[j * MAP + i] = 1;
    return x;
  });
  if (!bs.some(x => x && x.kind === 'hall' && x.side === 0 && x.prog >= 1)) return null;
  const u = arr(raw.u, 900).filter(x => Array.isArray(x) && isInt(x[0], 0, UK.length - 1) && isInt(x[1], 0, 1) && UNITS[UK[x[0]]].side === x[1]
    && Number.isFinite(x[2]) && Number.isFinite(x[3])).map(x => {
    const job = int(x[5], 0, 2, 0);
    return {
      kind: UK[x[0]], side: x[1], x: num(x[2], 0.5, MAP - 0.5), z: num(x[3], 0.5, MAP - 0.5), hp: num(x[4], 1, 1e4, 1),
      job: job === 1 && isInt(x[6], 0, NN - 1) ? { type: 'gather', node: x[6], ph: ['to', 'work', 'back'][int(x[7], 0, 2, 0)] }
        : job === 2 && isInt(x[6], 0, bs.length - 1) && bs[x[6]] ? { type: 'build', b: x[6] } : null,
      carry: isInt(x[8], 0, RES.length - 1) ? { r: RES[x[8]], n: int(x[9], 0, 40, 0) } : null,
      wave: int(x[10], 0, 1e5, 0), camp: isInt(x[11], 0, bs.length - 1) && bs[x[11]] && bs[x[11]].kind === 'camp' ? x[11] : -1,
      gx: num(x[12], 0.5, MAP - 0.5, num(x[2], 0.5, MAP - 0.5)), gz: num(x[13], 0.5, MAP - 0.5, num(x[3], 0.5, MAP - 0.5)), st: int(x[14], 0, 2, 0),
    };
  });
  const nodes = [];
  const rn = arr(raw.nodes, 2 * NN);
  for (let k = 0; k + 1 < rn.length; k += 2) if (isInt(rn[k], 0, NN - 1) && isInt(rn[k + 1], 0, 65535)) nodes.push(rn[k], rn[k + 1]);
  const fog = fogUnpack(raw.fog);
  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const w = arr(raw.wave, 64);
  const era = int(raw.era, 1, ERAS.length - 1, 1);
  return {
    v: SAVE_VERSION, seed: raw.seed, time: num(raw.time, 0, 1e8, 0), score: int(raw.score, 0, 1e9, 0), era,
    eraUp: Array.isArray(raw.eraUp) && isInt(raw.eraUp[0], 2, ERAS.length - 1) && raw.eraUp[0] === era + 1 ? { to: raw.eraUp[0], t: num(raw.eraUp[1], 0, 600, 0) } : null,
    research: Object.fromEntries(arr(raw.research, RK.length).filter(k => RK.includes(k)).map(k => [k, true])),
    resUp: Array.isArray(raw.resUp) && RK.includes(raw.resUp[0]) && isInt(raw.resUp[2], 0, bs.length - 1) && bs[raw.resUp[2]] ? { key: raw.resUp[0], t: num(raw.resUp[1], 0, 600, 0), at: raw.resUp[2] } : null,
    res: Object.fromEntries(RES.map((r, k) => [r, int(arr(raw.res, 4)[k], 0, 1e7, 0)])),
    wave: { n: int(w[0], 0, 1e5, 0), next: num(w[1], 0, 600, 60), cleared: int(w[2], 0, 1e5, 0), active: w.slice(3).filter(n => isInt(n, 1, 1e5)) },
    stats: {
      kills: int(st.kills, 0, 1e8, 0), lost: int(st.lost, 0, 1e8, 0), got: Object.fromEntries(RES.map((r, k) => [r, int(arr(st.got, 4)[k], 0, 1e9, 0)])),
      built: int(st.built, 0, 1e7, 0), trained: int(st.trained, 0, 1e7, 0), camps: int(st.camps, 0, 1e4, 0), bLost: int(st.bLost, 0, 1e7, 0),
    },
    goal: { i: int(arr(raw.goal, 3)[0], 0, 1e5, 0), done: int(arr(raw.goal, 3)[1], 0, 1e5, 0), n: int(arr(raw.goal, 3)[2], 0, 1e6, 0) },
    tips: arr(raw.tips, 64).filter(t => typeof t === 'string' && /^[a-zA-Z]{1,20}$/.test(t)),
    b: bs, u, nodes, fog, cam: Array.isArray(raw.cam) ? [num(raw.cam[0], 0, MAP, MAP / 2), num(raw.cam[1], 0, MAP, MAP / 2), num(raw.cam[2], 8, 80, 30)] : null,
  };
}

// ---------- a seal against casual edits ----------
// Not security (the code is public): it only tells a save edited by hand in the browser's storage from one the game wrote, so an
// edited game still plays but its score is not put on the scoreboard.
const SALT = 'castle-realm·v1';
export function hashText(s) {
  let h = 0x811c9dc5;
  for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
  return (h >>> 0).toString(36);
}
/** { s: snapshot, h: seal, x: honest flag } ready for storage. `honest` false keeps an already tampered or test game marked. */
export function seal(snap, honest = true) { const body = JSON.stringify(snap); return { s: snap, h: hashText(SALT + body + (honest ? 1 : 0)), x: honest ? 1 : 0 }; }
/** The snapshot inside a stored box and whether it is untouched and honest: { snap, honest } or null. */
export function unseal(box) {
  if (!box || typeof box !== 'object' || !box.s || typeof box.s !== 'object') return null;
  const honest = box.x === 1 && box.h === hashText(SALT + JSON.stringify(box.s) + 1);
  return { snap: box.s, honest };
}
