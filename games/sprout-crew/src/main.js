// Sprout Crew: drawing, the screen around the game, input and the main loop. The game rules live in sim.js.
import { clamp, TAU, damp, wrapA, hash2, rng, ck, ki, kj, cxk, czk, cellOf, octile } from './util.js';
import { CS, CA, K, F, P, LEVEL_Y, NODE, BUILD, RES, TUT_W, TUT_H } from './world.js';
import { canStand, MAX_E } from './plan.js';
import {
  gl, canvas, perspective, lookAt, mul4, model, camS, camU, camF, camEye, progMesh, progTile, progSky, progDec, Geo, freeMesh, C, CREW_CSS,
  TILE_N, tileVAO, dec, decal, sproutMesh, leafMesh, gear, items, mobMeshes, propGeo, hutGeo, cloudMesh,
} from './gfx.js';
import { WORDS } from './words.js';
import { audio, sfx, setMuted, muted, suspendAudio } from './audio.js';
import * as S from './sim.js';
const { G, hooks } = S;

const $ = s => document.querySelector(s);
const mqRM = matchMedia('(prefers-reduced-motion: reduce)');
G.RM = mqRM.matches;
mqRM.addEventListener?.('change', e => { G.RM = e.matches; });
const COARSE = matchMedia('(pointer: coarse)').matches;
if (COARSE) document.body.classList.add('touch');
let record = () => null;

