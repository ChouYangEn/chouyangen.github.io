// Tiny Drive engine bits: small math, seeded noise, the WebGL2 context, shaders, a low-poly geometry builder and instanced batches.
// Plain WebGL2, no libraries. Every other module imports `gl` from here.

export const canvas = document.querySelector('#c');
export const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });

// ---------- small math ----------
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const wrapA = a => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export function rng(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/** a shared clock: game time in seconds (the tile shader and ripples read it) */
export const clock = { t: 0 };

// ---------- seeded value noise ----------
export function hash2(i, j, s) {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
export function vnoise(x, z, s) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, z, s, oct = 3) {
  let sum = 0, amp = 1, norm = 0;
  for (let o = 0; o < oct; o++) { sum += vnoise(x, z, s + o * 101) * amp; norm += amp; amp *= 0.5; x *= 2.03; z *= 2.03; }
  return sum / norm;
}

// ---------- matrices ----------
export function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  out.fill(0); out[0] = f / aspect; out[5] = f; out[10] = (far + near) * nf; out[11] = -1; out[14] = 2 * far * near * nf;
  return out;
}
export const camBasis = { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] };
export function lookAt(out, ex, ey, ez, tx, ty, tz) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz, l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = zz, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l; const xy = 0;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0; out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez); out[13] = -(yx * ex + yy * ey + yz * ez); out[14] = -(zx * ex + zy * ey + zz * ez); out[15] = 1;
  camBasis.r[0] = xx; camBasis.r[1] = xy; camBasis.r[2] = xz; camBasis.u[0] = yx; camBasis.u[1] = yy; camBasis.u[2] = yz;
  camBasis.f[0] = -zx; camBasis.f[1] = -zy; camBasis.f[2] = -zz;
  return out;
}
export function mul4(out, a, b) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3;
  }
  return out;
}
// M = T * Ry(yaw) * Rx(pitch) * Rz(roll) * S
export function compose(out, x, y, z, yaw, pitch, roll, sx, sy, sz) {
  const cy = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  out[0] = (cy * cr + sy_ * sp * sr) * sx; out[1] = cp * sr * sx; out[2] = (-sy_ * cr + cy * sp * sr) * sx; out[3] = 0;
  out[4] = (-cy * sr + sy_ * sp * cr) * sy; out[5] = cp * cr * sy; out[6] = (sy_ * sr + cy * sp * cr) * sy; out[7] = 0;
  out[8] = sy_ * cp * sz; out[9] = -sp * sz; out[10] = cy * cp * sz; out[11] = 0;
  out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}

// ---------- shaders ----------
const LIGHT = `
precision highp float;
uniform vec3 uSun; uniform vec3 uCam; uniform vec3 uFog; uniform vec2 uFogR;
vec3 light(vec3 base, vec3 w, float emis) {
  vec3 n = normalize(cross(dFdx(w), dFdy(w)));
  float d = max(dot(n, uSun), 0.0);
  float h = n.y * 0.5 + 0.5;
  vec3 amb = mix(vec3(0.50, 0.42, 0.60), vec3(0.74, 0.80, 0.92), h);
  vec3 c = base * (amb * 0.74 + vec3(1.0, 0.92, 0.80) * d * 0.48);
  return mix(c, base * 1.08, emis);
}
vec3 fog(vec3 c, vec3 w) { return mix(c, uFog, smoothstep(uFogR.x, uFogR.y, distance(w, uCam))); }`;

const MESH_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aCol;
uniform mat4 uVP, uM; out vec3 vW; out vec3 vC;
void main() { vec4 w = uM * vec4(aPos, 1.0); vW = w.xyz; vC = aCol; gl_Position = uVP * w; }`;
const MESH_FS = `#version 300 es
${LIGHT}
uniform vec4 uTint; uniform float uEmis; in vec3 vW; in vec3 vC; out vec4 o;
void main() { vec3 b = mix(vC, uTint.rgb, uTint.a); o = vec4(fog(light(b, vW, uEmis), vW), 1.0); }`;

// one draw for many copies of a mesh: per instance position + yaw, scale + pitch, roll + glow, tint
const INST_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aCol;
layout(location=7) in vec4 iP; layout(location=8) in vec4 iS; layout(location=9) in vec4 iR; layout(location=10) in vec4 iT;
uniform mat4 uVP; out vec3 vW; out vec3 vC; out float vE;
void main() {
  vec3 p = aPos * iS.xyz;
  float c = cos(iR.x), s = sin(iR.x); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  c = cos(iS.w); s = sin(iS.w); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z);
  c = cos(iP.w); s = sin(iP.w); p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z);
  vec3 w = iP.xyz + p; vW = w; vC = mix(aCol, iT.rgb, iT.a); vE = iR.y;
  gl_Position = uVP * vec4(w, 1.0);
}`;
const INST_FS = `#version 300 es
${LIGHT}
in vec3 vW; in vec3 vC; in float vE; out vec4 o;
void main() { o = vec4(fog(light(vC, vW, vE), vW), 1.0); }`;

