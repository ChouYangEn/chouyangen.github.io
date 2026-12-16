// WebGL 2: shaders, the geometry builder and every model, built in code when the page loads (no image or model files).
// Units, buildings and projectiles are drawn instanced: one draw per model per frame. Terrain is one instanced tile draw per 16 × 16
// chunk in view, plus one baked mesh of trees and rocks per chunk. Fog of war is a small texture every shader reads.
import { TAU, rng } from './util.js';
import { MAP } from './defs.js';

export const canvas = document.querySelector('#c');
export const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (!gl) { document.querySelector('#fallback').style.display = 'flex'; document.querySelector('#title')?.classList.remove('show'); throw new Error('no webgl2'); }

// ---------- matrices ----------
export function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  out.fill(0); out[0] = f / aspect; out[5] = f; out[10] = (far + near) * nf; out[11] = -1; out[14] = 2 * far * near * nf;
  return out;
}
export const camS = [1, 0, 0], camU = [0, 1, 0], camF = [0, 0, -1], camEye = [0, 10, 10];
export function lookAt(out, e, t) {
  let fx = t[0] - e[0], fy = t[1] - e[1], fz = t[2] - e[2], l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l;
  let sx = -fz, sz = fx; l = Math.hypot(sx, sz); sx /= l; sz /= l;
  const ux = -sz * fy, uy = sz * fx - sx * fz, uz = sx * fy;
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

// ---------- shaders ----------
// Fog of war: uFog holds 0 (never seen), ~0.5 (seen before) and 1 (in sight now) per cell, filtered so edges are soft.
const SHADE = `
precision highp float;
uniform vec3 uSun; uniform sampler2D uFog; uniform float uTime;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 shade(vec3 b, vec3 w, float em) {
  vec3 n = normalize(cross(dFdx(w), dFdy(w)));
  float d = max(dot(n, uSun), 0.0), h = n.y * 0.5 + 0.5;
  vec3 amb = mix(vec3(0.62, 0.52, 0.66), vec3(0.88, 0.88, 0.96), h);
  vec3 c = b * (amb * 0.72 + vec3(1.0, 0.92, 0.78) * d * 0.44);
  return mix(c, b * 1.05, em);
}
vec3 fogged(vec3 c, vec3 w) {
  float f = texture(uFog, w.xz / ${MAP.toFixed(1)}).r;
  if (f > 0.99) return c;
  vec3 grey = vec3(dot(c, vec3(0.3, 0.55, 0.15)));
  vec3 seen = mix(grey * vec3(0.78, 0.76, 0.92), c * 0.8, 0.45);
  float cl = vn(w.xz * 0.35 + uTime * vec2(0.05, 0.02)) * 0.6 + vn(w.xz * 0.9 - uTime * 0.03) * 0.4;
  vec3 cloud = mix(vec3(0.80, 0.74, 0.88), vec3(0.95, 0.91, 0.97), cl);
  vec3 out1 = mix(seen, c, smoothstep(0.55, 0.95, f));
  return mix(cloud, out1, smoothstep(0.22, 0.42, f));
}`;
const MESH_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aCol;
layout(location=2) in vec4 iA;   // x, y, z, yaw
layout(location=3) in vec4 iB;   // scale, squash (y scale), flash, team
uniform mat4 uVP; out vec3 vW; out vec3 vC; out float vFlash; flat out float vTeam;
void main() {
  float c = cos(iA.w), s = sin(iA.w);
  vec3 p = aPos * vec3(iB.x, iB.x * iB.y, iB.x);
  vec3 w = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + iA.xyz;
  vW = w; vC = aCol; vFlash = iB.z; vTeam = iB.w;
  gl_Position = uVP * vec4(w, 1.0);
}`;
const MESH_FS = `#version 300 es
${SHADE}
uniform vec3 uTeam[3]; uniform vec3 uTeam2[3]; uniform float uAlpha; uniform vec4 uGhost;
in vec3 vW; in vec3 vC; in float vFlash; flat in float vTeam; out vec4 o;
void main() {
  vec3 b = vC; float em = 0.0;
  int t = int(vTeam + 0.5);
  if (vC.r < -1.5) b = uTeam2[t]; else if (vC.r < -0.5) b = uTeam[t];
  else if (vC.r > 1.01) { b = vC * 0.62; em = 0.85; }
  vec3 c = shade(b, vW, em);
  c = mix(c, vec3(1.0, 0.96, 0.92), vFlash * 0.75);
  c = fogged(c, vW);
  if (uGhost.a > 0.0) c = mix(c, uGhost.rgb, uGhost.a);
  o = vec4(c, uAlpha);
}`;
const TILE_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in float aPart;
layout(location=2) in vec4 iA;  // x, z, y, kind
layout(location=3) in vec4 iB;  // top colour, seed
uniform mat4 uVP; uniform float uTime;
out vec3 vW; out vec3 vTop; out vec2 vL; out float vPart; flat out vec4 vCell;
void main() {
  vec3 p = aPos; int k = int(iA.w + 0.5);
  float wy = k == 3 ? sin(iA.x * 1.3 + uTime * 1.6) * 0.03 + cos(iA.y * 1.1 - uTime * 1.2) * 0.03 : 0.0;
  if (p.y > -0.3) p.y += iA.z + wy;
  vec3 w = vec3(iA.x + p.x, p.y, iA.y + p.z);
  vW = w; vTop = iB.rgb; vL = aPos.xz; vPart = aPart; vCell = vec4(iA.x, iA.y, iA.w, iB.w);
  gl_Position = uVP * vec4(w, 1.0);
}`;
const TILE_FS = `#version 300 es
${SHADE}
in vec3 vW; in vec3 vTop; in vec2 vL; in float vPart; flat in vec4 vCell; out vec4 o;
void main() {
  int k = int(vCell.z + 0.5);
  vec3 b; float em = 0.0;
  if (vPart > 0.9) {
    b = vTop;
    if (k == 3) {
      float s = sin(vW.x * 2.6 + uTime * 1.7) * sin(vW.z * 2.3 - uTime * 1.3);
      b = mix(b, vec3(0.82, 0.97, 1.0), smoothstep(0.55, 0.95, s) * 0.5); em = 0.2;
    } else if (k == 5) {
      vec2 q = vL * 4.0; vec2 id = floor(q); vec2 f = fract(q) - 0.5; float h = hash(id + vCell.xy * 7.0);
      if (h > 0.6 && length(f) < 0.2) b = h > 0.85 ? vec3(1.0, 0.98, 0.94) : h > 0.72 ? vec3(1.0, 0.66, 0.72) : vec3(1.0, 0.85, 0.38);
    } else if (k == 1 || k == 0) {
      vec2 q = vL * 5.0; float h = hash(floor(q) + vCell.xy * 3.1);
      if (h > 0.9 && length(fract(q) - 0.5) < 0.13) b *= 0.9;
    } else if (k == 4) {
      vec2 q = vL * 3.0; b *= 0.94 + 0.08 * hash(floor(q) + vCell.xy);
    }
  } else if (vPart > 0.4) b = vTop * 0.86;
  else b = mix(vec3(0.60, 0.44, 0.40), vec3(0.84, 0.64, 0.50), smoothstep(-0.9, -0.1, vW.y));
  o = vec4(fogged(shade(b, vW, em), vW), 1.0);
}`;
const SKY_VS = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vN; void main() { vN = P[gl_VertexID]; gl_Position = vec4(vN, 0.999, 1.0); }`;
const SKY_FS = `#version 300 es
precision highp float;
in vec2 vN; out vec4 o;
void main() { o = vec4(mix(vec3(0.86, 0.80, 0.92), vec3(0.98, 0.92, 0.90), smoothstep(-1.0, 1.0, vN.y)), 1.0); }`;
// decals on the floor (rings, shadows, squares) and camera-facing sparkles and health bars, one instanced pass
const DEC_VS = `#version 300 es
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 iP; layout(location=2) in vec4 iC; layout(location=3) in vec4 iK;
uniform mat4 uVP; uniform vec3 uR; uniform vec3 uU;
out vec2 vQ; out vec4 vC; flat out vec2 vK;
void main() {
  vec2 q = iK.x > 5.5 && iK.x < 6.5 ? aQ * vec2(1.0, iK.z) : aQ;
  vec3 w = (iK.x < 3.5 || iK.x > 6.5) ? iP.xyz + vec3(q.x, 0.0, q.y) * iP.w : iP.xyz + (uR * q.x + uU * q.y) * iP.w;
  vQ = aQ; vC = iC; vK = iK.xy; gl_Position = uVP * vec4(w, 1.0);
}`;
const DEC_FS = `#version 300 es
precision highp float;
in vec2 vQ; in vec4 vC; flat in vec2 vK; out vec4 o;
void main() {
  float r = length(vQ), a = 0.0; int k = int(vK.x + 0.5); vec3 col = vC.rgb;
  if (k == 0) a = 1.0 - smoothstep(0.55, 1.0, r);
  else if (k == 1) a = smoothstep(1.0 - vK.y - 0.08, 1.0 - vK.y, r) * (1.0 - smoothstep(0.92, 1.0, r));
  else if (k == 2) a = (1.0 - smoothstep(0.1, 1.0, r)) * 0.9;
  else if (k == 3) a = 1.0 - smoothstep(0.78, 1.0, r);
  else if (k == 4) { float s = max(1.0 - abs(vQ.x * vQ.y) * 14.0 - r * 0.6, 0.0); a = clamp(s * s + (1.0 - smoothstep(0.0, 0.45, r)), 0.0, 1.0); }
  else if (k == 6) { a = 1.0 - smoothstep(0.95, 1.0, abs(vQ.x)); if (vQ.x * 0.5 + 0.5 > vK.y) col = vec3(0.28, 0.24, 0.34); }
  else if (k == 7) { vec2 q = abs(vQ); float e = max(q.x, q.y); a = (1.0 - smoothstep(0.9, 0.96, e)) * (0.35 + 0.65 * smoothstep(0.7, 0.86, e)); }
  else if (k == 8) { vec2 q = abs(vQ); float e = max(q.x, q.y); a = smoothstep(0.84, 0.9, e) * (1.0 - smoothstep(0.96, 1.0, e)); }
  else a = 1.0 - smoothstep(0.7, 1.0, r);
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

// ---------- fog texture ----------
export const fogTex = (() => {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, MAP, MAP, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(MAP * MAP));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
})();
const fogBytes = new Uint8Array(MAP * MAP);
export function uploadFog(explored, vis) {
  for (let k = 0; k < fogBytes.length; k++) fogBytes[k] = vis[k] ? 255 : explored[k] ? 140 : 0;
  gl.bindTexture(gl.TEXTURE_2D, fogTex);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAP, MAP, gl.RED, gl.UNSIGNED_BYTE, fogBytes);
}

