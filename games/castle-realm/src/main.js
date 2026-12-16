// Castle Realm: drawing, the screen around the game, input, saving and the main loop. The rules live in sim.js.
import { clamp, damp, TAU } from './util.js';
import { RES, MAP, T, N, NODE_RES, UNITS, BUILDINGS, BUILD_MENU, ERAS, RESEARCH, canAfford } from './defs.js';
import * as S from './sim.js';
import { snapshot, cleanSave, seal, unseal, SLUG } from './save.js';
import { loadSave, writeSave, clearSave } from '../../shared/save.js';
import {
  gl, canvas, perspective, lookAt, mul4, camS, camU, camF, camEye, progMesh, progTile, progSky, progDec, Geo, freeMesh, put, drawModel, drawStatic,
  M, BM, PROP, C, TEAM_COLS, TILE_N, tileVAO, dec, decal, fogTex, uploadFog,
} from './gfx.js';
import { WORDS } from './words.js';
import { audio, sfx, setMuted, muted, suspendAudio } from './audio.js';

const $ = s => document.querySelector(s);
const mqRM = matchMedia('(prefers-reduced-motion: reduce)');
let RM = mqRM.matches;
mqRM.addEventListener?.('change', e => { RM = e.matches; });
const COARSE = matchMedia('(pointer: coarse)').matches;
if (COARSE) document.body.classList.add('touch');
const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
let record = () => null;
let state = 'title';          // title | play | paused | over
let honest = true;            // false once a dev lever is used or the save was edited: such a game is not put on the scoreboard
let G = null;

