// What each wave brings and where it comes from, from the map seed and the wave number alone, so a reloaded game gets the same
// waves. Camp guards are made here too. No DOM; the Node tests check that waves grow and stay inside the map.
import { MAP } from './defs.js';
import { rng } from './util.js';

// cost in "wave points", and the first wave a kind may join
const KIND = { grunt: [1, 1], slinger: [1.4, 2], bat: [1.1, 4], brute: [4, 5], ram: [5, 6] };

/** Points a wave spends: grows a little faster than linearly, forever. */
export const waveBudget = n => Math.round(3 + n * 2.6 + Math.pow(n, 1.55) * 0.55);

/**
 * Wave n (1, 2, …): { n, boss, groups: [{ side, at, units: [kind…] }] }. side 0..3 is north, east, south, west; `at` is 0..1 along
 * that edge. Later waves split over two or three edges.
 */
export function waveDef(seed, n) {
  const R = rng((seed ^ Math.imul(n, 0x9e3779b1)) >>> 0);
  let pts = waveBudget(n);
  const units = [];
  const boss = n % 5 === 0;
  if (boss) units.push('chief');
  const kinds = Object.keys(KIND).filter(k => KIND[k][1] <= n);
  // rams and brutes come in limited numbers, so a wave is never only heavies
  let heavy = 0;
  while (pts > 0.9) {
    let k = kinds[(R() * kinds.length) | 0];
    if ((k === 'brute' || k === 'ram') && heavy >= 1 + Math.floor(n / 6)) k = 'grunt';
    if (k === 'brute' || k === 'ram') heavy++;
    units.push(k); pts -= KIND[k][0];
  }
  const nGroups = n >= 12 ? 3 : n >= 6 ? 2 : 1;
  const first = (R() * 4) | 0;
  const groups = Array.from({ length: nGroups }, (_, g) => ({ side: (first + g * (nGroups === 2 ? 2 : 1)) % 4, at: 0.2 + R() * 0.6, units: [] }));
  units.forEach((u, k) => groups[k % nGroups].units.push(u));
  return { n, boss, groups };
}

/** The cell a group enters on, before it is nudged to the nearest walkable land. */
export function edgeCell(side, at) {
  const p = Math.round(2 + at * (MAP - 5));
  return side === 0 ? [p, 1] : side === 1 ? [MAP - 2, p] : side === 2 ? [p, MAP - 2] : [1, p];
}

/** The guards of a camp of tier 1..5. */
export function campGuards(tier, seed) {
  const R = rng(seed >>> 0), out = [];
  const n = 2 + tier * 2;
  for (let k = 0; k < n; k++) {
    const r = R();
    out.push(tier >= 3 && k === 0 ? 'brute' : r < 0.32 && tier >= 2 ? 'slinger' : r < 0.42 && tier >= 4 ? 'brute' : 'grunt');
  }
  if (tier >= 5) out.push('chief');
  return out;
}
