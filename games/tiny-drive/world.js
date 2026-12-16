// Tiny Drive world: grid tiles stored in 16x16 chunks, each chunk drawn with one instanced call from a pooled GPU slot.
// Two worlds use the same storage: the tutorial island (fixed, the original map) and the endless road trip (seeded, streamed).
// Everything that sits on the tiles (trees, rocks, props, pads, workshops...) is a pooled plain object in W.objs.
import { gl, rng, hash2, vnoise, fbm, clamp, TAU, clock } from './engine.js';
import { Geo } from './engine.js';
import { houseGeo, lighthouseGeo } from './meshes.js';

export const K = { GRASS: 0, SAND: 1, PATH: 2, BOOST: 3, FLOWER: 4, HILL: 5, WATER: 6, SNOW: 7, ROCKY: 8, DESERT: 9, BRIDGE: 10, PAD: 11 };
export const O = { TREE: 1, PINE: 2, SNOWPINE: 3, CACTUS: 4, ROCK: 5, ORE: 6, CRYSTAL: 7, CONE: 8, CRATE: 9, BALL: 10, FCRATE: 11,
  SPRING: 12, SKYPAD: 13, STAR: 14, RING: 15, STATION: 16, HOUSE: 17, GATE: 18, SKYGEM: 19, POST: 20, CHEV: 21 };
export const WATER_Y = -0.45;
export const CS = 16, CA = 256;
export const BIOME = { MEADOW: 0, FOREST: 1, ROCKY: 2, DESERT: 3, SNOW: 4, SEA: 5 };

/* ---------- pooled objects ---------- */
const objPool = [];
function blankObj() {
  return { type: 0, x: 0, y: 0, z: 0, r: 0, s: 1, yaw: 0, v: 0, hp: 0, maxHp: 0, hitT: -9, hx: 0, hz: 0, cd: 0, vis: 1, dead: false, deadT: 0,
    regrow: 0, hidden: false, top: 0, chunk: null, vx: 0, vy: 0, vz: 0, spin: 0, tilt: 0, tiltDir: 0, fallT: -1, roll: 0, rollAx: 0, pitch: 0,
    m: 1, e: 0.3, fr: 2, hop: 0.4, sleep: 0, sq: 0, got: false, gotT: 0, ph: 0, ax: 0, az: 0, k: 0, y0: 0 };
}
const PROP = { [O.CONE]: [0.3, 0.6, 0.3, 2.2, 0.45], [O.CRATE]: [0.42, 1.4, 0.25, 3.2, 0.38], [O.BALL]: [0.4, 0.45, 0.75, 0.5, 0.6], [O.FCRATE]: [0.42, 1.4, 0.25, 1.2, 0.2] };
const HP = { [O.TREE]: 3, [O.PINE]: 3, [O.SNOWPINE]: 3, [O.CACTUS]: 2, [O.ROCK]: 3, [O.ORE]: 3, [O.CRYSTAL]: 4, [O.CRATE]: 1, [O.FCRATE]: 1 };
export function makeObj(type, x, y, z, s = 1, yaw = 0, v = 0) {
  const o = objPool.pop() || blankObj();
  o.type = type; o.x = x; o.y = y; o.z = z; o.s = s; o.yaw = yaw; o.v = v; o.hp = o.maxHp = HP[type] || 0; o.hitT = -9; o.hx = o.hz = 0; o.cd = 0; o.vis = 1;
  o.dead = false; o.deadT = 0; o.regrow = 0; o.hidden = false; o.chunk = null; o.vx = o.vy = o.vz = 0; o.spin = 0; o.tilt = 0; o.tiltDir = 0; o.fallT = -1;
  o.roll = 0; o.rollAx = 0; o.pitch = 0; o.sleep = 0; o.sq = 0; o.got = false; o.gotT = 0; o.ph = (x * 0.37 + z * 0.71) % TAU; o.ax = x; o.az = z; o.k = 0; o.y0 = y;
  o.r = 0; o.top = 0;
  if (type <= O.CACTUS) { o.r = (type === O.CACTUS ? 0.3 : 0.32) * s; o.top = y + 1.7 * s; }
  else if (type <= O.CRYSTAL) { o.r = 0.85 * s; o.top = y + 0.9 * s; }
  else if (PROP[type]) { const p = PROP[type]; o.r = p[0]; o.m = p[1]; o.e = p[2]; o.fr = p[3]; o.hop = p[4]; o.top = y + 0.8; }
  else if (type === O.POST) { o.r = 0.5 * s; o.top = y + 3; }
  return o;
}
export const isTree = t => t >= O.TREE && t <= O.CACTUS;
export const isRock = t => t >= O.ROCK && t <= O.CRYSTAL;
export const isProp = t => t >= O.CONE && t <= O.FCRATE;

/* ---------- world state ---------- */
export const W = { mode: 'island', seed: 1, chunks: new Map(), list: [], objs: [], fog: [30, 78], loadR: 72, unloadR: 92, gens: 0, stations: new Map() };
const keyOf = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);

/* ---------- GPU slots ---------- */
const tileGeo = (() => {
  const a = 0.40, b = 0.47, yb = -1;
  const P = [[-a, 0, -a], [a, 0, -a], [a, 0, a], [-a, 0, a], [-b, -0.08, -b], [b, -0.08, -b], [b, -0.08, b], [-b, -0.08, b],
    [-b, yb, -b], [b, yb, -b], [b, yb, b], [-b, yb, b]].flat();
  const I = [0, 1, 2, 0, 2, 3];
  for (let e = 0; e < 4; e++) { const n = (e + 1) % 4; I.push(e, n, 4 + n, e, 4 + n, 4 + e, 4 + e, 4 + n, 8 + n, 4 + e, 8 + n, 8 + e); }
  const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW);
  const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  return { vbo, ibo, n: I.length };
})();
const freeSlots = [];
let slotCount = 0;
const MAXSLOT = 120;
function getSlot() {
  if (freeSlots.length) return freeSlots.pop();
  if (slotCount >= MAXSLOT) return null;
  slotCount++;
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, tileGeo.vbo); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tileGeo.ibo);
  const sbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sbuf); gl.bufferData(gl.ARRAY_BUFFER, CA * 28, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 28, 16); gl.vertexAttribDivisor(3, 1);
  const dbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dbuf); gl.bufferData(gl.ARRAY_BUFFER, CA * 12, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(4, 1);
  gl.bindVertexArray(null);
  return { vao, sbuf, dbuf, tA: new Float32Array(CA * 7), tC: new Float32Array(CA * 3), n: 0 };
}

