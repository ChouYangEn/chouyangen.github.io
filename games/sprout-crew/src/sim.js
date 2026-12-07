// The game itself, without drawing: sprouts and their orders and jobs, monsters, the colony's resources, day and night, missions, saving.
// main.js draws it and turns clicks into calls here; things the player should hear about go out through `hooks`.
import { clamp, TAU, damp, wrapA, smooth, rng, hash2, ck, ki, kj, cxk, czk, cellOf, octile, DIRS } from './util.js';
import { World, K, F, CS, LEVEL_Y, NODE, BUILD, RES, HUT_CELLS, PAD_CELLS, TUT_I0, TUT_J0, TUT_W, TUT_H } from './world.js';
import { plan, capsOf, canStand, spread, nearest, SPEED, TAKEOFF_T, LAND_T, MAX_E } from './plan.js';
import { SAVE_KEY, BAD_KEY, SAVE_VERSION, TRAITS, readSave } from './save.js';
import { sfx } from './audio.js';
import { CREW, C } from './gfx.js';

export { TRAITS };
export const TRAIT_COST = {
  swim: { seed: 3, wood: 3 }, climb: { seed: 3, stone: 3 }, build: { wood: 3, stone: 2 }, fight: { seed: 4, stone: 2 },
  carry: { seed: 2, wood: 4 }, fly: { crystal: 2, pearl: 1 }, fire: { pearl: 2, crystal: 2 },
};
export const MAX_TRAITS = 2;
export const HUT = [null, { hp: 80, cap: 6, zap: 3 }, { hp: 120, cap: 9, zap: 5, cost: { wood: 8, stone: 6 } }, { hp: 170, cap: 12, zap: 8, cost: { stone: 10, crystal: 3, ember: 3 } }];
export const DAY1 = 210, DAY_LEN = 165, NIGHT_LEN = 55;
export const MOB = {
  gloom: { hp: 8, dmg: 2.0, speed: 1.45, aggro: 6.5, reach: 0.8 },
  beetle: { hp: 14, dmg: 2.6, speed: 1.9, aggro: 4.0, reach: 0.85 },
  imp: { hp: 12, dmg: 3.2, speed: 2.1, aggro: 4.5, reach: 0.8 },
  snapper: { hp: 12, dmg: 3.6, speed: 1.9, aggro: 3.6, reach: 0.95 },
};
const WORK_T = 0.9, BUILD_T = 2.2, MOB_CAP = 40, GARDEN_T = 25;

export const G = {
  mode: 'tut', state: 'title', world: new World('tut'), units: [], mobs: [], clock: 0, RM: false,
  policy: 'mix', tradeoff: 50,
  hut: { x: 0, z: 0, cells: new Set(), pulse: -9, hp: 0, max: 0, level: 1, hitT: -9, zapT: 0 },
  pads: [], tut: { timeLeft: 120, playTime: 0, delivered: 0, total: 0, win: false },
  col: null, buildings: [], pending: new Map(), nextId: 1, nightF: 0, saveState: 'ok', lastSave: 0,
};
/** Things main.js listens to (toasts, sounds that need the DOM, HUD refreshes, the end of a round). */
export const hooks = { toast() { }, tip() { }, hud() { }, crew() { }, tutDone() { }, over() { }, mission() { }, region() { } };
export const lambda = () => (1 - G.tradeoff / 100) * 0.12;   // seconds one unit of leaf energy is worth

// ---------- little effects (data only; main.js draws them) ----------
export const parts = Array.from({ length: 240 }, () => ({ life: 0 }));
let partI = 0;
export function burst(x, y, z, n, col, speed = 1.6, size = 0.12) {
  if (G.RM) n = Math.ceil(n / 3);
  for (let k = 0; k < n; k++) {
    const p = parts[partI++ % parts.length], a = Math.random() * TAU, s = speed * (0.4 + Math.random() * 0.6);
    p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * s; p.vz = Math.sin(a) * s; p.vy = 1.2 + Math.random() * 1.6;
    p.life = p.max = 0.6 + Math.random() * 0.5; p.size = size * (0.7 + Math.random() * 0.6); p.col = col; p.floor = y > 0.05 ? 0.05 : y;
  }
}
export const rings = Array.from({ length: 32 }, () => ({ t: -1 }));
let ringI = 0;
export function ringFx(x, z, col, size = 0.9, y = 0.06) { const r = rings[ringI++ % rings.length]; r.x = x; r.z = z; r.y = y; r.t = 0; r.col = col; r.size = size; }
export const bolts = [];   // hut sparks flying at monsters: { x0, y0, z0, x1, y1, z1, t }

/** Ground height of a cell (top of its tile). */
export function groundY(i, j) {
  const w = G.world, ch = w.at(i, j), l = w.l, k = ch.kind[l];
  return k === K.WATER ? -0.24 : k === K.LAVA ? -0.12 : k === K.BRIDGE ? 0.04 : k === K.VOID ? -1 : ch.lvl[l] * LEVEL_Y;
}
/** Make a tile dip and glow (only when its chunk is on the GPU). */
export function popTile(c, t0, amp, tint) {
  const i = ki(c), j = kj(c), ch = G.world.peek(Math.floor(i / CS), Math.floor(j / CS));
  if (!ch || !ch.gpu) return;
  const l = (j - ch.cj * CS) * CS + (i - ch.ci * CS), s = ch.gpu.slot[l];
  if (s < 0 || !(ch.flags[l] & (F.LAND | F.WATER | F.LAVA))) return;
  const I = ch.gpu.inst, o = s * 16, liquid = ch.kind[l] === K.WATER || ch.kind[l] === K.LAVA;
  I[o + 7] = G.RM || liquid ? 0 : amp; I[o + 8] = t0;
  if (tint && !liquid) { I[o + 9] = t0; I[o + 12] = tint[0]; I[o + 13] = tint[1]; I[o + 14] = tint[2]; }
  ch.gpu.dirty = true;
}
export function ripple(x, z, rad, amp, tint) {
  const r = Math.ceil(rad);
  for (let j = Math.floor(z) - r; j <= Math.floor(z) + r; j++) for (let i = Math.floor(x) - r; i <= Math.floor(x) + r; i++) {
    const d = Math.hypot(i + 0.5 - x, j + 0.5 - z);
    if (d < rad) popTile(ck(i, j), G.clock + d * 0.07, amp * (1 - d / rad * 0.6), G.mode === 'tut' ? tint : null);   // colony ripples pop without a lingering tint
  }
}

// ---------- sprouts ----------
const maxHpOf = traits => traits.includes('fight') ? 18 : 10;
export function makeUnit(c, k, traits = []) {
  const u = {
    id: G.nextId++, k, col: CREW[k % CREW.length], traits: traits.slice(), x: cxk(c), z: czk(c), cell: c, gy: 0, yaw: 0.6,
    path: [], modes: [], pi: 0, goal: -1, carry: null, sel: false, hop: 0, hopY: 0, moving: false, squash: 0, wander: 3 + k * 1.3, lift: 0,
    mode: 0, flyV: 0, morph: 0, en: MAX_E, spin: 0, hp: 10, maxHp: 10, hurtT: -9, hitT: -9, job: null, atk: 0, cp: null,
  };
  u.maxHp = u.hp = maxHpOf(u.traits); u.gy = groundY(ki(c), kj(c)); refreshCaps(u);
  return u;
}
export function refreshCaps(u) { u.cp = capsOf(u.traits, G.world, !!u.carry); }
const isHome = c => G.hut.cells.has(c) || G.pads.includes(c);
export const selected = () => G.units.filter(u => u.sel);
export const planFor = (u, goal, pol = G.policy) => plan(G.world, u.cp, u.cell, goal, pol, lambda(), u.mode);
const standOk = list => f => list.some(u => canStand(f, u.cp));

