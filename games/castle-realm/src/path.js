// Path finding on the grid. A* for one unit's order (8 directions, no cutting corners past blocked cells, a work budget so a far or
// impossible goal cannot stall a frame), and a Dijkstra distance field the enemy follows toward the nearest of the player's buildings.
// No DOM; tests/castle-realm.test.mjs checks both.
import { MAP } from './defs.js';

const NN = MAP * MAP;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

/** A binary min-heap of cell numbers keyed by a Float32Array of priorities. */
class Heap {
  constructor(cap) { this.a = new Int32Array(cap); this.k = new Float32Array(cap); this.n = 0; }
  push(c, key) {
    if (this.n >= this.a.length) { const a = new Int32Array(this.a.length * 2), k = new Float32Array(this.a.length * 2); a.set(this.a); k.set(this.k); this.a = a; this.k = k; }
    let i = this.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.k[p] <= key) break; this.a[i] = this.a[p]; this.k[i] = this.k[p]; i = p; }
    this.a[i] = c; this.k[i] = key;
  }
  pop() {
    const top = this.a[0], c = this.a[--this.n], key = this.k[this.n];
    let i = 0;
    for (;;) {
      let l = i * 2 + 1; if (l >= this.n) break;
      if (l + 1 < this.n && this.k[l + 1] < this.k[l]) l++;
      if (this.k[l] >= key) break;
      this.a[i] = this.a[l]; this.k[i] = this.k[l]; i = l;
    }
    this.a[i] = c; this.k[i] = key;
    return top;
  }
}

const g = new Float32Array(NN), par = new Int32Array(NN), stamp = new Uint32Array(NN), shut = new Uint32Array(NN);
let gen = 0;
/** How many cells the last astar() call looked at (the caller spreads its work over frames with it). */
export let lastWork = 0;
const heap = new Heap(4096);

/**
 * Shortest path from cell `start` to the first cell that passes `goal(c)`. `pass(c)` says a cell may be walked on.
 * (tx, tz) is where the goal is, for the heuristic. Returns the cells after start, in order; when the goal cannot be reached
 * within `budget` expansions, the path to the closest cell found (so a unit still walks toward it). Null when nothing at all.
 */
export function astar(pass, start, goal, tx, tz, budget = 9000) {
  gen++; heap.n = 0;
  const h = c => { const dx = Math.abs(c % MAP + 0.5 - tx), dz = Math.abs(((c / MAP) | 0) + 0.5 - tz); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); };
  g[start] = 0; stamp[start] = gen; par[start] = -1; heap.push(start, h(start));
  let best = start, bestH = h(start), found = -1, work = 0;
  while (heap.n && work++ < budget) {
    const c = heap.pop();
    if (shut[c] === gen) continue;
    shut[c] = gen;
    if (goal(c)) { found = c; break; }
    const hc = h(c); if (hc < bestH) { bestH = hc; best = c; }
    const i = c % MAP, j = (c / MAP) | 0;
    for (let d = 0; d < 8; d++) {
      const a = i + DIRS[d][0], b = j + DIRS[d][1];
      if (a < 0 || b < 0 || a >= MAP || b >= MAP) continue;
      const e = b * MAP + a;
      if (shut[e] === gen || !pass(e)) continue;
      if (d >= 4 && (!pass(j * MAP + a) || !pass(b * MAP + i))) continue;   // no cutting corners
      const ng = g[c] + DIRS[d][2];
      if (stamp[e] === gen && ng >= g[e]) continue;
      g[e] = ng; stamp[e] = gen; par[e] = c; heap.push(e, ng + h(e) * 1.001);
    }
  }
  lastWork = work;
  const end = found >= 0 ? found : best;
  if (end === start) return found >= 0 ? [] : null;
  const out = [];
  for (let c = end; c !== start && c >= 0; c = par[c]) out.push(c);
  return out.reverse();
}

/**
 * Distance field for the enemy: from every cell, how far to walk to the nearest source cell (the player's buildings).
 * `pass(c)` for walkable cells; sources count as reachable. Unreachable cells hold Infinity. Writes into `out` and returns it.
 */
export function distField(pass, sources, out = new Float32Array(NN)) {
  out.fill(Infinity);
  const hp = new Heap(8192);
  for (const s of sources) { out[s] = 0; hp.push(s, 0); }
  while (hp.n) {
    const c = hp.pop(), dc = out[c];
    const i = c % MAP, j = (c / MAP) | 0;
    for (let d = 0; d < 8; d++) {
      const a = i + DIRS[d][0], b = j + DIRS[d][1];
      if (a < 0 || b < 0 || a >= MAP || b >= MAP) continue;
      const e = b * MAP + a;
      if (!pass(e)) continue;
      if (d >= 4 && (!pass(j * MAP + a) && out[j * MAP + a] !== 0 || !pass(b * MAP + i) && out[b * MAP + i] !== 0)) continue;
      const nd = dc + DIRS[d][2];
      if (nd < out[e]) { out[e] = nd; hp.push(e, nd); }
    }
  }
  return out;
}

/** The neighbour of `c` that is closest to a source in the field (a building cell when one is next door), or -1. */
export function downhill(field, c) {
  const i = c % MAP, j = (c / MAP) | 0;
  let best = -1, bd = field[c];
  for (let d = 0; d < 8; d++) {
    const a = i + DIRS[d][0], b = j + DIRS[d][1];
    if (a < 0 || b < 0 || a >= MAP || b >= MAP) continue;
    const e = b * MAP + a, v = field[e] + (d >= 4 ? 0.01 : 0);
    if (v < bd) { bd = v; best = e; }
  }
  return best;
}
export { DIRS };

/** True when a straight walk from (x0, z0) to (x1, z1) only crosses cells that pass (sampled every half cell). */
export function clearLine(pass, x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d * 2.5);
  for (let k = 1; k <= n; k++) {
    const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n;
    if (x < 0 || z < 0 || x >= MAP || z >= MAP || !pass(Math.floor(z) * MAP + Math.floor(x))) return false;
  }
  return true;
}