// ---------- geometry ----------
const ICO_T = (1 + Math.sqrt(5)) / 2;
const ICO_V = [[-1, ICO_T, 0], [1, ICO_T, 0], [-1, -ICO_T, 0], [1, -ICO_T, 0], [0, -1, ICO_T], [0, 1, ICO_T], [0, -1, -ICO_T], [0, 1, -ICO_T],
  [ICO_T, 0, -1], [ICO_T, 0, 1], [-ICO_T, 0, -1], [-ICO_T, 0, 1]].map(v => { const l = Math.hypot(...v); return v.map(c => c / l); });
const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
export class Geo {
  constructor() { this.v = []; }
  tri(a, b, c, col) { for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], col[0], col[1], col[2]); return this; }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); return this; }
  box(x0, y0, z0, x1, y1, z1, col) {
    const p = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
    this.quad(p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1), col); this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), col);
    this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), col); this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), col);
    this.quad(p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0), col); this.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), col);
    return this;
  }
  /** frustum along y; r1 = 0 makes a cone */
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
  /** prism along z (discs, wheels); r1 = 0 makes a cone pointing at +z */
  cylZ(cx, cy, z0, z1, r0, r1, seg, col, a0 = 0) {
    for (let k = 0; k < seg; k++) {
      const a = a0 + k / seg * TAU, b = a0 + (k + 1) / seg * TAU;
      const p0 = [cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, z0], p1 = [cx + Math.cos(b) * r0, cy + Math.sin(b) * r0, z0];
      const q0 = [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, z1], q1 = [cx + Math.cos(b) * r1, cy + Math.sin(b) * r1, z1];
      if (r1 > 0) { this.quad(p0, p1, q1, q0, col); this.tri([cx, cy, z1], q0, q1, col); } else this.tri(p0, p1, [cx, cy, z1], col);
      this.tri([cx, cy, z0], p1, p0, col);
    }
    return this;
  }
  /** prism along x */
  cylX(cy, cz, x0, x1, r, seg, col) {
    for (let k = 0; k < seg; k++) {
      const a = (k + 0.5) / seg * TAU, b = (k + 1.5) / seg * TAU;
      const ca = Math.cos(a) * r, sa = Math.sin(a) * r, cb = Math.cos(b) * r, sb = Math.sin(b) * r;
      this.quad([x0, cy + ca, cz + sa], [x1, cy + ca, cz + sa], [x1, cy + cb, cz + sb], [x0, cy + cb, cz + sb], col);
      this.tri([x1, cy, cz], [x1, cy + ca, cz + sa], [x1, cy + cb, cz + sb], col); this.tri([x0, cy, cz], [x0, cy + ca, cz + sa], [x0, cy + cb, cz + sb], col);
    }
    return this;
  }
  ico(cx, cy, cz, rx, ry, rz, col, jit = 0, R = Math.random, cj = 0.05) {
    const vs = ICO_V.map(v => { const j = 1 + (R() - 0.5) * jit; return [cx + v[0] * rx * j, cy + v[1] * ry * j, cz + v[2] * rz * j]; });
    for (const f of ICO_F) { const m = 1 + (R() - 0.5) * cj; this.tri(vs[f[0]], vs[f[1]], vs[f[2]], col.map(c => c < 0 || c > 1 ? c : Math.min(1, c * m))); }
    return this;
  }
  /** A gable roof over x0..x1 (ridge along x) from height y0 to y1. */
  gable(x0, x1, z0, z1, y0, y1, col, end) {
    const zm = (z0 + z1) / 2, back = col === B1 ? B2 : col.map(c => c * 0.85);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, zm], [x0, y1, zm], back); this.quad([x1, y0, z1], [x0, y0, z1], [x0, y1, zm], [x1, y1, zm], col);
    this.tri([x0 + 0.06, y0, z1 - 0.06], [x0 + 0.06, y0, z0 + 0.06], [x0 + 0.06, y1 - 0.05, zm], end || col); this.tri([x1 - 0.06, y0, z0 + 0.06], [x1 - 0.06, y0, z1 - 0.06], [x1 - 0.06, y1 - 0.05, zm], end || col);
    // a ridge beam and a trim along the eaves
    this.box(x0 - 0.04, y1 - 0.03, zm - 0.05, x1 + 0.04, y1 + 0.05, zm + 0.05, C.woodD);
    this.box(x0, y0 - 0.06, z1 - 0.04, x1, y0, z1 + 0.02, C.woodD);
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
  /** A static mesh: { vao, buf, n }. */
  mesh(old) {
    const data = new Float32Array(this.v);
    if (old) { gl.bindBuffer(gl.ARRAY_BUFFER, old.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); old.n = data.length / 6; return old; }
    const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null); return { vao, buf, n: data.length / 6 };
  }
  /** An instanced model: the mesh plus a growing instance buffer (8 floats each). Fill with put(), then drawModel(). */
  model() {
    const data = new Float32Array(this.v), vao = gl.createVertexArray(), buf = gl.createBuffer(), ibuf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferData(gl.ARRAY_BUFFER, 64 * 32, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);
    return { vao, buf, ibuf, n: data.length / 6, inst: new Float32Array(64 * 8), cap: 64, count: 0, gpuCap: 64 };
  }
}
export function freeMesh(m) { if (!m) return; gl.deleteBuffer(m.buf); gl.deleteVertexArray(m.vao); }
/** Add one instance: position, yaw, scale, squash (height factor), flash 0..1, team 0 ours / 1 theirs / 2 grey. */
export function put(m, x, y, z, yaw, s = 1, sq = 1, flash = 0, team = 0) {
  if (m.count >= m.cap) { const a = new Float32Array(m.cap * 2 * 8); a.set(m.inst); m.inst = a; m.cap *= 2; }
  const o = m.count++ * 8, d = m.inst;
  d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = yaw; d[o + 4] = s; d[o + 5] = sq; d[o + 6] = flash; d[o + 7] = team;
}
export function drawModel(m) {
  if (!m.count) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, m.ibuf);
  if (m.gpuCap < m.cap) { gl.bufferData(gl.ARRAY_BUFFER, m.cap * 32, gl.DYNAMIC_DRAW); m.gpuCap = m.cap; }
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.inst, 0, m.count * 8);
  gl.bindVertexArray(m.vao);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, m.count);
  m.count = 0;
}
/** A baked static mesh drawn through the instanced program with one identity instance. */
export function drawStatic(m) {
  if (!m || !m.n) return;
  gl.bindVertexArray(m.vao);
  gl.vertexAttrib4f(2, 0, 0, 0, 0); gl.vertexAttrib4f(3, 1, 1, 0, 2);
  gl.drawArrays(gl.TRIANGLES, 0, m.n);
}

