// Route planning: A* over (cell, mode) inside a window around start and goal; mode 0 walks (or swims, or wades through lava), mode 1 glides.
// What a sprout may cross comes from its traits (caps). Plain typed arrays, reused between calls. No DOM.
import { ck, ki, kj, DIRS } from './util.js';
import { F } from './world.js';

export const SPEED = { walk: 2.7, carry: 2.35, glide: 1.85, fly: 2.5, swim: 1.7, lava: 2.2 };
export const TAKEOFF_T = 0.4, LAND_T = 0.2, MAX_E = 100;

/** What a sprout can do. Tutorial sprouts have no traits and keep the original glide costs. */
export function capsOf(traits, world, carrying) {
  const t = traits || [], has = k => t.includes(k), tut = world.type === 'tut';
  return {
    swim: has('swim'), fire: has('fire'), climb: has('climb'), fly: has('fly'),
    up: has('climb') ? 3 : 1, down: has('climb') ? 8 : 2, glideUp: has('fly') ? 1 : 0,
    vw: carrying && !has('carry') ? SPEED.carry : SPEED.walk, vg: has('fly') ? SPEED.fly : SPEED.glide,
    glideE: tut ? 7 : has('fly') ? 3.5 : 13, takeoffE: tut ? 4 : has('fly') ? 2 : 6,
  };
}
/** Seconds per unit of distance to walk into a cell with these flags, or 0 when this sprout cannot stand there. */
export function walkCost(f, cp) {
  if (f & F.LAND) return 1 / cp.vw;
  if (f & F.WATER) return cp.swim ? 1 / SPEED.swim : 0;
  if (f & F.LAVA) return cp.fire ? 1 / SPEED.lava : 0;
  return 0;
}
export const canStand = (f, cp) => walkCost(f, cp) > 0;
const canGlide = (f, cp) => (f & F.LOW) && (!(f & F.LAVA) || cp.fire);

const MAXW = 128, MC = MAXW * MAXW, MS = MC * 2;
const wt = new Float32Array(MC), fo = new Uint8Array(MC), lv = new Int8Array(MC);
const pg = new Float32Array(MS), pt = new Float32Array(MS), pe = new Float32Array(MS), pfrom = new Int32Array(MS), pstamp = new Uint32Array(MS), pclosed = new Uint32Array(MS);
const heap = { a: new Int32Array(MS * 4), f: new Float32Array(MS * 4), n: 0 };
let pgen = 0;
export const stats = { states: 0, plans: 0 };
function push(c, f) {
  let i = heap.n++; heap.a[i] = c; heap.f[i] = f;
  while (i > 0) { const p = (i - 1) >> 1; if (heap.f[p] <= heap.f[i]) break; const ta = heap.a[p], tf = heap.f[p]; heap.a[p] = heap.a[i]; heap.f[p] = heap.f[i]; heap.a[i] = ta; heap.f[i] = tf; i = p; }
}
function pop() {
  const top = heap.a[0]; heap.n--;
  if (heap.n > 0) {
    heap.a[0] = heap.a[heap.n]; heap.f[0] = heap.f[heap.n]; let i = 0;
    for (;;) { const l = i * 2 + 1, r = l + 1; let m = i;
      if (l < heap.n && heap.f[l] < heap.f[m]) m = l; if (r < heap.n && heap.f[r] < heap.f[m]) m = r; if (m === i) break;
      const ta = heap.a[m], tf = heap.f[m]; heap.a[m] = heap.a[i]; heap.f[m] = heap.f[i]; heap.a[i] = ta; heap.f[i] = tf; i = m; }
  }
  return top;
}

/**
 * Plan from cell `start` (in mode m0) to stand on `goal`. policy: 'walk' (mode 0 only), 'glide' (take off at once, land only at the goal)
 * or 'mix' (both; cost = time + lambda × energy). Returns { cells, modes, time, energy } (modes[k] = mode used to reach cells[k]) or null.
 */
