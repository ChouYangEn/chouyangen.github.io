// The rules: economy, construction, training, research, eras, unit AI, combat, waves, camps, fog of war, goals and score.
// No DOM: everything runs in Node too (tests/castle-realm.test.mjs plays whole minutes headless). The page reads G and drains G.ev.
import {
  RES, MAP, START_RES, MAX_POP, T, N, NODE_RES, UNITS, BUILDINGS, ERAS, RESEARCH, CARRY, GATHER_T, FIRST_WAVE, waveGap, PTS,
  canAfford, pay, refund,
} from './defs.js';
import { GameMap } from './map.js';
import { astar, distField, downhill, clearLine, lastWork } from './path.js';
import { waveDef, edgeCell, campGuards } from './waves.js';
import { rng, clamp } from './util.js';

const NN = MAP * MAP;
const BK = 4, BW = MAP / BK;           // spatial hash buckets of 4 × 4 cells
const cellX = c => c % MAP + 0.5, cellZ = c => ((c / MAP) | 0) + 0.5;
const cellAt = (x, z) => (clamp(Math.floor(z), 0, MAP - 1)) * MAP + clamp(Math.floor(x), 0, MAP - 1);

/** The whole game. One at a time; newGame / loadGame replace it. */
export let G = null;

// ---------- setup ----------
function blank(seed) {
  const map = new GameMap(seed);
  return {
    seed: seed >>> 0, map, orig: map.amt.slice(), time: 0, nextId: 1, over: false, overWhy: null,
    res: { ...START_RES }, era: 1, eraUp: null, research: {}, resUp: null,
    units: [], buildings: [], proj: [], byId: new Map(),
    wave: { n: 0, next: FIRST_WAVE, cleared: 0, active: [] },
    stats: { kills: 0, lost: 0, got: { food: 0, wood: 0, stone: 0, gold: 0 }, built: 0, trained: 0, camps: 0, bLost: 0 },
    score: 0, goal: { i: 0, done: 0 }, tips: [],
    explored: new Uint8Array(NN), vis: new Uint8Array(NN), gate: new Uint8Array(NN),
    field: new Float32Array(NN), fieldDirty: true, fieldT: 0, fogT: 0, aiT: 0,
    ev: [], pathQ: [], buckets: Array.from({ length: BW * BW }, () => []),
    R: rng(seed ^ 0xabcdef),
  };
}
/** A new game from a seed: the hall, five workers, the camps and their guards. */
export function newGame(seed) {
  G = blank(seed);
  const [si, sj] = G.map.start;
  const hall = addBuilding('hall', 0, si - 1, sj - 1, true);
  hall.queue = [];
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3; addUnit('worker', 0, si + 0.5 + Math.cos(a) * 2.6, sj + 0.5 + Math.sin(a) * 2.6); }
  addUnit('soldier', 0, si + 0.5, sj + 2.9);
  G.map.camps.forEach((cp, k) => spawnCamp(cp, k));
  // the land around home is known from the start, so the nearby wood, berries, stone and gold show
  for (let j = sj - 17; j <= sj + 17; j++) for (let i = si - 17; i <= si + 17; i++) if ((i - si) ** 2 + (j - sj) ** 2 <= 17 * 17) G.explored[j * MAP + i] = 1;
  updateFog(true);
  G.ev.push({ t: 'start' });
  return G;
}
/** Rebuild a game from a checked save (save.js cleanSave). Returns G, or null when the save does not fit its map. */
export function loadGame(d) {
  G = blank(d.seed);
  const m = G.map;
  for (let k = 0; k < d.nodes.length; k += 2) {
    const c = d.nodes[k], a = d.nodes[k + 1];
    if (!m.res[c] || a >= G.orig[c]) continue;
    m.amt[c] = a; if (a <= 0) { m.res[c] = N.NONE; m.amt[c] = 0; }
  }
  if (d.fog) G.explored.set(d.fog);
  Object.assign(G, { time: d.time, score: d.score, era: d.era, eraUp: d.eraUp, research: { ...d.research } });
  G.res = { ...d.res }; G.stats = { ...d.stats, got: { ...d.stats.got } };
  G.wave = { n: d.wave.n, next: d.wave.next, cleared: d.wave.cleared, active: d.wave.active.slice() };
  G.goal = { i: d.goal.i, done: d.goal.done };
  G.tips = d.tips.slice();
  const ids = d.b.map(x => {
    if (!x) return 0;
    const s = BUILDINGS[x.kind].s;
    for (let j = x.j; j < x.j + s; j++) for (let i = x.i; i < x.i + s; i++) { const c = j * MAP + i; if (m.ter[c] === T.WATER || m.res[c] || m.occ[c]) return 0; }
    const b = addBuilding(x.kind, x.side, x.i, x.j, x.prog >= 1);
    b.prog = x.prog; b.hp = Math.min(b.max, x.hp); b.queue = x.queue.slice(); b.qT = x.qT; b.rally = x.rally; b.tier = x.tier; b.site = x.site; b.chain = x.chain;
    if (x.kind === 'camp') b.max = BUILDINGS.camp.hp + (x.tier - 1) * 320, b.hp = Math.min(b.max, x.hp);
    return b.id;
  });
  if (!G.buildings.some(b => b.kind === 'hall' && b.side === 0 && b.done)) return (G = null);
  if (d.resUp && ids[d.resUp.at]) G.resUp = { key: d.resUp.key, t: d.resUp.t, at: ids[d.resUp.at] };
  for (const x of d.u) {
    const u = addUnit(x.kind, x.side, x.x, x.z);
    if (!u) continue;
    u.hp = Math.min(u.max, x.hp); u.carry = x.carry; u.wave = x.wave; u.gx = x.gx; u.gz = x.gz;
    if (x.camp >= 0 && ids[x.camp]) u.camp = ids[x.camp];
    if (x.job && x.job.type === 'gather' && m.res[x.job.node]) { u.job = { type: 'gather', node: x.job.node, res: NODE_RES[m.res[x.job.node]], ph: x.job.ph, t: 0 }; u.st = 'job'; }
    else if (x.job && x.job.type === 'build' && ids[x.job.b]) { u.job = { type: 'build', b: ids[x.job.b], then: null }; u.st = 'job'; }
    else if (x.st && x.side === 0) { u.st = 'move'; u.am = x.st === 2; goTo(u, x.gx, x.gz); }
    if (u.side === 1 && u.wave) u.st = 'march';
  }
  G.wave.active = G.wave.active.filter(n => G.units.some(u => u.wave === n));
  updateFog();
  return G;
}
function spawnCamp(cp, k) {
  const b = addBuilding('camp', 1, cp.i, cp.j, true);
  b.tier = cp.tier; b.site = k;
  b.max = b.hp = BUILDINGS.camp.hp + (cp.tier - 1) * 320;
  for (const kind of campGuards(cp.tier, G.seed + k * 977)) {
    const a = G.R() * Math.PI * 2, r = 2.4 + G.R() * 1.6;
    const u = addUnit(kind, 1, b.x + Math.cos(a) * r, b.z + Math.sin(a) * r);
    if (!u) continue;
    u.camp = b.id; u.gx = u.x; u.gz = u.z;
  }
  return b;
}

// ---------- entities ----------
export function addUnit(kind, side, x, z) {
  const d = UNITS[kind];
  let c = cellAt(x, z);
  if (!d.fly && !passFor(side)(c)) { c = nearestFree(c, side); if (c < 0) return null; x = cellX(c); z = cellZ(c); }
  const u = {
    id: G.nextId++, kind, side, x, z, hp: d.hp, max: d.hp, yaw: side ? Math.PI : 0, st: 'idle', path: null, pi: 0, fx: x, fz: z,
    tgt: 0, cd: G.R() * 0.5, job: null, carry: null, am: false, gx: x, gz: z, scan: G.R() * 0.4, hitT: -9, atkT: -9, walk: 0, moving: false,
    camp: 0, wave: 0, born: G.time, stuck: 0, lastX: x, lastZ: z, chase: null, dodge: null, wind: 0, sel: false, pend: false, flyY: d.fly ? 1.4 : 0,
  };
  G.units.push(u); G.byId.set(u.id, u);
  return u;
}
export function addBuilding(kind, side, i, j, done = false) {
  const d = BUILDINGS[kind];
  const b = {
    id: G.nextId++, kind, side, i, j, s: d.s, x: i + d.s / 2, z: j + d.s / 2, max: hpMax(kind), hp: 0, done, prog: done ? 1 : 0,
    queue: [], qT: 0, cd: 0, rally: null, hitT: -9, tier: 0, site: -1, resq: null, born: G.time,
  };
  b.hp = done ? b.max : Math.max(1, b.max * 0.08);
  for (let jj = j; jj < j + d.s; jj++) for (let ii = i; ii < i + d.s; ii++) {
    const c = jj * MAP + ii; G.map.occ[c] = b.id; if (d.gate) G.gate[c] = 1;
  }
  G.map.version++; G.fieldDirty = true;
  G.buildings.push(b); G.byId.set(b.id, b);
  // anyone standing on the new footprint steps aside
  for (const u of G.units) if (!UNITS[u.kind].fly && u.x >= i && u.x < i + d.s && u.z >= j && u.z < j + d.s) unstick(u);
  return b;
}
const hpMax = kind => Math.round(BUILDINGS[kind].hp * (G.research.masonry && BUILDINGS[kind].side !== 1 && kind !== 'camp' ? 1.4 : 1) + (kind === 'hall' ? ERAS.slice(2, G.era + 1).reduce((a, e) => a + e.hp, 0) : 0));
function removeEnt(e) { G.byId.delete(e.id); e.dead = true; }