// ---------- palette ----------
export const TEAM = 0, TEAM2 = 1;
const B1 = [-1, 0, 0], B2 = [-2, 0, 0];   // team colour markers (main, dark)
export const C = {
  ink: [0.25, 0.23, 0.36], white: [0.98, 0.97, 0.96], peach: [1.0, 0.84, 0.71], cheek: [1.0, 0.66, 0.66],
  steel: [0.86, 0.88, 0.95], steelD: [0.60, 0.62, 0.74], gold: [1.0, 0.80, 0.28], goldGlow: [1.55, 1.25, 0.5],
  wood: [0.80, 0.58, 0.38], woodD: [0.58, 0.40, 0.27], stone: [0.96, 0.93, 0.87], stoneD: [0.82, 0.78, 0.76], wallC: [1.0, 0.95, 0.86],
  roofR: [0.95, 0.42, 0.54], straw: [1.0, 0.86, 0.48], hay: [0.98, 0.82, 0.42], soil: [0.70, 0.50, 0.40], crop: [0.66, 0.84, 0.40], crop2: [1.0, 0.85, 0.40],
  grumble: [0.76, 0.60, 0.95], tummy: [0.93, 0.85, 1.0], horn: [1.0, 0.94, 0.82], hood: [0.88, 0.42, 0.60], bat: [0.48, 0.40, 0.66],
  brute: [0.62, 0.48, 0.88], boss: [0.70, 0.46, 0.94], tent: [0.62, 0.46, 0.84], tent2: [0.92, 0.84, 1.0], fire: [1.7, 0.95, 0.4], glow: [1.7, 1.45, 0.75],
  leaf: [0.46, 0.78, 0.50], leaf2: [0.60, 0.86, 0.52], pine: [0.32, 0.64, 0.52], pine2: [0.40, 0.72, 0.56], trunk: [0.62, 0.42, 0.32],
  rock: [0.78, 0.76, 0.86], rock2: [0.66, 0.64, 0.76], berry: [0.42, 0.72, 0.46], berryR: [1.0, 0.36, 0.50], horse: [0.98, 0.93, 0.88], horse2: [0.72, 0.52, 0.42],
  green: [0.46, 0.76, 0.52], red: [1.0, 0.42, 0.48],
};
export const TEAM_COLS = { main: [[0.40, 0.60, 0.98], [0.86, 0.40, 0.56], [0.7, 0.7, 0.76]], dark: [[0.28, 0.44, 0.82], [0.62, 0.32, 0.56], [0.55, 0.55, 0.62]] };

