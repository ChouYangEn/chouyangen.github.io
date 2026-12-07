// The grid world, in 16 × 16 chunks: the fixed tutorial garden, or the endless colony world that a seed generates chunk by chunk.
// No DOM and no WebGL here (Node imports it in tests); the renderer keeps its GPU data on the chunk objects.
import { ck, hash2, fbm, vnoise, smooth, clamp, TAU, rng } from './util.js';

export const CS = 16, CA = CS * CS;
export const K = { GRASS: 0, GRASS2: 1, SAND: 2, WATER: 3, PAD: 4, BASE: 5, BRIDGE: 6, FLOWER: 7, LAVA: 8, ROCK: 9, SNOW: 10, BASALT: 11, VOID: 12, STONEPATH: 13 };
/** Cell flags: LAND walkable ground, WATER open water, LAVA open lava, LOW low enough to glide over, PAD home tile (deposit, refill). */
export const F = { LAND: 1, WATER: 2, LAVA: 4, LOW: 8, PAD: 16 };
/** Height of one terrace level in world units. */
export const LEVEL_Y = 0.42;
/** What stands on a cell (the renderer draws it). Resource nodes are drawn from their node instead. */
export const P = { NONE: 0, TREE: 1, BLOSSOM: 2, ROCK: 3, HEDGE: 4, MUSH: 5, HUT: 6, SPIRE: 7, PALM: 8 };
export const RES = ['seed', 'wood', 'stone', 'pearl', 'crystal', 'ember'];
/** Resource nodes. block: 0 stand on it (tutorial seeds), 1 low (glide over), 2 tall. need: the trait a sprout needs to gather it. */
export const NODE = {
  tseed: { res: 'seed', max: 1, regrow: 0, block: 0 },
  seed: { res: 'seed', max: 3, regrow: 55, block: 1 },
  wood: { res: 'wood', max: 4, regrow: 140, block: 2 },
  pine: { res: 'wood', max: 4, regrow: 160, block: 2 },
  stone: { res: 'stone', max: 5, regrow: 180, block: 1 },
  pearl: { res: 'pearl', max: 3, regrow: 150, block: 1, need: 'swim' },
  crystal: { res: 'crystal', max: 3, regrow: 210, block: 1 },
  ember: { res: 'ember', max: 3, regrow: 180, block: 1, need: 'fire' },
};
/** Things a builder can make. on: where it goes. */
export const BUILD = {
  bridge: { on: 'water', cost: { wood: 2 } },
  path: { on: 'lava', cost: { stone: 2 } },
  outpost: { on: 'land', cost: { wood: 4, stone: 3 } },
  lantern: { on: 'land', cost: { wood: 2, crystal: 1 } },
  garden: { on: 'land', cost: { wood: 3, pearl: 2 } },
};
export const HUT_CELLS = [[-1, -1], [0, -1], [-1, 0], [0, 0]];
export const PAD_CELLS = [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];

export function flagsOf(kind, block) {
  if (kind === K.VOID) return 0;
  let f = block < 2 ? F.LOW : 0;
  if (block === 0) {
    if (kind === K.WATER) f |= F.WATER; else if (kind === K.LAVA) f |= F.LAVA; else f |= F.LAND;
    if (kind === K.PAD) f |= F.PAD;
  }
  return f;
}

export class Chunk {
  constructor(ci, cj) {
    this.ci = ci; this.cj = cj; this.key = ck(ci, cj);
    this.kind = new Int8Array(CA).fill(K.VOID); this.lvl = new Int8Array(CA); this.block = new Uint8Array(CA);
    this.prop = new Uint8Array(CA); this.flags = new Uint8Array(CA); this.nodes = new Map();
    this.revealed = false; this.revealT = -99; this.mobType = 'beetle'; this.mobQuota = 0; this.mobDay = -1; this.diff = 0;
    this.gpu = null; this.propsDirty = true; this.tilesDirty = true; this.lastSeen = 0;
  }
}

