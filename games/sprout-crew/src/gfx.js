// WebGL 2 setup, shaders and every model, built in code. Flat low-poly shading comes from screen-space derivatives, so meshes need no normals.
import { TAU, rng } from './util.js';

export const canvas = document.querySelector('#c');
export const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (!gl) { document.querySelector('#fallback').style.display = 'flex'; document.querySelector('#title').classList.remove('show'); throw new Error('no webgl2'); }

// ---------- matrices ----------
export function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  out.fill(0); out[0] = f / aspect; out[5] = f; out[10] = (far + near) * nf; out[11] = -1; out[14] = 2 * far * near * nf;
  return out;
}
export const camS = [1, 0, 0], camU = [0, 1, 0], camF = [0, 0, -1], camEye = [0, 10, 10];
export function lookAt(out, e, t) {
  let fx = t[0] - e[0], fy = t[1] - e[1], fz = t[2] - e[2], l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l;
  let sx = -fz, sz = fx; l = Math.hypot(sx, sz); sx /= l; sz /= l; // s = f x up
  const ux = -sz * fy, uy = sz * fx - sx * fz, uz = sx * fy;     // u = s x f (s.y = 0)
  out[0] = sx; out[4] = 0; out[8] = sz; out[1] = ux; out[5] = uy; out[9] = uz; out[2] = -fx; out[6] = -fy; out[10] = -fz;
  out[3] = out[7] = out[11] = 0; out[12] = -(sx * e[0] + sz * e[2]); out[13] = -(ux * e[0] + uy * e[1] + uz * e[2]); out[14] = fx * e[0] + fy * e[1] + fz * e[2]; out[15] = 1;
  camS[0] = sx; camS[1] = 0; camS[2] = sz; camU[0] = ux; camU[1] = uy; camU[2] = uz; camF[0] = fx; camF[1] = fy; camF[2] = fz;
  return out;
}
export function mul4(out, a, b) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3;
  }
  return out;
}
// M = T * Ry(yaw) * S; local +z faces (sin yaw, 0, cos yaw)
export function model(out, x, y, z, yaw, sx, sy, sz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  out[0] = c * sx; out[1] = 0; out[2] = -s * sx; out[3] = 0; out[4] = 0; out[5] = sy; out[6] = 0; out[7] = 0;
  out[8] = s * sz; out[9] = 0; out[10] = c * sz; out[11] = 0; out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}