const passP = c => G.map.ter[c] !== T.WATER && G.map.res[c] === N.NONE && (G.map.occ[c] === 0 || G.gate[c] === 1);
const passE = c => G.map.ter[c] !== T.WATER && G.map.res[c] === N.NONE && G.map.occ[c] === 0;
const passFor = side => side ? passE : passP;
function nearestFree(c, side, maxR = 12) {
  const pass = passFor(side), i0 = c % MAP, j0 = (c / MAP) | 0;
  for (let r = 0; r <= maxR; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const i = i0 + di, j = j0 + dj;
    if (i < 0 || j < 0 || i >= MAP || j >= MAP) continue;
    if (pass(j * MAP + i)) return j * MAP + i;
  }
  return -1;
}
function unstick(u) { const c = nearestFree(cellAt(u.x, u.z), u.side); if (c >= 0) { u.x = cellX(c); u.z = cellZ(c); u.path = null; } }

// ---------- helpers the page uses ----------
export const isDone = b => b.done && !b.dead;
export const mine = () => G.units.filter(u => u.side === 0);
export const popCap = () => Math.min(MAX_POP, G.buildings.reduce((a, b) => a + (b.side === 0 && b.done && !b.dead ? BUILDINGS[b.kind].pop || 0 : 0), 0));
export const popUsed = () => G.units.reduce((a, u) => a + (u.side === 0 ? UNITS[u.kind].pop : 0), 0) + G.buildings.reduce((a, b) => a + (b.side === 0 && b.queue.length && b.qT > 0 ? UNITS[b.queue[0]].pop : 0), 0);
export const count = (kind, done = true) => G.buildings.reduce((a, b) => a + (b.kind === kind && b.side === 0 && !b.dead && (!done || b.done) ? 1 : 0), 0);
export const armyOf = () => G.units.filter(u => u.side === 0 && u.kind !== 'worker');
export const idleWorkers = () => G.units.filter(u => u.side === 0 && u.kind === 'worker' && !u.job && u.st === 'idle');
export function buildingAt(c) { const id = G.map.occ[c]; return id ? G.byId.get(id) : null; }
export function unlocked(kind) { return G.era >= BUILDINGS[kind].era; }
export const stat = (u, key) => {
  const d = UNITS[u.kind]; let v = d[key];
  if (u.side !== 0) return v;
  const R = G.research;
  if (key === 'dmg' && !d.ranged) v += (R.blades ? 2 : 0) + (R.steel ? 3 : 0);
  if (key === 'dmg' && u.kind === 'archer' && R.fletch) v += 2;
  if (key === 'rng' && u.kind === 'archer' && R.fletch) v += 1;
  if (key === 'arm' && R.armor) v += 1;
  if (key === 'sp' && u.kind === 'worker' && R.barrow) v *= 1.15;
  return v;
};
const carryMax = () => CARRY + (G.research.barrow ? 5 : 0);

// ---------- placing buildings ----------
/** Why `kind` cannot go at (i, j), or '' when it can. */
export function placeProblem(kind, i, j, ignoreCost = false) {
  const d = BUILDINGS[kind];
  if (!d || d.era > 3) return 'no';
  if (G.era < d.era) return 'era';
  if (d.max && count(kind, false) >= d.max) return 'max';
  if (!ignoreCost && !canAfford(G.res, d.cost)) return 'cost';
  for (let jj = j; jj < j + d.s; jj++) for (let ii = i; ii < i + d.s; ii++) {
    if (ii < 1 || jj < 1 || ii >= MAP - 1 || jj >= MAP - 1) return 'edge';
    const c = jj * MAP + ii;
    if (!G.explored[c]) return 'fog';
    if (G.map.ter[c] === T.WATER || G.map.res[c] || G.map.occ[c]) return 'blocked';
  }
  for (const b of G.buildings) if (b.kind === 'camp' && !b.dead && Math.abs(b.x - (i + d.s / 2)) < 7 && Math.abs(b.z - (j + d.s / 2)) < 7) return 'camp';
  for (const u of G.units) if (u.side === 1 && !u.dead && Math.abs(u.x - (i + d.s / 2)) < d.s / 2 + 2 && Math.abs(u.z - (j + d.s / 2)) < d.s / 2 + 2) return 'enemy';
  return '';
}
/** Pay for and start a building; the given workers (or the nearest idle ones) go and build it. Returns the building or null. */
export function place(kind, i, j, workers = []) {
  if (placeProblem(kind, i, j)) return null;
  pay(G.res, BUILDINGS[kind].cost);
  const b = addBuilding(kind, 0, i, j, false);
  let crew = workers.filter(u => u.kind === 'worker' && !u.dead);
  if (!crew.length) crew = nearestWorkers(b.x, b.z, BUILDINGS[kind].wall ? 1 : 2);
  for (const u of crew) setBuild(u, b, true);
  G.ev.push({ t: 'sfx', k: 'place' });
  return b;
}
/** Wall pieces along a line (each costs its own price); returns how many were placed. */
export function placeLine(kind, i0, j0, i1, j1, workers = []) {
  const cells = lineCells(i0, j0, i1, j1);
  let n = 0, first = null;
  for (const [i, j] of cells) {
    const k = kind === 'gate' && n > 0 ? 'wall' : kind;
    if (placeProblem(k, i, j)) continue;
    pay(G.res, BUILDINGS[k].cost);
    const b = addBuilding(k, 0, i, j, false); n++;
    if (!first) first = b;
    b.chain = true;
  }
  if (first) {
    let crew = workers.filter(u => u.kind === 'worker' && !u.dead);
    if (!crew.length) crew = nearestWorkers(first.x, first.z, 2);
    for (const u of crew) setBuild(u, first, true);
    G.ev.push({ t: 'sfx', k: 'place' });
  }
  return n;
}
export function lineCells(i0, j0, i1, j1) {
  const out = [], n = Math.max(Math.abs(i1 - i0), Math.abs(j1 - j0));
  for (let k = 0; k <= Math.min(n, 40); k++) {
    const i = Math.round(i0 + (i1 - i0) * (n ? k / n : 0)), j = Math.round(j0 + (j1 - j0) * (n ? k / n : 0));
    if (!out.some(p => p[0] === i && p[1] === j)) out.push([i, j]);
  }
  return out;
}
function nearestWorkers(x, z, n) {
  const ws = G.units.filter(u => u.side === 0 && u.kind === 'worker' && !u.dead && !(u.job && u.job.type === 'build'));
  ws.sort((a, b) => (a.job ? 30 : 0) + Math.hypot(a.x - x, a.z - z) - (b.job ? 30 : 0) - Math.hypot(b.x - x, b.z - z));
  return ws.slice(0, n);
}
/** Cancel a building still going up: most of the price comes back. Finished buildings are demolished with nothing back. */
export function demolish(b) {
  if (b.side !== 0 || b.dead) return;
  if (!b.done) refund(G.res, BUILDINGS[b.kind].cost, 0.75);
  if (b.done) refund(G.res, BUILDINGS[b.kind].cost, 0);
  for (const k of b.queue) refund(G.res, UNITS[k].cost);
  destroyBuilding(b, true);
}

