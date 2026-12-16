// Tiny Drive models: every mesh is built here from boxes, cylinders and jittered icosahedra, with flat vertex colours.
import { Geo, ICO_V, ICO_F, rng, TAU } from './engine.js';

export const C = {
  body: [1.0, 0.45, 0.47], roof: [1.0, 0.95, 0.86], glass: [0.30, 0.36, 0.52], bumper: [0.95, 0.93, 0.92], lamp: [1.0, 0.97, 0.70],
  tail: [0.95, 0.28, 0.34], tire: [0.25, 0.24, 0.32], hub: [0.96, 0.96, 0.98], gold: [1.0, 0.83, 0.28],
  leaf: [0.46, 0.82, 0.52], leaf2: [0.62, 0.89, 0.54], pine: [0.34, 0.70, 0.54], trunk: [0.62, 0.42, 0.32],
  rock: [0.74, 0.72, 0.84], cone: [1.0, 0.58, 0.25], white: [0.98, 0.97, 0.96], crate: [0.88, 0.65, 0.40], crateD: [0.70, 0.47, 0.28],
  pink: [1.0, 0.50, 0.72], steel: [0.62, 0.64, 0.74], cloud: [1.0, 1.0, 1.0],
  wood: [0.80, 0.55, 0.36], woodEnd: [0.98, 0.84, 0.62], stone: [0.72, 0.71, 0.80], iron: [0.70, 0.78, 0.90], rust: [0.95, 0.55, 0.30],
  crystal: [0.45, 0.95, 1.0], lav: [0.74, 0.58, 1.0], mint: [0.55, 0.95, 0.75], red: [1.0, 0.28, 0.34], ink: [0.23, 0.20, 0.33],
  snow: [0.96, 0.98, 1.0], cactus: [0.40, 0.74, 0.46],
};

// the toy car; the garage's paints rebuild it with another body and roof colour
export function carMeshFor(body, roof) {
  const g = new Geo();
  g.box(-0.5, 0.2, -0.82, 0.5, 0.56, 0.82, body);
  g.box(-0.46, 0.56, -0.78, 0.46, 0.6, 0.8, body);
  g.box(-0.53, 0.17, 0.76, 0.53, 0.33, 0.92, C.bumper); g.box(-0.53, 0.17, -0.92, 0.53, 0.33, -0.76, C.bumper);
  g.box(-0.42, 0.6, -0.58, 0.42, 0.66, 0.34, roof);
  g.box(-0.40, 0.66, -0.54, 0.40, 0.9, 0.30, C.glass);
  g.box(-0.45, 0.9, -0.6, 0.45, 1.0, 0.36, body);
  g.box(-0.12, 1.0, -0.6, 0.12, 1.02, 0.36, roof);
  g.box(-0.13, 0.56, 0.2, 0.13, 0.62, 0.82, roof);
  g.box(-0.40, 0.38, 0.81, -0.18, 0.52, 0.86, C.lamp); g.box(0.18, 0.38, 0.81, 0.40, 0.52, 0.86, C.lamp);
  g.box(-0.43, 0.38, -0.86, -0.26, 0.48, -0.81, C.tail); g.box(0.26, 0.38, -0.86, 0.43, 0.48, -0.81, C.tail);
  g.box(0.26, 1.0, -0.46, 0.3, 1.36, -0.42, C.steel); g.ico(0.28, 1.42, -0.44, 0.08, 0.08, 0.08, C.gold);
  return g.mesh();
}
export const carMesh = carMeshFor(C.body, C.roof);
export const wheelMesh = new Geo().wheel(0.3, 0.24, 8, C.tire, C.hub).mesh();
// boat hull that pops out under the car on water
export const hullMesh = (() => {
  const g = new Geo(), hull = [0.40, 0.66, 0.98], band = C.white, stripe = C.red;
  const top = [[-0.66, 0.24, -1.0], [0.66, 0.24, -1.0], [0.66, 0.24, 0.8], [0, 0.24, 1.35], [-0.66, 0.24, 0.8]];
  const mid = top.map(p => [p[0] * 0.98, 0.1, p[2] * 0.98]);
  const bot = top.map(p => [p[0] * 0.55, -0.2, p[2] * 0.8]);
  for (let k = 0; k < 5; k++) {
    const n = (k + 1) % 5;
    g.quad(top[k], top[n], mid[n], mid[k], k === 4 || k === 1 ? stripe : band);
    g.quad(mid[k], mid[n], bot[n], bot[k], hull);
  }
  g.tri(bot[0], bot[1], bot[2], hull); g.tri(bot[0], bot[2], bot[4], hull); g.tri(bot[2], bot[3], bot[4], hull);
  return g.mesh();
})();
// glider wings + tail (scaled sideways to unfold)
export const wingMesh = (() => {
  const g = new Geo(), w = C.white, tip = C.pink;
  for (const s of [-1, 1]) {
    g.quad([s * 0.45, 0.62, 0.3], [s * 1.55, 0.66, -0.05], [s * 1.55, 0.66, -0.4], [s * 0.45, 0.62, -0.35], w);
    g.quad([s * 0.45, 0.56, 0.3], [s * 1.55, 0.6, -0.05], [s * 1.55, 0.6, -0.4], [s * 0.45, 0.56, -0.35], w);
    g.quad([s * 1.55, 0.6, -0.05], [s * 1.95, 0.64, -0.25], [s * 1.95, 0.64, -0.5], [s * 1.55, 0.6, -0.4], tip);
    g.quad([s * 1.55, 0.66, -0.05], [s * 1.95, 0.7, -0.25], [s * 1.95, 0.7, -0.5], [s * 1.55, 0.66, -0.4], tip);
  }
  g.box(-0.05, 0.95, -0.95, 0.05, 1.45, -0.65, tip);
  g.box(-0.6, 0.98, -0.98, 0.6, 1.03, -0.75, w);
  return g.mesh();
})();
export const spoilerMesh = new Geo().box(-0.36, 0.56, -0.86, -0.3, 0.82, -0.8, C.ink).box(0.3, 0.56, -0.86, 0.36, 0.82, -0.8, C.ink)
  .box(-0.58, 0.82, -0.98, 0.58, 0.88, -0.72, C.gold).mesh();