/* ---------- chunks ---------- */
const chunkPool = [];
const blankChunk = () => ({ cx: 0, cz: 0, key: 0, kind: new Int8Array(CA), y: new Float32Array(CA), solid: new Uint8Array(CA), col: new Float32Array(CA * 3),
  inst: new Int16Array(CA), objs: [], slot: null, dirty: false, ready: false, biome: 0 });
let lastC = null;
export function chunkOf(i, j) {
  const cx = i >> 4, cz = j >> 4;
  if (lastC !== null && lastC.cx === cx && lastC.cz === cz) return lastC;
  const c = W.chunks.get(keyOf(cx, cz));
  if (c === undefined || !c.ready) return null;
  lastC = c; return c;
}
const loc = (i, j) => ((j & 15) << 4) | (i & 15);
export function kindAt(i, j) { const c = chunkOf(i, j); return c === null ? -1 : c.kind[loc(i, j)]; }
export function groundAt(x, z) {
  const i = Math.floor(x), j = Math.floor(z), c = chunkOf(i, j);
  if (c === null) return W.mode === 'island' ? -0.3 : WATER_Y;
  const l = loc(i, j); return c.kind[l] < 0 ? -0.3 : c.y[l];
}
export function kindXZ(x, z) { return kindAt(Math.floor(x), Math.floor(z)); }
export function blocked(i, j, y) {
  const c = chunkOf(i, j); if (c === null) return true;
  const l = loc(i, j); return c.kind[l] < 0 || (c.solid[l] === 1 && y < c.y[l] + 2.3) || c.y[l] > y + 0.3;
}
export function tileColor(x, z, out) {
  const i = Math.floor(x), j = Math.floor(z), c = chunkOf(i, j);
  const t = c === null ? -1 : c.inst[loc(i, j)];
  if (t < 0) { out[0] = 0.6; out[1] = 0.85; out[2] = 1; } else { const a = c.slot.tA; out[0] = a[t * 7 + 4]; out[1] = a[t * 7 + 5]; out[2] = a[t * 7 + 6]; }
  return out;
}

function upload(c) {
  const s = c.slot; let n = 0;
  for (let l = 0; l < CA; l++) {
    if (c.kind[l] < 0) { c.inst[l] = -1; continue; }
    const i = c.cx * CS + (l & 15), j = c.cz * CS + (l >> 4), o = n * 7;
    s.tA[o] = i + 0.5; s.tA[o + 1] = j + 0.5; s.tA[o + 2] = c.y[l]; s.tA[o + 3] = c.kind[l];
    s.tA[o + 4] = c.col[l * 3]; s.tA[o + 5] = c.col[l * 3 + 1]; s.tA[o + 6] = c.col[l * 3 + 2];
    s.tC[n * 3] = -99; s.tC[n * 3 + 1] = 0; s.tC[n * 3 + 2] = -99;
    c.inst[l] = n++;
  }
  s.n = n;
  gl.bindBuffer(gl.ARRAY_BUFFER, s.sbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.tA, 0, n * 7);
  gl.bindBuffer(gl.ARRAY_BUFFER, s.dbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.tC, 0, n * 3);
  c.dirty = false;
}
function loadChunk(cx, cz) {
  const slot = getSlot(); if (!slot) return null;
  const c = chunkPool.pop() || blankChunk();
  c.cx = cx; c.cz = cz; c.key = keyOf(cx, cz); c.slot = slot; c.ready = false; c.objs.length = 0; c.solid.fill(0);
  W.chunks.set(c.key, c); W.list.push(c);
  if (W.mode === 'island') genIslandChunk(c); else genOpenChunk(c);
  upload(c);
  c.ready = true; W.gens++;
  return c;
}
function unloadChunk(c) {
  W.chunks.delete(c.key);
  if (lastC === c) lastC = null;
  c.ready = false;
  freeSlots.push(c.slot); c.slot = null;
  let n = 0; const objs = W.objs;
  if (c.objs.length) { for (let k = 0; k < objs.length; k++) if (objs[k].chunk !== c) objs[n++] = objs[k]; objs.length = n; }
  for (const o of c.objs) objPool.push(o);
  c.objs.length = 0;
  const li = W.list.indexOf(c); if (li >= 0) { W.list[li] = W.list[W.list.length - 1]; W.list.pop(); }
  chunkPool.push(c);
}
function clearWorld() {
  while (W.list.length) unloadChunk(W.list[W.list.length - 1]);
  for (const o of W.objs) if (!o.chunk) objPool.push(o);
  W.objs.length = 0; lastC = null;
}
const addObj = (c, o) => { o.chunk = c; c.objs.push(o); W.objs.push(o); return o; };

/** Streams chunks around (x, z): loads the nearest missing ones (up to budget) and drops far ones. */
export function stream(x, z, budget = 2) {
  if (W.mode !== 'open') return;
  const R = W.loadR, rc = Math.ceil(R / CS) + 1, ccx = Math.floor(x / CS), ccz = Math.floor(z / CS);
  for (let b = 0; b < budget; b++) {
    let best = 1e9, bx = 0, bz = 0;
    for (let dz = -rc; dz <= rc; dz++) for (let dx = -rc; dx <= rc; dx++) {
      const cx = ccx + dx, cz = ccz + dz, d = Math.hypot((cx + 0.5) * CS - x, (cz + 0.5) * CS - z);
      if (d > R || d >= best) continue;
      if (W.chunks.has(keyOf(cx, cz))) continue;
      best = d; bx = cx; bz = cz;
    }
    if (best > 1e8) break;
    if (!loadChunk(bx, bz)) {   // out of slots: drop the farthest first
      let far = null, fd = 0;
      for (const c of W.list) { const d = Math.hypot((c.cx + 0.5) * CS - x, (c.cz + 0.5) * CS - z); if (d > fd) { fd = d; far = c; } }
      if (far && fd > best) { unloadChunk(far); loadChunk(bx, bz); } else break;
    }
  }
  for (let k = W.list.length - 1, n = 0; k >= 0 && n < 3; k--) {
    const c = W.list[k];
    if (Math.hypot((c.cx + 0.5) * CS - x, (c.cz + 0.5) * CS - z) > W.unloadR) { unloadChunk(c); n++; }
  }
}

