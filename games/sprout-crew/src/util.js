// Small shared helpers: math, seeded random numbers, value noise and cell keys. No DOM, so Node can import it too.
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const TAU = Math.PI * 2;
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const wrapA = a => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

/** mulberry32: a function giving numbers in [0, 1), like Math.random. */
export function rng(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/** A stable number in [0, 1) for an integer lattice point and a salt. */
export function hash2(i, j, salt) {
  let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1);
  h = Math.imul(h ^ h >>> 15, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Smooth value noise in [0, 1). */
export function vnoise(x, y, salt) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(i, j, salt), b = hash2(i + 1, j, salt), c = hash2(i, j + 1, salt), d = hash2(i + 1, j + 1, salt);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Two octaves of value noise, roughly in [0, 1). */
export const fbm = (x, y, salt) => vnoise(x, y, salt) * 0.66 + vnoise(x * 2.1 + 17.3, y * 2.1 - 5.1, salt + 101) * 0.34;

// A cell of the endless grid is one number: (i, j) packed so Maps and Sets can key on it.
const KB = 0x100000, OFF = 0x80000;
export const ck = (i, j) => (i + OFF) * KB + (j + OFF);
export const ki = c => Math.floor(c / KB) - OFF;
export const kj = c => c % KB - OFF;
/** Cell centre in world units: cell (i, j) spans [i, i + 1) × [j, j + 1). */
export const cxk = c => ki(c) + 0.5, czk = c => kj(c) + 0.5;
export const cellOf = (x, z) => ck(Math.floor(x), Math.floor(z));
/** Octile distance between two cells, in cells. */
export function octile(a, b) {
  const dx = Math.abs(ki(a) - ki(b)), dz = Math.abs(kj(a) - kj(b));
  return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
}
export const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