// ---------- words ----------
function initialLang() {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'zh' || asked === 'en') return asked;
  try { const s = localStorage.getItem('site-lang'); if (s === 'zh' || s === 'en') return s; } catch { }
  try { const l = window.parent !== window && window.parent.document.documentElement.lang; if (l) return /^zh/i.test(l) ? 'zh' : 'en'; } catch { } // embedded in the site's viewer
  return /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
}
let lang = initialLang();
const tr = (k, v = {}) => (WORDS[lang][k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
const plain = s => s.replace(/<[^>]+>/g, '');
const RES_KEY = { seed: 'rSeed', wood: 'rWood', stone: 'rStone', pearl: 'rPearl', crystal: 'rCrystal', ember: 'rEmber' };
const NODE_KEY = { seed: 'nSeed', wood: 'nWood', pine: 'nPine', stone: 'nStone', pearl: 'nPearl', crystal: 'nCrystal', ember: 'nEmber' };
const MOB_KEY = { gloom: ['mGloom', 'dGloom'], beetle: ['mBeetle', 'dBeetle'], imp: ['mImp', 'dImp'], snapper: ['mSnapper', 'dSnapper'] };
const costText = cost => Object.entries(cost).map(([r, n]) => `${n} ${tr(RES_KEY[r])}`).join(' · ');
const fmtNum = n => Math.round(n).toLocaleString('en-US');
function applyLang() {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  for (const e of document.querySelectorAll('[data-i]')) e.innerHTML = tr(e.dataset.i, { n: G.tut.total || 12 });
  for (const b of [$('#langHud'), $('#langTitle')]) b.textContent = lang === 'zh' ? 'EN' : '中';
  $('#skillBtn').innerHTML = `${ICON.climb}<span>${tr('skillsBtn')}</span>`; $('#buildBtn').innerHTML = `${ICON.build}<span>${tr('buildBtn')}</span>`;
  $('#crew').setAttribute('aria-label', tr('crew'));
  $('#viewBtn').textContent = tr(VIEWS[view].id); $('#planFor').textContent = tr('planNone');
  rebuildCrew(); fillCard(); renderMissions(); fillTitle();
  if (G.state === 'done' || G.state === 'over') fillDone();
  if (panelKind) renderPanel();
  if (placing) showPlaceBar();
  if (tipNow) showTip(tipNow, true);
  hudRes();
}
function toggleLang() { lang = lang === 'zh' ? 'en' : 'zh'; try { localStorage.setItem('site-lang', lang); } catch { } applyLang(); }

// ---------- icons (inline SVG, our own) ----------
const ICON = {
  seed: '<svg viewBox="0 0 20 20" aria-hidden="true"><ellipse cx="10" cy="12" rx="6" ry="7" fill="#ffb938"/><ellipse cx="8" cy="10" rx="2" ry="2.6" fill="#fff4c4"/><path d="M10 5C9 2 6 2 6 2s0 3 4 3m0 0c1-3 4-3 4-3s0 3-4 3" fill="#5bb57a"/></svg>',
  wood: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="7" width="15" height="7" rx="3.5" fill="#a5694f"/><ellipse cx="16" cy="10.5" rx="2.6" ry="3.5" fill="#e3ad7f"/><circle cx="16" cy="10.5" r="1.2" fill="#a5694f"/></svg>',
  stone: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 14c0-5 3-8 7-8s7 3 7 7c0 2-2 3-7 3s-7-.5-7-2z" fill="#bdb7cf"/><path d="M6 10c1-2 3-3 5-3" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>',
  pearl: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 12c2 4 14 4 16 0z" fill="#f2a6ab"/><circle cx="10" cy="9.5" r="4" fill="#fff3f7"/><circle cx="8.6" cy="8.2" r="1.2" fill="#fff"/></svg>',
  crystal: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1l4 7-4 11-4-11z" fill="#63c7e8"/><path d="M10 1l4 7h-8z" fill="#bff0ff"/></svg>',
  ember: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2c1 4 6 5 6 10a6 6 0 0 1-12 0c0-3 2-4 3-6 0 2 1 3 2 3 0-3 0-5 1-7z" fill="#ff7a40"/><path d="M10 10c1 2 3 2 3 4a3 3 0 0 1-6 0c0-1 1-2 1-3 1 1 2 0 2-1z" fill="#ffd36e"/></svg>',
  swim: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="#ff6b5e" stroke-width="3.4" stroke-dasharray="5 5"/><circle cx="10" cy="10" r="6.5" fill="none" stroke="#fff" stroke-width="3.4" stroke-dasharray="5 5" stroke-dashoffset="5"/></svg>',
  climb: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1 17l6-10 3 4 3-7 6 13z" fill="#a99fc0"/><path d="M13 4l2 4-2-1-2 1z" fill="#fff"/></svg>',
  fly: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 12C6 12 1 9 1 5c4 0 8 3 9 7zm0 0c4 0 9-3 9-7-4 0-8 3-9 7z" fill="#5bb57a"/><path d="M10 12v6" stroke="#3d8a55" stroke-width="2"/></svg>',
  fire: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 14a7 7 0 0 1 14 0z" fill="#f06b42"/><rect x="2" y="13" width="16" height="3" rx="1.5" fill="#d2543a"/><path d="M10 6c1 2 2 2 2 4a2 2 0 0 1-4 0c0-1 1-2 2-4z" fill="#ffd36e"/></svg>',
  build: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="9" y="7" width="3" height="12" rx="1" fill="#a5694f"/><rect x="4" y="3" width="13" height="5" rx="1.5" fill="#9c98b4"/></svg>',
  fight: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1c2 3 2.5 7 0 12-2.5-5-2-9 0-12z" fill="#c9cbe0"/><rect x="5" y="13" width="10" height="2.4" rx="1.2" fill="#6a4f5c"/><rect x="9" y="15" width="2" height="4" rx="1" fill="#a5694f"/></svg>',
  carry: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8h14l-2 10H5z" fill="#d9a466"/><path d="M6 8a4 4 0 0 1 8 0" stroke="#a5694f" stroke-width="2" fill="none"/><path d="M5 12h10" stroke="#b77f4c" stroke-width="1.4"/></svg>',
  bridge: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1" y="13" width="18" height="5" rx="2" fill="#7fc8e2"/><path d="M2 9h16v4H2z" fill="#d9a066"/><path d="M6 9v4M10 9v4M14 9v4" stroke="#a5694f" stroke-width="1.2"/></svg>',
  path: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1" y="12" width="18" height="6" rx="2" fill="#ff8a4a"/><circle cx="5" cy="11" r="3" fill="#c9c3d6"/><circle cx="10.5" cy="11" r="3" fill="#b9b3c9"/><circle cx="16" cy="11" r="3" fill="#c9c3d6"/></svg>',
  outpost: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="14" width="16" height="4" rx="2" fill="#ffc35a"/><path d="M13 2v12" stroke="#a5694f" stroke-width="1.6"/><path d="M13 3L5 6l8 3z" fill="#ff7a59"/></svg>',
  lantern: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 9v10" stroke="#a5694f" stroke-width="1.8"/><circle cx="10" cy="7" r="3.6" fill="#ffd36e"/><path d="M5 5l5-4 5 4z" fill="#ec7a62"/></svg>',
  garden: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="12" width="16" height="6" rx="1.5" fill="#a87563"/><path d="M6 12V8m0 0c-2 0-3-1-3-2 2 0 3 1 3 2zm0 0c2-1 3-1 4 0-2 1-3 1-4 0zM14 12V7m0 1c-2 0-3-1-3-2 2 0 3 1 3 2z" stroke="#5bb57a" stroke-width="1.6" fill="#7ccf8b"/></svg>',
  sun: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="4.5" fill="#ffb938"/><g stroke="#ffb938" stroke-width="1.8" stroke-linecap="round"><path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6L16 16M4 16l1.4-1.4M14.6 5.4L16 4"/></g></svg>',
  moon: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13 2a8 8 0 1 0 5 12A7 7 0 0 1 13 2z" fill="#b9a8f0"/></svg>',
  clock: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="#fff" stroke="#47395a" stroke-width="1.8"/><path d="M10 5v5l3 2" stroke="#47395a" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
};
const resChip = (r, n, ok = true) => `<span class="chip${ok ? '' : ' short'}">${ICON[r]}${n}</span>`;
const costChips = cost => Object.entries(cost).map(([r, n]) => resChip(r, n, !G.col || G.col.res[r] >= n)).join('');

// ---------- camera: angled overview, top-down, or following the picked sprout ----------
const VIEWS = [{ id: 'vAngle', pitch: 0.93, yaw: 0.24 }, { id: 'vTop', pitch: 1.4, yaw: 0 }, { id: 'vFollow', pitch: 0.78, yaw: 0.24 }];
let view = 0;
const cam = { x: 0, z: 0.6, d: 22, tx: 0, tz: 0.6, td: 22, yaw: 0.24, pitch: 0.93, fov: 0.66, fit: 22 };
G.camAt = () => [+cam.tx.toFixed(1), +cam.tz.toFixed(1)];
function fitCamera(jump, at) {
  const asp = innerWidth / innerHeight, portrait = asp < 0.8;
  cam.fov = portrait ? 0.92 : 0.66;
  if (G.mode === 'colony') {
    cam.fit = portrait ? 26 : 23;
    if (at) { cam.tx = at[0]; cam.tz = at[1]; }
    if (view !== 2) cam.td = cam.fit;
    if (jump) { cam.x = cam.tx; cam.z = cam.tz; cam.d = cam.td; }
    return;
  }
  const GW = TUT_W, GH = TUT_H;
  const save = { x: cam.x, z: cam.z, d: cam.d, pitch: cam.pitch, yaw: cam.yaw };
  if (portrait) { cam.fit = 20; cam.tx = -4.2; cam.tz = 0.8; }
  else {
    // fit the plateau into the free part of the screen (right of the side panel, between the top bar and the crew bar)
    const side = innerWidth > 900 && innerHeight > 600 ? 262 : 12;
    const L = side * 0.55, R = innerWidth - 16, T = 58, B = innerHeight - 92;
    Object.assign(cam, { x: 0, z: 0, d: 24, pitch: VIEWS[0].pitch, yaw: VIEWS[0].yaw });
    resize();
    for (let it = 0; it < 14; it++) {
      setupCamera();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const [x, y, z] of [[-GW / 2, 0, -GH / 2], [GW / 2, 0, -GH / 2], [GW / 2, 0, GH / 2], [-GW / 2, 0, GH / 2], [-GW / 2, -1, GH / 2], [GW / 2, -1, GH / 2], [0, 2, -GH / 2]]) {
        const [sx, sy] = toScreen(x, y, z); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      const f = Math.max((x1 - x0) / (R - L), (y1 - y0) / (B - T));
      const a = toGround((x0 + x1) / 2, (y0 + y1) / 2), b = toGround((L + R) / 2, (T + B) / 2);
      if (a && b) { cam.x += a[0] - b[0]; cam.z += a[1] - b[1]; }
      cam.d = clamp(cam.d * Math.pow(f, 0.8), 8, 40);
    }
    cam.fit = cam.d; cam.tx = cam.x; cam.tz = cam.z;
  }
  Object.assign(cam, save);
  if (view !== 2) cam.td = cam.fit;
  if (jump) { cam.x = cam.tx; cam.z = cam.tz; cam.d = cam.td; }
}
function setView(v) {
  view = v; cam.td = v === 2 ? clamp(cam.fit * 0.55, 9, 13) : cam.fit;
  $('#viewBtn').textContent = tr(VIEWS[v].id);
  if (G.state === 'play') toast(tr('viewIs', { v: tr(VIEWS[v].id) }), 1.2);
}
let bounds = { x0: -11, x1: 11, z0: -8, z1: 9, v: -1 };
function worldBounds() {
  if (G.mode !== 'colony') return { x0: -TUT_W / 2, x1: TUT_W / 2, z0: -TUT_H / 2, z1: TUT_H / 2 + 1 };
  if (bounds.v !== G.world.revealedCount || bounds.w !== G.world) {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (const ch of G.world.chunks.values()) if (ch.revealed) { a = Math.min(a, ch.ci); b = Math.max(b, ch.ci); c = Math.min(c, ch.cj); d = Math.max(d, ch.cj); }
    bounds = { x0: a * CS + 2, x1: (b + 1) * CS - 2, z0: c * CS + 2, z1: (d + 1) * CS - 2, v: G.world.revealedCount, w: G.world };
  }
  return bounds;
}
function panBy(dx, dz) { const b = worldBounds(); cam.tx = clamp(cam.tx + dx, b.x0, b.x1); cam.tz = clamp(cam.tz + dz, b.z0, b.z1); }
function lookAtPoint(x, z) { const b = worldBounds(); cam.tx = clamp(x, b.x0, b.x1); cam.tz = clamp(z, b.z0, b.z1); }
function zoomBy(f) { cam.td = clamp(cam.td * f, 7, G.mode === 'colony' ? 38 : 34); }
const groundRight = () => [Math.cos(cam.yaw), -Math.sin(cam.yaw)];
const groundUp = () => [-Math.sin(cam.yaw), -Math.cos(cam.yaw)];

// ---------- projection ----------
const VP = new Float32Array(16), PROJ = new Float32Array(16), VIEW = new Float32Array(16), M = new Float32Array(16);
const SUN = (() => { const v = [0.45, 0.85, 0.3], l = Math.hypot(...v); return v.map(c => c / l); })();
let dpr = Math.min(devicePixelRatio || 1, 1.75), W = 0, Hh = 0;
function resize() {
  const w = Math.max(1, Math.round(innerWidth * dpr)), h = Math.max(1, Math.round(innerHeight * dpr));
  if (w !== W || h !== Hh) { W = canvas.width = w; Hh = canvas.height = h; }
}
function setupCamera() {
  const e = camEye;
  e[0] = cam.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.d; e[1] = Math.sin(cam.pitch) * cam.d; e[2] = cam.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.d;
  perspective(PROJ, cam.fov, W / Hh, 0.5, 160); lookAt(VIEW, e, [cam.x, 0, cam.z]); mul4(VP, PROJ, VIEW);
}
/** World point to CSS pixels: [x, y, pixels per world unit]. */
function toScreen(x, y, z) {
  const w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
  const sx = (VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / w, sy = (VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / w;
  return [(sx * 0.5 + 0.5) * innerWidth, (0.5 - sy * 0.5) * innerHeight, PROJ[5] * innerHeight * 0.5 / w];
}
function rayDir(px, py) {
  const nx = px / innerWidth * 2 - 1, ny = 1 - py / innerHeight * 2, tanY = Math.tan(cam.fov / 2), tanX = tanY * innerWidth / innerHeight;
  return [camF[0] + nx * tanX * camS[0] + ny * tanY * camU[0], camF[1] + nx * tanX * camS[1] + ny * tanY * camU[1], camF[2] + nx * tanX * camS[2] + ny * tanY * camU[2]];
}
/** CSS pixels to the plane y = h. */
function toGround(px, py, h = 0) {
  const [dx, dy, dz] = rayDir(px, py);
  if (dy > -1e-4) return null;
  const t = (h - camEye[1]) / dy; return [camEye[0] + dx * t, camEye[2] + dz * t];
}
/** The tile under a screen point: march the ray down through the terraces, so a click on a mountain top finds the top. */
function cellFromScreen(px, py) {
  if (G.mode !== 'colony') { const g = toGround(px, py); return g ? cellOf(g[0], g[1]) : -1; }
  const [dx, dy, dz] = rayDir(px, py);
  if (dy > -1e-4) return -1;
  for (let y = 3.6; y >= -0.3; y -= 0.1) {
    const t = (y - camEye[1]) / dy, x = camEye[0] + dx * t, z = camEye[2] + dz * t, i = Math.floor(x), j = Math.floor(z);
    const ch = G.world.peek(Math.floor(i / CS), Math.floor(j / CS));
    if (!ch || !ch.revealed) continue;
    if (S.groundY(i, j) >= y - 0.05) return ck(i, j);
  }
  const g = toGround(px, py); return g ? cellOf(g[0], g[1]) : -1;
}
function unitAt(px, py, slack) {
  let best = null, bd = 1e9;
  for (const u of G.units) {
    const [sx, sy, s] = toScreen(u.x, u.gy + 0.45 + u.hopY + u.flyV * 0.6, u.z), r = Math.max(slack, s * 0.55), d = Math.hypot(sx - px, sy - py);
    if (d < r && d < bd) { bd = d; best = u; }
  }
  return best;
}
function mobAt(px, py, slack = 22) {
  let best = null, bd = 1e9;
  for (const m of G.mobs) {
    if (m.dead) continue;
    const [sx, sy, s] = toScreen(m.x, m.y + 0.4, m.z), r = Math.max(slack, s * 0.6), d = Math.hypot(sx - px, sy - py);
    if (d < r && d < bd) { bd = d; best = m; }
  }
  return best;
}

// ---------- chunks on the GPU ----------
const TOP = { [K.GRASS]: C.grass, [K.GRASS2]: C.grass2, [K.SAND]: C.sand, [K.WATER]: C.water, [K.PAD]: C.pad, [K.BASE]: C.base, [K.BRIDGE]: C.wood,
  [K.FLOWER]: C.grass, [K.LAVA]: C.lava, [K.ROCK]: C.rockT, [K.SNOW]: C.snow, [K.BASALT]: C.basalt, [K.STONEPATH]: C.cobble };
const PROP_NAME = { [P.TREE]: 'tree', [P.BLOSSOM]: 'blossom', [P.ROCK]: 'rock', [P.HEDGE]: 'hedge', [P.MUSH]: 'mush', [P.SPIRE]: 'spire', [P.PALM]: 'palm' };
const gpuChunks = new Set();
let gpuWorld = null, hutMesh = null, hutMeshLevel = 0, extraMesh = null;
const tileY = (k, lvl) => k === K.WATER ? -0.24 : k === K.LAVA ? -0.12 : k === K.BRIDGE ? 0.04 : lvl * LEVEL_Y;
function fillTiles(ch) {
  const g = ch.gpu, w = G.world;
  let n = 0; for (let l = 0; l < CA; l++) if (ch.kind[l] !== K.VOID) n++;
  if (!g.inst || g.inst.length !== n * 16) g.inst = new Float32Array(n * 16);
  g.slot.fill(-1);
  const fresh = G.clock - ch.revealT < 1.2 && !G.RM;
  const ox = ch.ci * CS + CS / 2, oz = ch.cj * CS + CS / 2;
  let s = 0;
  for (let l = 0; l < CA; l++) {
    const k = ch.kind[l]; if (k === K.VOID) continue;
    const i = ch.ci * CS + (l % CS), j = ch.cj * CS + ((l / CS) | 0), lv = ch.lvl[l];
    let col = TOP[k]; if ((k === K.GRASS || k === K.GRASS2 || k === K.FLOWER) && lv >= 1) col = C.hill;
    const jit = 1 + (hash2(i, j, 99) - 0.5) * 0.045, o = s * 16;
    const appear = fresh ? ch.revealT + Math.hypot(i + 0.5 - ox, j + 0.5 - oz) * 0.035 : -99;
    g.inst.set([i + 0.5, j + 0.5, tileY(k, lv), k, col[0] * jit, col[1] * jit, col[2] * jit, ch.flags[l] & F.LAND ? 0.13 : 0, -9, -99, 0, 0, 1, 1, 1, appear], o);
    g.slot[l] = s++;
  }
  g.n = n;
  gl.bindBuffer(gl.ARRAY_BUFFER, g.buf); gl.bufferData(gl.ARRAY_BUFFER, g.inst, gl.DYNAMIC_DRAW);
  g.dirty = false; ch.tilesRebuild = false;
  void w;
}
function propsGeo(ch) {
  const g = new Geo(), w = G.world;
  for (let l = 0; l < CA; l++) {
    const k = ch.kind[l]; if (k === K.VOID) continue;
    const i = ch.ci * CS + (l % CS), j = ch.cj * CS + ((l / CS) | 0), x = i + 0.5, z = j + 0.5, y = tileY(k, ch.lvl[l]);
    const R = rng((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ w.seed) >>> 0);
    const n = ch.nodes.get(l);
    if (n) { if (n.type !== 'tseed') propGeo(g, n.type === 'wood' && n.variant ? 'blossom' : n.type, x, y, z, R, n.amt > 0, n.amt); continue; }
    const mod = w.mods.get(ck(i, j));
    if (mod === 'lantern' || mod === 'garden' || mod === 'outpost') { propGeo(g, mod, x, y, z, R); continue; }
    const p = PROP_NAME[ch.prop[l]]; if (p) propGeo(g, p, x, y, z, R);
  }
  if (w.type === 'colony') {
    // the floating land's underside: a soil slab and a few hanging rocks
    const x0 = ch.ci * CS, z0 = ch.cj * CS, R = rng((ch.ci * 92821 ^ ch.cj * 68917 ^ w.seed) >>> 0);
    g.box(x0 + 0.03, -1.0, z0 + 0.03, x0 + CS - 0.03, -0.5, z0 + CS - 0.03, C.soil2);
    for (let k = 0; k < 5; k++) {
      const x = x0 + 2 + R() * (CS - 4), z = z0 + 2 + R() * (CS - 4), len = 1.4 + R() * 2.6, r = 1.4 + R() * 1.8;
      g.cyl(x, z, -0.98, -0.98 - len, r, 0, 6, k % 2 ? C.soil : C.soil2, R() * TAU);
    }
  }
  return g;
}
function ensureGpu(ch) {
  if (!ch.gpu) {
    const buf = gl.createBuffer();
    ch.gpu = { buf, vao: tileVAO(buf), inst: null, slot: new Int16Array(CA), n: 0, dirty: false, props: null };
    gpuChunks.add(ch); ch.tilesRebuild = true; ch.propsDirty = true;
  }
  if (ch.tilesRebuild) fillTiles(ch);
  if (ch.propsDirty) { ch.gpu.props = propsGeo(ch).mesh(ch.gpu.props); ch.propsDirty = false; }
}
function freeGpu(ch) {
  if (!ch.gpu) return;
  gl.deleteBuffer(ch.gpu.buf); gl.deleteVertexArray(ch.gpu.vao); freeMesh(ch.gpu.props);
  ch.gpu = null; gpuChunks.delete(ch); ch.propsDirty = true; ch.tilesRebuild = true;
}
function syncWorld() {
  if (gpuWorld === G.world) return;
  for (const ch of [...gpuChunks]) freeGpu(ch);
  gpuWorld = G.world; hutMeshLevel = 0; freeMesh(extraMesh); extraMesh = null;
  if (G.world.type === 'tut') {
    // the tutorial plateau's soil underside and the clouds drifting around it (as before)
    const g = new Geo(), R = rng(7), GW = TUT_W, GH = TUT_H;
    g.box(-GW / 2 + 0.02, -1.0, -GH / 2 + 0.02, GW / 2 - 0.02, -0.45, GH / 2 - 0.02, C.soil2);
    const ux = GW / 2 + 0.2, uz = GH / 2 + 0.2;
    const lay = (y0, y1, s0, s1, col) => {
      const Pq = (s, y) => [[-ux * s, y, -uz * s], [ux * s, y, -uz * s], [ux * s, y, uz * s], [-ux * s, y, uz * s]];
      const a = Pq(s0, y0), b = Pq(s1, y1);
      for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; g.quad(a[k], a[n], b[n], b[k], col); }
    };
    lay(-0.95, -2.2, 0.98, 0.78, C.soil2); lay(-2.2, -3.6, 0.78, 0.45, C.soil); lay(-3.6, -4.6, 0.45, 0.12, C.soil2);
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * TAU + R() * 0.4, rx = GW / 2 + 1.5 + R() * 2.5, rz = GH / 2 + 1.2 + R() * 2.2, x = Math.cos(a) * rx, z = Math.sin(a) * rz, y = -1.6 - R() * 1.8;
      for (let n = 0; n < 3; n++) g.ball(x + (n - 1) * 0.7, y + (n === 1 ? 0.25 : 0), z + R() * 0.3, 0.7 + R() * 0.3, 0.45, 0.6, C.cloud, { jit: 0.2, R, cj: 0.03 });
    }
    extraMesh = g.mesh();
  }
}
let viewRect = { x0: 0, x1: 0, z0: 0, z1: 0 };
const visible = [];
function updateVisible() {
  visible.length = 0;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [px, py] of [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight], [innerWidth / 2, 0]]) {
    for (const h of [-1, 3.5]) {
      const g = toGround(px, Math.max(py, innerHeight * 0.02), h) || toGround(px, innerHeight * 0.3, h);
      if (!g) continue;
      x0 = Math.min(x0, g[0]); x1 = Math.max(x1, g[0]); z0 = Math.min(z0, g[1]); z1 = Math.max(z1, g[1]);
    }
  }
  const lim = 90;
  x0 = Math.max(x0 - 3, cam.x - lim); x1 = Math.min(x1 + 3, cam.x + lim); z0 = Math.max(z0 - 3, cam.z - lim); z1 = Math.min(z1 + 6, cam.z + lim);
  viewRect = { x0, x1, z0, z1 };
  let built = 0;
  for (let cj = Math.floor(z0 / CS); cj <= Math.floor(z1 / CS); cj++) for (let ci = Math.floor(x0 / CS); ci <= Math.floor(x1 / CS); ci++) {
    const ch = G.world.peek(ci, cj);
    if (!ch || !ch.revealed) continue;
    if (!ch.gpu || ch.tilesRebuild || ch.propsDirty) { if (built >= 4 && ch.gpu) { /* refresh next frame */ } else if (built < 4) { ensureGpu(ch); built++; } }
    if (ch.gpu) { ch.lastSeen = G.clock; visible.push(ch); }
  }
  // keep the GPU small: drop chunks nobody has looked at for a while
  if (gpuChunks.size > 70) {
    const old = [...gpuChunks].filter(ch => G.clock - ch.lastSeen > 2).sort((a, b) => a.lastSeen - b.lastSeen);
    for (const ch of old.slice(0, gpuChunks.size - 60)) freeGpu(ch);
  }
}