export const armorMesh = (() => {
  const g = new Geo(), plate = C.steel, rivet = C.white;
  for (const s of [-1, 1]) { g.box(s * 0.5, 0.24, -0.6, s * 0.56, 0.5, 0.6, plate); g.box(s * 0.555, 0.34, -0.3, s * 0.575, 0.4, -0.24, rivet); g.box(s * 0.555, 0.34, 0.24, s * 0.575, 0.4, 0.3, rivet); }
  g.box(-0.48, 0.12, 0.92, 0.48, 0.42, 1.0, plate); g.box(-0.3, 0.42, 0.93, -0.22, 0.5, 0.99, plate); g.box(0.22, 0.42, 0.93, 0.3, 0.5, 0.99, plate);
  return g.mesh();
})();
export const turretMesh = new Geo().cyl(0, 0, 0, 0.12, 0.2, 0.17, 8, C.ink).ico(0, 0.16, 0, 0.15, 0.12, 0.15, C.gold)
  .box(-0.045, 0.12, 0.05, 0.045, 0.21, 0.5, C.ink).box(-0.06, 0.11, 0.46, 0.06, 0.22, 0.54, C.pink).mesh();
export const turret2Mesh = new Geo().cyl(0, 0, 0, 0.12, 0.24, 0.2, 8, C.ink).ico(0, 0.17, 0, 0.18, 0.13, 0.18, C.gold)
  .box(-0.15, 0.12, 0.05, -0.07, 0.21, 0.55, C.ink).box(0.07, 0.12, 0.05, 0.15, 0.21, 0.55, C.ink)
  .box(-0.17, 0.11, 0.5, -0.05, 0.22, 0.58, C.pink).box(0.05, 0.11, 0.5, 0.17, 0.22, 0.58, C.pink).mesh();