// ---------- orders ----------
export function cmdMove(units, x, z, attackMove = false) {
  const list = units.filter(u => u.side === 0 && !u.dead);
  if (!list.length) return false;
  const slots = formation(list, x, z);
  list.forEach((u, k) => {
    clearJob(u);
    u.am = attackMove; u.tgt = 0; u.chase = null;
    const s = slots[k]; u.gx = s[0]; u.gz = s[1];
    u.st = 'move'; goTo(u, s[0], s[1]);
  });
  G.ev.push({ t: 'mark', x, z, am: attackMove });
  return true;
}
/** Spots around a point for a group, one per unit, on walkable cells, nearest first. */
function formation(list, x, z) {
  const out = [], used = new Set(), c0 = cellAt(x, z), i0 = c0 % MAP, j0 = (c0 / MAP) | 0;
  const sorted = list.map((u, k) => [k, Math.hypot(u.x - x, u.z - z)]).sort((a, b) => a[1] - b[1]);
  const res = new Array(list.length);
  let r = 0, ring = [];
  const fill = () => { ring = []; for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (Math.max(Math.abs(di), Math.abs(dj)) === r) ring.push([di, dj]); ring.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); };
  fill();
  for (const [k] of sorted) {
    const fly = UNITS[list[k].kind].fly;
    let spot = null;
    while (!spot && r < 14) {
      while (ring.length) {
        const [di, dj] = ring.shift(), i = i0 + di, j = j0 + dj, c = j * MAP + i;
        if (i < 0 || j < 0 || i >= MAP || j >= MAP || used.has(c)) continue;
        if (!fly && !passP(c)) continue;
        used.add(c); spot = [i + 0.5 + (r === 0 ? x - (i0 + 0.5) : 0), j + 0.5 + (r === 0 ? z - (j0 + 0.5) : 0)]; break;
      }
      if (!spot) { r++; fill(); }
    }
    res[k] = spot || [x, z];
  }
  for (const s of res) out.push(s);
  return out;
}
export function cmdAttack(units, target) {
  const list = units.filter(u => u.side === 0 && !u.dead);
  if (!list.length || !target || target.dead) return false;
  for (const u of list) { clearJob(u); u.tgt = target.id; u.st = 'attack'; u.am = false; u.chase = null; u.path = null; u.gx = u.x; u.gz = u.z; }
  G.ev.push({ t: 'mark', x: target.x, z: target.z, atk: true });
  return true;
}
export function cmdGather(units, c) {
  const kind = G.map.res[c];
  if (!kind) return false;
  const ws = units.filter(u => u.kind === 'worker' && !u.dead);
  for (const u of ws) { clearJob(u); u.job = { type: 'gather', node: c, res: NODE_RES[kind], ph: 'to', t: 0 }; u.st = 'job'; u.path = null; }
  const others = units.filter(u => u.kind !== 'worker');
  if (others.length) cmdMove(others, cellX(c), cellZ(c));
  if (ws.length) G.ev.push({ t: 'mark', x: cellX(c), z: cellZ(c), res: true });
  return ws.length > 0 || others.length > 0;
}
/** Workers help build (or repair) one of our buildings. */
export function cmdBuild(units, b) {
  const ws = units.filter(u => u.kind === 'worker' && !u.dead);
  for (const u of ws) setBuild(u, b, false);
  const others = units.filter(u => u.kind !== 'worker');
  if (others.length) cmdMove(others, b.x, b.z + b.s / 2 + 1);
  return ws.length > 0;
}
function setBuild(u, b, keepOld) {
  const old = keepOld && u.job && u.job.type === 'gather' ? { ...u.job, ph: 'to' } : u.job && u.job.type === 'gather' ? { ...u.job, ph: 'to' } : null;
  clearJob(u);
  u.job = { type: 'build', b: b.id, then: old }; u.st = 'job'; u.path = null;
}
export function cmdStop(units) { for (const u of units) { clearJob(u); u.st = 'idle'; u.path = null; u.tgt = 0; u.am = false; u.gx = u.x; u.gz = u.z; } }
function clearJob(u) {
  if (u.job && u.job.type === 'gather' && u.carry && u.carry.n === 0) u.carry = null;
  u.job = null; u.pend = false;
}
export function setRally(b, x, z) { if (b.side === 0) { b.rally = [x, z]; G.ev.push({ t: 'mark', x, z, rally: true }); } }

/** Queue a unit at a building. */
export function train(b, kind) {
  const d = UNITS[kind];
  if (!b || !b.done || b.side !== 0 || !BUILDINGS[b.kind].trains?.includes(kind)) return 'no';
  if (G.era < d.era) return 'era';
  if (b.queue.length >= 6) return 'full';
  if (!canAfford(G.res, d.cost)) return 'cost';
  pay(G.res, d.cost); b.queue.push(kind);
  if (b.queue.length === 1) b.qT = 0;
  return '';
}
export function untrain(b, k) {
  if (!b || k < 0 || k >= b.queue.length) return;
  refund(G.res, UNITS[b.queue[k]].cost);
  b.queue.splice(k, 1); if (k === 0) b.qT = 0;
}
export function startResearch(key) {
  const r = RESEARCH[key];
  if (!r || G.research[key] || G.resUp) return 'no';
  if (r.need && !G.research[r.need]) return 'need';
  if (G.era < r.era) return 'era';
  const at = G.buildings.find(b => b.kind === r.at && b.side === 0 && b.done && !b.dead);
  if (!at) return 'need';
  if (!canAfford(G.res, r.cost)) return 'cost';
  pay(G.res, r.cost); G.resUp = { key, t: 0, at: at.id };
  return '';
}
export function startEra() {
  const e = ERAS[G.era + 1];
  if (!e || G.eraUp) return 'no';
  if (!canAfford(G.res, e.cost)) return 'cost';
  pay(G.res, e.cost); G.eraUp = { to: G.era + 1, t: 0 };
  return '';
}
/** Call the next wave now: a bonus for every second skipped. */
export function callWave() { if (G.over) return 0; const bonus = Math.round(G.wave.next * 0.5); G.score += bonus; G.wave.next = 0; return bonus; }

// ---------- paths ----------
function goTo(u, x, z) {
  u.fx = x; u.fz = z;
  if (UNITS[u.kind].fly) { u.path = [cellAt(x, z)]; u.pi = 0; return; }
  const goalC = cellAt(x, z);
  requestPath(u, c => c === goalC, x, z);
}
/** Walk next to a building or a node (any free cell touching it). */
function goNear(u, i, j, s) {
  if (UNITS[u.kind].fly) { u.fx = i + s / 2; u.fz = j + s / 2; u.path = [cellAt(u.fx, u.fz)]; u.pi = 0; return; }
  u.fx = null;
  requestPath(u, c => { const a = c % MAP, b = (c / MAP) | 0; return a >= i - 1 && a <= i + s && b >= j - 1 && b <= j + s && !(a >= i && a < i + s && b >= j && b < j + s); }, i + s / 2, j + s / 2);
}
function requestPath(u, goal, tx, tz) {
  if (u.pend) { const q = G.pathQ.find(q => q.u === u); if (q) { q.goal = goal; q.tx = tx; q.tz = tz; u.path = null; return; } }
  u.pend = true; u.path = null;
  G.pathQ.push({ u, goal, tx, tz });
}
/** Close in on a moving target: straight when nothing is in the way, otherwise by a path asked for at most twice a second. */
function chase(u, t, dt) {
  const pass = passFor(u.side);
  if (UNITS[u.kind].fly || clearLine(c => pass(c) || c === cellAt(u.x, u.z), u.x, u.z, t.x, t.z)) { u.path = null; if (u.pend) u.pend = false; if (stepToward(u, t.x, t.z, dt)) return; }
  const end = u.path && u.path.length ? u.path[u.path.length - 1] : -1;
  const stale = end >= 0 && Math.hypot(cellX(end) - t.x, cellZ(end) - t.z) > 1.6;
  if (((!u.path && !u.pend) || stale) && G.time >= (u.repT || 0)) { u.repT = G.time + 0.5 + G.R() * 0.3; goTo(u, t.x, t.z); return; }
  walk(u, dt);
}
function runPaths(maxWork) {
  let work = 0;
  while (G.pathQ.length && work < maxWork) {
    const q = G.pathQ.shift(), u = q.u;
    if (u.dead || !u.pend) continue;
    const pass = passFor(u.side), start = cellAt(u.x, u.z);
    // a near goal gets a small budget: a blocked one is not searched across the whole map
    const far = Math.hypot(q.tx - u.x, q.tz - u.z);
    const p = astar(c => pass(c) || c === start, start, q.goal, q.tx, q.tz, Math.min(7000, 400 + far * far * 5));
    work += lastWork + 20;
    u.pend = false; u.path = p && p.length ? p : null; u.pi = 0; u.stuck = 0;
    if (!p) u.noPath = (u.noPath || 0) + 1; else u.noPath = 0;
  }
}