/* ---------- tile ripples and skid marks ---------- */
export function ripple(x, z, R, amp, delay = 0.045, rm = false) {
  if (rm) amp *= 0.45;
  const gt = clock.t;
  const i0 = Math.floor(x - R), i1 = Math.floor(x + R), j0 = Math.floor(z - R), j1 = Math.floor(z + R);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = chunkOf(i, j); if (c === null) continue;
    const t = c.inst[loc(i, j)]; if (t < 0) continue;
    const d = Math.hypot(i + 0.5 - x, j + 0.5 - z); if (d > R) continue;
    const tC = c.slot.tC, a = amp * (1 - 0.75 * d / R), o = t * 3, age = gt - tC[o];
    if (age < 0) { if (a < tC[o + 1] * 1.4) continue; }
    else if (age < 2.5) { const cur = tC[o + 1] * Math.exp(-age * 4.2); if (age < 0.32 && a < cur * 2) continue; if (a < cur) continue; }
    tC[o] = gt + d * delay; tC[o + 1] = a; c.dirty = true;
  }
}
export function skid(x, z) {
  const i = Math.floor(x), j = Math.floor(z), c = chunkOf(i, j); if (c === null) return;
  const t = c.inst[loc(i, j)]; if (t < 0 || c.kind[loc(i, j)] === K.WATER) return;
  const tC = c.slot.tC; if (clock.t - tC[t * 3 + 2] > 0.05) { tC[t * 3 + 2] = clock.t; c.dirty = true; }
}
/** a random tile near (x, z) for the idle wave */
export function randomTileNear(x, z, r, R, out) { out[0] = Math.floor(x + (R() - 0.5) * 2 * r) + 0.5; out[1] = Math.floor(z + (R() - 0.5) * 2 * r) + 0.5; return out; }

/** draws every visible chunk; cam = { x, z, fx, fz, tanH } */
export function drawTiles(cx, cz, fx, fz, tanH, far) {
  const fl = Math.hypot(fx, fz) || 1, nx = fx / fl, nz = fz / fl;
  let drawn = 0;
  for (let k = 0; k < W.list.length; k++) {
    const c = W.list[k]; if (!c.ready || c.slot.n === 0) continue;
    const dx = (c.cx + 0.5) * CS - cx, dz = (c.cz + 0.5) * CS - cz;
    const along = dx * nx + dz * nz, side = Math.abs(dx * nz - dz * nx);
    if (along < -12 || along > far + 12 || side > Math.max(along, 0) * tanH + 14) continue;
    if (c.dirty) { gl.bindBuffer(gl.ARRAY_BUFFER, c.slot.dbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, c.slot.tC, 0, c.slot.n * 3); c.dirty = false; }
    gl.bindVertexArray(c.slot.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, tileGeo.n, gl.UNSIGNED_SHORT, 0, c.slot.n);
    drawn++;
  }
  return drawn;
}

/* =====================================================================================
   The tutorial island: the original map, kept as it was (same seed), plus a workshop and the rainbow gate.
   ===================================================================================== */