// ---------- the tutorial garden (the original two-minute round) ----------
// . grass  : sand path  f flowers  ~ pond  = bridge  T tree  B blossom tree  r rock  h hedge  m mushroom  H hut  N home pad  s seed  S seed on sand
export const TUT_MAP = [
  'TT..f..r....hhhh..B.TT',
  'T..s........h.s.h.s..T',
  '.....rr.....hhhh......',
  'B.......~~~~.....rr...',
  '.HHN...~~~~~~.....S...',
  '.HHN::=~~~~~~=:::::...',
  '.NNN:.~~~~s~~~.f..:.s.',
  '.NN.:..~~~~~~..m..:...',
  '..s.:...~~~.....f.:hh.',
  '....:::...s.....r.:...',
  '.r....::::::::::::::..',
  '...hhhh.......r....B..',
  '.f.h.sh..f.......TT...',
  '...hhhh...rr.m......s.',
  'T.........S......s...T',
  'TT..r..B..f....m...TTT',
];
export const TUT_W = TUT_MAP[0].length, TUT_H = TUT_MAP.length, TUT_I0 = -TUT_W / 2, TUT_J0 = -TUT_H / 2;

function tutCell(w, i, j, c) {
  const li = i - TUT_I0, lj = j - TUT_J0;
  if (li < 0 || lj < 0 || li >= TUT_W || lj >= TUT_H) return;
  const ch = TUT_MAP[lj][li];
  c.kind = (li + lj) % 2 ? K.GRASS2 : K.GRASS;
  if (ch === ':' || ch === 'S') c.kind = K.SAND;
  else if (ch === 'f') c.kind = K.FLOWER;
  else if (ch === '~') c.kind = K.WATER;
  else if (ch === '=') c.kind = K.BRIDGE;
  else if (ch === 'N') c.kind = K.PAD;
  else if ('TBrhmH'.includes(ch)) {
    c.kind = K.BASE; c.block = 'rhm'.includes(ch) ? 1 : 2;
    c.prop = { T: P.TREE, B: P.BLOSSOM, r: P.ROCK, h: P.HEDGE, m: P.MUSH, H: P.HUT }[ch];
  }
  if (ch === 's' || ch === 'S') c.node = 'tseed';
}