/** [{ u, goal, p, short }] for the sprouts in list heading to target; each gets its own cell near it. */
export function assign(list, target, pol = G.policy) {
  const w = G.world;
  const home = isHome(target);
  let goal = home ? G.pads[0] : nearest(w, target, standOk(list));
  if (goal < 0) return [];
  const skip = new Set(G.units.filter(u => !list.includes(u)).map(u => u.moving ? u.goal : u.cell));
  let spots;
  if (home) {
    const byNear = G.pads.slice().sort((a, b) => octile(a, target) - octile(b, target));
    goal = byNear[0];
    spots = [...byNear.filter(c => !skip.has(c)), ...spread(w, goal, list.length + G.pads.length, skip, standOk(list)).filter(c => !G.pads.includes(c))].slice(0, list.length);
  } else spots = spread(w, goal, list.length, skip, standOk(list));
  const out = [], free = list.slice();
  for (const s of spots) {
    let bi = 0, bd = 1e9;
    free.forEach((u, n) => { const d = octile(u.cell, s) + (canStand(w.flags(ki(s), kj(s)), u.cp) ? 0 : 1000); if (d < bd) { bd = d; bi = n; } });
    const u = free.splice(bi, 1)[0]; if (!u) break;
    let s2 = s;
    if (!canStand(w.flags(ki(s), kj(s)), u.cp)) s2 = nearest(w, s, f => canStand(f, u.cp), 6);
    if (s2 < 0) { out.push({ u, goal: s, p: null, short: false }); continue; }
    let p = planFor(u, s2, pol), short = false;
    if (p && p.energy > u.en + 0.01) { short = true; p = pol === 'glide' ? null : planFor(u, s2, 'walk'); }
    out.push({ u, goal: s2, p, short });
  }
  return out;
}
/** Put a sprout on a planned route. */
function setPath(u, p, goal) {
  const back = Math.hypot(u.x - cxk(u.cell), u.z - czk(u.cell)) > 0.08;
  u.path = back ? [u.cell, ...p.cells] : p.cells; u.modes = back ? [u.mode, ...p.modes] : p.modes;
  u.pi = 0; u.goal = goal; u.morph = 0; u.moving = u.path.length > 0 || u.mode === 1;
  if (!u.moving) arrive(u);
}
function stopUnit(u) {
  if (u.mode === 1) { u.path = []; u.modes = []; u.pi = 0; u.moving = true; return; }   // land first
  const back = Math.hypot(u.x - cxk(u.cell), u.z - czk(u.cell)) > 0.08;
  u.path = back ? [u.cell] : []; u.modes = back ? [0] : []; u.pi = 0; u.goal = u.cell; u.moving = back;
}
/** Walk (or glide) to a tile. Returns true when at least one sprout got a route. */
export function order(list, target, quiet) {
  if (!list.length) return false;
  const plans = assign(list, target);
  let any = false, short = false;
  for (const { u, goal, p, short: sh } of plans) {
    short ||= sh;
    if (!p) continue;
    setPath(u, p, goal); any = true;
  }
  if (short && !quiet) hooks.toast(G.policy === 'glide' ? 'tooFar' : 'noEnergy', 1.8);
  if (any && !quiet) {
    const g = plans.find(x => x.p)?.goal ?? plans[0].goal; ringFx(cxk(g), czk(g), [1, 1, 1], 0.8);
    sfx.order();
  }
  return any;
}
export function sendHome(list) {
  const who = list.length ? list : G.units.filter(u => u.carry);
  clearJobs(who);
  return order(who, G.pads[0]);
}
function arrive(u) {
  u.moving = false; u.squash = 1; ringFx(u.x, u.z, u.col, 0.7, u.gy + 0.06);
  if (!G.RM) burst(u.x, u.gy + 0.4, u.z, 5, u.col, 1.0, 0.08);
}
const TRAIL = [0.97, 0.93, 0.8];
function enterCell(u, c) {
  u.cell = c;
  popTile(c, G.clock, u.mode ? 0 : 0.13, G.mode === 'tut' ? u.col : TRAIL);   // the colony's busy paths wear in pale, not in crew colours (gold means home)
  const w = G.world, i = ki(c), j = kj(c);
  if (G.mode === 'tut') {
    const n = w.node(i, j);
    if (n && n.amt > 0 && !u.carry && G.state === 'play') {
      n.amt = 0; u.carry = { res: 'seed', n: 1, node: n }; u.lift = 1; refreshCaps(u);
      sfx.pick(u.k); burst(u.x, 0.5 + u.flyV * 0.6, u.z, 10, C.seedHi, 1.4, 0.1); hooks.toast('got', 1.4); hooks.crew();
    }
    if (w.kind(i, j) === K.PAD && u.carry && G.state === 'play') {
      u.carry = null; refreshCaps(u); G.tut.delivered++;
      G.hut.pulse = G.clock; ripple(cxk(c), czk(c), 4.5, 0.18, C.pad);
      burst(G.hut.x, 1.8, G.hut.z, 16, C.seedHi, 2.0, 0.13); sfx.home(); hooks.hud(true); hooks.crew();
      if (G.tut.delivered === G.tut.total) finishTut(true);
    }
    return;
  }
  if ((w.flags(i, j) & F.PAD) && u.carry && u.mode === 0) deposit(u, c);
}