// ---------- drawing ----------
let hoverCell = -1, previewKey = '', ghostT = 0;
const previews = [];   // [{ u, p }]
const planned = [];    // [chunk, slot] tiles lifted for the preview
function setPreview(list) {
  for (const [ch, s] of planned) if (ch.gpu && ch.gpu.inst) { ch.gpu.inst[s * 16 + 11] = 0; ch.gpu.dirty = true; }
  planned.length = 0; previews.length = 0;
  const seen = new Set();
  for (const it of list) {
    previews.push(it);
    if (!it.p) continue;
    it.p.cells.forEach((c, n) => {
      if (seen.has(c)) return; seen.add(c);
      const i = ki(c), j = kj(c), ch = G.world.peek(Math.floor(i / CS), Math.floor(j / CS));
      if (!ch || !ch.gpu || !ch.gpu.inst) return;
      const s = ch.gpu.slot[(j - ch.cj * CS) * CS + (i - ch.ci * CS)]; if (s < 0) return;
      ch.gpu.inst[s * 16 + 10] = G.clock + n * 0.035; ch.gpu.inst[s * 16 + 11] = it.p.modes[n] ? 2 : 1; ch.gpu.dirty = true; planned.push([ch, s]);
    });
  }
  ghostT = 0;
}
const hY = (x, z) => Math.max(S.groundY(Math.floor(x), Math.floor(z)), -0.2) + 0.05;
function dots(pts, modes, col, alpha, size, march) {
  // dotted line along the polyline pts = [x0, z0, x1, z1, ...]; gliding legs are small hollow rings in sky blue
  const gap = 0.3; let carry = march;
  for (let k = 0, seg = 0; k + 3 < pts.length; k += 2, seg++) {
    const ax = pts[k], az = pts[k + 1], bx = pts[k + 2], bz = pts[k + 3], len = Math.hypot(bx - ax, bz - az), g = modes && modes[seg];
    let s = carry;
    while (s < len) {
      const f = s / len, x = ax + (bx - ax) * f, z = az + (bz - az) * f, y = hY(x, z);
      if (g) decal(x, y, z, size * 1.5, 0.39, 0.78, 0.91, alpha, 1, 0.35); else decal(x, y, z, size, col[0], col[1], col[2], alpha, 3);
      s += gap;
    }
    carry = s - len;
  }
}
const pathPts = [];
function polyFrom(x, z, path, from) {
  pathPts.length = 0; pathPts.push(x, z);
  for (let k = from; k < path.length; k++) pathPts.push(cxk(path[k]), czk(path[k]));
  return pathPts;
}
const ghost = { on: false, x: 0, z: 0, y: 0, yaw: 0, u: null };
function placeGhost() {
  ghost.on = false;
  const it = previews[0];
  if (!it || !it.p || !it.p.cells.length || G.RM) return;
  const pts = polyFrom(it.u.x, it.u.z, it.p.cells, 0);
  let s = (ghostT * 3.4) % (it.p.cells.length + 3);
  for (let k = 0, seg = 0; k + 3 < pts.length; k += 2, seg++) {
    const ax = pts[k], az = pts[k + 1], bx = pts[k + 2], bz = pts[k + 3], len = Math.hypot(bx - ax, bz - az);
    if (s <= len || k + 4 >= pts.length) {
      const f = Math.min(1, s / Math.max(len, 1e-4)), x = ax + (bx - ax) * f, z = az + (bz - az) * f;
      Object.assign(ghost, { on: true, x, z, y: Math.max(0, S.groundY(Math.floor(x), Math.floor(z))) + (it.p.modes[seg] ? 0.55 : Math.abs(Math.sin(s * Math.PI)) * 0.1), yaw: Math.atan2(bx - ax, bz - az), u: it.u });
      return;
    }
    s -= len;
  }
}
const HP_COL = [1.0, 0.45, 0.5];
function buildDecals() {
  dec.n = 0;
  const RMk = G.RM ? 0 : 1, clock = G.clock;
  for (const u of G.units) { const h = u.hopY + u.flyV * 0.6 + Math.max(0, u.gy - S.groundY(Math.floor(u.x), Math.floor(u.z))); decal(u.x, Math.max(u.gy, -0.2) + 0.012 - Math.max(0, u.gy - S.groundY(Math.floor(u.x), Math.floor(u.z))), u.z, 0.52 - Math.min(h, 1.5) * 0.18, 0.35, 0.22, 0.3, 0.3 - Math.min(h, 1.5) * 0.12, 2);
    if (u.swim) decal(u.x, -0.19, u.z, 0.58 + Math.sin(clock * 3 + u.k) * 0.04 * RMk, 1, 1, 1, 0.55, 1, 0.12); }
  for (const m of G.mobs) decal(m.x, Math.max(-0.2, S.groundY(Math.floor(m.x), Math.floor(m.z))) + 0.012, m.z, m.type === 'gloom' ? 0.42 : 0.6, 0.25, 0.15, 0.3, m.type === 'gloom' ? 0.22 : 0.32, 2);
  if (G.mode === 'tut') for (const ch of G.world.chunks.values()) for (const n of ch.nodes.values()) if (n.amt > 0) {
    const x = n.i + 0.5, z = n.j + 0.5; decal(x, 0.012, z, 0.28, 0.35, 0.22, 0.3, 0.25, 2);
    decal(x, 0.03, z, 0.46 + Math.sin(clock * 3 + n.i) * 0.04 * RMk, 1.0, 0.82, 0.35, 0.8, 1, 0.12);
  }
  // selection rings
  for (const u of G.units) if (u.sel) { const y = Math.max(u.gy, -0.2); decal(u.x, y + 0.04, u.z, 0.6, 1, 1, 1, 0.95, 1, 0.14); decal(u.x, y + 0.035, u.z, 0.7, u.col[0], u.col[1], u.col[2], 0.5, 1, 0.1); }
  // lantern light at night, the mission target, pending builds
  if (G.nightF > 0.02) for (const b of G.buildings) if (b.t === 'lantern') decal(b.i + 0.5, S.groundY(b.i, b.j) + 0.03, b.j + 0.5, 4.3, 1, 0.85, 0.5, 0.16 * G.nightF, 0);
  for (const [c] of G.pending) { const y = S.groundY(ki(c), kj(c)); decal(cxk(c), Math.max(y, -0.2) + 0.06, czk(c), 0.46 + Math.sin(clock * 5) * 0.04 * RMk, 1, 0.85, 0.4, 0.95, 1, 0.16); }
  const tgt = missionTarget();
  if (tgt) { const [x, z] = tgt, y = Math.max(0, S.groundY(Math.floor(x), Math.floor(z))); decal(x, y + 0.06, z, 1.6 + Math.sin(clock * 3) * 0.12 * RMk, 1, 0.8, 0.3, 0.9, 1, 0.1);
    for (let k = 0; k < 5; k++) decal(x, y + 0.6 + ((clock * 0.8 + k / 5) % 1) * 2.4 * RMk + k * 0.45 * (1 - RMk), z, 0.13, 1, 0.9, 0.5, 0.9, 4); }
  // live paths and goal markers
  const march = G.RM ? 0 : (clock * 0.6) % 0.3;
  for (const u of G.units) if (u.moving && u.goal >= 0) {
    if (u.pi < u.path.length) dots(polyFrom(u.x, u.z, u.path, u.pi), u.modes.slice(u.pi), u.col.map(c => c * 0.8), 0.95, 0.075, 0.3 - march);
    const gx = cxk(u.goal), gz = czk(u.goal), gy = hY(gx, gz), p = G.RM ? 0 : Math.sin(clock * 6) * 0.05;
    decal(gx, gy, gz, 0.4 + p, u.col[0], u.col[1], u.col[2], 0.95, 1, 0.22);
    decal(gx, gy, gz, 0.1, u.col[0] * 0.8, u.col[1] * 0.8, u.col[2] * 0.8, 1, 3);
  }
  // what each gatherer works on: a small ring in its colour
  for (const u of G.units) if (u.job?.type === 'gather') { const n = u.job.node; decal(n.i + 0.5, S.groundY(n.i, n.j) + 0.07, n.j + 0.5, 0.62, u.col[0], u.col[1], u.col[2], 0.7, 1, 0.08); }
  // the preview: white dots, a target ring at the hovered tile
  for (const it of previews) if (it.p) dots(polyFrom(it.u.x, it.u.z, it.p.cells, 0), it.p.modes, [1, 1, 1], 0.95, 0.085, 0.3 - march);
  if ((previews.length || placing) && hoverCell >= 0) {
    const x = cxk(hoverCell), z = czk(hoverCell), y = hY(x, z), p = G.RM ? 0 : Math.sin(clock * 5) * 0.04;
    const ok = !placing || S.canPlace(placing, hoverCell);
    decal(x, y + 0.01, z, 0.44 + p, ok ? 1 : 1, ok ? 1 : 0.45, ok ? 1 : 0.42, 0.9, 1, 0.16);
  }
  for (const r of S.rings) if (r.t >= 0) { const f = r.t / 0.6; decal(r.x, r.y ?? 0.06, r.z, r.size * (0.4 + f), r.col[0], r.col[1], r.col[2], (1 - f) * 0.9, 1, 0.1); }
  for (const p of S.parts) if (p.life > 0) { const f = p.life / p.max; decal(p.x, p.y, p.z, p.size * (0.4 + f), p.col[0], p.col[1], p.col[2], Math.min(1, f * 1.5), 4); }
  for (const b of S.bolts) { const f = b.t / 0.35; for (let k = 0; k <= 6; k++) { const s = k / 6; if (s > f + 0.3 || s < f - 0.3) continue; decal(b.x0 + (b.x1 - b.x0) * s, b.y0 + (b.y1 - b.y0) * s + Math.sin(s * Math.PI) * 0.8, b.z0 + (b.z1 - b.z0) * s, 0.18, 1, 0.95, 0.55, 1, 4); } }
  // hearts: little bars over anyone hurt
  for (const u of G.units) if (u.hp < u.maxHp - 0.05) decal(u.x, u.gy + 1.45 + u.flyV * 0.6, u.z, 0.36, HP_COL[0], HP_COL[1], HP_COL[2], 0.95, 6, u.hp / u.maxHp);
  for (const m of G.mobs) if (m.hp < m.max - 0.05) decal(m.x, m.y + 1.1, m.z, 0.36, 0.72, 0.55, 1.0, 0.95, 6, m.hp / m.max);
  if (G.mode === 'colony' && G.hut.hp < G.hut.max - 0.5) decal(G.hut.x, 2.9 + (G.hut.level >= 2 ? 0.6 : 0), G.hut.z, 0.8, HP_COL[0], HP_COL[1], HP_COL[2], 0.95, 6, G.hut.hp / G.hut.max);
}
const SPROUT_SCALE = 1.28;
function drawSprout(u, x, y, z, yaw, sq, spin, flyV) {
  const sy = 1 - sq * 0.22 + (u.moving && !G.RM && !flyV ? Math.sin(u.hop * 2) * 0.03 : 0), sxz = 1 + sq * 0.16;
  const Sc = SPROUT_SCALE, traits = u.traits || [];
  const lunge = u.atk ? Math.sin(G.clock * 18) * 0.06 * u.atk : 0;
  x += Math.sin(yaw) * lunge; z += Math.cos(yaw) * lunge;
  const hurt = G.clock - (u.hurtT ?? -9) < 0.25;
  if (hurt) { gl.uniform1f(progMesh.u.uLift, 0.3); gl.uniform3f(progMesh.u.uTint, 1, 0.3, 0.3); }
  if (traits.includes('climb')) gl.uniform4f(progMesh.u.uFoot, C.boot[0], C.boot[1], C.boot[2], 1); else gl.uniform4f(progMesh.u.uFoot, 0, 0, 0, 0);
  model(M, x, y, z, yaw, sxz * Sc, sy * Sc, sxz * Sc); gl.uniformMatrix4fv(progMesh.u.uM, false, M); gl.uniform3fv(progMesh.u.uBody, u.col);
  gl.bindVertexArray(sproutMesh.vao); gl.drawArrays(gl.TRIANGLES, 0, sproutMesh.n);
  for (const t of traits) { const g = gear[t]; if (!g) continue; gl.bindVertexArray(g.vao); gl.drawArrays(gl.TRIANGLES, 0, g.n); }
  gl.uniform4f(progMesh.u.uFoot, 0, 0, 0, 0);
  const ls = (1 + flyV * 0.9) * Sc * (traits.includes('fly') ? 1.5 : 1);
  model(M, x, y + 0.79 * sy * Sc, z, yaw + spin, ls, Sc, ls); gl.uniformMatrix4fv(progMesh.u.uM, false, M);
  gl.bindVertexArray(leafMesh.vao); gl.drawArrays(gl.TRIANGLES, 0, leafMesh.n);
  if (hurt) { gl.uniform1f(progMesh.u.uLift, u.sel ? 0.05 : 0); gl.uniform3f(progMesh.u.uTint, 1, 1, 1); }
}
const lights = new Float32Array(32);
function fillLights() {
  lights.fill(0);
  const L = [[G.hut.x, G.hut.z, 5.5, 1.0]];
  for (const b of G.buildings) if (b.t === 'lantern') L.push([b.i + 0.5, b.j + 0.5, 6, 1.2]); else if (b.t === 'outpost') L.push([b.i + 0.5, b.j + 0.5, 3.4, 0.7]);
  L.sort((a, b) => Math.hypot(a[0] - cam.x, a[1] - cam.z) - Math.hypot(b[0] - cam.x, b[1] - cam.z));
  L.slice(0, 8).forEach((l, k) => lights.set(l, k * 4));
}
function render() {
  resize();
  syncWorld();
  gl.viewport(0, 0, W, Hh);
  gl.clearColor(0.99, 0.88, 0.8, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  setupCamera();
  updateVisible();
  const night = G.mode === 'colony' ? G.nightF : 0;
  fillLights();
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  gl.useProgram(progSky.p); gl.uniform1f(progSky.u.uAsp, W / Hh); gl.uniform1f(progSky.u.uNight, night); gl.uniform1f(progSky.u.uTime, G.clock);
  gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
  // tiles, one instanced draw per chunk
  gl.useProgram(progTile.p);
  gl.uniformMatrix4fv(progTile.u.uVP, false, VP); gl.uniform1f(progTile.u.uTime, G.clock); gl.uniform3fv(progTile.u.uSun, SUN); gl.uniform1f(progTile.u.uRM, G.RM ? 1 : 0);
  gl.uniform1f(progTile.u.uNight, night); gl.uniform4fv(progTile.u.uLights, lights);
  const hasSel = G.units.some(u => u.sel);
  if (hoverCell >= 0 && lastPointer === 'mouse' && G.state === 'play' && !modal) {
    const ok = placing ? S.canPlace(placing, hoverCell) : (G.world.flags(ki(hoverCell), kj(hoverCell)) & (F.LAND | F.WATER | F.LAVA)) || G.hut.cells.has(hoverCell) || !!G.world.node(ki(hoverCell), kj(hoverCell));
    gl.uniform4f(progTile.u.uHover, cxk(hoverCell), czk(hoverCell), 0, hasSel || placing ? 0.9 : 0.45);
    gl.uniform3fv(progTile.u.uHoverCol, placing && ok ? [1, 0.85, 0.4] : ok ? [1, 1, 1] : [1, 0.42, 0.4]);
  } else gl.uniform4f(progTile.u.uHover, 1e6, 1e6, 0, 0);
  for (const ch of visible) {
    const g = ch.gpu;
    if (g.dirty) { gl.bindBuffer(gl.ARRAY_BUFFER, g.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, g.inst); g.dirty = false; }
    gl.bindVertexArray(g.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, TILE_N, g.n);
  }
  // meshes
  gl.useProgram(progMesh.p);
  gl.uniformMatrix4fv(progMesh.u.uVP, false, VP); gl.uniform3fv(progMesh.u.uSun, SUN); gl.uniform1f(progMesh.u.uEmis, 0); gl.uniform1f(progMesh.u.uLift, 0);
  gl.uniform1f(progMesh.u.uAlpha, 1); gl.uniform3f(progMesh.u.uBody, 1, 1, 1); gl.uniform3f(progMesh.u.uTint, 1, 1, 1); gl.uniform4f(progMesh.u.uFoot, 0, 0, 0, 0);
  gl.uniform1f(progMesh.u.uNight, night); gl.uniform4fv(progMesh.u.uLights, lights);
  model(M, 0, 0, 0, 0, 1, 1, 1); gl.uniformMatrix4fv(progMesh.u.uM, false, M);
  for (const ch of visible) if (ch.gpu.props && ch.gpu.props.n) { gl.bindVertexArray(ch.gpu.props.vao); gl.drawArrays(gl.TRIANGLES, 0, ch.gpu.props.n); }
  if (extraMesh) { gl.bindVertexArray(extraMesh.vao); gl.drawArrays(gl.TRIANGLES, 0, extraMesh.n); }
  if (hutMeshLevel !== G.hut.level) { const g = new Geo(); hutGeo(g, G.hut.x, G.hut.z, G.hut.level); hutMesh = g.mesh(hutMesh); hutMeshLevel = G.hut.level; }
  const hutHit = G.mode === 'colony' && G.clock - G.hut.hitT < 0.2;
  if (hutHit) { gl.uniform1f(progMesh.u.uLift, 0.25); gl.uniform3f(progMesh.u.uTint, 1, 0.4, 0.4); }
  gl.bindVertexArray(hutMesh.vao); gl.drawArrays(gl.TRIANGLES, 0, hutMesh.n);
  if (hutHit) { gl.uniform1f(progMesh.u.uLift, 0); gl.uniform3f(progMesh.u.uTint, 1, 1, 1); }
  // clouds below the colony's edges
  if (G.mode === 'colony') {
    gl.bindVertexArray(cloudMesh.vao);
    const sp = 9, gx0 = Math.floor(cam.x / sp), gz0 = Math.floor(cam.z / sp);
    for (let gz = gz0 - 4; gz <= gz0 + 4; gz++) for (let gx = gx0 - 4; gx <= gx0 + 4; gx++) {
      const h = hash2(gx, gz, 5); if (h > 0.32) continue;
      const x = gx * sp + hash2(gx, gz, 6) * sp + Math.sin(G.clock * 0.05 + h * 20) * 1.5 * (G.RM ? 0 : 1), z = gz * sp + hash2(gx, gz, 7) * sp;
      model(M, x, -2.2 - h * 4, z, h * 6, 1 + h * 2, 1 + h, 1 + h * 2); gl.uniformMatrix4fv(progMesh.u.uM, false, M); gl.drawArrays(gl.TRIANGLES, 0, cloudMesh.n);
    }
  }
  // the tutorial's glowing seeds
  gl.uniform1f(progMesh.u.uEmis, 0.45);
  if (G.mode === 'tut') {
    gl.bindVertexArray(items.seed.vao);
    for (const ch of G.world.chunks.values()) for (const n of ch.nodes.values()) if (n.amt > 0) {
      const x = n.i + 0.5, z = n.j + 0.5, y = 0.04 + (G.RM ? 0 : Math.sin(G.clock * 2.6 + n.i * 1.7) * 0.06);
      model(M, x, y, z, G.clock * 0.8 + n.j, 1.25, 1.25, 1.25); gl.uniformMatrix4fv(progMesh.u.uM, false, M); gl.drawArrays(gl.TRIANGLES, 0, items.seed.n);
    }
  }
  // what the sprouts carry
  for (const u of G.units) if (u.carry) {
    const it = items[u.carry.res]; gl.bindVertexArray(it.vao);
    for (let k = 0; k < u.carry.n; k++) {
      const sc = (0.85 + u.lift * 0.3) * (u.carry.res === 'seed' ? 1 : 1.15);
      model(M, u.x, u.gy + 1.24 + u.hopY + u.flyV * 0.6 + k * 0.28 + Math.sin(G.clock * 5) * 0.03 * (G.RM ? 0 : 1), u.z, G.clock * 0.8 + u.k + k, sc, sc, sc);
      gl.uniformMatrix4fv(progMesh.u.uM, false, M); gl.drawArrays(gl.TRIANGLES, 0, it.n);
    }
  }
  gl.uniform1f(progMesh.u.uEmis, 0);
  for (const u of G.units) {
    gl.uniform1f(progMesh.u.uLift, u.sel ? 0.05 : 0);
    drawSprout(u, u.x, u.gy + u.hopY + u.flyV * 0.6, u.z, u.yaw, u.squash, u.spin, u.flyV);
  }
  gl.uniform1f(progMesh.u.uLift, 0);
  // monsters
  for (const m of G.mobs) {
    const mesh = mobMeshes[m.type], hit = G.clock - m.hitT < 0.15;
    const born = clamp((G.clock - m.born) * 2.5, 0, 1), fade = 1 - clamp(m.fade / 1.2, 0, 1), s = 1.15 * born * fade;
    if (s <= 0.01) continue;
    const bob = m.type === 'gloom' ? 0.25 + Math.sin(m.bob * 3) * 0.08 * (G.RM ? 0 : 1) : Math.abs(Math.sin(m.bob * 7)) * 0.04 * (G.RM ? 0 : 1);
    const lunge = Math.sin(m.atk * Math.PI) * 0.18;
    gl.uniform1f(progMesh.u.uLift, hit ? 0.4 : 0);
    model(M, m.x + Math.sin(m.yaw) * lunge, m.y + bob, m.z + Math.cos(m.yaw) * lunge, m.yaw, s, s * (1 + Math.sin(m.bob * 5) * 0.04 * (G.RM ? 0 : 1)), s);
    gl.uniformMatrix4fv(progMesh.u.uM, false, M); gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
  }
  gl.uniform1f(progMesh.u.uLift, 0);
  // decals and sparkles
  buildDecals();
  const hp = clamp(1 - (G.clock - G.hut.pulse) * 2, 0, 1);
  if (hp > 0) decal(G.hut.x, 0.06, G.hut.z, 1.4 + (1 - hp) * 1.2, 1, 0.85, 0.4, hp * 0.8, 1, 0.12);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  gl.useProgram(progDec.p); gl.uniformMatrix4fv(progDec.u.uVP, false, VP); gl.uniform3fv(progDec.u.uR, camS); gl.uniform3fv(progDec.u.uU, camU);
  gl.bindVertexArray(dec.vao); gl.bindBuffer(gl.ARRAY_BUFFER, dec.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dec.data, 0, dec.n * 12);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, dec.n);
  // the ghost runs the previewed route ahead of the real sprout
  placeGhost();
  if (ghost.on) {
    gl.useProgram(progMesh.p); gl.uniform1f(progMesh.u.uAlpha, 0.42); gl.uniform1f(progMesh.u.uLift, 0.12);
    drawSprout(ghost.u, ghost.x, ghost.y, ghost.z, ghost.yaw, 0, G.clock * 12, ghost.y > 0.3 ? 1 : 0);
    gl.uniform1f(progMesh.u.uAlpha, 1); gl.uniform1f(progMesh.u.uLift, 0);
  }
  gl.depthMask(true); gl.disable(gl.BLEND);
  gl.bindVertexArray(null);
}