// ---------- the step ----------
export function step(dt) {
  if (!G || G.over) return;
  G.time += dt;
  rebuildBuckets();
  runPaths(12000);
  economy(dt);
  for (const u of G.units) if (!u.dead) unitStep(u, dt);
  for (const b of G.buildings) if (!b.dead) buildingStep(b, dt);
  projStep(dt);
  separate(dt);
  waves(dt);
  sweep();
  if ((G.fogT -= dt) <= 0) { G.fogT = 0.2; updateFog(); }
  if (G.fieldDirty && (G.fieldT -= dt) <= 0) refreshField();
  goals();
  if (!G.buildings.some(b => b.kind === 'hall' && b.side === 0 && b.done && !b.dead)) { G.over = true; G.overWhy = 'hall'; G.ev.push({ t: 'over' }); }
}
function rebuildBuckets() {
  for (const b of G.buckets) b.length = 0;
  for (const u of G.units) if (!u.dead) G.buckets[clamp(Math.floor(u.z / BK), 0, BW - 1) * BW + clamp(Math.floor(u.x / BK), 0, BW - 1)].push(u);
}
/** Calls fn(u) for every live unit within r of (x, z). */
export function near(x, z, r, fn) {
  const b0 = clamp(Math.floor((x - r) / BK), 0, BW - 1), b1 = clamp(Math.floor((x + r) / BK), 0, BW - 1);
  const c0 = clamp(Math.floor((z - r) / BK), 0, BW - 1), c1 = clamp(Math.floor((z + r) / BK), 0, BW - 1);
  for (let bj = c0; bj <= c1; bj++) for (let bi = b0; bi <= b1; bi++) for (const u of G.buckets[bj * BW + bi]) {
    if (!u.dead && (u.x - x) * (u.x - x) + (u.z - z) * (u.z - z) <= r * r) fn(u);
  }
}
function nearestFoe(u, r) {
  let best = null, bd = r;
  near(u.x, u.z, r, v => {
    if (v.side === u.side || v.hp <= 0) return;
    if (u.side === 0 && !G.vis[cellAt(v.x, v.z)]) return;
    const d = Math.hypot(v.x - u.x, v.z - u.z) + (v.kind === 'worker' ? 1.5 : 0);
    if (d < bd) { bd = d; best = v; }
  });
  return best;
}
function nearestFoeBuilding(x, z, side, r) {
  let best = null, bd = r;
  for (const b of G.buildings) {
    if (b.dead || b.side === side) continue;
    const d = distToB(x, z, b);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
const distToB = (x, z, b) => Math.hypot(Math.max(b.i - x, 0, x - (b.i + b.s)), Math.max(b.j - z, 0, z - (b.j + b.s)));
const isB = e => e && e.s !== undefined;
const reachTo = (u, t) => isB(t) ? distToB(u.x, u.z, t) : Math.hypot(t.x - u.x, t.z - u.z) - UNITS[u.kind].r - UNITS[t.kind].r;

function economy(dt) {
  const farms = G.buildings.reduce((a, b) => a + (b.kind === 'farm' && b.done && !b.dead ? 1 : 0), 0);
  if (farms) { const f = farms * BUILDINGS.farm.food * (G.research.plough ? 2 : 1) * dt; G.res.food += f; G.stats.got.food += f; }
  if (G.eraUp) {
    G.eraUp.t += dt;
    if (G.eraUp.t >= ERAS[G.eraUp.to].time) {
      G.era = G.eraUp.to; G.eraUp = null; G.score += PTS.era * (G.era - 1);
      for (const b of G.buildings) if (b.kind === 'hall' && b.side === 0) { const m = hpMax('hall'); b.hp += m - b.max; b.max = m; }
      G.ev.push({ t: 'era', era: G.era });
    }
  }
  if (G.resUp) {
    const r = RESEARCH[G.resUp.key], at = G.byId.get(G.resUp.at);
    if (!at || at.dead) { refund(G.res, r.cost, 0.5); G.resUp = null; }
    else if ((G.resUp.t += dt) >= r.time) {
      G.research[G.resUp.key] = true; G.score += PTS.research; G.ev.push({ t: 'research', key: G.resUp.key });
      if (G.resUp.key === 'masonry') for (const b of G.buildings) if (b.side === 0) { const m = hpMax(b.kind); b.hp = b.hp * m / b.max; b.max = m; }
      G.resUp = null;
    }
  }
}

function buildingStep(b, dt) {
  const d = BUILDINGS[b.kind];
  if (b.side === 0 && b.done && b.queue.length) {
    const kind = b.queue[0];
    if (b.qT === 0 && popUsed() + UNITS[kind].pop > popCap()) { if (!b.popWarn) { b.popWarn = true; G.ev.push({ t: 'pop' }); } }
    else {
      b.popWarn = false; b.qT += dt;
      if (b.qT >= UNITS[kind].time) {
        b.queue.shift(); b.qT = 0;
        const side = sideCell(b);
        const u = addUnit(kind, 0, side[0], side[1]);
        if (u) {
          G.stats.trained++; G.score += PTS.unit; G.ev.push({ t: 'trained', kind, x: u.x, z: u.z });
          if (b.rally) {
            const rc = cellAt(b.rally[0], b.rally[1]);
            if (kind === 'worker' && G.map.res[rc]) cmdGather([u], rc);
            else { u.st = 'move'; u.gx = b.rally[0]; u.gz = b.rally[1]; goTo(u, b.rally[0], b.rally[1]); }
          } else if (kind === 'worker') autoGather(u);
        }
      }
    }
  }
  if (d.shoot && b.done && (b.cd -= dt) <= 0) {
    const reach = d.shoot.rng + (G.research.fletch && b.kind === 'tower' ? 1 : 0) + (G.research.masonry && b.kind === 'tower' ? 1 : 0);
    let best = null, bd = reach + 0.6;
    near(b.x, b.z, reach + 1, v => { if (v.side !== b.side) { const dd = distToB(v.x, v.z, b); if (dd < bd) { bd = dd; best = v; } } });
    if (best) {
      b.cd = d.shoot.cd;
      const dmg = d.shoot.dmg + (G.research.fletch && b.kind === 'tower' ? 2 : 0) + (b.kind === 'hall' ? (G.era - 1) * 3 : 0);
      shoot('arrow', b.x, b.kind === 'tower' ? 2.2 : 2.6, b.z, best, dmg, b.side, b);
    } else b.cd = 0.25;
  }
}
/** A free cell next to a building (where new units walk out), toward the rally point when there is one. */
function sideCell(b) {
  const tx = b.rally ? b.rally[0] : b.x, tz = b.rally ? b.rally[1] : b.z + 10;
  let best = null, bd = 1e9;
  for (let j = b.j - 1; j <= b.j + b.s; j++) for (let i = b.i - 1; i <= b.i + b.s; i++) {
    if (i >= b.i && i < b.i + b.s && j >= b.j && j < b.j + b.s) continue;
    if (i < 0 || j < 0 || i >= MAP || j >= MAP || !passP(j * MAP + i)) continue;
    // not into a little pocket walled in by other buildings
    const dd = Math.hypot(i + 0.5 - tx, j + 0.5 - tz) + (openArea(j * MAP + i, 40) ? 0 : 1000); if (dd < bd) { bd = dd; best = [i + 0.5, j + 0.5]; }
  }
  return best || [b.x, b.z + b.s / 2 + 0.6];
}
/** True when at least `n` walkable cells connect to c (a quick flood fill that stops early). */
function openArea(c, n) {
  const seen = new Set([c]), q = [c];
  for (let h = 0; h < q.length && seen.size < n; h++) {
    const x = q[h] % MAP, z = (q[h] / MAP) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= MAP || b >= MAP) continue;
      const e = b * MAP + a; if (seen.has(e) || !passP(e)) continue;
      seen.add(e); q.push(e);
    }
  }
  return seen.size >= n;
}
function autoGather(u, near0 = null) {
  const kinds = near0 ? [near0] : [N.TREE, N.BERRY, N.STONE, N.GOLD];
  let best = -1, bd = 14;
  const i0 = Math.floor(u.x), j0 = Math.floor(u.z);
  for (let j = j0 - 14; j <= j0 + 14; j++) for (let i = i0 - 14; i <= i0 + 14; i++) {
    if (i < 0 || j < 0 || i >= MAP || j >= MAP) continue;
    const c = j * MAP + i;
    if (!kinds.includes(G.map.res[c]) || !G.explored[c]) continue;
    const dd = Math.hypot(i - i0, j - j0) + (G.map.res[c] === N.TREE ? 0 : 2);
    if (dd < bd) { bd = dd; best = c; }
  }
  if (best >= 0) { cmdGather([u], best); G.ev.pop(); }
}