// ---------- the colony world ----------
/** Where the guaranteed features sit for a seed: one direction each for the sea, the mountains and the lava fields. */
export function features(seed) {
  const R = rng(seed ^ 0x5eed1e);
  const a0 = R() * TAU, dirSea = a0, dirMtn = a0 + TAU / 3 + (R() - 0.5) * 0.4, dirLava = a0 + TAU * 2 / 3 + (R() - 0.5) * 0.4;
  const at = (a, r) => [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)];
  const starters = new Map();
  // a little stone and two seed bushes close to home, so the first missions never stall
  const put = (a, r, type) => { const [i, j] = at(a, r); starters.set(ck(i, j), type); };
  put(dirMtn, 7.5, 'stone'); put(dirMtn + 0.35, 8.5, 'stone'); put(dirMtn - 0.4, 9, 'stone');
  put(dirSea + Math.PI, 6.5, 'seed'); put(dirSea + Math.PI + 0.6, 7, 'seed');
  return { dirSea, dirMtn, dirLava, island: at(dirSea, 30), peak: at(dirMtn, 27), lava: at(dirLava, 40), starters };
}
/** Terrace level from the mountain field: 0, 1, 2 walkable slopes, then cliffs of two levels (4, 6, 8) that need a climber. */
function levelOf(m) {
  if (m <= 0) return 0;
  const q = Math.floor(m * 6) + 1;
  return q <= 2 ? q : q === 3 ? 2 : Math.min(8, 2 + (q - 3) * 2);
}
function colonyCell(w, i, j, c) {
  const S = w.seed, f = w.feat;
  const x = i + 0.5, z = j + 0.5, r = Math.hypot(x, z), a = Math.atan2(z, x), h = hash2(i, j, S);
  const bias = d => { const v = Math.cos(a - d); return v > 0 ? v * v : 0; };
  const home = 1 - smooth(9, 22, r), far = smooth(50, 140, r);
  const dI = Math.hypot(x - f.island[0] - 0.5, z - f.island[1] - 0.5), dP = Math.hypot(x - f.peak[0] - 0.5, z - f.peak[1] - 0.5), dL = Math.hypot(x - f.lava[0] - 0.5, z - f.lava[1] - 0.5);
  const nI = clamp(1 - dI / 14, 0, 1), nP = clamp(1 - dP / 13, 0, 1), nL = clamp(1 - dL / 12, 0, 1);
  const sea = (fbm(x / 24, z / 24, S + 11) - 0.5) * 1.2 + bias(f.dirSea) * 0.62 * smooth(12, 28, r) + far * 0.1 - home * 2 + nI * 0.9 - (nP + nL) * 1.2;
  const mtn = (fbm(x / 18, z / 18, S + 23) - 0.5) * 1.3 + bias(f.dirMtn) * 0.42 * smooth(14, 30, r) + far * 0.1 - home * 2 + nP * 0.95 - (nI + nL) * 1.2;
  const lav = (fbm(x / 20, z / 20, S + 37) - 0.5) * 1.2 + bias(f.dirLava) * 0.7 * smooth(26, 44, r) + far * 0.14 - (1 - smooth(22, 34, r)) * 2 + nL * 1.1 - (nI + nP) * 1.2;
  c.kind = (i + j) & 1 ? K.GRASS2 : K.GRASS;
  // home: the hut on four cells, golden pads around it, a clear lawn
  for (const [hi, hj] of HUT_CELLS) if (i === hi && j === hj) { c.kind = K.BASE; c.block = 2; c.prop = P.HUT; return; }
  for (const [pi, pj] of PAD_CELLS) if (i === pi && j === pj) { c.kind = K.PAD; return; }
  const starter = f.starters.get(ck(i, j));
  if (starter) { c.node = starter; c.kind = K.GRASS; return; }
  if (r < 4.5) { if (h < 0.12) c.kind = K.FLOWER; return; }
  // the guaranteed island in the sea, with pearl clams around its shore
  if (dI < 2.6) { c.kind = K.SAND; if (h < 0.18 && dI > 1.2) { c.block = 2; c.prop = P.PALM; } return; }
  if (dI < 3.7) { c.kind = K.WATER; if (h < 0.42) c.node = 'pearl'; return; }
  if (dI < 11) { c.kind = K.WATER; return; }
  if (lav > 0.42 && lav >= sea && lav >= mtn - 0.1) {
    const fine = vnoise(x / 3.1, z / 3.1, S + 51);
    if (fine > 0.5 && lav > 0.5) { c.kind = K.LAVA; return; }
    c.kind = K.BASALT;
    if (h < 0.1) c.node = 'ember'; else if (h < 0.15) { c.block = 1; c.prop = P.SPIRE; }
    return;
  }
  if (sea > 0.42) {
    const isle = vnoise(x / 4.2, z / 4.2, S + 61);
    if (isle > 0.8 && sea < 0.95) { c.kind = K.SAND; if (h < 0.16) c.node = 'pearl'; else if (h < 0.24) { c.block = 2; c.prop = P.PALM; } return; }
    c.kind = K.WATER;
    if (h < 0.018) c.node = 'pearl';
    return;
  }
  if (sea > 0.36) { c.kind = K.SAND; if (h < 0.02) c.node = 'seed'; return; }
  if (mtn > 0.28) {
    const lv = levelOf(mtn - 0.28);
    c.lvl = lv;
    if (lv >= 6) c.kind = K.SNOW; else if (lv >= 2) c.kind = K.ROCK;
    if (lv >= 4) { if (h < 0.11) c.node = 'crystal'; else if (h < 0.15) { c.block = 1; c.prop = P.ROCK; } }
    else if (h < 0.06) c.node = 'stone';
    else if (h < 0.13 && lv <= 1) c.node = 'pine';
    return;
  }
  // meadow
  const pond = fbm(x / 7, z / 7, S + 83);
  if (pond > 0.76 && r > 9) { c.kind = K.WATER; return; }
  const forest = fbm(x / 10, z / 10, S + 71) + (r > 6 && r < 15 ? 0.05 : 0);
  if (forest > 0.63 && h < 0.3) { c.node = 'wood'; c.variant = hash2(i, j, S + 3) < 0.25 ? 1 : 0; return; }
  if (h < 0.03) { c.node = 'wood'; return; }
  if (h < 0.05) { c.node = 'seed'; return; }
  if (h < 0.062) { c.node = 'stone'; return; }
  if (vnoise(x / 4, z / 4, S + 91) > 0.8 && h < 0.5) { c.block = 1; c.prop = P.HEDGE; return; }
  if (h < 0.07) { c.block = 1; c.prop = P.MUSH; return; }
  if (h > 0.1 && h < 0.2) c.kind = K.FLOWER;
}