const N = 64, H = 32;
export const islandR = th => 24 + 2.0 * Math.sin(3 * th + 0.7) + 1.4 * Math.sin(5 * th + 2.1) + 0.8 * Math.sin(8 * th + 4.0);
const polar = (deg, frac, add = 0) => { const th = deg * Math.PI / 180, r = islandR(th) * frac + add; return [Math.cos(th) * r, Math.sin(th) * r]; };
export const ISLAND = (() => {
  const kind = new Int8Array(N * N).fill(-1), baseY = new Float32Array(N * N).fill(-5), solid = new Uint8Array(N * N), col = new Float32Array(N * N * 3);
  const cellIdx = (x, z) => { const i = Math.floor(x + H), j = Math.floor(z + H); return (i < 0 || j < 0 || i >= N || j >= N) ? -1 : j * N + i; };
  const R0 = rng(20261207);
  const hills = [50, 130, 270].map(d => { const [x, z] = polar(d, 0.36); return { x, z, ph: d * 0.1 }; });
  const boostPads = [90, 270].map(d => { const [x, z] = polar(d, 0.6); const th = d * Math.PI / 180; return { x, z, yaw: Math.atan2(-Math.sin(th), Math.cos(th)) + Math.PI / 2 }; });
  const springs = hills.map((h, i) => { const a = [50, 130, 270][i] * Math.PI / 180; return { x: h.x - Math.sin(a) * 5.6, z: h.z + Math.cos(a) * 5.6 }; });
  const spawn = { x: 0, z: 0, h: Math.PI / 2 };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i - H + 0.5, z = j - H + 0.5, r = Math.hypot(x, z), th = Math.atan2(z, x), R = islandR(th);
    if (r >= R) continue;
    const c = j * N + i, edge = R - r;
    let k = K.GRASS, y = 0;
    if (edge < 2.4) { k = K.SAND; y = edge < 1.1 ? -0.3 : -0.14; }
    else {
      const loopR = R * 0.6;
      if (Math.abs(r - loopR) < 1.25 || r < 3.6 || (Math.abs(z) < 1.1 && r < loopR)) k = K.PATH;
      else {
        for (const h of hills) {
          const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz) * (1 + 0.12 * Math.sin(Math.atan2(dz, dx) * 3 + h.ph));
          if (d < 2.4) { k = K.HILL; y = 1.2; break; }
          if (d < 3.5) { k = K.HILL; y = 0.6; break; }
        }
        if (k === K.GRASS && R0() < 0.035) k = K.FLOWER;
      }
    }
    kind[c] = k; baseY[c] = y;
  }
  for (const p of boostPads) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = j * N + i; if (kind[c] !== K.PATH) continue;
    if (Math.hypot(i - H + 0.5 - p.x, j - H + 0.5 - p.z) < 1.7) kind[c] = K.BOOST;
  }
  const avoid = [], near = (x, z, list) => list.some(a => Math.hypot(x - a[0], z - a[1]) < a[2]);
  const things = [];   // [type, x, y, z, s, yaw, v]
  const statics = [];
  const decor = new Geo();
  const solidCells = (x, z, hx, hz) => {
    for (let j = Math.floor(z - hz + H); j <= Math.floor(z + hz - 0.001 + H); j++)
      for (let i = Math.floor(x - hx + H); i <= Math.floor(x + hx - 0.001 + H); i++) solid[j * N + i] = 1;
  };
  [105, 200, 335].forEach((d, n) => {
    let [x, z] = polar(d, 0.8); x = Math.round(x); z = Math.round(z);
    const yaw = Math.atan2(-x, -z);
    decor.append(houseGeo(n), x, 0, z, Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2));
    solidCells(x, z, 1, 1); avoid.push([x, z, 3.2]);
  });
  const lighthouse = (() => {
    const [x, z] = polar(28, 1, -1.5);
    decor.append(lighthouseGeo(), x, -0.3, z);
    statics.push([x, z, 0.75]); avoid.push([x, z, 2.5]);
    return { x, z };
  })();
  // the workshop (south-west of the plaza) and the rainbow gate (west on the middle road)
  const station = { x: -7, z: -8, padX: -7, padZ: -6 };
  solidCells(station.x, station.z, 1, 1);
  for (const [i, j] of [[-8, -7], [-7, -7], [-8, -6], [-7, -6]]) { kind[(j + H) * N + i + H] = K.PAD; baseY[(j + H) * N + i + H] = 0; }
  avoid.push([station.x, station.z, 3.4], [station.padX, station.padZ, 2.6]);
  const gate = { x: -4.5, z: 0 };
  avoid.push([gate.x, 2.66, 1.4], [gate.x, -2.66, 1.4]);
  const starSpots = [];
  for (const s of springs) starSpots.push([s.x, 3.3, s.z]);
  for (const h of hills) starSpots.push([h.x, 2.05, h.z]);
  for (const d of [15, 140, 230, 300]) { const [x, z] = polar(d, 1, -1.0); starSpots.push([x, -0.3 + 0.8, z]); }
  for (const d of [135, 315]) { const [x, z] = polar(d, 0.6); starSpots.push([x, 0.8, z]); }
  starSpots.push([-2.5, 0.8, -4.5]);
  for (const [d, f] of [[160, 0.82], [250, 0.84]]) { const [x, z] = polar(d, f); starSpots.push([x, 0.8, z]); }
  for (const s of springs) avoid.push([s.x, s.z, 2.6]);
  for (const s of starSpots) avoid.push([s[0], s[2], 1.8]);
  for (const p of boostPads) avoid.push([p.x, p.z, 2]);
  avoid.push([spawn.x, spawn.z, 4.5]);
  const addProp = (type, x, z) => { things.push([type, x, baseY[cellIdx(x, z)], z, 1, R0() * TAU, 0]); avoid.push([x, z, 1.4]); };
  for (let n = 0; n < 5; n++) addProp(O.CONE, 5.5 + n * 1.7, 0);
  for (let row = 0; row < 3; row++) for (let c = 0; c <= row; c++) addProp(O.CONE, -7.5 - row * 0.75, (c - row / 2) * 0.75);
  [105, 200, 335].forEach(d => {
    let [x, z] = polar(d, 0.8); x = Math.round(x); z = Math.round(z);
    const yaw = Math.atan2(-x, -z), fx = -Math.sin(yaw), fz = -Math.cos(yaw), sx = fz, sz = -fx;
    for (let n = 0; n < 3; n++) addProp(O.CRATE, x + sx * (1.6 + (n % 2) * 0.9) + fx * (n === 2 ? 0.9 : 0), z + sz * (1.6 + (n % 2) * 0.9) + fz * (n === 2 ? 0.9 : 0));
  });
  for (const d of [80, 170, 250, 350]) { const [x, z] = polar(d, 1, -1.4); addProp(O.BALL, x, z); }
  const trees = [];
  for (let tries = 0; tries < 3000 && trees.length < 64; tries++) {
    const x = (R0() - 0.5) * 56, z = (R0() - 0.5) * 56, c = cellIdx(x, z);
    if (c < 0 || (kind[c] !== K.GRASS && kind[c] !== K.FLOWER && kind[c] !== K.HILL) || solid[c]) continue;
    if (near(x, z, avoid) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 2.0)) continue;
    let pathNear = false;
    for (let dz = -1; dz <= 1 && !pathNear; dz++) for (let dx = -1; dx <= 1; dx++) {
      const k = kind[cellIdx(x + dx * 1.2, z + dz * 1.2)]; if (k === K.PATH || k === K.BOOST || k === K.SAND || k === K.PAD) { pathNear = true; break; }
    }
    if (pathNear) continue;
    const s = 0.8 + R0() * 0.5;
    trees.push({ x, z, y: baseY[c], s, yaw: R0() * TAU, type: R0() < 0.35 ? 1 : 0 });
  }
  for (const t of trees) things.push([t.type ? O.PINE : O.TREE, t.x, t.y, t.z, t.s, t.yaw, 0]);
  for (let n = 0, tries = 0; n < 12 && tries < 800; tries++) {
    const x = (R0() - 0.5) * 56, z = (R0() - 0.5) * 56, c = cellIdx(x, z);
    if (c < 0 || (kind[c] !== K.SAND && kind[c] !== K.GRASS) || near(x, z, avoid) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 2)) continue;
    const s = 0.55 + R0() * 0.4;
    things.push([n % 3 === 1 ? O.ORE : n === 5 ? O.CRYSTAL : O.ROCK, x, baseY[c], z, s, R0() * TAU, 0]);
    avoid.push([x, z, 2]); n++;
  }
  // tile colours
  const flowerCols = [[1.0, 0.74, 0.86], [1.0, 0.95, 0.62], [0.97, 0.96, 1.0], [0.80, 0.74, 1.0]];
  for (let c = 0; c < N * N; c++) {
    const k = kind[c]; if (k < 0) continue;
    const i = c % N, j = (c / N) | 0, x = i - H + 0.5, z = j - H + 0.5;
    const v = (R0() - 0.5) * 0.05, chk = (i + j) & 1 ? 1.0 : 0.965;
    let cl;
    if (k === K.GRASS) cl = [0.60 + v, 0.87 + v, 0.47 + v];
    else if (k === K.HILL) cl = [0.50 + v, 0.80 + v, 0.44 + v];
    else if (k === K.FLOWER) cl = flowerCols[(R0() * 4) | 0];
    else if (k === K.SAND) cl = [0.99 + v * 0.5, 0.90 + v, 0.68 + v];
    else if (k === K.PATH) cl = [0.97, 0.93, 0.86];
    else if (k === K.PAD) cl = [0.55, 0.95, 0.75];
    else cl = [0.50, 0.88, 1.0];
    cl = cl.map(q => Math.min(1, q * chk));
    for (const tr of trees) { const d = Math.hypot(x - tr.x + 0.5, z - tr.z + 0.4); if (d < 1.1 * tr.s && Math.abs(baseY[c] - tr.y) < 0.1) cl = cl.map(q => q * 0.84); }
    col.set(cl, c * 3);
  }
  return { kind, baseY, solid, col, hills, boostPads, springs, spawn, things, statics, decor: decor, lighthouse, station, gate, starSpots };
})();
export const islandDecorMesh = ISLAND.decor.mesh();