// ---------- units ----------
function unitStep(u, dt) {
  const d = UNITS[u.kind];
  u.cd -= dt; u.scan -= dt;
  if (u.wind > 0) { u.wind -= dt; if (u.wind <= 0) landSmash(u); return; }
  if (u.dodge) { const dd = u.dodge; dd.t -= dt; stepToward(u, dd.x, dd.z, dt, 1.3); if (dd.t <= 0) u.dodge = null; return; }
  if (u.side === 0) {
    if (u.kind === 'worker' && u.job) return workerStep(u, dt);
    return fighterStep(u, dt);
  }
  return enemyStep(u, dt);
}
/** Follow the current path; returns true while still walking. */
function walk(u, dt, mult = 1) {
  if (u.pend) return true;
  if (!u.path) return false;
  const sp = stat(u, 'sp') * mult;
  let tx, tz;
  if (u.pi >= u.path.length - 1 && u.fx != null) { tx = u.fx; tz = u.fz; }
  else { const c = u.path[Math.min(u.pi, u.path.length - 1)]; tx = cellX(c); tz = cellZ(c); }
  const dd = Math.hypot(tx - u.x, tz - u.z);
  if (dd < 0.12 || (u.pi < u.path.length - 1 && dd < 0.45)) {
    u.pi++;
    if (u.pi >= u.path.length) { u.path = null; return false; }
    return true;
  }
  const moved = stepToward(u, tx, tz, dt, mult);
  // stuck detection: no real progress for a while, ask again
  if (!moved) { if ((u.stuck += dt) > 0.8) { u.stuck = 0; u.path = null; if (u.fx != null) goTo(u, u.fx, u.fz); return false; } }
  else u.stuck = Math.max(0, u.stuck - dt);
  return true;
}
function stepToward(u, tx, tz, dt, mult = 1) {
  const d = UNITS[u.kind], sp = stat(u, 'sp') * mult;
  let dx = tx - u.x, dz = tz - u.z; const dd = Math.hypot(dx, dz);
  if (dd < 1e-3) return false;
  const s = Math.min(dd, sp * dt); dx /= dd; dz /= dd;
  const nx = u.x + dx * s, nz = u.z + dz * s;
  u.yaw = Math.atan2(dx, dz); u.moving = true; u.walk += s * 3.2;
  if (d.fly) { u.x = clamp(nx, 0.5, MAP - 0.5); u.z = clamp(nz, 0.5, MAP - 0.5); return true; }
  const pass = passFor(u.side), here = cellAt(u.x, u.z);
  const ok = c => c === here || pass(c);
  if (ok(cellAt(nx, nz))) { u.x = nx; u.z = nz; return true; }
  if (ok(cellAt(nx, u.z))) { u.x = nx; return Math.abs(dx) > 0.2; }
  if (ok(cellAt(u.x, nz))) { u.z = nz; return Math.abs(dz) > 0.2; }
  return false;
}

function workerStep(u, dt) {
  const j = u.job;
  if (j.type === 'gather') {
    if (j.ph === 'to') {
      if (!G.map.res[j.node]) { if (!retarget(u)) return; }
      if (!u.path && !u.pend) {
        const i = j.node % MAP, jj = (j.node / MAP) | 0;
        if (Math.abs(u.x - (i + 0.5)) <= 1.25 && Math.abs(u.z - (jj + 0.5)) <= 1.25) { j.ph = 'work'; j.t = 0; j.asked = 0; return; }
        // walked as close as the way allows and still not there: that node cannot be reached, try another one
        if ((u.noPath || 0) > 2 || j.asked >= 2) { u.noPath = 0; j.asked = 0; if (!retarget(u, j.node)) { u.job = null; u.st = 'idle'; } return; }
        j.asked = (j.asked || 0) + 1; goNear(u, i, jj, 1); return;
      }
      walk(u, dt); return;
    }
    if (j.ph === 'work') {
      u.yaw = Math.atan2(cellX(j.node) - u.x, cellZ(j.node) - u.z); u.moving = false;
      if (!G.map.res[j.node]) { if (u.carry && u.carry.n > 0) { j.ph = 'back'; u.path = null; } else if (!retarget(u)) return; else j.ph = 'to'; return; }
      if ((j.t += dt) >= GATHER_T) {
        j.t = 0; u.atkT = G.time;
        const got = G.map.take(j.node, 1);
        if (!u.carry || u.carry.r !== j.res) u.carry = { r: j.res, n: 0 };
        u.carry.n += got;
        if (got) G.ev.push({ t: 'chop', x: cellX(j.node), z: cellZ(j.node), r: j.res });
        if (!G.map.res[j.node]) G.ev.push({ t: 'node', c: j.node });
        if (u.carry.n >= carryMax() || !G.map.res[j.node]) { j.ph = 'back'; u.path = null; }
      }
      return;
    }
    if (j.ph === 'back') {
      const drop = nearestDrop(u.x, u.z, j.res);
      if (!drop) { u.st = 'idle'; u.job = null; return; }
      const gap = distToB(u.x, u.z, drop);
      // a drop-off hemmed in by other buildings still takes the load from as close as one can get
      if (gap < 0.9 || (!u.path && !u.pend && (j.asked >= 1 && gap < 2.6 || (u.noPath || 0) > 2 && gap < 4))) {
        j.asked = 0; u.noPath = 0;
        const n = u.carry ? u.carry.n : 0;
        G.res[j.res] += n; G.stats.got[j.res] += n; u.carry = null;
        if (n) G.ev.push({ t: 'drop', r: j.res, n, x: u.x, z: u.z });
        j.ph = 'to'; u.path = null;
        if (!G.map.res[j.node]) retarget(u);
        return;
      }
      if (!u.path && !u.pend) { if ((u.noPath || 0) > 4) { u.noPath = 0; u.job = null; u.st = 'idle'; return; } j.asked = (j.asked || 0) + 1; goNear(u, drop.i, drop.j, drop.s); return; }
      walk(u, dt);
      return;
    }
  }
  if (j.type === 'build') {
    const b = G.byId.get(j.b);
    if (!b || b.dead || (b.done && b.hp >= b.max)) { finishBuildJob(u, b); return; }
    if (distToB(u.x, u.z, b) < (j.asked >= 2 && !u.path && !u.pend ? 2.2 : 0.95)) {
      u.moving = false; u.yaw = Math.atan2(b.x - u.x, b.z - u.z);
      if ((j.hit = (j.hit || 0) - dt) <= 0) { j.hit = 0.5; u.atkT = G.time; G.ev.push({ t: 'hammer', x: u.x, z: u.z }); }
      if (!b.done) {
        const t = BUILDINGS[b.kind].time;
        b.prog = Math.min(1, b.prog + dt / t);
        b.hp = Math.min(b.max, b.hp + b.max * 0.92 * dt / t);
        if (b.prog >= 1) completeBuilding(b);
      } else b.hp = Math.min(b.max, b.hp + b.max * dt / 40);   // repair
      return;
    }
    if (!u.path && !u.pend) { if ((u.noPath || 0) > 2 || j.asked > 3) { u.noPath = 0; finishBuildJob(u, null); return; } j.asked = (j.asked || 0) + 1; goNear(u, b.i, b.j, b.s); return; }
    walk(u, dt);
  }
}
function finishBuildJob(u, b) {
  const then = u.job && u.job.then;
  u.job = null; u.st = 'idle';
  // the next piece of a wall line nearby
  if (b && b.chain) {
    const next = G.buildings.filter(o => o.chain && !o.done && !o.dead && o.side === 0).sort((a, c) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(c.x - u.x, c.z - u.z))[0];
    if (next && Math.hypot(next.x - u.x, next.z - u.z) < 12) { setBuild(u, next, false); u.job.then = then; return; }
  }
  const other = G.buildings.find(o => o.side === 0 && !o.done && !o.dead && Math.hypot(o.x - u.x, o.z - u.z) < 6);
  if (other) { setBuild(u, other, false); u.job.then = then; return; }
  if (then && G.map.res[then.node]) { u.job = { ...then, ph: 'to' }; u.st = 'job'; u.path = null; return; }
  if (b && (b.kind === 'lumber' || b.kind === 'mine' || b.kind === 'farm')) autoGather(u, b.kind === 'lumber' ? N.TREE : b.kind === 'mine' ? (G.R() < 0.5 ? N.GOLD : N.STONE) : N.BERRY);
}
function completeBuilding(b) {
  b.done = true; b.prog = 1; b.hp = Math.max(b.hp, b.max * 0.98); b.hp = b.max;
  G.stats.built++; G.score += PTS.build;
  G.ev.push({ t: 'built', kind: b.kind, x: b.x, z: b.z, id: b.id });
}
function retarget(u, not = -1) {
  const j = u.job, kind = [null, 'wood', 'stone', 'gold', 'food'].indexOf(j.res);
  let best = -1, bd = 11;
  const i0 = j.node % MAP, j0 = (j.node / MAP) | 0;
  for (let b = j0 - 10; b <= j0 + 10; b++) for (let a = i0 - 10; a <= i0 + 10; a++) {
    if (a < 0 || b < 0 || a >= MAP || b >= MAP) continue;
    const c = b * MAP + a; if (G.map.res[c] !== kind || !G.explored[c] || c === not) continue;
    const dd = Math.hypot(a - u.x, b - u.z) + (not >= 0 ? G.R() * 3 : 0); if (dd < bd) { bd = dd; best = c; }
  }
  if (best < 0) { if (u.carry && u.carry.n) { j.ph = 'back'; return false; } u.job = null; u.st = 'idle'; G.ev.push({ t: 'idleW' }); return false; }
  j.node = best; j.ph = u.carry && u.carry.n >= carryMax() ? 'back' : 'to'; u.path = null;
  return true;
}
function nearestDrop(x, z, r) {
  let best = null, bd = 1e9;
  for (const b of G.buildings) {
    if (b.side !== 0 || !b.done || b.dead || !BUILDINGS[b.kind].drop?.includes(r)) continue;
    const dd = distToB(x, z, b); if (dd < bd) { bd = dd; best = b; }
  }
  return best;
}