// ---------- units (face +z, stand on y = 0) ----------
function eyes(g, y, z, spread, s = 1, iris = C.ink) {
  for (const side of [-1, 1]) {
    g.box(side * spread - 0.075 * s, y - 0.085 * s, z - 0.02, side * spread + 0.075 * s, y + 0.085 * s, z + 0.03, C.white);
    g.box(side * spread - 0.045 * s, y - 0.06 * s, z + 0.025, side * spread + 0.04 * s, y + 0.05 * s, z + 0.045, iris);
  }
}
const R0 = rng(1);
function feet(g, col, s = 1) { for (const side of [-1, 1]) g.ico(side * 0.16 * s, 0.06 * s, 0.05 * s, 0.11 * s, 0.07 * s, 0.14 * s, col, 0, R0, 0); }
function little(g, body, s = 1) {
  feet(g, C.woodD, s);
  g.ico(0, 0.34 * s, 0, 0.31 * s, 0.28 * s, 0.3 * s, body, 0, R0, 0.04);
  g.ico(0, 0.71 * s, 0, 0.29 * s, 0.27 * s, 0.28 * s, C.peach, 0, R0, 0.03);
  eyes(g, 0.71 * s, 0.25 * s, 0.11 * s, 0.75 * s);
  g.box(-0.2 * s, 0.6 * s, 0.24 * s, -0.12 * s, 0.64 * s, 0.27 * s, C.cheek); g.box(0.12 * s, 0.6 * s, 0.24 * s, 0.2 * s, 0.64 * s, 0.27 * s, C.cheek);
}
function grumbleBody(g, col, s = 1, hornS = 1) {
  const fc = col.map((c, k) => c * 0.55 + C.ink[k] * 0.45);
  feet(g, fc, s);
  g.ico(0, 0.42 * s, 0, 0.43 * s, 0.39 * s, 0.41 * s, col, 0.05, R0, 0.05);
  g.ico(0, 0.36 * s, 0.14 * s, 0.29 * s, 0.25 * s, 0.29 * s, C.tummy, 0, R0, 0.02);
  eyes(g, 0.56 * s, 0.37 * s, 0.14 * s, s * 1.05);
  g.box(-0.07 * s, 0.4 * s, 0.39 * s, 0.07 * s, 0.43 * s, 0.42 * s, C.ink);
  for (const side of [-1, 1]) g.cyl(side * 0.22 * s, 0, 0.7 * s, (0.7 + 0.26 * hornS) * s, 0.085 * s, 0, 6, C.horn);
}
export const M = {};
M.worker = (() => {
  const g = new Geo(); little(g, B1, 0.92);
  g.cyl(0, 0, 0.88, 0.92, 0.42, 0.42, 10, C.straw); g.cyl(0, 0, 0.92, 1.12, 0.24, 0.12, 8, C.straw); g.cyl(0, 0, 0.9, 0.95, 0.25, 0.25, 8, C.roofR);
  g.box(0.3, 0.18, 0.0, 0.35, 0.58, 0.05, C.woodD); g.box(0.24, 0.5, -0.03, 0.42, 0.6, 0.08, C.steelD);   // a little axe
  return g.model();
})();
M.soldier = (() => {
  const g = new Geo(); little(g, B1);
  g.cyl(0, 0, 0.8, 1.1, 0.31, 0, 8, C.steel); g.ico(0, 1.11, 0, 0.05, 0.05, 0.05, B2);
  g.box(-0.025 + 0.36, 0.1, -0.2, 0.025 + 0.36, 0.12, 0.65, C.wood); g.box(0.34, 0.08, 0.6, 0.38, 0.14, 0.82, C.steel);   // a spear held forward
  g.box(0.33, 0.12, 0.58, 0.39, 0.35, 0.62, C.wood);
  g.cylZ(-0.36, 0.36, 0.0, 0.08, 0.2, 0.2, 8, B2); g.cylZ(-0.36, 0.36, 0.08, 0.1, 0.08, 0.08, 6, C.gold);   // shield
  return g.model();
})();
M.archer = (() => {
  const g = new Geo(); little(g, B1);
  g.cyl(0, 0, 0.8, 1.22, 0.3, 0, 8, C.green); g.cyl(0, 0, 0.8, 0.86, 0.33, 0.33, 8, [0.36, 0.62, 0.42]); g.cyl(0, -0.02, 1.17, 1.3, 0.04, 0, 4, C.roofR);
  g.cyl(0, -0.26, 0.45, 0.8, 0.22, 0.12, 6, C.green);
  for (let k = 0; k < 6; k++) { const a = (k / 6 - 0.5) * 2.2, a2 = ((k + 1) / 6 - 0.5) * 2.2;
    const y0 = 0.45 + Math.sin(a) * 0.4, z0 = 0.22 + Math.cos(a) * 0.2, y1 = 0.45 + Math.sin(a2) * 0.4, z1 = 0.22 + Math.cos(a2) * 0.2;
    g.quad([-0.42, y0, z0], [-0.36, y0, z0], [-0.36, y1, z1], [-0.42, y1, z1], C.woodD); }
  g.box(-0.395, 0.06, 0.21, -0.385, 0.84, 0.22, C.white);
  g.box(0.18, 0.35, -0.36, 0.34, 0.8, -0.22, C.woodD);
  return g.model();
})();
M.knight = (() => {
  const g = new Geo();
  // the horse
  g.ico(0, 0.62, 0, 0.34, 0.3, 0.6, C.horse, 0, R0, 0.04);
  g.ico(0, 0.98, 0.56, 0.17, 0.2, 0.24, C.horse, 0, R0, 0.03); g.ico(0, 0.9, 0.78, 0.13, 0.12, 0.15, C.horse, 0, R0, 0.02);
  g.box(-0.04, 0.98, 0.3, 0.04, 1.16, 0.6, C.horse2);
  for (const [x, z] of [[-0.2, 0.38], [0.2, 0.38], [-0.2, -0.38], [0.2, -0.38]]) g.box(x - 0.07, 0, z - 0.07, x + 0.07, 0.45, z + 0.07, C.horse2);
  g.cyl(0, -0.62, 0.55, 0.75, 0.06, 0.1, 5, C.horse2);
  g.box(-0.36, 0.55, -0.3, 0.36, 0.78, 0.3, B1);   // blanket
  for (const s of [-1, 1]) g.box(s * 0.07 - 0.03, 1.02, 0.86, s * 0.07 + 0.03, 1.08, 0.9, C.ink);
  // the rider
  g.ico(0, 1.1, -0.05, 0.27, 0.25, 0.26, B1, 0, R0, 0.04);
  g.ico(0, 1.42, -0.05, 0.25, 0.23, 0.24, C.peach, 0, R0, 0.03); eyes(g, 1.42, 0.17, 0.1, 0.65);
  g.cyl(0, -0.05, 1.48, 1.78, 0.27, 0.0, 8, C.steel); g.ico(0, 1.8, -0.05, 0.06, 0.06, 0.06, C.roofR);
  g.box(0.3, 1.05, -0.3, 0.34, 1.09, 0.95, C.wood); g.cylZ(0.32, 1.07, 0.95, 1.2, 0.06, 0, 4, C.steel);
  return g.model();
})();
M.catapult = (() => {
  const g = new Geo();
  g.box(-0.42, 0.22, -0.6, 0.42, 0.36, 0.6, C.wood);
  for (const x of [-0.48, 0.48]) for (const z of [-0.4, 0.4]) g.cylX(0.22, z, x - 0.06, x + 0.06, 0.22, 8, C.woodD);
  for (const x of [-0.3, 0.3]) g.box(x - 0.05, 0.36, -0.1, x + 0.05, 0.9, 0.0, C.woodD);
  g.box(-0.34, 0.82, -0.12, 0.34, 0.9, 0.02, C.woodD);
  g.box(-0.05, 0.42, -0.55, 0.05, 0.5, 0.45, C.wood); g.cyl(0, -0.55, 0.48, 0.62, 0.16, 0.2, 7, C.woodD);
  g.ico(0, 0.66, -0.55, 0.12, 0.12, 0.12, C.rock2, 0.2, R0);
  for (const x of [-0.42, 0.42]) g.box(x - 0.02, 0.36, 0.55, x + 0.02, 0.5, 0.62, B1);
  return g.model();
})();
M.grunt = (() => { const g = new Geo(); grumbleBody(g, C.grumble); g.cylZ(0.4, 0.4, -0.06, 0.55, 0.05, 0.12, 6, C.wood).ico(0.4, 0.4, 0.55, 0.12, 0.12, 0.12, C.wood, 0.2, R0); return g.model(); })();
M.slinger = (() => {
  const g = new Geo(); grumbleBody(g, [0.70, 0.62, 0.90], 0.92, 0);
  g.cyl(0, 0, 0.5, 1.1, 0.42, 0, 8, C.hood); g.box(-0.3, 0.5, 0.28, 0.3, 0.66, 0.36, C.hood);
  g.box(0.36, 0.3, 0.1, 0.4, 0.7, 0.14, C.woodD); g.ico(0.38, 0.72, 0.12, 0.07, 0.07, 0.07, C.rock2, 0, R0);
  return g.model();
})();
M.bat = (() => {
  const g = new Geo();
  g.ico(0, 0, 0, 0.27, 0.25, 0.27, C.bat, 0.05, R0);
  for (const side of [-1, 1]) g.cyl(side * 0.13, 0, 0.16, 0.42, 0.08, 0, 5, C.bat);
  eyes(g, 0.04, 0.23, 0.1, 0.7);
  const w = [0.58, 0.48, 0.76];
  for (const s of [-1, 1]) { g.tri([s * 0.15, 0, -0.12], [s * 0.75, 0.1, -0.05], [s * 0.6, 0, 0.22], w); g.tri([s * 0.15, 0, -0.12], [s * 0.6, 0, 0.22], [s * 0.75, 0.1, -0.05], w);
    g.tri([s * 0.15, 0, -0.12], [s * 0.6, 0, 0.22], [s * 0.2, 0, 0.14], C.bat); g.tri([s * 0.15, 0, -0.12], [s * 0.2, 0, 0.14], [s * 0.6, 0, 0.22], C.bat); }
  return g.model();
})();
M.brute = (() => {
  const g = new Geo(); grumbleBody(g, C.brute, 1.5, 1.3);
  g.box(-0.36, 0.84, 0.5, -0.12, 0.9, 0.56, C.ink); g.box(0.12, 0.84, 0.5, 0.36, 0.9, 0.56, C.ink);
  g.cylZ(0.62, 0.6, -0.1, 0.9, 0.07, 0.2, 7, C.woodD);
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; g.cyl(0.62 + Math.cos(a) * 0.17, Math.sin(a) * 0.17 + 0.75, 0.55, 0.7, 0.04, 0, 4, C.steel); }
  return g.model();
})();
M.ram = (() => {
  const g = new Geo();
  g.box(-0.46, 0.2, -0.72, 0.46, 0.42, 0.72, C.woodD);
  for (const x of [-0.5, 0.5]) for (const z of [-0.48, 0.48]) g.cylX(0.22, z, x - 0.07, x + 0.07, 0.22, 8, C.wood);
  for (const z of [-0.6, 0.6]) { g.box(-0.42, 0.42, z - 0.05, -0.34, 1.12, z + 0.05, C.wood); g.box(0.34, 0.42, z - 0.05, 0.42, 1.12, z + 0.05, C.wood); }
  g.quad([-0.62, 0.95, -0.78], [0, 1.4, -0.78], [0, 1.4, 0.78], [-0.62, 0.95, 0.78], C.roofR);
  g.quad([0.62, 0.95, 0.78], [0, 1.4, 0.78], [0, 1.4, -0.78], [0.62, 0.95, -0.78], C.roofR);
  g.cylZ(0, 0.7, -0.6, 1.0, 0.17, 0.17, 8, C.wood).cylZ(0, 0.7, 1.0, 1.15, 0.23, 0.16, 8, C.steelD);
  g.ico(0, 0.62, -0.95, 0.26, 0.24, 0.24, C.grumble, 0, R0); eyes(g, 0.68, -0.74, 0.09, 0.6);
  return g.model();
})();
M.chief = (() => {
  const g = new Geo(); grumbleBody(g, C.boss, 1.45, 0.8);
  g.box(-0.5, 0.1, -0.62, 0.5, 0.95, -0.55, C.red);
  g.cyl(0, 0, 1.06, 1.32, 0.38, 0.42, 8, C.gold);
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; g.cyl(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 1.32, 1.5, 0.08, 0, 4, C.gold); }
  g.cylZ(0.75, 0.7, -0.1, 1.0, 0.07, 0.07, 6, C.woodD).box(0.5, 0.45, 0.85, 1.0, 0.95, 1.2, C.steelD);
  return g.model();
})();
// what a worker carries back
M.carry = {
  wood: new Geo().cylX(0.0, 0, -0.2, 0.2, 0.09, 6, C.trunk).cylX(0.14, 0, -0.16, 0.18, 0.08, 6, C.wood).model(),
  stone: new Geo().ico(0, 0.05, 0, 0.17, 0.13, 0.15, C.rock, 0.3, R0, 0.1).model(),
  gold: new Geo().ico(0, 0.05, 0, 0.15, 0.12, 0.14, C.goldGlow, 0.3, R0, 0).model(),
  food: new Geo().ico(0, 0.05, 0, 0.16, 0.14, 0.16, C.straw, 0.1, R0).ico(0.05, 0.16, 0.05, 0.06, 0.06, 0.06, C.berryR, 0, R0).model(),
};
M.arrow = new Geo().box(-0.022, -0.022, -0.34, 0.022, 0.022, 0.3, C.woodD).cylZ(0, 0, 0.28, 0.46, 0.06, 0, 4, C.steelD)
  .box(-0.005, -0.08, -0.34, 0.005, 0.08, -0.2, C.white).box(-0.08, -0.005, -0.34, 0.08, 0.005, -0.2, C.white).model();