// kinds: 0 grass 1 sand 2 path 3 boost 4 flower 5 hill 6 water 7 snow 8 rocky 9 desert 10 bridge 11 pad
const TILE_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=2) in vec4 iA;  // x, z, baseY, kind
layout(location=3) in vec3 iB;  // top colour
layout(location=4) in vec3 iC;  // pop start, pop amp, skid time
uniform mat4 uVP; uniform float uTime; uniform float uWave;
out vec3 vW; out vec3 vC; out vec3 vSide; out float vTop; out float vFlash; out float vMark; flat out float vKind;
void main() {
  float dt = uTime - iC.x, pop = 0.0, flash = 0.0;
  if (dt > 0.0 && dt < 2.5) { float e = exp(-dt * 4.2); pop = -sin(dt * 15.0) * e * iC.y; flash = e * min(iC.y * 5.0, 1.0); }
  int k = int(iA.w + 0.5);
  float wave = uWave * sin(iA.x * 0.42 + iA.y * 0.31 + uTime * 1.5) * 0.035;
  vec3 p = aPos;
  float top = p.y > -0.5 ? 1.0 : 0.0;
  if (k == 6) {   // water tiles: wider tops, a slow swell
    wave = sin(iA.x * 0.55 + uTime * 1.1) * 0.06 + cos(iA.y * 0.47 - uTime * 1.3) * 0.06 + sin((iA.x + iA.y) * 0.9 + uTime * 2.0) * 0.025;
    p.xz *= 1.18;
  }
  p.xz *= 1.0 - flash * 0.16;
  float y = top > 0.5 ? iA.z + p.y + pop + wave : -1.3;
  vec3 w = vec3(iA.x + p.x, y, iA.y + p.z);
  vW = w; vC = iB; vTop = top; vFlash = flash; vKind = iA.w;
  vMark = exp(-max(uTime - iC.z, 0.0) * 0.22) * step(0.0, iC.z + 50.0);
  vSide = k == 1 || k == 9 ? vec3(0.86, 0.72, 0.50) : k == 2 ? vec3(0.74, 0.66, 0.58) : k == 3 || k == 11 ? vec3(0.50, 0.55, 0.90)
    : k == 6 ? vec3(0.22, 0.45, 0.78) : k == 7 ? vec3(0.66, 0.74, 0.90) : k == 8 ? vec3(0.56, 0.52, 0.66) : k == 10 ? vec3(0.62, 0.42, 0.30)
    : vec3(0.70, 0.47, 0.33);
  gl_Position = uVP * vec4(w, 1.0);
}`;
const TILE_FS = `#version 300 es
${LIGHT}
uniform float uTime; uniform vec4 uSh[24]; uniform int uShN;
in vec3 vW; in vec3 vC; in vec3 vSide; in float vTop; in float vFlash; in float vMark; flat in float vKind; out vec4 o;
void main() {
  bool isTop = vTop > 0.94;
  vec3 b;
  float emis = 0.0;
  if (isTop) {
    b = vC;
    if ((vKind > 2.5 && vKind < 3.5) || vKind > 10.5) b = mix(b, vec3(1.0), 0.45 * (0.5 + 0.5 * sin(uTime * 9.0 - (vW.x + vW.z) * 0.9)));
    if (vKind > 5.5 && vKind < 6.5) {
      float g = sin(vW.x * 1.7 + uTime * 1.6) * sin(vW.z * 1.9 - uTime * 1.2);
      b = mix(b, vec3(0.92, 0.98, 1.0), smoothstep(0.78, 1.0, g) * 0.55);
      emis = 0.18;
    }
    b *= 1.0 - 0.42 * vMark;
    b = mix(b, b * 1.18 + vec3(0.10, 0.08, 0.10), vFlash);
    float sh = 0.0;
    for (int i = 0; i < 24; i++) {
      if (i >= uShN) break;
      vec4 s = uSh[i]; vec2 d = vW.xz - s.xy; float q = dot(d, d) / (s.z * s.z);
      sh = max(sh, (1.0 - smoothstep(0.25, 1.0, q)) * s.w);
    }
    b *= 1.0 - 0.34 * sh;
  } else {
    b = vSide * (0.55 + 0.45 * smoothstep(0.0, 0.9, vTop));
  }
  o = vec4(fog(light(b, vW, emis), vW), 1.0);
}`;

const WATER_VS = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uVP; uniform float uTime; out vec3 vW;
void main() {
  vec3 p = aPos;
  p.y = -0.62 + sin(p.x * 0.55 + uTime * 1.1) * 0.07 + cos(p.z * 0.47 - uTime * 1.3) * 0.07 + sin((p.x + p.z) * 0.9 + uTime * 2.0) * 0.03;
  vW = p; gl_Position = uVP * vec4(p, 1.0);
}`;
const WATER_FS = `#version 300 es
${LIGHT}
uniform float uTime; in vec3 vW; out vec4 o;
float islandR(float t) { return 24.0 + 2.0 * sin(3.0 * t + 0.7) + 1.4 * sin(5.0 * t + 2.1) + 0.8 * sin(8.0 * t + 4.0); }
void main() {
  float th = atan(vW.z, vW.x), R = islandR(th), r = length(vW.xz);
  if (r < R - 0.7) { o = vec4(fog(vec3(0.33, 0.24, 0.22), vW), 1.0); return; }
  float s = smoothstep(R + 9.0, R - 0.5, r);
  vec3 b = mix(vec3(0.30, 0.62, 0.92), vec3(0.45, 0.90, 0.95), s);
  float foam = smoothstep(R + 1.8, R + 0.6, r + sin(th * 26.0 + uTime * 2.2) * 0.35);
  float ring = smoothstep(0.75, 1.0, sin(r * 1.6 - uTime * 2.0)) * smoothstep(R + 6.0, R + 1.5, r) * 0.5;
  b = mix(b, vec3(1.0), clamp(foam * 0.85 + ring, 0.0, 1.0));
  o = vec4(fog(light(b, vW, 0.25), vW), 1.0);
}`;