// ---------- words ----------
function initialLang() {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'zh' || asked === 'en') return asked;
  try { const s = localStorage.getItem('site-lang'); if (s === 'zh' || s === 'en') return s; } catch { }
  try { const l = window.parent !== window && window.parent.document.documentElement.lang; if (l) return /^zh/i.test(l) ? 'zh' : 'en'; } catch { }
  return /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
}
let lang = initialLang();
const tr = (k, v = {}) => String(WORDS[lang][k] ?? WORDS.en[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
const fmtNum = n => Math.floor(n).toLocaleString('en-US');
const fmtT = s => { s = Math.max(0, Math.ceil(s)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
function applyLang() {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  for (const e of document.querySelectorAll('[data-i]')) e.innerHTML = tr(e.dataset.i);
  for (const b of document.querySelectorAll('.langbtn')) b.textContent = lang === 'zh' ? 'EN' : '中';
  fillTitle(); panelKey = ''; goalKey = ''; hudKey = '';
  if (state === 'over') fillDone();
}
function toggleLang() { lang = lang === 'zh' ? 'en' : 'zh'; try { localStorage.setItem('site-lang', lang); } catch { } applyLang(); }

// ---------- icons (our own small drawings) ----------
const svg = (body, vb = '0 0 20 20') => `<svg viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const ICON = {
  food: svg('<ellipse cx="10" cy="12" rx="6.5" ry="5.5" fill="#ffcf5a"/><circle cx="7" cy="8" r="2.2" fill="#ff5b7a"/><circle cx="11" cy="7" r="2.2" fill="#ff5b7a"/><path d="M9 4c1-2 3-2 4-1" stroke="#5bb57a" stroke-width="1.6" fill="none"/>'),
  wood: svg('<rect x="2" y="7" width="15" height="7" rx="3.5" fill="#a5694f"/><ellipse cx="16" cy="10.5" rx="2.6" ry="3.5" fill="#e3ad7f"/><circle cx="16" cy="10.5" r="1.2" fill="#a5694f"/>'),
  stone: svg('<path d="M3 14c0-5 3-8 7-8s7 3 7 7c0 2-2 3-7 3s-7-.5-7-2z" fill="#bdb7cf"/><path d="M6 10c1-2 3-3 5-3" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round"/>'),
  gold: svg('<path d="M3 15l3-7h8l3 7z" fill="#ffc53d"/><path d="M6 8l2-3h4l2 3z" fill="#ffe08a"/><path d="M7 11h6" stroke="#fff6c8" stroke-width="1.2"/>'),
  pop: svg('<circle cx="10" cy="6.5" r="3.4" fill="#ffd9b8"/><path d="M3.5 17c0-4 3-6.5 6.5-6.5s6.5 2.5 6.5 6.5z" fill="#6b9cff"/>'),
  score: svg('<path d="M10 2l2.3 4.9 5.2.6-3.9 3.6 1.1 5.2L10 13.7l-4.7 2.6 1.1-5.2L2.5 7.5l5.2-.6z" fill="#ffbf3c"/>'),
  wave: svg('<path d="M3 16V5l7-2 7 2v11" fill="#ff8aa0"/><path d="M6 9h8M6 12h8" stroke="#fff" stroke-width="1.5"/><circle cx="10" cy="6" r="1.5" fill="#fff"/>'),
  crown: svg('<path d="M3 15l-1-9 4.5 3L10 4l3.5 5L18 6l-1 9z" fill="#ffbf3c"/><rect x="3" y="15" width="14" height="2.5" rx="1" fill="#e8a020"/>'),
};
const BICON = {
  hall: '<path d="M3 17V7l2-1 2 1v3h6V7l2-1 2 1v10z" fill="#f6efe2" stroke="#3f3a5c" stroke-width="1"/><path d="M2.5 7.5L5 3l2.5 4.5M12.5 7.5L15 3l2.5 4.5" fill="#6b9cff"/><rect x="8.5" y="12" width="3" height="5" rx="1.5" fill="#3f3a5c"/>',
  house: '<rect x="4" y="9" width="12" height="8" fill="#f6efe2" stroke="#3f3a5c" stroke-width="1"/><path d="M2.5 10L10 3l7.5 7z" fill="#6b9cff"/><rect x="8.5" y="12" width="3" height="5" fill="#a5694f"/>',
  farm: '<rect x="2" y="8" width="16" height="9" rx="1" fill="#b98a6a"/><path d="M4 10v6M8 10v6M12 10v6M16 10v6" stroke="#9ed36a" stroke-width="2"/><circle cx="15" cy="5" r="2" fill="#ffcf5a"/>',
  lumber: '<path d="M3 9L10 4l7 5" fill="none" stroke="#6b9cff" stroke-width="2.5"/><rect x="4" y="11" width="12" height="3" rx="1.5" fill="#a5694f"/><rect x="5" y="14" width="10" height="3" rx="1.5" fill="#c98b62"/>',
  mine: '<path d="M2 17c1-6 4-9 8-9s7 3 8 9z" fill="#bdb7cf"/><path d="M7 17c0-3 1.5-4.5 3-4.5S13 14 13 17z" fill="#3f3a5c"/><circle cx="14" cy="10" r="1.5" fill="#ffc53d"/>',
  barracks: '<rect x="2" y="9" width="16" height="8" fill="#f6efe2" stroke="#3f3a5c" stroke-width="1"/><path d="M1.5 10L10 4l8.5 6z" fill="#6b9cff"/><path d="M8 17v-4h4v4" fill="#a5694f"/><path d="M15 2v7M15 2l3 1.5-3 1.5" stroke="#3f3a5c" stroke-width="1" fill="#ff6b7a"/>',
  range: '<circle cx="10" cy="10" r="7" fill="#fff" stroke="#3f3a5c" stroke-width="1"/><circle cx="10" cy="10" r="4.5" fill="#ff6b7a"/><circle cx="10" cy="10" r="2" fill="#fff"/><path d="M3 17L10 10" stroke="#a5694f" stroke-width="1.6"/>',
  tower: '<rect x="6.5" y="7" width="7" height="10" fill="#f6efe2" stroke="#3f3a5c" stroke-width="1"/><path d="M5 7.5L10 2l5 5.5z" fill="#6b9cff"/><rect x="9" y="10" width="2" height="3" fill="#3f3a5c"/>',
  wall: '<rect x="2" y="8" width="16" height="9" fill="#f6efe2" stroke="#3f3a5c" stroke-width="1"/><path d="M2 8V5h3v3M8.5 8V5h3v3M15 8V5h3v3" fill="#f6efe2" stroke="#3f3a5c" stroke-width="1"/>',
  gate: '<rect x="2" y="5" width="16" height="12" fill="#f6efe2" stroke="#3f3a5c" stroke-width="1"/><rect x="6" y="8" width="8" height="9" rx="1" fill="#a5694f"/><path d="M8 8v9M12 8v9" stroke="#7a4f3a"/>',
  smith: '<path d="M3 11h11l3-2v2l-3 2v2H6v-2z" fill="#3f3a5c"/><rect x="7" y="15" width="6" height="2" fill="#3f3a5c"/><path d="M12 3l-3 4M11 2l3 2" stroke="#a5694f" stroke-width="1.6"/><circle cx="16" cy="5" r="1.4" fill="#ffb03a"/>',
  stable: '<path d="M4 17v-6c0-3 2-5 5-5h3l3-3 1 4-2 2v8h-3v-4H7v4z" fill="#f1e5d6" stroke="#3f3a5c" stroke-width="1"/><circle cx="14" cy="7" r=".8" fill="#3f3a5c"/>',
  workshop: '<circle cx="10" cy="10" r="6" fill="none" stroke="#a5694f" stroke-width="3" stroke-dasharray="3 2"/><circle cx="10" cy="10" r="2.4" fill="#3f3a5c"/>',
  outpost: '<path d="M4 17L10 8l6 9z" fill="#6b9cff"/><path d="M14 17V3l4 2-4 2" stroke="#3f3a5c" fill="#ff6b7a"/>',
  camp: '<path d="M3 17L8 7l5 10z" fill="#9c74d8"/><path d="M10 17l4-7 4 7z" fill="#c4a7f2"/><path d="M5 5V1l4 1.5L5 4" fill="#ff6b7a" stroke="#3f3a5c" stroke-width=".6"/>',
};
const UICON = {
  worker: '<circle cx="10" cy="11" r="5" fill="#ffd9b8"/><path d="M3 8h14l-3-4H6z" fill="#ffd36a"/><circle cx="8" cy="11" r=".9" fill="#3f3a5c"/><circle cx="12" cy="11" r=".9" fill="#3f3a5c"/>',
  soldier: '<circle cx="10" cy="11" r="5" fill="#ffd9b8"/><path d="M4.5 9L10 2l5.5 7z" fill="#dfe3f2" stroke="#3f3a5c" stroke-width=".8"/><circle cx="8" cy="12" r=".9" fill="#3f3a5c"/><circle cx="12" cy="12" r=".9" fill="#3f3a5c"/><path d="M17 3v15" stroke="#a5694f" stroke-width="1.4"/>',
  archer: '<circle cx="10" cy="11" r="5" fill="#ffd9b8"/><path d="M4 10L10 2l6 8z" fill="#5bb57a"/><circle cx="8" cy="12" r=".9" fill="#3f3a5c"/><circle cx="12" cy="12" r=".9" fill="#3f3a5c"/><path d="M2 4q5 7 0 14" stroke="#7a4f3a" stroke-width="1.4" fill="none"/>',
  knight: '<path d="M3 17v-5c0-3 2-5 5-5h4l3-3 1 4-2 2v7h-3v-3H6v3z" fill="#f1e5d6" stroke="#3f3a5c" stroke-width=".8"/><path d="M7 7V3h4v4" fill="#dfe3f2" stroke="#3f3a5c" stroke-width=".8"/>',
  catapult: '<rect x="3" y="11" width="14" height="3" fill="#a5694f"/><circle cx="5" cy="15.5" r="2" fill="#7a4f3a"/><circle cx="15" cy="15.5" r="2" fill="#7a4f3a"/><path d="M6 11L15 3" stroke="#7a4f3a" stroke-width="1.6"/><circle cx="15.5" cy="3" r="2" fill="#bdb7cf"/>',
  grunt: '<circle cx="10" cy="11" r="6.5" fill="#c29af2"/><circle cx="8" cy="10" r="1.2" fill="#fff"/><circle cx="12" cy="10" r="1.2" fill="#fff"/><path d="M6 5l-1-3M14 5l1-3" stroke="#fff1d6" stroke-width="1.6"/>',
};
UICON.slinger = UICON.bat = UICON.brute = UICON.ram = UICON.chief = UICON.grunt;
const icon = (body) => svg(body);
const costChips = cost => Object.entries(cost).map(([r, n]) => `<span class="chip${(G?.res[r] ?? 0) >= n ? '' : ' short'}">${ICON[r]}${n}</span>`).join('');

// ---------- camera ----------
const cam = { x: MAP / 2, z: MAP / 2 + 1, d: 26, tx: MAP / 2, tz: MAP / 2 + 1, td: 26, pitch: 0.93, fov: 0.62 };
const VP = new Float32Array(16), PROJ = new Float32Array(16), VIEW = new Float32Array(16);
const SUN = (() => { const v = [0.42, 0.85, 0.32], l = Math.hypot(...v); return v.map(c => c / l); })();
let dpr = Math.min(devicePixelRatio || 1, 1.75), W = 0, H = 0;
function resize() {
  const w = Math.max(1, Math.round(innerWidth * dpr)), h = Math.max(1, Math.round(innerHeight * dpr));
  if (w !== W || h !== H) { W = canvas.width = w; H = canvas.height = h; }
}
const zoomMin = () => (innerWidth < innerHeight ? 14 : 9), zoomMax = () => (innerWidth < innerHeight ? 80 : 62);
/** A starting distance that shows about the same width of land on any screen. */
const homeZoom = () => clamp(26 * Math.max(1, 1.1 * innerHeight / innerWidth / 1.25), 22, 42);
function panBy(dx, dz) { cam.tx = clamp(cam.tx + dx, 4, MAP - 4); cam.tz = clamp(cam.tz + dz, 6, MAP + 2); }
function lookAtPoint(x, z) { cam.tx = clamp(x, 4, MAP - 4); cam.tz = clamp(z + 1, 6, MAP + 2); }
function zoomBy(f) { cam.td = clamp(cam.td * f, zoomMin(), zoomMax()); }
function setupCamera() {
  camEye[0] = cam.x; camEye[1] = Math.sin(cam.pitch) * cam.d; camEye[2] = cam.z + Math.cos(cam.pitch) * cam.d;
  perspective(PROJ, cam.fov, W / H, 0.5, 220); lookAt(VIEW, camEye, [cam.x, 0, cam.z]); mul4(VP, PROJ, VIEW);
}
/** World point to CSS pixels: [x, y, pixels per world unit, in front]. */
function toScreen(x, y, z) {
  const w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
  const sx = (VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / w, sy = (VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / w;
  return [(sx * 0.5 + 0.5) * innerWidth, (0.5 - sy * 0.5) * innerHeight, PROJ[5] * innerHeight * 0.5 / w, w > 0];
}
function rayDir(px, py) {
  const nx = px / innerWidth * 2 - 1, ny = 1 - py / innerHeight * 2, tanY = Math.tan(cam.fov / 2), tanX = tanY * innerWidth / innerHeight;
  return [camF[0] + nx * tanX * camS[0] + ny * tanY * camU[0], camF[1] + nx * tanX * camS[1] + ny * tanY * camU[1], camF[2] + nx * tanX * camS[2] + ny * tanY * camU[2]];
}
function toGround(px, py, h = 0) {
  const [dx, dy, dz] = rayDir(px, py);
  if (dy > -1e-4) return null;
  const t = (h - camEye[1]) / dy; return [camEye[0] + dx * t, camEye[2] + dz * t];
}
const cellOfPt = (x, z) => (x < 0 || z < 0 || x >= MAP || z >= MAP) ? -1 : Math.floor(z) * MAP + Math.floor(x);

// ---------- terrain on the GPU ----------
const CH = 16, NCH = MAP / CH;
const TOP = { [T.GRASS]: [0.70, 0.86, 0.55], [T.MEADOW]: [0.62, 0.82, 0.52], [T.SAND]: [0.98, 0.88, 0.66], [T.WATER]: [0.47, 0.78, 0.92], [T.DIRT]: [0.86, 0.74, 0.56], [T.FLOWER]: [0.68, 0.86, 0.56] };
let chunks = [];   // [{ vao, buf, props, dirty }]
function buildTerrain() {
  for (const c of chunks) { gl.deleteBuffer(c.buf); gl.deleteVertexArray(c.vao); freeMesh(c.props); }
  chunks = [];
  const m = G.map;
  for (let cj = 0; cj < NCH; cj++) for (let ci = 0; ci < NCH; ci++) {
    const data = new Float32Array(CH * CH * 8);
    let o = 0;
    for (let j = cj * CH; j < (cj + 1) * CH; j++) for (let i = ci * CH; i < (ci + 1) * CH; i++) {
      const c = j * MAP + i, k = m.ter[c], h = ((i * 73856093 ^ j * 19349663) >>> 0) % 1000 / 1000;
      const top = TOP[k], tint = 0.96 + h * 0.08;
      data[o++] = i + 0.5; data[o++] = j + 0.5; data[o++] = k === T.WATER ? -0.3 : k === T.SAND ? -0.02 : (h - 0.5) * 0.05; data[o++] = k;
      data[o++] = top[0] * tint; data[o++] = top[1] * tint; data[o++] = top[2] * tint; data[o++] = h;
    }
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    chunks.push({ vao: tileVAO(buf), buf, props: null, dirty: true, ci, cj });
  }
}
function buildProps(ch) {
  const g = new Geo(), m = G.map;
  for (let j = ch.cj * CH; j < (ch.cj + 1) * CH; j++) for (let i = ch.ci * CH; i < (ch.ci + 1) * CH; i++) {
    const c = j * MAP + i, r = m.res[c];
    if (!r) continue;
    const h = ((i * 2654435761 ^ j * 40503) >>> 0) % 997 / 997, yaw = h * TAU, jx = (h - 0.5) * 0.25, jz = (((h * 7.3) % 1) - 0.5) * 0.25;
    if (r === N.TREE) g.append(PROP.tree[(h * 3) | 0], i + 0.5 + jx, 0, j + 0.5 + jz, yaw, 0.9 + h * 0.35);
    else if (r === N.STONE) g.append(PROP.stone, i + 0.5, 0, j + 0.5, yaw, 0.9 + h * 0.2);
    else if (r === N.GOLD) g.append(PROP.gold, i + 0.5, 0, j + 0.5, yaw, 0.9 + h * 0.2);
    else if (r === N.BERRY) g.append(PROP.berry, i + 0.5, 0, j + 0.5, yaw, 0.85 + h * 0.2);
  }
  ch.props = g.mesh(ch.props); ch.dirty = false;
}
function markNode(c) { const ch = chunks[Math.floor(((c / MAP) | 0) / CH) * NCH + Math.floor((c % MAP) / CH)]; if (ch) ch.dirty = true; miniDirty = true; }

// ---------- what is in view ----------
let view = { x0: 0, x1: MAP, z0: 0, z1: MAP };
function updateView() {
  const pts = [[0, 0], [innerWidth, 0], [0, innerHeight], [innerWidth, innerHeight]].map(([x, y]) => toGround(x, y) || toGround(x, Math.max(y, innerHeight * 0.3)) || [cam.x, cam.z - 60]);
  view = { x0: Math.min(...pts.map(p => p[0])) - 2, x1: Math.max(...pts.map(p => p[0])) + 2, z0: Math.min(...pts.map(p => p[1])) - 3, z1: Math.max(...pts.map(p => p[1])) + 2 };
}
const inView = (x, z, m = 0) => x > view.x0 - m && x < view.x1 + m && z > view.z0 - m && z < view.z1 + m;

// ---------- effects ----------
const fx = [];   // { k, x, y, z, t, life, r, col }
function addFx(k, x, z, life, extra = {}) { if (fx.length < 400) fx.push({ k, x, y: extra.y ?? 0.05, z, t: 0, life, ...extra }); }
const floats = [];   // floating numbers
const floatLayer = () => $('#floats');
function addFloat(x, z, text, cls) {
  if (floats.length > 14 || !inView(x, z)) return;
  const el = document.createElement('span'); el.className = 'float ' + cls; el.textContent = text; floatLayer().appendChild(el);
  floats.push({ el, x, z, t: 0 });
}

// ---------- drawing ----------
let fogT = 0;
const TEAM_MAIN = new Float32Array(TEAM_COLS.main.flat()), TEAM_DARK = new Float32Array(TEAM_COLS.dark.flat());
const sel = () => G.units.filter(u => u.sel && !u.dead);
let selB = 0;                 // id of the selected building (ours or theirs), or a node cell as -(c + 1)
function render(dt, now) {
  resize(); gl.viewport(0, 0, W, H);
  setupCamera(); updateView();
  gl.clearColor(0.9, 0.85, 0.92, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST); gl.useProgram(progSky.p); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true);
  if (!G) return;
  const time = G.time;
  if ((fogT -= dt) <= 0) { fogT = 0.1; uploadFog(G.explored, G.vis); }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fogTex);
  // tiles
  gl.useProgram(progTile.p);
  gl.uniformMatrix4fv(progTile.u.uVP, false, VP); gl.uniform1f(progTile.u.uTime, now); gl.uniform3fv(progTile.u.uSun, SUN); gl.uniform1i(progTile.u.uFog, 0);
  const ci0 = clamp(Math.floor(view.x0 / CH), 0, NCH - 1), ci1 = clamp(Math.floor(view.x1 / CH), 0, NCH - 1);
  const cj0 = clamp(Math.floor(view.z0 / CH), 0, NCH - 1), cj1 = clamp(Math.floor(view.z1 / CH), 0, NCH - 1);
  let built = 0;
  for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) { const ch = chunks[cj * NCH + ci]; gl.bindVertexArray(ch.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, TILE_N, CH * CH); }
  // meshes
  gl.useProgram(progMesh.p);
  gl.uniformMatrix4fv(progMesh.u.uVP, false, VP); gl.uniform3fv(progMesh.u.uSun, SUN); gl.uniform1f(progMesh.u.uTime, now); gl.uniform1i(progMesh.u.uFog, 0);
  gl.uniform3fv(progMesh.u.uTeam, TEAM_MAIN); gl.uniform3fv(progMesh.u.uTeam2, TEAM_DARK); gl.uniform1f(progMesh.u.uAlpha, 1); gl.uniform4f(progMesh.u.uGhost, 0, 0, 0, 0);
  for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) {
    const ch = chunks[cj * NCH + ci];
    if (ch.dirty && built < 6) { buildProps(ch); built++; }
    drawStatic(ch.props);
  }
  dec.n = 0;
  // buildings
  for (const b of G.buildings) {
    if (!inView(b.x, b.z, 3)) continue;
    const c = Math.floor(b.z) * MAP + Math.floor(b.x);
    if (b.side === 1 && !G.explored[c]) continue;
    const flash = Math.max(0, 1 - (time - b.hitT) / 0.15) * 0.6, team = b.side;
    let model = BM[b.kind];
    if (b.kind === 'hall') model = BM.hall[Math.min(G.era, 3) - 1];
    if (b.kind === 'wall') {
      const { yaw, post } = wallShape(b);
      put(post ? BM.post : BM.wall, b.x, 0, b.z, yaw, 1, b.done ? 1 : 0.3 + b.prog * 0.7, flash, team);
    } else if (b.kind === 'gate') put(BM.gate, b.x, 0, b.z, wallShape(b).yaw, 1, b.done ? 1 : 0.3 + b.prog * 0.7, flash, team);
    else {
      const sc = b.kind === 'tower' ? 0.95 : 1;
      put(model, b.x, 0, b.z, 0, sc, b.done ? 1 : 0.18 + b.prog * 0.82, flash, team);
      if (!b.done) put(BM.scaffold[b.s - 1], b.x, 0, b.z, 0, 1, 1, 0, team);
    }
    decal(b.x, 0.03, b.z, b.s * 0.75, 0.25, 0.2, 0.3, 0.22, 2);
    const isSel = selB === b.id;
    if (isSel) decal(b.x, 0.06, b.z, b.s / 2 + 0.18, ...(b.side ? [1, 0.42, 0.48] : [0.45, 0.95, 0.6]), 0.95, 8);
    const hurtB = b.hp < b.max - 0.5;
    if (!b.done) decal(b.x, (b.kind === 'wall' ? 1.4 : 1.2 + b.s * 0.5), b.z, b.s * 0.32 + 0.25, 1, 0.78, 0.3, 0.95, 6, b.prog, 0.14);
    else if (hurtB || isSel) decal(b.x, BUILD_H[b.kind] + 0.35, b.z, b.s * 0.32 + 0.25, ...(b.side ? [1, 0.45, 0.55] : [0.4, 0.9, 0.55]), 0.95, 6, b.hp / b.max, 0.14);
    if (b.queue.length && b.done && b.side === 0) decal(b.x, BUILD_H[b.kind] + 0.62, b.z, b.s * 0.32 + 0.25, 0.55, 0.75, 1, 0.9, 6, b.qT / UNITS[b.queue[0]].time, 0.1);
    if (isSel && b.rally) { put(M.flag, b.rally[0], 0, b.rally[1], 0, 1, 1, 0, 0); decal(b.rally[0], 0.05, b.rally[1], 0.4, 0.45, 0.95, 0.6, 0.8, 1, 0.2); }
  }
  for (const k in BM) { const m = BM[k]; if (Array.isArray(m)) m.forEach(drawModel); else drawModel(m); }
  // units
  for (const u of G.units) {
    if (u.dead || !inView(u.x, u.z, 1)) continue;
    const d = UNITS[u.kind], c = Math.floor(u.z) * MAP + Math.floor(u.x);
    if (u.side === 1 && !G.vis[c]) continue;
    const hop = u.moving && !RM ? Math.abs(Math.sin(u.walk)) * 0.1 : 0;
    const at = time - u.atkT, lunge = at < 0.3 ? Math.sin(at / 0.3 * Math.PI) * 0.18 : 0;
    const fly = d.fly ? 1.2 + Math.sin(now * 3 + u.id) * 0.15 : 0;
    const x = u.x + Math.sin(u.yaw) * lunge, z = u.z + Math.cos(u.yaw) * lunge, y = hop + fly;
    const flash = Math.max(0, 1 - (time - u.hitT) / 0.15) * 0.8;
    const sq = u.wind > 0 ? 1 - 0.15 * Math.sin((0.65 - u.wind) / 0.65 * Math.PI) : 1 + (u.moving && !RM ? Math.sin(u.walk * 2) * 0.03 : 0);
    put(M[u.kind], x, y, z, u.yaw, UNIT_SCALE, sq, flash, u.side);
    if (u.carry && u.carry.n > 0) put(M.carry[u.carry.r], x - Math.sin(u.yaw) * 0.32, y + 0.55, z - Math.cos(u.yaw) * 0.32, u.yaw + Math.PI / 2, 1, 1, 0, 0);
    decal(u.x, 0.04, u.z, d.r * 1.6, 0.25, 0.2, 0.3, d.fly ? 0.16 : 0.3, 2);
    if (u.sel) decal(u.x, 0.06, u.z, d.r + 0.2, ...(u.side ? [1, 0.42, 0.48] : [0.45, 0.95, 0.6]), 0.95, 1, 0.16);
    if (u.hp < u.max - 0.5 || u.sel) decal(u.x, (d.fly ? 2.3 : 1.35) + (u.kind === 'knight' || u.kind === 'brute' || u.kind === 'chief' ? 0.55 : 0), u.z, 0.32, ...(u.side ? [1, 0.45, 0.55] : [0.4, 0.9, 0.55]), 0.95, 6, u.hp / u.max, 0.16);
    if (u.wind > 0) decal(u.windX, 0.07, u.windZ, d.splash + 0.3, 1, 0.3, 0.36, 0.25 + 0.35 * (1 - u.wind / 0.65), 0);
  }
  for (const k of ['worker', 'soldier', 'archer', 'knight', 'catapult', 'grunt', 'slinger', 'bat', 'brute', 'ram', 'chief']) drawModel(M[k]);
  for (const k in M.carry) drawModel(M.carry[k]);
  drawModel(M.flag);
  // projectiles
  for (const p of G.proj) {
    if (!inView(p.x, p.z) || (p.side === 1 && !G.vis[cellOfPt(p.x, p.z)])) continue;
    const yaw = Math.atan2(p.tx - p.sx, p.tz - p.sz);
    put(p.kind === 'arrow' ? M.arrow : p.kind === 'stone' ? M.stone : M.pebble, p.x, p.y, p.z, yaw, 1, 1, 0, p.side);
  }
  drawModel(M.arrow); drawModel(M.stone); drawModel(M.pebble);
  // the placing ghost
  if (placing && ghost.ok !== null) drawGhost();
  // decals: markers, effects
  for (const f of fx) {
    const k = f.t / f.life;
    if (f.k === 'mark') decal(f.x, 0.07, f.z, 0.75 * (1 - k * 0.6), ...f.col, 1 - k, 1, 0.22);
    else if (f.k === 'ring') decal(f.x, 0.08, f.z, f.r * (0.4 + k * 0.8), ...f.col, (1 - k) * 0.8, 1, 0.12);
    else if (f.k === 'spark') decal(f.x + f.vx * f.t, f.y + f.vy * f.t - 4 * f.t * f.t, f.z + f.vz * f.t, f.s * (1 - k * 0.5), ...f.col, 1 - k, 4);
    else if (f.k === 'dust') decal(f.x + f.vx * f.t, f.y + f.t * 0.8, f.z + f.vz * f.t, f.s * (0.6 + k), 0.98, 0.94, 0.9, (1 - k) * 0.7, 5);
    else if (f.k === 'warn') decal(f.x, 0.07, f.z, f.r, 1, 0.3, 0.36, 0.2 + 0.4 * k, 0);
  }
  if (boxSel && boxSel.on) { /* drawn with the DOM */ }
  if (dec.n) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.useProgram(progDec.p); gl.uniformMatrix4fv(progDec.u.uVP, false, VP); gl.uniform3fv(progDec.u.uR, camS); gl.uniform3fv(progDec.u.uU, camU);
    gl.bindVertexArray(dec.vao); gl.bindBuffer(gl.ARRAY_BUFFER, dec.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dec.data, 0, dec.n * 12);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, dec.n);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  gl.bindVertexArray(null);
}
const UNIT_SCALE = 1.15;
const BUILD_H = { hall: 3.3, house: 1.6, farm: 0.9, lumber: 1.5, mine: 1.4, barracks: 1.9, range: 1.7, tower: 3.0, wall: 1.2, gate: 1.4, smith: 1.8, stable: 1.9, workshop: 2.0, outpost: 1.9, camp: 2.1 };
/** A wall piece runs along x unless its neighbours are above and below; a post where it meets walls on both axes or none. */
function wallShape(b) {
  const isW = c => { const o = G.byId.get(G.map.occ[c]); return o && (o.kind === 'wall' || o.kind === 'gate' || o.kind === 'tower') && o.side === b.side; };
  const c = b.j * MAP + b.i;
  const h = (b.i > 0 && isW(c - 1)) || (b.i < MAP - 1 && isW(c + 1)), v = (b.j > 0 && isW(c - MAP)) || (b.j < MAP - 1 && isW(c + MAP));
  return { yaw: v && !h ? Math.PI / 2 : 0, post: b.kind === 'wall' && (h && v || !h && !v) };
}
function drawGhost() {
  const d = BUILDINGS[placing], cells = ghostCells();
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(progMesh.p); gl.uniform1f(progMesh.u.uAlpha, 0.62);
  for (const [i, j, ok] of cells) {
    gl.uniform4f(progMesh.u.uGhost, ...(ok ? [0.55, 1, 0.65] : [1, 0.45, 0.5]), 0.38);
    const model = placing === 'hall' ? BM.hall[Math.min(G.era, 3) - 1] : placing === 'wall' ? BM.wall : BM[placing];
    put(model, i + d.s / 2, 0, j + d.s / 2, 0, placing === 'tower' ? 0.95 : 1, 1, 0, 0); drawModel(model);
    for (let b = j; b < j + d.s; b++) for (let a = i; a < i + d.s; a++) decal(a + 0.5, 0.06, b + 0.5, 0.48, ...(ok ? [0.4, 0.95, 0.55] : [1, 0.35, 0.42]), 0.55, 7);
  }
  gl.uniform1f(progMesh.u.uAlpha, 1); gl.uniform4f(progMesh.u.uGhost, 0, 0, 0, 0); gl.disable(gl.BLEND);
}

// ---------- events from the rules ----------
const RES_COL = { wood: [0.85, 0.6, 0.4], stone: [0.85, 0.83, 0.95], gold: [1.3, 1.0, 0.35], food: [1.0, 0.45, 0.55] };
function drainEvents() {
  for (const e of G.ev) {
    const seen = e.x == null || (inView(e.x, e.z, 2) && (G.vis[cellOfPt(e.x, e.z)] || e.side === 0));
    switch (e.t) {
      case 'mark': addFx('mark', e.x, e.z, 0.6, { col: e.atk || e.am ? [1, 0.4, 0.45] : e.res ? [1, 0.85, 0.35] : e.rally ? [0.5, 0.8, 1] : [0.45, 0.95, 0.6] }); break;
      case 'chop': if (seen && !RM) { sfx.chop(); for (let k = 0; k < 2; k++) addFx('spark', e.x, e.z, 0.5, { y: 0.6, vx: (Math.random() - 0.5) * 1.5, vy: 1.6, vz: (Math.random() - 0.5) * 1.5, s: 0.08, col: RES_COL[e.r] }); } break;
      case 'drop': if (seen) { sfx.drop(); addFloat(e.x, e.z, `+${e.n}`, e.r); } bumpRes(e.r); break;
      case 'node': markNode(e.c); break;
      case 'hammer': if (seen && !RM) addFx('dust', e.x, e.z, 0.5, { y: 0.2, vx: (Math.random() - 0.5) * 0.4, vz: (Math.random() - 0.5) * 0.4, s: 0.18 }); break;
      case 'built': sfx.built(); burst(e.x, e.z, 14, [1.3, 1.15, 0.6]); if (selB === e.id) panelKey = ''; if (e.kind === 'house') tip('house'); break;
      case 'trained': if (seen) sfx.trained(); burst(e.x, e.z, 6, [0.7, 0.9, 1.4]); break;
      case 'sfx': if (e.k === 'hit' && seen) sfx.hit(); else if (e.k === 'place') sfx.place(); break;
      case 'shot': if (seen) sfx.shot(); break;
      case 'die': if (seen) { sfx.die(); burst(e.x, e.z, 8, e.side ? [0.8, 0.6, 1.1] : [0.6, 0.8, 1.2]); for (let k = 0; k < 4; k++) addFx('dust', e.x, e.z, 0.7, { y: 0.3, vx: (Math.random() - 0.5) * 1.2, vz: (Math.random() - 0.5) * 1.2, s: 0.25 }); } break;
      case 'fall': if (seen || e.side === 0) { sfx.fall(); for (let k = 0; k < 14; k++) addFx('dust', e.x + (Math.random() - 0.5) * e.s, e.z + (Math.random() - 0.5) * e.s, 1.2, { y: 0.4, vx: (Math.random() - 0.5) * 1.5, vz: (Math.random() - 0.5) * 1.5, s: 0.45 }); shake(0.25); }
        if (e.side === 0 && !e.quiet) toast(tr('lostB', { b: tr('b_' + e.kind) }), 2.5);
        if (selB && !G.byId.get(selB)) selB = 0; break;
      case 'smash': if (seen) { sfx.smash(); addFx('ring', e.x, e.z, 0.5, { r: e.r + 0.4, col: [1, 0.85, 0.7] }); for (let k = 0; k < 6; k++) addFx('dust', e.x, e.z, 0.7, { y: 0.1, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, s: 0.3 }); shake(0.12); } break;
      case 'warn': if (seen) addFx('warn', e.x, e.z, e.d, { r: e.r }); break;
      case 'wave': sfx.wave(); banner(tr(e.boss ? 'waveBoss' : 'waveNow', { n: e.n }), tr('waveFrom', { side: e.sides.map(s => tr('side' + s)).join(lang === 'zh' ? '、' : ', ') }), 'red'); waveFlash = { sides: e.sides, t: 8 }; tip('wave'); break;
      case 'cleared': sfx.cleared(); banner(tr('cleared', { n: e.n }), tr('clearedSub', { p: 60 * e.n }), 'gold'); break;
      case 'era': sfx.era(); banner(tr('eraUp'), tr('era' + e.era) + ' · ' + tr('eraNew' + e.era), 'gold'); panelKey = ''; break;
      case 'research': sfx.goal(); toast(tr('researched', { r: tr('r_' + e.key) }), 2.5); panelKey = ''; break;
      case 'goal': sfx.goal(); toast(tr('goalDone', { g: goalTitle({ id: e.id, n: e.n }) }), 2.6); goalKey = ''; break;
      case 'camp': sfx.camp(); banner(tr('campTaken'), tr('campLoot', { n: e.tier }), 'gold'); burst(e.x, e.z, 30, [1.4, 1.2, 0.6]); tip('outpost'); break;
      case 'pop': toast(tr('popFull'), 2.4); tip('pop'); break;
      case 'idleW': break;
      case 'attacked': sfx.alarm(); if (!inView(e.x, e.z, -2)) { toast(tr(e.unit ? 'unitAttacked' : 'underAttack'), 2.2); alertAt = [e.x, e.z, 6]; } break;
      case 'over': onOver(); break;
    }
  }
  G.ev.length = 0;
}
function burst(x, z, n, col) { if (!inView(x, z, 2)) return; for (let k = 0; k < (RM ? n / 3 : n); k++) addFx('spark', x, z, 0.9, { y: 0.6, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, s: 0.1 + Math.random() * 0.08, col }); }
let shakeT = 0;
function shake(a) { if (!RM) shakeT = Math.max(shakeT, a); }
let waveFlash = null, alertAt = null;

// ---------- HUD ----------
let toastT = 0;
function toast(msg, sec = 2) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); toastT = sec; }
function banner(title, sub, cls = '') {
  const b = $('#banner'); b.className = cls; b.querySelector('b').textContent = title; b.querySelector('span').textContent = sub || '';
  void b.offsetWidth; b.classList.add('show');
}
const resEls = {};
function bumpRes(r) { const el = resEls[r]?.parentElement; if (!el || RM) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
let hudKey = '';
function stepHud(dt) {
  if (!G) return;
  for (const r of RES) { const v = fmtNum(G.res[r]); if (resEls[r].textContent !== v) resEls[r].textContent = v; }
  const pop = `${S.popUsed()}/${S.popCap()}`; if ($('#popV').textContent !== pop) $('#popV').textContent = pop;
  $('#popV').parentElement.classList.toggle('full', S.popUsed() >= S.popCap());
  const sc = fmtNum(G.score); if ($('#scoreV').textContent !== sc) $('#scoreV').textContent = sc;
  const era = tr('era' + G.era) + (G.eraUp ? ` → ${Math.floor(G.eraUp.t / ERAS[G.eraUp.to].time * 100)}%` : '');
  if ($('#eraV').textContent !== era) $('#eraV').textContent = era;
  const active = G.wave.active.length ? G.units.filter(u => u.wave && u.side === 1).length : 0;
  const wv = active ? tr('waveLeft', { n: G.wave.n, k: active }) : tr('waveIn', { n: G.wave.n + 1, t: fmtT(G.wave.next) });
  if ($('#waveV').textContent !== wv) $('#waveV').textContent = wv;
  $('#wavePill').classList.toggle('hot', !!active || G.wave.next < 20);
  if (toastT > 0 && (toastT -= dt) <= 0) $('#toast').classList.remove('show');
  stepGoal();
  stepPanel();
  if (waveFlash && (waveFlash.t -= dt) <= 0) waveFlash = null;
  if (alertAt && (alertAt[2] -= dt) <= 0) alertAt = null;
  // floating numbers follow their spot
  for (let k = floats.length - 1; k >= 0; k--) {
    const f = floats[k]; f.t += dt;
    const [x, y] = toScreen(f.x, 1.2 + f.t * 0.9, f.z);
    f.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; f.el.style.opacity = String(Math.max(0, 1 - f.t / 1.1));
    if (f.t > 1.1) { f.el.remove(); floats.splice(k, 1); }
  }
}

// ---------- goals and the coach ----------
let goalKey = '';
function goalTitle(g) { return tr(g.id, { n: g.n, e: tr('era' + g.n) }); }
function stepGoal() {
  const g = S.currentGoal();
  const key = `${g.k}|${lang}|${Math.floor(G.res.food)}${Math.floor(G.res.wood)}${Math.floor(G.res.stone)}${Math.floor(G.res.gold)}|${lastPointer}`;
  if (key === goalKey) return;
  goalKey = key;
  $('#goalT').textContent = goalTitle(g);
  $('#goalR').innerHTML = Object.entries(g.reward).map(([r, n]) => `<span class="chip">${ICON[r]}+${n}</span>`).join('');
  const how = WORDS[lang][g.id + (lastPointer === 'touch' ? 'T' : 'H')] ?? WORDS[lang][g.id + 'H'];
  $('#goalH').textContent = g.k < 12 && how ? how : '';
  $('#goalH').hidden = !(g.k < 12 && how);
  $('#goalN').textContent = tr('goalNo', { n: g.k + 1 });
}
const TIP_SEEN = new Set();
function tip(id) {
  if (TIP_SEEN.has(id) || G.tips.includes(id)) return;
  TIP_SEEN.add(id); G.tips.push(id);
  const t = $('#tip'); $('#tipText').textContent = tr('tip_' + id); t.classList.add('show'); tipT = 9;
}
let tipT = 0;
function stepTip(dt) { if (tipT > 0 && (tipT -= dt) <= 0) $('#tip').classList.remove('show'); }

// ---------- the selection panel ----------
let panelKey = '';
const HOTKEYS = ['Z', 'X', 'C', 'V', 'B', 'N', 'G', 'T', 'Y', 'U', 'I', 'O', 'J', 'L'];
let cmds = [];   // [{ act, ok }]
function stepPanel() {
  const units = sel();
  const b = selB > 0 ? G.byId.get(selB) : null;
  if (selB > 0 && !b) selB = 0;
  const node = selB < 0 ? -selB - 1 : -1;
  if (node >= 0 && !G.map.res[node]) selB = 0;
  const kinds = {}; for (const u of units) kinds[u.kind] = (kinds[u.kind] || 0) + 1;
  const resKey = RES.map(r => Math.floor(G.res[r] / 5)).join(',');
  const bKey = b ? `${b.id}|${b.done}|${b.queue.join(',')}|${Math.floor(b.hp / b.max * 30)}|${Math.floor(b.prog * 20)}|${Math.floor(b.qT)}|${G.era}|${G.eraUp ? Math.floor(G.eraUp.t) : ''}|${G.resUp ? G.resUp.key + Math.floor(G.resUp.t) : ''}|${demolishArm}` : '';
  const uKey = units.length ? units.map(u => u.id).join(',') + '|' + units.reduce((a, u) => a + Math.floor(u.hp / u.max * 10), 0) : '';
  const key = `${lang}|${uKey}|${bKey}|${node}|${node >= 0 ? G.map.amt[node] : ''}|${resKey}|${S.popUsed()}|${placing}|${amArmed}|${boxArmed}|${S.idleWorkers().length}|${S.armyOf().length}|${Math.ceil(G.wave.next / 5)}`;
  if (key === panelKey) return;
  panelKey = key;
  const head = $('#selHead'), grid = $('#cmds');
  cmds = [];
  let title = '', sub = '', hp = null, ic = '';
  const html = [];
  const addBtn = (iconHtml, label, act, { ok = true, cost = null, note = '', cls = '' } = {}) => {
    const k = cmds.length; cmds.push({ act, ok });
    const hk = HOTKEYS[k] && !COARSE ? `<kbd>${HOTKEYS[k]}</kbd>` : '';
    html.push(`<button class="cmd ${cls}${ok ? '' : ' off'}" data-k="${k}" aria-disabled="${!ok}">${hk}<span class="ci">${iconHtml}</span><span class="cl">${label}</span>${cost ? `<span class="cc">${costChips(cost)}</span>` : ''}${note ? `<span class="cn">${note}</span>` : ''}</button>`);
  };
  if (b) {
    const d = BUILDINGS[b.kind];
    ic = icon(BICON[b.kind] || BICON.house); title = tr('b_' + b.kind) + (b.kind === 'camp' ? ' · ' + tr('tier', { n: b.tier }) : b.kind === 'hall' ? ' · ' + tr('era' + G.era) : '');
    hp = [b.hp, b.max];
    sub = b.side === 1 ? tr('campInfo') : !b.done ? tr('building', { p: Math.floor(b.prog * 100) }) : tr('d_' + b.kind);
    if (b.side === 0 && !b.done) addBtn(svg('<path d="M5 5l10 10M15 5L5 15" stroke="#c8412f" stroke-width="2.4" stroke-linecap="round"/>'), tr('cancelB'), () => { S.demolish(b); selB = 0; });
    if (b.side === 0 && b.done) {
      for (const k of d.trains || []) {
        const u = UNITS[k], why = G.era < u.era ? tr('needEra', { e: tr('era' + u.era) }) : '';
        addBtn(icon(UICON[k]), tr('u_' + k), () => { const r = S.train(b, k); if (r) { sfx.no(); toast(tr('no_' + r), 1.6); } else sfx.sel(1); }, { ok: !why && canAfford(G.res, u.cost) && b.queue.length < 6, cost: u.cost, note: why });
      }
      for (const [k, r] of Object.entries(RESEARCH)) {
        if (r.at !== b.kind) continue;
        const done = G.research[k], busy = G.resUp && G.resUp.key === k;
        const why = done ? tr('done') : busy ? tr('busyNow') : G.era < r.era ? tr('needEra', { e: tr('era' + r.era) }) : r.need && !G.research[r.need] ? tr('needR', { r: tr('r_' + r.need) }) : G.resUp ? tr('busyR') : '';
        addBtn(svg('<circle cx="10" cy="10" r="7" fill="#ffe08a"/><path d="M10 5v10M5 10h10" stroke="#a5694f" stroke-width="2"/>'), tr('r_' + k), () => { const e = S.startResearch(k); if (e) { sfx.no(); toast(tr('no_' + e), 1.6); } else sfx.sel(2); },
          { ok: !why && canAfford(G.res, r.cost), cost: done || busy ? null : r.cost, note: why || tr('rd_' + k), cls: done ? 'own' : '' });
      }
      if (b.kind === 'hall' && ERAS[G.era + 1]) {
        const e = ERAS[G.era + 1], busy = G.eraUp;
        addBtn(icon(ICON.crown.replace(/<\/?svg[^>]*>/g, '')), tr('eraGo', { e: tr('era' + (G.era + 1)) }), () => { const r = S.startEra(); if (r) { sfx.no(); toast(tr('no_' + r), 1.6); } },
          { ok: !busy && canAfford(G.res, e.cost), cost: busy ? null : e.cost, note: busy ? tr('busyNow') : tr('eraNew' + (G.era + 1)) });
        if (busy) sub = tr('eraGoing', { e: tr('era' + busy.to), p: Math.floor(busy.t / e.time * 100) });
      }
      if (b.kind !== 'hall' || G.buildings.filter(o => o.kind === 'hall' && o.side === 0).length > 1)
        addBtn(svg('<path d="M5 6h10l-1 11H6zM4 6h12M8 4h4" stroke="#c8412f" stroke-width="1.6" fill="none"/>'), demolishArm === b.id ? tr('sure') : tr('demolish'), () => { if (demolishArm !== b.id) { demolishArm = b.id; panelKey = ''; setTimeout(() => { demolishArm = 0; panelKey = ''; }, 3000); } else { S.demolish(b); selB = 0; demolishArm = 0; } }, { cls: 'warn' });
      if (G.resUp && G.resUp.at === b.id) sub = tr('resGoing', { r: tr('r_' + G.resUp.key), p: Math.floor(G.resUp.t / RESEARCH[G.resUp.key].time * 100) });
      else if (b.queue.length) sub = tr('queue') + ' ' + b.queue.map(k => tr('u_' + k)).join(' · ') + ` (${Math.floor(b.qT / UNITS[b.queue[0]].time * 100)}%)`;
      else if (d.trains) sub += ' ' + tr('rallyHint' + (COARSE ? 'T' : ''));
    }
  } else if (node >= 0) {
    const r = NODE_RES[G.map.res[node]];
    ic = ICON[r]; title = tr('n_' + r); sub = tr('nodeLeft', { n: G.map.amt[node] }) + ' · ' + tr('nodeHint' + (COARSE ? 'T' : ''));
  } else if (units.length) {
    const first = units[0], enemy = first.side === 1;
    const kindList = Object.entries(kinds);
    ic = icon(UICON[first.kind]);
    title = kindList.length === 1 ? (units.length > 1 ? `${tr('u_' + first.kind)} ×${units.length}` : tr('u_' + first.kind)) : tr('mixed', { n: units.length });
    hp = units.length === 1 ? [first.hp, first.max] : [units.reduce((a, u) => a + u.hp, 0), units.reduce((a, u) => a + u.max, 0)];
    sub = enemy ? tr('enemyInfo') : kindList.length === 1 ? tr('ud_' + first.kind) : kindList.map(([k, n]) => `${tr('u_' + k)} ${n}`).join(' · ');
    if (!enemy) {
      if (kinds.worker) for (const k of BUILD_MENU) {
        const d = BUILDINGS[k], why = G.era < d.era ? tr('needEra', { e: tr('era' + d.era) }) : d.max && S.count(k, false) >= d.max ? tr('maxed') : '';
        addBtn(icon(BICON[k]), tr('b_' + k), () => startPlacing(k), { ok: !why && canAfford(G.res, d.cost), cost: d.cost, note: why });
      }
      if (units.some(u => u.kind !== 'worker')) addBtn(svg('<path d="M4 16L14 6M10 5h5v5" stroke="#c8412f" stroke-width="2.2" fill="none" stroke-linecap="round"/>'), tr('attackMove'), () => { amArmed = !amArmed; panelKey = ''; if (amArmed) toast(tr(COARSE ? 'amHintT' : 'amHint'), 2); }, { cls: amArmed ? 'on' : '' });
      addBtn(svg('<rect x="5" y="5" width="10" height="10" rx="2" fill="#3f3a5c"/>'), tr('stop'), () => { S.cmdStop(units); sfx.order(); });
    }
  } else {
    ic = icon(BICON.hall); title = tr('realm'); sub = tr(COARSE ? 'nothingT' : 'nothing');
    addBtn(svg('<path d="M10 3v7l4 3" stroke="#3f3a5c" stroke-width="2" fill="none"/><circle cx="10" cy="10" r="7.5" stroke="#3f3a5c" stroke-width="1.6" fill="none"/>'), tr('callWave'), () => { const p = S.callWave(); toast(tr('called', { p }), 2); }, { ok: G.wave.next > 3 && !G.over, note: tr('callNote', { p: Math.round(G.wave.next * 0.5) }) });
  }
  head.querySelector('.si').innerHTML = ic;
  head.querySelector('.st').textContent = title;
  head.querySelector('.ss').textContent = sub;
  const hpEl = head.querySelector('.sh');
  hpEl.hidden = !hp;
  if (hp) { hpEl.querySelector('i').style.transform = `scaleX(${clamp(hp[0] / hp[1], 0, 1)})`; hpEl.querySelector('b').textContent = `${Math.ceil(hp[0])}/${Math.ceil(hp[1])}`; }
  // rebuild the buttons only when they change, so a click is never lost to a button swapped out under the pointer
  const gridHtml = html.join('');
  if (gridHtml !== lastGrid) { grid.innerHTML = gridHtml; lastGrid = gridHtml; }
  $('#idleBtn').querySelector('b').textContent = S.idleWorkers().length;
  $('#armyBtn').querySelector('b').textContent = S.armyOf().length;
  $('#boxBtn').classList.toggle('on', boxArmed);
  $('#amBtn').classList.toggle('on', amArmed);
}
let demolishArm = 0, amArmed = false, boxArmed = false, lastGrid = '';
$('#cmds').addEventListener('click', e => {
  const b = e.target.closest('.cmd'); if (!b) return;
  e.stopPropagation(); runCmd(+b.dataset.k);
});
function runCmd(k) {
  if (!panelKey && G) stepPanel();   // the selection just changed: the buttons are about to be rebuilt, so use the new ones
  const c = cmds[k]; if (!c) return;
  if (!c.ok) { sfx.no(); return; }
  audio(); c.act(); panelKey = ''; canvas.focus({ preventScroll: true });
}

// ---------- placing buildings ----------
let placing = null, lineStart = null;
const ghost = { i: 0, j: 0, ok: null, ei: 0, ej: 0 };
function startPlacing(kind) {
  placing = kind; lineStart = null; ghost.ok = null; amArmed = false;
  $('#placeText').textContent = tr('placeWhat', { b: tr('b_' + kind) }) + ' ' + tr(BUILDINGS[kind].wall ? (COARSE ? 'placeLineT' : 'placeLine') : (COARSE ? 'placeT' : 'placeH'));
  $('#placeBar').classList.add('show'); $('#placeOk').hidden = !COARSE;
  if (COARSE) { const g = toGround(innerWidth / 2, innerHeight * 0.45); if (g) setGhost(g[0], g[1]); }
  sfx.sel(3);
}
function cancelPlacing() { placing = null; lineStart = null; ghost.ok = null; $('#placeBar').classList.remove('show'); }
function setGhost(x, z) {
  const s = BUILDINGS[placing].s;
  ghost.i = Math.round(x - s / 2); ghost.j = Math.round(z - s / 2);
  ghost.ok = true;
}
function ghostCells() {
  const kind = placing;
  if (BUILDINGS[kind].wall && lineStart) return S.lineCells(lineStart[0], lineStart[1], ghost.i, ghost.j).map(([i, j], n) => [i, j, !S.placeProblem(n && kind === 'gate' ? 'wall' : kind, i, j, n > 0)]);
  return [[ghost.i, ghost.j, !S.placeProblem(kind, ghost.i, ghost.j)]];
}
function confirmPlace() {
  if (!placing) return;
  const kind = placing, workers = sel().filter(u => u.kind === 'worker');
  if (BUILDINGS[kind].wall) {
    if (!lineStart) { lineStart = [ghost.i, ghost.j]; if (!COARSE) return; toast(tr('lineEnd'), 1.6); return; }
    const n = S.placeLine(kind, lineStart[0], lineStart[1], ghost.i, ghost.j, workers);
    if (!n) { sfx.no(); toast(tr('no_' + (S.placeProblem(kind, ghost.i, ghost.j) || 'blocked')), 1.6); lineStart = null; return; }
    lineStart = null;
  } else {
    const why = S.placeProblem(kind, ghost.i, ghost.j);
    if (why) { sfx.no(); toast(tr('no_' + why), 1.8); return; }
    S.place(kind, ghost.i, ghost.j, workers);
  }
  if (!(keysDown.has('ShiftLeft') || keysDown.has('ShiftRight')) || !canAfford(G.res, BUILDINGS[kind].cost)) cancelPlacing();
  panelKey = '';
}

// ---------- picking things on screen ----------
function unitAt(px, py, slack, side = null) {
  let best = null, bd = 1e9;
  for (const u of G.units) {
    if (u.dead || (side !== null && u.side !== side)) continue;
    if (u.side === 1 && !G.vis[cellOfPt(u.x, u.z)]) continue;
    const fly = UNITS[u.kind].fly ? 1.3 : 0;
    const [sx, sy, s] = toScreen(u.x, 0.45 + fly, u.z), r = Math.max(slack, s * 0.5), d = Math.hypot(sx - px, sy - py);
    if (d < r && d < bd) { bd = d; best = u; }
  }
  return best;
}
function buildingAtScreen(px, py) {
  // test a few heights so a click on a roof finds its building
  for (const h of [0, 0.6, 1.2, 1.9, 2.7]) {
    const g = toGround(px, py, h); if (!g) continue;
    const c = cellOfPt(g[0], g[1]); if (c < 0) continue;
    const b = S.buildingAt(c);
    if (b && (b.side === 0 || G.explored[c]) && h <= BUILD_H[b.kind]) return b;
  }
  return null;
}
function nodeAtScreen(px, py) {
  for (const h of [0.9, 0.4, 0]) {
    const g = toGround(px, py, h); if (!g) continue;
    const c = cellOfPt(g[0], g[1]);
    if (c >= 0 && G.map.res[c] && G.explored[c]) return c;
  }
  return -1;
}

function selectUnits(list, add = false) {
  if (!add) for (const u of G.units) u.sel = false;
  for (const u of list) u.sel = true;
  selB = 0; panelKey = '';
  if (list.length) sfx.sel(list.length);
}
function clickSelect(px, py, add, dbl) {
  const u = unitAt(px, py, lastPointer === 'touch' ? 26 : 14);
  if (u) {
    if (u.side === 1) { for (const v of G.units) v.sel = false; u.sel = true; selB = 0; panelKey = ''; return; }
    if (dbl) { selectUnits(G.units.filter(v => v.side === 0 && v.kind === u.kind && inScreen(v)), add); return; }
    if (add) { u.sel = !u.sel; selB = 0; panelKey = ''; sfx.sel(1); return; }
    for (const v of G.units) if (v.side === 1) v.sel = false;
    selectUnits([u]); return;
  }
  const b = buildingAtScreen(px, py);
  if (b) { for (const v of G.units) v.sel = false; selB = b.id; panelKey = ''; sfx.sel(4); if (b.kind === 'camp') tip('camp'); return; }
  const n = nodeAtScreen(px, py);
  if (n >= 0 && !add) { for (const v of G.units) v.sel = false; selB = -(n + 1); panelKey = ''; return; }
  if (!add) { for (const v of G.units) v.sel = false; selB = 0; panelKey = ''; }
}
function inScreen(u) { const [x, y] = toScreen(u.x, 0.4, u.z); return x > 0 && y > 0 && x < innerWidth && y < innerHeight; }
/** Right click / tap with something selected: the obvious order for what is under the pointer. */
function command(px, py) {
  const units = sel().filter(u => u.side === 0);
  const b = selB > 0 ? G.byId.get(selB) : null;
  const g = toGround(px, py);
  if (!units.length) {
    if (b && b.side === 0 && b.done && BUILDINGS[b.kind].trains && g) {
      const n = nodeAtScreen(px, py);
      S.setRally(b, n >= 0 ? n % MAP + 0.5 : g[0], n >= 0 ? ((n / MAP) | 0) + 0.5 : g[1]); sfx.order(); panelKey = ''; return true;
    }
    return false;
  }
  const foe = unitAt(px, py, 18, 1);
  if (foe) { S.cmdAttack(units, foe); sfx.attack(); return true; }
  const tb = buildingAtScreen(px, py);
  if (tb && tb.side === 1) { S.cmdAttack(units, tb); sfx.attack(); return true; }
  // a tap on one of our finished, unhurt buildings picks it (there is nothing to order there)
  if (tb && tb.side === 0 && tb.done && tb.hp >= tb.max && lastPointer === 'touch') { for (const v of G.units) v.sel = false; selB = tb.id; panelKey = ''; sfx.sel(4); return true; }
  if (tb && tb.side === 0 && (!tb.done || tb.hp < tb.max) && units.some(u => u.kind === 'worker')) { S.cmdBuild(units, tb); sfx.order(); return true; }
  const n = nodeAtScreen(px, py);
  if (n >= 0 && units.some(u => u.kind === 'worker')) { S.cmdGather(units, n); sfx.order(); tip('gather'); return true; }
  if (!g) return false;
  S.cmdMove(units, clamp(g[0], 0.5, MAP - 0.5), clamp(g[1], 0.5, MAP - 0.5), amArmed);
  if (amArmed) { amArmed = false; panelKey = ''; sfx.attack(); } else sfx.order();
  return true;
}

// ---------- input: pointer ----------
let lastPointer = COARSE ? 'touch' : 'mouse';
const ptrs = new Map();
let drag = null, pinch = null, boxSel = null, lastTap = { t: 0, x: 0, y: 0 }, mouse = { x: -1, y: -1, in: false };
const boxEl = $('#box');
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  canvas.focus({ preventScroll: true }); audio();
  lastPointer = e.pointerType === 'mouse' ? 'mouse' : 'touch';
  document.body.classList.toggle('touch', lastPointer === 'touch');
  canvas.setPointerCapture?.(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (state !== 'play') return;
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; drag = null; boxEl.style.display = 'none'; return; }
  if (e.pointerType === 'mouse') {
    if (e.button === 0) drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, mode: 'tap', add: e.shiftKey || e.ctrlKey || e.metaKey };
    else if (e.button === 1) drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, mode: 'pan' };
    else if (e.button === 2) { if (placing) cancelPlacing(); else command(e.clientX, e.clientY); }
  } else drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, mode: 'tap', touch: true, box: boxArmed };
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true; lastPointer = 'mouse'; }
  if (placing && (e.pointerType === 'mouse' || (drag && drag.touch && !pinch))) { const g = toGround(e.clientX, e.clientY); if (g) setGhost(g[0], g[1]); }
  const p = ptrs.get(e.pointerId);
  if (!p) return;
  const px = p.x, py = p.y; p.x = e.clientX; p.y = e.clientY;
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (d > 10 && pinch.d > 10) zoomBy(pinch.d / d);
    panScreen(mx - pinch.mx, my - pinch.my); pinch.d = d; pinch.mx = mx; pinch.my = my; return;
  }
  if (!drag) return;
  drag.x = e.clientX; drag.y = e.clientY;
  const far = Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > (drag.touch ? 12 : 6);
  if (drag.mode === 'tap' && far) drag.mode = placing && drag.touch ? 'ghost' : drag.touch && !drag.box ? 'pan' : 'box';
  if (drag.mode === 'pan') panScreen(e.clientX - px, e.clientY - py);
  if (drag.mode === 'box') {
    const x = Math.min(drag.x0, drag.x), y = Math.min(drag.y0, drag.y);
    Object.assign(boxEl.style, { display: 'block', left: x + 'px', top: y + 'px', width: Math.abs(drag.x - drag.x0) + 'px', height: Math.abs(drag.y - drag.y0) + 'px' });
  }
});
function panScreen(dx, dy) {
  const s = cam.d * 2 * Math.tan(cam.fov / 2) / innerHeight;
  panBy(-dx * s, -dy * s / Math.sin(cam.pitch));
}
function endPointer(e) {
  ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) pinch = null; drag = null; return; }
  if (!drag) return;
  const d = drag; drag = null; boxEl.style.display = 'none';
  if (state !== 'play' || e.type === 'pointercancel') return;
  if (d.mode === 'box') {
    const x0 = Math.min(d.x0, d.x), x1 = Math.max(d.x0, d.x), y0 = Math.min(d.y0, d.y), y1 = Math.max(d.y0, d.y);
    const inside = G.units.filter(u => { if (u.side !== 0) return false; const [sx, sy] = toScreen(u.x, 0.4, u.z); return sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1; });
    // a box with soldiers in it picks the soldiers, not the workers
    const army = inside.filter(u => u.kind !== 'worker');
    selectUnits(army.length && army.length < inside.length && !d.add ? army : inside, d.add);
    if (boxArmed) { boxArmed = false; panelKey = ''; }
    return;
  }
  if (d.mode === 'ghost') { const g = toGround(d.x, d.y); if (g) setGhost(g[0], g[1]); return; }
  if (d.mode !== 'tap') return;
  const now = performance.now(), dbl = now - lastTap.t < 320 && Math.hypot(d.x - lastTap.x, d.y - lastTap.y) < 20;
  lastTap = { t: now, x: d.x, y: d.y };
  if (placing) { if (d.touch) { const g = toGround(d.x, d.y); if (g) setGhost(g[0], g[1]); if (BUILDINGS[placing].wall && lineStart) return; } else { confirmPlace(); } return; }
  if (d.touch) {
    // touch: tap your own unit to pick it; with units picked, tap anywhere else to order them
    const mineU = unitAt(d.x, d.y, 26, 0);
    const any = sel().some(u => u.side === 0);
    if (mineU && !amArmed) { if (dbl) clickSelect(d.x, d.y, false, true); else if (any && mineU.sel && sel().length === 1) selectUnits([]); else selectUnits([mineU], false); return; }
    if (any) { if (!command(d.x, d.y)) clickSelect(d.x, d.y, false, false); return; }
    if (selB > 0) { const b = G.byId.get(selB); if (b && b.side === 0 && BUILDINGS[b.kind].trains && !buildingAtScreen(d.x, d.y) && b.done) { command(d.x, d.y); return; } }
    clickSelect(d.x, d.y, false, dbl); return;
  }
  if (amArmed && sel().length) { command(d.x, d.y); return; }
  clickSelect(d.x, d.y, d.add, dbl);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') mouse.in = false; });
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });

// ---------- input: keyboard ----------
const keysDown = new Set();
const groups = Array.from({ length: 10 }, () => []);
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement || e.target.closest?.('dialog')) return;
  keysDown.add(e.code);
  if ($('#help').classList.contains('show')) { if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space' || e.code === 'F1') { e.preventDefault(); closeHelp(); } return; }
  if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
  if (state === 'title' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); ($('#cont').hidden ? $('#go') : $('#cont')).click(); return; }
  if (state === 'over' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); $('#again').click(); return; }
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (e.code === 'F1' || e.key === '?') { e.preventDefault(); openHelp(); return; }
  if (e.code === 'Escape') {
    if (placing) { cancelPlacing(); return; }
    if (amArmed) { amArmed = false; panelKey = ''; return; }
    if (state === 'play' && (sel().length || selB)) { selectUnits([]); return; }
  }
  if (e.code === 'KeyP' || e.code === 'Escape') { if (state === 'play') pause(); else if (state === 'paused') resume(); return; }
  if (state === 'paused' && (e.code === 'Enter' || e.code === 'Space')) { resume(); return; }
  if (state !== 'play') return;
  const dm = /^Digit([0-9])$/.exec(e.code);
  if (dm) {
    const n = +dm[1];
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); groups[n] = sel().filter(u => u.side === 0).map(u => u.id); toast(tr('group', { n }), 1.2); return; }
    const list = groups[n].map(id => G.byId.get(id)).filter(u => u && !u.dead);
    if (!list.length) return;
    const again = list.every(u => u.sel) && sel().length === list.length;
    selectUnits(list);
    if (again) centerOn(list);
    return;
  }
  const hk = HOTKEYS.indexOf(e.key.toUpperCase());
  if (hk >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey && e.code !== 'KeyW') { runCmd(hk); return; }
  if (e.code === 'KeyQ') { nextIdle(); return; }
  if (e.code === 'KeyE') { selectArmy(); return; }
  if (e.code === 'KeyR') { if (sel().some(u => u.kind !== 'worker' && u.side === 0)) { amArmed = !amArmed; panelKey = ''; if (amArmed) toast(tr('amHint'), 1.6); } return; }
  if (e.code === 'KeyH') { const h = G.buildings.find(b => b.kind === 'hall' && b.side === 0); if (h) { selectUnits([]); selB = h.id; lookAtPoint(h.x, h.z); } return; }
  if (e.code === 'Space') { e.preventDefault(); const s = sel(); if (s.length) centerOn(s); else if (selB > 0) { const b = G.byId.get(selB); if (b) lookAtPoint(b.x, b.z); } return; }
  if (e.code === 'Delete' || e.code === 'Backspace') { const b = selB > 0 && G.byId.get(selB); if (b && b.side === 0) { const i = cmds.findIndex((c, k) => $(`#cmds .cmd[data-k="${k}"]`)?.classList.contains('warn')); if (i >= 0) runCmd(i); } return; }
  if (/^(Key[WASD]|Arrow)/.test(e.code)) e.preventDefault();
  if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomBy(0.85);
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomBy(1.18);
});
addEventListener('keyup', e => keysDown.delete(e.code));
addEventListener('blur', () => { keysDown.clear(); mouse.in = false; });
function centerOn(list) { lookAtPoint(list.reduce((a, u) => a + u.x, 0) / list.length, list.reduce((a, u) => a + u.z, 0) / list.length); }
let idleIdx = 0;
function nextIdle() {
  const list = S.idleWorkers(); if (!list.length) { toast(tr('noIdle'), 1.4); return; }
  const u = list[idleIdx++ % list.length]; selectUnits([u]); lookAtPoint(u.x, u.z);
}
function selectArmy() { const a = S.armyOf(); if (!a.length) { toast(tr('noArmy'), 1.4); return; } selectUnits(a); }
function stepCamera(dt) {
  if (state === 'play' || state === 'paused') {
    let dx = 0, dz = 0;
    if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) dx--; if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) dx++;
    if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) dz--; if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) dz++;
    // edge scrolling with the mouse (not while dragging a box)
    if (state === 'play' && mouse.in && lastPointer === 'mouse' && !drag && document.hasFocus()) {
      const m = 6;
      if (mouse.x <= m) dx--; else if (mouse.x >= innerWidth - m) dx++;
      if (mouse.y <= m) dz--; else if (mouse.y >= innerHeight - m) dz++;
    }
    if (dx || dz) { const sp = cam.d * 0.9 * dt; panBy(dx * sp, dz * sp); }
  }
  if (state === 'title' && G && !RM) {   // the title card floats over a slow pan across a sample kingdom
    const [si, sj] = G.map.start, t = clock * 0.06;
    cam.tx = si + Math.sin(t) * 10; cam.tz = sj + 4 + Math.sin(t * 0.7) * 6; cam.td = homeZoom() + 4;
  }
  const k = RM ? 30 : 10;
  cam.x = damp(cam.x, cam.tx, k, dt); cam.z = damp(cam.z, cam.tz, k, dt); cam.d = damp(cam.d, cam.td, k, dt);
  if (shakeT > 0) { shakeT -= dt; cam.x += (Math.random() - 0.5) * shakeT * 0.6; cam.z += (Math.random() - 0.5) * shakeT * 0.6; }
}