// ---------- camera and preview each frame ----------
const keys = new Set();
function stepCamera(dt) {
  let mx = 0, my = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx--; if (keys.has('KeyD') || keys.has('ArrowRight')) mx++;
  if (keys.has('KeyW') || keys.has('ArrowUp')) my++; if (keys.has('KeyS') || keys.has('ArrowDown')) my--;
  if (mx || my) {
    if (view === 2) setView(0);
    const r = groundRight(), u = groundUp(), s = cam.d * 0.9 * dt; panBy((r[0] * mx + u[0] * my) * s, (r[1] * mx + u[1] * my) * s);
  }
  if (view === 2) { const f = G.units.find(u => u.sel) || G.units[0]; if (f) { cam.tx = f.x; cam.tz = f.z; } }
  const k = G.RM ? 30 : 8, v = VIEWS[view];
  cam.x = damp(cam.x, cam.tx, k, dt); cam.z = damp(cam.z, cam.tz, k, dt); cam.d = damp(cam.d, cam.td, k, dt);
  cam.pitch = damp(cam.pitch, v.pitch, k * 0.7, dt); cam.yaw = damp(cam.yaw, v.yaw, k * 0.7, dt);
}
function updatePreview() {
  const sel = S.selected().slice(0, 4);
  const key = `${hoverCell}|${sel.map(u => u.id + ':' + u.cell).join(',')}|${G.policy}|${G.tradeoff}|${G.world.version}|${placing}`;
  if (key === previewKey) return;
  previewKey = key;
  if (hoverCell < 0 || !sel.length || G.state !== 'play' || lastPointer !== 'mouse' || placing || modal) { setPreview([]); return; }
  const f = G.world.flags(ki(hoverCell), kj(hoverCell));
  if (!(f & (F.LOW | F.LAND)) && !G.hut.cells.has(hoverCell) && !G.world.node(ki(hoverCell), kj(hoverCell))) { setPreview([]); return; }
  const list = S.assign(sel, hoverCell);
  setPreview(list);
  if (list.length) showPlanTable(list[0].u, list[0].goal);
}
const planRows = [...document.querySelectorAll('.plan tr.row')];
function showPlanTable(u, goal) {
  $('#planFor').textContent = tr('planFor', { n: G.units.indexOf(u) + 1 });
  for (const row of planRows) {
    const pol = row.dataset.p, p = goal >= 0 ? S.planFor(u, goal, pol) : null, ok = p && p.energy <= u.en + 0.01;
    row.querySelector('.t').textContent = p ? `${p.time.toFixed(1)} s` : '–';
    row.querySelector('.e').textContent = p ? String(Math.round(p.energy)) : '–';
    row.classList.toggle('na', !ok); row.classList.toggle('on', pol === G.policy);
  }
}
function setPolicy(p) { G.policy = p; previewKey = ''; for (const row of planRows) row.classList.toggle('on', row.dataset.p === p); }