const SKY_VS = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vN; void main() { vN = P[gl_VertexID]; gl_Position = vec4(vN, 0.999, 1.0); }`;
const SKY_FS = `#version 300 es
precision highp float;
uniform vec3 uR, uU, uF, uSun, uFog; uniform vec2 uTan; in vec2 vN; out vec4 o;
void main() {
  vec3 d = normalize(uF + vN.x * uTan.x * uR + vN.y * uTan.y * uU);
  vec3 c = mix(uFog, vec3(0.56, 0.80, 1.0), smoothstep(0.0, 0.42, d.y));
  float s = max(dot(d, uSun), 0.0);
  c += vec3(1.0, 0.9, 0.7) * (pow(s, 90.0) * 0.6 + pow(s, 8.0) * 0.08);
  o = vec4(c, 1.0);
}`;

const PART_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=5) in vec4 iP; layout(location=6) in vec3 iCol;
uniform mat4 uVP; uniform float uTime; out vec3 vW; out vec3 vC;
void main() {
  float a = float(gl_InstanceID) * 2.17 + uTime * 5.0, c = cos(a), s = sin(a);
  vec3 p = aPos;
  p.xz = mat2(c, -s, s, c) * p.xz; p.yz = mat2(c, s, -s, c) * p.yz;
  vec3 w = iP.xyz + p * iP.w;
  vW = w; vC = iCol; gl_Position = uVP * vec4(w, 1.0);
}`;
const PART_FS = `#version 300 es
${LIGHT}
in vec3 vW; in vec3 vC; out vec4 o;
void main() { o = vec4(fog(light(vC, vW, 0.55), vW), 1.0); }`;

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
export const progs = gl ? {
  mesh: program(MESH_VS, MESH_FS), inst: program(INST_VS, INST_FS), tile: program(TILE_VS, TILE_FS),
  water: program(WATER_VS, WATER_FS), sky: program(SKY_VS, SKY_FS), part: program(PART_VS, PART_FS),
} : null;