// ---------- minimap ----------
const mini = $('#mini'), mctx = mini.getContext('2d');
const MINI_COL = { [T.GRASS]: [184, 222, 150], [T.MEADOW]: [166, 212, 140], [T.SAND]: [246, 224, 176], [T.WATER]: [130, 200, 232], [T.DIRT]: [222, 196, 150], [T.FLOWER]: [180, 222, 150] };
const NODE_COL = { [N.TREE]: [98, 168, 110], [N.STONE]: [176, 172, 196], [N.GOLD]: [255, 200, 70], [N.BERRY]: [230, 110, 140] };
let miniImg = null, miniDirty = true, miniT = 0;
function drawMini(dt) {
  if ((miniT -= dt) > 0) return;
  miniT = 0.25;
  if (!miniImg) miniImg = mctx.createImageData(MAP, MAP);
  const d = miniImg.data, m = G.map;
  for (let c = 0; c < MAP * MAP; c++) {
    const o = c * 4;
    if (!G.explored[c]) { d[o] = 214; d[o + 1] = 204; d[o + 2] = 226; d[o + 3] = 255; continue; }
    const col = m.res[c] ? NODE_COL[m.res[c]] : MINI_COL[m.ter[c]], f = G.vis[c] ? 1 : 0.72;
    d[o] = col[0] * f + (1 - f) * 120; d[o + 1] = col[1] * f + (1 - f) * 110; d[o + 2] = col[2] * f + (1 - f) * 150; d[o + 3] = 255;
  }
  mctx.putImageData(miniImg, 0, 0);
  for (const b of G.buildings) {
    if (b.side === 1 && !G.explored[Math.floor(b.z) * MAP + Math.floor(b.x)]) continue;
    mctx.fillStyle = b.side ? '#d0427a' : '#3a6cf0';
    mctx.fillRect(b.i, b.j, b.s, b.s);
  }
  for (const u of G.units) {
    // the last stragglers of an old wave show through the fog, so a wave never hides forever
    const straggler = u.wave && G.time - u.born > 75;
    if (u.side === 1 && !straggler && !G.vis[cellOfPt(u.x, u.z)]) continue;
    mctx.fillStyle = u.side ? '#ff3b5c' : '#ffffff';
    mctx.fillRect(u.x - 1, u.z - 1, straggler ? 3 : 2, straggler ? 3 : 2);
  }
  // the view on the ground
  const pts = [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([x, y]) => toGround(x, y) || toGround(x, innerHeight * 0.35) || [cam.x, cam.z]);
  mctx.strokeStyle = 'rgba(255,255,255,.95)'; mctx.lineWidth = 1.5; mctx.beginPath();
  pts.forEach((p, k) => k ? mctx.lineTo(clamp(p[0], 0, MAP), clamp(p[1], 0, MAP)) : mctx.moveTo(clamp(p[0], 0, MAP), clamp(p[1], 0, MAP))); mctx.closePath(); mctx.stroke();
  if (waveFlash && Math.floor(waveFlash.t * 3) % 2 === 0) {
    mctx.fillStyle = 'rgba(255,60,90,.85)';
    for (const s of waveFlash.sides) { if (s === 0) mctx.fillRect(0, 0, MAP, 4); else if (s === 1) mctx.fillRect(MAP - 4, 0, 4, MAP); else if (s === 2) mctx.fillRect(0, MAP - 4, MAP, 4); else mctx.fillRect(0, 0, 4, MAP); }
  }
  if (alertAt) { mctx.strokeStyle = '#ff3b5c'; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(alertAt[0], alertAt[1], 4 + (alertAt[2] % 1) * 6, 0, TAU); mctx.stroke(); }
}
function miniPan(e) {
  const r = mini.getBoundingClientRect();
  lookAtPoint((e.clientX - r.left) / r.width * MAP, (e.clientY - r.top) / r.height * MAP);
}
mini.addEventListener('pointerdown', e => {
  e.stopPropagation(); if (!G) return;
  if (e.button === 2 && sel().length) { const r = mini.getBoundingClientRect(); S.cmdMove(sel(), (e.clientX - r.left) / r.width * MAP, (e.clientY - r.top) / r.height * MAP, amArmed); amArmed = false; sfx.order(); return; }
  miniPan(e); mini.setPointerCapture?.(e.pointerId);
});
mini.addEventListener('pointermove', e => { if (e.buttons & 1) miniPan(e); });
mini.addEventListener('contextmenu', e => e.preventDefault());