// ---------- jobs: gather, build, attack ----------
export function clearJob(u) {
  const j = u.job;
  if (!j) return;
  if (j.type === 'build' && !j.done) { refund(j.cost); G.pending.delete(j.cell); }
  u.job = null;
}
export function clearJobs(list) { for (const u of list) clearJob(u); }
/** Right-click / tap with sprouts picked: on a monster attack it, on a resource gather it, otherwise walk there. */
export function command(list, c, mob) {
  if (!list.length) return false;
  if (G.mode === 'colony') {
    if (mob) return attack(list, mob);
    const n = G.world.node(ki(c), kj(c));
    if (n) return gather(list, n);
  }
  clearJobs(list);
  return order(list, c);
}
const canGather = (u, n) => { const need = NODE[n.type].need; return !need || u.traits.includes(need); };
export function gather(list, n) {
  const able = list.filter(u => canGather(u, n));
  if (!able.length) { hooks.toast({ k: 'needTrait', v: { t: traitName(NODE[n.type].need) } }, 2); sfx.no(); return false; }
  if (n.amt <= 0) { hooks.toast('nodeEmpty', 1.8); sfx.no(); return false; }
  let any = false;
  for (const u of able) {
    clearJob(u);
    u.job = { type: 'gather', node: n, phase: 'go', t: 0, spot: -1 };
    if (u.carry && u.carry.res !== n.res) { u.job.phase = 'back'; any = goHome(u) || any; continue; }
    if (goToNode(u, n, able)) any = true; else u.job = null;
  }
  if (!any) { hooks.toast('unreachable', 1.6); sfx.no(); return false; }
  if (able.length < list.length) hooks.toast({ k: 'needTrait', v: { t: traitName(NODE[n.type].need) } }, 2);
  ringFx(cxk(n.c), czk(n.c), [1, 1, 1], 0.9, groundY(n.i, n.j) + 0.06); sfx.order();
  hooks.tip('gather');
  return true;
}
/** Free cells next to a node where this sprout can stand, nearest first. */
function workSpots(u, n, mates = []) {
  const w = G.world, out = [];
  const taken = new Set(G.units.filter(v => v !== u && v.job && v.job.node === n).map(v => v.job.spot));
  for (const [di, dj] of DIRS) {
    const i = n.i + di, j = n.j + dj, c = ck(i, j);
    if (!canStand(w.flags(i, j), u.cp)) continue;
    out.push({ c, d: octile(u.cell, c) + (taken.has(c) ? 3 : 0) + Math.abs(groundY(i, j) - groundY(n.i, n.j)) });
  }
  return out.sort((a, b) => a.d - b.d).map(o => o.c);
}
function goToNode(u, n, mates) {
  if (isNextTo(u, n)) { u.job.spot = u.cell; return true; }
  for (const s of workSpots(u, n, mates).slice(0, 4)) {
    let p = planFor(u, s);
    if (p && p.energy > u.en + 0.01) p = planFor(u, s, 'walk');
    if (p) { setPath(u, p, s); u.job.spot = s; return true; }
  }
  return false;
}
const isNextTo = (u, n) => !u.moving && Math.max(Math.abs(ki(u.cell) - n.i), Math.abs(kj(u.cell) - n.j)) === 1 && Math.hypot(u.x - cxk(u.cell), u.z - czk(u.cell)) < 0.1;
/** Walk to the nearest golden tile (hut pads or an outpost) to drop things off. */
function goHome(u) {
  const pads = G.pads.slice().sort((a, b) => octile(a, u.cell) - octile(b, u.cell));
  for (const pc of pads.slice(0, 3)) {
    let p = planFor(u, pc);
    if (p && p.energy > u.en + 0.01) p = planFor(u, pc, 'walk');
    if (p) { setPath(u, p, pc); return true; }
  }
  return false;
}
function deposit(u, c) {
  const col = G.col, it = u.carry;
  col.res[it.res] += it.n; col.stats.got[it.res] += it.n; col.seen[it.res] = true;
  u.carry = null; refreshCaps(u);
  const x = cxk(c), z = czk(c);
  G.hut.pulse = G.clock; ripple(x, z, 3.2, 0.14, C.pad); burst(x, 0.9, z, 8, C.seedHi, 1.4, 0.1); sfx.home();
  hooks.hud(it.res); hooks.crew();
  checkMissions();
}
/** Another node of the same kind close by that this sprout can take from. */
function nextNode(u, type, near) {
  const w = G.world; let best = null, bd = 1e9;
  for (let j = near.j - 9; j <= near.j + 9; j++) for (let i = near.i - 9; i <= near.i + 9; i++) {
    const ch = w.at(i, j); if (!ch.revealed) continue;
    const n = ch.nodes.get(w.l);
    if (!n || n.amt <= 0 || NODE[n.type].res !== NODE[type].res || !canGather(u, n)) continue;
    const d = Math.hypot(i - near.i, j - near.j); if (d < bd) { bd = d; best = n; }
  }
  return best;
}
function stepJob(u, dt) {
  const j = u.job;
  if (!j) return;
  if (j.type === 'gather') {
    const n = j.node;
    if (j.phase === 'go') {
      if (u.moving) return;
      if (n.amt <= 0) { const m = nextNode(u, n.type, n); if (m) { j.node = m; if (!goToNode(u, m)) u.job = null; } else { u.job = null; hooks.toast('nodeGone', 1.6); } return; }
      if (isNextTo(u, n)) { j.phase = 'work'; j.t = WORK_T; return; }
      if (!goToNode(u, n)) { u.job = null; hooks.toast('unreachable', 1.4); }
    } else if (j.phase === 'work') {
      u.yaw += wrapA(Math.atan2(cxk(n.c) - u.x, czk(n.c) - u.z) - u.yaw) * Math.min(1, dt * 10);
      if (n.amt <= 0) { j.phase = u.carry ? 'back' : 'go'; if (u.carry && !goHome(u)) u.job = null; return; }
      const before = j.t; j.t -= dt;
      if (Math.floor(before / 0.3) !== Math.floor(j.t / 0.3)) { u.squash = 0.6; sfx.work(u.k); if (!G.RM) burst(cxk(n.c), groundY(n.i, n.j) + 0.5, czk(n.c), 2, NODE_COL[n.res], 0.9, 0.07); }
      if (j.t > 0) return;
      n.amt--; u.lift = 1;
      if (n.amt <= 0) n.regrowAt = G.col.time + NODE[n.type].regrow;
      G.world.noteNode(n);
      u.carry = u.carry ? { res: n.res, n: u.carry.n + 1 } : { res: n.res, n: 1 }; refreshCaps(u);
      G.col.seen[n.res] = true; hooks.crew(); hooks.hud();
      const cap = u.traits.includes('carry') ? 3 : 1;
      if (u.carry.n < cap && n.amt > 0) { j.t = WORK_T; return; }
      j.phase = 'back';
      if (!goHome(u)) { u.job = null; hooks.toast('unreachable', 1.4); }
    } else if (j.phase === 'back') {
      if (u.carry) { if (!u.moving && !goHome(u)) u.job = null; return; }
      // dropped off: back for more
      j.phase = 'go';
      if (n.amt <= 0) { const m = nextNode(u, n.type, n); if (m) j.node = m; else { u.job = null; hooks.toast('nodeGone', 1.6); return; } }
      if (!goToNode(u, j.node)) u.job = null;
    }
  } else if (j.type === 'build') {
    const i = ki(j.cell), jj = kj(j.cell);
    if (j.phase === 'go') {
      if (u.moving) return;
      if (Math.max(Math.abs(ki(u.cell) - i), Math.abs(kj(u.cell) - jj)) <= 1 && u.cell !== j.cell) { j.phase = 'work'; j.t = BUILD_T; return; }
      if (!goBuild(u, j)) { clearJob(u); hooks.toast('unreachable', 1.4); }
    } else {
      u.yaw += wrapA(Math.atan2(i + 0.5 - u.x, jj + 0.5 - u.z) - u.yaw) * Math.min(1, dt * 10);
      const before = j.t; j.t -= dt;
      if (Math.floor(before / 0.35) !== Math.floor(j.t / 0.35)) { u.squash = 0.7; sfx.work(u.k + 2); popTile(j.cell, G.clock, 0.1, u.col); }
      if (j.t > 0) return;
      j.done = true; u.job = null; G.pending.delete(j.cell);
      finishBuild(j.what, i, jj);
    }
  } else if (j.type === 'attack') {
    const m = j.mob;
    if (m.dead) { u.job = null; return; }
    const d = Math.hypot(m.x - u.x, m.z - u.z);
    j.t -= dt;
    if (d <= MOB[m.type].reach + 0.35) { if (u.moving && u.mode === 0 && u.path.length) stopUnit(u); return; }
    if (j.t <= 0 || !u.moving) {
      j.t = 0.5;
      const goal = nearest(G.world, cellOf(m.x, m.z), f => canStand(f, u.cp), 2);
      if (goal < 0) { u.job = null; return; }
      const p = planFor(u, goal, 'walk');
      if (p) setPath(u, p, goal); else u.job = null;
    }
  }
}
export const NODE_COL = { seed: C.seed, wood: C.wood, stone: C.stone, pearl: [1, 0.9, 0.95], crystal: [0.6, 0.92, 1.0], ember: [1.0, 0.55, 0.25] };
export function attack(list, mob) {
  let any = false;
  for (const u of list) { clearJob(u); u.job = { type: 'attack', mob, t: 0 }; any = true; }
  if (any) { sfx.order(); ringFx(mob.x, mob.z, [1, 0.45, 0.4], 0.9, mob.y + 0.06); }
  return any;
}

// ---------- building ----------
export const has = cost => Object.entries(cost).every(([r, n]) => G.col.res[r] >= n);
export const missing = cost => Object.entries(cost).find(([r, n]) => G.col.res[r] < n)?.[0] || null;
function pay(cost) { for (const [r, n] of Object.entries(cost)) G.col.res[r] -= n; hooks.hud(); }
function refund(cost) { if (!cost || !G.col) return; for (const [r, n] of Object.entries(cost)) G.col.res[r] += n; hooks.hud(); }
/** Can `what` go on cell c? */
export function canPlace(what, c) {
  if (G.mode !== 'colony') return false;
  const w = G.world, i = ki(c), j = kj(c), ch = w.at(i, j), l = w.l;
  if (!ch.revealed || G.pending.has(c) || ch.nodes.get(l) || G.hut.cells.has(c)) return false;
  const k = ch.kind[l], on = BUILD[what].on;
  const nearLand = () => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => w.flags(i + a, j + b) & F.LAND);
  if (on === 'water') return k === K.WATER && ch.block[l] === 0 && nearLand();
  if (on === 'lava') return k === K.LAVA && nearLand();
  return (ch.flags[l] & F.LAND) && !(ch.flags[l] & F.PAD) && ch.block[l] === 0 && k !== K.BRIDGE && k !== K.STONEPATH && !G.units.some(u => u.cell === c);
}
export const builders = () => G.units.filter(u => u.traits.includes('build'));
/** Order a build; returns '' when it worked, else the reason (a word key). */
export function buildAt(what, c) {
  const cost = BUILD[what].cost;
  if (!canPlace(what, c)) return 'badPlace';
  if (!has(cost)) return 'notEnough';
  const sel = selected().filter(u => u.traits.includes('build'));
  const pool = (sel.length ? sel : builders()).slice().sort((a, b) => (!!a.job - !!b.job) || octile(a.cell, c) - octile(b.cell, c));
  for (const u of pool) {
    clearJob(u);
    const job = { type: 'build', what, cell: c, phase: 'go', t: 0, cost };
    u.job = job;
    if (goBuild(u, job)) { pay(cost); G.pending.set(c, what); sfx.order(); ringFx(cxk(c), czk(c), [1, 0.9, 0.6], 0.9, groundY(ki(c), kj(c)) + 0.06); return ''; }
    u.job = null;
  }
  return pool.length ? 'unreachable' : 'needBuilder';
}
function goBuild(u, job) {
  const w = G.world, i = ki(job.cell), j = kj(job.cell);
  const spots = [];
  for (const [di, dj] of DIRS) { const c = ck(i + di, j + dj); if (canStand(w.flags(i + di, j + dj), u.cp)) spots.push(c); }
  spots.sort((a, b) => octile(a, u.cell) - octile(b, u.cell));
  if (spots.includes(u.cell) && !u.moving) return true;
  for (const s of spots.slice(0, 4)) { const p = planFor(u, s, 'walk') || planFor(u, s); if (p && p.energy <= u.en + 0.01) { setPath(u, p, s); return true; } }
  return false;
}
function finishBuild(what, i, j) {
  const c = ck(i, j);
  G.world.setMod(i, j, what);
  if (what !== 'bridge' && what !== 'path') G.buildings.push({ t: what, i, j, c });
  if (what === 'outpost') G.pads.push(c);
  G.col.stats.built[what]++;
  ripple(i + 0.5, j + 0.5, 3.5, 0.2, C.pad); burst(i + 0.5, groundY(i, j) + 0.6, j + 0.5, 14, C.seedHi, 1.6, 0.12); sfx.build();
  hooks.toast({ k: 'built', v: { b: buildName(what) } }, 1.8);
  checkMissions(); saveSoon();
}
export const buildName = what => ({ bridge: 'bBridge', path: 'bPath', outpost: 'bOutpost', lantern: 'bLantern', garden: 'bGarden' })[what];
export const traitName = t => ({ swim: 'tSwim', climb: 'tClimb', fly: 'tFly', fire: 'tFire', build: 'tBuild', fight: 'tFight', carry: 'tCarry' })[t];