/** Our soldiers, archers, knights, catapults (and workers with nothing to do). */
function fighterStep(u, dt) {
  const d = UNITS[u.kind];
  const worker = u.kind === 'worker';
  let t = u.tgt ? G.byId.get(u.tgt) : null;
  if (t && (t.dead || t.hp <= 0)) { t = null; u.tgt = 0; }
  // look around for something to fight
  if (u.scan <= 0) {
    u.scan = 0.3 + G.R() * 0.15;
    const aggro = worker ? 2.2 : d.vis;
    if (!t && (u.st === 'idle' || (u.st === 'move' && u.am))) {
      let f = nearestFoe(u, aggro);
      if (!f && u.am) f = nearestFoeBuilding(u.x, u.z, 0, d.vis);
      if (f) { u.tgt = f.id; t = f; u.retry = 0; if (u.st === 'idle') u.chase = [u.gx, u.gz]; u.path = null; }
    }
    // a closer threat while fighting a building: turn on it
    if (t && isB(t) && u.st !== 'attack') { const f = nearestFoe(u, 3); if (f) { u.tgt = f.id; t = f; u.path = null; } }
    if (t && !isB(t) && !d.ranged) { const f = nearestFoe(u, 1.4); if (f && f !== t && reachTo(u, t) > 1.2) { u.tgt = f.id; t = f; u.path = null; } }
  }
  if (t) {
    // leash: a fight that started from standing guard does not run across the map
    if (u.chase && Math.hypot(u.x - u.chase[0], u.z - u.chase[1]) > 11) { u.tgt = 0; t = null; u.st = 'move'; goTo(u, u.chase[0], u.chase[1]); u.chase = null; return; }
    const reach = stat(u, 'rng'), gap = reachTo(u, t);
    if (gap <= reach + 0.05) {
      u.path = null; u.moving = false; u.yaw = Math.atan2(t.x - u.x, t.z - u.z);
      if (u.cd <= 0) { u.cd = d.cd * (0.92 + G.R() * 0.16); attack(u, t); }
      return;
    }
    if (!isB(t)) { chase(u, t, dt); return; }
    if (!u.path && !u.pend) { if (G.time >= (u.repT || 0)) { u.repT = G.time + 0.6; goNear(u, t.i, t.j, t.s); } else stepToward(u, t.x, t.z, dt); return; }
    walk(u, dt);
    return;
  }
  if (u.st === 'attack') { u.st = 'idle'; u.gx = u.x; u.gz = u.z; }
  if (u.chase) { const [cx, cz] = u.chase; u.chase = null; if (Math.hypot(cx - u.x, cz - u.z) > 1) { u.st = 'move'; goTo(u, cx, cz); } }
  if (u.st === 'move') {
    if (!walk(u, dt) && !u.pend) {
      if (Math.hypot(u.gx - u.x, u.gz - u.z) > 1.2 && (u.retry = (u.retry || 0) + 1) < 3) { goTo(u, u.gx, u.gz); return; }
      u.retry = 0; u.st = 'idle'; u.am = false; u.gx = u.x; u.gz = u.z;
    }
    return;
  }
  u.moving = false;
  // idle: heal near home, idle workers fight back only when hit (handled by scan)
}

function enemyStep(u, dt) {
  const d = UNITS[u.kind];
  let t = u.tgt ? G.byId.get(u.tgt) : null;
  if (t && (t.dead || t.hp <= 0)) { t = null; u.tgt = 0; }
  if (u.scan <= 0) {
    u.scan = 0.45 + G.R() * 0.2;
    if (!d.onlyB) {
      const aggro = u.camp ? 6.5 : 4.5;
      if (!t || isB(t)) { const f = nearestFoe(u, aggro); if (f) { if (!t) u.chase = [u.x, u.z]; u.tgt = f.id; t = f; u.path = null; } }
    }
  }
  if (t) {
    const home = u.camp ? [u.gx, u.gz] : u.chase;
    if (home && !isB(t) && Math.hypot(u.x - home[0], u.z - home[1]) > (u.camp ? 10 : 8)) { u.tgt = 0; t = null; u.path = null; if (u.camp) { u.st = 'home'; goTo(u, u.gx, u.gz); } u.chase = null; return; }
    const gap = reachTo(u, t);
    if (gap <= d.rng + 0.05) {
      u.path = null; u.moving = false; u.yaw = Math.atan2(t.x - u.x, t.z - u.z);
      if (u.cd <= 0) {
        u.cd = d.cd * (0.9 + G.R() * 0.2);
        if (d.splash) { u.wind = 0.65; u.windX = t.x; u.windZ = t.z; G.ev.push({ t: 'warn', x: t.x, z: t.z, r: d.splash + 0.3, d: 0.65 });
          // our people see it coming and hop out of the way, most of the time
          near(t.x, t.z, d.splash + 0.5, v => { if (v.side === 0 && v.kind !== 'catapult' && G.R() < 0.7) { const a = Math.atan2(v.x - t.x, v.z - t.z) + (G.R() - 0.5); v.dodge = { x: v.x + Math.sin(a) * 1.6, z: v.z + Math.cos(a) * 1.6, t: 0.45 }; } });
        } else attack(u, t);
      }
      return;
    }
    if (d.fly) { stepToward(u, t.x, t.z, dt); return; }
    if (!isB(t)) { chase(u, t, dt); return; }
    if (!u.path && !u.pend) { if (G.time >= (u.repT || 0)) { u.repT = G.time + 0.6; goNear(u, t.i, t.j, t.s); } else stepToward(u, t.x, t.z, dt); return; }
    if (!walk(u, dt) && !u.pend) stepToward(u, t.x, t.z, dt);
    return;
  }
  u.chase = null;
  if (u.camp) {   // guards stand by their camp
    if (u.st === 'home') { if (!walk(u, dt) && !u.pend) u.st = 'idle'; return; }
    u.moving = false;
    if (G.R() < dt * 0.15) { u.st = 'home'; const a = G.R() * 6.28; const cp = G.byId.get(u.camp); if (cp) goTo(u, cp.x + Math.cos(a) * 3, cp.z + Math.sin(a) * 3); }
    return;
  }
  // wave units march down the distance field toward our nearest building
  if (d.fly) {
    if (!u.flyT || (u.flyT -= dt) <= 0) { u.flyT = 1.5; const b = nearestFoeBuilding(u.x, u.z, 1, 400); u.flyGoal = b ? b.id : 0; }
    const b = u.flyGoal && G.byId.get(u.flyGoal);
    if (b && !b.dead) { if (distToB(u.x, u.z, b) <= d.rng + 0.3) { u.tgt = b.id; return; } stepToward(u, b.x, b.z, dt); }
    return;
  }
  const here = cellAt(u.x, u.z);
  if (u.path && u.path.length) { if (walk(u, dt)) return; }
  const next = downhill(G.field, here);
  if (next < 0 || !Number.isFinite(G.field[here])) {
    // cut off from every building of ours: after a while it slips out to the nearest open ground (this happens out of sight at the edge)
    u.moving = false;
    if ((u.lost = (u.lost || 0) + dt) > 4) {
      u.lost = 0;
      const i0 = Math.floor(u.x), j0 = Math.floor(u.z);
      outer: for (let r = 1; r <= 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= MAP || j >= MAP) continue;
        const c = j * MAP + i; if (passE(c) && Number.isFinite(G.field[c])) { u.x = i + 0.5; u.z = j + 0.5; u.path = null; break outer; }
      }
    }
    return;
  }
  u.lost = 0;
  const bId = G.map.occ[next];
  if (bId) { const b = G.byId.get(bId); if (b && b.side === 0) { u.tgt = b.id; return; } }
  u.path = [next]; u.pi = 0; u.fx = null;
  walk(u, dt);
}
function landSmash(u) {
  const d = UNITS[u.kind], x = u.windX, z = u.windZ;
  G.ev.push({ t: 'smash', x, z, r: d.splash });
  near(x, z, d.splash + 0.4, v => { if (v.side !== u.side) hurt(v, stat(u, 'dmg'), u); });
  for (const b of G.buildings) if (!b.dead && b.side !== u.side && distToB(x, z, b) < d.splash) hurt(b, stat(u, 'dmg'), u);
}