M.pebble = new Geo().ico(0, 0, 0, 0.1, 0.1, 0.1, C.rock2, 0.2, R0).model();
M.stone = new Geo().ico(0, 0, 0, 0.22, 0.2, 0.22, C.rock2, 0.3, R0, 0.1).model();
M.flag = new Geo().box(-0.02, 0, -0.02, 0.02, 1.1, 0.02, C.woodD).tri([0, 1.1, 0], [0, 0.78, 0], [0.48, 0.94, 0], B1).tri([0, 1.1, 0], [0.48, 0.94, 0], [0, 0.78, 0], B1).model();

// ---------- buildings (centred on the footprint, which spans ±s/2) ----------
function keep(g, sc, era) {
  const s = 1.0 * sc, h = 1.25 * sc + (era - 1) * 0.25;
  g.box(-s, 0, -s, s, h, s, C.wallC);
  g.box(-s - 0.04, h - 0.1, -s - 0.04, s + 0.04, h, s + 0.04, C.stoneD);
  for (let k = 0; k < 4; k++) {
    const u = -s + 0.2 + k * (2 * s - 0.4) / 3;
    for (const [x0, z0, x1, z1] of [[u - 0.1, s - 0.14, u + 0.1, s + 0.03], [u - 0.1, -s - 0.03, u + 0.1, -s + 0.14], [s - 0.14, u - 0.1, s + 0.03, u + 0.1], [-s - 0.03, u - 0.1, -s + 0.14, u + 0.1]])
      g.box(x0, h, z0, x1, h + 0.2, z1, C.wallC);
  }
  const tr = 0.36 * sc + (era >= 3 ? 0.06 : 0), th = h + 0.55 + (era - 1) * 0.25;
  for (const x of [-s, s]) for (const z of [-s, s]) { g.cyl(x, z, 0, th, tr, tr * 0.92, 9, C.wallC); g.cyl(x, z, th, th + 0.1, tr + 0.04, tr + 0.04, 9, C.stoneD); g.cyl(x, z, th + 0.1, th + 0.75, tr + 0.08, 0, 9, B1); }
  const kh = h + 0.9 + (era - 1) * 0.45;
  g.box(-0.5 * sc, h, -0.5 * sc, 0.5 * sc, kh, 0.5 * sc, C.wallC);
  g.cyl(0, 0, kh, kh + 0.85 + era * 0.12, 0.8 * sc, 0, 4, B1, Math.PI / 4);
  g.box(-0.32, 0, s - 0.02, 0.32, 0.72, s + 0.05, C.woodD); g.cylZ(0, 0.72, s - 0.02, s + 0.05, 0.32, 0.32, 8, C.woodD);
  for (const x of [-0.62, 0.62]) g.box(x - 0.1, 0.8, s - 0.01, x + 0.1, 1.05, s + 0.03, C.ink);
  g.box(-0.02, kh + 0.7 + era * 0.12, -0.02, 0.02, kh + 1.5 + era * 0.12, 0.02, C.woodD);
  g.tri([0, kh + 1.5 + era * 0.12, 0], [0, kh + 1.2 + era * 0.12, 0], [0.5, kh + 1.35 + era * 0.12, 0], B2); g.tri([0, kh + 1.5 + era * 0.12, 0], [0.5, kh + 1.35 + era * 0.12, 0], [0, kh + 1.2 + era * 0.12, 0], B2);
  if (era >= 2) for (const x of [-0.45, 0.45]) { g.box(x - 0.14, h - 0.65, s + 0.02, x + 0.14, h - 0.05, s + 0.05, B2); g.tri([x - 0.14, h - 0.65, s + 0.04], [x + 0.14, h - 0.65, s + 0.04], [x, h - 0.82, s + 0.04], B2); }
  if (era >= 3) { g.cyl(0, 0, kh - 0.12, kh, 0.6 * sc, 0.6 * sc, 8, C.gold); for (const x of [-s, s]) for (const z of [-s, s]) g.cyl(x, z, th - 0.1, th, tr + 0.03, tr + 0.03, 9, C.gold); }
}
export const BM = {};
BM.hall = [1, 2, 3].map(era => { const g = new Geo(); keep(g, 1.0, era); return g.model(); });
BM.house = (() => {
  const g = new Geo();
  g.box(-0.7, 0, -0.55, 0.7, 0.8, 0.55, C.wallC);
  g.gable(-0.8, 0.8, -0.7, 0.7, 0.78, 1.45, B1, C.wallC);
  g.box(0.32, 1.0, -0.36, 0.5, 1.5, -0.18, C.stoneD);
  g.box(-0.14, 0, 0.54, 0.14, 0.5, 0.6, C.woodD);
  for (const x of [-0.45, 0.45]) g.box(x - 0.11, 0.4, 0.54, x + 0.11, 0.6, 0.58, C.glow);
  g.ico(-0.6, 0.15, 0.68, 0.18, 0.15, 0.14, C.leaf2, 0.2, R0);
  return g.model();
})();
BM.farm = (() => {
  const g = new Geo();
  g.box(-0.92, 0, -0.92, 0.92, 0.08, 0.92, C.soil);
  for (let k = 0; k < 5; k++) { const z = -0.72 + k * 0.36; g.box(-0.8, 0.08, z - 0.08, 0.8, 0.16, z + 0.08, [0.62, 0.44, 0.36]);
    for (let n = 0; n < 6; n++) { const x = -0.7 + n * 0.28; g.cyl(x, z, 0.12, 0.38, 0.07, 0, 4, k % 2 ? C.crop : C.crop2, n); } }
  for (const s of [-1, 1]) { g.box(-0.95, 0, s * 0.95 - 0.03, 0.95, 0.22, s * 0.95 + 0.03, C.wood); g.box(s * 0.95 - 0.03, 0, -0.95, s * 0.95 + 0.03, 0.22, 0.95, C.wood); }
  g.box(0.6, 0, 0.6, 0.64, 0.75, 0.64, C.woodD); g.box(0.42, 0.55, 0.6, 0.82, 0.59, 0.64, C.woodD); g.ico(0.62, 0.82, 0.62, 0.11, 0.11, 0.11, C.straw, 0, R0);
  g.cyl(0.62, 0.62, 0.88, 1.0, 0.16, 0.0, 6, B1);
  return g.model();
})();
BM.lumber = (() => {
  const g = new Geo();
  for (const x of [-0.75, 0.75]) for (const z of [-0.55, 0.55]) g.box(x - 0.06, 0, z - 0.06, x + 0.06, 0.95, z + 0.06, C.woodD);
  g.gable(-0.88, 0.88, -0.75, 0.75, 0.9, 1.35, B1, C.wood);
  for (let k = 0; k < 3; k++) for (let n = 0; n < 3 - k; n++) g.cylX(0.12 + k * 0.2, -0.2 + n * 0.22 + k * 0.11, -0.6, 0.6, 0.11, 7, C.trunk);
  g.box(0.6, 0, 0.62, 0.9, 0.25, 0.9, C.trunk); g.box(0.73, 0.25, 0.7, 0.77, 0.6, 0.74, C.woodD); g.box(0.65, 0.52, 0.68, 0.8, 0.62, 0.78, C.steelD);
  return g.model();
})();
BM.mine = (() => {
  const g = new Geo();
  g.box(-0.75, 0, -0.75, 0.15, 0.85, 0.2, C.stoneD); g.gable(-0.85, 0.25, -0.85, 0.3, 0.82, 1.25, B1, C.stoneD);
  g.box(-0.42, 0, 0.18, -0.12, 0.5, 0.24, C.ink);
  g.ico(0.5, 0.25, -0.4, 0.4, 0.3, 0.35, C.rock, 0.3, R0, 0.1); g.ico(0.55, 0.46, -0.45, 0.08, 0.07, 0.08, C.goldGlow, 0, R0, 0);
  g.box(0.25, 0.16, 0.35, 0.8, 0.45, 0.75, C.woodD); for (const x of [0.32, 0.72]) for (const z of [0.38, 0.72]) g.cylX(0.12, z, x - 0.04, x + 0.04, 0.1, 6, C.ink);
  g.ico(0.52, 0.5, 0.55, 0.2, 0.1, 0.15, C.rock2, 0.3, R0);
  return g.model();
})();
BM.barracks = (() => {
  const g = new Geo();
  g.box(-1.25, 0, -0.95, 1.25, 1.05, 0.55, C.wallC);
  g.gable(-1.35, 1.35, -1.1, 0.7, 1.02, 1.75, B1, C.wallC);
  g.box(-0.3, 0, 0.54, 0.3, 0.75, 0.6, C.woodD); g.cylZ(0, 0.75, 0.54, 0.6, 0.3, 0.3, 8, C.woodD);
  for (const x of [-0.85, 0.85]) g.box(x - 0.14, 0.5, 0.54, x + 0.14, 0.78, 0.58, C.ink);
  for (const x of [-1.15, 1.15]) { g.box(x - 0.03, 0, 1.0, x + 0.03, 1.5, 1.06, C.woodD); g.box(x, 0.95, 1.0, x + (x < 0 ? 0.42 : -0.42), 1.4, 1.03, B2); }
  // a straw dummy
  g.box(0.48, 0, 1.0, 0.54, 0.7, 1.06, C.woodD); g.ico(0.51, 0.6, 1.03, 0.16, 0.18, 0.14, C.straw, 0, R0); g.ico(0.51, 0.86, 1.03, 0.11, 0.11, 0.11, C.straw, 0, R0);
  return g.model();
})();
BM.range = (() => {
  const g = new Geo();
  g.box(-1.25, 0, -1.2, 0.2, 1.0, 0.1, C.wallC); g.gable(-1.35, 0.3, -1.35, 0.25, 0.98, 1.55, B1, C.wallC);
  g.box(-0.75, 0, 0.09, -0.45, 0.65, 0.14, C.woodD);
  for (const [x, z] of [[0.85, -0.6], [0.85, 0.5]]) {
    g.box(x - 0.04, 0, z - 0.04, x + 0.04, 0.55, z + 0.04, C.woodD);
    g.cylZ(x, 0.75, z - 0.04, z, 0.3, 0.3, 10, C.white); g.cylZ(x, 0.75, z, z + 0.02, 0.2, 0.2, 10, C.red); g.cylZ(x, 0.75, z + 0.02, z + 0.04, 0.09, 0.09, 8, C.white);
  }
  g.box(-0.9, 0, 0.6, 0.1, 0.12, 1.2, C.hay); g.box(-0.6, 0.12, 0.7, -0.2, 0.24, 1.05, C.hay);
  return g.model();
})();
function towerGeo(g, lv = 1) {
  const h = 1.55 + lv * 0.2;
  g.cyl(0, 0, 0, h, 0.42, 0.36, 9, C.wallC); g.cyl(0, 0, h * 0.45, h * 0.45 + 0.08, 0.41, 0.41, 9, C.stoneD);
  g.box(-0.47, h, -0.47, 0.47, h + 0.11, 0.47, C.wood);
  for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.4]) g.box(x - 0.05, h + 0.11, z - 0.05, x + 0.05, h + 0.58, z + 0.05, C.woodD);
  g.cyl(0, 0, h + 0.56, h + 1.22, 0.66, 0, 8, B1, Math.PI / 8);
  g.box(-0.03, h + 1.15, -0.03, 0.03, h + 1.55, 0.03, C.woodD); g.tri([0, h + 1.55, 0], [0, h + 1.35, 0], [0.32, h + 1.45, 0], B2); g.tri([0, h + 1.55, 0], [0.32, h + 1.45, 0], [0, h + 1.35, 0], B2);
  g.box(-0.1, 0.7, 0.34, 0.1, 0.95, 0.42, C.ink);
}
BM.tower = (() => { const g = new Geo(); towerGeo(g, 1); return g.model(); })();
BM.wall = (() => {
  const g = new Geo();
  g.box(-0.5, 0, -0.38, 0.5, 0.9, 0.38, C.wallC); g.box(-0.52, 0.86, -0.42, 0.52, 0.96, 0.42, C.stoneD);
  for (const x of [-0.32, 0.12]) for (const z of [-0.3, 0.3]) g.box(x, 0.96, z - 0.08, x + 0.2, 1.16, z + 0.08, C.wallC);
  return g.model();
})();
// walls turn to meet their neighbours: a post for corners, drawn on top
BM.post = (() => { const g = new Geo(); g.box(-0.42, 0, -0.42, 0.42, 1.0, 0.42, C.wallC); g.box(-0.46, 0.96, -0.46, 0.46, 1.08, 0.46, C.stoneD); g.cyl(0, 0, 1.08, 1.3, 0.2, 0.0, 4, B1, Math.PI / 4); return g.model(); })();
BM.gate = (() => {
  const g = new Geo();
  for (const x of [-0.5, 0.36]) g.box(x, 0, -0.42, x + 0.14, 1.25, 0.42, C.wallC);
  g.box(-0.5, 1.0, -0.42, 0.5, 1.3, 0.42, C.wallC); g.box(-0.52, 1.28, -0.45, 0.52, 1.38, 0.45, C.stoneD);
  for (let k = 0; k < 4; k++) g.box(-0.36 + k * 0.18, 0, -0.05, -0.2 + k * 0.18, 0.96, 0.05, k % 2 ? C.wood : C.woodD);
  g.box(-0.36, 0.3, -0.07, 0.36, 0.38, 0.07, C.steelD); g.box(-0.36, 0.7, -0.07, 0.36, 0.78, 0.07, C.steelD);
  g.box(-0.12, 1.08, 0.42, 0.12, 1.24, 0.46, B1);
  return g.model();
})();
BM.smith = (() => {
  const g = new Geo();
  g.box(-0.8, 0, -0.75, 0.3, 0.85, 0.35, C.stoneD); g.gable(-0.9, 0.4, -0.88, 0.48, 0.82, 1.3, B1, C.stoneD);
  g.box(-0.6, 0.9, -0.6, -0.3, 1.7, -0.3, C.stone); g.box(-0.62, 1.7, -0.62, -0.28, 1.78, -0.28, C.stoneD);
  g.box(-0.56, 0, 0.34, -0.1, 0.42, 0.4, C.fire);
  g.box(0.45, 0, 0.3, 0.8, 0.32, 0.55, C.woodD); g.box(0.4, 0.32, 0.32, 0.85, 0.45, 0.53, C.ink); g.box(0.82, 0.36, 0.36, 0.95, 0.43, 0.5, C.ink);
  g.cyl(0.55, -0.4, 0, 0.42, 0.2, 0.2, 8, C.woodD); g.cyl(0.55, -0.4, 0.42, 0.45, 0.2, 0.2, 8, [0.5, 0.75, 0.9]);
  return g.model();
})();
BM.stable = (() => {
  const g = new Geo();
  g.box(-1.2, 0, -1.0, 1.2, 1.0, 0.5, [0.92, 0.5, 0.46]); g.gable(-1.3, 1.3, -1.15, 0.65, 0.98, 1.8, B1, [0.98, 0.9, 0.82]);
  g.box(-0.45, 0, 0.49, 0.45, 0.8, 0.55, C.wallC); g.box(-0.4, 0.05, 0.53, 0.4, 0.75, 0.57, [0.82, 0.42, 0.4]);
  g.quad([-0.4, 0.05, 0.575], [0.4, 0.75, 0.575], [0.36, 0.75, 0.575], [-0.44, 0.05, 0.575], C.wallC);
  for (let k = 0; k < 5; k++) g.box(-1.2 + k * 0.6, 0, 1.05, -1.14 + k * 0.6, 0.5, 1.11, C.wood);
  g.box(-1.2, 0.35, 1.06, 1.2, 0.42, 1.1, C.wood);
  g.box(0.6, 0, 0.62, 1.05, 0.3, 0.95, C.hay); g.box(0.68, 0.3, 0.7, 0.98, 0.5, 0.9, C.hay);
  return g.model();
})();
BM.workshop = (() => {
  const g = new Geo();
  g.box(-1.25, 0, -1.1, 0.9, 1.15, 0.45, C.wood); g.gable(-1.35, 1.0, -1.25, 0.6, 1.12, 1.9, B1, C.woodD);
  g.box(-0.5, 0, 0.44, 0.4, 0.9, 0.5, C.ink);
  g.cylZ(1.05, 0.7, -0.35, -0.25, 0.55, 0.55, 10, C.woodD); g.cylZ(1.05, 0.7, -0.25, -0.2, 0.18, 0.18, 6, C.steelD);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.box(1.05 + Math.cos(a) * 0.55 - 0.05, 0.7 + Math.sin(a) * 0.55 - 0.05, -0.36, 1.05 + Math.cos(a) * 0.55 + 0.05, 0.7 + Math.sin(a) * 0.55 + 0.05, -0.2, C.woodD); }
  g.box(-1.0, 0, 0.7, -0.3, 0.2, 1.15, C.trunk); g.cylX(0.3, 0.9, -1.0, -0.3, 0.1, 6, C.trunk);
  return g.model();
})();
BM.outpost = (() => {
  const g = new Geo();
  for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; g.cyl(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0, 0.55 + (k % 2) * 0.1, 0.08, 0.02, 5, C.wood); }
  g.cyl(0, 0, 0, 0.95, 0.6, 0.0, 6, B1); g.box(-0.12, 0, 0.42, 0.12, 0.4, 0.5, C.ink);
  g.box(0.5, 0, -0.5, 0.54, 1.8, -0.46, C.woodD); g.tri([0.52, 1.8, -0.48], [0.52, 1.45, -0.48], [1.05, 1.62, -0.48], B2); g.tri([0.52, 1.8, -0.48], [1.05, 1.62, -0.48], [0.52, 1.45, -0.48], B2);
  return g.model();
})();
BM.camp = (() => {
  const g = new Geo(), R = rng(31);
  for (let k = 0; k < 20; k++) { const a = k / 20 * TAU; g.cyl(Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0, 0.7 + R() * 0.25, 0.09, 0.0, 5, C.woodD); }
  for (const [x, z, s] of [[-0.55, -0.4, 1], [0.6, -0.5, 0.85], [0.05, 0.55, 0.75]]) {
    g.cyl(x, z, 0, 1.15 * s, 0.6 * s, 0.0, 6, C.tent, R()); g.cyl(x, z, 0, 0.45 * s, 0.62 * s, 0.5 * s, 6, C.tent2, R());
    g.box(x - 0.1 * s, 0, z + 0.5 * s, x + 0.1 * s, 0.35 * s, z + 0.56 * s, C.ink);
  }
  g.cyl(0.65, 0.55, 0, 0.12, 0.25, 0.25, 7, C.rock2); g.cyl(0.65, 0.55, 0.1, 0.55, 0.16, 0, 5, C.fire);
  g.box(-1.0, 0, 0.75, -0.95, 2.0, 0.8, C.woodD); g.tri([-0.97, 2.0, 0.78], [-0.97, 1.55, 0.78], [-0.3, 1.78, 0.78], C.red); g.tri([-0.97, 2.0, 0.78], [-0.3, 1.78, 0.78], [-0.97, 1.55, 0.78], C.red);
  g.ico(-0.97, 2.05, 0.78, 0.09, 0.09, 0.09, C.horn, 0, R);
  return g.model();
})();
/** Poles around a building that is going up. */
BM.scaffold = [1, 2, 3].map(s => {
  const g = new Geo(), h = s === 1 ? 1.4 : 1.2 + s * 0.2, e = s / 2 - 0.05;
  for (const x of [-e, e]) for (const z of [-e, e]) g.box(x - 0.04, 0, z - 0.04, x + 0.04, h, z + 0.04, C.wood);
  for (const y of [0.45, 0.9]) for (const sd of [-e, e]) { g.box(-e, y, sd - 0.03, e, y + 0.06, sd + 0.03, C.woodD); g.box(sd - 0.03, y, -e, sd + 0.03, y + 0.06, e, C.woodD); }
  return g.model();
});