// ---------- HUD ----------
const fmt = s => { s = Math.max(0, Math.ceil(s)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
const fmtT = s => `${(s / 60) | 0}:${(s % 60).toFixed(1).padStart(4, '0')}`;
let toastT = 0;
function toast(msg, sec = 2) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); toastT = sec; }
hooks.toast = (m, sec) => toast(typeof m === 'string' ? tr(m) : tr(m.k, m.v), sec);
const bump = el => { if (G.RM || !el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); };
function hudRes(which) {
  if (G.mode === 'tut') { $('#seeds').textContent = G.tut.delivered; $('#seedTotal').textContent = G.tut.total; if (which) bump($('#seedPill')); return; }
  const col = G.col; if (!col) return;
  $('#seeds').textContent = fmtNum(col.res.seed);
  let any = false;
  for (const el of document.querySelectorAll('#resPills .pill')) {
    const r = el.dataset.r, on = col.seen[r] || col.res[r] > 0;
    el.hidden = !on; el.querySelector('b').textContent = fmtNum(col.res[r]);
    el.title = tr(RES_KEY[r]); any ||= on;
  }
  document.body.classList.toggle('hasres', any);
  if (which && which !== true) bump(which === 'seed' ? $('#seedPill') : $(`#resPills [data-r="${which}"]`));
  $('#scoreVal').textContent = tr('score', { s: fmtNum(S.score()) });
}
hooks.hud = which => { hudRes(which); fillCard(); if (panelKind) renderPanel(); };
// ---------- the crew bar ----------
const crewBar = $('#crew'), mates = $('#mates');
let mateBtns = [];
function rebuildCrew() {
  mates.textContent = '';
  mateBtns = G.units.map((u, n) => {
    const b = document.createElement('button');
    b.className = 'mate'; b.style.setProperty('--c', CREW_CSS[u.k % CREW_CSS.length]);
    b.innerHTML = `${n + 1}<span class="seed"></span><span class="tr">${(u.traits || []).map(t => ICON[t]).join('')}</span><span class="en"><i></i></span><span class="hp"><i></i></span>`;
    b.setAttribute('aria-label', `${n + 1}${u.traits.length ? ' · ' + u.traits.map(t => tr(S.traitName(t))).join(' · ') : ''}`);
    let lastTap = 0;
    b.addEventListener('click', e => {
      e.stopPropagation(); audio();
      if (e.shiftKey || e.ctrlKey || e.metaKey) u.sel = !u.sel; else G.units.forEach(v => v.sel = v === u);
      if (performance.now() - lastTap < 350) lookAtPoint(u.x, u.z);
      lastTap = performance.now(); sfx.sel(u.k); updateCrewBar(); canvas.focus({ preventScroll: true });
    });
    mates.appendChild(b); b._u = u; b._en = b.querySelector('.en i'); b._hp = b.querySelector('.hp i'); b._ev = -1; b._hv = -1;
    return b;
  });
  updateCrewBar();
}
hooks.crew = () => { if (mateBtns.length !== G.units.length || mateBtns.some((b, n) => b._u !== G.units[n] || b._t !== G.units[n].traits.join())) rebuildCrew(); else updateCrewBar(); mateBtns.forEach(b => b._t = b._u.traits.join()); };
function updateCrewBar() {
  mateBtns.forEach(b => { const u = b._u; b.classList.toggle('sel', u.sel); b.classList.toggle('carry', !!u.carry); b.setAttribute('aria-pressed', String(u.sel));
    b.style.setProperty('--cc', u.carry ? ({ seed: '#ffb938', wood: '#c4855c', stone: '#bdb7cf', pearl: '#ffe3ee', crystal: '#7fd6f0', ember: '#ff8a4a' })[u.carry.res] : '#ffb938'); });
  previewKey = '';
  if (card) fillCard();
}
function selectAll() { G.units.forEach(u => u.sel = true); sfx.sel(2); updateCrewBar(); }
$('#allBtn').addEventListener('click', e => { e.stopPropagation(); audio(); selectAll(); canvas.focus({ preventScroll: true }); });
$('#homeBtn').addEventListener('click', e => { e.stopPropagation(); audio(); if (G.state === 'play') S.sendHome(S.selected()); canvas.focus({ preventScroll: true }); });
$('#skillBtn').addEventListener('click', e => { e.stopPropagation(); audio(); openPanel('skills'); });
$('#buildBtn').addEventListener('click', e => { e.stopPropagation(); audio(); openPanel('build'); });
function stepHud(dt) {
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('#toast').classList.remove('show'); }
  for (const b of mateBtns) {
    const u = b._u, ev = Math.round(u.en), hv = Math.round(u.hp / u.maxHp * 50);
    if (ev !== b._ev) { b._ev = ev; b._en.style.transform = `scaleX(${ev / MAX_E})`; }
    if (hv !== b._hv) { b._hv = hv; b._hp.style.transform = `scaleX(${hv / 50})`; b.classList.toggle('hurt', hv < 50); }
    const f = u.mode === 1; if (b.classList.contains('fly') !== f) b.classList.toggle('fly', f);
  }
  placeCard();
  miniT -= dt;
  if (miniT <= 0 && mini.offsetParent) { miniT = G.mode === 'colony' ? 0.3 : 0.2; drawMini(); }
  const tp = $('#timePill');
  let txt, low = false;
  if (G.mode === 'tut') { txt = ICON.clock + fmt(G.tut.timeLeft); low = G.state === 'play' && G.tut.timeLeft < 15; tp.style.removeProperty('--p'); }
  else if (G.col) {
    const len = S.dayLen(), night = G.col.night;
    txt = (night ? ICON.moon : ICON.sun) + tr(night ? 'night' : 'day', { n: G.col.day });
    tp.style.setProperty('--p', `${(night ? 1 - (G.col.dayT - len) / S.NIGHT_LEN : 1 - G.col.dayT / len) * 100}%`);
    tp.classList.toggle('nite', night);
  }
  if (tp._t !== txt) { tp.innerHTML = txt; tp._t = txt; }
  tp.classList.toggle('low', low);
  misT -= dt; if (misT <= 0 && G.mode === 'colony') { misT = 0.5; updateMissionBars(); hudRes(); }
  placeArrow();
  if (tipT > 0) { tipT -= dt; if (tipT <= 0) hideTip(); }
}

// ---------- missions panel ----------
let misT = 0;
function missionText(m) {
  switch (m.kind) {
    case 'bring': return tr('mBring', { n: m.n, r: tr(RES_KEY[m.res]) });
    case 'spawn': return tr('mSpawn'); case 'upgrade': return tr('mUpgrade'); case 'night': return tr('mNightM');
    case 'build': return tr('mBuild', { b: tr(S.buildName(m.what)) }); case 'reach': return tr('mReach');
    case 'regions': return tr('mRegions', { n: m.n }); case 'kills': return tr('mKills', { n: m.n }); case 'hut': return tr('mHut', { n: m.n });
  }
  return '';
}
const rewardHtml = r => Object.entries(r).filter(([, n]) => n > 0).map(([k, n]) => resChip(k, '+' + n)).join('');
function renderMissions() {
  const list = $('#misList');
  if (G.mode !== 'colony' || !G.col) { list.textContent = ''; return; }
  list.innerHTML = G.col.missions.active.map((m, n) => `<li data-n="${n}"${m.target ? ' class="go"' : ''}><span class="mt">${missionText(m)}</span><span class="mp"><span class="mb"><i></i></span><span class="mc"></span></span><span class="mr">${rewardHtml(m.reward)}</span></li>`).join('');
  $('#misCount').textContent = tr('missionsDone', { n: G.col.missions.done });
  updateMissionBars();
}
function updateMissionBars() {
  if (!G.col) return;
  const lis = [...document.querySelectorAll('#misList li')];
  G.col.missions.active.forEach((m, n) => {
    const li = lis[n]; if (!li) return;
    const p = Math.min(S.progress(m), m.n);
    li.querySelector('.mb i').style.transform = `scaleX(${p / m.n})`;
    const t = m.n > 1 ? `${p}/${m.n}` : ''; const c = li.querySelector('.mc'); if (c.textContent !== t) c.textContent = t;
  });
}
$('#misList').addEventListener('click', e => {
  const li = e.target.closest('li'); if (!li || !G.col) return;
  const m = G.col.missions.active[+li.dataset.n];
  if (m?.target) { lookAtPoint(m.target[0] + 0.5, m.target[1] + 0.5); if (view === 2) setView(0); }
});
$('#misHead').addEventListener('click', e => { e.stopPropagation(); document.body.classList.toggle('misOpen'); });
hooks.mission = m => { toast(tr('missionDone', { r: Object.entries(m.reward).filter(([, n]) => n > 0).map(([k, n]) => `+${n} ${tr(RES_KEY[k])}`).join(' ') }), 2.6); renderMissions(); burst2(); };
function burst2() { S.burst(G.hut.x, 2.2, G.hut.z, 20, C.seedHi, 2.4, 0.13); S.ripple(G.hut.x, G.hut.z, 7, 0.22, C.pad); }
function missionTarget() {
  if (G.mode !== 'colony' || !G.col) return null;
  const m = G.col.missions.active.find(m => m.target); return m ? [m.target[0] + 0.5, m.target[1] + 0.5] : null;
}
function placeArrow() {
  const el = $('#arrow'), t = missionTarget();
  if (!t || G.state !== 'play') { if (!el.hidden) el.hidden = true; return; }
  const [sx, sy] = toScreen(t[0], 0.5, t[1]), m = 46;
  const inside = sx > m && sx < innerWidth - m && sy > 70 && sy < innerHeight - 100;
  if (inside) { if (!el.hidden) el.hidden = true; return; }
  el.hidden = false;
  const cx = innerWidth / 2, cy = innerHeight / 2, a = Math.atan2(sy - cy, sx - cx);
  const kx = (innerWidth / 2 - m) / Math.abs(Math.cos(a) || 1e-6), ky = (innerHeight / 2 - 90) / Math.abs(Math.sin(a) || 1e-6), k = Math.min(kx, ky);
  let ax = cx + Math.cos(a) * k, ay = cy + Math.sin(a) * k;
  const mr = $('#missions').getBoundingClientRect();   // keep clear of the missions panel
  if (mr.width && ax < mr.right + 24 && ay < mr.bottom + 24) { if (Math.abs(Math.sin(a)) > 0.7) ax = mr.right + 28; else ay = mr.bottom + 28; }
  el.style.transform = `translate(${(ax - 20) | 0}px, ${(ay - 20) | 0}px)`;
  el.querySelector('i').style.transform = `rotate(${a}rad)`;
}
$('#arrow').addEventListener('click', e => { e.stopPropagation(); const t = missionTarget(); if (t) { lookAtPoint(t[0], t[1]); if (view === 2) setView(0); } });

// ---------- tips at the moment a mechanic first shows up ----------
let tipNow = null, tipT = 0;
const tipQueue = [];
let globalTips = new Set();
try { globalTips = new Set(JSON.parse(localStorage.getItem('sproutcrew.tips') || '[]')); } catch { }
const TIP_KEY = { colony: 'tipColony', gather: 'tipGather', spawn: 'tipSpawn', skill: 'tipSkill', night: 'tipNight', monster: 'tipMonster', hurt: 'tipHurt',
  sea: 'tipSea', mountain: 'tipMountain', lava: 'tipLava', build: 'tipBuild', region: 'tipRegion' };
hooks.tip = id => {
  if (G.mode !== 'colony' || !G.col || G.state !== 'play') return;
  if (G.col.tips.includes(id) || globalTips.has(id) || tipNow === id || tipQueue.includes(id)) return;
  G.col.tips.push(id); globalTips.add(id);
  try { localStorage.setItem('sproutcrew.tips', JSON.stringify([...globalTips])); } catch { }
  if (tipNow) tipQueue.push(id); else showTip(id);
};
function showTip(id, again) {
  tipNow = id; $('#tipText').textContent = tr(TIP_KEY[id]); $('#tip').classList.add('show');
  if (!again) { tipT = 14; sfx.sel(3); }
}
function hideTip() { $('#tip').classList.remove('show'); tipNow = null; tipT = 0; if (tipQueue.length) setTimeout(() => { if (!tipNow && tipQueue.length) showTip(tipQueue.shift()); }, 400); }
$('#tipOk').addEventListener('click', e => { e.stopPropagation(); hideTip(); canvas.focus({ preventScroll: true }); });
hooks.region = ch => { toast(tr('regionNew', { n: G.world.revealedCount }), 1.6); };