// ---------- the hut: new sprouts, upgrades ----------
export const spawnCost = () => 3 + 2 * G.units.length;
export const hutCap = () => HUT[G.hut.level].cap;
/** Returns '' or the reason it did not work. */
export function spawnSprout() {
  if (G.units.length >= hutCap()) return 'capFull';
  const cost = spawnCost();
  if (G.col.res.seed < cost) return 'notEnough';
  const used = new Set(G.units.map(u => u.k % CREW.length));
  let k = 0; while (used.has(k % CREW.length) && k < CREW.length) k++;
  const spot = spread(G.world, G.pads[0], 1, new Set(G.units.map(u => u.cell)), f => !!(f & F.LAND))[0] ?? G.pads[0];
  const u = makeUnit(spot, k === CREW.length ? G.nextId % CREW.length : k);
  G.col.res.seed -= cost; G.units.push(u); G.col.stats.spawned++;
  u.squash = 1; u.lift = 1;
  burst(G.hut.x, 1.6, G.hut.z, 18, C.sprout2, 2, 0.12); ripple(u.x, u.z, 3, 0.2, u.col); sfx.spawn();
  hooks.toast('spawned', 1.8); hooks.crew(); hooks.hud(); checkMissions(); saveSoon();
  return '';
}
export function learn(u, t) {
  if (u.traits.includes(t) || u.traits.length >= MAX_TRAITS) return 'full';
  if (!has(TRAIT_COST[t])) return 'notEnough';
  pay(TRAIT_COST[t]); u.traits.push(t);
  const hp = maxHpOf(u.traits); if (hp > u.maxHp) { u.hp += hp - u.maxHp; u.maxHp = hp; }
  refreshCaps(u); G.col.stats.upgrades++;
  u.squash = 1; u.lift = 1; burst(u.x, u.gy + 0.8, u.z, 16, u.col, 1.8, 0.12); ringFx(u.x, u.z, [1, 1, 1], 1.2, u.gy + 0.06); sfx.upgrade();
  if (t === 'build') hooks.tip('build');
  hooks.crew(); hooks.hud(); checkMissions(); saveSoon();
  return '';
}
export function growHut() {
  const next = HUT[G.hut.level + 1];
  if (!next) return 'hutMax';
  if (!has(next.cost)) return 'notEnough';
  pay(next.cost); G.hut.level++; G.col.hut.level = G.hut.level;
  const add = next.hp - G.hut.max; G.hut.max = next.hp; G.hut.hp += add;
  ripple(G.hut.x, G.hut.z, 6, 0.25, C.pad); burst(G.hut.x, 2, G.hut.z, 24, C.seedHi, 2.2, 0.14); sfx.build();
  hooks.toast({ k: 'hutGrown', v: { l: G.hut.level } }, 2); hooks.hud(); checkMissions(); saveSoon();
  return '';
}

