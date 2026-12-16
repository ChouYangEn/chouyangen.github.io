// The map: MAP × MAP cells grown from a seed. Terrain, resource nodes (trees, stone, gold, berries), the enemy camp sites and the
// start. The same seed always grows the same map, so a save only keeps the seed and what changed. No DOM; Node tests import it.
import { MAP, T, N, NODE_AMT } from './defs.js';
import { rng, fbm, hash2 } from './util.js';

const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class GameMap {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.n = MAP;
    const n = MAP * MAP;
    this.ter = new Uint8Array(n);
    this.res = new Uint8Array(n);
    this.amt = new Uint16Array(n);
    this.occ = new Int32Array(n);     // building id + 1 standing on the cell, 0 when free
    this.camps = [];                  // [{ i, j, tier }] top-left cell of each camp's 3 × 3 site
    this.start = [MAP >> 1, MAP >> 1];
    this.version = 0;                 // bumps when something that blocks walking changes
    generate(this);
  }
  idx(i, j) { return j * MAP + i; }
  inside(i, j) { return i >= 0 && j >= 0 && i < MAP && j < MAP; }
  /** Walkable for a ground unit: dry land with no node and no building (gates are handled by the caller). */
  free(c) { return this.ter[c] !== T.WATER && this.res[c] === N.NONE && this.occ[c] === 0; }
  land(c) { return this.ter[c] !== T.WATER; }
  /** Take up to `n` from a node; returns what was taken. A node that runs out disappears. */
  take(c, n) {
    if (!this.res[c]) return 0;
    const got = Math.min(n, this.amt[c]);
    this.amt[c] -= got;
    if (this.amt[c] <= 0) { this.res[c] = N.NONE; this.amt[c] = 0; this.version++; }
    return got;
  }
}

/** Fills the map from its seed. */
function generate(m) {
  const S = m.seed, R = rng(S ^ 0x5eed), n = MAP, [si, sj] = m.start;
  const lakeSalt = S % 9973, woodSalt = (S >>> 3) % 7919 + 11, tintSalt = (S >>> 7) % 5011 + 23;
  // terrain: lakes from noise, never near the start
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = j * n + i, d = Math.hypot(i - si, j - sj);
    let w = fbm(i / 17, j / 17, lakeSalt);
    w -= Math.max(0, 1 - d / 22) * 0.5;               // dry land around home
    const edge = Math.min(i, j, n - 1 - i, n - 1 - j);
    if (edge < 3) w -= 0.3;                            // and along the rim, so waves can always come in
    if (w > 0.66) m.ter[c] = T.WATER;
    else {
      const t = fbm(i / 9 + 40, j / 9 - 20, tintSalt);
      m.ter[c] = t > 0.6 ? T.MEADOW : t < 0.3 ? T.DIRT : T.GRASS;
      if (hash2(i, j, tintSalt + 5) > 0.93 && m.ter[c] !== T.DIRT) m.ter[c] = T.FLOWER;
    }
  }
  // land that home cannot walk to becomes water, then sand rims the water
  keepReachable(m);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = j * n + i;
    if (m.ter[c] === T.WATER) continue;
    for (const [di, dj] of D8) { const a = i + di, b = j + dj; if (m.inside(a, b) && m.ter[b * n + a] === T.WATER) { m.ter[c] = T.SAND; break; } }
  }
  // forests
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = j * n + i, d = Math.hypot(i - si, j - sj);
    if (m.ter[c] === T.WATER || m.ter[c] === T.SAND || d < 7) continue;
    const f = fbm(i / 13, j / 13, woodSalt);
    if (f > 0.58 && hash2(i, j, woodSalt + 1) < 0.7) setNode(m, c, N.TREE);
    else if (f > 0.5 && hash2(i, j, woodSalt + 2) < 0.08) setNode(m, c, N.TREE);
  }
  // home is open ground
  for (let j = sj - 5; j <= sj + 5; j++) for (let i = si - 5; i <= si + 5; i++) { const c = j * n + i; m.res[c] = N.NONE; m.amt[c] = 0; if (m.ter[c] === T.WATER || m.ter[c] === T.SAND) m.ter[c] = T.GRASS; }
  // a sure start: a grove, berries, stone and gold within a short walk of home
  const a0 = R() * Math.PI * 2;
  cluster(m, R, si + Math.cos(a0) * 9, sj + Math.sin(a0) * 9, N.TREE, 22, 2.6);
  cluster(m, R, si + Math.cos(a0 + 2.1) * 7.5, sj + Math.sin(a0 + 2.1) * 7.5, N.BERRY, 6, 1.4);
  cluster(m, R, si + Math.cos(a0 + 3.4) * 11, sj + Math.sin(a0 + 3.4) * 11, N.STONE, 7, 1.5);
  cluster(m, R, si + Math.cos(a0 + 4.6) * 11.5, sj + Math.sin(a0 + 4.6) * 11.5, N.GOLD, 6, 1.4);
  cluster(m, R, si + Math.cos(a0 + 1.0) * 15, sj + Math.sin(a0 + 1.0) * 15, N.TREE, 30, 3.2);
  // deposits across the map: more gold the farther out
  for (let k = 0; k < 70; k++) {
    const i = 4 + R() * (n - 8), j = 4 + R() * (n - 8), d = Math.hypot(i - si, j - sj);
    if (d < 18) continue;
    const kind = R() < 0.4 + Math.min(0.25, d / 300) ? N.GOLD : R() < 0.75 ? N.STONE : N.BERRY;
    cluster(m, R, i, j, kind, 4 + (R() * 5 | 0), 1.5);
  }
  // camps: rings outward from home, tougher the farther they are
  const want = 12;
  for (let tries = 0; m.camps.length < want && tries < 4000; tries++) {
    const k = m.camps.length, r = 22 + k * 4.6 + R() * 6, a = R() * Math.PI * 2;
    const i = Math.round(si + Math.cos(a) * r) - 1, j = Math.round(sj + Math.sin(a) * r) - 1;
    if (i < 6 || j < 6 || i > n - 9 || j > n - 9) continue;
    if (m.camps.some(c => Math.hypot(c.i - i, c.j - j) < 17)) continue;
    let wet = 0; for (let b = -1; b < 4; b++) for (let q = -1; q < 4; q++) if (m.ter[(j + b) * n + i + q] === T.WATER) wet++;
    if (wet > 3) continue;
    const dist = Math.hypot(i + 1.5 - si, j + 1.5 - sj);
    m.camps.push({ i, j, tier: Math.max(1, Math.min(5, 1 + Math.floor((dist - 18) / 12))) });
    for (let b = -2; b < 5; b++) for (let q = -2; q < 5; q++) {
      const c = (j + b) * n + i + q; m.res[c] = N.NONE; m.amt[c] = 0;
      m.ter[c] = Math.abs(b - 1) + Math.abs(q - 1) <= 3 ? T.DIRT : m.ter[c] === T.WATER ? T.SAND : m.ter[c];
    }
  }
  m.camps.sort((a, b) => Math.hypot(a.i - si, a.j - sj) - Math.hypot(b.i - si, b.j - sj));
  // every camp and the rim can be walked to: cut a path through trees where needed
  for (const cp of m.camps) carve(m, cp.i + 1, cp.j + 1);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; carve(m, Math.round(si + Math.cos(a) * (n / 2 - 2)), Math.round(sj + Math.sin(a) * (n / 2 - 2))); }
}