export function plan(world, cp, start, goal, policy, lambda, m0 = 0) {
  const si = ki(start), sj = kj(start), gi = ki(goal), gj = kj(goal);
  if (start === goal && m0 === 0) return { cells: [], modes: [], time: 0, energy: 0 };
  let M = 12;
  const span = Math.max(Math.abs(si - gi), Math.abs(sj - gj));
  if (span + 3 > MAXW) return null;
  if (span + M * 2 + 1 > MAXW) M = (MAXW - span - 1) >> 1;
  const x0 = Math.min(si, gi) - M, z0 = Math.min(sj, gj) - M, ww = Math.abs(si - gi) + M * 2 + 1, wh = Math.abs(sj - gj) + M * 2 + 1;
  // the window: walking cost, glide/ground flags and terrace level of every cell
  for (let z = 0; z < wh; z++) for (let x = 0; x < ww; x++) {
    const n = z * ww + x, ch = world.at(x0 + x, z0 + z), l = world.l, f = ch.revealed ? ch.flags[l] : 0;
    wt[n] = walkCost(f, cp); fo[n] = canGlide(f, cp) ? ((f & F.LAND) ? 2 : 1) : 0; lv[n] = ch.lvl[l];
  }
  const s0 = (sj - z0) * ww + (si - x0), g0 = (gj - z0) * ww + (gi - x0);
  if (!wt[g0]) return null;
  const hmul = 1 / Math.max(cp.vw, cp.vg);
  pgen++; heap.n = 0; stats.plans++;
  const S0 = s0 * 2 + m0;
  const oct = n => { const dx = Math.abs(n % ww - gi + x0), dz = Math.abs(((n / ww) | 0) - gj + z0); return (Math.max(dx, dz) + 0.41421356 * Math.min(dx, dz)) * hmul; };
  pstamp[S0] = pgen; pg[S0] = 0; pt[S0] = 0; pe[S0] = 0; pfrom[S0] = -1; push(S0, oct(s0));
  const relax = (from, to, dt, de) => {
    if (pclosed[to] === pgen) return;
    const g = pg[from] + dt + lambda * de;
    if (pstamp[to] !== pgen || g < pg[to] - 1e-6) { pstamp[to] = pgen; pg[to] = g; pt[to] = pt[from] + dt; pe[to] = pe[from] + de; pfrom[to] = from; push(to, g + oct(to >> 1)); }
  };
  let guard = 0;
  while (heap.n) {
    const st = pop();
    if (pclosed[st] === pgen) continue;
    pclosed[st] = pgen; guard++;
    const c = st >> 1, m = st & 1;
    if (c === g0 && m === 0) {
      const cells = [], modes = []; let k = st;
      while (pfrom[k] >= 0) { const f = pfrom[k]; if ((f >> 1) !== (k >> 1)) { const n = k >> 1; cells.push(ck(x0 + n % ww, z0 + ((n / ww) | 0))); modes.push(k & 1); } k = f; }
      stats.states += guard;
      return { cells: cells.reverse(), modes: modes.reverse(), time: pt[st], energy: pe[st] };
    }
    // take off or land in place
    if (m === 0 && fo[c] === 2 && policy !== 'walk' && (policy === 'mix' || c === s0)) relax(st, st + 1, TAKEOFF_T, cp.takeoffE);
    if (m === 1 && wt[c] && (policy !== 'glide' || c === g0)) relax(st, st - 1, LAND_T, 0);
    if (policy === 'glide' && m === 0) continue;
    const i = c % ww, j = (c / ww) | 0, h = lv[c];
    for (const [di, dj, d] of DIRS) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= ww || nj >= wh) continue;
      const n = nj * ww + ni, dh = lv[n] - h;
      if (m === 0) {
        if (!wt[n] || dh > cp.up || dh < -cp.down) continue;
        if (di && dj && (!wt[j * ww + ni] || !wt[nj * ww + i])) continue;
        relax(st, n * 2, d * wt[n] + (dh > 0 ? dh * 0.3 : 0), 0);
      } else {
        if (!fo[n] || dh > cp.glideUp) continue;
        if (di && dj && (!fo[j * ww + ni] || !fo[nj * ww + i])) continue;
        relax(st, n * 2 + 1, d / cp.vg, cp.glideE * d);
      }
    }
  }
  stats.states += guard;
  return null;
}

/** Cells around a goal in rings (breadth first over anything low), that `ok(flags, cell)` accepts and `skip` does not hold. */
export function spread(world, goal, count, skip, ok, maxVisit = 600) {
  const out = [], seen = new Set([goal]), q = [goal];
  for (let h = 0; h < q.length && out.length < count && h < maxVisit; h++) {
    const c = q[h], i = ki(c), j = kj(c), f = world.flags(i, j);
    if (ok(f, c) && !skip.has(c)) out.push(c);
    for (const [di, dj] of DIRS) {
      const n = ck(i + di, j + dj);
      if (seen.has(n)) continue;
      seen.add(n);
      if (world.flags(i + di, j + dj) & F.LOW) q.push(n);
    }
  }
  return out;
}
/** The closest cell to c (c itself if fine) that ok() accepts, searching outward up to r cells; -1 if none. */
export function nearest(world, c, ok, r = 8) {
  const i0 = ki(c), j0 = kj(c);
  if (ok(world.flags(i0, j0), c)) return c;
  let best = -1, bd = 1e9;
  for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
    const d = Math.hypot(i - i0, j - j0);
    if (d < bd && ok(world.flags(i, j), ck(i, j))) { bd = d; best = ck(i, j); }
  }
  return best;
}