// ---------- nature ----------
export const treeMeshes = [
  (() => { const g = new Geo(), R = rng(3); g.cyl(0, 0, 0, 0.75, 0.15, 0.1, 6, C.trunk); g.ico(0, 1.2, 0, 0.72, 0.66, 0.72, C.leaf, 0.25, R); g.ico(0.3, 1.55, 0.1, 0.42, 0.4, 0.42, C.leaf2, 0.2, R); return g.mesh(); })(),
  (() => { const g = new Geo(); g.cyl(0, 0, 0, 0.5, 0.13, 0.1, 6, C.trunk); g.cyl(0, 0, 0.4, 1.2, 0.78, 0, 7, C.pine); g.cyl(0, 0, 0.85, 1.6, 0.6, 0, 7, C.pine, 0.4); g.cyl(0, 0, 1.25, 2.0, 0.42, 0, 7, C.pine, 0.8); return g.mesh(); })(),
  (() => { const g = new Geo(), sp = [0.42, 0.64, 0.62]; g.cyl(0, 0, 0, 0.5, 0.13, 0.1, 6, C.trunk); g.cyl(0, 0, 0.4, 1.2, 0.78, 0, 7, sp); g.cyl(0, 0, 0.95, 1.2, 0.5, 0, 7, C.snow);
    g.cyl(0, 0, 0.85, 1.6, 0.6, 0, 7, sp, 0.4); g.cyl(0, 0, 1.35, 1.6, 0.36, 0, 7, C.snow, 0.4); g.cyl(0, 0, 1.25, 2.0, 0.42, 0, 7, sp, 0.8); g.cyl(0, 0, 1.75, 2.0, 0.2, 0, 7, C.snow, 0.8); return g.mesh(); })(),
  (() => { const g = new Geo(); g.cyl(0, 0, 0, 1.4, 0.24, 0.2, 7, C.cactus); g.ico(0, 1.4, 0, 0.2, 0.12, 0.2, C.cactus);
    g.box(0.18, 0.6, -0.08, 0.52, 0.74, 0.08, C.cactus); g.box(0.4, 0.74, -0.08, 0.52, 1.05, 0.08, C.cactus);
    g.box(-0.5, 0.42, -0.08, -0.18, 0.56, 0.08, C.cactus); g.box(-0.5, 0.56, -0.08, -0.38, 0.82, 0.08, C.cactus);
    g.ico(0, 1.52, 0, 0.11, 0.08, 0.11, C.pink); return g.mesh(); })(),
];
export const stumpMesh = new Geo().cyl(0, 0, 0, 0.28, 0.17, 0.15, 6, C.trunk).cyl(0, 0, 0.28, 0.29, 0.15, 0.15, 6, C.woodEnd).mesh();
const rockGeo = (seed, specks, crystals) => {
  const g = new Geo(), R = rng(seed);
  g.ico(0, 0.25, 0, 1, 0.65, 0.9, specks ? [0.62, 0.60, 0.72] : C.rock, 0.35, R, 0.1);
  if (specks) for (let k = 0; k < 6; k++) { const v = ICO_V[(k * 5 + 1) % 12]; g.ico(v[0] * 0.85, 0.25 + v[1] * 0.55, v[2] * 0.8, 0.17, 0.13, 0.17, k % 2 ? C.rust : [0.9, 0.72, 0.5], 0.2, R); }
  if (crystals) for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4; g.ico(Math.cos(a) * 0.45, 0.75 + k * 0.08, Math.sin(a) * 0.4, 0.16, 0.42, 0.16, C.crystal, 0.1, R, 0.2); }
  return g.mesh();
};
export const rockMeshes = [rockGeo(11, false, false), rockGeo(12, true, false), rockGeo(13, false, true)];   // stone, iron ore, crystal

// ---------- props ----------
export const coneMesh = new Geo().box(-0.3, 0, -0.3, 0.3, 0.07, 0.3, C.cone).cyl(0, 0, 0.07, 0.36, 0.25, 0.17, 8, C.cone).cyl(0, 0, 0.36, 0.52, 0.17, 0.12, 8, C.white)
  .cyl(0, 0, 0.52, 0.8, 0.12, 0.03, 8, C.cone).mesh();