// ---------- geometry builder ----------
const ICO_T = (1 + Math.sqrt(5)) / 2;
export const ICO_V = [[-1, ICO_T, 0], [1, ICO_T, 0], [-1, -ICO_T, 0], [1, -ICO_T, 0], [0, -1, ICO_T], [0, 1, ICO_T], [0, -1, -ICO_T], [0, 1, -ICO_T],
  [ICO_T, 0, -1], [ICO_T, 0, 1], [-ICO_T, 0, -1], [-ICO_T, 0, 1]].map(v => { const l = Math.hypot(...v); return v.map(c => c / l); });
export const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
export class Geo {
  constructor() { this.v = []; }
  tri(a, b, c, col) { for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], col[0], col[1], col[2]); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); return this; }
  box(x0, y0, z0, x1, y1, z1, col) {
    const p = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
    this.quad(p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1), col); this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), col);
    this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), col); this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), col);
    this.quad(p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0), col); this.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), col);
    return this;
  }
  // frustum along y; r1 = 0 makes a cone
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
  // wheel: prism along x
  wheel(r, w, seg, tire, hub) {
    for (let k = 0; k < seg; k++) {
      const a = (k + 0.5) / seg * TAU, b = (k + 1.5) / seg * TAU;
      const ca = Math.cos(a) * r, sa = Math.sin(a) * r, cb = Math.cos(b) * r, sb = Math.sin(b) * r;
      this.quad([-w / 2, ca, sa], [w / 2, ca, sa], [w / 2, cb, sb], [-w / 2, cb, sb], tire);
      this.tri([w / 2, 0, 0], [w / 2, ca, sa], [w / 2, cb, sb], tire); this.tri([-w / 2, 0, 0], [-w / 2, ca, sa], [-w / 2, cb, sb], tire);
      const h = 0.55, x = w / 2 + 0.01;
      this.tri([x, 0, 0], [x, ca * h, sa * h], [x, cb * h, sb * h], hub);
    }
    return this;
  }
  ico(cx, cy, cz, rx, ry, rz, col, jit = 0, R = Math.random, cj = 0.06) {
    const vs = ICO_V.map(v => { const j = 1 + (R() - 0.5) * jit; return [cx + v[0] * rx * j, cy + v[1] * ry * j, cz + v[2] * rz * j]; });
    for (const f of ICO_F) { const m = 1 + (R() - 0.5) * cj; this.tri(vs[f[0]], vs[f[1]], vs[f[2]], col.map(c => Math.min(1, c * m))); }
    return this;
  }
  append(g, x, y, z, yaw = 0, s = 1) {
    const c = Math.cos(yaw), sn = Math.sin(yaw), v = g.v;
    for (let i = 0; i < v.length; i += 6) {
      const lx = v[i] * s, ly = v[i + 1] * s, lz = v[i + 2] * s;
      this.v.push(x + lx * c + lz * sn, y + ly, z - lx * sn + lz * c, v[i + 3], v[i + 4], v[i + 5]);
    }
    return this;
  }
  mesh() {
    const data = new Float32Array(this.v), vao = gl.createVertexArray(), vbo = gl.createBuffer(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null); return { vao, vbo, n: data.length / 6 };
  }
}

/** Many copies of one mesh in one draw call. push() fills a preallocated array (no garbage); flush() draws and empties it. */
export class Batch {
  constructor(mesh, cap = 256) {
    this.mesh = mesh; this.cap = cap; this.n = 0; this.data = new Float32Array(cap * 16);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(7 + k); gl.vertexAttribPointer(7 + k, 4, gl.FLOAT, false, 64, k * 16); gl.vertexAttribDivisor(7 + k, 1); }
    gl.bindVertexArray(null);
  }
  push(x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, pitch = 0, roll = 0, emis = 0, tr = 0, tg = 0, tb = 0, ta = 0) {
    if (this.n >= this.cap) return;
    const d = this.data, o = this.n++ * 16;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = yaw; d[o + 4] = sx; d[o + 5] = sy; d[o + 6] = sz; d[o + 7] = pitch;
    d[o + 8] = roll; d[o + 9] = emis; d[o + 10] = 0; d[o + 11] = 0; d[o + 12] = tr; d[o + 13] = tg; d[o + 14] = tb; d[o + 15] = ta;
  }
  flush() {
    if (!this.n) return;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * 16);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.mesh.n, this.n);
    this.n = 0;
  }
}