const scratch = { kind: 0, lvl: 0, block: 0, prop: 0, node: null, variant: 0 };
export class World {
  /** type: 'tut' (the fixed garden) or 'colony' (endless, from a seed). */
  constructor(type, seed = 1) {
    this.type = type; this.seed = seed >>> 0; this.feat = type === 'colony' ? features(this.seed) : null;
    this.chunks = new Map(); this.mods = new Map(); this.nodeState = new Map(); this.version = 0; this.revealedCount = 0;
    this.last = null;
  }
  /** The chunk at chunk coordinates, generated on first use. */
  chunk(ci, cj) {
    const key = ck(ci, cj);
    let ch = this.chunks.get(key);
    if (!ch) { ch = this.generate(ci, cj); this.chunks.set(key, ch); }
    return ch;
  }
  peek(ci, cj) { return this.chunks.get(ck(ci, cj)); }
  /** Chunk holding cell (i, j); this.l is set to the cell's index inside it. */
  at(i, j) {
    const ci = Math.floor(i / CS), cj = Math.floor(j / CS);
    let ch = this.last;
    if (!ch || ch.ci !== ci || ch.cj !== cj) { ch = this.chunk(ci, cj); this.last = ch; }
    this.l = (j - cj * CS) * CS + (i - ci * CS);
    return ch;
  }
  generate(ci, cj) {
    const ch = new Chunk(ci, cj);
    let lava = 0, water = 0;
    for (let lj = 0; lj < CS; lj++) for (let li = 0; li < CS; li++) {
      const i = ci * CS + li, j = cj * CS + lj, l = lj * CS + li;
      const c = scratch; c.kind = K.VOID; c.lvl = 0; c.block = 0; c.prop = 0; c.node = null; c.variant = 0;
      if (this.type === 'tut') tutCell(this, i, j, c); else colonyCell(this, i, j, c);
      const key = ck(i, j), mod = this.mods.get(key);
      if (mod) { applyMod(c, mod); }
      if (c.node && !mod) {
        const spec = NODE[c.node], st = this.nodeState.get(key);
        const n = { type: c.node, res: spec.res, i, j, c: key, amt: spec.max, regrowAt: 0, variant: c.variant };
        if (st) { n.amt = st.amt; n.regrowAt = st.regrowAt; }
        ch.nodes.set(l, n);
        c.block = spec.block;
      }
      ch.kind[l] = c.kind; ch.lvl[l] = c.lvl; ch.block[l] = c.block; ch.prop[l] = c.prop; ch.flags[l] = flagsOf(c.kind, c.block);
      if (c.kind === K.LAVA || c.kind === K.BASALT) lava++; else if (c.kind === K.WATER) water++;
    }
    if (this.type === 'colony') {
      const dc = Math.hypot(ci * CS + CS / 2, cj * CS + CS / 2) / CS;
      ch.diff = dc;
      ch.mobType = lava > 60 ? 'imp' : water > 150 ? 'snapper' : 'beetle';
      ch.mobQuota = dc < 1.9 ? 0 : Math.min(4, Math.floor(hash2(ci, cj, this.seed + 7) * (1.3 + dc * 0.4)));
    } else ch.revealed = true;
    return ch;
  }
  kind(i, j) { const ch = this.at(i, j); return ch.kind[this.l]; }
  lvl(i, j) { const ch = this.at(i, j); return ch.lvl[this.l]; }
  /** Flags of a cell; 0 for cells in chunks nobody has found yet. */
  flags(i, j) { const ch = this.at(i, j); return ch.revealed ? ch.flags[this.l] : 0; }
  node(i, j) { const ch = this.at(i, j); return ch.nodes.get(this.l) || null; }
  revealed(i, j) { return this.at(i, j).revealed; }
  /** Player-made change on a cell: 'bridge', 'path' or a building ('outpost', 'lantern', 'garden'). */
  setMod(i, j, mod) {
    const key = ck(i, j);
    this.mods.set(key, mod); this.nodeState.delete(key);
    const ch = this.at(i, j), l = this.l;
    const c = { kind: ch.kind[l], lvl: ch.lvl[l], block: ch.block[l], prop: ch.prop[l] };
    ch.nodes.delete(l);
    applyMod(c, mod);
    ch.kind[l] = c.kind; ch.lvl[l] = c.lvl; ch.block[l] = c.block; ch.prop[l] = c.prop; ch.flags[l] = flagsOf(c.kind, c.block);
    ch.propsDirty = true; ch.tilesDirty = true; ch.tilesRebuild = true; this.version++;
  }
  /** Remember a node's state (for the save) after it was gathered from or grew back. */
  noteNode(n) {
    const spec = NODE[n.type];
    if (n.amt >= spec.max) this.nodeState.delete(n.c); else this.nodeState.set(n.c, { amt: n.amt, regrowAt: n.regrowAt });
    const ch = this.at(n.i, n.j); ch.propsDirty = true;
  }
}
function applyMod(c, mod) {
  c.prop = 0; c.node = null;
  if (mod === 'bridge') { c.kind = K.BRIDGE; c.block = 0; c.lvl = 0; }
  else if (mod === 'path') { c.kind = K.STONEPATH; c.block = 0; c.lvl = 0; }
  else if (mod === 'outpost') { c.kind = K.PAD; c.block = 0; }
  else if (mod === 'lantern' || mod === 'garden') { c.block = 1; if (c.kind === K.FLOWER) c.kind = K.GRASS; }
}