// ---------- info cards on things in the world ----------
const cardEl = $('#card');
let card = null;   // { type, c, x, y, z, ... }
function propAt(c) {
  if (c < 0) return null;
  const w = G.world, i = ki(c), j = kj(c), ch = w.at(i, j), l = w.l;
  if (!ch.revealed || ch.kind[l] === K.VOID) return null;
  const y = S.groundY(i, j), x = i + 0.5, z = j + 0.5;
  if (G.hut.cells.has(c) || (G.mode === 'tut' && ch.kind[l] === K.PAD)) return { type: 'hut', c, x: G.hut.x, y: 2.2, z: G.hut.z };
  const n = ch.nodes.get(l);
  if (n) return n.type === 'tseed' ? (n.amt > 0 ? { type: 'seed', c, x, y: 0.7, z } : null) : { type: 'node', n, c, x, y: y + 0.9, z };
  const mod = w.mods.get(c);
  if (mod && BUILD[mod] && mod !== 'bridge' && mod !== 'path') return { type: 'building', what: mod, c, x, y: y + 1.2, z };
  const p = ch.prop[l];
  if (G.mode === 'tut') {
    if (ch.kind[l] === K.WATER) return { type: 'block', name: 'cPond', c, x, y: 0.7, z };
    const name = { [P.HEDGE]: 'cHedge', [P.ROCK]: 'cRock', [P.MUSH]: 'cMush', [P.TREE]: 'cTree', [P.BLOSSOM]: 'cTree' }[p];
    return name ? { type: p === P.TREE || p === P.BLOSSOM ? 'tree' : 'block', name, c, x, y: name === 'cTree' ? 1.6 : 0.7, z } : null;
  }
  if (ch.kind[l] === K.WATER) return { type: 'terrain', name: 'cSea', text: 'cSeaText', c, x, y: 0.5, z };
  if (ch.kind[l] === K.LAVA) return { type: 'terrain', name: 'cLava', text: 'cLavaText', c, x, y: 0.5, z };
  if (ch.lvl[l] >= 2) return { type: 'terrain', name: 'cCliff', text: 'cCliffText', c, x, y: y + 0.6, z };
  return null;
}
function propFromScreen(px, py) {
  const [hx, hy, k] = toScreen(G.hut.x, 0.95, G.hut.z);
  if (Math.hypot(px - hx, py - hy) < k * 1.05) return propAt([...G.hut.cells][0]);
  const m = G.mode === 'colony' && mobAt(px, py);
  if (m) return { type: 'mob', m, x: m.x, y: m.y + 1.2, z: m.z };
  return propAt(cellFromScreen(px, py));
}
function setAct(el, text, ok = true) { el.textContent = text; el.disabled = !ok; el.hidden = !text; }
function fillCard() {
  if (!card) return;
  const t = card.type, sel = S.selected().length > 0, act = cardEl.querySelector('.act'), act2 = cardEl.querySelector('.act2');
  let tag = '', title = '', text = '', tagCol = 'var(--leaf)';
  setAct(act, ''); setAct(act2, '');
  if (t === 'hut' && G.mode === 'tut') { tag = tr('cHutTag'); title = tr('cHut'); text = tr('cHutText', { a: G.tut.delivered, b: G.tut.total }); setAct(act, tr('cHutAct')); tagCol = 'var(--coral)'; }
  else if (t === 'hut') {
    tag = tr('cHutTag'); title = tr('cHutCol'); tagCol = 'var(--coral)';
    text = tr('cHutColText', { a: Math.ceil(G.hut.hp), b: G.hut.max, l: G.hut.level, n: G.units.length, c: S.hutCap() });
    const cost = S.spawnCost();
    setAct(act, tr('spawn', { n: cost }), G.col.res.seed >= cost && G.units.length < S.hutCap());
    const next = S.HUT[G.hut.level + 1];
    if (next) setAct(act2, `${tr('growHut')} (${costText(next.cost)})`, S.has(next.cost));
  } else if (t === 'seed') { tag = tr('cSeedTag'); title = tr('cSeed'); text = tr('cSeedText'); setAct(act, G.units.some(u => !u.carry) ? tr('cSeedAct') : ''); tagCol = 'var(--gold)'; }
  else if (t === 'block') { tag = tr('cBlockTag'); title = tr(card.name); text = tr('cBlockText'); setAct(act, sel ? tr('cAct') : ''); }
  else if (t === 'tree') { tag = tr('cBlockTag'); title = tr('cTree'); text = tr('cTreeText'); }
  else if (t === 'node') {
    const n = card.n, need = NODE[n.type].need;
    tag = tr(RES_KEY[n.res]); title = tr(NODE_KEY[n.type]); tagCol = 'var(--gold)';
    text = n.amt > 0 ? tr('nodeText', { a: n.amt, r: tr(RES_KEY[n.res]) }) : tr('nodeEmpty');
    if (need) text += ' ' + tr('needs', { t: tr(S.traitName(need)) });
    setAct(act, n.amt > 0 ? tr(sel ? 'gatherAct' : 'gatherNear') : '');
  } else if (t === 'mob') {
    const m = card.m, [nk, dk] = MOB_KEY[m.type];
    tag = tr('cMobTag'); title = tr(nk); text = `${tr(dk)} ${tr('mobHp', { a: Math.ceil(m.hp), b: Math.ceil(m.max) })}`; tagCol = '#8a5bd0';
    setAct(act, sel ? tr('attackAct') : '');
  } else if (t === 'building') {
    tag = tr('cBuildTag'); title = tr({ outpost: 'cOutpost', lantern: 'cLantern', garden: 'cGarden' }[card.what]); text = tr({ outpost: 'dOutpost', lantern: 'dLantern', garden: 'dGarden' }[card.what]);
  } else if (t === 'terrain') { tag = tr('cBlockTag'); title = tr(card.name); text = tr(card.text); setAct(act, sel ? tr('cAct') : ''); }
  cardEl.querySelector('.tag').textContent = tag; cardEl.querySelector('b').textContent = title; cardEl.querySelector('p').textContent = text;
  cardEl.querySelector('.tag').style.background = tagCol;
}
function openCard(info) { card = info; fillCard(); cardEl.classList.add('show'); placeCard(); sfx.sel(4); }
function closeCard() { card = null; cardEl.classList.remove('show'); }
function placeCard() {
  if (!card) return;
  if (card.type === 'mob') { if (card.m.dead) { closeCard(); return; } card.x = card.m.x; card.z = card.m.z; card.y = card.m.y + 1.2; }
  const [sx, sy] = toScreen(card.x, card.y, card.z), w = cardEl.offsetWidth, h = cardEl.offsetHeight;
  const x = clamp(sx - w / 2, 8, innerWidth - w - 8), y = clamp(sy - h - 14, 54, innerHeight - h - 70);
  cardEl.style.transform = `translate(${x | 0}px, ${y | 0}px)`;
}
cardEl.querySelector('.x').addEventListener('click', e => { e.stopPropagation(); closeCard(); canvas.focus({ preventScroll: true }); });
cardEl.addEventListener('pointerdown', e => e.stopPropagation());
const nearestFree = (c, ok = () => true) => {
  const free = G.units.filter(u => ok(u)).sort((a, b) => (!!a.job - !!b.job) || octile(a.cell, c) - octile(b.cell, c));
  return free[0] || null;
};
cardEl.querySelector('.act').addEventListener('click', e => {
  e.stopPropagation(); audio();
  if (!card || G.state !== 'play') { closeCard(); return; }
  const t = card.type;
  if (t === 'hut' && G.mode === 'tut') S.order(G.units.slice(), G.pads[0]);
  else if (t === 'hut') { const r = S.spawnSprout(); if (r) { toast(tr(r === 'notEnough' ? 'notEnough' : r, { x: tr('rSeed') }), 1.8); sfx.no(); } fillCard(); return; }
  else if (t === 'seed') {
    const best = nearestFree(card.c, u => !u.carry);
    if (best) { G.units.forEach(u => u.sel = u === best); updateCrewBar(); S.order([best], card.c); }
  } else if (t === 'node') {
    let list = S.selected();
    if (!list.length) { const b = nearestFree(card.c, u => { const need = NODE[card.n.type].need; return !need || u.traits.includes(need); }); if (b) { list = [b]; G.units.forEach(u => u.sel = u === b); updateCrewBar(); } }
    if (list.length) S.gather(list, card.n); else toast(tr('noneFree'), 1.6);
  } else if (t === 'mob') S.attack(S.selected(), card.m);
  else if (t === 'block' || t === 'terrain') { S.clearJobs(S.selected()); S.order(S.selected(), card.c); }
  closeCard(); canvas.focus({ preventScroll: true });
});
cardEl.querySelector('.act2').addEventListener('click', e => {
  e.stopPropagation(); audio();
  if (!card || G.state !== 'play') { closeCard(); return; }
  if (card.type === 'hut' && G.mode === 'colony') { const r = S.growHut(); if (r) { toast(tr(r, { x: tr(RES_KEY[S.missing(S.HUT[G.hut.level + 1]?.cost || {}) || 'wood']) }), 1.8); sfx.no(); } fillCard(); }
});

// ---------- skills and build panels (time stops while one is open) ----------
let panelKind = null, panelWho = null, modal = false;
function openPanel(kind) {
  if (G.mode !== 'colony' || G.state !== 'play') return;
  closeCard(); cancelPlacing();
  panelKind = kind; modal = true;
  if (kind === 'skills') panelWho = S.selected()[0] || G.units[0] || null;
  renderPanel(); $('#panel').classList.add('show');
  $('#panel .x').focus({ preventScroll: true });
}
function closePanel() { panelKind = null; modal = false; $('#panel').classList.remove('show'); canvas.focus({ preventScroll: true }); }
function renderPanel() {
  const grid = $('#pGrid'), who = $('#pWho');
  if (panelKind === 'skills') {
    $('#pTitle').textContent = tr('skills'); $('#pSub').textContent = tr('skillsSub');
    if (!panelWho || !G.units.includes(panelWho)) panelWho = G.units[0] || null;
    who.innerHTML = G.units.map((u, n) => `<button class="mate mini${u === panelWho ? ' sel' : ''}" data-n="${n}" style="--c:${CREW_CSS[u.k % CREW_CSS.length]}">${n + 1}<span class="tr">${u.traits.map(t => ICON[t]).join('')}</span></button>`).join('');
    who.hidden = false;
    if (!panelWho) { grid.innerHTML = `<p class="pnote">${tr('pickSprout')}</p>`; return; }
    grid.innerHTML = S.TRAITS.map(t => {
      const owned = panelWho.traits.includes(t), full = !owned && panelWho.traits.length >= S.MAX_TRAITS, cost = S.TRAIT_COST[t], ok = !owned && !full && S.has(cost);
      const state = owned ? `<span class="pstate on">${tr('owned')}</span>` : full ? `<span class="pstate">${tr('full')}</span>` : `<span class="pcost">${costChips(cost)}</span>`;
      return `<button class="opt${owned ? ' owned' : ''}" data-t="${t}" ${ok ? '' : 'aria-disabled="true"'}><span class="oi">${ICON[t]}</span><span class="ob"><b>${tr(S.traitName(t))}</b><small>${tr('d' + S.traitName(t).slice(1))}</small>${state}</span></button>`;
    }).join('');
  } else if (panelKind === 'build') {
    $('#pTitle').textContent = tr('build'); $('#pSub').textContent = tr('buildSub'); who.hidden = true; who.textContent = '';
    const has = S.builders().length > 0;
    grid.innerHTML = (has ? '' : `<p class="pnote">${tr('needBuilder')}</p>`) + Object.keys(BUILD).map(b => {
      const cost = BUILD[b].cost, ok = has && S.has(cost), nm = S.buildName(b);
      return `<button class="opt" data-b="${b}" ${ok ? '' : 'aria-disabled="true"'}><span class="oi">${ICON[b]}</span><span class="ob"><b>${tr(nm)}</b><small>${tr('d' + nm.slice(1))}</small><span class="pcost">${costChips(cost)}</span></span></button>`;
    }).join('');
  }
}
$('#pWho').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; panelWho = G.units[+b.dataset.n]; G.units.forEach(u => u.sel = u === panelWho); updateCrewBar(); renderPanel(); sfx.sel(panelWho.k); });
$('#pGrid').addEventListener('click', e => {
  const b = e.target.closest('button.opt'); if (!b) return;
  audio();
  if (b.dataset.t) {
    const t = b.dataset.t, r = S.learn(panelWho, t);
    if (r === 'notEnough') { toast(tr('notEnough', { x: tr(RES_KEY[S.missing(S.TRAIT_COST[t])]) }), 1.6); sfx.no(); }
    else if (!r) toast(tr('learned', { n: G.units.indexOf(panelWho) + 1, t: tr(S.traitName(t)) }), 2);
    renderPanel();
  } else if (b.dataset.b) {
    const what = b.dataset.b, cost = BUILD[what].cost;
    if (!S.builders().length) { toast(tr('needBuilder'), 2); sfx.no(); return; }
    if (!S.has(cost)) { toast(tr('notEnough', { x: tr(RES_KEY[S.missing(cost)]) }), 1.6); sfx.no(); return; }
    closePanel(); startPlacing(what);
  }
});
$('#panel .x').addEventListener('click', e => { e.stopPropagation(); closePanel(); });
$('#panel').addEventListener('pointerdown', e => { if (e.target.id === 'panel') closePanel(); e.stopPropagation(); });

// placing a building
let placing = null;
function startPlacing(what) { placing = what; showPlaceBar(); previewKey = ''; sfx.sel(2); }
function showPlaceBar() { const on = BUILD[placing].on; $('#placeText').textContent = `${tr(S.buildName(placing))}: ${tr(on === 'water' ? 'placeWater' : on === 'lava' ? 'placeLava' : 'placeLand')}`; $('#placeBar').classList.add('show'); }
function cancelPlacing() { if (!placing) return; placing = null; $('#placeBar').classList.remove('show'); previewKey = ''; }
function tryPlace(px, py) {
  const c = cellFromScreen(px, py);
  if (c < 0) return;
  const r = S.buildAt(placing, c);
  if (r) { toast(tr(r, { x: tr(RES_KEY[S.missing(BUILD[placing].cost) || 'wood']) }), 1.6); sfx.no(); return; }
  toast(tr('onTheWay'), 1.4);
  if (!(placing === 'bridge' || placing === 'path') || !S.has(BUILD[placing].cost)) cancelPlacing();
}
$('#placeCancel').addEventListener('click', e => { e.stopPropagation(); cancelPlacing(); canvas.focus({ preventScroll: true }); });

// ---------- minimap ----------
const mini = $('#mini'), mctx = mini.getContext('2d');
let miniT = 0;
const MINI_COL = { [K.GRASS]: '#bfe0a0', [K.GRASS2]: '#b2d896', [K.SAND]: '#f8dcae', [K.WATER]: '#8fd0e6', [K.PAD]: '#ffcf6e', [K.BASE]: '#9cc488', [K.BRIDGE]: '#d9a173', [K.FLOWER]: '#c6e3a6',
  [K.LAVA]: '#ff8a4a', [K.ROCK]: '#cbc3d8', [K.SNOW]: '#f6f3ff', [K.BASALT]: '#8d7590', [K.STONEPATH]: '#c9c3d6' };
const NODE_MINI = { seed: '#ffb938', wood: '#6faa72', pine: '#4f8f72', stone: '#a9a2bb', pearl: '#ffd6e4', crystal: '#63c7e8', ember: '#ff6a3a' };
let miniWin = { x0: 0, z0: 0, s: 1, w: 1, h: 1 };
function drawMini() {
  const W0 = mini.width, H0 = mini.height;
  mctx.fillStyle = '#f3dcc8'; mctx.fillRect(0, 0, W0, H0);
  const colony = G.mode === 'colony', cw = colony ? 56 : TUT_W, chh = colony ? Math.round(56 * H0 / W0) : TUT_H;
  const s = W0 / cw, x0 = colony ? Math.floor(cam.tx - cw / 2) : -TUT_W / 2, z0 = colony ? Math.floor(cam.tz - chh / 2) : -TUT_H / 2, oy = (H0 - chh * s) / 2;
  miniWin = { x0, z0, s, w: cw, h: chh, oy };
  const w = G.world;
  for (let j = z0; j < z0 + chh; j++) for (let i = x0; i < x0 + cw; i++) {
    const ch = w.peek(Math.floor(i / CS), Math.floor(j / CS)); if (!ch || !ch.revealed) continue;
    const l = (j - ch.cj * CS) * CS + (i - ch.ci * CS), k = ch.kind[l]; if (k === K.VOID) continue;
    const n = ch.nodes.get(l), p = ch.prop[l];
    let col = MINI_COL[k];
    if (n && n.type !== 'tseed') col = n.amt > 0 ? NODE_MINI[n.type] : col;
    else if (p === P.HUT) col = '#e98a6f'; else if (p === P.TREE || p === P.PALM) col = '#6faa72'; else if (p === P.BLOSSOM) col = '#f2a9ad'; else if (p === P.HEDGE) col = '#7cbf86'; else if (p === P.ROCK || p === P.SPIRE) col = '#c9bdd4'; else if (p === P.MUSH) col = '#f0796c';
    else if (ch.lvl[l] >= 4 && k === K.ROCK) col = '#b5abc6';
    mctx.fillStyle = col; mctx.fillRect((i - x0) * s + 0.25, oy + (j - z0) * s + 0.25, s - 0.5, s - 0.5);
    if (!colony && ch.gpu && ch.gpu.inst) {
      const sl = ch.gpu.slot[l], I = ch.gpu.inst;
      if (sl >= 0) {
        const wt = I[sl * 16 + 9];
        if (wt > 0 && G.clock - wt < 20) { mctx.fillStyle = `rgba(255,214,110,${0.75 * Math.exp(-(G.clock - wt) * 0.12)})`; mctx.fillRect((i - x0) * s + 0.5, oy + (j - z0) * s + 0.5, s - 1, s - 1); }
        if (I[sl * 16 + 11] > 0) { mctx.fillStyle = I[sl * 16 + 11] > 1.5 ? 'rgba(99,199,232,.75)' : 'rgba(255,255,255,.75)'; mctx.fillRect((i - x0) * s + 2, oy + (j - z0) * s + 2, s - 4, s - 4); }
      }
    }
  }
  const dot = (x, z, r, fill, stroke) => { mctx.fillStyle = fill; mctx.beginPath(); mctx.arc((x - x0) * s, oy + (z - z0) * s, r, 0, TAU); mctx.fill(); if (stroke) { mctx.strokeStyle = stroke; mctx.lineWidth = 1.5; mctx.stroke(); } };
  if (!colony) for (const ch of w.chunks.values()) for (const n of ch.nodes.values()) if (n.amt > 0) dot(n.i + 0.5, n.j + 0.5, s * 0.3, '#ffb938');
  for (const m of G.mobs) dot(m.x, m.z, Math.max(2.2, s * 0.4), m.type === 'gloom' ? '#6b4fa8' : '#e0473a');
  const t = missionTarget(); if (t) dot(t[0], t[1], Math.max(3.5, s * 0.7), 'rgba(255,185,56,.9)', '#fff');
  for (const u of G.units) dot(u.x, u.z, Math.max(2.6, s * 0.42), CREW_CSS[u.k % CREW_CSS.length], u.sel ? '#47395a' : '#fff');
  // what the camera sees
  const corners = [[0, 54], [innerWidth, 54], [innerWidth, innerHeight], [0, innerHeight]].map(([px, py]) => toGround(px, py));
  if (corners.every(Boolean)) {
    mctx.strokeStyle = 'rgba(71,57,90,.7)'; mctx.lineWidth = 1.5; mctx.beginPath();
    corners.forEach(([x, z], n) => { const X = (x - x0) * s, Y = oy + (z - z0) * s; n ? mctx.lineTo(X, Y) : mctx.moveTo(X, Y); });
    mctx.closePath(); mctx.stroke();
  }
}
function miniPan(e) {
  const r = mini.getBoundingClientRect(), k = r.width / mini.width, s = miniWin.s * k;
  lookAtPoint(miniWin.x0 + (e.clientX - r.left) / s, miniWin.z0 + (e.clientY - r.top - miniWin.oy * k) / s);
  if (view === 2) setView(0);
}
mini.addEventListener('pointerdown', e => { e.stopPropagation(); mini.setPointerCapture?.(e.pointerId); miniPan(e); });
mini.addEventListener('pointermove', e => { if (e.buttons) miniPan(e); });