// ---------- monsters ----------
function mobCan(type, i, j, fromLvl) {
  const w = G.world, ch = w.at(i, j), l = w.l;
  if (!ch.revealed || ch.kind[l] === K.VOID) return false;
  if (type === 'gloom') return true;
  const f = ch.flags[l];
  if (Math.abs(ch.lvl[l] - fromLvl) > 1) return false;
  if (G.hut.cells.has(ck(i, j))) return false;
  if (type === 'snapper') return !!(f & F.WATER);
  if (type === 'imp') return !!(f & (F.LAND | F.LAVA));
  return !!(f & F.LAND);
}
export function spawnMob(type, x, z, chunkKey = 0) {
  if (G.mobs.length >= MOB_CAP) return null;
  const spec = MOB[type], col = G.col;
  const d = Math.hypot(x, z), mul = 1 + (col ? (col.day - 1) * 0.12 : 0) + d / 90;
  const m = { id: G.nextId++, type, x, z, y: 0, yaw: Math.random() * TAU, hp: spec.hp * mul, max: spec.hp * mul, dmg: spec.dmg * (0.8 + mul * 0.2), speed: spec.speed,
    hx: x, hz: z, target: null, retarget: 0, wanderT: 0, wx: x, wz: z, hitT: -9, atk: 0, fade: 0, dead: false, chunk: chunkKey, bob: Math.random() * TAU, born: G.clock };
  m.y = mobGround(m);
  G.mobs.push(m);
  return m;
}
function mobGround(m) { const i = Math.floor(m.x), j = Math.floor(m.z); return Math.max(-0.3, groundY(i, j)); }
function spawnResidents(ch) {
  if (!G.col || ch.mobQuota <= 0 || ch.mobDay === G.col.day) return;
  ch.mobDay = G.col.day;
  const alive = G.mobs.filter(m => m.chunk === ch.key && !m.dead).length;
  const R = rng((G.world.seed ^ (ch.ci * 7919 + ch.cj * 104729) ^ (G.col.day * 31337)) >>> 0);
  for (let k = alive; k < ch.mobQuota; k++) {
    for (let tries = 0; tries < 24; tries++) {
      const i = ch.ci * CS + Math.floor(R() * CS), j = ch.cj * CS + Math.floor(R() * CS), x = i + 0.5, z = j + 0.5;
      if (!mobCan(ch.mobType, i, j, G.world.lvl(i, j))) continue;
      if (Math.hypot(x - G.hut.x, z - G.hut.z) < 12 || G.units.some(u => Math.hypot(u.x - x, u.z - z) < 6) || nearLantern(x, z, 6)) continue;
      spawnMob(ch.mobType, x, z, ch.key); break;
    }
  }
}
const nearLantern = (x, z, r = 4.2) => G.buildings.find(b => b.t === 'lantern' && Math.hypot(b.i + 0.5 - x, b.j + 0.5 - z) < r) || null;
function chooseTarget(m) {
  const spec = MOB[m.type];
  let best = null, bd = spec.aggro;
  for (const u of G.units) {
    if (u.mode === 1 || u.flyV > 0.5) continue;   // a gliding sprout is out of reach
    const d = Math.hypot(u.x - m.x, u.z - m.z);
    if (d >= bd) continue;
    const f = G.world.flags(ki(u.cell), kj(u.cell));
    if (m.type === 'snapper' && !(f & F.WATER) && d > 1.3) continue;
    if ((m.type === 'beetle') && !(f & F.LAND)) continue;
    if (m.type === 'imp' && !(f & (F.LAND | F.LAVA))) continue;
    best = u; bd = d;
  }
  if (best) { m.target = best; return; }
  if (m.type === 'gloom') { m.target = 'hut'; return; }
  m.target = null;
}
function moveMob(m, dx, dz, sp, dt) {
  const d = Math.hypot(dx, dz); if (d < 1e-3) return false;
  const ang = Math.atan2(dz, dx), lv = G.world.lvl(Math.floor(m.x), Math.floor(m.z));
  for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
    const a = ang + off, px = m.x + Math.cos(a) * 0.45, pz = m.z + Math.sin(a) * 0.45;
    if (!mobCan(m.type, Math.floor(px), Math.floor(pz), lv)) continue;
    const st = Math.min(sp * dt, d);
    m.x += Math.cos(a) * st; m.z += Math.sin(a) * st;
    m.yaw += wrapA(Math.atan2(Math.cos(a), Math.sin(a)) - m.yaw) * Math.min(1, dt * 8);
    return true;
  }
  return false;
}
function stepMobs(dt) {
  const col = G.col;
  for (const m of G.mobs) {
    if (m.dead) continue;
    const nearU = G.units.reduce((b, u) => Math.min(b, Math.hypot(u.x - m.x, u.z - m.z)), 1e9);
    const nearH = Math.hypot(m.x - G.hut.x, m.z - G.hut.z);
    if (nearU > 90 && nearH > 90) { m.dead = true; continue; }   // left far behind: gone (its region fills up again on a later visit)
    if (nearU > 44 && nearH > 44) continue;   // asleep far away
    const spec = MOB[m.type];
    m.bob += dt; m.atk = Math.max(0, m.atk - dt * 3);
    if (m.type === 'gloom' && !col.night) { m.fade += dt; if (m.fade > 1.2) { killMob(m, false); } continue; }
    m.retarget -= dt;
    if (m.retarget <= 0) { m.retarget = 0.4 + Math.random() * 0.2; if (!(m.target && m.target !== 'hut' && !m.target.dead && Math.hypot(m.target.x - m.x, m.target.z - m.z) < spec.aggro * 1.6)) chooseTarget(m); }
    const lant = nearLantern(m.x, m.z, 4.4);
    if (lant) { m.hp -= 3 * dt; m.hitT = G.clock; if (m.hp <= 0) { killMob(m, true); continue; } }
    let tx = m.wx, tz = m.wz, sp = spec.speed * 0.45;
    const tgt = m.target;
    if (lant && m.type === 'gloom') { tx = m.x + (m.x - lant.i - 0.5) * 3; tz = m.z + (m.z - lant.j - 0.5) * 3; sp = spec.speed; }
    else if (tgt === 'hut') { tx = G.hut.x; tz = G.hut.z; sp = spec.speed; }
    else if (tgt && !tgt.dead) {
      tx = tgt.x; tz = tgt.z; sp = spec.speed;
      if (m.type !== 'gloom' && Math.hypot(m.x - m.hx, m.z - m.hz) > 11) { m.target = null; m.retarget = 2.5; tx = m.hx; tz = m.hz; }
    } else {
      m.wanderT -= dt;
      if (m.wanderT <= 0) { m.wanderT = 2.5 + Math.random() * 3.5; const a = Math.random() * TAU, r = Math.random() * 4; m.wx = m.hx + Math.cos(a) * r; m.wz = m.hz + Math.sin(a) * r; }
    }
    // attack when close
    let reach = spec.reach, d;
    if (tgt === 'hut') { d = Math.hypot(G.hut.x - m.x, G.hut.z - m.z); reach = 1.45; }
    else if (tgt && !tgt.dead) d = Math.hypot(tgt.x - m.x, tgt.z - m.z);
    if (tgt && d !== undefined && d < reach && !lant) {
      m.atk = Math.min(1, m.atk + dt * 6);
      m.yaw += wrapA(Math.atan2(tx - m.x, tz - m.z) - m.yaw) * Math.min(1, dt * 10);
      if (tgt === 'hut') hurtHut(m.dmg * dt); else hurtUnit(tgt, m.dmg * dt, m);
    } else if (!moveMob(m, tx - m.x, tz - m.z, sp, dt) && !tgt) m.wanderT = 0;
    m.y = damp(m.y, mobGround(m), 10, dt);
  }
  // keep monsters from stacking
  for (let a = 0; a < G.mobs.length; a++) for (let b = a + 1; b < G.mobs.length; b++) {
    const p = G.mobs[a], q = G.mobs[b], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (d > 0.001 && d < 0.6) { const s = (0.6 - d) * 0.5 / d; p.x -= dx * s; p.z -= dz * s; q.x += dx * s; q.z += dz * s; }
  }
  if (G.mobs.some(m => m.dead)) G.mobs = G.mobs.filter(m => !m.dead);
}
function hurtUnit(u, dmg, src) {
  if (u.dead) return;
  u.hp -= dmg;
  if (G.clock - u.hurtT > 0.6) { sfx.hurt(); u.squash = 0.6; if (!G.RM) burst(u.x, u.gy + 0.6, u.z, 3, [1, 0.5, 0.5], 1.0, 0.07); }
  u.hurtT = G.clock;
  hooks.tip('hurt');
  if (u.hp <= 0) faint(u);
}
function faint(u) {
  u.dead = true; clearJob(u);
  burst(u.x, u.gy + 0.5, u.z, 22, u.col, 2.2, 0.13); burst(u.x, u.gy + 0.5, u.z, 8, C.sprout2, 1.5, 0.1); ringFx(u.x, u.z, u.col, 1.4, u.gy + 0.06);
  sfx.faint();
  const n = G.units.indexOf(u) + 1;
  G.units = G.units.filter(v => v !== u);
  G.col.stats.lost++;
  hooks.toast({ k: 'fainted', v: { n } }, 2.2); hooks.crew();
  for (const m of G.mobs) if (m.target === u) m.target = null;
  saveSoon();
}
function hurtHut(dmg) {
  const h = G.hut;
  if (G.clock - h.hitT > 4) hooks.toast('hutHit', 2);
  if (G.clock - h.hitT > 0.5) { popTile(G.pads[0], G.clock, 0.1, [1, 0.5, 0.5]); }
  h.hitT = G.clock; h.hp -= dmg;
  if (h.hp <= 0) { h.hp = 0; endColony('hut'); }
}
function hitMob(m, dmg) {
  m.hp -= dmg;
  if (G.clock - m.hitT > 0.35) { sfx.hit(); if (!G.RM) burst(m.x, m.y + 0.5, m.z, 3, [1, 1, 1], 1.1, 0.07); }
  m.hitT = G.clock;
  if (m.hp <= 0) killMob(m, true);
}
function killMob(m, credit) {
  if (m.dead) return;
  m.dead = true;
  burst(m.x, m.y + 0.5, m.z, credit ? 18 : 10, m.type === 'gloom' ? C.gloom2 : m.type === 'imp' ? [1, 0.6, 0.3] : [0.7, 0.9, 0.95], 1.8, 0.12);
  sfx.poof();
  if (credit && G.col) { G.col.stats.kills++; checkMissions(); }
  for (const u of G.units) if (u.job?.mob === m) u.job = null;
}
function stepCombat(dt) {
  // sprouts fight back: fighters hard, everyone else only when they were just hit or were sent to attack
  for (const u of G.units) {
    if (u.mode === 1 || u.flyV > 0.5) continue;
    const fighter = u.traits.includes('fight');
    let best = null, bd = fighter ? 1.15 : 0.95;
    for (const m of G.mobs) { if (m.dead) continue; const d = Math.hypot(m.x - u.x, m.z - u.z); if (d < bd) { bd = d; best = m; } }
    if (!best) {
      // idle fighters guard: go for a monster close by
      if (fighter && !u.job && !u.moving) {
        let g = null, gd = 4.5;
        for (const m of G.mobs) { if (m.dead || (m.type === 'gloom' && m.fade > 0)) continue; const d = Math.hypot(m.x - u.x, m.z - u.z); if (d < gd) { gd = d; g = m; } }
        if (g) u.job = { type: 'attack', mob: g, t: 0, auto: true };
      }
      continue;
    }
    if (!(fighter || u.job?.mob === best || G.clock - u.hurtT < 1.5)) continue;
    u.atk = Math.min(1, u.atk + dt * 5);
    if (!u.moving) u.yaw += wrapA(Math.atan2(best.x - u.x, best.z - u.z) - u.yaw) * Math.min(1, dt * 10);
    hitMob(best, (fighter ? 5 : 1.3) * dt);
  }
  // the hut throws sparks at monsters close by
  const h = G.hut;
  h.zapT -= dt;
  if (h.zapT <= 0) {
    h.zapT = 0.8;
    let best = null, bd = 3.9;
    for (const m of G.mobs) { if (m.dead) continue; const d = Math.hypot(m.x - h.x, m.z - h.z); if (d < bd) { bd = d; best = m; } }
    if (best) { hitMob(best, HUT[h.level].zap * 0.8); bolts.push({ x0: h.x, y0: 2.0, z0: h.z, x1: best.x, y1: best.y + 0.5, z1: best.z, t: 0 }); sfx.zap(); }
  }
  for (const b of bolts) b.t += dt;
  while (bolts.length && bolts[0].t > 0.35) bolts.shift();
}