// ---------- shaders ----------
// Day and night: the ambient and sun colours blend by uNight; up to eight warm lights (hut, lanterns, lava glow) light the ground at night.
const SHADE = `
precision highp float;
uniform vec3 uSun; uniform float uNight; uniform vec4 uLights[8];
vec3 shade(vec3 b, vec3 w) {
  vec3 n = normalize(cross(dFdx(w), dFdy(w)));
  float d = max(dot(n, uSun), 0.0), h = n.y * 0.5 + 0.5;
  vec3 amb = mix(vec3(0.66, 0.50, 0.62), vec3(0.88, 0.86, 0.94), h);
  vec3 day = b * (amb * 0.70 + vec3(1.0, 0.90, 0.76) * d * 0.46);
  if (uNight < 0.001) return day;
  vec3 nAmb = mix(vec3(0.26, 0.23, 0.44), vec3(0.44, 0.45, 0.66), h);
  vec3 night = b * (nAmb * 0.78 + vec3(0.58, 0.64, 0.98) * d * 0.22);
  vec3 lit = vec3(0.0);
  for (int k = 0; k < 8; k++) {
    vec4 L = uLights[k];
    if (L.w <= 0.0) continue;
    float f = max(0.0, 1.0 - length(w.xz - L.xy) / L.z);
    lit += vec3(1.0, 0.78, 0.48) * f * f * L.w;
  }
  return mix(day, night + b * lit * 0.9, uNight);
}`;
const MESH_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aCol;
uniform mat4 uVP, uM; out vec3 vW; out vec3 vC;
void main() { vec4 w = uM * vec4(aPos, 1.0); vW = w.xyz; vC = aCol; gl_Position = uVP * w; }`;
const MESH_FS = `#version 300 es
${SHADE}
uniform vec3 uBody; uniform vec4 uFoot; uniform float uEmis; uniform float uLift; uniform float uAlpha; uniform vec3 uTint; in vec3 vW; in vec3 vC; out vec4 o;
void main() {
  vec3 b = vC; float em = uEmis;
  bool body = vC.r < -0.5 && vC.r > -1.5;
  if (vC.r < -1.5) b = uFoot.w > 0.5 ? uFoot.rgb : uBody * 0.72; else if (body) b = uBody;
  else if (vC.r > 1.01) { b = vC * 0.62; em = 1.0; }
  vec3 c = shade(b, vW) * (0.78 + 0.22 * smoothstep(-0.05, 0.35, vW.y));
  c = mix(c, b * 1.05, em) + uLift * uTint;
  if (body) c = mix(c, b * mix(1.08, 0.7, uNight), 0.28);
  o = vec4(c, uAlpha);
}`;
const TILE_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in float aPart;
layout(location=2) in vec4 iA;  // x, z, baseY, kind
layout(location=3) in vec4 iB;  // top colour, pop amp
layout(location=4) in vec4 iC;  // pop start, walk time, plan start, plan on (1 walk, 2 glide)
layout(location=5) in vec4 iD;  // walk tint, appear time
uniform mat4 uVP; uniform float uTime; uniform float uRM;
out vec3 vW; out vec3 vTop; out vec3 vTint; out vec2 vL; out float vPart; out float vGlow; out float vFoot; out float vFlash; out float vPlan; flat out float vPlanK; flat out vec3 vCell;
void main() {
  float dt = uTime - iC.x, pop = 0.0, flash = 0.0;
  if (dt > 0.0 && dt < 2.5) { float e = exp(-dt * 4.6); pop = -sin(dt * 15.0) * e * iB.w; flash = e; }
  vec3 p = aPos;
  int k = int(iA.w + 0.5);
  float wy = (k == 3 || k == 8) ? sin(iA.x * 1.3 + uTime * 1.6) * 0.03 + cos(iA.y * 1.1 - uTime * 1.2) * 0.03 : 0.0;
  float plan = iC.w > 0.5 ? (uRM > 0.5 ? 1.0 : smoothstep(0.0, 0.22, uTime - iC.z)) : 0.0;
  float lift = plan * ((k == 3 || k == 8) ? 0.0 : 0.075) * (1.0 - uRM) * (iC.w > 1.5 ? 0.0 : 1.0);
  if (p.y > -0.3) { p.y += iA.z + pop + wy + lift; p.xz *= 1.0 - flash * 0.07 * step(0.001, iB.w); }
  // a newly found region springs up from below
  float at = uTime - iD.w, rise = 0.0;
  if (uRM < 0.5 && at < 1.4) { float t = clamp(at / 0.9, 0.0, 1.0); rise = at < 0.0 ? -6.0 : -6.0 * (1.0 - t) * (1.0 - t) * cos(t * 2.2); }
  p.y += rise;
  vPlan = plan; vPlanK = iC.w;
  vec3 w = vec3(iA.x + p.x, p.y, iA.y + p.z);
  float wt = uTime - iC.y;
  vGlow = iC.y > 0.0 && wt > 0.0 ? exp(-wt * 1.1) : 0.0;
  vFoot = iC.y > 0.0 && wt > 0.0 ? exp(-wt * 0.07) : 0.0;
  vW = w; vTop = iB.rgb; vTint = iD.rgb; vL = aPos.xz; vPart = aPart; vFlash = flash; vCell = vec3(iA.x, iA.y, iA.w);
  gl_Position = uVP * vec4(w, 1.0);
}`;
const TILE_FS = `#version 300 es
${SHADE}
uniform float uTime; uniform vec4 uHover; uniform vec3 uHoverCol;
in vec3 vW; in vec3 vTop; in vec3 vTint; in vec2 vL; in float vPart; in float vGlow; in float vFoot; in float vFlash; in float vPlan; flat in float vPlanK; flat in vec3 vCell; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main() {
  int k = int(vCell.z + 0.5);
  vec3 b; float em = 0.0;
  bool rocky = k == 9 || k == 10 || k == 11;
  if (vPart > 0.9) {
    b = vTop;
    if (k == 3) { // water
      float s = sin(vW.x * 3.1 + uTime * 1.7) * sin(vW.z * 2.7 - uTime * 1.3);
      b = mix(b, vec3(0.80, 0.97, 1.0), smoothstep(0.55, 0.95, s) * 0.5); em = 0.2;
    } else if (k == 8) { // lava: bright flowing cracks in a dark crust
      float s = sin(vW.x * 2.3 + uTime * 0.9 + sin(vW.z * 1.7)) * sin(vW.z * 2.1 - uTime * 0.7 + sin(vW.x * 1.3));
      b = mix(vec3(1.0, 0.42, 0.16), vec3(1.0, 0.86, 0.38), smoothstep(0.2, 0.9, s));
      b = mix(b, vec3(0.55, 0.22, 0.24), smoothstep(-0.2, -0.75, s) * 0.8); em = 0.85;
    } else if (k == 4) { // home pad
      float r = length(vL); b = mix(b, vec3(1.0, 0.93, 0.62), 0.45 * step(0.5, fract(r * 5.0 - uTime * 0.8)) * step(r, 0.42)); em = 0.25;
    } else if (k == 6) { // bridge planks
      b *= 0.9 + 0.1 * step(0.5, fract(vL.x * 4.0 + 0.5));
    } else if (k == 13) { // stone path: round cobbles
      vec2 q = fract(vL * 3.0 + 0.5) - 0.5; b *= 0.86 + 0.16 * (1.0 - smoothstep(0.28, 0.42, length(q)));
    } else if (k == 7) { // flowers
      vec2 q = vL * 4.0; vec2 id = floor(q); vec2 f = fract(q) - 0.5; float h = hash(id + vCell.xy * 7.0);
      if (h > 0.55 && length(f) < 0.2) b = h > 0.8 ? vec3(1.0, 0.98, 0.94) : h > 0.68 ? vec3(1.0, 0.66, 0.70) : vec3(1.0, 0.84, 0.36);
    } else if (k == 10) { // snow sparkles
      vec2 q = vL * 5.0; float h = hash(floor(q) + vCell.xy * 3.0); if (h > 0.86 && length(fract(q) - 0.5) < 0.12) b = vec3(1.0);
    }
    float edge = max(abs(vL.x), abs(vL.y));
    b = mix(b, vTint * 1.12 + 0.06, clamp(vGlow * 0.75 + vFoot * 0.22, 0.0, 0.85));
    em = max(em, vGlow * 0.6);
    b += vFlash * 0.10;
    if (vPlan > 0.0) {   // planned route: a soft rounded glowing inset
      vec2 q = abs(vL) - 0.27; float rr = length(max(q, 0.0)) - 0.1;
      vec3 pc = vPlanK > 1.5 ? vec3(0.72, 0.92, 1.0) : vec3(1.0, 0.97, 0.90);
      b = mix(b, pc, vPlan * (0.32 + 0.38 * (1.0 - smoothstep(-0.02, 0.03, rr)))); em = max(em, vPlan * 0.45);
    }
    if (abs(vCell.x - uHover.x) < 0.1 && abs(vCell.y - uHover.y) < 0.1) b = mix(b, uHoverCol, smoothstep(0.33, 0.39, edge) * uHover.w);
  } else if (rocky) b = vTop * (vPart > 0.4 ? 0.86 : 0.74 + 0.08 * step(0.5, fract(vW.y * 2.38 + 0.1)));
  else if (k == 8) { b = vec3(0.62, 0.30, 0.30); em = 0.2; }
  else if (vPart > 0.4) b = vTop * 0.88;
  else b = mix(vec3(0.62, 0.42, 0.36), vec3(0.86, 0.62, 0.46), smoothstep(-0.95, -0.1, vW.y));
  vec3 c = shade(b, vW);
  o = vec4(mix(c, b, em), 1.0);
}`;
const SKY_VS = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vN; void main() { vN = P[gl_VertexID]; gl_Position = vec4(vN, 0.999, 1.0); }`;
const SKY_FS = `#version 300 es
precision highp float;
in vec2 vN; out vec4 o; uniform float uAsp; uniform float uNight; uniform float uTime;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main() {
  vec3 c = mix(vec3(0.98, 0.80, 0.74), vec3(1.0, 0.95, 0.88), smoothstep(-1.0, 1.0, vN.y));
  float r = length(vec2(vN.x * uAsp, vN.y + 0.2));
  c = mix(c, vec3(0.90, 0.76, 0.84), smoothstep(0.9, 2.2, r) * 0.55);
  if (uNight > 0.0) {
    vec3 n = mix(vec3(0.22, 0.20, 0.40), vec3(0.42, 0.34, 0.58), smoothstep(-1.0, 1.0, vN.y));
    vec2 g = vec2(vN.x * uAsp, vN.y) * 26.0; vec2 id = floor(g); float h = hash(id);
    float star = h > 0.93 ? (1.0 - smoothstep(0.05, 0.16, length(fract(g) - 0.5))) * (0.6 + 0.4 * sin(uTime * 2.0 + h * 40.0)) : 0.0;
    c = mix(c, n + star * vec3(1.0, 0.95, 0.8), uNight);
  }
  o = vec4(c, 1.0);
}`;
// flat decals on the floor (dots, rings, shadows), camera-facing sparkles and little health bars, all in one instanced pass
const DEC_VS = `#version 300 es
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 iP; layout(location=2) in vec4 iC; layout(location=3) in vec4 iK;
uniform mat4 uVP; uniform vec3 uR; uniform vec3 uU;
out vec2 vQ; out vec4 vC; flat out vec2 vK;
void main() {
  vec2 q = iK.x > 5.5 ? aQ * vec2(1.0, 0.2) : aQ;
  vec3 w = iK.x < 3.5 ? iP.xyz + vec3(q.x, 0.0, q.y) * iP.w : iP.xyz + (uR * q.x + uU * q.y) * iP.w;
  vQ = aQ; vC = iC; vK = iK.xy; gl_Position = uVP * vec4(w, 1.0);
}`;
const DEC_FS = `#version 300 es
precision highp float;
in vec2 vQ; in vec4 vC; flat in vec2 vK; out vec4 o;
void main() {
  float r = length(vQ), a = 0.0; int k = int(vK.x + 0.5); vec3 col = vC.rgb;
  if (k == 0) a = 1.0 - smoothstep(0.55, 1.0, r);                         // soft disc
  else if (k == 1) a = smoothstep(1.0 - vK.y - 0.08, 1.0 - vK.y, r) * (1.0 - smoothstep(0.92, 1.0, r)); // ring
  else if (k == 2) a = (1.0 - smoothstep(0.15, 1.0, r)) * 0.9;            // shadow blob
  else if (k == 3) a = 1.0 - smoothstep(0.78, 1.0, r);                    // crisp dot
  else if (k == 4) { float s = max(1.0 - abs(vQ.x * vQ.y) * 14.0 - r * 0.6, 0.0); a = clamp(s * s + (1.0 - smoothstep(0.0, 0.45, r)), 0.0, 1.0); } // sparkle
  else if (k == 6) { a = 1.0 - smoothstep(0.93, 1.0, abs(vQ.x)); if (vQ.x * 0.5 + 0.5 > vK.y) col = vec3(0.30, 0.24, 0.36); } // bar
  else a = 1.0 - smoothstep(0.7, 1.0, r);                                // billboard disc
  if (a < 0.003) discard;
  o = vec4(col, vC.a * a);
}`;
function program(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
    const info = gl.getActiveUniform(p, i); u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}
export const progMesh = program(MESH_VS, MESH_FS), progTile = program(TILE_VS, TILE_FS), progSky = program(SKY_VS, SKY_FS), progDec = program(DEC_VS, DEC_FS);

// ---------- geometry ----------
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = p => { const l = Math.hypot(...p); return p.map(c => c / l); };
  v = v.map(norm);
  const lo = { v, f };
  const cache = new Map(), v2 = v.slice();
  const mid = (a, b) => { const key = a < b ? a * 64 + b : b * 64 + a; if (!cache.has(key)) { v2.push(norm([0, 1, 2].map(i => (v[a][i] + v[b][i]) / 2))); cache.set(key, v2.length - 1); } return cache.get(key); };
  const f2 = [];
  for (const [a, b, c] of f) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); f2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
  return { lo, hi: { v: v2, f: f2 } };
})();
export class Geo {
  constructor() { this.v = []; }
  tri(a, b, c, col) { for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], col[0], col[1], col[2]); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  box(x0, y0, z0, x1, y1, z1, col) {
    const p = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
    this.quad(p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1), col); this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), col);
    this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), col); this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), col);
    this.quad(p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0), col); this.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), col);
    return this;
  }
  cyl(cx, cz, y0, y1, r0, r1, seg, col, a0 = 0) {
    for (let k = 0; k < seg; k++) {
      const a = a0 + k / seg * TAU, b = a0 + (k + 1) / seg * TAU;
      const p0 = [cx + Math.cos(a) * r0, y0, cz + Math.sin(a) * r0], p1 = [cx + Math.cos(b) * r0, y0, cz + Math.sin(b) * r0];
      const q0 = [cx + Math.cos(a) * r1, y1, cz + Math.sin(a) * r1], q1 = [cx + Math.cos(b) * r1, y1, cz + Math.sin(b) * r1];
      if (r1 > 0) { this.quad(p0, p1, q1, q0, col); this.tri([cx, y1, cz], q0, q1, col); } else this.tri(p0, p1, [cx, y1, cz], col);
      this.tri([cx, y0, cz], p1, p0, col);
    }
    return this;
  }
  /** A cylinder lying along x. */
  log(x0, x1, cy, cz, r, seg, col, cap) {
    for (let k = 0; k < seg; k++) {
      const a = k / seg * TAU, b = (k + 1) / seg * TAU;
      const p = (x, t) => [x, cy + Math.cos(t) * r, cz + Math.sin(t) * r];
      this.quad(p(x0, a), p(x1, a), p(x1, b), p(x0, b), col);
      this.tri([x0, cy, cz], p(x0, a), p(x0, b), cap); this.tri([x1, cy, cz], p(x1, b), p(x1, a), cap);
    }
    return this;
  }
  ball(cx, cy, cz, rx, ry, rz, col, { hi = false, jit = 0, R = Math.random, cj = 0.05 } = {}) {
    const m = hi ? ICO.hi : ICO.lo;
    const vs = m.v.map(v => { const j = 1 + (R() - 0.5) * jit; return [cx + v[0] * rx * j, cy + v[1] * ry * j, cz + v[2] * rz * j]; });
    for (const f of m.f) { const k = 1 + (R() - 0.5) * cj; this.tri(vs[f[0]], vs[f[1]], vs[f[2]], col.map(c => c < 0 || c > 1 ? c : Math.min(1, c * k))); }
    return this;
  }
  torus(cx, cy, cz, R0, r, seg, cols) {
    const P = (a, b) => [cx + Math.cos(a) * (R0 + Math.cos(b) * r), cy + Math.sin(b) * r, cz + Math.sin(a) * (R0 + Math.cos(b) * r)];
    for (let k = 0; k < seg; k++) for (let m = 0; m < 5; m++) {
      const a0 = k / seg * TAU, a1 = (k + 1) / seg * TAU, b0 = m / 5 * TAU, b1 = (m + 1) / 5 * TAU;
      this.quad(P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1), cols[k % cols.length]);
    }
    return this;
  }
  /** Upload to the GPU. Pass an old mesh to reuse its buffers. */
  mesh(old) {
    const data = new Float32Array(this.v);
    if (old) { gl.bindBuffer(gl.ARRAY_BUFFER, old.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); old.n = data.length / 6; return old; }
    const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null); return { vao, buf, n: data.length / 6 };
  }
}
export function freeMesh(m) { if (!m) return; gl.deleteBuffer(m.buf); gl.deleteVertexArray(m.vao); }

// ---------- palette ----------
export const C = {
  grass: [0.70, 0.86, 0.55], grass2: [0.64, 0.82, 0.52], sand: [0.98, 0.86, 0.64], water: [0.47, 0.78, 0.90], wood: [0.85, 0.62, 0.42],
  pad: [1.0, 0.80, 0.42], base: [0.62, 0.78, 0.50], hill: [0.58, 0.78, 0.50], rockT: [0.80, 0.76, 0.86], snow: [0.97, 0.95, 1.0],
  basalt: [0.46, 0.36, 0.46], lava: [1.0, 0.5, 0.2], cobble: [0.78, 0.74, 0.80],
  leaf: [0.40, 0.72, 0.46], leaf2: [0.55, 0.80, 0.45], blossom: [1.0, 0.72, 0.74], blossom2: [1.0, 0.84, 0.80], trunk: [0.62, 0.42, 0.34],
  rock: [0.80, 0.74, 0.82], rock2: [0.70, 0.64, 0.76], hedge: [0.42, 0.70, 0.50], cap: [1.0, 0.45, 0.40], stem: [1.0, 0.95, 0.86],
  wall: [1.0, 0.94, 0.84], roof: [0.92, 0.48, 0.38], roof2: [0.98, 0.60, 0.46], door: [0.48, 0.34, 0.40], glow: [1.7, 1.45, 0.75],
  eye: [0.20, 0.16, 0.26], white: [1.0, 1.0, 1.0], cheek: [1.0, 0.62, 0.66], sprout: [0.38, 0.74, 0.42], sprout2: [0.55, 0.85, 0.48],
  seed: [1.0, 0.76, 0.24], cloud: [1.6, 1.56, 1.54], seedHi: [1.0, 0.95, 0.70], soil: [0.66, 0.46, 0.38], soil2: [0.56, 0.38, 0.34],
  pine: [0.30, 0.58, 0.48], pine2: [0.36, 0.66, 0.52], palm: [0.48, 0.78, 0.44], bush: [0.46, 0.74, 0.44], stone: [0.74, 0.72, 0.80],
  crystal: [1.02, 1.45, 1.62], crystal2: [1.3, 1.6, 1.62], pearl: [1.62, 1.52, 1.56], clam: [0.98, 0.72, 0.72], clam2: [0.92, 0.60, 0.64],
  ember: [1.7, 0.85, 0.38], ember2: [1.65, 1.2, 0.5], basaltR: [0.40, 0.31, 0.40],
  gloom: [0.33, 0.25, 0.48], gloom2: [0.42, 0.32, 0.58], gloomEye: [1.62, 1.5, 0.62],
  beetle: [0.36, 0.56, 0.64], beetle2: [0.52, 0.72, 0.78], bug: [0.30, 0.24, 0.34],
  imp: [0.96, 0.42, 0.32], imp2: [0.80, 0.30, 0.28], snap: [0.46, 0.70, 0.52], snap2: [0.62, 0.82, 0.60],
  ring: [1.0, 0.42, 0.40], helm: [0.96, 0.44, 0.26], metal: [0.80, 0.80, 0.90], basket: [0.86, 0.66, 0.40], boot: [0.56, 0.38, 0.32],
  flag: [1.0, 0.52, 0.42], fence: [0.88, 0.70, 0.52],
};
// crew colours (coral, mint, butter, lilac, sky, then a few more for a bigger colony)
export const CREW = [[1.0, 0.56, 0.45], [0.44, 0.82, 0.70], [1.0, 0.82, 0.36], [0.74, 0.62, 0.96], [0.50, 0.74, 1.0], [1.0, 0.66, 0.80], [0.66, 0.86, 0.42], [0.98, 0.70, 0.42]];
export const CREW_CSS = ['#ff8f73', '#70d1b3', '#ffd15c', '#bd9ef5', '#80bdff', '#ffa8cc', '#a8db6b', '#fab36b'];

// ---------- tiles: one shared tile shape, one instance buffer per chunk ----------
const tileShape = (() => {
  const v = [], T = 0.405, B = 0.475, Y1 = -0.09, Y2 = -0.95;
  const push = (p, part) => v.push(p[0], p[1], p[2], part);
  const quad = (a, b, c, d, part) => { for (const p of [a, b, c, a, c, d]) push(p, part); };
  quad([-T, 0, -T], [-T, 0, T], [T, 0, T], [T, 0, -T], 1);
  const ring = (r, y) => [[-r, y, -r], [-r, y, r], [r, y, r], [r, y, -r]];
  const top = ring(T, 0), mid = ring(B, Y1), bot = ring(B, Y2);
  for (let s = 0; s < 4; s++) { const n = (s + 1) % 4; quad(top[s], mid[s], mid[n], top[n], 0.6); quad(mid[s], bot[s], bot[n], mid[n], 0); }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  return { buf, n: v.length / 4 };
})();
export const TILE_N = tileShape.n;
/** A VAO for one chunk's tiles: the shared tile shape plus this chunk's instance buffer (16 floats per tile). */
export function tileVAO(instBuf) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, tileShape.buf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  for (let a = 0; a < 4; a++) { gl.enableVertexAttribArray(2 + a); gl.vertexAttribPointer(2 + a, 4, gl.FLOAT, false, 64, a * 16); gl.vertexAttribDivisor(2 + a, 1); }
  gl.bindVertexArray(null);
  return vao;
}

// ---------- decals & sparkles (one dynamic instanced buffer) ----------
export const MAXD = 2400;
export const dec = (() => {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  const data = new Float32Array(MAXD * 12), buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (let a = 0; a < 3; a++) { gl.enableVertexAttribArray(1 + a); gl.vertexAttribPointer(1 + a, 4, gl.FLOAT, false, 48, a * 16); gl.vertexAttribDivisor(1 + a, 1); }
  gl.bindVertexArray(null);
  return { vao, buf, data, n: 0 };
})();
export function decal(x, y, z, size, r, g, b, a, kind, param = 0) {
  if (dec.n >= MAXD) return;
  const d = dec.data, o = dec.n++ * 12;
  d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a; d[o + 8] = kind; d[o + 9] = param; d[o + 10] = 0; d[o + 11] = 0;
}

// ---------- the sprout and what it can wear ----------
export const BODY = [-1, 0, 0], FOOT = [-2, 0, 0];
export const sproutMesh = (() => {
  const g = new Geo(), R = rng(3);
  g.ball(0, 0.34, 0, 0.34, 0.3, 0.32, BODY, { hi: true, R, cj: 0.03 });
  g.ball(-0.15, 0.07, 0.04, 0.1, 0.07, 0.12, FOOT, { R }); g.ball(0.15, 0.07, 0.04, 0.1, 0.07, 0.12, FOOT, { R });
  for (const s of [-1, 1]) {
    g.ball(s * 0.11, 0.39, 0.285, 0.06, 0.075, 0.04, C.eye, { R, cj: 0 });
    g.ball(s * 0.11 + 0.02, 0.415, 0.315, 0.022, 0.022, 0.015, C.white, { R, cj: 0 });
    g.ball(s * 0.2, 0.3, 0.26, 0.055, 0.035, 0.03, C.cheek, { R, cj: 0 });
  }
  g.box(-0.018, 0.6, -0.018, 0.018, 0.8, 0.018, C.sprout);
  return g.mesh();
})();
// the two leaves on top: drawn on their own so they can spin like a little rotor while gliding
export const leafMesh = (() => {
  const g = new Geo();
  const leaf = (s, col) => { const b = [0, 0, 0], t = [s * 0.27, 0.11, 0], m1 = [s * 0.135, 0.08, 0.085], m2 = [s * 0.135, 0.04, -0.085];
    g.tri(b, m1, t, col); g.tri(b, t, m2, col); g.tri(b, t, m1, col); g.tri(b, m2, t, col); };
  leaf(1, C.sprout2); leaf(-1, C.sprout);
  return g.mesh();
})();
/** Trait gear, in the sprout's own space: a swim ring, a fire helmet, a hammer, a leaf sword, a basket on the back. */
export const gear = (() => {
  const R = rng(11);
  const swim = new Geo().torus(0, 0.24, 0, 0.36, 0.075, 12, [C.ring, C.white]).mesh();
  const helm = new Geo();
  helm.ball(0, 0.47, 0, 0.335, 0.22, 0.325, C.helm, { R, cj: 0.04 });
  helm.box(-0.36, 0.44, -0.04, 0.36, 0.48, 0.34, C.helm);
  helm.tri([0, 0.58, 0.33], [-0.05, 0.5, 0.32], [0.05, 0.5, 0.32], C.ember2); helm.tri([0, 0.58, 0.33], [0.05, 0.5, 0.32], [-0.05, 0.5, 0.32], C.ember2);
  const build = new Geo();
  build.box(0.35, 0.12, 0.04, 0.39, 0.46, 0.08, C.trunk); build.box(0.3, 0.42, 0.0, 0.44, 0.53, 0.12, C.metal);
  const fight = new Geo();
  fight.box(-0.4, 0.14, 0.03, -0.36, 0.26, 0.09, C.trunk); fight.box(-0.45, 0.25, 0.02, -0.31, 0.28, 0.1, C.door);
  fight.ball(-0.38, 0.45, 0.06, 0.05, 0.18, 0.025, C.metal, { R, cj: 0 });
  const carry = new Geo();
  carry.box(-0.18, 0.16, -0.44, 0.18, 0.48, -0.22, C.basket); carry.box(-0.2, 0.46, -0.46, 0.2, 0.5, -0.2, C.trunk);
  carry.box(-0.13, 0.48, -0.4, -0.1, 0.62, -0.36, C.trunk); carry.box(0.1, 0.48, -0.4, 0.13, 0.62, -0.36, C.trunk);
  return { swim, fire: helm.mesh(), build: build.mesh(), fight: fight.mesh(), carry: carry.mesh() };
})();

// ---------- things to carry (and the tutorial's glowing seed) ----------
export const items = (() => {
  const R = rng(5);
  const seed = new Geo();
  seed.ball(0, 0.2, 0, 0.15, 0.2, 0.15, C.seed, { hi: true, R, cj: 0.04 });
  seed.ball(-0.05, 0.27, 0.09, 0.05, 0.07, 0.04, C.seedHi, { R, cj: 0 });
  seed.tri([0, 0.38, 0], [0.14, 0.5, 0.02], [0.05, 0.47, -0.04], C.sprout2); seed.tri([0, 0.38, 0], [-0.12, 0.48, 0.03], [-0.04, 0.46, 0.05], C.sprout);
  seed.tri([0, 0.38, 0], [0.05, 0.47, -0.04], [0.14, 0.5, 0.02], C.sprout2); seed.tri([0, 0.38, 0], [-0.04, 0.46, 0.05], [-0.12, 0.48, 0.03], C.sprout);
  const wood = new Geo().log(-0.22, 0.22, 0.14, 0, 0.11, 7, C.trunk, C.wood);
  const stone = new Geo().ball(0, 0.14, 0, 0.17, 0.13, 0.15, C.stone, { jit: 0.3, R, cj: 0.12 });
  const pearl = new Geo().ball(0, 0.04, 0, 0.16, 0.05, 0.13, C.clam, { R }).ball(0, 0.15, 0, 0.1, 0.1, 0.1, C.pearl, { hi: true, R, cj: 0 });
  const crystal = new Geo().cyl(0, 0, 0.16, 0.42, 0.1, 0, 5, C.crystal).cyl(0, 0, 0.16, 0.0, 0.1, 0, 5, C.crystal2);
  const ember = new Geo().ball(0, 0.14, 0, 0.14, 0.12, 0.14, C.ember, { jit: 0.3, R }).cyl(0, 0, 0.2, 0.42, 0.07, 0, 5, C.ember2);
  return { seed: seed.mesh(), wood: wood.mesh(), stone: stone.mesh(), pearl: pearl.mesh(), crystal: crystal.mesh(), ember: ember.mesh() };
})();

// ---------- monsters ----------
export const mobMeshes = (() => {
  const R = rng(17);
  const eyes = (g, y, z, sx, col = C.gloomEye) => { for (const s of [-1, 1]) g.ball(s * sx, y, z, 0.06, 0.07, 0.04, col, { R, cj: 0 }); };
  // gloom: a fuzzy shadow puff with glowing eyes and two little horns (night only)
  const gloom = new Geo();
  gloom.ball(0, 0.42, 0, 0.36, 0.32, 0.34, C.gloom, { hi: true, jit: 0.22, R, cj: 0.1 });
  gloom.ball(0.05, 0.2, -0.22, 0.18, 0.12, 0.2, C.gloom2, { jit: 0.3, R }); gloom.ball(-0.06, 0.12, -0.36, 0.1, 0.08, 0.12, C.gloom2, { R });
  gloom.cyl(-0.15, 0.02, 0.62, 0.86, 0.06, 0, 5, C.gloom2); gloom.cyl(0.15, 0.02, 0.62, 0.86, 0.06, 0, 5, C.gloom2);
  eyes(gloom, 0.47, 0.31, 0.11);
  // thorn beetle: a round shell with spots, a horn and six little legs
  const beetle = new Geo();
  beetle.ball(0, 0.3, -0.04, 0.36, 0.24, 0.42, C.beetle, { hi: true, R, cj: 0.04 });
  for (const [x, z] of [[0.15, 0.05], [-0.16, -0.12], [0.08, -0.25], [-0.05, 0.16]]) beetle.ball(x, 0.5, z, 0.07, 0.04, 0.07, C.beetle2, { R, cj: 0 });
  beetle.ball(0, 0.24, 0.36, 0.17, 0.14, 0.13, C.bug, { R });
  beetle.cyl(0, 0.44, 0.28, 0.5, 0.05, 0, 5, C.stem);
  for (const s of [-1, 1]) { for (const z of [-0.2, 0.0, 0.2]) beetle.box(s * 0.3, 0.0, z - 0.03, s * 0.42, 0.14, z + 0.03, C.bug); beetle.ball(s * 0.08, 0.28, 0.47, 0.04, 0.05, 0.03, C.white, { R, cj: 0 }); }
  // ember imp: a hot little blob with a flame on its head
  const imp = new Geo();
  imp.ball(0, 0.34, 0, 0.3, 0.3, 0.28, C.imp, { hi: true, R, cj: 0.05 });
  imp.cyl(0, 0, 0.55, 0.98, 0.16, 0, 6, C.ember); imp.cyl(0.08, -0.04, 0.55, 0.82, 0.1, 0, 5, C.ember2);
  imp.cyl(-0.2, 0.05, 0.5, 0.7, 0.05, 0, 4, C.imp2); imp.cyl(0.2, 0.05, 0.5, 0.7, 0.05, 0, 4, C.imp2);
  eyes(imp, 0.38, 0.26, 0.1);
  for (const s of [-1, 1]) imp.ball(s * 0.13, 0.06, 0.04, 0.08, 0.06, 0.1, C.imp2, { R });
  // snapper: a turtle shell in the water, and a beak
  const snap = new Geo();
  snap.ball(0, 0.16, -0.05, 0.4, 0.22, 0.44, C.snap, { hi: true, R, cj: 0.05 });
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; snap.ball(Math.cos(a) * 0.2, 0.33, -0.05 + Math.sin(a) * 0.22, 0.08, 0.04, 0.08, C.snap2, { R, cj: 0 }); }
  snap.ball(0, 0.2, 0.42, 0.16, 0.13, 0.15, C.snap2, { R });
  snap.cyl(0, 0.56, 0.16, 0.2, 0.06, 0, 4, C.seed);
  for (const s of [-1, 1]) snap.ball(s * 0.08, 0.27, 0.52, 0.04, 0.05, 0.03, C.eye, { R, cj: 0 });
  return { gloom: gloom.mesh(), beetle: beetle.mesh(), imp: imp.mesh(), snapper: snap.mesh() };
})();

// ---------- scenery pieces (chunk meshes are built from these) ----------
/** Adds a prop or node model at (x, y, z) to g. kind: a name; full: a node that still has something to give. R: seeded random. */
export function propGeo(g, kind, x, y, z, R, full = true, amt = 1) {
  const j = () => (R() - 0.5) * 0.12;
  switch (kind) {
    case 'tree': case 'blossom': case 'wood': {
      if (!full) { g.cyl(x, z, y, y + 0.16, 0.15, 0.13, 7, C.trunk); g.cyl(x, z, y + 0.16, y + 0.17, 0.13, 0.12, 7, C.wood);
        g.tri([x, y + 0.17, z], [x + 0.1, y + 0.32, z + 0.03], [x + 0.03, y + 0.3, z - 0.03], C.sprout2); break; }
      const bl = kind === 'blossom';
      g.cyl(x, z, y, y + 0.55, 0.11, 0.08, 6, C.trunk);
      const h = y + 0.9 + R() * 0.3;
      g.ball(x + j(), h, z + j(), 0.46, 0.42, 0.46, bl ? C.blossom : C.leaf, { jit: 0.25, R });
      g.ball(x + 0.16 + j(), h + 0.3, z - 0.08 + j(), 0.3, 0.28, 0.3, bl ? C.blossom2 : C.leaf2, { jit: 0.25, R });
      break;
    }
    case 'pine': {
      if (!full) { g.cyl(x, z, y, y + 0.16, 0.13, 0.11, 6, C.trunk); g.cyl(x, z, y + 0.16, y + 0.17, 0.11, 0.1, 6, C.wood); break; }
      g.cyl(x, z, y, y + 0.3, 0.09, 0.07, 6, C.trunk);
      g.cyl(x, z, y + 0.25, y + 0.85, 0.42, 0, 7, C.pine, R()); g.cyl(x, z, y + 0.6, y + 1.15, 0.32, 0, 7, C.pine2, R()); g.cyl(x, z, y + 0.9, y + 1.4, 0.2, 0, 7, C.pine, R());
      break;
    }
    case 'palm': {
      for (let k = 0; k < 5; k++) { const t = k / 5; g.cyl(x + t * 0.18, z, y + t * 1.0, y + (t + 0.2) * 1.0, 0.09, 0.075, 6, k % 2 ? C.trunk : C.wood); }
      const tx = x + 0.2, ty = y + 1.05;
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + R(); const ex = tx + Math.cos(a) * 0.55, ez = z + Math.sin(a) * 0.55;
        g.tri([tx, ty + 0.05, z], [ex, ty - 0.22, ez], [tx + Math.cos(a + 0.5) * 0.25, ty + 0.04, z + Math.sin(a + 0.5) * 0.25], C.palm);
        g.tri([tx, ty + 0.05, z], [tx + Math.cos(a + 0.5) * 0.25, ty + 0.04, z + Math.sin(a + 0.5) * 0.25], [ex, ty - 0.22, ez], C.palm); }
      g.ball(tx, ty - 0.05, z, 0.08, 0.08, 0.08, C.trunk, { R });
      break;
    }
    case 'rock': case 'stone': {
      if (kind === 'stone' && !full) { g.ball(x + 0.1, y + 0.05, z, 0.12, 0.07, 0.1, C.stone, { jit: 0.3, R }); g.ball(x - 0.12, y + 0.04, z + 0.1, 0.08, 0.05, 0.08, C.rock2, { R }); break; }
      const col = kind === 'stone' ? C.stone : C.rock;
      g.ball(x + j(), y + 0.16, z + j(), 0.36, 0.3, 0.32, col, { jit: 0.35, R, cj: 0.1 });
      g.ball(x + 0.22, y + 0.08, z + 0.2, 0.16, 0.14, 0.15, C.rock2, { jit: 0.3, R });
      if (kind === 'stone') for (let k = 0; k < Math.min(3, amt); k++) g.ball(x - 0.15 + k * 0.14, y + 0.34 + (k % 2) * 0.05, z + 0.12, 0.05, 0.05, 0.05, C.white, { R, cj: 0 });
      break;
    }
    case 'hedge': g.ball(x, y + 0.28, z, 0.5, 0.36, 0.5, C.hedge, { jit: 0.18, R, cj: 0.12 }); break;
    case 'mush': {
      g.cyl(x, z, y, y + 0.34, 0.1, 0.09, 7, C.stem);
      g.ball(x, y + 0.38, z, 0.32, 0.18, 0.32, C.cap, { jit: 0.1, R });
      for (let k = 0; k < 4; k++) { const a = k * 1.7 + 0.4; g.ball(x + Math.cos(a) * 0.18, y + 0.5, z + Math.sin(a) * 0.18, 0.05, 0.03, 0.05, C.stem, { R }); }
      break;
    }
    case 'seed': { // a seed bush: the glowing seeds it still has sit on top
      g.ball(x, y + 0.26, z, 0.4, 0.3, 0.4, C.bush, { jit: 0.2, R, cj: 0.1 });
      if (full) for (let k = 0; k < amt; k++) { const a = k * 2.1 + 0.5; g.ball(x + Math.cos(a) * 0.22, y + 0.5, z + Math.sin(a) * 0.22, 0.09, 0.11, 0.09, C.seedHi[0] > 1 ? C.seedHi : [1.5, 1.1, 0.4], { R, cj: 0 }); }
      break;
    }
    case 'crystal': {
      g.ball(x, y + 0.08, z, 0.3, 0.14, 0.28, C.rock2, { jit: 0.3, R });
      if (full) for (let k = 0; k < Math.max(1, amt); k++) { const a = k * 2.3 + R(), r = k ? 0.14 : 0, h = 0.5 - k * 0.1;
        g.cyl(x + Math.cos(a) * r, z + Math.sin(a) * r, y + 0.1, y + 0.1 + h, 0.1, 0, 5, k % 2 ? C.crystal2 : C.crystal, R()); }
      break;
    }
    case 'pearl': {
      g.ball(x, y + 0.08, z, 0.3, 0.1, 0.26, C.clam2, { R, cj: 0.06 });
      if (full) { g.ball(x, y + 0.24, z - 0.12, 0.28, 0.1, 0.18, C.clam, { R }); g.ball(x, y + 0.17, z + 0.06, 0.1, 0.1, 0.1, C.pearl, { hi: true, R, cj: 0 }); }
      else g.ball(x, y + 0.16, z, 0.28, 0.08, 0.24, C.clam, { R });
      break;
    }
    case 'ember': {
      g.ball(x, y + 0.14, z, 0.34, 0.22, 0.3, C.basaltR, { jit: 0.3, R, cj: 0.1 });
      if (full) for (let k = 0; k < Math.max(1, amt); k++) { const a = k * 2.1 + 0.3; g.ball(x + Math.cos(a) * 0.16, y + 0.3, z + Math.sin(a) * 0.14, 0.1, 0.08, 0.1, C.ember, { jit: 0.3, R }); }
      break;
    }
    case 'spire': {
      g.cyl(x, z, y, y + 0.9, 0.24, 0, 6, C.basaltR, R()); g.cyl(x + 0.18, z + 0.1, y, y + 0.5, 0.14, 0, 5, C.basaltR, R());
      g.ball(x, y + 0.55, z, 0.07, 0.07, 0.07, C.ember, { R });
      break;
    }
    case 'lantern': {
      g.cyl(x, z, y, y + 0.08, 0.22, 0.2, 6, C.rock2);
      g.cyl(x, z, y + 0.08, y + 1.0, 0.05, 0.05, 6, C.trunk);
      g.ball(x, y + 1.12, z, 0.17, 0.19, 0.17, C.glow, { R, cj: 0 });
      g.cyl(x, z, y + 1.25, y + 1.42, 0.22, 0, 6, C.roof);
      break;
    }
    case 'garden': {
      g.box(x - 0.4, y - 0.02, z - 0.4, x + 0.4, y + 0.1, z + 0.4, C.soil);
      for (const [a, b] of [[-0.2, -0.2], [0.2, -0.15], [-0.15, 0.2], [0.18, 0.18]]) {
        g.box(x + a - 0.015, y + 0.1, z + b - 0.015, x + a + 0.015, y + 0.3, z + b + 0.015, C.sprout);
        g.tri([x + a, y + 0.3, z + b], [x + a + 0.13, y + 0.38, z + b], [x + a + 0.06, y + 0.36, z + b + 0.05], C.sprout2);
        g.tri([x + a, y + 0.3, z + b], [x + a - 0.12, y + 0.37, z + b], [x + a - 0.05, y + 0.35, z + b - 0.05], C.sprout);
      }
      for (const s of [-1, 1]) { g.box(x - 0.44, y, z + s * 0.44 - 0.02, x + 0.44, y + 0.16, z + s * 0.44 + 0.02, C.fence); g.box(x + s * 0.44 - 0.02, y, z - 0.44, x + s * 0.44 + 0.02, y + 0.16, z + 0.44, C.fence); }
      break;
    }
    case 'outpost': {
      g.cyl(x + 0.32, z - 0.32, y, y + 1.2, 0.035, 0.035, 5, C.trunk);
      g.tri([x + 0.32, y + 1.18, z - 0.32], [x + 0.32, y + 0.88, z - 0.32], [x - 0.12, y + 1.04, z - 0.32], C.flag);
      g.tri([x + 0.32, y + 1.18, z - 0.32], [x - 0.12, y + 1.04, z - 0.32], [x + 0.32, y + 0.88, z - 0.32], C.flag);
      g.ball(x + 0.32, y + 1.24, z - 0.32, 0.06, 0.06, 0.06, C.glow, { R });
      break;
    }
  }
}
/** The hut: round walls, a pointy roof, a warm window and a round door. Bigger levels add a second storey and a lookout. */
export function hutGeo(g, hx, hz, level = 1, doorYaw = 0.31) {
  const s = level >= 2 ? 1.12 : 1;
  g.cyl(hx, hz, 0, 0.95 * s, 0.78 * s, 0.74 * s, 10, C.wall, doorYaw);
  if (level >= 2) { g.cyl(hx, hz, 0.9 * s, 1.5 * s, 0.66, 0.6, 10, C.wall, doorYaw); g.cyl(hx, hz, 0.94 * s, 1.0 * s, 0.86 * s, 0.84 * s, 10, C.roof2, doorYaw); }
  const top = level >= 2 ? 1.45 * s : 0.9;
  g.cyl(hx, hz, top, top + 1.05, 1.05 * (level >= 2 ? 0.88 : 1), 0, 10, C.roof, doorYaw);
  g.cyl(hx, hz, top - 0.02, top + 0.1, 1.08 * (level >= 2 ? 0.88 : 1), 1.02 * (level >= 2 ? 0.88 : 1), 10, C.roof2, doorYaw);
  g.box(hx + 0.62 * s, 0.02, hz + 0.25, hx + 0.8 * s, 0.62, hz + 0.65, C.door);
  g.box(hx + 0.12, 0.38, hz + 0.7 * s, hx + 0.42, 0.66, hz + 0.8 * s, C.glow);
  if (level >= 2) g.box(hx - 0.3, 1.05 * s, hz + 0.55, hx - 0.05, 1.3 * s, hz + 0.66, C.glow);
  g.cyl(hx - 0.3, hz - 0.35, top + 0.4, top + 1.2, 0.1, 0.1, 6, C.wall);
  const R = rng(level * 7 + 1);
  g.ball(hx + 0.2, top + 1.12, hz, 0.12, 0.12, 0.12, C.glow, { R });
  if (level >= 3) { // a little lookout flag and a garden ring
    g.cyl(hx, hz, top + 1.0, top + 1.7, 0.03, 0.03, 5, C.trunk);
    g.tri([hx, top + 1.68, hz], [hx, top + 1.44, hz], [hx - 0.38, top + 1.56, hz], C.flag); g.tri([hx, top + 1.68, hz], [hx - 0.38, top + 1.56, hz], [hx, top + 1.44, hz], C.flag);
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + 0.6; g.ball(hx + Math.cos(a) * 1.0, 0.12, hz + Math.sin(a) * 1.0, 0.13, 0.12, 0.13, k % 2 ? C.blossom : C.leaf2, { R }); }
  }
}
export const cloudMesh = (() => {
  const g = new Geo(), R = rng(9);
  for (let n = 0; n < 3; n++) g.ball((n - 1) * 0.7, n === 1 ? 0.25 : 0, R() * 0.3, 0.7 + R() * 0.3, 0.45, 0.6, C.cloud, { jit: 0.2, R, cj: 0.03 });
  return g.mesh();
})();