// ---------- title, pause, end, help ----------
let saveInfo = null, newArmed = 0, retireArmed = 0;
function readStored() {
  const box = loadSave(SLUG);
  if (!box) return null;
  const u = unseal(box);
  if (!u) return { bad: true };
  const data = cleanSave(u.snap);
  return data ? { data, honest: u.honest } : { bad: true };
}
function fillTitle() {
  saveInfo = readStored();
  const ok = saveInfo && !saveInfo.bad;
  $('#cont').hidden = !ok; $('#newg').hidden = !ok; $('#go').hidden = !!ok;
  $('#cont').textContent = tr('cont');
  $('#go').textContent = tr('play');
  $('#newg').textContent = newArmed ? tr('newSure') : tr('newGame');
  $('#newg').classList.toggle('warn', !!newArmed);
  $('#saveNote').textContent = ok ? tr('saveInfo', { w: saveInfo.data.wave.cleared, s: fmtNum(saveInfo.data.score), t: fmtT(saveInfo.data.time) }) : tr('saveNone');
  $('#saveMsg').hidden = !(saveInfo && saveInfo.bad); $('#saveMsg').textContent = tr('saveBad');
}
function hideOverlays() { for (const id of ['#title', '#done', '#pause']) $(id).classList.remove('show'); }
function startGame(seed) {
  G = S.newGame(seed); honest = !DEBUG;
  afterLoad();
  lookAtPoint(G.map.start[0] + 0.5, G.map.start[1] + 0.5); cam.x = cam.tx; cam.z = cam.tz; cam.td = cam.d = homeZoom();
  // the first workers start on the nearest trees, so something is happening right away
  selectUnits(G.units.filter(u => u.kind === 'worker'));
  let seen = false; try { seen = localStorage.getItem('castlerealm.help') === '1'; } catch { }
  if (!seen) openHelp();
  saveNow();
}
function continueGame() {
  const s = readStored(); if (!s || s.bad) { fillTitle(); return; }
  const g = S.loadGame(s.data);
  if (!g) { saveInfo = { bad: true }; fillTitle(); return; }
  G = g; honest = s.honest && !DEBUG;
  afterLoad();
  if (s.data.cam) { cam.tx = cam.x = s.data.cam[0]; cam.tz = cam.z = s.data.cam[1]; cam.td = cam.d = s.data.cam[2]; }
  else { lookAtPoint(G.map.start[0], G.map.start[1]); cam.x = cam.tx; cam.z = cam.tz; }
}
function afterLoad() {
  buildTerrain(); miniImg = null; fx.length = 0; selB = 0; placing = null; amArmed = false; boxArmed = false; panelKey = ''; goalKey = '';
  for (const f of floats) f.el.remove(); floats.length = 0;
  for (const id of G.tips) TIP_SEEN.add(id);
  uploadFog(G.explored, G.vis);
  hideOverlays(); state = 'play'; document.body.classList.add('playing');
  G.ev.length = 0; recorded = false; autoT = 30;
  canvas.focus({ preventScroll: true });
}
/** Behind the title card: a sample kingdom (never saved, never stepped), so the page opens on the game's own world. */
function showcase() {
  G = S.newGame(0x5eed2026);
  const [si, sj] = G.map.start;
  const tryP = (k, i, j) => { for (let r = 0; r < 4; r++) for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const x = S.placeProblem(k, i + a, j + b, true); if (!x) { const bb = S.addBuilding(k, 0, i + a, j + b, true); return bb; } } return null; };
  for (const [k, i, j] of [['house', si + 4, sj - 4], ['house', si - 6, sj - 4], ['barracks', si - 7, sj + 1], ['farm', si + 5, sj + 1], ['tower', si + 3, sj + 5], ['tower', si - 3, sj + 5], ['lumber', si - 3, sj - 7]]) tryP(k, i, j);
  for (let k = -2; k <= 2; k++) tryP('wall', si + k, sj + 5);
  S.updateFog(); G.ev.length = 0;
  buildTerrain(); uploadFog(G.explored, G.vis);
  lookAtPoint(si, sj + 4); cam.x = cam.tx; cam.z = cam.tz; cam.td = cam.d = homeZoom() + 4;
}
let autoT = 30;
function saveNow() {
  if (!G || G.over || (state !== 'play' && state !== 'paused')) return false;
  const box = seal(snapshot(G, [cam.tx, cam.tz, cam.td]), honest);
  const ok = writeSave(SLUG, box);
  $('#saveDot').classList.toggle('bad', !ok);
  $('#saveDot').title = tr(ok ? 'saved' : 'notSaved');
  return ok;
}
function pause() { if (state !== 'play') return; state = 'paused'; saveNow(); fillPause(); $('#pause').classList.add('show'); }
function resume() { if (state !== 'paused') return; state = 'play'; $('#pause').classList.remove('show'); canvas.focus({ preventScroll: true }); }
function fillPause() {
  $('#pauseInfo').textContent = tr('pauseInfo', { w: G.wave.cleared, s: fmtNum(G.score), t: fmtT(G.time) });
  $('#retire').textContent = retireArmed ? tr('retireSure') : tr('retire');
  $('#retire').classList.toggle('warn', !!retireArmed);
}
let recorded = false;
function onOver() {
  state = 'over'; document.body.classList.remove('playing'); cancelPlacing();
  sfx.over();
  clearSave(SLUG);
  fillDone();
  $('#done').classList.add('show');
  if (!recorded) {
    recorded = true;
    const p = S.scoreParts();
    if (honest && p.total > 0) record({ score: p.total, time: Math.round(p.time) });
    $('#doneNote').hidden = honest;
  }
}
function fillDone() {
  const p = S.scoreParts();
  $('#doneTitle').textContent = tr(G.overWhy === 'retire' ? 'overRetire' : 'overFell');
  $('#doneScore').textContent = fmtNum(p.total);
  $('#doneRows').innerHTML = [
    [tr('rWaves'), p.waves], [tr('rKills'), p.kills], [tr('rCamps'), p.camps], [tr('rEra'), tr('era' + p.era)], [tr('rBuilt'), p.built], [tr('rTime'), fmtT(p.time)],
  ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  $('#doneNote').textContent = tr('notRecorded');
}
function openHelp() { $('#help').classList.add('show'); if (state === 'play') { state = 'paused'; helpPaused = true; } }
let helpPaused = false;
function closeHelp() {
  $('#help').classList.remove('show'); try { localStorage.setItem('castlerealm.help', '1'); } catch { }
  if (helpPaused) { helpPaused = false; state = 'play'; }
  canvas.focus({ preventScroll: true });
}
function toggleMute() { audio(); setMuted(!muted); $('#mute').classList.toggle('off', muted); }
$('#mute').classList.toggle('off', muted);

// ---------- buttons ----------
const randomSeed = () => (Math.random() * 0xffffffff) >>> 0;
const on = (id, fn) => $(id).addEventListener('click', e => { e.stopPropagation(); audio(); fn(e); });
on('#go', () => startGame(randomSeed()));
on('#cont', () => continueGame());
on('#newg', () => {
  if (!newArmed) { newArmed = setTimeout(() => { newArmed = 0; fillTitle(); }, 3500); fillTitle(); return; }
  clearTimeout(newArmed); newArmed = 0; clearSave(SLUG); startGame(randomSeed());
});
on('#again', () => { $('#done').classList.remove('show'); startGame(randomSeed()); });
on('#resume', () => resume());
on('#saveQuit', () => { saveNow(); state = 'title'; hideOverlays(); document.body.classList.remove('playing'); fillTitle(); $('#title').classList.add('show'); });
on('#retire', () => {
  if (!retireArmed) { retireArmed = setTimeout(() => { retireArmed = 0; if (state === 'paused') fillPause(); }, 3500); fillPause(); return; }
  clearTimeout(retireArmed); retireArmed = 0; $('#pause').classList.remove('show'); state = 'play'; S.retire(); drainEvents();
});
on('#mute', () => { toggleMute(); canvas.focus({ preventScroll: true }); });
on('#pauseBtn', () => { if (state === 'play') pause(); else if (state === 'paused') resume(); });
on('#helpBtn', () => openHelp());
on('#helpTitle', () => openHelp());
on('#helpOk', () => closeHelp());
for (const b of document.querySelectorAll('.langbtn')) b.addEventListener('click', e => { e.stopPropagation(); toggleLang(); });
on('#idleBtn', () => nextIdle());
on('#armyBtn', () => selectArmy());
on('#boxBtn', () => { boxArmed = !boxArmed; panelKey = ''; if (boxArmed) toast(tr('boxHint'), 1.8); });
on('#amBtn', () => { if (!sel().some(u => u.kind !== 'worker' && u.side === 0)) { toast(tr('amNeed'), 1.6); return; } amArmed = !amArmed; panelKey = ''; if (amArmed) toast(tr('amHintT'), 1.8); });
on('#placeCancel', () => cancelPlacing());
on('#placeOk', () => confirmPlace());
on('#miniBtn', () => document.body.classList.toggle('miniOpen'));
on('#goalBox', () => document.body.classList.toggle('goalOpen'));
on('#tipOk', () => { $('#tip').classList.remove('show'); tipT = 0; });
for (const id of ['#hud', '#panel', '#goalBox', '#miniWrap', '#placeBar', '#tip']) $(id).addEventListener('pointerdown', e => e.stopPropagation());

// ---------- loop (stops while the tab is hidden; the game pauses and saves) ----------
let raf = 0, last = 0, simSpeed = 1, clock = 0;
const perf = { frames: 0, acc: 0, ms: 0, worst: 0, cpu: 0 };
function frame(now) {
  raf = requestAnimationFrame(frame);
  const t0 = performance.now();
  const rawDt = (now - last) / 1000; last = now;
  const dt = Math.min(Math.max(rawDt, 0), 1 / 20);
  clock += dt;
  if (G && state === 'play') {
    for (let k = 0; k < simSpeed; k++) { S.step(dt); if (G.over) break; }
    drainEvents();
    if ((autoT -= dt) <= 0) { autoT = 30; saveNow(); }
  }
  for (const f of fx) f.t += dt;
  if (fx.length && fx.some(f => f.t >= f.life)) { const keep = fx.filter(f => f.t < f.life); fx.length = 0; fx.push(...keep); }
  stepCamera(dt);
  if (placing && lastPointer === 'mouse' && mouse.in) { const g = toGround(mouse.x, mouse.y); if (g) setGhost(g[0], g[1]); }
  render(dt, clock);
  if (G) { stepHud(dt); stepTip(dt); if (state !== 'title') drawMini(dt); }
  perf.cpu += (performance.now() - t0 - perf.cpu) * 0.05;
  perf.frames++; perf.acc += rawDt; perf.worst = Math.max(perf.worst, rawDt);
  if (perf.acc > 2) {
    perf.ms = perf.acc / perf.frames * 1000;
    if (perf.ms > 24 && dpr > 1) dpr = Math.max(1, dpr - 0.35);
    perf.frames = 0; perf.acc = 0;
  }
}
function startLoop() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
function stopLoop() { cancelAnimationFrame(raf); raf = 0; }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (state === 'play') pause(); else saveNow(); stopLoop(); keysDown.clear(); suspendAudio(); }
  else startLoop();
});
addEventListener('pagehide', () => { if (state === 'play' || state === 'paused') saveNow(); });