function attack(u, t) {
  const d = UNITS[u.kind];
  u.atkT = G.time;
  if (d.ranged) { shoot(d.ranged, u.x, 0.7, u.z, t, stat(u, 'dmg'), u.side, u); return; }
  if (d.onlyB && !isB(t)) return;
  hurt(t, stat(u, 'dmg') * (d.vsB && isB(t) ? d.vsB : 1), u);
  G.ev.push({ t: 'sfx', k: 'hit', x: t.x, z: t.z, vis: u.side === 1 || G.vis[cellAt(t.x, t.z)] });
}
function shoot(kind, x, y, z, t, dmg, side, from) {
  const tx = t.x, tz = t.z;
  G.proj.push({ kind, x, y, z, sx: x, sy: y, sz: z, tx, tz, tgt: t.id, dmg, side, from: from.id, t: 0, dur: Math.max(0.25, Math.hypot(tx - x, tz - z) / (kind === 'stone' ? 7 : 16)), arc: kind === 'stone' ? 2.4 : kind === 'pebble' ? 0.8 : 0.5 });
  if (from.s === undefined || from.side === 0) G.ev.push({ t: 'shot', k: kind, x, z });
}
function projStep(dt) {
  for (const p of G.proj) {
    p.t += dt;
    const t = G.byId.get(p.tgt);
    if (t && !t.dead && p.kind !== 'stone') { p.tx = t.x; p.tz = t.z; }
    const f = Math.min(1, p.t / p.dur);
    p.x = p.sx + (p.tx - p.sx) * f; p.z = p.sz + (p.tz - p.sz) * f; p.y = p.sy + (0.6 - p.sy) * f + Math.sin(f * Math.PI) * p.arc;
    if (f >= 1) {
      p.done = true;
      const src = G.byId.get(p.from) || { side: p.side, kind: 'tower' };
      if (p.kind === 'stone') {
        const d = UNITS.catapult;
        G.ev.push({ t: 'smash', x: p.tx, z: p.tz, r: d.splash });
        near(p.tx, p.tz, d.splash + 0.4, v => { if (v.side !== p.side) hurt(v, p.dmg, src); });
        for (const b of G.buildings) if (!b.dead && b.side !== p.side && distToB(p.tx, p.tz, b) < d.splash) hurt(b, p.dmg * d.vsB, src);
      } else if (t && !t.dead) hurt(t, p.dmg, src);
    }
  }
  if (G.proj.some(p => p.done)) G.proj = G.proj.filter(p => !p.done);
}
function hurt(t, dmg, src) {
  if (t.dead || t.hp <= 0) return;
  const arm = isB(t) ? 0 : stat(t, 'arm');
  t.hp -= Math.max(1, dmg - arm); t.hitT = G.time;
  // being hit wakes you up (a busy worker keeps working; a unit walking on a plain move order keeps walking)
  if (!isB(t) && src && src.id && !t.tgt && !UNITS[t.kind].onlyB) {
    const busy = t.kind === 'worker' && t.job;
    if (!busy && (t.side === 1 || t.st === 'idle')) { t.tgt = src.id; if (!t.chase) t.chase = [t.x, t.z]; }
  }
  if (isB(t) && t.kind === 'camp' && src && src.id) for (const g of G.units) if (g.camp === t.id && !g.tgt && !g.dead) g.tgt = src.id;
  if (isB(t) && t.side === 0 && (t.warnT ?? -99) < G.time - 8) { t.warnT = G.time; G.ev.push({ t: 'attacked', x: t.x, z: t.z }); }
  if (!isB(t) && t.side === 0 && (G.unitWarn ?? -99) < G.time - 12) { G.unitWarn = G.time; G.ev.push({ t: 'attacked', x: t.x, z: t.z, unit: true }); }
  if (t.hp <= 0) {
    if (isB(t)) destroyBuilding(t, false, src);
    else killUnit(t, src);
  }
}
function killUnit(u, src) {
  u.hp = 0; removeEnt(u);
  G.ev.push({ t: 'die', kind: u.kind, side: u.side, x: u.x, z: u.z });
  if (u.side === 1) {
    G.stats.kills++; G.score += UNITS[u.kind].pts;
    const bounty = Math.round(UNITS[u.kind].pts / 5); G.res.gold += bounty;
  } else G.stats.lost++;
}
function destroyBuilding(b, quiet, src) {
  b.hp = 0; removeEnt(b);
  for (let j = b.j; j < b.j + b.s; j++) for (let i = b.i; i < b.i + b.s; i++) { const c = j * MAP + i; G.map.occ[c] = 0; G.gate[c] = 0; }
  G.map.version++; G.fieldDirty = true;
  if (b.side === 0 && !quiet) { G.stats.bLost++; }
  if (G.resUp && G.resUp.at === b.id) { G.resUp = null; }
  G.ev.push({ t: 'fall', kind: b.kind, side: b.side, x: b.x, z: b.z, s: b.s, quiet });
  if (b.kind === 'camp') conquer(b);
}
/** A camp falls: its loot, and a flag that becomes our outpost (a drop-off with a wide view). */
function conquer(b) {
  G.stats.camps++; G.score += PTS.camp * b.tier;
  const loot = { food: 60 * b.tier, wood: 80 * b.tier, stone: 40 * b.tier, gold: 70 * b.tier };
  for (const r of RES) G.res[r] += loot[r];
  const o = addBuilding('outpost', 0, b.i, b.j, true);
  o.site = b.site;
  for (const g of G.units) if (g.camp === b.id && !g.dead) { g.camp = 0; g.chase = null; }
  G.ev.push({ t: 'camp', tier: b.tier, x: b.x, z: b.z, loot });
}
function sweep() {
  if (G.units.some(u => u.dead)) G.units = G.units.filter(u => !u.dead);
  if (G.buildings.some(b => b.dead)) G.buildings = G.buildings.filter(b => !b.dead);
}

