// Small shared helpers: math, seeded random numbers and value noise. No DOM, so Node can import it too.
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const TAU = Math.PI * 2;
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapA = a => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };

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
/** Three octaves of value noise, roughly in [0, 1). */
export const fbm = (x, y, salt) => vnoise(x, y, salt) * 0.57 + vnoise(x * 2.03 + 17.3, y * 2.03 - 5.1, salt + 101) * 0.29 + vnoise(x * 4.1 - 3.7, y * 4.1 + 9.2, salt + 202) * 0.14;