function genIslandChunk(c) {
  for (let l = 0; l < CA; l++) {
    const i = c.cx * CS + (l & 15) + H, j = c.cz * CS + (l >> 4) + H;
    if (i < 0 || j < 0 || i >= N || j >= N) { c.kind[l] = -1; continue; }
    const s = j * N + i;
    c.kind[l] = ISLAND.kind[s]; c.y[l] = ISLAND.baseY[s]; c.solid[l] = ISLAND.solid[s];
    c.col[l * 3] = ISLAND.col[s * 3]; c.col[l * 3 + 1] = ISLAND.col[s * 3 + 1]; c.col[l * 3 + 2] = ISLAND.col[s * 3 + 2];
  }
}
/** the island: 16 chunks, all its things, the tutorial targets. Returns handy references. */
export function buildIsland() {
  clearWorld();
  W.mode = 'island'; W.fog[0] = 30; W.fog[1] = 78;
  for (let cz = -2; cz < 2; cz++) for (let cx = -2; cx < 2; cx++) loadChunk(cx, cz);
  const I = ISLAND, out = { station: null, gate: null, posts: [] };
  for (const [type, x, y, z, s, yaw] of I.things) W.objs.push(makeObj(type, x, y, z, s, yaw));
  for (const sp of I.springs) W.objs.push(makeObj(O.SPRING, sp.x, 0, sp.z));
  for (const [x, y, z] of I.starSpots) W.objs.push(makeObj(O.STAR, x, y, z));
  for (const p of I.boostPads) W.objs.push(makeObj(O.CHEV, p.x, 0, p.z, 1, p.yaw));
  for (const [x, z, r] of I.statics) { const o = makeObj(O.POST, x, 0, z, r / 0.5); W.objs.push(o); }
  const st = makeObj(O.STATION, I.station.x, 0, I.station.z, 1, 0); st.ax = I.station.padX; st.az = I.station.padZ; W.objs.push(st); out.station = st;
  const g = makeObj(O.GATE, I.gate.x, 0, I.gate.z, 1.4, Math.PI / 2); g.hidden = true; W.objs.push(g); out.gate = g;
  for (const s of [-2.66, 2.66]) { const p = makeObj(O.POST, I.gate.x, 0, s, 1.2); p.hidden = true; p.v = 1; W.objs.push(p); out.posts.push(p); }
  return out;
}

/* =====================================================================================
   The endless road trip: pure per-tile functions of (seed, i, j), so chunk borders always match.
   ===================================================================================== */