/** Bodies push each other apart a little, so a group spreads out instead of standing in one spot. */
function separate(dt) {
  for (const u of G.units) {
    if (u.dead || UNITS[u.kind].fly) continue;
    const r = UNITS[u.kind].r;
    let px = 0, pz = 0;
    near(u.x, u.z, 1.2, v => {
      if (v === u || UNITS[v.kind].fly) return;
      const dx = u.x - v.x, dz = u.z - v.z, dd = Math.hypot(dx, dz), want = r + UNITS[v.kind].r;
      if (dd < want && dd > 1e-4) { const k = (want - dd) / dd * (v.moving && !u.moving ? 1.2 : 0.6); px += dx * k; pz += dz * k; }
      else if (dd <= 1e-4) { px += (u.id % 7 - 3) * 0.01; pz += (u.id % 5 - 2) * 0.01; }
    });
    if (!px && !pz) continue;
    const m = Math.min(1, dt * 7), nx = u.x + px * m, nz = u.z + pz * m, pass = passFor(u.side);
    if (pass(cellAt(nx, nz))) { u.x = nx; u.z = nz; }
  }
  // regrow: our units heal slowly near a hall or outpost
  for (const u of G.units) {
    if (u.side !== 0 || u.hp >= u.max || u.tgt) continue;
    for (const b of G.buildings) if ((b.kind === 'hall' || b.kind === 'outpost') && b.side === 0 && b.done && distToB(u.x, u.z, b) < 6) { u.hp = Math.min(u.max, u.hp + 2 * dt); break; }
  }
}

// ---------- waves ----------
function waves(dt) {
  G.wave.next -= dt;
  if (G.wave.next <= 0) {
    const n = ++G.wave.n, def = waveDef(G.seed, n);
    G.wave.next = waveGap(n);
    const sides = [];
    for (const grp of def.groups) {
      const [ei, ej] = edgeCell(grp.side, grp.at);
      const c0 = nearestFree(ej * MAP + ei, 1, 20);
      if (c0 < 0 || !Number.isFinite(G.field[c0])) { const alt = landEdge(); if (alt < 0) continue; grp.c = alt; } else grp.c = c0;
      sides.push(grp.side);
      grp.units.forEach((kind, k) => {
        const a = k * 2.4, r = 0.5 + Math.sqrt(k) * 0.55;
        let x = cellX(grp.c) + Math.cos(a) * r, z = cellZ(grp.c) + Math.sin(a) * r;
        const c = cellAt(x, z);
        if (!passE(c) || !Number.isFinite(G.field[c])) { x = cellX(grp.c) + (G.R() - 0.5) * 0.6; z = cellZ(grp.c) + (G.R() - 0.5) * 0.6; }
        const u = addUnit(kind, 1, x, z);
        if (u) { u.wave = n; u.st = 'march'; }
      });
    }
    G.wave.active.push(n);
    G.ev.push({ t: 'wave', n, boss: def.boss, sides, x: def.groups[0]?.c != null ? cellX(def.groups[0].c) : 0, z: def.groups[0]?.c != null ? cellZ(def.groups[0].c) : 0 });
  }
  // a wave is beaten when none of it is left
  for (const n of G.wave.active.slice()) {
    if (!G.units.some(u => u.wave === n && !u.dead)) {
      G.wave.active = G.wave.active.filter(k => k !== n);
      G.wave.cleared++; G.score += PTS.wave * n;
      G.ev.push({ t: 'cleared', n });
    }
  }
}
function landEdge() {
  for (let k = 0; k < 40; k++) {
    const c = edgeCell((G.R() * 4) | 0, G.R());
    const f = nearestFree(c[1] * MAP + c[0], 1, 20);
    if (f >= 0 && Number.isFinite(G.field[f])) return f;
  }
  return -1;
}
function refreshField() {
  G.fieldDirty = false; G.fieldT = 0.6;
  const src = [];
  for (const b of G.buildings) if (b.side === 0 && !b.dead) for (let j = b.j; j < b.j + b.s; j++) for (let i = b.i; i < b.i + b.s; i++) src.push(j * MAP + i);
  distField(passE, src, G.field);
}

// ---------- fog of war ----------
const discs = new Map();
function disc(r) {
  if (discs.has(r)) return discs.get(r);
  const out = []; for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (di * di + dj * dj <= r * r + r) out.push(di, dj);
  discs.set(r, out); return out;
}
export function updateFog() {
  const vis = G.vis, ex = G.explored; vis.fill(0);
  const stamp = (x, z, r) => {
    const i0 = Math.floor(x), j0 = Math.floor(z), d = disc(r);
    for (let k = 0; k < d.length; k += 2) { const i = i0 + d[k], j = j0 + d[k + 1]; if (i >= 0 && j >= 0 && i < MAP && j < MAP) { const c = j * MAP + i; vis[c] = 1; ex[c] = 1; } }
  };
  for (const u of G.units) if (u.side === 0 && !u.dead) stamp(u.x, u.z, UNITS[u.kind].vis);
  for (const b of G.buildings) if (b.side === 0 && !b.dead) stamp(b.x, b.z, BUILDINGS[b.kind].vis + Math.ceil(b.s / 2));
}

// ---------- goals: a guided start, then endless ones ----------
const SCRIPT = [
  { id: 'gWood', need: () => G.stats.got.wood >= 30, reward: { food: 50 } },
  { id: 'gHouse', need: () => count('house') >= 1, reward: { wood: 50 } },
  { id: 'gWorkers', n: 8, need: () => G.units.filter(u => u.side === 0 && u.kind === 'worker').length >= 8, reward: { food: 60 } },
  { id: 'gDrop', need: () => count('lumber') + count('mine') >= 1, reward: { stone: 50 } },
  { id: 'gBarracks', need: () => count('barracks') >= 1, reward: { gold: 40 } },
  { id: 'gArmy', n: 5, need: () => armyOf().length >= 5, reward: { food: 80 } },
  { id: 'gTower', need: () => count('tower') >= 1, reward: { stone: 60 } },
  { id: 'gWave', n: 1, need: () => G.wave.cleared >= 1, reward: { gold: 80 } },
  { id: 'gCamp', n: 1, need: () => G.stats.camps >= 1, reward: { wood: 120 } },
  { id: 'gEra', n: 2, need: () => G.era >= 2, reward: { stone: 100 } },
  { id: 'gResearch', need: () => Object.keys(G.research).length >= 2, reward: { gold: 100 } },
  { id: 'gEra', n: 3, need: () => G.era >= 3, reward: { gold: 150 } },
];
/** The goal shown now: { id, n, reward, progress? } */
export function currentGoal() {
  const k = G.goal.i;
  if (k < SCRIPT.length) { const s = SCRIPT[k]; return { id: s.id, n: s.n ?? 0, reward: s.reward, k }; }
  const e = k - SCRIPT.length, left = G.buildings.some(b => b.kind === 'camp' && !b.dead);
  const kind = e % 3 === 1 && left ? 'gCamp' : e % 3 === 2 ? 'gPop' : 'gWave';
  const n = kind === 'gWave' ? G.wave.cleared + 2 : kind === 'gCamp' ? G.stats.camps + 1 : Math.min(MAX_POP, (Math.floor(popUsed() / 10) + 2) * 10);
  if (!G.goal.gen || G.goal.gen.k !== k) G.goal.gen = { k, kind, n };
  const gg = G.goal.gen;
  return { id: gg.kind, n: gg.n, reward: { food: 100 + e * 10, wood: 100 + e * 10, gold: 60 + e * 8 }, k };
}
function goalMet(g) {
  if (g.k < SCRIPT.length) return SCRIPT[g.k].need();
  if (g.id === 'gWave') return G.wave.cleared >= g.n;
  if (g.id === 'gCamp') return G.stats.camps >= g.n || !G.buildings.some(b => b.kind === 'camp' && !b.dead);
  if (g.id === 'gPop') return popUsed() >= g.n;
  return false;
}
function goals() {
  if ((G.aiT -= 1) > 0) return;
  G.aiT = 15;
  const g = currentGoal();
  if (goalMet(g)) {
    for (const [r, n] of Object.entries(g.reward)) G.res[r] += n;
    G.score += PTS.goal; G.goal.i++; G.goal.done++;
    G.ev.push({ t: 'goal', id: g.id, n: g.n, reward: g.reward });
  }
}

/** Score breakdown for the end card. */
export function scoreParts() {
  return { total: Math.round(G.score), waves: G.wave.cleared, kills: G.stats.kills, camps: G.stats.camps, era: G.era, built: G.stats.built, time: G.time };
}
/** End the reign by choice (from the pause card). */
export function retire() { if (!G.over) { G.over = true; G.overWhy = 'retire'; G.ev.push({ t: 'over' }); } }

export const internals = { cellAt, cellX, cellZ, distToB, passP, passE, nearestFree, refreshField, hurt, spawnCamp, conquer, completeBuilding, setG: g => { G = g; }, blank, killUnit };