/** Called once by the page, which hands in the scoreboard's record function. */
export function boot(opts = {}) {
  if (opts.record) record = opts.record;
  $('#resBar').innerHTML = RES.map(r => `<div class="pill res" data-r="${r}" title="${r}">${ICON[r]}<b id="r_${r}">0</b></div>`).join('') + `<div class="pill res pop">${ICON.pop}<b id="popV">0/0</b></div>`;
  for (const r of RES) resEls[r] = $('#r_' + r);
  $('#scorePill').insertAdjacentHTML('afterbegin', ICON.score); $('#wavePill').insertAdjacentHTML('afterbegin', ICON.wave); $('#eraPill').insertAdjacentHTML('afterbegin', ICON.crown);
  applyLang();
  showcase();
  if (!document.hidden) startLoop();
  // read-only peek used by automated checks; the levers under `dev` only exist with ?debug=1 and such games are never recorded
  window.__realm = {
    get state() { return state; }, get G() { return G; }, perf, get placing() { return placing; }, get selB() { return selB; },
    sel: () => sel().map(u => u.id), screen: (x, z, y = 0.4) => toScreen(x, y, z).slice(0, 2), camTo: (x, z, d) => { lookAtPoint(x, z); if (d) cam.td = d; cam.x = cam.tx; cam.z = cam.tz; cam.d = cam.td; },
    get cam() { return { ...cam }; }, save: () => saveNow(),
    dev: DEBUG ? {
      give: n => { for (const r of RES) G.res[r] += n; }, speed: n => { simSpeed = clamp(n | 0, 1, 60); }, wave: () => { G.wave.next = 0.01; },
      reveal: () => { G.explored.fill(1); }, select: ids => selectUnits(G.units.filter(u => ids.includes(u.id))), selectB: id => { selectUnits([]); selB = id; },
      cmd: k => runCmd(k), spawn: (kind, x, z, n = 1) => { for (let k = 0; k < n; k++) { const u = S.addUnit(kind, 1, x + (k % 4) * 0.7, z + Math.floor(k / 4) * 0.7); if (u) u.wave = 99; } if (!G.wave.active.includes(99)) G.wave.active.push(99); }, place: (kind, i, j) => S.place(kind, i, j, sel()), seed: s => startGame(s >>> 0),
    } : null,
  };
}