// ---------- stepping sprouts ----------
function stepUnits(dt) {
  const w = G.world;
  for (const u of G.units) {
    u.squash = damp(u.squash, 0, 9, dt); u.lift = damp(u.lift, 0, 5, dt); u.atk = Math.max(0, u.atk - dt * 2.5);
    if (u.moving) {
      if (u.pi >= u.path.length) {             // gliding sprouts land at the end
        u.morph += dt;
        if (u.morph >= LAND_T || u.mode === 0) { u.mode = 0; u.morph = 0; u.path = []; u.modes = []; arrive(u); }
      } else {
        const want = u.modes[u.pi] ?? 0;
        if (want !== u.mode) {                  // take off or land in place
          u.morph += dt;
          if (u.morph >= (want ? TAKEOFF_T : LAND_T)) {
            u.mode = want; u.morph = 0;
            if (want) { u.en = Math.max(0, u.en - u.cp.takeoffE); sfx.takeoff(); burst(u.x, u.gy + 0.6, u.z, 6, C.sprout2, 1.2, 0.08); }
          }
        } else {
          const c = u.path[u.pi], tx = cxk(c), tz = czk(c), dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
          const f = w.flags(ki(c), kj(c));
          const speed = u.mode ? u.cp.vg : (f & F.WATER) ? SPEED.swim : (f & F.LAVA) ? SPEED.lava : u.cp.vw;
          const step = Math.min(speed * dt, d + 1e-6);
          if (d > 1e-4) { const yw = Math.atan2(dx, dz); u.yaw += wrapA(yw - u.yaw) * Math.min(1, dt * 14); }
          if (u.mode) u.en = Math.max(0, u.en - u.cp.glideE * step);
          if (d <= speed * dt) { u.x = tx; u.z = tz; u.pi++; if (u.pi >= u.path.length && u.mode === 0) { u.path = []; u.modes = []; arrive(u); } }
          else { u.x += dx / d * step; u.z += dz / d * step; }
          u.hop += step * Math.PI * 1.25;
          const c2 = cellOf(u.x, u.z);
          if (c2 !== u.cell && (u.mode ? (w.flags(ki(c2), kj(c2)) & F.LOW) : canStand(w.flags(ki(c2), kj(c2)), u.cp) || c2 === c)) enterCell(u, c2);
        }
      }
    } else {
      u.hop = 0;
      // the idle crew on the title screen wanders about a little
      if (G.state === 'title' && G.mode === 'tut') {
        u.wander -= dt;
        if (u.wander <= 0) {
          u.wander = 2.5 + Math.random() * 3;
          const s = spread(w, u.cell, 14, new Set(), f => !!(f & F.LAND))[(Math.random() * 14) | 0];
          if (s != null) { const p = plan(w, u.cp, u.cell, s, 'walk', 0, 0); if (p && p.cells.length) { u.path = p.cells; u.modes = p.modes; u.pi = 0; u.goal = s; u.moving = true; } }
        }
      }
    }
    if (G.mode === 'colony' && G.state === 'play') stepJob(u, dt);
    // leaf energy comes back slowly, and fast on the golden tiles; hearts too
    const onPad = !!(w.flags(ki(u.cell), kj(u.cell)) & F.PAD) && u.mode === 0;
    if (!u.mode) u.en = Math.min(MAX_E, u.en + (onPad ? 40 : 2.5) * dt);
    if (G.mode === 'colony' && u.hp < u.maxHp) {
      const rate = onPad ? 4 : nearLantern(u.x, u.z, 4.2) ? 1.5 : G.clock - u.hurtT > 5 ? 0.3 : 0;
      u.hp = Math.min(u.maxHp, u.hp + rate * dt);
    }
    const flying = u.mode === 1 || (u.morph > 0 && u.modes[u.pi] === 1);
    u.flyV = G.RM ? (u.mode ? 1 : 0) : damp(u.flyV, flying ? 1 : 0, 7, dt);
    u.spin += dt * (u.flyV > 0.05 ? 22 * u.flyV : 0);
    u.hopY = u.flyV > 0.05 ? (G.RM ? 0 : Math.sin(G.clock * 6 + u.k) * 0.04 * u.flyV)
      : u.moving && !G.RM ? Math.abs(Math.sin(u.hop)) * 0.13 : (G.RM ? 0 : Math.max(0, Math.sin(G.clock * 2.2 + u.k)) * 0.015);
    // height: follow the ground; gliding sprouts sink slowly towards it
    const gi = Math.floor(u.x), gj = Math.floor(u.z), ground = groundY(gi, gj), swim = (w.flags(gi, gj) & F.WATER) && u.mode === 0 && u.flyV < 0.3;
    const gy = swim ? -0.36 + (G.RM ? 0 : Math.sin(G.clock * 3 + u.k) * 0.03) : ground;
    u.gy = u.flyV > 0.3 ? Math.max(ground, u.gy - 0.7 * dt) : damp(u.gy, gy, 14, dt);
    u.swim = swim;
  }
}
// ---------- finding new land ----------
export function reveal(ci, cj, quiet) {
  const ch = G.world.chunk(ci, cj);
  if (ch.revealed) return false;
  ch.revealed = true; ch.revealT = quiet ? -99 : G.clock; G.world.revealedCount++; G.world.version++;
  if (G.mode === 'colony' && !quiet) {
    let sea = 0, lava = 0, cliff = 0;
    for (let l = 0; l < CS * CS; l++) { const k = ch.kind[l]; if (k === K.WATER) sea++; else if (k === K.LAVA || k === K.BASALT) lava++; if (ch.lvl[l] >= 4) cliff++; }
    hooks.region(ch); sfx.region();
    if (G.world.revealedCount > 4) hooks.tip('region');
    if (sea > 60) hooks.tip('sea'); if (lava > 20) hooks.tip('lava'); if (cliff > 6) hooks.tip('mountain');
    spawnResidents(ch); checkMissions();
  }
  return true;
}
function stepReveal() {
  for (const u of G.units) {
    const ci = Math.floor(u.x / CS), cj = Math.floor(u.z / CS), lx = u.x - ci * CS, lz = u.z - cj * CS;
    const dx = lx < 4.5 ? -1 : lx > CS - 4.5 ? 1 : 0, dz = lz < 4.5 ? -1 : lz > CS - 4.5 ? 1 : 0;
    reveal(ci, cj);
    if (dx) reveal(ci + dx, cj); if (dz) reveal(ci, cj + dz); if (dx && dz) reveal(ci + dx, cj + dz);
    if ((dx || dz) && G.col) { const ahead = G.world.peek(ci + dx, cj + dz); if (ahead) spawnResidents(ahead); }   // once a day per region
  }
}

// ---------- day and night ----------
export const dayLen = () => (G.col.day === 1 ? DAY1 : DAY_LEN);
function stepColony(dt) {
  const col = G.col;
  if (G.hut.hp <= 0) { G.hut.hp = 0; endColony('hut'); return; }
  col.time += dt; col.dayT += dt;
  const len = dayLen();
  if (!col.night && col.dayT >= len) { col.night = true; col.glooms = 0; col.gloomT = 1; sfx.dusk(); hooks.toast('nightFalls', 2.6); }
  if (col.night && col.dayT >= len + NIGHT_LEN) {
    col.night = false; col.day++; col.dayT = 0; col.stats.nights++; sfx.dawn(); hooks.toast('dawnCame', 2.4);
    for (const ch of G.world.chunks.values()) if (ch.revealed && ch.mobQuota > 0 && Math.hypot(ch.ci * CS + 8 - G.hut.x, ch.cj * CS + 8 - G.hut.z) < 70) spawnResidents(ch);
    checkMissions(); saveSoon();
  }
  if (!col.night && len - col.dayT < 25) hooks.tip('night');
  const target = col.night ? 1 : 0;
  G.nightF = G.RM ? target : clamp(G.nightF + (target - G.nightF) * Math.min(1, dt * 0.6), 0, 1);
  // night: glooms drift in from the dark, a few at a time
  if (col.night) {
    const want = Math.min(18, 2 + Math.floor(col.day * 1.6));
    col.gloomT -= dt;
    if (col.glooms < want && col.gloomT <= 0) { col.gloomT = Math.max(1, 2.2 - col.day * 0.1); if (spawnGloom()) col.glooms++; }
  }
  // gardens grow seeds
  const gardens = G.buildings.filter(b => b.t === 'garden');
  if (gardens.length) {
    col.gardenT += dt;
    if (col.gardenT >= GARDEN_T) { col.gardenT = 0; col.res.seed += gardens.length; col.stats.got.seed += gardens.length; for (const b of gardens) burst(b.i + 0.5, groundY(b.i, b.j) + 0.5, b.j + 0.5, 6, C.seedHi, 1.2, 0.1); hooks.hud('seed'); checkMissions(); }
  }
  // the hut mends itself in daylight
  if (!col.night && G.clock - G.hut.hitT > 5) G.hut.hp = Math.min(G.hut.max, G.hut.hp + dt);
  col.hut.hp = G.hut.hp;
  // things grow back
  col.regrowT = (col.regrowT || 0) - dt;
  if (col.regrowT <= 0) {
    col.regrowT = 1;
    for (const [key, st] of G.world.nodeState) {
      if (!(st.amt <= 0 && st.regrowAt > 0 && col.time >= st.regrowAt)) continue;
      const n = G.world.node(ki(key), kj(key));
      if (n) { n.amt = NODE[n.type].max; n.regrowAt = 0; G.world.noteNode(n); } else G.world.nodeState.delete(key);
    }
  }
  // hints at the right moment
  if (col.res.seed >= spawnCost() && G.units.length < hutCap()) hooks.tip('spawn');
  if (G.units.some(u => u.traits.length < MAX_TRAITS) && TRAITS.some(t => has(TRAIT_COST[t]))) hooks.tip('skill');
  if (G.mobs.some(m => !m.dead && G.units.some(u => Math.hypot(u.x - m.x, u.z - m.z) < 7))) hooks.tip('monster');
  col.missionT = (col.missionT || 0) - dt;
  if (col.missionT <= 0) { col.missionT = 0.5; checkMissions(); }
  if (G.clock - G.lastSave > 20) saveColony();
  // nobody left and no way to grow anyone: the colony is over
  if (!G.units.length && col.res.seed < spawnCost() && !gardens.length) endColony('crew');
}
function spawnGloom() {
  const w = G.world, h = G.hut;
  const far = G.units.filter(u => Math.hypot(u.x - h.x, u.z - h.z) > 22);
  const around = far.length && Math.random() < 0.35 ? far[(Math.random() * far.length) | 0] : null;
  const cx0 = around ? around.x : h.x, cz0 = around ? around.z : h.z;
  for (let t = 0; t < 20; t++) {
    const a = Math.random() * TAU, r = around ? 8 + Math.random() * 3 : 13 + Math.random() * 6;
    const x = cx0 + Math.cos(a) * r, z = cz0 + Math.sin(a) * r, i = Math.floor(x), j = Math.floor(z);
    const ch = w.at(i, j);
    if (!ch.revealed || ch.kind[w.l] === K.VOID || nearLantern(x, z, 5.5)) continue;
    if (G.units.some(u => Math.hypot(u.x - x, u.z - z) < 5)) continue;
    const m = spawnMob('gloom', x, z); if (m) { m.y = groundY(i, j) + 0.2; burst(x, m.y + 0.4, z, 8, C.gloom2, 1, 0.1); }
    return !!m;
  }
  return false;
}