export const crateMesh = (() => {
  const g = new Geo(), s = 0.35, e = 0.37;
  g.box(-s, -s, -s, s, s, s, C.crate);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(x * e - 0.07 * x, -e, z * e - 0.07 * z, x * e, e, z * e, C.crateD);
  for (const y of [-1, 1]) { g.box(-e, y * e - 0.07 * y, -e, e, y * e, -e + 0.07, C.crateD); g.box(-e, y * e - 0.07 * y, e - 0.07, e, y * e, e, C.crateD); }
  return g.mesh();
})();
export const ballMesh = (() => {
  const g = new Geo(), cols = [[1, 0.45, 0.5], C.white, [0.4, 0.75, 1], [1, 0.85, 0.35]];
  const vs = ICO_V.map(v => v.map(c => c * 0.4));
  ICO_F.forEach((f, n) => g.tri(vs[f[0]], vs[f[1]], vs[f[2]], cols[n % 4]));
  return g.mesh();
})();
export const starMesh = (() => {
  const g = new Geo(), pts = [];
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.22 : 0.5; pts.push([Math.cos(a) * r, Math.sin(a) * r, 0]); }
  for (let i = 0; i < 10; i++) { const a = pts[i], b = pts[(i + 1) % 10]; g.tri([0, 0, 0.16], a, b, C.gold); g.tri([0, 0, -0.16], b, a, [1, 0.74, 0.2]); }
  return g.mesh();
})();
export const springMesh = new Geo().cyl(0, 0, 0, 0.12, 0.8, 0.8, 10, C.steel).cyl(0, 0, 0.12, 0.2, 0.4, 0.4, 8, [0.45, 0.45, 0.55])
  .cyl(0, 0, 0.2, 0.36, 0.78, 0.7, 10, C.pink).cyl(0, 0, 0.36, 0.4, 0.5, 0.5, 10, [1, 0.8, 0.9]).mesh();
export const skypadMesh = (() => {
  const g = new Geo().cyl(0, 0, 0, 0.14, 1.25, 1.25, 12, C.steel).cyl(0, 0, 0.14, 0.24, 0.6, 0.6, 8, [0.45, 0.45, 0.55])
    .cyl(0, 0, 0.24, 0.42, 1.2, 1.1, 12, C.lav).cyl(0, 0, 0.42, 0.46, 0.8, 0.8, 12, [0.9, 0.84, 1.0]);
  for (const s of [-1, 1]) g.quad([s * 0.12, 0.47, 0.25], [s * 0.75, 0.47, -0.05], [s * 0.75, 0.47, -0.3], [s * 0.12, 0.47, -0.1], C.white);
  return g.mesh();
})();
export const chevMesh = (() => {
  const g = new Geo(), col = [0.96, 1.0, 1.0];
  for (const zo of [-0.5, 0.35]) {
    const L = [[-0.75, 0, zo - 0.35], [-0.5, 0, zo - 0.35], [0, 0, zo + 0.1], [0, 0, zo + 0.42]];
    const Rr = L.map(p => [-p[0], p[1], p[2]]);
    const up = p => [p[0], 0.08, p[2]];
    g.quad(up(L[0]), up(L[1]), up(L[2]), up(L[3]), col); g.quad(up(Rr[0]), up(Rr[1]), up(Rr[2]), up(Rr[3]), col);
  }
  return g.mesh();
})();
export const cloudMeshes = [0, 1, 2].map(n => {
  const g = new Geo(), R = rng(50 + n);
  for (let k = 0; k < 4; k++) g.ico((k - 1.5) * 1.3, (R() - 0.3) * 0.6, (R() - 0.5) * 1.2, 1.1 + R() * 0.6, 0.8 + R() * 0.4, 1.0 + R() * 0.5, C.cloud, 0.2, R, 0.03);
  return g.mesh();
});
export const lampMesh = new Geo().cyl(0, 0, 0, 0.63, 0.42, 0.42, 10, [1, 0.95, 0.55]).mesh();