// ---------- flow: title, tutorial, colony, the end ----------
let tutBest = null; try { tutBest = JSON.parse(localStorage.getItem('sproutcrew.best') || 'null'); } catch { }
let lastNewBest = false, saveInfo = null, newArmed = 0, retireArmed = 0, lastSeed = 0;
function setMode() {
  document.body.classList.toggle('colony', G.mode === 'colony');
  cancelPlacing(); closeCard(); rebuildCrew(); renderMissions(); hudRes(); previewKey = '';
  if (G.mode !== 'colony') { hideTip(); tipQueue.length = 0; }
}
function fillTitle() {
  const tutDone = (() => { try { return localStorage.getItem('sproutcrew.tut') === '1'; } catch { return false; } })();
  const sv = saveInfo;
  const go = $('#go'), cont = $('#cont'), newc = $('#newc'), tutB = $('#tutBtn'), msg = $('#saveMsg');
  cont.hidden = !(sv && sv.ok);
  if (sv && sv.ok) cont.textContent = tr('cont', { d: sv.data.day, s: fmtNum(scoreOf(sv.data)) });
  go.hidden = !!(sv && sv.ok);
  go.textContent = tutDone ? tr('startCol') : tr('go');
  newc.hidden = !(sv && sv.ok); newc.textContent = newArmed ? tr('newSure') : tr('newCol');
  tutB.textContent = tutDone || (sv && sv.ok) ? tr('playTut') : tr('skipTut');
  msg.textContent = sv && sv.reason === 'corrupt' ? tr('saveBad') : sv && sv.reason === 'blocked' ? tr('saveBlocked') : '';
  msg.hidden = !msg.textContent;
  $('#saveNote').textContent = tr('saveNote');
  $('#titleGoal').innerHTML = tutDone || (sv && sv.ok) ? tr('goalCol') : tr('goal', { n: G.tut.total || 12 });
}
const scoreOf = d => { const s = d.stats, got = RES.reduce((a, r) => a + s.got[r], 0), built = Object.values(s.built).reduce((a, b) => a + b, 0);
  return d.revealed.length * 15 + got * 2 + d.missions.done * 60 + s.nights * 40 + s.kills * 8 + built * 10 + s.upgrades * 10 + s.spawned * 5; };
function hideOverlays() { for (const id of ['#title', '#done', '#pause']) $(id).classList.remove('show'); }
function showTitle() {
  S.startTutorial(true); setMode();
  saveInfo = S.peekSave(); newArmed = 0; fillTitle();
  fitCamera(true); hideOverlays(); $('#title').classList.add('show');
}
function startTut() {
  audio(); S.startTutorial(false); setMode(); hideOverlays();
  selectAll(); fitCamera(false); canvas.focus({ preventScroll: true });
  toast(COARSE ? plain(tr('t2')) : tr('rightHint'), 3);
  hasOrdered = false;
}
function startColony(seed, bonus = 0) {
  audio(); lastSeed = seed; S.newColony(seed, bonus); setMode(); hideOverlays();
  view = 0; $('#viewBtn').textContent = tr(VIEWS[0].id);
  fitCamera(true, [G.hut.x + 1, G.hut.z + 1]); canvas.focus({ preventScroll: true });
  G.units.forEach(u => u.sel = true); updateCrewBar();
  hooks.tip('colony');
  if (G.saveState === 'blocked') toast(tr('saveBlocked'), 3);
}
function continueColony() {
  audio(); const sv = S.peekSave();
  if (!sv.ok) { saveInfo = sv; fillTitle(); return; }
  lastSeed = sv.data.seed;
  const at = S.loadColony(sv.data); setMode(); hideOverlays();
  view = 0; fitCamera(true, at); canvas.focus({ preventScroll: true });
}
const randomSeed = () => (Math.random() * 0xffffffff) >>> 0;
hooks.tutDone = win => {
  const t = G.tut, rec = { s: t.delivered, t: t.playTime };
  lastNewBest = !tutBest || rec.s > tutBest.s || (rec.s === tutBest.s && rec.t < tutBest.t);
  if (lastNewBest && rec.s > 0) { tutBest = rec; try { localStorage.setItem('sproutcrew.best', JSON.stringify(tutBest)); } catch { } }
  updateCrewBar(); saveInfo = S.peekSave();
  fillDone();
  setTimeout(() => { if (G.state === 'done') $('#done').classList.add('show'); }, win ? 700 : 300);
};
hooks.over = (reason, sc) => {
  record({ score: Math.round(sc) });   // the shared local scoreboard (../shared/scoreboard.js) adds the board line to the end card
  updateCrewBar(); closePanel(); cancelPlacing(); closeCard(); hideTip();
  fillDone();
  setTimeout(() => { if (G.state === 'over') $('#done').classList.add('show'); }, 900);
};
function fillDone() {
  const card = $('#done .card');
  if (G.state === 'over' && G.col) {
    const c = G.col, s = c.stats;
    card.classList.add('over');
    $('#doneTitle').textContent = tr({ hut: 'overHut', crew: 'overCrew', retire: 'overRetire' }[c.overReason] || 'overRetire');
    $('#doneStars').innerHTML = '';
    $('#doneSeeds').textContent = tr('pts', { s: fmtNum(c.finalScore) });
    const rows = [tr('overDays', { d: c.day, t: fmt(c.time) }), tr('rowRegions', { n: G.world.revealedCount }), tr('rowGot', { n: RES.reduce((a, r) => a + s.got[r], 0) }),
      tr('rowMissions', { n: c.missions.done }), tr('rowNights', { n: s.nights }), tr('rowKills', { n: s.kills })];
    $('#doneRows').innerHTML = rows.map(r => `<div>${r}</div>`).join('');
    $('#again').textContent = tr('newColony'); $('#again2').textContent = tr('retryWorld'); $('#again2').hidden = false;
    return;
  }
  card.classList.remove('over');
  const t = G.tut, n = t.total, starN = t.delivered === n ? 3 : t.delivered >= n * 0.6 ? 2 : t.delivered >= n * 0.3 ? 1 : 0;
  $('#doneTitle').textContent = t.win ? tr('win') : tr('timeup');
  $('#doneStars').innerHTML = [0, 1, 2].map(k => `<span class="${k < starN ? 'on' : ''}">&#9733;</span>`).join('');
  $('#doneSeeds').textContent = tr('seedsOf', { a: t.delivered, b: n });
  const rows = [tr('timeUsed', { t: fmtT(t.playTime) })];
  if (lastNewBest && t.delivered > 0) rows.push(tr('newBest')); else if (tutBest) rows.push(tr('best', { s: tutBest.s, t: fmtT(tutBest.t) }));
  const has = saveInfo && saveInfo.ok;
  if (!has && t.delivered > 0) rows.push(`<small>${tr('bonus', { n: t.delivered })}</small>`);
  $('#doneRows').innerHTML = rows.map(r => `<div>${r}</div>`).join('');
  $('#again').textContent = has ? tr('cont', { d: saveInfo.data.day, s: fmtNum(scoreOf(saveInfo.data)) }) : tr('toColony');
  $('#again2').textContent = tr('replay'); $('#again2').hidden = false;
}
function pause() {
  if (G.state !== 'play') return;
  G.state = 'paused'; keys.clear();
  if (G.mode === 'colony') { S.saveColony(); $('#pauseInfo').textContent = tr('pauseScore', { d: G.col.day, s: fmtNum(S.score()) }); }
  else $('#pauseInfo').innerHTML = tr('goal', { n: G.tut.total });
  $('#retire').hidden = G.mode !== 'colony'; retireArmed = 0; $('#retire').textContent = tr('retire');
  $('#pause').classList.add('show');
}
function resume() { if (G.state !== 'paused') return; G.state = 'play'; $('#pause').classList.remove('show'); canvas.focus({ preventScroll: true }); }

// ---------- input: mouse and touch ----------
let lastPointer = COARSE ? 'touch' : 'mouse', hasOrdered = false;
const ptrs = new Map();
let drag = null, pinch = null;
const boxEl = $('#box');
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  canvas.focus({ preventScroll: true }); audio();
  lastPointer = e.pointerType === 'mouse' ? 'mouse' : 'touch';
  document.body.classList.toggle('touch', lastPointer === 'touch');
  canvas.setPointerCapture?.(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (G.state === 'title') return;
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; drag = null; return; }
  if (e.pointerType === 'mouse') {
    if (e.button === 0) drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, mode: 'tap', button: 0, add: e.shiftKey || e.ctrlKey || e.metaKey };
    else if (e.button === 1) drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, mode: 'pan', button: 1 };
    else if (e.button === 2 && G.state === 'play') { if (placing) cancelPlacing(); else rightOrder(e.clientX, e.clientY); }
  } else drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, mode: 'tap', button: 0, touch: true };
});
canvas.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId);
  if (e.pointerType === 'mouse') { lastPointer = 'mouse'; hoverCell = cellFromScreen(e.clientX, e.clientY); }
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
  if (drag.mode === 'tap' && far) drag.mode = drag.touch ? 'pan' : 'box';
  if (drag.mode === 'pan') panScreen(e.clientX - px, e.clientY - py);
  if (drag.mode === 'box') {
    const x = Math.min(drag.x0, drag.x), y = Math.min(drag.y0, drag.y);
    Object.assign(boxEl.style, { display: 'block', left: x + 'px', top: y + 'px', width: Math.abs(drag.x - drag.x0) + 'px', height: Math.abs(drag.y - drag.y0) + 'px' });
  }
});
function panScreen(dx, dy) {
  const s = cam.d * 2 * Math.tan(cam.fov / 2) / innerHeight, r = groundRight(), u = groundUp();
  panBy(-(r[0] * dx - u[0] * dy / Math.sin(cam.pitch)) * s, -(r[1] * dx - u[1] * dy / Math.sin(cam.pitch)) * s);
}
function endPointer(e) {
  ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) pinch = null; drag = null; return; }
  if (!drag) return;
  const d = drag; drag = null; boxEl.style.display = 'none';
  if (G.state !== 'play' || e.type === 'pointercancel') return;
  if (d.mode === 'box') {
    const x0 = Math.min(d.x0, d.x), x1 = Math.max(d.x0, d.x), y0 = Math.min(d.y0, d.y), y1 = Math.max(d.y0, d.y);
    const inside = G.units.filter(u => { const [sx, sy] = toScreen(u.x, u.gy + 0.35, u.z); return sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1; });
    if (!d.add) G.units.forEach(u => u.sel = false);
    inside.forEach(u => u.sel = true);
    if (inside.length) sfx.sel(inside[0].k);
    updateCrewBar(); return;
  }
  if (d.mode !== 'tap') return;
  if (placing) { tryPlace(d.x, d.y); return; }
  const u = unitAt(d.x, d.y, d.touch ? 30 : 18);
  if (d.touch) {
    if (u) { const only = G.units.filter(v => v.sel); if (u.sel && only.length === 1) u.sel = false; else G.units.forEach(v => v.sel = v === u); sfx.sel(u.k); updateCrewBar(); }
    else if (G.units.some(v => v.sel)) rightOrder(d.x, d.y);
    else { const prop = propFromScreen(d.x, d.y); if (prop) openCard(prop); else toast(tr('pickHint'), 2); }
    return;
  }
  const prop = !u && propFromScreen(d.x, d.y);
  if (prop) { openCard(prop); return; }
  closeCard();
  if (u) { if (d.add) u.sel = !u.sel; else G.units.forEach(v => v.sel = v === u); sfx.sel(u.k); }
  else if (!d.add) {
    if (G.units.some(v => v.sel) && !hasOrdered) toast(tr('rightHint'), 2.2);
    G.units.forEach(v => v.sel = false);
  }
  updateCrewBar();
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hoverCell = -1; });
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
function rightOrder(px, py) {
  const c = cellFromScreen(px, py), sel = S.selected();
  const mob = G.mode === 'colony' ? mobAt(px, py) : null;
  if (c < 0 && !mob) return;
  if (!sel.length) { toast(tr('pickHint'), 2); return; }
  closeCard();
  if (S.command(sel, c, mob)) { hasOrdered = true; previewKey = ''; if (sel[0]) showPlanTable(sel[0], sel[0].goal); }
  else if (!mob && !G.world.node(ki(c), kj(c))) toast(tr('blocked'), 1.5);
}