// ---------- missions ----------
const SCRIPT = [
  { kind: 'bring', res: 'wood', n: 5, reward: { seed: 4 } },
  { kind: 'spawn', n: 1, reward: { wood: 3 } },
  { kind: 'bring', res: 'stone', n: 4, reward: { seed: 4 } },
  { kind: 'upgrade', n: 1, reward: { stone: 2, seed: 3 } },
  { kind: 'night', n: 1, reward: { seed: 6 } },
  { kind: 'build', what: 'bridge', n: 1, reward: { wood: 4 } },
  { kind: 'reach', n: 1, reward: { seed: 5, pearl: 1 } },
  { kind: 'bring', res: 'pearl', n: 3, reward: { seed: 6 } },
  { kind: 'bring', res: 'crystal', n: 2, reward: { stone: 4, seed: 2 } },
  { kind: 'build', what: 'lantern', n: 1, reward: { seed: 6 } },
  { kind: 'bring', res: 'ember', n: 3, reward: { crystal: 2, seed: 4 } },
  { kind: 'regions', n: 14, reward: { seed: 8 } },
  { kind: 'kills', n: 6, reward: { stone: 5, seed: 3 } },
  { kind: 'hut', n: 2, reward: { seed: 10 } },
];
const ABSOLUTE = new Set(['regions', 'hut']);
function counter(m) {
  const s = G.col.stats;
  switch (m.kind) {
    case 'bring': return s.got[m.res]; case 'spawn': return s.spawned; case 'upgrade': return s.upgrades; case 'night': return s.nights;
    case 'build': return s.built[m.what]; case 'reach': return s.reached; case 'regions': return G.world.revealedCount; case 'kills': return s.kills;
    case 'hut': return G.hut.level;
  }
  return 0;
}
export const progress = m => Math.max(0, ABSOLUTE.has(m.kind) ? counter(m) : counter(m) - m.base);
function endless(k) {
  const col = G.col, kinds = ['bring', 'regions', 'kills', 'bring', 'night', 'build', 'bring'], kind = kinds[k % kinds.length], lv = 1 + Math.floor(k / kinds.length);
  const seen = RES.filter(r => col.seen[r]);
  if (kind === 'bring') {
    const res = seen[(k * 3 + lv) % seen.length], rare = ['pearl', 'crystal', 'ember'].includes(res);
    return { kind, res, n: rare ? 2 + lv * 2 : 5 + lv * 3, reward: { seed: 4 + lv * 2, [rare ? 'stone' : 'wood']: 2 + lv } };
  }
  if (kind === 'regions') return { kind, n: G.world.revealedCount + 3 + lv, reward: { seed: 6 + lv * 2 } };
  if (kind === 'kills') return { kind, n: 4 + lv * 2, reward: { stone: 3 + lv, seed: 3 + lv } };
  if (kind === 'night') return { kind, n: 1, reward: { seed: 5 + lv * 2 } };
  return { kind: 'build', what: ['outpost', 'lantern', 'garden'][lv % 3], n: 1, reward: { seed: 5 + lv * 2, wood: 2 } };
}
function fillMissions() {
  const ms = G.col.missions;
  while (ms.active.length < 3) {
    const def = ms.next < SCRIPT.length ? { ...SCRIPT[ms.next++] } : endless(ms.gen++);
    if (def.kind === 'reach') def.target = G.world.feat.island.slice();
    def.base = ABSOLUTE.has(def.kind) ? 0 : counter(def);
    def.reward = { ...def.reward };
    ms.active.push(def);
  }
}
export function checkMissions() {
  if (G.mode !== 'colony' || !G.col || G.state === 'over') return;
  const col = G.col, ms = col.missions;
  // reaching the island
  if (ms.active.some(m => m.kind === 'reach')) {
    const m = ms.active.find(m => m.kind === 'reach');
    if (G.units.some(u => Math.hypot(u.x - m.target[0] - 0.5, u.z - m.target[1] - 0.5) < 3.2)) col.stats.reached = Math.max(col.stats.reached, m.base + 1);
  }
  let done = false;
  for (const m of ms.active.slice()) {
    if (progress(m) < m.n) continue;
    ms.active.splice(ms.active.indexOf(m), 1); ms.done++;
    for (const [r, n] of Object.entries(m.reward)) { col.res[r] += n; if (n > 0) col.seen[r] = true; }
    hooks.mission(m); done = true;
  }
  if (done) { fillMissions(); sfx.mission(); hooks.hud(); saveSoon(); }
}
export function score() {
  if (!G.col) return 0;
  const s = G.col.stats, got = RES.reduce((a, r) => a + s.got[r], 0), built = Object.values(s.built).reduce((a, b) => a + b, 0);
  return G.world.revealedCount * 15 + got * 2 + G.col.missions.done * 60 + s.nights * 40 + s.kills * 8 + built * 10 + s.upgrades * 10 + s.spawned * 5;
}