// ---------- buildings ----------
const houseCols = [[[0.70, 0.92, 0.82], [1.0, 0.55, 0.55]], [[0.86, 0.80, 1.0], [0.40, 0.72, 0.85]], [[1.0, 0.93, 0.62], [0.95, 0.50, 0.62]]];
export function houseGeo(n) {
  const g = new Geo(), [wall, roof] = houseCols[n % 3];
  g.box(-0.9, 0, -0.9, 0.9, 1.2, 0.9, wall);
  g.quad([-1.05, 1.2, -1.05], [1.05, 1.2, -1.05], [1.05, 2.05, 0], [-1.05, 2.05, 0], roof);
  g.quad([-1.05, 1.2, 1.05], [1.05, 1.2, 1.05], [1.05, 2.05, 0], [-1.05, 2.05, 0], roof);
  g.tri([-0.9, 1.2, -0.9], [-0.9, 1.2, 0.9], [-0.9, 1.95, 0], wall); g.tri([0.9, 1.2, -0.9], [0.9, 1.2, 0.9], [0.9, 1.95, 0], wall);
  g.box(-0.25, 0, 0.9, 0.25, 0.75, 0.96, [0.55, 0.40, 0.45]);
  g.box(0.42, 0.55, 0.9, 0.72, 0.85, 0.95, [0.70, 0.88, 1.0]); g.box(-0.72, 0.55, 0.9, -0.42, 0.85, 0.95, [0.70, 0.88, 1.0]);
  g.box(0.4, 1.5, -0.6, 0.62, 2.2, -0.38, [0.85, 0.75, 0.75]);
  return g;
}
export const houseMeshes = [0, 1, 2].map(n => houseGeo(n).mesh());
export function lighthouseGeo() {
  const g = new Geo(), bands = [C.white, [1, 0.42, 0.45], C.white, [1, 0.42, 0.45]];
  for (let b = 0; b < 4; b++) g.cyl(0, 0, b * 0.8, (b + 1) * 0.8, 0.72 - b * 0.06, 0.66 - b * 0.06, 10, bands[b]);
  g.cyl(0, 0, 3.2, 3.32, 0.75, 0.75, 10, C.steel); g.cyl(0, 0, 3.95, 4.5, 0.6, 0, 10, [1, 0.42, 0.45]);
  return g;
}
// the workshop: door faces +z (towards its pad), a big wrench on the roof
export const stationMesh = (() => {
  const g = new Geo(), wall = [1.0, 0.95, 0.86], roof = [0.36, 0.78, 0.76], door = [0.42, 0.40, 0.55];
  g.box(-1.0, 0, -0.9, 1.0, 1.35, 0.9, wall);
  g.quad([-1.15, 1.35, -1.05], [1.15, 1.35, -1.05], [1.15, 2.0, 0], [-1.15, 2.0, 0], roof);
  g.quad([-1.15, 1.35, 1.05], [1.15, 1.35, 1.05], [1.15, 2.0, 0], [-1.15, 2.0, 0], roof);
  g.tri([-1.0, 1.35, -0.9], [-1.0, 1.35, 0.9], [-1.0, 1.9, 0], wall); g.tri([1.0, 1.35, -0.9], [1.0, 1.35, 0.9], [1.0, 1.9, 0], wall);
  g.box(-0.62, 0, 0.9, 0.62, 1.05, 0.95, door);
  for (let k = 0; k < 4; k++) g.box(-0.62, 0.2 + k * 0.22, 0.95, 0.62, 0.24 + k * 0.22, 0.97, [0.55, 0.52, 0.68]);
  g.box(-0.95, 1.15, 0.9, 0.95, 1.33, 0.96, C.gold);
  // wrench sign
  g.box(-0.08, 2.0, -0.08, 0.08, 2.9, 0.08, C.gold);
  g.box(-0.34, 2.85, -0.08, -0.12, 3.25, 0.08, C.gold); g.box(0.12, 2.85, -0.08, 0.34, 3.25, 0.08, C.gold); g.box(-0.34, 2.82, -0.08, 0.34, 2.95, 0.08, C.gold);
  g.ico(0, 2.0, 0, 0.18, 0.12, 0.18, C.gold);
  return g.mesh();
})();
// rainbow gate, opening along x, you drive through along z
export const gateMesh = (() => {
  const g = new Geo(), bands = [[1, 0.45, 0.5], [1, 0.66, 0.3], [1, 0.9, 0.4], [0.5, 0.9, 0.55], [0.45, 0.75, 1], [0.7, 0.55, 1]];
  const seg = 14, d = 0.22;
  bands.forEach((col, b) => {
    const r1 = 2.5 - b * 0.2, r0 = r1 - 0.2;
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI, a1 = (k + 1) / seg * Math.PI;
      const P = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r + 0.2, z];
      g.quad(P(r0, a0, d), P(r1, a0, d), P(r1, a1, d), P(r0, a1, d), col);
      g.quad(P(r0, a0, -d), P(r1, a0, -d), P(r1, a1, -d), P(r0, a1, -d), col);
      g.quad(P(r1, a0, -d), P(r1, a1, -d), P(r1, a1, d), P(r1, a0, d), col);
      g.quad(P(r0, a0, -d), P(r0, a1, -d), P(r0, a1, d), P(r0, a0, d), col);
    }
  });
  g.box(-2.55, 0, -0.3, -1.25, 0.25, 0.3, C.white); g.box(1.25, 0, -0.3, 2.55, 0.25, 0.3, C.white);
  return g.mesh();
})();
export const ringMesh = (() => {
  const g = new Geo(), seg = 16, R = 1.7, r = 0.16;
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * TAU, a1 = (k + 1) / seg * TAU, col = k % 2 ? C.gold : [1, 0.95, 0.7];
    const P = (rr, a, z) => [Math.cos(a) * rr, Math.sin(a) * rr, z];
    g.quad(P(R - r, a0, r), P(R + r, a0, r), P(R + r, a1, r), P(R - r, a1, r), col);
    g.quad(P(R - r, a0, -r), P(R + r, a0, -r), P(R + r, a1, -r), P(R - r, a1, -r), col);
    g.quad(P(R + r, a0, -r), P(R + r, a1, -r), P(R + r, a1, r), P(R + r, a0, r), col);
    g.quad(P(R - r, a0, -r), P(R - r, a1, -r), P(R - r, a1, r), P(R - r, a0, r), col);
  }
  return g.mesh();
})();