/** A text picture of part of a world, for tuning the generator in Node. */
export function ascii(w, i0, j0, wd, ht) {
  const ch = { [K.GRASS]: '.', [K.GRASS2]: '.', [K.SAND]: ':', [K.WATER]: '~', [K.PAD]: 'N', [K.BASE]: 'H', [K.BRIDGE]: '=', [K.FLOWER]: ',', [K.LAVA]: '%', [K.ROCK]: '^', [K.SNOW]: '*', [K.BASALT]: '#', [K.VOID]: ' ', [K.STONEPATH]: '_' };
  const nodeCh = { seed: 's', wood: 'T', pine: 'T', stone: 'r', pearl: 'p', crystal: 'C', ember: 'e', tseed: 's' };
  const lines = [];
  for (let j = j0; j < j0 + ht; j++) {
    let s = '';
    for (let i = i0; i < i0 + wd; i++) {
      const c = w.at(i, j), l = w.l, n = c.nodes.get(l);
      if (n) s += nodeCh[n.type];
      else if (c.kind[l] === K.ROCK || c.kind[l] === K.SNOW || (c.lvl[l] > 0)) s += String(c.lvl[l]);
      else if (c.prop[l]) s += 'o';
      else s += ch[c.kind[l]];
    }
    lines.push(s);
  }
  return lines.join('\n');
}