let SEED = 1, P1 = 0, P2 = 0, P3 = 0, ROAD0 = 0;
const rawRoad = z => 16 * Math.sin(z / 61 + P1) + 26 * Math.sin(z / 137 + P2) + 7 * Math.sin(z / 29 + P3);
export const roadX = z => rawRoad(z) - ROAD0;
export const roadDir = z => Math.atan2(roadX(z + 1) - roadX(z - 1), 2);   // heading of the road at z
export function elev(x, z) {
  let e = fbm(x / 52, z / 52, SEED, 3) * 1.3 + 0.16;
  const r = Math.hypot(x, z);
  if (r < 46) e += (46 - r) / 46 * 0.9;
  return e;
}
// the first stretch is always green: the harsher biomes fade in after ~60 m
const away = (x, z) => clamp((Math.hypot(x, z) - 60) / 110, 0, 1);
const temp = (x, z) => (vnoise(x / 170, z / 170, SEED + 7) + 0.22 * vnoise(x / 37, z / 37, SEED + 8)) * away(x, z);
const rocky = (x, z) => fbm(x / 64, z / 64, SEED + 3, 2) * away(x, z);
const forest = (x, z) => vnoise(x / 30, z / 30, SEED + 5);
export const STATION_Z0 = 110, STATION_DZ = 280, SKYPAD_Z0 = 70, SKYPAD_DZ = 230, BOOST_Z0 = 40, BOOST_DZ = 120;
export function stationDesc(k) {
  let d = W.stations.get(k);
  if (d) return d;
  const zs = STATION_Z0 + STATION_DZ * k, side = k % 2 ? -1 : 1, rx = roadX(zs + 0.5);
  const pi = Math.round(rx + side * 3.7);
  d = { k, zs, side, pi, padX: pi, padZ: zs, bx: pi + side * 2, bz: zs, yaw: -side * Math.PI / 2 };
  if (W.stations.size > 64) W.stations.clear();
  W.stations.set(k, d);
  return d;
}
/** 0 none, 1 pad tile, 2 building tile, 3 flat margin */
function stationTile(i, j) {
  const k = Math.round((j - STATION_Z0) / STATION_DZ);
  if (k < 0) return 0;
  const d = stationDesc(k);
  if (j < d.zs - 3 || j > d.zs + 2) return 0;
  const inPad = (i === d.pi - 1 || i === d.pi) && (j === d.zs - 1 || j === d.zs);
  if (inPad) return 1;
  const inB = (i === d.bx - 1 || i === d.bx) && (j === d.zs - 1 || j === d.zs);
  if (inB) return 2;
  // the plot reaches all the way to the road, so it is never cut off by water
  const rx = Math.floor(roadX(j + 0.5));
  const lo = d.side > 0 ? rx : Math.min(d.pi - 2, d.bx - 2), hi = d.side > 0 ? Math.max(d.pi + 1, d.bx + 1) : rx;
  return i >= lo && i <= hi ? 3 : 0;
}
const nearRing = (z, z0, dz, w) => { const k = Math.round((z - z0) / dz); return k >= 0 && Math.abs(z - (z0 + k * dz)) < w; };
const tl = { kind: 0, y: 0, r: 0, g: 0, b: 0, solid: 0, biome: 0, e: 0 };
const flowerCols = [[1.0, 0.74, 0.86], [1.0, 0.95, 0.62], [0.97, 0.96, 1.0], [0.80, 0.74, 1.0]];
const q4 = v => Math.floor(v * 4) / 4;
function setCol(r, g, b) { tl.r = r; tl.g = g; tl.b = b; }
export function openTile(i, j) {
  const x = i + 0.5, z = j + 0.5, e = elev(x, z), dr = x - roadX(z), adr = Math.abs(dr);
  const v = (hash2(i, j, SEED + 77) - 0.5) * 0.05, chk = (i + j) & 1 ? 1.0 : 0.965;
  tl.e = e; tl.solid = 0;
  const st = stationTile(i, j);
  const t = temp(x, z), rk = rocky(x, z);
  const biome = e < 0 ? BIOME.SEA : rk > 0.3 ? BIOME.ROCKY : t > 0.42 ? BIOME.DESERT : t < -0.42 ? BIOME.SNOW : forest(x, z) > 0.25 ? BIOME.FOREST : BIOME.MEADOW;
  tl.biome = biome;
  if (st === 1) { tl.kind = K.PAD; tl.y = 0; setCol(0.55 * chk, 0.95 * chk, 0.75 * chk); return tl; }
  if (adr < 1.6) {
    tl.y = 0;
    if (nearRing(z, BOOST_Z0, BOOST_DZ, 1.2)) { tl.kind = K.BOOST; setCol(0.50, 0.88, 1.0); }
    else if (e < 0.03) { tl.kind = K.BRIDGE; const p = j & 1 ? 0.84 : 0.76; setCol(p + v, p * 0.74 + v, p * 0.53 + v); }
    else if (adr < 0.5 && (j % 6 + 6) % 6 < 3) { tl.kind = K.PATH; setCol(1.0, 0.92 * chk, 0.70 * chk); }
    else { tl.kind = K.PATH; setCol(0.97 * chk, 0.93 * chk, 0.86 * chk); }
    return tl;
  }
  if (st >= 2) { tl.kind = K.GRASS; tl.y = 0; tl.solid = st === 2 ? 1 : 0; setCol((0.60 + v) * chk, (0.87 + v) * chk, (0.47 + v) * chk); return tl; }
  if (e < 0) {
    tl.kind = K.WATER; tl.y = WATER_Y;
    const d = clamp(-e * 3.2, 0, 1);
    setCol(0.47 - d * 0.17 + v * 0.5, 0.88 - d * 0.26 + v * 0.5, 0.96 - d * 0.05);
    return tl;
  }
  // land height: gentle 0.25 steps, rocky mesas, flat shoulders along the road
  let h = q4(Math.max(0, e - 0.38) * 2.0);
  if (rk > 0.3) h += q4((rk - 0.3) * 2.6);
  if (rk > 0.6 && h < 1.0) h = 1.75;
  h = Math.min(h, 1.75);
  if (adr < 6) h = Math.min(h, q4(Math.max(0, adr - 3) * 0.3));
  let beach = e < 0.08;
  if (!beach && e < 0.2) {
    for (let dz = -1; dz <= 1 && !beach; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && elev(x + dx, z + dz) < 0) { beach = true; break; }
  }
  if (beach) {
    tl.y = e < 0.04 || h === 0 ? -0.25 : -0.1;
    tl.kind = biome === BIOME.SNOW ? K.SNOW : K.SAND;
    if (tl.kind === K.SNOW) setCol((0.90 + v) * chk, (0.94 + v) * chk, 1.0 * chk); else setCol((0.95 + v * 0.5) * chk, (0.86 + v) * chk, (0.64 + v) * chk);
    return tl;
  }
  if (e < 0.16) h = Math.min(h, 0);
  tl.y = h;
  const lift = h * 0.04;
  if (biome === BIOME.ROCKY) { tl.kind = h >= 1.5 ? K.HILL : K.ROCKY; if (h >= 1.5) setCol((0.66 + v) * chk, (0.62 + v) * chk, (0.78 + v) * chk); else setCol((0.74 + v + lift) * chk, (0.72 + v + lift) * chk, (0.84 + v + lift) * chk); }
  else if (biome === BIOME.DESERT) { tl.kind = K.DESERT; setCol((0.99 + v * 0.5) * chk, (0.84 + v + lift) * chk, (0.58 + v + lift) * chk); }
  else if (biome === BIOME.SNOW) { tl.kind = K.SNOW; setCol((0.92 + v) * chk, (0.95 + v) * chk, 1.0 * chk); }
  else {
    const fo = biome === BIOME.FOREST ? 0.05 : 0;
    if (hash2(i, j, SEED + 91) < (biome === BIOME.FOREST ? 0.015 : 0.035) && h < 0.5) { tl.kind = K.FLOWER; const f = flowerCols[(hash2(i, j, SEED + 92) * 4) | 0]; setCol(f[0] * chk, f[1] * chk, f[2] * chk); }
    else if (h >= 0.5) { tl.kind = K.HILL; setCol((0.50 + v - fo) * chk, (0.80 + v - fo) * chk, (0.44 + v - fo) * chk); }
    else { tl.kind = K.GRASS; setCol((0.60 + v - fo) * chk, (0.87 + v - fo) * chk, (0.47 + v - fo) * chk); }
  }
  return tl;
}
function genOpenChunk(c) {
  let water = 0;
  for (let l = 0; l < CA; l++) {
    const t = openTile(c.cx * CS + (l & 15), c.cz * CS + (l >> 4));
    c.kind[l] = t.kind; c.y[l] = t.y; c.solid[l] = t.solid; c.col[l * 3] = Math.min(1, t.r); c.col[l * 3 + 1] = Math.min(1, t.g); c.col[l * 3 + 2] = Math.min(1, t.b);
    if (t.kind === K.WATER) water++;
  }
  c.biome = water > 128 ? BIOME.SEA : openTile(c.cx * CS + 8, c.cz * CS + 8).biome;
  placeObjects(c);
}