// ---------- pickups (lie down with roll = pi/2 for the log) ----------
export const pickMeshes = [
  new Geo().cyl(0, 0, -0.28, 0.28, 0.16, 0.16, 6, C.wood).cyl(0, 0, 0.28, 0.3, 0.13, 0.13, 6, C.woodEnd).cyl(0, 0, -0.3, -0.28, 0.13, 0.13, 6, C.woodEnd).mesh(),
  new Geo().ico(0, 0, 0, 0.22, 0.18, 0.2, C.stone, 0.3, rng(4)).mesh(),
  new Geo().box(-0.22, -0.08, -0.12, 0.22, 0.06, 0.12, C.iron).box(-0.17, 0.06, -0.08, 0.17, 0.12, 0.08, [0.86, 0.92, 1.0]).mesh(),
  new Geo().ico(0, 0, 0, 0.15, 0.3, 0.15, C.crystal, 0.1, rng(5), 0.25).mesh(),
];

// ---------- critters ----------
const eyes = (g, x, y, z, s = 1) => {
  for (const e of [-1, 1]) { g.box(e * x - 0.07 * s, y - 0.07 * s, z, e * x + 0.07 * s, y + 0.07 * s, z + 0.05 * s, C.white); g.box(e * x - 0.035 * s, y - 0.04 * s, z + 0.04 * s, e * x + 0.035 * s, y + 0.03 * s, z + 0.07 * s, C.ink); }
};
export const bugMesh = (() => {
  const g = new Geo(), R = rng(21), shell = [0.62, 0.48, 0.92], stripe = [0.78, 0.66, 1.0];
  g.ico(0, 0.3, -0.05, 0.6, 0.42, 0.66, shell, 0.12, R, 0.08);
  for (const z of [-0.3, 0.05]) g.box(-0.5, 0.52 + z * 0.1, z - 0.04, 0.5, 0.6 + z * 0.1, z + 0.04, stripe);
  g.ico(0, 0.28, 0.6, 0.3, 0.24, 0.24, C.ink, 0.1, R);
  eyes(g, 0.12, 0.34, 0.78);
  g.box(-0.02, 0.48, 0.65, 0.02, 0.72, 0.69, C.ink); g.ico(0, 0.74, 0.67, 0.05, 0.05, 0.05, C.pink);
  for (const s of [-1, 1]) for (const z of [-0.35, 0, 0.35]) g.box(s * 0.5, 0, z - 0.04, s * 0.66, 0.12, z + 0.04, C.ink);
  return g.mesh();
})();
export const bugBallMesh = (() => {
  const g = new Geo(), cols = [[0.62, 0.48, 0.92], [0.78, 0.66, 1.0]];
  const vs = ICO_V.map(v => v.map(c => c * 0.55));
  ICO_F.forEach((f, n) => g.tri(vs[f[0]], vs[f[1]], vs[f[2]], cols[n % 2]));
  return g.mesh();
})();
export const golemMesh = (() => {
  const g = new Geo(), R = rng(31), rock = [0.64, 0.60, 0.76], dark = [0.50, 0.47, 0.62];
  g.box(-0.55, 0, -0.3, -0.2, 0.6, 0.25, dark); g.box(0.2, 0, -0.3, 0.55, 0.6, 0.25, dark);
  g.ico(0, 1.2, 0, 0.95, 0.8, 0.75, rock, 0.25, R, 0.1);
  g.ico(0, 2.05, 0.1, 0.5, 0.42, 0.45, rock, 0.2, R, 0.1);
  g.ico(-0.25, 2.4, -0.05, 0.28, 0.12, 0.25, C.leaf, 0.3, R); g.ico(0.2, 1.75, -0.55, 0.3, 0.14, 0.2, C.leaf2, 0.3, R);
  for (const e of [-1, 1]) g.box(e * 0.18 - 0.07, 2.02, 0.48, e * 0.18 + 0.07, 2.14, 0.56, [1, 0.85, 0.3]);
  return g.mesh();
})();
export const golemArmMesh = new Geo().ico(0, -0.45, 0, 0.36, 0.55, 0.36, [0.58, 0.55, 0.70], 0.25, rng(32), 0.1).mesh();
export const jellyMesh = (() => {
  const g = new Geo(), dome = [1.0, 0.62, 0.86], lite = [1.0, 0.82, 0.94];
  const vs = ICO_V.map(v => [v[0] * 0.6, Math.max(v[1], -0.15) * 0.5 + 0.3, v[2] * 0.6]);
  ICO_F.forEach((f, n) => g.tri(vs[f[0]], vs[f[1]], vs[f[2]], n % 3 ? dome : lite));
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, x = Math.cos(a) * 0.36, z = Math.sin(a) * 0.36; g.box(x - 0.04, -0.4, z - 0.04, x + 0.04, 0.25, z + 0.04, lite); }
  eyes(g, 0.16, 0.42, 0.5, 0.9);
  return g.mesh();
})();
export const finMesh = (() => {
  const g = new Geo(), fin = [0.40, 0.48, 0.68], back = [0.48, 0.58, 0.80];
  const a = [0, 0, 0.55], b = [0, 0, -0.45], c = [0, 1.05, -0.35];
  for (const s of [-0.07, 0.07]) g.tri([s, a[1], a[2]], [s, b[1], b[2]], [s, c[1], c[2]], fin);
  g.quad([-0.07, 0, 0.55], [0.07, 0, 0.55], [0.07, 1.05, -0.35], [-0.07, 1.05, -0.35], fin);
  g.ico(0, -0.25, 0, 0.6, 0.3, 1.3, back, 0.15, rng(41));
  return g.mesh();
})();
export const crowMesh = (() => {
  const g = new Geo(), R = rng(51), body = [0.30, 0.28, 0.44];
  g.ico(0, 0, 0, 0.34, 0.3, 0.55, body, 0.15, R);
  g.ico(0, 0.18, 0.48, 0.24, 0.22, 0.24, body, 0.1, R);
  { const a = [-0.08, 0.1, 0.64], b = [0.08, 0.1, 0.64], c = [0.08, 0.22, 0.64], d = [-0.08, 0.22, 0.64], t = [0, 0.13, 0.95];   // beak
    g.tri(a, b, t, C.cone); g.tri(b, c, t, C.cone); g.tri(c, d, t, C.cone); g.tri(d, a, t, C.cone); }
  eyes(g, 0.1, 0.25, 0.66, 0.7);
  g.box(-0.18, -0.02, -0.85, 0.18, 0.04, -0.45, body);
  return g.mesh();
})();
export const crowWingMesh = new Geo().quad([0, 0, 0.25], [1.0, 0.05, 0.05], [1.0, 0.05, -0.3], [0, 0, -0.3], [0.36, 0.34, 0.52])
  .quad([1.0, 0.05, 0.05], [1.35, 0.0, -0.15], [1.35, 0, -0.35], [1.0, 0.05, -0.3], [0.44, 0.42, 0.60]).mesh();