function setNode(m, c, kind) { m.res[c] = kind; m.amt[c] = NODE_AMT[kind]; }
function cluster(m, R, x, y, kind, count, spread) {
  const total = count;
  for (let k = 0; k < total * 4 && count > 0; k++) {
    const i = Math.round(x + (R() - 0.5) * 2 * spread * (1 + k / total)), j = Math.round(y + (R() - 0.5) * 2 * spread * (1 + k / total));
    if (!m.inside(i, j) || Math.min(i, j, MAP - 1 - i, MAP - 1 - j) < 2) continue;
    const c = j * MAP + i;
    if (m.ter[c] === T.WATER || m.res[c]) continue;
    if (Math.hypot(i - m.start[0], j - m.start[1]) < 5.5) continue;
    setNode(m, c, kind); count--;
  }
}
/** Land that home cannot reach on foot (ignoring nodes) turns to water, so the map is one piece. */
function keepReachable(m) {
  const n = MAP, seen = new Uint8Array(n * n), q = new Int32Array(n * n);
  let h = 0, t = 0; const s = m.start[1] * n + m.start[0]; seen[s] = 1; q[t++] = s;
  while (h < t) {
    const c = q[h++], i = c % n, j = (c / n) | 0;
    for (let d = 0; d < 4; d++) {
      const a = i + D8[d][0], b = j + D8[d][1];
      if (!m.inside(a, b)) continue;
      const e = b * n + a; if (seen[e] || m.ter[e] === T.WATER) continue;
      seen[e] = 1; q[t++] = e;
    }
  }
  for (let c = 0; c < n * n; c++) if (!seen[c]) m.ter[c] = T.WATER;
}
/** Walk a straight line from (i, j) toward home, clearing nodes and turning water into sand fords. */
function carve(m, i, j) {
  const [si, sj] = m.start, steps = Math.ceil(Math.hypot(i - si, j - sj));
  for (let k = 0; k <= steps; k++) {
    const a = Math.round(i + (si - i) * k / steps), b = Math.round(j + (sj - j) * k / steps);
    for (const [di, dj] of [[0, 0], [1, 0], [0, 1]]) {
      const c = (b + dj) * MAP + a + di;
      if (!m.inside(a + di, b + dj)) continue;
      if (m.res[c]) { m.res[c] = N.NONE; m.amt[c] = 0; }
      if (m.ter[c] === T.WATER) m.ter[c] = T.SAND;
    }
  }
}

/** Cells reachable on foot from home right now (nodes and buildings block), as a 0/1 array. */
export function reachable(m, from = m.start[1] * MAP + m.start[0]) {
  const n = MAP, seen = new Uint8Array(n * n), q = new Int32Array(n * n);
  let h = 0, t = 0; seen[from] = 1; q[t++] = from;
  while (h < t) {
    const c = q[h++], i = c % n, j = (c / n) | 0;
    for (let d = 0; d < 4; d++) {
      const a = i + D8[d][0], b = j + D8[d][1];
      if (!m.inside(a, b)) continue;
      const e = b * n + a; if (seen[e] || m.ter[e] === T.WATER || m.res[e]) continue;
      seen[e] = 1; q[t++] = e;
    }
  }
  return seen;
}