// ---------- scenery: resource nodes baked into chunk meshes ----------
export const PROP = {
  tree: [0, 1, 2].map(k => {
    const g = new Geo(), R = rng(40 + k);
    if (k === 2) { g.cyl(0, 0, 0, 0.35, 0.1, 0.08, 6, C.trunk); g.cyl(0, 0, 0.28, 0.85, 0.48, 0, 7, C.pine, R()); g.cyl(0, 0, 0.6, 1.15, 0.38, 0, 7, C.pine2, R()); g.cyl(0, 0, 0.9, 1.4, 0.26, 0, 7, C.pine, R()); return g; }
    g.cyl(0, 0, 0, 0.55, 0.11, 0.08, 6, C.trunk);
    g.ico(0, 0.92, 0, 0.5, 0.45, 0.5, k ? C.leaf2 : C.leaf, 0.25, R); g.ico(0.15, 1.2, -0.08, 0.3, 0.28, 0.3, k ? C.leaf : C.leaf2, 0.25, R);
    return g;
  }),
  stone: (() => { const g = new Geo(), R = rng(50); g.ico(0, 0.18, 0, 0.42, 0.34, 0.38, C.rock, 0.35, R, 0.1); g.ico(0.25, 0.1, 0.22, 0.2, 0.16, 0.18, C.rock2, 0.3, R); g.ico(-0.22, 0.08, 0.2, 0.14, 0.12, 0.14, C.rock, 0.3, R); return g; })(),
  gold: (() => { const g = new Geo(), R = rng(51); g.ico(0, 0.16, 0, 0.4, 0.3, 0.36, C.rock2, 0.35, R, 0.1);
    for (let k = 0; k < 4; k++) { const a = k * 1.7; g.ico(Math.cos(a) * 0.22, 0.32 + (k % 2) * 0.06, Math.sin(a) * 0.2, 0.1, 0.09, 0.1, C.goldGlow, 0.3, R, 0); } return g; })(),
  berry: (() => { const g = new Geo(), R = rng(52); g.ico(0, 0.28, 0, 0.42, 0.32, 0.42, C.berry, 0.2, R, 0.1);
    for (let k = 0; k < 7; k++) { const a = k * 2.3; g.ico(Math.cos(a) * 0.3, 0.36 + (k % 3) * 0.08, Math.sin(a) * 0.3, 0.06, 0.06, 0.06, C.berryR, 0, R, 0); } return g; })(),
};

// ---------- terrain tiles ----------
const tileShape = (() => {
  const v = [], T = 0.47, B = 0.5, Y1 = -0.05, Y2 = -0.7;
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
export function tileVAO(instBuf) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, tileShape.buf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  for (let a = 0; a < 2; a++) { gl.enableVertexAttribArray(2 + a); gl.vertexAttribPointer(2 + a, 4, gl.FLOAT, false, 32, a * 16); gl.vertexAttribDivisor(2 + a, 1); }
  gl.bindVertexArray(null);
  return vao;
}

// ---------- decals ----------
export const MAXD = 6000;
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
/** kind: 0 soft disc, 1 ring (param = thickness), 2 shadow, 3 dot, 4 sparkle, 5 billboard disc, 6 bar (param = fill, h = height ratio), 7 square, 8 square outline */
export function decal(x, y, z, size, r, g, b, a, kind, param = 0, h = 0.2) {
  if (dec.n >= MAXD) return;
  const d = dec.data, o = dec.n++ * 12;
  d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a; d[o + 8] = kind; d[o + 9] = param; d[o + 10] = h; d[o + 11] = 0;
}