// ---------- starting, ending ----------
function homeOf(world) {
  const cells = new Set(), pads = [];
  if (world.type === 'tut') {
    for (let j = TUT_J0; j < TUT_J0 + TUT_H; j++) for (let i = TUT_I0; i < TUT_I0 + TUT_W; i++) {
      const ch = world.at(i, j), l = world.l;
      if (ch.kind[l] === K.PAD) pads.push(ck(i, j)); else if (ch.prop[l] === 6) cells.add(ck(i, j));
    }
  } else { for (const [i, j] of HUT_CELLS) cells.add(ck(i, j)); for (const [i, j] of PAD_CELLS) pads.push(ck(i, j)); }
  let x = 0, z = 0; for (const c of cells) { x += cxk(c); z += czk(c); }
  return { cells, pads, x: x / cells.size, z: z / cells.size };
}
export function startTutorial(title = false) {
  G.mode = 'tut'; G.world = new World('tut'); G.mobs = []; G.col = null; G.buildings = []; G.pending.clear(); G.nightF = 0; bolts.length = 0;
  const h = homeOf(G.world);
  G.hut = { x: h.x, z: h.z, cells: h.cells, pulse: -9, hp: 0, max: 0, level: 1, hitT: -9, zapT: 0 };
  G.pads = h.pads;
  let total = 0; for (const ch of G.world.chunks.values()) total += ch.nodes.size;
  // make sure all chunks of the garden exist (2 × 2) so seeds are counted
  for (const [ci, cj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) G.world.chunk(ci, cj);
  total = 0; for (const ch of G.world.chunks.values()) total += ch.nodes.size;
  G.tut = { timeLeft: 120, playTime: 0, delivered: 0, total, win: false };
  const starts = spread(G.world, G.pads[0], 7, new Set(), f => !!(f & F.LAND));
  G.units = [0, 1, 2, 3, 4].map(k => { const u = makeUnit(starts[k + 1] ?? starts[0], k); u.wander = 3 + k * 1.3; return u; });
  G.state = title ? 'title' : 'play';
}
export function finishTut(win) {
  G.state = 'done'; G.tut.win = win;
  G.units.forEach(u => u.sel = false);
  if (win) { sfx.win(); for (const u of G.units) burst(u.x, 0.6, u.z, 8, u.col, 1.8); ripple(G.hut.x, G.hut.z, 9, 0.2, C.pad); }
  try { localStorage.setItem('sproutcrew.tut', '1'); } catch { }
  hooks.tutDone(win);
}
function freshCol(seed, bonus) {
  const zero = () => Object.fromEntries(RES.map(r => [r, 0]));
  return {
    seed, time: 0, day: 1, dayT: 0, night: false, glooms: 0, gloomT: 0, gardenT: 0,
    res: { ...zero(), seed: 6 + bonus }, seen: { ...Object.fromEntries(RES.map(r => [r, false])), seed: true },
    stats: { got: zero(), spawned: 0, upgrades: 0, nights: 0, built: Object.fromEntries(Object.keys(BUILD).map(b => [b, 0])), kills: 0, lost: 0, reached: 0 },
    hut: { hp: HUT[1].hp, level: 1 }, missions: { next: 0, gen: 0, done: 0, active: [] }, tips: [], startedAt: Date.now(),
  };
}
function setupColonyWorld(seed) {
  G.mode = 'colony'; G.world = new World('colony', seed); G.mobs = []; G.buildings = []; G.pending.clear(); bolts.length = 0; G.nightF = 0;
  const h = homeOf(G.world);
  G.hut = { x: h.x, z: h.z, cells: h.cells, pulse: -9, hp: HUT[1].hp, max: HUT[1].hp, level: 1, hitT: -9, zapT: 0 };
  G.pads = h.pads;
}
export function newColony(seed, bonus = 0) {
  setupColonyWorld(seed);
  G.col = freshCol(seed, bonus);
  for (const [ci, cj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) reveal(ci, cj, true);
  G.units = [makeUnit(G.pads[0], 0), makeUnit(G.pads[3], 1)];
  fillMissions();
  G.state = 'play';
  saveColony();
}
/** End of a colony run: record the score and forget the save. reason: 'hut' | 'crew' | 'retire'. */
export function endColony(reason) {
  if (G.state === 'over' || G.mode !== 'colony') return;
  G.state = 'over'; G.col.overReason = reason; G.col.finalScore = score();
  clearJobs(G.units); G.units.forEach(u => u.sel = false);
  try { localStorage.removeItem(SAVE_KEY); } catch { }
  sfx.over();
  hooks.over(reason, G.col.finalScore);
}

// ---------- saving ----------
let saveQueued = false;
export function saveSoon() { saveQueued = true; }
export function snapshot() {
  const col = G.col, w = G.world;
  return {
    v: SAVE_VERSION, seed: w.seed, at: Date.now(), time: col.time, day: col.day, dayT: col.dayT, night: col.night,
    res: col.res, seen: col.seen, stats: col.stats, hut: { level: G.hut.level, hp: G.hut.hp }, missions: col.missions, tips: col.tips,
    units: G.units.map(u => ({ k: u.k, t: u.traits, x: +u.x.toFixed(2), z: +u.z.toFixed(2), hp: +u.hp.toFixed(1), en: Math.round(u.en) })),
    mods: [...w.mods].map(([c, m]) => [ki(c), kj(c), m]),
    nodes: [...w.nodeState].map(([c, s]) => [ki(c), kj(c), s.amt, +s.regrowAt.toFixed(1)]),
    revealed: [...w.chunks.values()].filter(ch => ch.revealed).map(ch => [ch.ci, ch.cj]),
    cam: G.camAt ? G.camAt() : [0, 0], gardenT: col.gardenT,
  };
}
export function saveColony() {
  if (G.mode !== 'colony' || G.state === 'over' || !G.col) return false;
  saveQueued = false; G.lastSave = G.clock;
  // pending builds are refunded in the save (the builder is not saved mid-job)
  const snap = snapshot();
  for (const u of G.units) if (u.job?.type === 'build' && !u.job.done) for (const [r, n] of Object.entries(u.job.cost)) snap.res[r] += n;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(snap)); G.saveState = 'ok'; return true; } catch { G.saveState = 'blocked'; return false; }
}
export function flushSave() { if (saveQueued) saveColony(); }
/** What is stored: { ok, data } or { ok: false, reason: 'none' | 'corrupt' | 'blocked' }. */
export function peekSave() {
  let text = null;
  try { text = localStorage.getItem(SAVE_KEY); } catch { return { ok: false, reason: 'blocked' }; }
  const r = readSave(text);
  if (!r.ok && r.reason === 'corrupt') { try { localStorage.setItem(BAD_KEY, String(text).slice(0, 200000)); localStorage.removeItem(SAVE_KEY); } catch { } }
  return r;
}
export function loadColony(d) {
  setupColonyWorld(d.seed);
  const w = G.world;
  for (const [i, j, m] of d.mods) w.mods.set(ck(i, j), m);
  for (const [i, j, amt, regrowAt] of d.nodes) w.nodeState.set(ck(i, j), { amt, regrowAt });
  for (const [ci, cj] of d.revealed) { const ch = w.chunk(ci, cj); if (!ch.revealed) { ch.revealed = true; ch.revealT = -99; w.revealedCount++; } }
  G.col = { ...freshCol(d.seed, 0), time: d.time, day: d.day, dayT: d.dayT, night: d.night, res: d.res, seen: d.seen, stats: d.stats, hut: d.hut,
    missions: d.missions, tips: d.tips, gardenT: d.gardenT, glooms: d.night ? 99 : 0 };
  G.hut.level = d.hut.level; G.hut.max = HUT[d.hut.level].hp; G.hut.hp = Math.min(G.hut.max, d.hut.hp);
  for (const [c, m] of w.mods) {
    if (m === 'bridge' || m === 'path') continue;
    G.buildings.push({ t: m, i: ki(c), j: kj(c), c });
    if (m === 'outpost') G.pads.push(c);
  }
  G.units = [];
  for (const s of d.units) {
    let c = cellOf(s.x, s.z);
    const u = makeUnit(c, s.k, s.t);
    if (!canStand(w.flags(ki(c), kj(c)), u.cp)) { c = G.pads[G.units.length % G.pads.length]; u.cell = c; u.x = cxk(c); u.z = czk(c); u.gy = groundY(ki(c), kj(c)); }
    u.hp = Math.min(u.maxHp, s.hp); u.en = s.en;
    G.units.push(u);
  }
  G.nightF = d.night ? 1 : 0;
  // the island mission keeps its target; re-fill if the list came back short
  for (const m of G.col.missions.active) if (m.kind === 'reach' && !m.target) m.target = w.feat.island.slice();
  fillMissions();
  for (const ch of w.chunks.values()) if (ch.revealed) spawnResidents(ch);
  G.state = 'play';
  return d.cam;
}

// ---------- one tick ----------
export function step(dt) {
  if (G.state === 'play' || G.state === 'title' || G.state === 'done' || G.state === 'over') stepUnits(dt);
  if (G.state !== 'play') return;
  if (G.mode === 'tut') {
    G.tut.playTime += dt; G.tut.timeLeft -= dt;
    if (G.tut.timeLeft <= 0) { G.tut.timeLeft = 0; finishTut(false); }
    return;
  }
  stepReveal();
  stepMobs(dt);
  stepCombat(dt);
  if (G.state === 'play') stepColony(dt);
  if (saveQueued && G.clock - G.lastSave > 2) saveColony();
}
export function stepFx(dt) {
  for (const p of parts) if (p.life > 0) { p.life -= dt; p.vy -= 4.5 * dt; p.x += p.vx * dt; p.y = Math.max(p.floor ?? 0.05, p.y + p.vy * dt); p.z += p.vz * dt; }
  for (const r of rings) if (r.t >= 0) { r.t += dt; if (r.t > 0.6) r.t = -1; }
}