export const droneMesh = (() => {
  const g = new Geo(), shell = [0.92, 0.92, 0.98], dark = C.ink, rotor = [0.62, 0.86, 1.0];
  g.box(-0.42, -0.15, -0.42, 0.42, 0.18, 0.42, shell);
  g.box(-0.2, 0.18, -0.2, 0.2, 0.28, 0.2, [1, 0.62, 0.72]);
  g.box(-0.14, -0.08, 0.42, 0.14, 0.1, 0.48, dark); g.box(-0.07, -0.03, 0.47, 0.07, 0.06, 0.5, C.red);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    g.box(x * 0.3 - 0.04, 0.02, z * 0.3 - 0.04, x * 0.7 + 0.04, 0.08, z * 0.7 + 0.04, dark);
    g.cyl(x * 0.7, z * 0.7, 0.1, 0.13, 0.3, 0.3, 8, rotor);
  }
  g.box(-0.05, -0.35, -0.05, 0.05, -0.15, 0.05, dark);
  return g.mesh();
})();

// ---------- effects ----------
export const orbMesh = new Geo().ico(0, 0, 0, 0.3, 0.3, 0.3, [1, 0.35, 0.5], 0.15, rng(61)).mesh();
export const boltMesh = new Geo().ico(0, 0, 0, 0.13, 0.13, 0.2, [1, 0.95, 0.5], 0.1, rng(62)).mesh();
export const decalMesh = (() => {
  const g = new Geo(), seg = 28, col = C.red;
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * TAU, a1 = (k + 1) / seg * TAU;
    const P = (r, a) => [Math.cos(a) * r, 0, Math.sin(a) * r];
    g.quad(P(0.86, a0), P(1, a0), P(1, a1), P(0.86, a1), col);
    if (k % 2) g.quad(P(0.5, a0), P(0.56, a0), P(0.56, a1), P(0.5, a1), [1, 0.55, 0.6]);
  }
  return g.mesh();
})();
export const laserMesh = new Geo().box(-0.05, -0.05, 0, 0.05, 0.05, 1, C.red).mesh();
export const exclaimMesh = new Geo().box(-0.09, 0.26, -0.09, 0.09, 0.78, 0.09, C.red).box(-0.09, 0, -0.09, 0.09, 0.17, 0.09, C.red).mesh();
export const markerMesh = new Geo().cyl(0, 0, 0.75, 0, 0.42, 0, 6, [1, 0.5, 0.72]).box(-0.13, 0.75, -0.13, 0.13, 1.35, 0.13, [1, 0.62, 0.8]).mesh();