// ---------- input: keyboard ----------
addEventListener('keydown', e => {
  if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
  if (e.target instanceof HTMLInputElement) return;
  if (panelKind) { if (e.code === 'Escape' || e.code === 'KeyU' || e.code === 'KeyB') { e.preventDefault(); closePanel(); } return; }
  if (G.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); ($('#cont').hidden ? $('#go') : $('#cont')).click(); return; }
  if ((G.state === 'done' || G.state === 'over') && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); if ($('#done').classList.contains('show')) $('#again').click(); return; }
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (e.code === 'Escape' && placing) { cancelPlacing(); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') { if (G.state === 'play') pause(); else if (G.state === 'paused') resume(); return; }
  if (G.state === 'paused' && (e.code === 'Enter' || e.code === 'Space')) { resume(); return; }
  if (G.state !== 'play') return;
  const dm = /^Digit([0-9])$/.exec(e.code);
  if (dm) {
    const n = +dm[1];
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); groups[n] = G.units.filter(u => u.sel).map(u => u.id); toast(tr('group', { n }), 1.2); return; }
    const g = groups[n].filter(id => G.units.some(u => u.id === id));
    const ids = g.length ? g : (n >= 1 && n <= G.units.length ? [G.units[n - 1].id] : []);
    if (!ids.length) return;
    const again = G.units.every(u => u.sel === ids.includes(u.id));
    G.units.forEach(u => u.sel = ids.includes(u.id)); sfx.sel(n); updateCrewBar();
    if (again) { const s = S.selected(); lookAtPoint(s.reduce((a, u) => a + u.x, 0) / s.length, s.reduce((a, u) => a + u.z, 0) / s.length); }
    return;
  }
  if (e.code === 'KeyQ' || (e.code === 'KeyA' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); selectAll(); return; }
  if (e.code === 'KeyH') { S.sendHome(S.selected()); return; }
  if (e.code === 'KeyV') { setView((view + 1) % VIEWS.length); return; }
  if (e.code === 'KeyU') { openPanel('skills'); return; }
  if (e.code === 'KeyB') { openPanel('build'); return; }
  if (e.code === 'KeyX') { for (const u of S.selected()) { S.clearJob(u); if (u.mode === 0) { u.path = []; u.modes = []; u.pi = 0; u.moving = false; u.goal = -1; } } previewKey = ''; return; }
  if (e.code === 'KeyG') { const p = ['mix', 'walk', 'glide'][(['mix', 'walk', 'glide'].indexOf(G.policy) + 1) % 3]; setPolicy(p); toast(tr('policy', { p: tr({ mix: 'pMix', walk: 'pWalk', glide: 'pGlide' }[p]) }), 1.2); return; }
  if (e.code === 'KeyF') { const s = S.selected(); if (s.length) lookAtPoint(s.reduce((a, u) => a + u.x, 0) / s.length, s.reduce((a, u) => a + u.z, 0) / s.length); return; }
  if (e.code === 'Tab') { e.preventDefault(); if (!G.units.length) return; const cur = G.units.findIndex(u => u.sel); const nx = (cur + 1) % G.units.length; G.units.forEach((u, k) => u.sel = k === nx); sfx.sel(nx); updateCrewBar(); return; }
  if (/^(Key[WASD]|Arrow)/.test(e.code)) { e.preventDefault(); keys.add(e.code); }
  if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomBy(0.85);
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomBy(1.18);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const groups = Array.from({ length: 10 }, () => []);
function toggleMute() { audio(); setMuted(!muted); $('#mute').classList.toggle('off', muted); }
$('#mute').classList.toggle('off', muted);

// ---------- buttons ----------
$('#go').addEventListener('click', e => {
  e.stopPropagation();
  let tutDone = false; try { tutDone = localStorage.getItem('sproutcrew.tut') === '1'; } catch { }
  if (tutDone) startColony(randomSeed(), 0); else startTut();
});
$('#cont').addEventListener('click', e => { e.stopPropagation(); continueColony(); });
$('#newc').addEventListener('click', e => {
  e.stopPropagation();
  if (!newArmed) { newArmed = setTimeout(() => { newArmed = 0; fillTitle(); }, 3500); fillTitle(); return; }
  clearTimeout(newArmed); newArmed = 0; startColony(randomSeed(), 0);
});
$('#tutBtn').addEventListener('click', e => {
  e.stopPropagation();
  let tutDone = false; try { tutDone = localStorage.getItem('sproutcrew.tut') === '1'; } catch { }
  if (tutDone || (saveInfo && saveInfo.ok)) startTut(); else { try { localStorage.setItem('sproutcrew.tut', '1'); } catch { } startColony(randomSeed(), 0); }
});
$('#again').addEventListener('click', e => {
  e.stopPropagation();
  if (G.state === 'over') { startColony(randomSeed(), 0); return; }
  const sv = S.peekSave();
  if (sv.ok) continueColony(); else startColony(randomSeed(), Math.min(6, Math.floor(G.tut.delivered / 2)));
});
$('#again2').addEventListener('click', e => { e.stopPropagation(); if (G.state === 'over') startColony(lastSeed, 0); else startTut(); });
$('#resume').addEventListener('click', e => { e.stopPropagation(); resume(); });
$('#retire').addEventListener('click', e => {
  e.stopPropagation();
  if (!retireArmed) { retireArmed = setTimeout(() => { retireArmed = 0; $('#retire').textContent = tr('retire'); }, 3500); $('#retire').textContent = tr('retireSure'); return; }
  clearTimeout(retireArmed); retireArmed = 0; $('#pause').classList.remove('show'); G.state = 'play'; S.endColony('retire');
});
$('#mute').addEventListener('click', e => { e.stopPropagation(); toggleMute(); canvas.focus({ preventScroll: true }); });
$('#pauseBtn').addEventListener('click', e => { e.stopPropagation(); if (G.state === 'play') pause(); else if (G.state === 'paused') resume(); });
for (const b of [$('#langHud'), $('#langTitle')]) b.addEventListener('click', e => { e.stopPropagation(); toggleLang(); });
$('#viewBtn').addEventListener('click', e => { e.stopPropagation(); setView((view + 1) % VIEWS.length); canvas.focus({ preventScroll: true }); });
$('#sideBtn').addEventListener('click', e => { e.stopPropagation(); document.body.classList.toggle('side'); miniT = 0; });
for (const row of planRows) row.addEventListener('click', e => { e.stopPropagation(); setPolicy(row.dataset.p); canvas.focus({ preventScroll: true }); });
$('#tradeoff').addEventListener('input', e => { G.tradeoff = +e.target.value; previewKey = ''; });
for (const id of ['#side', '#missions', '#tip', '#placeBar', '#crew', '#hud', '#arrow']) $(id).addEventListener('pointerdown', e => e.stopPropagation());

// ---------- loop (stops while the tab is hidden, so the round clock stops too) ----------
let raf = 0, last = 0, simSpeed = 1;   // simSpeed > 1 only through __sprout.dev, for automated play-tests
const perf = { frames: 0, acc: 0, ms: 0, worst: 0, cpu: 0 };
function frame(now) {
  raf = requestAnimationFrame(frame);
  const t0 = performance.now();
  const rawDt = (now - last) / 1000; last = now;
  const dt = Math.min(Math.max(rawDt, 0), 1 / 20);
  const run = G.state !== 'paused' && !modal;
  if (run) for (let k = 0; k < simSpeed; k++) { G.clock += dt; S.step(dt); S.stepFx(dt); ghostT += dt; if (G.state === 'paused' || modal) break; }
  stepCamera(dt);
  updatePreview();
  render();
  stepHud(dt);
  perf.cpu += (performance.now() - t0 - perf.cpu) * 0.05;   // smoothed main-thread ms per frame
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
  if (document.hidden) { pause(); stopLoop(); keys.clear(); S.saveColony(); suspendAudio(); }
  else startLoop();
});
addEventListener('pagehide', () => { if (G.mode === 'colony' && (G.state === 'play' || G.state === 'paused')) S.saveColony(); });
addEventListener('resize', () => fitCamera(false));

/** Called once by the page, which hands in the scoreboard's record function. */
export function boot(opts = {}) {
  if (opts.record) record = opts.record;
  $('#resPills').innerHTML = RES.filter(r => r !== 'seed').map(r => `<div class="pill" data-r="${r}" hidden>${ICON[r]}<b>0</b></div>`).join('');
  showTitle(); fitCamera(true); applyLang();
  G.units.forEach(u => u.hopY = 0);
  if (!document.hidden) startLoop();
  // read-only peek used by automated checks, plus a few test levers under `dev`
  window.__sprout = {
    get state() { return G.state; }, get mode() { return G.mode; }, get clock() { return G.clock; }, get timeLeft() { return G.tut.timeLeft; },
    get delivered() { return G.tut.delivered; }, get total() { return G.tut.total; }, perf, get modal() { return modal; }, get placing() { return placing; },
    units: () => G.units.map(u => ({ id: u.id, k: u.k, x: u.x, z: u.z, y: u.gy, cell: u.cell, i: ki(u.cell), j: kj(u.cell), moving: u.moving, sel: u.sel, carry: u.carry ? { ...u.carry, node: undefined } : null, goal: u.goal,
      path: u.path.slice(u.pi), modes: u.modes.slice(u.pi), mode: u.mode, en: u.en, hp: u.hp, maxHp: u.maxHp, traits: u.traits.slice(), job: u.job ? u.job.type + ':' + (u.job.phase || '') : null, swim: !!u.swim })),
    mobs: () => G.mobs.map(m => ({ id: m.id, type: m.type, x: m.x, z: m.z, hp: m.hp, target: m.target === 'hut' ? 'hut' : m.target ? m.target.id : null })),
    get col() { return G.col && { day: G.col.day, dayT: G.col.dayT, night: G.col.night, res: { ...G.col.res }, stats: JSON.parse(JSON.stringify(G.col.stats)), missions: JSON.parse(JSON.stringify(G.col.missions)), time: G.col.time, tips: G.col.tips.slice() }; },
    get hut() { return { x: G.hut.x, z: G.hut.z, hp: G.hut.hp, max: G.hut.max, level: G.hut.level }; },
    get world() { return { type: G.world.type, seed: G.world.seed, chunks: G.world.chunks.size, revealed: G.world.revealedCount, gpu: gpuChunks.size, visible: visible.length, feat: G.world.feat && { island: G.world.feat.island, peak: G.world.feat.peak, lava: G.world.feat.lava } }; },
    get score() { return S.score(); }, get view() { return VIEWS[view].id; }, get policy() { return G.policy; }, get card() { return card && card.type; },
    cell: (i, j) => { const ch = G.world.at(i, j), l = G.world.l, n = ch.nodes.get(l); return { kind: ch.kind[l], lvl: ch.lvl[l], flags: ch.revealed ? ch.flags[l] : 0, revealed: ch.revealed, node: n ? { type: n.type, amt: n.amt } : null, mod: G.world.mods.get(ck(i, j)) || null }; },
    planOf: (k, i, j, pol) => { const u = G.units[k]; const p = u && S.planFor(u, ck(i, j), pol); return p && { n: p.cells.length, time: p.time, energy: p.energy, modes: p.modes.join('') }; },
    screen: (x, z, y = 0.35) => toScreen(x, y, z).slice(0, 2), cellCenter: c => [cxk(c), czk(c)], pads: () => G.pads.map(c => [ki(c), kj(c)]),
    seeds: () => [...G.world.chunks.values()].flatMap(ch => [...ch.nodes.values()].filter(n => n.type === 'tseed').map(n => ({ i: n.i, j: n.j, amt: n.amt }))),
    findNodes: (type, r = 40) => { const out = []; for (const ch of G.world.chunks.values()) if (ch.revealed) for (const n of ch.nodes.values()) if (n.type === type && Math.hypot(n.i - G.hut.x, n.j - G.hut.z) < r) out.push({ i: n.i, j: n.j, amt: n.amt }); return out.sort((a, b) => Math.hypot(a.i, a.j) - Math.hypot(b.i, b.j)); },
    camTo: (x, z, d) => { lookAtPoint(x, z); if (d) cam.td = d; },
    dev: {
      give: (res, n) => { if (G.col) { G.col.res[res] += n; G.col.seen[res] = true; hooks.hud(res); } },
      reveal: (ci, cj) => S.reveal(ci, cj), setDayT: t => { if (G.col) G.col.dayT = t; },
      spawnMob: (type, x, z) => { const m = S.spawnMob(type, x, z); return m && m.id; },
      place: (k, i, j) => { const u = G.units[k]; if (!u) return; const c = ck(i, j); Object.assign(u, { cell: c, x: i + 0.5, z: j + 0.5, path: [], modes: [], pi: 0, moving: false, mode: 0 }); u.gy = S.groundY(i, j); },
      order: (k, i, j) => { const u = G.units[k]; return u ? S.command([u], ck(i, j), null) : false; },
      gather: (k, i, j) => { const u = G.units[k], n = G.world.node(i, j); return u && n ? S.gather([u], n) : false; },
      learn: (k, t) => S.learn(G.units[k], t), build: (what, i, j) => S.buildAt(what, ck(i, j)), spawn: () => S.spawnSprout(),
      hurtHut: n => { G.hut.hp -= n; }, save: () => S.saveColony(), select: ks => { G.units.forEach((u, n) => u.sel = ks.includes(n)); updateCrewBar(); },
      newColony: (seed, bonus = 0) => startColony(seed >>> 0, bonus),
      speed: n => { simSpeed = clamp(n | 0, 1, 40); },
    },
  };
}