const spots = new Float32Array(64);
function placeObjects(c) {
  const R = rng((hash2(c.cx, c.cz, SEED + 13) * 4294967296) | 0);
  const x0 = c.cx * CS, z0 = c.cz * CS;
  let ns = 0;
  const free = (x, z, d) => { for (let k = 0; k < ns; k++) if (Math.hypot(spots[k * 2] - x, spots[k * 2 + 1] - z) < d) return false; return true; };
  const mark = (x, z) => { if (ns < 32) { spots[ns * 2] = x; spots[ns * 2 + 1] = z; ns++; } };
  const dist0 = Math.hypot(x0 + 8, z0 + 8);
  // things on the road: a workshop, sky pads with rings, boost chevrons, cone slaloms
  for (let zz = z0; zz < z0 + CS; zz++) {
    const k = Math.round((zz - STATION_Z0) / STATION_DZ);
    if (k >= 0 && STATION_Z0 + k * STATION_DZ === zz) {
      const d = stationDesc(k);
      if (d.bx >= x0 && d.bx < x0 + CS) {
        const o = addObj(c, makeObj(O.STATION, d.bx, 0, d.bz, 1, d.yaw)); o.ax = d.padX; o.az = d.padZ; o.k = k; mark(d.bx, d.bz); mark(d.padX, d.padZ);
      }
      // the checkpoint arch over the road beside each workshop (looks only: no posts to hit)
      const gx = roadX(zz + 0.5);
      if (gx >= x0 && gx < x0 + CS) addObj(c, makeObj(O.GATE, gx, 0, zz + 0.5, 1.4, roadDir(zz + 0.5)));
    }
  }
  const rxm = roadX(z0 + 8);
  const roadHere = rxm > x0 - 3 && rxm < x0 + CS + 3;
  if (roadHere) {
    for (let zz = z0; zz < z0 + CS; zz++) {
      const zc = zz + 0.5;
      if (nearRing(zz, SKYPAD_Z0, SKYPAD_DZ, 0.5) && !nearRing(zz, STATION_Z0, STATION_DZ, 25) && zz > 0) {
        const px = roadX(zc);
        if (px >= x0 && px < x0 + CS) {
          addObj(c, makeObj(O.SKYPAD, px, 0, zc, 1, roadDir(zc))); mark(px, zc);
          for (let n = 0; n < 6; n++) {
            const rz = zc + 18 + n * 9, rx = roadX(rz), ry = 7.5 + Math.sin(n * 1.3) * 1.8 + n * 0.4;
            addObj(c, makeObj(O.RING, rx, ry, rz, 1, roadDir(rz)));
            if (n === 2 || n === 5) addObj(c, makeObj(O.SKYGEM, rx, ry, rz));
          }
        }
      }
      if (nearRing(zz, BOOST_Z0, BOOST_DZ, 0.5)) { const px = roadX(zc); if (px >= x0 && px < x0 + CS) addObj(c, makeObj(O.CHEV, px, 0, zc, 1, roadDir(zc))); }
    }
    if (dist0 > 60 && R() < 0.22) {   // a cone slalom
      const zs = z0 + 3 + R() * 6;
      for (let n = 0; n < 4; n++) { const zz = zs + n * 2.4, xx = roadX(zz) + (n % 2 ? 0.75 : -0.75); if (xx >= x0 - 1 && xx < x0 + CS + 1) { addObj(c, makeObj(O.CONE, xx, 0, zz, 1, R() * TAU)); mark(xx, zz); } }
    }
  }
  // the land and sea
  for (let a = 0; a < 24; a++) {
    const li = (R() * CS) | 0, lj = (R() * CS) | 0, l = (lj << 4) | li, kd = c.kind[l];
    const x = x0 + li + 0.2 + R() * 0.6, z = z0 + lj + 0.2 + R() * 0.6, y = c.y[l];
    if (kd === K.PATH || kd === K.BRIDGE || kd === K.BOOST || kd === K.PAD || c.solid[l]) continue;
    if (Math.abs(x - roadX(z)) < 2.6 || !free(x, z, 1.9)) continue;
    if (Math.hypot(x, z) < 7) continue;
    const r = R(), biome = openTileBiome(x, z, kd), far = Math.min(Math.hypot(x, z) / 1500, 1);
    let type = 0, s = 0.8 + R() * 0.5;
    if (kd === K.WATER) { if (r < 0.06) type = O.FCRATE; else if (r < 0.075) type = O.STAR; }
    else if (kd === K.SAND) { if (r < 0.05) type = O.BALL; else if (r < 0.08) type = O.CRATE; else if (r < 0.1) { type = O.ROCK; s = 0.5 + R() * 0.4; } else if (r < 0.11) type = O.STAR; }
    else if (biome === BIOME.DESERT) { if (r < 0.2) type = O.CACTUS; else if (r < 0.28) { type = O.ROCK; s = 0.5 + R() * 0.5; } else if (r < 0.34) { type = O.ORE; s = 0.6 + R() * 0.4; } else if (r < 0.36) type = O.CRATE; else if (r < 0.37) type = O.STAR; }
    else if (biome === BIOME.SNOW) { if (r < 0.34) type = O.SNOWPINE; else if (r < 0.41) { type = O.ROCK; s = 0.5 + R() * 0.5; } else if (r < 0.46 + far * 0.05) { type = O.CRYSTAL; s = 0.6 + R() * 0.3; } else if (r < 0.47 + far * 0.05) type = O.STAR; }
    else if (biome === BIOME.ROCKY) { if (r < 0.24) { type = O.ROCK; s = 0.55 + R() * 0.5; } else if (r < 0.42) { type = O.ORE; s = 0.6 + R() * 0.4; } else if (r < 0.46 + far * 0.08) { type = O.CRYSTAL; s = 0.6 + R() * 0.3; } else if (r < 0.48 + far * 0.08) type = O.PINE; else if (r < 0.49 + far * 0.08) type = O.STAR; }
    else {
      const tc = biome === BIOME.FOREST ? 0.62 : 0.34;
      if (r < tc) type = R() < (biome === BIOME.FOREST ? 0.5 : 0.3) ? O.PINE : O.TREE;
      else if (r < tc + 0.06) { type = dist0 > 80 && R() < 0.35 ? O.ORE : O.ROCK; s = 0.5 + R() * 0.45; }
      else if (r < tc + 0.09) type = O.CRATE;
      else if (r < tc + 0.1) type = O.BALL;
      else if (r < tc + 0.115) type = O.STAR;
      else if (r < tc + 0.125 && kd !== K.HILL && y === 0 && dist0 > 40) type = O.SKYPAD;
      else if (r < tc + 0.15 && y === 0 && li > 0 && li < 14 && lj > 0 && lj < 14 && Math.abs(x - roadX(z)) < 12 && Math.abs(x - roadX(z)) > 5) type = O.HOUSE;
    }
    if (!type) continue;
    if (type === O.HOUSE) {
      // 2x2 solid tiles, door towards the road
      let ok = true;
      for (let dz = 0; dz < 2; dz++) for (let dx = 0; dx < 2; dx++) { const ll = ((lj + dz) << 4) | (li + dx); if (c.kind[ll] < 0 || c.kind[ll] === K.WATER || c.y[ll] !== 0 || c.kind[ll] === K.PATH) ok = false; }
      if (!ok || !free(x0 + li + 1, z0 + lj + 1, 3)) continue;
      for (let dz = 0; dz < 2; dz++) for (let dx = 0; dx < 2; dx++) c.solid[((lj + dz) << 4) | (li + dx)] = 1;
      const hx = x0 + li + 1, hz = z0 + lj + 1;
      addObj(c, makeObj(O.HOUSE, hx, 0, hz, 1, hx > roadX(hz) ? -Math.PI / 2 : Math.PI / 2, (R() * 3) | 0)); mark(hx, hz); mark(hx + 1, hz + 1);
      continue;
    }
    if (type === O.SKYPAD) {
      addObj(c, makeObj(O.SKYPAD, x, y, z, 1, 0)); mark(x, z);
      for (let n = 0; n < 4; n++) addObj(c, makeObj(O.RING, x, 7 + n * 0.8, z + 16 + n * 9, 1, 0));
      continue;
    }
    const oy = type === O.STAR ? (kd === K.WATER ? WATER_Y : y) + 0.8 : kd === K.WATER ? WATER_Y : y;
    const o = addObj(c, makeObj(type, x, oy, z, s, R() * TAU, type === O.TREE || type === O.PINE ? (R() * 3) | 0 : 0));
    if (type === O.FCRATE) o.y0 = WATER_Y;
    mark(x, z);
    if (type === O.CRATE && R() < 0.4) { const x2 = x + 0.9, l2 = c.kind[(lj << 4) | Math.min(15, li + 1)]; if (l2 === kd) { addObj(c, makeObj(O.CRATE, x2, y, z + 0.2, 1, R() * TAU)); mark(x2, z); } }
  }
}
const openTileBiome = (x, z, kd) => kd === K.DESERT ? BIOME.DESERT : kd === K.SNOW ? BIOME.SNOW : kd === K.ROCKY || (kd === K.HILL && rocky(x, z) > 0.3) ? BIOME.ROCKY
  : forest(x, z) > 0.25 ? BIOME.FOREST : BIOME.MEADOW;

/** the endless world for one run */
export function buildOpen(seed, x = 0, z = 0) {
  clearWorld();
  W.mode = 'open'; W.fog[0] = 26; W.fog[1] = 62; W.stations.clear();
  SEED = seed | 0;
  const R = rng(SEED);
  P1 = R() * TAU; P2 = R() * TAU; P3 = R() * TAU; ROAD0 = 0; ROAD0 = rawRoad(0);
  stream(x, z, 200);
  // a start gate over the road
  const g = makeObj(O.GATE, roadX(6.5), 0, 6.5, 1.4, roadDir(6.5));
  W.objs.push(g);
  return { gate: g };
}
/** the biome name at a spot (for the HUD and enemy choice) */
export function biomeAt(x, z) {
  if (W.mode !== 'open') return BIOME.MEADOW;
  const e = elev(x, z); if (e < 0) return BIOME.SEA;
  const rk = rocky(x, z); if (rk > 0.3) return BIOME.ROCKY;
  const t = temp(x, z); return t > 0.42 ? BIOME.DESERT : t < -0.42 ? BIOME.SNOW : forest(x, z) > 0.25 ? BIOME.FOREST : BIOME.MEADOW;
}
export const freeObj = o => objPool.push(o);
