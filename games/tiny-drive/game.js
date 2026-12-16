// Tiny Drive: a toy car on springy grid tiles. The island is the tutorial; past the rainbow gate the road goes on forever.
// Plain WebGL2, no libraries. This module runs the game; world.js keeps the tiles, ui.js the words and the DOM.
import { canvas, gl, clamp, TAU, wrapA, damp, rng, clock, perspective, lookAt, mul4, compose, camBasis, progs, Batch } from './engine.js';
import * as M from './meshes.js';
import { W, K, O, WATER_Y, groundAt, blocked, kindXZ, ripple as tileRipple, skid, tileColor, stream, drawTiles, buildIsland, buildOpen, ISLAND,
  islandDecorMesh, roadX, roadDir, biomeAt, BIOME, isTree, isRock, isProp, stationDesc, STATION_Z0, STATION_DZ, chunkOf } from './world.js';
import { initAudio, blip, noise, sfx, snd, setMuted, engine as engineSound, suspendAudio, resumeAudio } from './audio.js';
import * as ui from './ui.js';
import { Run, FUEL_START, STYLE, RING_FUEL, STAR_FUEL, LOW_FUEL, PAINTS, PERKS, tankFuel, kitRes, cleanSave, fromLegacy, buyItem } from './run.js';
import { loadSave, writeSave as storeSave } from '../shared/save.js';

const mqRM = matchMedia('(prefers-reduced-motion: reduce)');
let RM = mqRM.matches;
mqRM.addEventListener?.('change', e => { RM = e.matches; });
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (TOUCH) document.body.classList.add('touch');
const ripple = (x, z, R, amp, delay) => tileRipple(x, z, R, amp, delay, RM);
const rand = Math.random;

/* ---------- saved on this device (games/shared/save.js: gamesave.v1.tiny-drive; run.js cleans it) ---------- */
// Tutorial done, best score and distance, runs, coins, the garage (paint, perks) and the places ever reached.
// The older save (tinydrive.v2) is carried over once, so players who finished the tutorial are not sent back to it.
const SLUG = 'tiny-drive', OLD_KEY = 'tinydrive.v2';
let save = (() => {
  const now = loadSave(SLUG);
  if (now) return cleanSave(now);
  let old = null;
  try { old = JSON.parse(localStorage.getItem(OLD_KEY) || 'null'); } catch { }
  return fromLegacy(old);
})();
const writeSave = () => storeSave(SLUG, save);

/* ---------- upgrades ---------- */
export const UPG = ['speed', 'handle', 'armor', 'weapon'];
const COST = [
  [[4, 3, 0, 0], [8, 6, 3, 0], [12, 10, 6, 1], [16, 14, 10, 3], [22, 18, 15, 5]],
  [[3, 2, 0, 0], [8, 4, 2, 0], [12, 8, 5, 1], [18, 12, 8, 3], [24, 16, 12, 5]],
  [[3, 4, 0, 0], [6, 8, 3, 0], [10, 14, 6, 1], [14, 18, 10, 3], [18, 24, 15, 5]],
  [[3, 2, 1, 0], [6, 6, 4, 0], [10, 10, 7, 1], [14, 14, 11, 3], [18, 18, 16, 6]],
];
const MAXLV = 5;
const ST = {};
const S = {
  mode: 'title', paused: false, menu: null, res: [0, 0, 0, 0], lv: [0, 0, 0, 0], seed: 1,
  score: 0, kills: 0, killScore: 0, collected: 0, starsGot: 0, ringScore: 0, maxDist: 0, time: 0, zone: 1, killedBy: '',
  tutStep: 0, tutDist: 0, stepRes: [0, 0, 0, 0], flags: {}, stepT: 0, deadT: 0, spawnT: 3, shopLock: null, hints: {}, islandStars: 0, leaving: false,
  run: null, kind: 'run', daily: false, nextCp: 0, outT: -1, ended: false, airT: 0, driftReal: 0, placeT: 0, milestone: 500,
};
function calcStats() {
  const [sp, hd, ar, wp] = S.lv;
  ST.maxF = 15 + sp * 1.7; ST.maxB = 24 + sp * 1.9; ST.acc = 25 + sp * 2.5; ST.boatMax = 11.5 + sp * 1.4; ST.flyMax = 25 + sp * 2;
  ST.steer = 2.5 + hd * 0.22; ST.grip = 10 + hd * 1.1; ST.charge = 1 + hd * 0.14; ST.stun = 1.5 * (1 - hd * 0.1); ST.flyTurn = 1.35 + hd * 0.13;
  const oldMax = ST.maxHp || 100;
  ST.maxHp = 100 + ar * 25; ST.armor = 1 - ar * 0.08; ST.regen = 2.2 + ar * 0.8;
  if (car.hp > 0) car.hp += ST.maxHp - oldMax;
  ST.wDmg = [0, 1, 1.4, 1.7, 2.3, 3][wp]; ST.wCd = [0, 0.5, 0.42, 0.36, 0.3, 0.24][wp]; ST.wRange = [0, 13, 14, 15.5, 17, 19][wp];
  ST.twin = wp >= 3; ST.ram = 1 + wp * 0.25;
}
export function upgradeInfo(i) {
  const lv = S.lv[i], cost = lv < MAXLV ? COST[i][lv] : null;
  const can = !!cost && cost.every((c, r) => S.res[r] >= c);
  const val = (l) => i === 0 ? Math.round((15 + l * 1.7) * 3.6) : i === 1 ? Math.round((2.5 + l * 0.22) / 2.5 * 100) : i === 2 ? 100 + l * 25 : l === 0 ? 0 : [0, 1, 1.4, 1.7, 2.3, 3][l] / [0, 0.5, 0.42, 0.36, 0.3, 0.24][l] * (l >= 3 ? 2 : 1);
  return { lv, max: MAXLV, cost, can, cur: val(lv), next: lv < MAXLV ? val(lv + 1) : null };
}
function buy(i) {
  const info = upgradeInfo(i);
  if (!info.can) { sfx.nope(); ui.shake(i); return false; }
  for (let r = 0; r < 4; r++) S.res[r] -= info.cost[r];
  S.lv[i]++; calcStats(); sfx.buy();
  if (i === 2) car.hp = ST.maxHp;
  S.flags.bought = true;
  for (let k = 0; k < 30; k++) { const a = rand() * TAU; emit(car.x, car.y + 1, car.z, Math.cos(a) * 3, 3 + rand() * 3, Math.sin(a) * 3, 0.9, 0.14, [C_GOLD, M.C.mint, M.C.pink][k % 3], 8, 1.5); }
  ripple(car.x, car.z, 4, 0.3);
  ui.showShop(); return true;
}
const C_GOLD = M.C.gold;

/* ---------- the car ---------- */
const car = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, h: Math.PI / 2, steer: 0, drifting: false, driftDir: 0, driftT: 0, level: 0,
  turbo: 0, meter: 0.5, air: false, sq: 0, sqV: 0, roll: 0, pitch: 0, spin: 0, lastCell: -1, rippleT: 0, hop: 0, hopV: 0, vf: 0, padT: 0, lat: 0,
  hp: 100, hurtT: -9, invT: 0, stunT: 0, stunSpin: 0, stunCd: 0, boatOn: false, boat: 0, fly: false, wing: 0, fspd: 15, tyaw: 0, fireCd: 0,
  dead: false, boosting: false, regen: false, launchT: -9 };
const CAR_R = 0.72, CAR_M = 4, GRAV = 24;
const cam = { x: -8, y: 5, z: 0, yaw: Math.PI / 2, fov: 55, shake: 0, lx: 0, ly: 0, lz: 0 };
calcStats(); car.hp = ST.maxHp;

/* ---------- input ---------- */
const keys = new Set();
const input = { thr: 0, steer: 0, drift: false, boost: false, any: false };
const touch = { active: false, x: 0, y: 0, id: -1, drift: false, boost: false };
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (S.menu === 'shop') {
    const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 }[e.code];
    if (n !== undefined) { buy(n); return; }
    if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'KeyE') { closeShop(); return; }
    return;
  }
  if (ui.garageShown()) { if (e.code === 'Escape') ui.hideGarage(); return; }
  if (S.mode === 'title' && ui.titleShown()) {
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return;   // a focused button clicks itself
    if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startPrimary(); }
    else if (e.code === 'KeyT') startTutorial();
    else if (e.code === 'KeyF') startTrip(false, 'free');
    else if (e.code === 'KeyG') ui.showGarage(save);
    return;
  }
  keys.add(e.code);
  if (e.code === 'KeyM') toggleMute();
  if ((e.code === 'KeyP' || e.code === 'Escape') && (S.mode === 'tutorial' || S.mode === 'trip')) togglePause();
  if (S.paused) return;
  if (e.code === 'KeyR') resetCar();
});
addEventListener('keyup', e => keys.delete(e.code));
// A window blur pauses only when it means the player left. On a phone a real (trusted) blur also comes mid-play, again and again,
// from the site's viewer frame handing focus to the page around it, LINE's in-app browser and the iOS toolbars; leaving the app
// shows up as visibilitychange instead. The ⋯ menu's own blur (promo.js, untrusted) still pauses.
addEventListener('blur', e => {
  keys.clear(); if (TOUCH && e.isTrusted) return;
  touch.active = false; touch.drift = touch.boost = false; if ((S.mode === 'trip' || S.mode === 'tutorial') && !S.paused && !S.menu) togglePause();
});
function readInput(dt) {
  let thr = 0, st = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) thr += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) thr -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) st -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) st += 1;
  input.drift = keys.has('Space') || touch.drift;
  input.boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.boost;
  if (touch.active) {
    const m = Math.min(1, Math.hypot(touch.x, touch.y));
    if (car.fly) {   // in the air the stick is direct: sideways turns, up climbs, down dives
      if (m > 0.15) { st = clamp(touch.x * 1.4, -1, 1); thr = Math.abs(touch.y) > 0.3 ? -Math.sign(touch.y) * Math.min(1, Math.abs(touch.y) * 1.3) : 0; }
    } else if (m > 0.18) {
      const want = cam.yaw - Math.atan2(touch.x, -touch.y);
      const diff = wrapA(want - car.h);
      st = clamp(-diff * 2.0, -1, 1);
      thr = m;
      if (Math.abs(diff) > 2.6 && car.vf < 2) { thr = -m * 0.7; st = -st; }
    }
  }
  if (car.fly && input.drift) thr = -1;
  if (S.outT >= 0 && !car.fly) { thr = Math.min(thr, 0); input.boost = false; }   // out of fuel: coast to a stop
  input.thr = thr;
  car.steer = damp(car.steer, st, st === 0 ? 10 : 7, dt);
  input.any = thr !== 0 || st !== 0 || input.drift || input.boost;
}
const stick = document.querySelector('#stick'), knob = document.querySelector('#knob');
function stickMove(e) {
  const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
  let dx = (e.clientX - cx) / R, dy = (e.clientY - cy) / R; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
  touch.x = dx; touch.y = dy; knob.style.transform = `translate(${dx * R * 0.6}px, ${dy * R * 0.6}px)`;
}
stick.addEventListener('pointerdown', e => { e.preventDefault(); stick.setPointerCapture(e.pointerId); touch.id = e.pointerId; touch.active = true; stickMove(e); initAudio(); });
stick.addEventListener('pointermove', e => { if (e.pointerId === touch.id) stickMove(e); });
const stickEnd = e => { if (e.pointerId !== touch.id) return; touch.active = false; touch.x = touch.y = 0; touch.id = -1; knob.style.transform = ''; };
stick.addEventListener('pointerup', stickEnd); stick.addEventListener('pointercancel', stickEnd);
for (const [id, key] of [['#bDrift', 'drift'], ['#bBoost', 'boost']]) {
  const b = document.querySelector(id);
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); touch[key] = true; b.classList.add('on'); initAudio(); });
  const up = () => { touch[key] = false; b.classList.remove('on'); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
}
addEventListener('contextmenu', e => { if (TOUCH) e.preventDefault(); });
function toggleMute() { setMuted(!snd.muted); ui.setMuted(snd.muted); }

/* ---------- particles ---------- */
const PMAX = 700;
const pX = new Float32Array(PMAX), pY = new Float32Array(PMAX), pZ = new Float32Array(PMAX), pVX = new Float32Array(PMAX), pVY = new Float32Array(PMAX),
  pVZ = new Float32Array(PMAX), pL = new Float32Array(PMAX), pM = new Float32Array(PMAX), pS = new Float32Array(PMAX), pG = new Float32Array(PMAX),
  pD = new Float32Array(PMAX), pGrow = new Uint8Array(PMAX), pR = new Float32Array(PMAX), pGr = new Float32Array(PMAX), pB = new Float32Array(PMAX);
const pBuf = new Float32Array(PMAX * 7);
let pN = 0;
function emit(x, y, z, vx, vy, vz, life, size, col, grav = 0, drag = 1, grow = 0) {
  if (pN >= PMAX) return;
  const i = pN++;
  pX[i] = x; pY[i] = y; pZ[i] = z; pVX[i] = vx; pVY[i] = vy; pVZ[i] = vz; pL[i] = pM[i] = life; pS[i] = size; pG[i] = grav; pD[i] = drag;
  pGrow[i] = grow; pR[i] = col[0]; pGr[i] = col[1]; pB[i] = col[2];
}
const partVao = (() => {
  const s = 0.5, P = [-s, -s, -s, s, -s, -s, s, s, -s, -s, s, -s, -s, -s, s, s, -s, s, s, s, s, -s, s, s];
  const I = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 2, 6, 3, 6, 7, 1, 2, 6, 1, 6, 5, 0, 3, 7, 0, 7, 4];
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, pBuf.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribDivisor(5, 1);
  gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 3, gl.FLOAT, false, 28, 16); gl.vertexAttribDivisor(6, 1);
  gl.bindVertexArray(null);
  return { vao, buf };
})();
function stepParticles(dt) {
  let n = 0;
  for (let i = 0; i < pN; i++) {
    pL[i] -= dt;
    if (pL[i] <= 0) continue;
    if (n !== i) {
      pX[n] = pX[i]; pY[n] = pY[i]; pZ[n] = pZ[i]; pVX[n] = pVX[i]; pVY[n] = pVY[i]; pVZ[n] = pVZ[i]; pL[n] = pL[i]; pM[n] = pM[i];
      pS[n] = pS[i]; pG[n] = pG[i]; pD[n] = pD[i]; pGrow[n] = pGrow[i]; pR[n] = pR[i]; pGr[n] = pGr[i]; pB[n] = pB[i];
    }
    const f = Math.exp(-pD[n] * dt);
    pVX[n] *= f; pVY[n] = pVY[n] * f - pG[n] * dt; pVZ[n] *= f;
    pX[n] += pVX[n] * dt; pY[n] += pVY[n] * dt; pZ[n] += pVZ[n] * dt;
    const k = pL[n] / pM[n];
    const s = pS[n] * Math.min(1, k * 2.5) * (pGrow[n] ? 1.8 - k * 0.8 : 1);
    const o = n * 7;
    pBuf[o] = pX[n]; pBuf[o + 1] = pY[n]; pBuf[o + 2] = pZ[n]; pBuf[o + 3] = s; pBuf[o + 4] = pR[n]; pBuf[o + 5] = pGr[n]; pBuf[o + 6] = pB[n];
    n++;
  }
  pN = n;
}
const burst = (x, y, z, n, sp, life, size, col, grav = 8) => { for (let k = 0; k < n; k++) { const a = rand() * TAU, u = rand() * 2 - 1, v = sp * (0.5 + rand() * 0.5), q = Math.sqrt(1 - u * u); emit(x, y, z, Math.cos(a) * v * q, u * v + sp * 0.5, Math.sin(a) * v * q, life, size, col, grav, 1.5); } };

/* ---------- small helpers ---------- */
function shake(a) { if (!RM) cam.shake = Math.max(cam.shake, a); }
const tmpCol = [0, 0, 0], tmp2 = [0, 0];
const toWorld = (lx, lz, out) => { const c = Math.cos(car.h), s = Math.sin(car.h); out[0] = car.x + lx * c + lz * s; out[1] = car.z - lx * s + lz * c; return out; };
const colHit = { v: 0, x: 0, z: 0 };
// `lift`: a boat can climb a slightly higher step (onto bridges, beaches and the road) than wheels can
function collideGrid(o, r, e, lift = 0) {
  let hit = 0, hx = 0, hz = 0;
  const i0 = Math.floor(o.x - r), i1 = Math.floor(o.x + r), j0 = Math.floor(o.z - r), j1 = Math.floor(o.z + r);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (!blocked(i, j, o.y + lift)) continue;
    const cx = clamp(o.x, i, i + 1), cz = clamp(o.z, j, j + 1);
    let dx = o.x - cx, dz = o.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    let d = Math.sqrt(d2);
    if (d < 1e-5) { dx = o.x - (i + 0.5); dz = o.z - (j + 0.5); d = Math.hypot(dx, dz) || 1; d2 = 0; }
    const nx = dx / d, nz = dz / d, pen = d2 === 0 ? r : r - d;
    o.x += nx * pen; o.z += nz * pen;
    const vn = o.vx * nx + o.vz * nz;
    if (vn < 0) { o.vx -= (1 + e) * vn * nx; o.vz -= (1 + e) * vn * nz; if (-vn > hit) { hit = -vn; hx = cx; hz = cz; } }
  }
  colHit.v = hit; colHit.x = hx; colHit.z = hz;
  return hit;
}
const onWater = (x, z) => kindXZ(x, z) === K.WATER;
const distOrigin = () => Math.hypot(car.x, car.z);
const diff = () => S.mode === 'trip' ? Math.max(0, distOrigin() - 60) / 420 : 0;

/* ---------- damage, health, stun ---------- */
function hurt(amount, src, fromX, fromZ) {
  if (car.dead || car.invT > 0 || amount <= 0) return;
  amount *= ST.armor;
  car.hp -= amount; car.invT = 0.5; car.hurtT = clock.t;
  ev('hurt');
  if (S.mode === 'tutorial') { S.flags.hurt = true; car.hp = Math.max(1, car.hp); }
  shake(Math.min(0.12 + amount * 0.012, 0.5)); sfx.hurt(); ui.flash('hurt');
  car.sqV -= 2;
  if (fromX !== undefined) { const dx = car.x - fromX, dz = car.z - fromZ, d = Math.hypot(dx, dz) || 1; car.vx += dx / d * 6; car.vz += dz / d * 6; }
  for (let k = 0; k < 10; k++) emit(car.x, car.y + 0.7, car.z, (rand() - 0.5) * 5, 2 + rand() * 3, (rand() - 0.5) * 5, 0.6, 0.13, k % 2 ? M.C.red : M.C.white, 9, 1.5);
  if (S.mode === 'trip' && car.hp < ST.maxHp * 0.35) hint('lowhp');
  if (car.hp <= 0) die(src);
}
function stun() {
  if (car.stunCd > 0 || car.dead) return;
  car.stunT = ST.stun; car.stunCd = ST.stun + 1.2; car.stunSpin = (rand() < 0.5 ? -1 : 1) * 7; car.drifting = false;
  sfx.stun(); shake(0.15);
  if (S.mode === 'tutorial') S.flags.stun = true; else { hint('cone'); ev('cone'); }
}
function stepHealth(dt) {
  car.invT -= dt; car.stunCd -= dt;
  if (car.stunT > 0) { car.stunT -= dt; car.h += car.stunSpin * dt; car.stunSpin = damp(car.stunSpin, 0, 4, dt); }
  car.regen = false;
  if (!car.dead && car.hp < ST.maxHp && clock.t - car.hurtT > 2.5) { car.hp = Math.min(ST.maxHp, car.hp + ST.regen * dt); car.regen = true; }
}

/* ---------- resources flying to the car ---------- */
const PK = Array.from({ length: 80 }, () => ({ on: false, type: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, spin: 0 }));
function drop(type, n, x, y, z) {
  for (let k = 0; k < n; k++) {
    const p = PK.find(q => !q.on); if (!p) { gain(type); continue; }
    const a = rand() * TAU;
    p.on = true; p.type = type; p.x = x; p.y = y + 0.5; p.z = z; p.vx = Math.cos(a) * 2.5; p.vz = Math.sin(a) * 2.5; p.vy = 5 + rand() * 2; p.t = 0; p.spin = rand() * TAU;
  }
}
function gain(type) {
  S.res[type]++; S.collected++; ui.bumpRes(type); sfx.pick(type);
  if (S.run && S.mode === 'trip') { S.run.material(); ev(type === 0 ? 'wood' : type === 3 ? 'crystal' : 'stone'); }
  if (type === 3) hint('crystal');
}
function stepPickups(dt) {
  for (const p of PK) {
    if (!p.on) continue;
    p.t += dt; p.spin += dt * 6;
    if (p.t < 0.35) { p.vy -= 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; continue; }
    const tx = car.x, ty = car.y + 0.8, tz = car.z, dx = tx - p.x, dy = ty - p.y, dz = tz - p.z, d = Math.hypot(dx, dy, dz);
    const sp = 8 + p.t * 30;
    if (d < 0.6 || p.t > 2.5 || car.dead) { p.on = false; if (!car.dead) gain(p.type); continue; }
    p.x += dx / d * sp * dt; p.y += dy / d * sp * dt; p.z += dz / d * sp * dt;
  }
}

/* ---------- smashing things ---------- */
const LEAF = M.C.leaf2;
function hitTree(o, imp, nx, nz) {
  o.hitT = clock.t; o.hx = -nx * Math.min(imp / 10, 1); o.hz = -nz * Math.min(imp / 10, 1);
  if (imp > 2) for (let k = 0; k < 6 + (imp | 0); k++) emit(o.x, o.y + 1.3 * o.s, o.z, (rand() - 0.5) * 4, rand() * 3, (rand() - 0.5) * 4, 1.2, 0.16, o.type === O.SNOWPINE ? M.C.snow : o.type === O.CACTUS ? M.C.cactus : LEAF, 6, 1.5);
  if (imp < 3 || clock.t < o.cd) return;
  o.cd = clock.t + 0.3;
  const n = imp > 11 ? 2 : 1;
  o.hp -= n; drop(0, n, o.x, o.y + 0.6, o.z); sfx.chop();
  if (o.type === O.CACTUS) hurt(4, 'cactus', o.x, o.z);
  if (o.hp <= 0) {
    o.dead = true; o.deadT = clock.t; o.regrow = clock.t + (W.mode === 'island' ? 25 : 60);
    drop(0, 1, o.x, o.y + 1, o.z); sfx.fell();
    ripple(o.x, o.z, 2.5, 0.25);
  }
}
function hitRock(o, imp, nx, nz) {
  o.hitT = clock.t; o.hx = -nx * 0.5; o.hz = -nz * 0.5;
  if (imp > 7) hurt((imp - 7) * 1.4, 'rock', o.x, o.z);
  if (imp < 3.5 || clock.t < o.cd) return;
  o.cd = clock.t + 0.35;
  o.hp -= imp > 13 ? 2 : 1;
  const col = o.type === O.ORE ? M.C.rust : o.type === O.CRYSTAL ? M.C.crystal : M.C.stone;
  for (let k = 0; k < 10; k++) emit(o.x - nx * o.r, o.y + 0.4, o.z - nz * o.r, (rand() - 0.5) * 4 + nx * 2, 2 + rand() * 3, (rand() - 0.5) * 4 + nz * 2, 0.7, 0.14, k % 2 ? col : M.C.stone, 12, 1);
  if (o.type === O.ROCK) { drop(1, 1, o.x, o.y, o.z); sfx.clink(); }
  else if (o.type === O.ORE) { drop(2, 1, o.x, o.y, o.z); if (rand() < 0.5) drop(1, 1, o.x, o.y, o.z); sfx.clink(); blip(880, 0.1, 'triangle', 0.06, 1200, 0.06); }
  else { if (rand() < 0.6) drop(3, 1, o.x, o.y, o.z); else drop(1, 1, o.x, o.y, o.z); sfx.clink(); blip(1568, 0.2, 'sine', 0.07, 0, 0.05); }
  if (o.hp <= 0) {
    o.dead = true; o.deadT = clock.t; o.regrow = clock.t + (W.mode === 'island' ? 25 : 90);
    drop(o.type === O.ROCK ? 1 : o.type === O.ORE ? 2 : 3, 1, o.x, o.y, o.z); sfx.crumble();
    burst(o.x, o.y + 0.4, o.z, 18, 4, 0.9, 0.2, col, 14);
    ripple(o.x, o.z, 3, 0.3); shake(0.1);
  }
}
function breakCrate(o) {
  o.dead = true; o.deadT = clock.t; o.regrow = W.mode === 'island' ? clock.t + 30 : 0;
  burst(o.x, o.y + 0.4, o.z, 14, 4, 0.8, 0.18, M.C.crate, 12);
  sfx.crumble(); style(STYLE.crate); ev('crate');
  if (o.type === O.FCRATE) { drop(2, 1, o.x, o.y, o.z); drop(rand() < 0.45 ? 3 : 1, 1, o.x, o.y, o.z); sfx.splash(); }
  else { drop(0, 1, o.x, o.y, o.z); drop(rand() < 0.6 ? 1 : 2, 1, o.x, o.y, o.z); }
}

/* ---------- car physics ---------- */
const SPARK = [[1, 1, 1], [0.45, 0.92, 1], [1, 0.62, 0.22], [1, 0.42, 0.9]];
function stepCar(dt) {
  if (car.dead) { car.vx *= Math.exp(-2 * dt); car.vz *= Math.exp(-2 * dt); car.x += car.vx * dt; car.z += car.vz * dt; return false; }
  if (car.fly) return stepFly(dt);
  const fx = Math.sin(car.h), fz = Math.cos(car.h), rx = -fz, rz = fx;
  let vf = car.vx * fx + car.vz * fz, vl = car.vx * rx + car.vz * rz;
  let thr = input.thr, steer = car.steer;
  if (car.stunT > 0) { thr *= 0.4; steer = steer * 0.3 + Math.sin(clock.t * 11) * 0.7; }
  const boat = car.boatOn;
  const usingMeter = input.boost && car.meter > 0.01 && !car.air;
  if (usingMeter) car.meter = Math.max(0, car.meter - dt * 0.42);
  const boosting = car.turbo > 0 || usingMeter;
  if (car.turbo > 0) car.turbo -= dt;
  const maxF = boat ? (boosting ? ST.boatMax * 1.45 : ST.boatMax) : boosting ? ST.maxB : ST.maxF;
  const acc = boat ? ST.acc * 0.62 : ST.acc;
  if (!car.air) {
    if (thr > 0) { if (vf < maxF) vf += thr * (boosting ? acc * 1.36 : acc) * (1 - Math.max(0, vf) / (maxF * 1.08)) * dt + (vf < 0 ? 20 * dt : 0); }
    else if (thr < 0) { if (vf > 0.3) vf -= 26 * dt * -thr; else if (vf > -6) vf -= 12 * dt * -thr; }
    else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (boat ? 2.2 : 3.5) * dt);
    if (boosting) vf += 14 * dt;
    if (vf > maxF) vf -= (vf - maxF) * 1.6 * dt;
    if (input.drift && !car.drifting && Math.abs(vf) > 0.5) vf *= Math.exp(-0.9 * dt);
  }
  if (input.drift && !car.drifting && !car.air && vf > 5 && Math.abs(steer) > 0.3 && car.stunT <= 0) {
    car.drifting = true; car.driftDir = Math.sign(steer); car.driftT = 0; car.level = 0; car.hopV = 2.6;
  }
  if (car.drifting && (!input.drift || Math.hypot(vf, vl) < 3.5)) {
    if (!input.drift && car.level > 0) {
      car.turbo = Math.max(car.turbo, [0, 0.55, 0.95, 1.45][car.level]);
      vf += [0, 3, 5, 7][car.level];
      ripple(car.x, car.z, 2.5 + car.level, 0.22 + car.level * 0.05);
      blip(300, 0.35, 'sawtooth', 0.06, 900); noise(0.4, 0.12, 900, 1, 3000);
      shake(0.12 + car.level * 0.05);
      S.flags.turbo = true;
      style(STYLE.turbo[car.level]); if (car.level >= 2) ev('turbo2');
    }
    car.drifting = false; car.level = 0;
  }
  const sp = Math.min(Math.abs(vf) / 3.5, 1);
  let yaw;
  if (car.drifting) {
    const s = car.driftDir;
    yaw = -s * (1.55 + 0.95 * steer * s) * sp * (ST.steer / 2.5);
    car.driftT += dt * (0.7 + 0.5 * Math.max(0, steer * s)) * ST.charge;
    const lvl = car.driftT > 2.3 ? 3 : car.driftT > 1.4 ? 2 : car.driftT > 0.6 ? 1 : 0;
    if (lvl > car.level) { car.level = lvl; blip([0, 660, 880, 1175][lvl], 0.09, 'square', 0.05); S.flags.driftLv = Math.max(S.flags.driftLv || 0, lvl); }
    car.meter = Math.min(1, car.meter + dt * 0.1);
  } else yaw = -steer * ST.steer * sp * (vf >= 0 ? 1 : -1) / (1 + Math.abs(vf) * 0.028);
  if (car.air) yaw *= 0.35;
  if (car.drifting && !car.air) {
    const spd = Math.hypot(vf, vl) * Math.exp(-0.12 * dt); let va = car.h + Math.atan2(-vl, vf);
    va += wrapA(car.h - va) * (1 - Math.exp(-3.0 * dt));
    car.vx = Math.sin(va) * spd; car.vz = Math.cos(va) * spd;
    vf = car.vx * fx + car.vz * fz; vl = car.vx * rx + car.vz * rz;
  } else {
    const grip = car.air ? 0.2 : boat ? (input.drift ? 1.6 : 3.4 + ST.grip * 0.12) : (input.drift ? 3.5 : ST.grip - Math.min(Math.max(vf, 0), 20) * 0.18);
    const vl2 = vl * Math.exp(-grip * dt), lost = Math.abs(vl - vl2);
    vl = vl2;
    if (!car.air && vf > 0) vf += lost * 0.3;
    car.vx = fx * vf + rx * vl; car.vz = fz * vf + rz * vl;
  }
  car.h += yaw * dt; car.vf = vf; car.lat = vl;
  car.x += car.vx * dt; car.z += car.vz * dt;
  const hitG = collideGrid(car, CAR_R, 0.35, car.boatOn ? 0.25 : 0);
  if (hitG > 2.5) bump(colHit.x, colHit.z, hitG);
  if (hitG > 7.5) hurt((hitG - 7.5) * 1.8, 'crash');
  collideObjects(dt);
  // vertical
  const g = groundAt(car.x, car.z);
  if (car.air) {
    car.vy -= GRAV * dt; car.y += car.vy * dt;
    if (car.y <= g) { land(-car.vy); car.y = g; car.vy = 0; car.air = false; }
  } else if (g < car.y - 0.06) { car.air = true; car.vy = 0; }
  else car.y = g;
  // water: the car becomes a boat
  const wet = !car.air && onWater(car.x, car.z);
  if (wet !== car.boatOn) {
    car.boatOn = wet;
    if (wet) { sfx.splash(); hint('water'); } else blip(500, 0.15, 'triangle', 0.06, 800);
    for (let k = 0; k < 14; k++) { const a = rand() * TAU; emit(car.x + Math.cos(a) * 0.8, car.y + 0.3, car.z + Math.sin(a) * 0.8, Math.cos(a) * 3, 2 + rand() * 2, Math.sin(a) * 3, 0.6, 0.18, wet ? M.C.white : M.C.steel, 9, 2); }
  }
  // pads
  const k = kindXZ(car.x, car.z);
  if (!car.air && k === K.BOOST && clock.t - car.padT > 0.8) {
    car.padT = clock.t; car.turbo = Math.max(car.turbo, 1.2); car.meter = Math.min(1, car.meter + 0.15);
    style(STYLE.pad); ev('pad');
    blip(440, 0.3, 'triangle', 0.12, 1320); noise(0.45, 0.14, 700, 1, 2600); shake(0.15); ripple(car.x, car.z, 3.5, 0.28);
  }
  const speed = Math.hypot(car.vx, car.vz);
  car.rippleT -= dt;
  const cell = Math.floor(car.x) * 7919 + Math.floor(car.z);
  if (!car.air && speed > 0.8 && (cell !== car.lastCell || car.rippleT <= 0)) {
    car.lastCell = cell; car.rippleT = 0.12;
    ripple(car.x, car.z, 1.5 + speed * 0.06 + (boosting ? 1 : 0), 0.05 + Math.min(speed, 23) * 0.009 + (boosting ? 0.06 : 0));
  }
  if (S.mode === 'tutorial' && !car.air) S.tutDist += speed * dt;
  return boosting;
}
function collideObjects(dt) {
  const objs = W.objs;
  for (let n = 0; n < objs.length; n++) {
    const o = objs[n];
    if (o.r === 0 || o.dead || o.hidden || isProp(o.type)) continue;
    const dx = car.x - o.x, dz = car.z - o.z;
    if (dx > 3 || dx < -3 || dz > 3 || dz < -3) continue;
    if (car.y > o.top) continue;
    const rr = CAR_R + (isRock(o.type) ? o.r * (0.55 + 0.45 * o.hp / o.maxHp) : o.r), d2 = dx * dx + dz * dz;
    if (d2 >= rr * rr) continue;
    const d = Math.sqrt(d2) || 1, nx = dx / d, nz = dz / d;
    car.x = o.x + nx * rr; car.z = o.z + nz * rr;
    const vn = car.vx * nx + car.vz * nz;
    if (vn >= 0) continue;
    car.vx -= 1.35 * vn * nx; car.vz -= 1.35 * vn * nz;
    if (car.fly) { car.fspd *= 0.6; }
    const imp = -vn;
    if (isTree(o.type)) hitTree(o, imp, nx, nz);
    else if (isRock(o.type)) hitRock(o, imp, nx, nz);
    else if (imp > 7.5) hurt((imp - 7.5) * 1.8, 'crash');
    if (imp > 2) bump(o.x + nx * o.r, o.z + nz * o.r, imp);
  }
}
function stepFly(dt) {
  const thr = input.thr, steer = car.steer;
  car.h += -steer * ST.flyTurn * dt;
  let spd = car.fspd, vyT = -2;
  if (thr > 0.1) { vyT = 2.8 * thr; spd -= 3.0 * dt * thr; }
  else if (thr < -0.1) { vyT = -9 * -thr; spd += 7 * dt * -thr; }
  else spd += (16 - spd) * 0.15 * dt;
  const boosting = input.boost && car.meter > 0.01;
  if (boosting) { vyT = 6.5; spd += 5 * dt; car.meter = Math.max(0, car.meter - dt * 0.3); }
  if (car.turbo > 0) { car.turbo -= dt; spd += 6 * dt; }
  if (spd < 9) { spd = 9; if (vyT > 0) vyT *= 0.25; }
  spd = Math.min(spd, ST.flyMax);
  if (car.vy > vyT) car.vy = Math.max(vyT, car.vy - 14 * dt); else car.vy = Math.min(vyT, car.vy + 6 * dt);
  if (car.y > 30 && car.vy > 0) car.vy *= Math.exp(-4 * dt);
  car.fspd = spd;
  car.vx = Math.sin(car.h) * spd; car.vz = Math.cos(car.h) * spd; car.vf = spd; car.lat = 0;
  car.x += car.vx * dt; car.z += car.vz * dt; car.y += car.vy * dt;
  const hitG = collideGrid(car, CAR_R, 0.2);
  if (hitG > 2) { bump(colHit.x, colHit.z, hitG); car.fspd *= 0.7; if (hitG > 8) hurt((hitG - 8) * 1.5, 'crash'); }
  collideObjects(dt);
  const g = groundAt(car.x, car.z);
  if (car.y <= g) {
    const v = -car.vy;
    car.fly = false; car.air = false; car.y = g; car.vy = 0; land(v);
    if (v > 12) hurt((v - 12) * 2, 'crash');
    blip(520, 0.15, 'triangle', 0.06, 300); ui.setFly(false);
  }
  return boosting;
}
function launch(o, power, fly) {
  car.vy = power; car.air = true; car.drifting = false; o.sq = 1; o.cd = 0.6;
  ripple(o.x, o.z, 4, 0.32); shake(0.15); blip(260, 0.4, 'sine', 0.2, 980);
  for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; emit(o.x, o.y + 0.3, o.z, Math.cos(a) * 5, 2 + rand() * 2, Math.sin(a) * 5, 0.6, 0.18, fly ? M.C.lav : M.C.pink, 8, 2); }
  if (fly) {
    car.fly = true; car.fspd = Math.max(15, Math.hypot(car.vx, car.vz)); car.launchT = clock.t; car.boatOn = false;
    if (Math.hypot(car.vx, car.vz) < 4) car.h = o.yaw || car.h;
    sfx.wings(); hint('fly'); ui.setFly(true);
  } else { car.vx *= 0.42; car.vz *= 0.42; }
}
function bump(x, z, v) {
  ripple(x, z, 2 + v * 0.15, Math.min(0.12 + v * 0.025, 0.45));
  shake(Math.min(0.06 + v * 0.025, 0.45));
  noise(0.14, Math.min(0.1 + v * 0.03, 0.4), 260, 1.2); blip(120, 0.16, 'triangle', Math.min(0.08 + v * 0.02, 0.25), 60);
  car.sqV -= v * 0.25;
  for (let k = 0; k < 6; k++) emit(x, car.y + 0.4, z, (rand() - 0.5) * 3, 1 + rand() * 2.5, (rand() - 0.5) * 3, 0.5, 0.14, [1, 0.95, 0.75], 9, 2);
}
const FOAM = [0.92, 0.98, 1];
function land(v) {
  if (v < 3) return;
  car.sqV -= v * 0.45;
  ripple(car.x, car.z, Math.min(2.5 + v * 0.25, 6), Math.min(0.15 + v * 0.03, 0.55), 0.04);
  shake(Math.min(v * 0.03, 0.5));
  const wet = onWater(car.x, car.z);
  if (wet) sfx.splash(); else { noise(0.2, Math.min(0.1 + v * 0.02, 0.35), 180, 1); blip(90, 0.2, 'sine', 0.2, 45); }
  if (wet) tmpCol[0] = FOAM[0], tmpCol[1] = FOAM[1], tmpCol[2] = FOAM[2]; else tileColor(car.x, car.z, tmpCol);
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; emit(car.x + Math.cos(a) * 0.6, car.y + 0.1, car.z + Math.sin(a) * 0.6, Math.cos(a) * 4, 1.5 + rand() + (wet ? 2 : 0), Math.sin(a) * 4, 0.55, 0.2, tmpCol, 7, 2.5); }
}
function resetCar() {
  if (car.dead) return;
  if (S.mode === 'trip') {   // back onto the road, a little behind
    const z = car.z, x = roadX(z);
    car.x = x + 0.5; car.z = z; car.h = roadDir(z);
  } else { car.x = ISLAND.spawn.x; car.z = ISLAND.spawn.z; car.h = ISLAND.spawn.h; }
  car.y = groundAt(car.x, car.z); car.vx = car.vz = car.vy = 0; car.drifting = false; car.turbo = 0; car.air = false; car.fly = false; ui.setFly(false);
  cam.yaw = car.h; ripple(car.x, car.z, 4, 0.3);
}

/* ---------- props (cones, crates, balls, floating crates) ---------- */
const nearProps = new Array(96); let nNear = 0;
function gatherProps() {
  nNear = 0;
  for (const o of W.objs) {
    if (!isProp(o.type) || o.dead || o.hidden) continue;
    const dx = o.x - car.x, dz = o.z - car.z;
    if (dx * dx + dz * dz < 400 && nNear < 96) nearProps[nNear++] = o;
  }
}
function stepProps(dt) {
  for (let n = 0; n < nNear; n++) {
    const p = nearProps[n]; if (p.dead) continue;
    const dx = p.x - car.x, dz = p.z - car.z, rr = CAR_R + p.r, d2 = dx * dx + dz * dz;
    if (d2 < rr * rr && Math.abs(p.y - car.y) < 1.1 && !car.dead) {
      const d = Math.sqrt(d2) || 1, nx = dx / d, nz = dz / d, pen = rr - d, im1 = 1 / CAR_M, im2 = 1 / p.m, sum = im1 + im2;
      car.x -= nx * pen * im1 / sum; car.z -= nz * pen * im1 / sum; p.x += nx * pen * im2 / sum; p.z += nz * pen * im2 / sum;
      const vn = (p.vx - car.vx) * nx + (p.vz - car.vz) * nz;
      if (vn < 0) {
        const j = -(1 + p.e) * vn / sum;
        car.vx -= j * im1 * nx; car.vz -= j * im1 * nz; p.vx += j * im2 * nx; p.vz += j * im2 * nz;
        const imp = -vn;
        if (imp > 1.5) {
          p.vy = Math.max(p.vy, Math.min(imp * p.hop, 9)); p.spin = (rand() - 0.5) * imp * 2;
          if (p.type === O.CONE && imp > 3) { if (p.fallT < 0) { p.fallT = clock.t; p.tiltDir = Math.atan2(nx, nz); } stun(); }
          ripple(p.x, p.z, 1.6 + imp * 0.1, Math.min(0.1 + imp * 0.02, 0.35));
          blip(p.type === O.BALL ? 520 : p.type === O.CONE ? 380 : 180, 0.12, p.type === O.CRATE ? 'square' : 'triangle', Math.min(0.05 + imp * 0.012, 0.18), p.type === O.BALL ? 700 : 120);
          if (imp > 6) shake(0.08);
          const col = p.type === O.CONE ? M.C.cone : p.type === O.BALL ? M.C.pink : M.C.crate;
          for (let k = 0; k < 5; k++) emit(p.x, p.y + 0.3, p.z, nx * 2 + (rand() - 0.5) * 3, 1.5 + rand() * 2, nz * 2 + (rand() - 0.5) * 3, 0.5, 0.12, col, 9, 2);
          if ((p.type === O.CRATE && imp > 7) || (p.type === O.FCRATE && imp > 2.5)) { breakCrate(p); continue; }
        }
      }
    }
  }
  for (let a = 0; a < nNear; a++) for (let b = a + 1; b < nNear; b++) {
    const p = nearProps[a], q = nearProps[b]; if (p.dead || q.dead) continue;
    const dx = q.x - p.x, dz = q.z - p.z, rr = p.r + q.r, d2 = dx * dx + dz * dz;
    if (d2 >= rr * rr || Math.abs(p.y - q.y) > 0.8) continue;
    const d = Math.sqrt(d2) || 1, nx = dx / d, nz = dz / d, pen = (rr - d) / 2;
    p.x -= nx * pen; p.z -= nz * pen; q.x += nx * pen; q.z += nz * pen;
    const vn = (q.vx - p.vx) * nx + (q.vz - p.vz) * nz;
    if (vn < 0) {
      const j = -1.4 * vn / (1 / p.m + 1 / q.m);
      p.vx -= j / p.m * nx; p.vz -= j / p.m * nz; q.vx += j / q.m * nx; q.vz += j / q.m * nz;
      if (-vn > 3) { if (q.type === O.CONE && q.fallT < 0) { q.fallT = clock.t; q.tiltDir = Math.atan2(nx, nz); } if (p.type === O.CONE && p.fallT < 0) { p.fallT = clock.t; p.tiltDir = Math.atan2(-nx, -nz); } }
    }
  }
  for (let n = 0; n < nNear; n++) {
    const p = nearProps[n]; if (p.dead) continue;
    p.x += p.vx * dt; p.z += p.vz * dt;
    collideGrid(p, p.r, p.e);
    const g = groundAt(p.x, p.z);
    p.vy -= GRAV * dt; p.y += p.vy * dt;
    if (p.y <= g) {
      p.y = g;
      if (p.vy < -2.5) { p.vy = -p.vy * p.e; if (p.type === O.BALL) ripple(p.x, p.z, 1.4, 0.08); } else p.vy = 0;
    }
    const onGround = p.y <= g + 0.01;
    if (onGround) { const f = Math.exp(-p.fr * dt); p.vx *= f; p.vz *= f; p.spin *= Math.exp(-4 * dt); }
    p.yaw += p.spin * dt;
    const sp = Math.hypot(p.vx, p.vz);
    if (p.type === O.BALL) { p.roll += sp * dt / p.r; if (sp > 0.05) p.rollAx = Math.atan2(p.vx, p.vz); }
    if (p.type === O.CRATE || p.type === O.FCRATE) {
      if (!onGround) p.pitch += dt * 9 * Math.sign(p.spin || 1);
      else { const t = Math.round(p.pitch / (Math.PI / 2)) * (Math.PI / 2); p.pitch = damp(p.pitch, t, 10, dt); }
    }
    if (p.type === O.CONE && p.fallT >= 0) {
      if (clock.t - p.fallT > 5) { p.tilt = damp(p.tilt, 0, 9, dt); if (p.tilt < 0.02) { p.tilt = 0; p.fallT = -1; p.vy = 3; } }
      else p.tilt = damp(p.tilt, Math.PI / 2 - 0.15, 9, dt);
    }
  }
}

/* ---------- things that do something when you touch them ---------- */
function stepThings(dt) {
  const objs = W.objs, t = clock.t;
  for (let n = 0; n < objs.length; n++) {
    const o = objs[n];
    if (o.hidden) continue;
    if (o.dead) {
      if (o.regrow && t > o.regrow && Math.hypot(o.x - car.x, o.z - car.z) > 5) {
        o.dead = false; o.hp = o.maxHp; o.regrow = 0; o.hitT = t; o.hx = o.hz = 0; o.vx = o.vz = o.vy = 0; o.x = o.ax; o.z = o.az; o.y = o.y0; o.tilt = 0; o.fallT = -1;
        ripple(o.x, o.z, 2, 0.2);
      }
      continue;
    }
    const dx = o.x - car.x, dz = o.z - car.z;
    if (dx > 4 || dx < -4 || dz > 4 || dz < -4) { if (o.type === O.SPRING || o.type === O.SKYPAD) o.sq = damp(o.sq, 0, 6, dt); continue; }
    switch (o.type) {
      case O.SPRING: case O.SKYPAD: {
        o.cd -= dt; o.sq = damp(o.sq, 0, 6, dt);
        const r = o.type === O.SKYPAD ? 1.35 : 0.95;
        if (o.cd <= 0 && !car.air && !car.fly && !car.dead && dx * dx + dz * dz < r * r) {
          if (o.type === O.SKYPAD) launch(o, 15, true); else launch(o, 12.5, false);
          S.flags.spring = true;
        }
        break;
      }
      case O.STAR: {
        const dy = o.y + Math.sin(t * 2 + o.ph) * 0.15 - (car.y + 0.5);
        if (!o.got && Math.hypot(dx, dz, dy) < 1.5) {
          o.got = true; o.gotT = t; o.dead = true; o.regrow = 0;
          car.meter = Math.min(1, car.meter + 0.34); sfx.star();
          burst(o.x, o.y, o.z, 24, 5, 0.8, 0.14, C_GOLD, 6);
          ripple(o.x, o.z, 3, 0.25);
          if (S.mode === 'tutorial') {
            S.islandStars++;
            if (S.islandStars === 15) { ui.toast(ui.tr('allStars'), 3); sfx.fanfare(); for (let k = 0; k < 90; k++) { const a = rand() * TAU, v = 2 + rand() * 6; emit(car.x, car.y + 1, car.z, Math.cos(a) * v, 6 + rand() * 6, Math.sin(a) * v, 2.2, 0.16, [[1, 0.5, 0.7], [0.5, 0.85, 1], C_GOLD, [0.6, 0.95, 0.6]][k % 4], 9, 0.8); } }
          } else { S.starsGot++; style(STYLE.star); fuel(STAR_FUEL); ev('star'); }
        }
        break;
      }
      case O.STATION: {
        const px = o.ax - car.x, pz = o.az - car.z, inside = px * px + pz * pz < 1.9;
        if (S.shopLock === o) { if (px * px + pz * pz > 9) S.shopLock = null; }
        else if (inside && !car.air && !car.fly && !car.dead && S.menu === null) openShop(o);
        break;
      }
    }
  }
}
// rings and sky gems are wide apart and high up: checked in 3D whenever the car flies
function stepSky() {
  if (!car.fly) return;
  for (const o of W.objs) {
    if ((o.type !== O.RING && o.type !== O.SKYGEM) || o.dead) continue;
    const dx = o.x - car.x, dy = o.y - (car.y + 0.5), dz = o.z - car.z;
    if (dx * dx + dy * dy + dz * dz > (o.type === O.RING ? 4.4 : 2.6)) continue;
    o.dead = true; o.gotT = clock.t;
    if (o.type === O.RING) { car.meter = Math.min(1, car.meter + 0.22); S.ringScore += 25; sfx.ring(); burst(o.x, o.y, o.z, 20, 5, 0.7, 0.14, C_GOLD, 2); style(STYLE.ring); fuel(RING_FUEL); ev('ring'); }
    else { drop(3, 2, o.x, o.y - 0.5, o.z); sfx.star(); }
  }
}

/* ---------- workshop ---------- */
function openShop(o) {
  S.menu = 'shop'; S.shopLock = o;
  car.vx *= 0.2; car.vz *= 0.2; car.drifting = false; car.turbo = 0;
  if (car.hp < ST.maxHp) { car.hp = ST.maxHp; ui.toast(ui.tr('repaired'), 2); }
  sfx.step(); keys.clear();
  ui.showShop();
}
function closeShop() { S.menu = null; ui.hideShop(); canvas.focus(); }

/* ---------- enemies ---------- */
export const E = { BUG: 0, GOLEM: 1, JELLY: 2, SHARK: 3, CROW: 4, DRONE: 5 };
const EDEF = [
  { r: 0.6, hp: 3, spd: 3.6, dmg: 11, score: 20, dom: 0 },
  { r: 1.0, hp: 10, spd: 1.9, dmg: 24, score: 60, dom: 0 },
  { r: 0.6, hp: 2, spd: 2.0, dmg: 13, score: 25, dom: 1 },
  { r: 0.8, hp: 4, spd: 5.5, dmg: 18, score: 40, dom: 1 },
  { r: 0.55, hp: 1.5, spd: 7, dmg: 10, score: 20, dom: 2 },
  { r: 0.7, hp: 3, spd: 5, dmg: 11, score: 45, dom: 2 },
];
const EN = Array.from({ length: 24 }, () => ({ on: false, type: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, hp: 1, maxHp: 1, st: 0, t: 0, hitT: -9,
  ax: 0, ay: 0, az: 0, r: 0.6, ang: 0, hitCar: false, dmg: 10, born: 0, flap: 0, alt: 6 }));
let faceDt = 0;
function faceTo(e, a) { e.yaw += wrapA(a - e.yaw) * (1 - Math.exp(-8 * faceDt)); }
const ST_IDLE = 0, ST_CHASE = 1, ST_TELE = 2, ST_ATTACK = 3, ST_COOL = 4;
function spawnEnemy(type, x, z, y) {
  const e = EN.find(q => !q.on); if (!e) return null;
  const d = EDEF[type], m = 1 + diff() * 0.35;
  e.on = true; e.type = type; e.x = x; e.z = z; e.vx = e.vy = e.vz = 0; e.yaw = rand() * TAU; e.hp = e.maxHp = d.hp * m; e.st = ST_IDLE; e.t = 0; e.hitT = -9;
  e.r = d.r; e.dmg = d.dmg * (1 + diff() * 0.25); e.hitCar = false; e.born = clock.t; e.ang = rand() * TAU; e.flap = rand() * TAU;
  e.alt = 5 + rand() * 3;
  e.y = y !== undefined ? y : d.dom === 1 ? WATER_Y : d.dom === 2 ? groundAt(x, z) + e.alt : groundAt(x, z);
  hint('enemy');
  return e;
}
function enemyDomainOk(e, x, z) {
  const k = kindXZ(x, z);
  if (EDEF[e.type].dom === 0) return k >= 0 && k !== K.WATER && !blocked(Math.floor(x), Math.floor(z), e.y + 0.1);
  if (EDEF[e.type].dom === 1) return k === K.WATER;
  return true;
}
function moveEnemy(e, vx, vz, dt) {
  const nx = e.x + vx * dt, nz = e.z + vz * dt;
  if (enemyDomainOk(e, nx, nz)) { e.x = nx; e.z = nz; if (EDEF[e.type].dom === 0) e.y = groundAt(e.x, e.z); return true; }
  return false;
}
function telegraph(e, dur) {
  e.st = ST_TELE; e.t = dur; hint('telegraph');
  [sfx.growl, sfx.growl, sfx.bloop, sfx.zap, sfx.caw, sfx.beep][e.type]();
}
function enemyHitCar(e) {
  if (e.hitCar) return;
  e.hitCar = true;
  hurt(e.dmg, ['bug', 'golem', 'jelly', 'shark', 'crow', 'drone'][e.type], e.x, e.z);
}
function damageEnemy(e, amount, fromX, fromZ) {
  e.hp -= amount; e.hitT = clock.t;
  if (fromX !== undefined) { const dx = e.x - fromX, dz = e.z - fromZ, d = Math.hypot(dx, dz) || 1; e.vx += dx / d * 5; e.vz += dz / d * 5; }
  if (e.hp <= 0) killEnemy(e); else sfx.hit();
}
function killEnemy(e) {
  e.on = false; S.kills++; const d = EDEF[e.type];
  const pts = Math.round(d.score * (1 + diff() * 0.3));
  S.killScore += pts; style(pts); ev('kill');
  sfx.pop(); shake(0.1);
  const col = [[0.62, 0.48, 0.92], [0.64, 0.60, 0.76], [1, 0.62, 0.86], [0.40, 0.48, 0.68], [0.30, 0.28, 0.44], [0.92, 0.92, 0.98]][e.type];
  burst(e.x, e.y + 0.5, e.z, 26, 5, 0.9, 0.18, col, 10); burst(e.x, e.y + 0.5, e.z, 10, 4, 0.7, 0.12, C_GOLD, 6);
  if (d.dom !== 2) ripple(e.x, e.z, 3, 0.3);
  const drops = [[[1, 1], [2, 0.4]], [[1, 2], [2, 1.5], [3, 0.35]], [[3, 0.35], [2, 0.5]], [[2, 2], [3, 0.25]], [[0, 0.6], [1, 0.4]], [[2, 2], [3, 0.4]]][e.type];
  for (const [r, n] of drops) { let k = Math.floor(n); if (rand() < n - k) k++; if (k) drop(r, k, e.x, e.y + 0.3, e.z); }
}
function stepEnemies(dt) {
  const t = clock.t;
  for (const e of EN) {
    if (!e.on) continue;
    const dx = car.x - e.x, dz = car.z - e.z, d = Math.hypot(dx, dz) || 0.01, ux = dx / d, uz = dz / d;
    if (d > 80 || (S.mode !== 'trip')) { e.on = false; continue; }
    e.t -= dt; e.flap += dt;
    // knockback velocity fades
    if (EDEF[e.type].dom !== 2) { if (e.vx || e.vz) { moveEnemy(e, e.vx, e.vz, dt); e.vx *= Math.exp(-5 * dt); e.vz *= Math.exp(-5 * dt); if (Math.abs(e.vx) + Math.abs(e.vz) < 0.05) e.vx = e.vz = 0; } }
    const carLow = car.y - groundAt(car.x, car.z) < 2.5;
    faceDt = dt;
    switch (e.type) {
      case E.BUG: {
        if (e.st === ST_IDLE) { e.yaw += Math.sin(t * 0.7 + e.ang) * dt; moveEnemy(e, Math.sin(e.yaw) * 1.2, Math.cos(e.yaw) * 1.2, dt); if (d < 16 && carLow && !car.dead) e.st = ST_CHASE; }
        else if (e.st === ST_CHASE) { faceTo(e, Math.atan2(dx, dz)); moveEnemy(e, ux * EDEF[0].spd, uz * EDEF[0].spd, dt); if (d < 7.5) telegraph(e, 0.75); if (d > 26) e.st = ST_IDLE; }
        else if (e.st === ST_TELE) { faceTo(e, Math.atan2(dx, dz)); if (e.t <= 0) { e.st = ST_ATTACK; e.t = 0.95; e.ax = ux; e.az = uz; e.hitCar = false; blip(220, 0.2, 'sawtooth', 0.06, 500); } }
        else if (e.st === ST_ATTACK) {
          if (!moveEnemy(e, e.ax * 13, e.az * 13, dt)) { e.st = ST_COOL; e.t = 1.2; ripple(e.x, e.z, 2, 0.2); }
          if (rand() < dt * 20) emit(e.x, e.y + 0.1, e.z, (rand() - 0.5) * 2, 1, (rand() - 0.5) * 2, 0.4, 0.15, M.C.white, 4, 2);
          if (d < e.r + CAR_R && carLow) { enemyHitCar(e); e.st = ST_COOL; e.t = 1.3; }
          if (e.t <= 0) { e.st = ST_COOL; e.t = 1.2; }
        } else if (e.t <= 0) e.st = ST_CHASE;
        break;
      }
      case E.GOLEM: {
        if (e.st === ST_IDLE) { if (d < 18 && carLow) e.st = ST_CHASE; }
        else if (e.st === ST_CHASE) { faceTo(e, Math.atan2(dx, dz)); moveEnemy(e, ux * EDEF[1].spd, uz * EDEF[1].spd, dt); if (d < 3.6) telegraph(e, 1.15); if (d > 28) e.st = ST_IDLE; }
        else if (e.st === ST_TELE) { if (e.t <= 0) {
          e.st = ST_COOL; e.t = 1.8; sfx.slam(); shake(0.3); ripple(e.x, e.z, 6, 0.55, 0.05);
          burst(e.x, e.y + 0.2, e.z, 30, 6, 0.8, 0.22, [0.64, 0.60, 0.76], 14);
          if (d < 4.4 && car.y - groundAt(car.x, car.z) < 1.2) { e.hitCar = false; enemyHitCar(e); }
        } }
        else if (e.t <= 0) e.st = ST_CHASE;
        break;
      }
      case E.JELLY: {
        e.y = WATER_Y + Math.sin(t * 2 + e.ang) * 0.12;
        if (e.st === ST_IDLE || e.st === ST_CHASE) { if (d < 18) { moveEnemy(e, ux * EDEF[2].spd, uz * EDEF[2].spd, dt); faceTo(e, Math.atan2(dx, dz)); } if (d < 3.6 && !car.fly) telegraph(e, 0.85); }
        else if (e.st === ST_TELE) { if (e.t <= 0) {
          e.st = ST_COOL; e.t = 1.6; sfx.zap(); ripple(e.x, e.z, 3, 0.3);
          for (let k = 0; k < 20; k++) { const a = k / 20 * TAU; emit(e.x + Math.cos(a) * 1.5, e.y + 0.4, e.z + Math.sin(a) * 1.5, Math.cos(a) * 4, 1, Math.sin(a) * 4, 0.35, 0.12, [1, 0.95, 0.5], 0, 2); }
          if (d < 3.1 && car.y < 1.5) { e.hitCar = false; enemyHitCar(e); }
        } }
        else if (e.t <= 0) e.st = ST_CHASE;
        break;
      }
      case E.SHARK: {
        e.y = WATER_Y;
        const carWet = car.boatOn || onWater(car.x, car.z);
        if (e.st === ST_IDLE) { e.ang += dt * 0.6; moveEnemy(e, Math.sin(e.ang) * 2.5, Math.cos(e.ang) * 2.5, dt); e.yaw = e.ang + Math.PI / 2; if (d < 20 && carWet) { e.st = ST_CHASE; e.t = 2 + rand() * 1.5; e.ang = Math.atan2(-dx, -dz); } }
        else if (e.st === ST_CHASE) {   // circle the car
          e.ang += dt * 0.9;
          const tx = car.x + Math.sin(e.ang) * 7, tz = car.z + Math.cos(e.ang) * 7, ex = tx - e.x, ez = tz - e.z, el = Math.hypot(ex, ez) || 1;
          moveEnemy(e, ex / el * EDEF[3].spd, ez / el * EDEF[3].spd, dt); faceTo(e, Math.atan2(ex, ez));
          if (e.t <= 0 && carWet && d < 12) telegraph(e, 0.65);
          if (d > 30 || !carWet) { if (e.t <= -4) e.st = ST_IDLE; }
        } else if (e.st === ST_TELE) { faceTo(e, Math.atan2(dx, dz)); if (rand() < dt * 30) emit(e.x, e.y + 0.3, e.z, (rand() - 0.5) * 2, 2, (rand() - 0.5) * 2, 0.4, 0.14, FOAM, 8, 2); if (e.t <= 0) { e.st = ST_ATTACK; e.t = 1.1; e.ax = ux; e.az = uz; e.hitCar = false; } }
        else if (e.st === ST_ATTACK) {
          e.yaw = Math.atan2(e.ax, e.az);
          if (!moveEnemy(e, e.ax * 15, e.az * 15, dt)) e.t = 0;
          if (rand() < dt * 40) emit(e.x, e.y + 0.2, e.z, (rand() - 0.5) * 3, 2.5, (rand() - 0.5) * 3, 0.5, 0.16, FOAM, 8, 2);
          if (d < e.r + CAR_R + 0.2 && car.y < 1) { enemyHitCar(e); e.t = 0; }
          if (e.t <= 0) { e.st = ST_COOL; e.t = 1.6; }
        } else if (e.t <= 0) { e.st = ST_CHASE; e.t = 2 + rand() * 1.5; }
        break;
      }
      case E.CROW: {
        const base = Math.max(groundAt(e.x, e.z), car.fly ? car.y - 1 : groundAt(car.x, car.z)) + e.alt;
        if (e.st === ST_IDLE || e.st === ST_CHASE) {
          e.ang += dt * (e.st === ST_CHASE ? 1.1 : 0.5);
          const rad = e.st === ST_CHASE ? 6.5 : 9, tx = (e.st === ST_CHASE ? car.x : e.x) + Math.sin(e.ang) * rad * (e.st === ST_CHASE ? 1 : 0.2), tz = (e.st === ST_CHASE ? car.z : e.z) + Math.cos(e.ang) * rad * (e.st === ST_CHASE ? 1 : 0.2);
          const ex = tx - e.x, ez = tz - e.z, el = Math.hypot(ex, ez) || 1, v = Math.min(EDEF[4].spd + (car.fly ? car.fspd * 0.7 : 0), el * 3);
          e.x += ex / el * v * dt; e.z += ez / el * v * dt; e.y = damp(e.y, base, 2, dt); faceTo(e, Math.atan2(ex, ez));
          if (e.st === ST_IDLE && d < 18) { e.st = ST_CHASE; e.t = 1.5 + rand() * 1.5; }
          if (e.st === ST_CHASE && e.t <= 0) telegraph(e, 0.7);
        } else if (e.st === ST_TELE) {
          faceTo(e, Math.atan2(dx, dz)); e.y = damp(e.y, base + 0.8, 3, dt);
          if (car.fly) { e.x += car.vx * dt; e.z += car.vz * dt; }
          if (e.t <= 0) { const ty = car.y + 0.6 - e.y, l = Math.hypot(dx, ty, dz) || 1; e.st = ST_ATTACK; e.t = 1.3; e.ax = dx / l; e.ay = ty / l; e.az = dz / l; e.hitCar = false; }
        } else if (e.st === ST_ATTACK) {
          const v = 15 + (car.fly ? car.fspd * 0.6 : 0);
          e.x += e.ax * v * dt; e.y += e.ay * v * dt; e.z += e.az * v * dt; e.yaw = Math.atan2(e.ax, e.az);
          if (e.y < groundAt(e.x, e.z) + 0.3) { e.y = groundAt(e.x, e.z) + 0.3; e.t = Math.min(e.t, 0.1); }
          if (Math.hypot(dx, car.y + 0.5 - e.y, dz) < e.r + CAR_R + 0.1) { enemyHitCar(e); e.t = 0; }
          if (e.t <= 0) { e.st = ST_COOL; e.t = 1.6; }
        } else { e.y = damp(e.y, base, 2, dt); e.x -= e.ax * 4 * dt; e.z -= e.az * 4 * dt; if (car.fly) { e.x += car.vx * dt * 0.8; e.z += car.vz * dt * 0.8; } if (e.t <= 0) { e.st = ST_CHASE; e.t = 1.2 + rand() * 1.5; } }
        break;
      }
      case E.DRONE: {
        const base = (car.fly ? car.y + 2 : groundAt(car.x, car.z) + 5.5);
        e.y = damp(e.y, base + Math.sin(t * 2 + e.ang) * 0.3, 1.5, dt);
        if (e.st !== ST_TELE) {
          const want = 10, ex = (e.x - car.x) / d, ez = (e.z - car.z) / d;
          const tx = car.x + ex * want, tz = car.z + ez * want, gx = tx - e.x, gz = tz - e.z, gl_ = Math.hypot(gx, gz) || 1;
          const v = Math.min(EDEF[5].spd + (car.fly ? car.fspd : 0), gl_ * 2);
          e.x += gx / gl_ * v * dt; e.z += gz / gl_ * v * dt;
        } else if (car.fly) { e.x += car.vx * dt; e.z += car.vz * dt; }
        faceTo(e, Math.atan2(dx, dz));
        if (e.st === ST_IDLE) { if (d < 22) { e.st = ST_CHASE; e.t = 1.5; } }
        else if (e.st === ST_CHASE) { if (e.t <= 0 && d < 18) telegraph(e, 0.95); }
        else if (e.st === ST_TELE) { if (e.t <= 0) { fireOrb(e); e.st = ST_CHASE; e.t = 2.2 + rand(); } }
        break;
      }
    }
    // the car rams critters (and hurts them most when it goes fast)
    if (!car.dead) {
      const cy = car.y + 0.5, ey = e.y + (EDEF[e.type].dom === 2 ? 0 : e.type === E.GOLEM ? 1.1 : 0.3), dy = cy - ey;
      const rr = e.r + CAR_R;
      if (d < rr && Math.abs(dy) < rr + 0.3) {
        const nx = -ux, nz = -uz;   // from car to enemy
        const rel = (car.vx - e.vx) * nx + (car.vz - e.vz) * nz;
        if (rel > 5.5 && clock.t - e.hitT > 0.25) {
          damageEnemy(e, (rel - 4) * 0.32 * ST.ram * (car.boosting ? 1.6 : 1), car.x, car.z);
          bump(e.x, e.z, rel * 0.6);
          car.vx -= nx * rel * 0.45; car.vz -= nz * rel * 0.45;
          if (car.fly) car.fspd *= 0.8;
        } else if (EDEF[e.type].dom === 0 && e.on) {   // push apart
          const pen = rr - d; car.x -= nx * pen * 0.6; car.z -= nz * pen * 0.6; e.x += nx * pen * 0.4; e.z += nz * pen * 0.4;
        }
      }
    }
  }
}
/* enemy orbs */
const OR = Array.from({ length: 24 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, dmg: 10 }));
function fireOrb(e) {
  const o = OR.find(q => !q.on); if (!o) return;
  const tx = car.x + car.vx * 0.4, ty = car.y + 0.6, tz = car.z + car.vz * 0.4, dx = tx - e.x, dy = ty - e.y, dz = tz - e.z, l = Math.hypot(dx, dy, dz) || 1, v = 15;
  o.on = true; o.x = e.x; o.y = e.y; o.z = e.z; o.vx = dx / l * v; o.vy = dy / l * v; o.vz = dz / l * v; o.t = 3; o.dmg = e.dmg;
  sfx.fire();
}
function stepOrbs(dt) {
  for (const o of OR) {
    if (!o.on) continue;
    o.t -= dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    if (rand() < dt * 30) emit(o.x, o.y, o.z, 0, 0, 0, 0.3, 0.14, [1, 0.5, 0.6], 0, 1);
    if (Math.hypot(o.x - car.x, o.y - car.y - 0.5, o.z - car.z) < 0.95 && !car.dead) { o.on = false; hurt(o.dmg, 'drone', o.x, o.z); burst(o.x, o.y, o.z, 12, 4, 0.5, 0.15, [1, 0.4, 0.5], 6); continue; }
    if (o.t <= 0 || o.y < groundAt(o.x, o.z)) { o.on = false; burst(o.x, o.y, o.z, 8, 3, 0.4, 0.12, [1, 0.4, 0.5], 6); }
  }
}
/* the car's star blaster */
const BL = Array.from({ length: 48 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, dmg: 1, tg: null }));
let aimTarget = null;
function stepWeapon(dt) {
  car.fireCd -= dt;
  aimTarget = null;
  if (S.lv[3] === 0 || car.dead || S.mode !== 'trip') return;
  const fx = Math.sin(car.h), fz = Math.cos(car.h), R = ST.wRange;
  let best = 1e9;
  for (const e of EN) {
    if (!e.on) continue;
    const dx = e.x - car.x, dz = e.z - car.z, dy = e.y - car.y, d = Math.hypot(dx, dz);
    if (d > R || Math.abs(dy) > R * 0.7) continue;
    if ((dx * fx + dz * fz) / (d || 1) < 0.25 && d > 3) continue;
    if (d < best) { best = d; aimTarget = e; }
  }
  if (aimTarget) {
    car.tyaw += wrapA(Math.atan2(aimTarget.x - car.x, aimTarget.z - car.z) - car.h - car.tyaw) * (1 - Math.exp(-14 * dt));
    if (car.fireCd <= 0) {
      car.fireCd = ST.wCd;
      for (let s = 0; s < (ST.twin ? 2 : 1); s++) fireBolt(aimTarget, ST.twin ? (s ? 0.12 : -0.12) : 0);
      sfx.pew();
    }
  } else car.tyaw = damp(car.tyaw, 0, 5, dt);
}
function fireBolt(tg, side) {
  const b = BL.find(q => !q.on); if (!b) return;
  const a = car.h + car.tyaw, c = Math.cos(a), s = Math.sin(a);
  b.x = car.x + c * side + s * 0.5; b.z = car.z - s * side + c * 0.5; b.y = car.y + 1.2 + car.hop;
  const ty = tg.y + (tg.type === E.GOLEM ? 1.2 : 0.4), dx = tg.x - b.x, dy = ty - b.y, dz = tg.z - b.z, l = Math.hypot(dx, dy, dz) || 1, v = 32;
  b.on = true; b.vx = dx / l * v + car.vx * 0.5; b.vy = dy / l * v; b.vz = dz / l * v + car.vz * 0.5; b.t = ST.wRange / v + 0.3; b.dmg = ST.wDmg; b.tg = tg;
}
function stepBolts(dt) {
  for (const b of BL) {
    if (!b.on) continue;
    b.t -= dt;
    const tg = b.tg;
    if (tg && tg.on) {   // gentle homing
      const ty = tg.y + (tg.type === E.GOLEM ? 1.2 : 0.4), dx = tg.x - b.x, dy = ty - b.y, dz = tg.z - b.z, l = Math.hypot(dx, dy, dz) || 1, v = Math.hypot(b.vx, b.vy, b.vz);
      const k = 1 - Math.exp(-10 * dt);
      b.vx += (dx / l * v - b.vx) * k; b.vy += (dy / l * v - b.vy) * k; b.vz += (dz / l * v - b.vz) * k;
    }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    for (const e of EN) {
      if (!e.on) continue;
      const ey = e.y + (e.type === E.GOLEM ? 1.2 : 0.4);
      if (Math.hypot(e.x - b.x, ey - b.y, e.z - b.z) < e.r + 0.4) { b.on = false; damageEnemy(e, b.dmg, b.x - b.vx * 0.05, b.z - b.vz * 0.05); burst(b.x, b.y, b.z, 6, 3, 0.3, 0.1, C_GOLD, 4); break; }
    }
    if (b.on && (b.t <= 0 || b.y < groundAt(b.x, b.z) - 0.2)) b.on = false;
  }
}
/* who comes out where: the domain of the spot decides; the distance from the start decides how many and how tough */
function stepSpawner(dt) {
  if (S.mode !== 'trip' || car.dead) return;
  S.spawnT -= dt; if (S.spawnT > 0) return;
  const df = diff(), d0 = distOrigin();
  S.spawnT = Math.max(1.3, 4.6 - df * 0.9) * (0.7 + rand() * 0.6);
  if (d0 < 75) return;
  let alive = 0; for (const e of EN) if (e.on) alive++;
  if (alive >= Math.min(3 + Math.floor(df * 2.5), 14)) return;
  const a = car.h + (rand() - 0.5) * 2.6, r = 26 + rand() * 12, x = car.x + Math.sin(a) * r, z = car.z + Math.cos(a) * r;
  if (car.fly) { spawnEnemy(d0 > 220 && rand() < 0.4 ? E.DRONE : E.CROW, x, z, car.y + (rand() - 0.3) * 4); return; }
  const k = kindXZ(x, z);
  if (k < 0) return;
  if (k === K.WATER) { spawnEnemy(d0 > 140 && rand() < 0.45 ? E.SHARK : E.JELLY, x, z); return; }
  if (blocked(Math.floor(x), Math.floor(z), groundAt(x, z) + 0.1)) return;
  const b = biomeAt(x, z), q = rand();
  if (b === BIOME.ROCKY && d0 > 180 && q < 0.45) spawnEnemy(E.GOLEM, x, z);
  else if (d0 > 120 && q < 0.25) spawnEnemy(E.CROW, x, z);
  else if (d0 > 320 && q < 0.35) spawnEnemy(E.DRONE, x, z);
  else spawnEnemy(E.BUG, x, z);
}

/* ---------- hints: each shows once per visit, when it first matters ---------- */
function hint(id) {
  if (S.hints[id] || S.mode !== 'trip') return;
  S.hints[id] = true; ui.toast(ui.tr('h_' + id), 3.6);
}

/* ---------- tutorial ---------- */
const TUT = ['drive', 'drift', 'cone', 'wood', 'stone', 'hp', 'spring', 'shop', 'goal', 'gate'];
const GOAL_STARS = 2;
let island = null;
function tutTarget(id) {
  let best = null, bd = 1e9;
  const pick = test => { for (const o of W.objs) { if (o.dead || o.hidden || !test(o)) continue; const d = Math.hypot(o.x - car.x, o.z - car.z); if (d < bd) { bd = d; best = o; } } };
  if (id === 'cone') pick(o => o.type === O.CONE && o.fallT < 0);
  else if (id === 'wood') pick(o => o.type === O.TREE || o.type === O.PINE);
  else if (id === 'stone') pick(o => (S.res[2] - S.stepRes[2] < 1 ? o.type === O.ORE : isRock(o.type)));
  else if (id === 'spring') pick(o => o.type === O.SPRING);
  else if (id === 'goal') pick(o => o.type === O.STAR);
  else if (id === 'shop') return island.station;
  else if (id === 'gate') return island.gate;
  return best;
}
function tutProgress(id) {
  const g = r => S.res[r] - S.stepRes[r];
  switch (id) {
    case 'drive': return [Math.min(25, S.tutDist) | 0, 25];
    case 'wood': return [Math.min(3, g(0)), 3];
    case 'stone': return [Math.min(2, g(1)) + Math.min(1, g(2)), 3];
    case 'goal': return [Math.min(GOAL_STARS, S.islandStars - S.flags.stars0), GOAL_STARS];
    default: return null;
  }
}
function tutDone(id) {
  const g = r => S.res[r] - S.stepRes[r];
  switch (id) {
    case 'drive': return S.tutDist >= 25;
    case 'drift': return !!S.flags.turbo;
    case 'cone': return !!S.flags.stun;
    case 'wood': return g(0) >= 3;
    case 'stone': return g(1) >= 2 && g(2) >= 1;
    case 'hp': return !!S.flags.hurt && car.hp >= ST.maxHp - 0.01 && S.stepT > 1;
    case 'spring': return !!S.flags.spring;
    case 'shop': return !!S.flags.bought && S.menu === null;
    // the road trip's goal: a fuel clock, topped up by stars and rings, workshops and missions; practised by grabbing stars.
    // If the island has fewer stars left than that, reading the card for a while is enough.
    case 'goal': return S.islandStars - S.flags.stars0 >= GOAL_STARS || (S.stepT > 12 && 15 - S.islandStars < GOAL_STARS);
    default: return false;
  }
}
function enterTutStep(n) {
  S.tutStep = n; S.stepT = 0; S.stepRes = S.res.slice();
  const id = TUT[n];
  if (id === 'drift') S.flags.turbo = false;
  if (id === 'cone') S.flags.stun = false;
  if (id === 'hp') S.flags.hurt = car.hp < ST.maxHp - 0.5;
  if (id === 'spring') S.flags.spring = false;
  if (id === 'shop') { S.flags.bought = false; S.shopLock = null; }
  if (id === 'goal') S.flags.stars0 = S.islandStars;
  if (id === 'gate') {
    island.gate.hidden = false; for (const p of island.posts) p.hidden = false;
    ripple(island.gate.x, island.gate.z, 7, 0.45, 0.05); sfx.fanfare();
    burst(island.gate.x, 2, island.gate.z, 50, 6, 1.2, 0.16, C_GOLD, 6);
  }
  ui.objective(n, TUT.length, id, tutProgress(id));
}
let tutCheckT = 0;
function stepTutorial(dt) {
  if (S.mode !== 'tutorial') return;
  S.stepT += dt;
  const id = TUT[S.tutStep];
  tutCheckT -= dt;
  if (tutCheckT <= 0) { tutCheckT = 0.12; ui.objectiveProgress(tutProgress(id), id === 'shop' && !anyAffordable()); }
  if (id === 'gate') {
    const g = island.gate;
    if (Math.abs(car.x - g.x) < 0.6 && Math.abs(car.z - g.z) < 2.2 && !car.air) finishTutorial(true);
    return;
  }
  if (S.stepT > 0.4 && tutDone(id)) {
    sfx.step(); ui.objectiveDone();
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; emit(car.x, car.y + 1.4, car.z, Math.cos(a) * 3, 3, Math.sin(a) * 3, 0.7, 0.12, k % 2 ? C_GOLD : M.C.mint, 6, 1.5); }
    enterTutStep(S.tutStep + 1);
  }
}
const anyAffordable = () => [0, 1, 2, 3].some(i => upgradeInfo(i).can);
function finishTutorial(drive) {
  if (S.mode !== 'tutorial' || S.leaving) return;
  S.leaving = true;
  save.tut = 1; writeSave();
  ui.hideObjective();
  if (drive) { sfx.fanfare(); transition(() => startTrip(true, 'run')); }
}

/* ---------- modes ---------- */
function resetRunState(keep) {
  if (!keep) { S.res = [0, 0, 0, 0]; S.lv = [0, 0, 0, 0]; }
  S.score = 0; S.kills = 0; S.killScore = 0; S.collected = 0; S.starsGot = 0; S.ringScore = 0; S.maxDist = 0; S.time = 0; S.zone = 1; S.killedBy = '';
  S.flags = {}; S.spawnT = 4; S.shopLock = null; S.menu = null; S.paused = false; S.deadT = 0; S.islandStars = 0; S.leaving = false;
  for (const e of EN) e.on = false; for (const p of PK) p.on = false; for (const b of BL) b.on = false; for (const o of OR) o.on = false;
  car.dead = false; car.vx = car.vz = car.vy = 0; car.drifting = false; car.turbo = 0; car.air = false; car.fly = false; car.boatOn = false; car.boat = 0; car.wing = 0;
  car.stunT = 0; car.stunCd = 0; car.invT = 0; car.meter = 0.5; car.hurtT = -9; car.tyaw = 0; car.fireCd = 0; car.hop = 0; car.sq = 0;
  ST.maxHp = 0; calcStats(); car.hp = ST.maxHp;
  S.run = null; S.nextCp = 0; S.outT = -1; S.ended = false; S.airT = 0; S.driftReal = 0; S.placeT = 0; S.milestone = 500;
  ui.setFly(false); ui.missions(null);
}
function startTutorial() {
  initAudio(); resetRunState(false);
  island = buildIsland();
  S.mode = 'tutorial'; S.tutDist = 0;
  car.x = ISLAND.spawn.x; car.z = ISLAND.spawn.z; car.h = ISLAND.spawn.h; car.y = 0; cam.yaw = car.h;
  ui.hideAll(); ui.setMode('tutorial'); enterTutStep(0); canvas.focus();
}
// kind 'run': the road trip run (fuel clock, score on the board); 'free': free drive (no clock, no score, missions pay coins)
function startTrip(keep, kind = S.kind) {
  initAudio(); resetRunState(keep);
  S.kind = kind === 'free' ? 'free' : 'run';
  const timed = S.kind === 'run';
  const round = timed ? roundFn?.() : null;   // the scoreboard's daily switch: today's world and missions for everyone
  S.daily = !!round?.daily;
  S.seed = (Date.now() ^ (rand() * 4294967296)) >>> 0;
  const q = new URLSearchParams(location.search).get('seed');
  if (S.daily && Number.isFinite(round.seed)) S.seed = round.seed >>> 0;
  else if (q && /^\d{1,9}$/.test(q)) S.seed = +q;
  S.run = new Run({ timed, rand: S.daily ? round.random : rand, startFuel: tankFuel(save.perks[0]) });
  if (!keep) { const kit = kitRes(save.perks[1]); for (let r = 0; r < 4; r++) S.res[r] += kit[r]; }
  buildOpen(S.seed);
  S.mode = 'trip';
  car.x = roadX(0.5) + 0.5; car.z = 0.5; car.h = roadDir(0.5); car.y = groundAt(car.x, car.z); cam.yaw = car.h;
  cam.x = car.x - Math.sin(car.h) * 7; cam.z = car.z - Math.cos(car.h) * 7; cam.y = 4;
  save.runs++; writeSave();
  ui.hideAll(); ui.hideObjective(); ui.setMode('trip'); ui.setRunKind(S.kind); canvas.focus();
  ui.missions(S.run);
  ui.toast(ui.tr(timed ? (save.runs <= 3 ? 'runGoFirst' : 'runGo') : 'freeGo'), timed && save.runs <= 3 ? 6 : 3.2);
}
function startPrimary() { if (save.tut) startTrip(false, 'run'); else startTutorial(); }
function toMenu() {
  S.mode = 'title'; S.paused = false; S.menu = null;
  island = buildIsland(); resetRunState(false);
  car.x = ISLAND.spawn.x; car.z = ISLAND.spawn.z; car.h = ISLAND.spawn.h; car.y = 0;
  ui.hideAll(); ui.hideObjective(); ui.setMode('title'); ui.showTitle(save);
}
let roundFn = null;
/** index.html hands over the scoreboard's round() (the daily switch) */
export const onRunStart = f => { roundFn = f; };
function togglePause() {
  if (S.menu === 'shop' || car.dead || S.ended) return;
  S.paused = !S.paused; S.menu = S.paused ? 'pause' : null;
  if (S.paused) { ui.showPause(S.mode); keys.clear(); } else { ui.hidePause(); canvas.focus(); }
}
function transition(fn) { ui.fade(true); setTimeout(() => { fn(); ui.fade(false); }, 380); }
function die(src) {
  if (car.dead) return;
  car.dead = true; car.hp = 0; S.killedBy = src; S.deadT = clock.t; car.fly = false; ui.setFly(false);
  sfx.boom(); shake(0.6);
  ripple(car.x, car.z, 9, 0.5, 0.05);
  const body = PAINTS[save.paint].body;
  burst(car.x, car.y + 0.6, car.z, 60, 7, 1.4, 0.22, body, 10); burst(car.x, car.y + 0.6, car.z, 30, 6, 1.2, 0.18, M.C.roof, 10); burst(car.x, car.y + 0.6, car.z, 20, 5, 1, 0.2, [0.4, 0.38, 0.5], 4);
  car.vy = 7; car.air = true;
  endRun(src, 1700);
}
/* ---------- the run: fuel, checkpoints, missions, style ---------- */
function ev(name, amount = 1) {
  if (!S.run || S.mode !== 'trip' || S.ended) return;
  const fin = S.run.event(name, amount);
  for (const f of fin) missionDone(f);
}
function missionDone(f) {
  sfx.star(); blip(1046, 0.18, 'triangle', 0.08, 1568);
  const r = f.reward, timed = S.run.timed;
  ui.toast(ui.tr(timed ? 'mDone' : 'mDoneFree', { m: ui.missionText(f), p: r.pts, f: r.fuel, c: r.coins }), 3);
  ui.missionFlash();
  for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; emit(car.x, car.y + 1.4, car.z, Math.cos(a) * 3.5, 3.5, Math.sin(a) * 3.5, 0.8, 0.13, k % 2 ? C_GOLD : M.C.mint, 6, 1.5); }
}
function style(pts) { if (S.run && S.mode === 'trip' && !S.ended && pts > 0) S.run.addStyle(pts); }
function fuel(s) { if (S.run && S.mode === 'trip' && !S.ended) S.run.addFuel(s); }
// once a frame while on the trip
function stepRun(dt) {
  const R = S.run; if (!R || S.ended || car.dead) return;
  const speed = Math.hypot(car.vx, car.vz);
  if (S.outT < 0 && R.tick(dt)) outOfFuel();
  R.setDist(S.maxDist);
  ev('dist', speed * dt);
  if (car.drifting) { S.driftReal += dt; ev('drift', S.driftReal); } else S.driftReal = 0;
  if (car.fly) ev('glide', dt);
  if (car.boatOn) ev('sail', speed * dt);
  if (car.air && !car.fly) S.airT += dt;
  else if (S.airT > 0) { if (S.airT > 0.6) style(Math.round(STYLE.airPerSec * S.airT)); S.airT = 0; }
  // checkpoints: the workshops on the road, every STATION_DZ m
  const zs = STATION_Z0 + STATION_DZ * S.nextCp;
  if (car.z >= zs) {
    const c = R.checkpoint(S.nextCp); S.nextCp++;
    sfx.fanfare(); ripple(car.x, car.z, 6, 0.4, 0.05);
    ui.toast(ui.tr(R.timed ? 'cpTimed' : 'cpFree', { n: S.nextCp, f: c.fuel, p: c.pts }), 2.6);
    for (const f of c.done) missionDone(f);
  }
  // a new kind of place (desert, snow, sea…) the first time this run
  S.placeT -= dt;
  if (S.placeT <= 0) {
    S.placeT = 0.5;
    const b = car.boatOn ? BIOME.SEA : biomeAt(car.x, car.z);
    if (R.place(b)) {
      const first = !(save.places & (1 << b));
      save.places |= 1 << b;
      ui.toast(ui.tr(R.timed ? 'placeNew' : 'placeNewFree', { p: ui.tr('pl' + b) }) + (first ? ' ' + ui.tr('placeFirst') : ''), 2.8);
      sfx.step();
    }
  }
  if (S.maxDist >= S.milestone) { ui.toast(ui.tr('milestone', { n: S.milestone }), 2); S.milestone += 500; }
  // empty tank: the car rolls to a stop (or glides down), then the run ends
  if (S.outT >= 0) {
    S.outT += dt;
    if ((speed < 0.8 && !car.air && !car.fly) || S.outT > 7) endRun('fuel', 900);
  }
}
function outOfFuel() {
  S.outT = 0; car.turbo = 0; car.drifting = false;
  sfx.nope(); ui.toast(ui.tr('outFuel'), 3);
}
function endRun(src, delay) {
  if (S.ended || !S.run || S.mode !== 'trip') return;
  S.ended = true; S.killedBy = src;
  const R = S.run, timed = R.timed, score = R.score, dist = Math.round(S.maxDist), coins = R.coins;
  const newBest = timed && score > save.bestScore;
  if (timed) { save.bestScore = Math.max(save.bestScore, score); save.bestDist = Math.max(save.bestDist, dist); }
  save.coins += coins; save.missions += R.done;
  writeSave();
  const result = { timed, daily: S.daily, score, dist, kills: S.kills, collected: S.collected, stars: S.starsGot, time: S.time, src, newBest,
    bestScore: save.bestScore, bestDist: save.bestDist, lv: S.lv.slice(), parts: R.breakdown(), cps: R.cps, missions: R.done, bestCombo: R.bestCombo,
    coins, coinsTotal: save.coins, places: R.places };
  setTimeout(() => {
    if (S.mode !== 'trip' || S.run !== R) return;
    S.mode = 'dead'; ui.showResult(result);
    if (timed) for (const f of runEndFns) f(result);
  }, delay);
}
const calcScore = () => S.run ? S.run.score : 0;
const runEndFns = [];
/** called once per finished road trip run (not free drive) with the result; index.html records it on the scoreboard */
export const onRunEnd = f => runEndFns.push(f);
function garageBuy(kind, i) {
  const next = buyItem(save, kind, i);
  if (!next) { sfx.nope(); return false; }
  const bought = next.coins !== save.coins;
  save = next; writeSave(); setPaint(save.paint);
  if (bought) sfx.buy(); else sfx.step();
  ui.showGarage(save);
  return true;
}

ui.init({
  primary: startPrimary, tutorial: startTutorial, free: () => startTrip(false, 'free'), resume: togglePause,
  restart: () => { S.paused = false; if (S.mode === 'tutorial') startTutorial(); else startTrip(false); },
  menu: toMenu, buy, closeShop, mute: () => { initAudio(); toggleMute(); },
  skipTut: () => { if (S.mode === 'tutorial') finishTutorial(false); else { save.tut = 1; writeSave(); } transition(() => startTrip(false, 'run')); },
  pause: togglePause, again: () => startTrip(false), info: upgradeInfo, res: () => S.res,
  garage: () => ui.showGarage(save), garageBuy, save: () => save,
});
ui.setMuted(snd.muted);

/* ---------- rendering ---------- */
const VP = new Float32Array(16), PROJ = new Float32Array(16), VIEW = new Float32Array(16), MM = new Float32Array(16), M2 = new Float32Array(16), M3 = new Float32Array(16);
const SUN = (() => { const v = [0.42, 0.82, 0.38], l = Math.hypot(...v); return v.map(c => c / l); })();
const FOG = [1.0, 0.90, 0.93];
const shArr = new Float32Array(24 * 4);
let dpr = Math.min(devicePixelRatio || 1, 1.75), Wd = 0, Hh = 0;
function resize() {
  const w = Math.max(1, Math.round(innerWidth * dpr)), h = Math.max(1, Math.round(innerHeight * dpr));
  if (w !== Wd || h !== Hh) { Wd = canvas.width = w; Hh = canvas.height = h; }
}
addEventListener('resize', resize);
function useCommon(pr) {
  gl.useProgram(pr.p);
  gl.uniformMatrix4fv(pr.u.uVP, false, VP);
  if (pr.u.uSun) gl.uniform3fv(pr.u.uSun, SUN);
  if (pr.u.uCam) gl.uniform3f(pr.u.uCam, cam.x, cam.y, cam.z);
  if (pr.u.uFog) gl.uniform3fv(pr.u.uFog, FOG);
  if (pr.u.uFogR) gl.uniform2f(pr.u.uFogR, W.fog[0], W.fog[1]);
  if (pr.u.uTime) gl.uniform1f(pr.u.uTime, clock.t);
}
let curTint = -1;
function draw(mesh, m, tint = null, emis = 0) {
  const u = progs.mesh.u;
  gl.uniformMatrix4fv(u.uM, false, m);
  if (tint) { gl.uniform4fv(u.uTint, tint); curTint = 1; } else if (curTint !== 0) { gl.uniform4f(u.uTint, 0, 0, 0, 0); curTint = 0; }
  gl.uniform1f(u.uEmis, emis);
  gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
}
const B = {
  trees: M.treeMeshes.map(m => new Batch(m, 500)), stump: new Batch(M.stumpMesh, 200), rocks: M.rockMeshes.map(m => new Batch(m, 300)),
  cone: new Batch(M.coneMesh, 120), crate: new Batch(M.crateMesh, 120), ball: new Batch(M.ballMesh, 60), star: new Batch(M.starMesh, 80),
  spring: new Batch(M.springMesh, 16), skypad: new Batch(M.skypadMesh, 32), chev: new Batch(M.chevMesh, 32), ring: new Batch(M.ringMesh, 80),
  station: new Batch(M.stationMesh, 8), houses: M.houseMeshes.map(m => new Batch(m, 40)), gate: new Batch(M.gateMesh, 4),
  picks: M.pickMeshes.map(m => new Batch(m, 80)), bug: new Batch(M.bugMesh, 24), bugBall: new Batch(M.bugBallMesh, 24), golem: new Batch(M.golemMesh, 24),
  arm: new Batch(M.golemArmMesh, 48), jelly: new Batch(M.jellyMesh, 24), fin: new Batch(M.finMesh, 24), crow: new Batch(M.crowMesh, 24), wing: new Batch(M.crowWingMesh, 48),
  drone: new Batch(M.droneMesh, 24), orb: new Batch(M.orbMesh, 24), bolt: new Batch(M.boltMesh, 48), decal: new Batch(M.decalMesh, 24),
  laser: new Batch(M.laserMesh, 24), excl: new Batch(M.exclaimMesh, 24), marker: new Batch(M.markerMesh, 2), cloud: M.cloudMeshes.map(m => new Batch(m, 16)),
  dizzy: new Batch(M.starMesh, 4),
};
const ALL_BATCHES = Object.values(B).flat();
const WHEELS = [[-0.52, 0.55, 1], [0.52, 0.55, 1], [-0.52, -0.55, 0], [0.52, -0.55, 0]];
const waterVao = (() => {
  const Sg = 64, size = 170, P = [], I = [];
  for (let j = 0; j <= Sg; j++) for (let i = 0; i <= Sg; i++) {
    const u = i / Sg * 2 - 1, v = j / Sg * 2 - 1, f = q => Math.sign(q) * Math.pow(Math.abs(q), 1.7) * size / 2;
    P.push(f(u), 0, f(v));
  }
  for (let j = 0; j < Sg; j++) for (let i = 0; i < Sg; i++) { const a = j * (Sg + 1) + i, b = a + 1, c = a + Sg + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: I.length };
})();
const clouds = [];
{ const R = rng(77); for (let n = 0; n < 12; n++) clouds.push({ a: n / 12 * TAU + R(), r: 32 + R() * 18, y: 11 + R() * 7, m: n % 3, s: 0.9 + R() * 0.8, v: 0.008 + R() * 0.01, ox: (R() - 0.5) * 160, oz: (R() - 0.5) * 160 }); }

// per-frame culling of things against the view
let cfx = 0, cfz = 1, ctan = 1, cfar = 80;
function inView(x, z, pad) {
  const dx = x - cam.x, dz = z - cam.z, along = dx * cfx + dz * cfz;
  if (along < -pad || along > cfar + pad) return false;
  const side = Math.abs(dx * cfz - dz * cfx);
  return side < Math.max(along, 0) * ctan + pad + 2;
}
const RED = [1, 0.25, 0.3], SIDES = [-1, 1];
let ns = 0;
function addSh(x, z, r, s) { if (ns < 24 && Math.abs(x - car.x) < 26 && Math.abs(z - car.z) < 26) { const o = ns * 4; shArr[o] = x - SUN[0] * 0.35; shArr[o + 1] = z - SUN[2] * 0.35; shArr[o + 2] = r; shArr[o + 3] = s; ns++; } }
const wrap160 = v => ((v % 160) + 240) % 160 - 80;
function render() {
  resize();
  gl.viewport(0, 0, Wd, Hh);
  const aspect = Wd / Hh, t = clock.t;
  const fovY = cam.fov * Math.PI / 180 * (aspect < 1 ? 1.25 : 1);
  perspective(PROJ, fovY, aspect, 0.1, 240);
  let sx = 0, sy = 0, sz = 0;
  if (cam.shake > 0.001) { const s = cam.shake; sx = (rand() - 0.5) * s; sy = (rand() - 0.5) * s; sz = (rand() - 0.5) * s; }
  lookAt(VIEW, cam.x + sx, cam.y + sy, cam.z + sz, cam.lx + sx * 0.5, cam.ly + sy * 0.5, cam.lz + sz * 0.5);
  mul4(VP, PROJ, VIEW);
  { const l = Math.hypot(camBasis.f[0], camBasis.f[2]) || 1; cfx = camBasis.f[0] / l; cfz = camBasis.f[2] / l; ctan = Math.tan(fovY / 2) * aspect * 1.15; cfar = W.fog[1] + 6; }

  gl.disable(gl.CULL_FACE);
  gl.clearColor(FOG[0], FOG[1], FOG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(progs.sky.p);
  const th = Math.tan(fovY / 2);
  gl.uniform3fv(progs.sky.u.uR, camBasis.r); gl.uniform3fv(progs.sky.u.uU, camBasis.u); gl.uniform3fv(progs.sky.u.uF, camBasis.f);
  gl.uniform3fv(progs.sky.u.uSun, SUN); gl.uniform3fv(progs.sky.u.uFog, FOG); gl.uniform2f(progs.sky.u.uTan, th * aspect, th);
  gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);

  // tiles, with soft blob shadows
  useCommon(progs.tile);
  gl.uniform1f(progs.tile.u.uWave, RM ? 0 : 1);
  ns = 0;
  if (!car.dead) { const hgt = Math.max(0, car.y - groundAt(car.x, car.z)); addSh(car.x - SUN[0] * hgt * 0.5, car.z - SUN[2] * hgt * 0.5, 1.15, clamp(1 - hgt * 0.12, 0.25, 1)); }
  for (const e of EN) if (e.on) { const hgt = Math.max(0, e.y - groundAt(e.x, e.z)); addSh(e.x - SUN[0] * hgt * 0.5, e.z - SUN[2] * hgt * 0.5, e.r * 1.6, clamp(1 - hgt * 0.1, 0.2, 0.8)); }
  for (let n = 0; n < nNear; n++) { const p = nearProps[n]; if (!p.dead) addSh(p.x, p.z, p.r * 1.4, 0.8); }
  gl.uniform4fv(progs.tile.u.uSh, shArr); gl.uniform1i(progs.tile.u.uShN, ns);
  drawTiles(cam.x, cam.z, cfx, cfz, ctan, cfar);

  if (W.mode === 'island') {
    useCommon(progs.water);
    gl.bindVertexArray(waterVao.vao); gl.drawElements(gl.TRIANGLES, waterVao.n, gl.UNSIGNED_SHORT, 0);
    useCommon(progs.mesh); curTint = -1;
    compose(MM, 0, 0, 0, 0, 0, 0, 1, 1, 1); draw(islandDecorMesh, MM);
    compose(MM, ISLAND.lighthouse.x, 3.02, ISLAND.lighthouse.z, t * 0.8, 0, 0, 1, 1, 1); draw(M.lampMesh, MM, null, 1);
  }

  // the car
  useCommon(progs.mesh); curTint = -1;
  if (!car.dead || clock.t - S.deadT < 0.05) {
    const sq = car.sq, hop = car.hop, bob = car.boat * (0.12 + Math.sin(t * 2.6) * 0.05);
    const flyPitch = car.fly ? clamp(-car.vy * 0.045, -0.5, 0.4) : 0, flyRoll = car.fly ? car.steer * 0.45 : 0;
    const boatRoll = car.boat * Math.sin(t * 1.9) * 0.05;
    compose(MM, car.x, car.y + hop + bob, car.z, car.h + (car.drifting ? car.driftDir * -0.12 : 0), car.pitch + flyPitch, car.roll + flyRoll + boatRoll, 1 - sq * 0.5, 1 + sq, 1 - sq * 0.35);
    const blink = car.invT > 0 && Math.sin(t * 40) > 0 ? hurtTint : car.stunT > 0 ? stunTint : null;
    draw(carMeshNow, MM, blink);
    const ws = 1 - car.boat;
    if (ws > 0.02) for (const [wx, wz, front] of WHEELS) {
      const st = front ? (car.drifting ? car.driftDir * 0.35 : -car.steer * 0.42) : 0;
      compose(M2, wx, 0.3 + (1 - ws) * 0.15, wz, (wx < 0 ? Math.PI : 0) + st, (wx < 0 ? -1 : 1) * car.spin, 0, ws, ws, ws);
      mul4(M3, MM, M2); draw(M.wheelMesh, M3);
    }
    if (car.boat > 0.02) { compose(M2, 0, -0.05, 0, 0, 0, 0, car.boat, car.boat, car.boat); mul4(M3, MM, M2); draw(M.hullMesh, M3); }
    if (car.wing > 0.02) { compose(M2, 0, 0, 0, 0, 0, 0, car.wing, 1, 1); mul4(M3, MM, M2); draw(M.wingMesh, M3); }
    if (S.lv[0] >= 2) draw(M.spoilerMesh, MM);
    if (S.lv[2] >= 1) draw(M.armorMesh, MM);
    if (S.lv[3] >= 1) { compose(M2, -0.08, 1.0, -0.1, car.tyaw, 0, 0, 1, 1, 1); mul4(M3, MM, M2); draw(ST.twin ? M.turret2Mesh : M.turretMesh, M3); }
  }

  // everything that sits on the tiles
  const objs = W.objs;
  for (let n = 0; n < objs.length; n++) {
    const o = objs[n];
    if (o.hidden) continue;
    if (!inView(o.x, o.z, o.type === O.RING || o.type === O.GATE || o.type === O.STATION ? 4 : 2)) continue;
    switch (o.type) {
      case O.TREE: case O.PINE: case O.SNOWPINE: case O.CACTUS: {
        const b = B.trees[o.type === O.TREE ? 0 : o.type === O.PINE ? 1 : o.type === O.SNOWPINE ? 2 : 3];
        if (o.dead) {
          const age = t - o.deadT;
          if (age < 0.7) { const k = Math.min(age / 0.5, 1); b.push(o.x, o.y, o.z, o.yaw, o.s * (1 - age * 0.6), o.s * (1 - age * 0.6), o.s * (1 - age * 0.6), o.hz * k * 1.4, -o.hx * k * 1.4); }
          B.stump.push(o.x, o.y, o.z, o.yaw, o.s, o.s, o.s);
          break;
        }
        if (o.vis < 0.02) break;
        const age = t - o.hitT, w = age < 3 ? Math.exp(-age * 3) * Math.sin(age * 18) * 0.3 : 0;
        const grow = age < 0.6 && o.hp === o.maxHp ? Math.min(1, age / 0.6) : 1;
        const ts = o.s * o.vis * grow;
        b.push(o.x, o.y - 0.02, o.z, o.yaw, ts, o.s * (0.15 + 0.85 * o.vis) * grow, ts, w * o.hz, -w * o.hx, 0, 1, 1, 1, Math.max(0, w * 0.6));
        break;
      }
      case O.ROCK: case O.ORE: case O.CRYSTAL: {
        if (o.dead) break;
        const age = t - o.hitT, w = age < 0.5 ? Math.exp(-age * 8) * Math.sin(age * 40) * 0.08 : 0, sc = o.s * (0.55 + 0.45 * o.hp / o.maxHp);
        const grow = age < 0.6 && o.hp === o.maxHp ? Math.min(1, age / 0.6) : 1;
        B.rocks[o.type - O.ROCK].push(o.x + w * o.hx, o.y, o.z + w * o.hz, o.yaw, sc * grow, sc * grow, sc * grow, 0, 0, o.type === O.CRYSTAL ? 0.15 : 0, 1, 1, 1, age < 0.15 ? 0.5 : 0);
        break;
      }
      case O.CONE: {
        if (o.dead) break;
        const c = Math.cos(o.tiltDir - o.yaw), s = Math.sin(o.tiltDir - o.yaw);
        B.cone.push(o.x, o.y + Math.sin(o.tilt) * 0.12, o.z, o.yaw, 1, 1, 1, o.tilt * c, -o.tilt * s);
        break;
      }
      case O.CRATE: case O.FCRATE: {
        if (o.dead) break;
        const bob = o.type === O.FCRATE ? Math.sin(t * 2 + o.ph) * 0.08 + 0.05 : 0;
        B.crate.push(o.x, o.y + 0.37 + bob, o.z, o.yaw, 1, 1, 1, o.pitch, o.type === O.FCRATE ? Math.sin(t * 1.6 + o.ph) * 0.1 : 0);
        break;
      }
      case O.BALL: B.ball.push(o.x, o.y + 0.4, o.z, o.rollAx, 1, 1, 1, o.roll, 0); break;
      case O.STAR: {
        if (o.dead) { const a = t - o.gotT; if (a > 0.35 || !o.got) break; const sc = (1 + a * 3) * (1 - a / 0.35); B.star.push(o.x, o.y + a * 3, o.z, t * 9, sc, 1 + a * 3, 1 + a * 3, 0, 0, 1, 1, 1, 1, a / 0.35); break; }
        B.star.push(o.x, o.y + Math.sin(t * 2 + o.ph) * 0.15, o.z, t * 2.2 + o.ph, 1, 1, 1, 0, 0, 0.7);
        break;
      }
      case O.SPRING: { const q = o.sq; B.spring.push(o.x, groundAt(o.x, o.z), o.z, 0, 1 + q * 0.25, 1 - q * 0.55 + Math.sin(q * 12) * q * 0.3, 1 + q * 0.25); break; }
      case O.SKYPAD: { const q = o.sq; B.skypad.push(o.x, o.y, o.z, o.yaw, 1 + q * 0.25, 1 - q * 0.55 + Math.sin(q * 12) * q * 0.3, 1 + q * 0.25, 0, 0, 0.15 + 0.15 * Math.sin(t * 4)); break; }
      case O.CHEV: B.chev.push(o.x, o.y + 0.04 + Math.abs(Math.sin(t * 4)) * 0.1, o.z, o.yaw, 1, 1, 1, 0, 0, 0.8); break;
      case O.RING: {
        if (o.dead) { const a = t - o.gotT; if (a < 0.4) B.ring.push(o.x, o.y, o.z, o.yaw, 1 + a * 2, 1 + a * 2, 1, 0, 0, 1, 1, 1, 1, a / 0.4); break; }
        B.ring.push(o.x, o.y + Math.sin(t * 1.5 + o.ph) * 0.2, o.z, o.yaw, 1, 1, 1, 0, Math.sin(t + o.ph) * 0.1, 0.45);
        break;
      }
      case O.SKYGEM: if (!o.dead) B.picks[3].push(o.x, o.y + Math.sin(t * 2 + o.ph) * 0.2, o.z, t * 2, 1.6, 1.6, 1.6, 0, 0, 0.6); break;
      case O.STATION: B.station.push(o.x, o.y, o.z, o.yaw, 1, 1, 1, 0, 0, 0); break;
      case O.HOUSE: B.houses[o.v % 3].push(o.x, o.y, o.z, o.yaw); break;
      case O.GATE: { const a = island && o === island.gate ? Math.min(1, S.stepT * 2) : 1; B.gate.push(o.x, o.y, o.z, o.yaw, o.s * a, o.s * a, o.s, 0, 0, 0.35); break; }
    }
  }
  // tutorial marker
  if (S.mode === 'tutorial') {
    const tg = tutTarget(TUT[S.tutStep]);
    if (tg) {
      const top = tg.type === O.GATE ? 4.5 : tg.type === O.STATION ? 3.9 : tg.type === O.SPRING ? 1.4 : (tg.top || tg.y + 1) + 0.6;
      const mx = tg.type === O.STATION ? tg.ax : tg.x, mz = tg.type === O.STATION ? tg.az : tg.z, my = tg.type === O.STATION ? 1.2 : top;
      B.marker.push(mx, my + 0.3 + Math.abs(Math.sin(t * 3.2)) * 0.5, mz, t * 2, 1, 1, 1, 0, 0, 0.5);
    }
  }
  // resources on their way
  for (const p of PK) if (p.on) B.picks[p.type].push(p.x, p.y, p.z, p.spin, 1.1, 1.1, 1.1, 0, p.type === 0 ? Math.PI / 2 : 0, 0.3);
  // critters
  for (const e of EN) {
    if (!e.on || !inView(e.x, e.z, 3)) continue;
    const fl = t - e.hitT < 0.12 ? 0.85 : 0, tele = e.st === ST_TELE, pulse = tele ? 0.35 + 0.35 * Math.sin(t * 30) : 0;
    const tr = fl ? 1 : RED[0], tg_ = fl ? 1 : RED[1], tb = fl ? 1 : RED[2], ta = Math.max(fl, pulse);
    const born = Math.min(1, (t - e.born) / 0.4), sc = born;
    switch (e.type) {
      case E.BUG:
        if (e.st === ST_ATTACK) B.bugBall.push(e.x, e.y + 0.55, e.z, e.yaw, sc, sc, sc, t * 18, 0, 0, tr, tg_, tb, ta);
        else B.bug.push(e.x + (tele ? Math.sin(t * 60) * 0.06 : 0), e.y, e.z, e.yaw, sc, sc * (1 + Math.sin(t * 12) * 0.04), sc, 0, 0, 0, tr, tg_, tb, ta);
        break;
      case E.GOLEM: {
        const raise = tele ? Math.min(1, (1.15 - e.t) / 0.6) : 0, s2 = sc * 1.1;
        B.golem.push(e.x, e.y, e.z, e.yaw, s2, s2 * (1 + raise * 0.06), s2, 0, Math.sin(t * 3) * 0.04, 0, tr, tg_, tb, ta);
        for (const sd of SIDES) { const c = Math.cos(e.yaw), s = Math.sin(e.yaw); B.arm.push(e.x + c * sd * 1.15 * s2, e.y + (1.55 + raise * 1.2) * s2, e.z - s * sd * 1.15 * s2, e.yaw, s2, s2, s2, -raise * 2.6, sd * 0.2, 0, tr, tg_, tb, ta); }
        if (tele) B.decal.push(e.x, e.y + 0.08, e.z, t * 0.5, 4.4 * (0.4 + 0.6 * raise), 1, 4.4 * (0.4 + 0.6 * raise), 0, 0, 1);
        break;
      }
      case E.JELLY:
        B.jelly.push(e.x, e.y + 0.1, e.z, e.yaw, sc * (1 + Math.sin(t * 5 + e.ang) * 0.08), sc * (1 - Math.sin(t * 5 + e.ang) * 0.08), sc, 0, 0, 0.25 + pulse, tele ? 1 : tr, tele ? 1 : tg_, tele ? 0.55 : tb, ta);
        if (tele) B.decal.push(e.x, WATER_Y + 0.12, e.z, t, 3.1, 1, 3.1, 0, 0, 1);
        break;
      case E.SHARK: {
        const rise = tele ? 0.3 : e.st === ST_ATTACK ? 0.2 : 0;
        B.fin.push(e.x, e.y - 0.2 + rise + Math.sin(t * 3 + e.ang) * 0.05, e.z, e.yaw, sc, sc, sc, 0, Math.sin(t * 4) * 0.08, 0, tr, tg_, tb, tele ? 0.6 : ta);
        break;
      }
      case E.CROW: {
        const fl2 = Math.sin(t * (e.st === ST_ATTACK ? 4 : 14) + e.ang) * (e.st === ST_ATTACK ? 0.15 : 0.6), c = Math.cos(e.yaw), s = Math.sin(e.yaw);
        const pitch = e.st === ST_ATTACK ? -Math.asin(clamp(e.ay, -1, 1)) : 0;
        B.crow.push(e.x, e.y, e.z, e.yaw, sc, sc, sc, pitch, 0, 0, tr, tg_, tb, ta);
        B.wing.push(e.x + c * 0.25, e.y + 0.05, e.z - s * 0.25, e.yaw, sc, sc, sc, pitch, fl2, 0, tr, tg_, tb, ta);
        B.wing.push(e.x - c * 0.25, e.y + 0.05, e.z + s * 0.25, e.yaw + Math.PI, sc, sc, sc, -pitch, fl2, 0, tr, tg_, tb, ta);
        break;
      }
      case E.DRONE: {
        B.drone.push(e.x, e.y, e.z, e.yaw, sc, sc, sc, 0, Math.sin(t * 2.3 + e.ang) * 0.08, 0, tr, tg_, tb, ta);
        if (tele) {   // aim line from the drone to the car
          const dx = car.x - e.x, dy = car.y + 0.6 - e.y, dz = car.z - e.z, l = Math.hypot(dx, dy, dz);
          B.laser.push(e.x, e.y, e.z, Math.atan2(dx, dz), 0.4 + pulse, 0.4 + pulse, l, -Math.atan2(dy, Math.hypot(dx, dz)), 0, 1);
        }
        break;
      }
    }
    if (tele) B.excl.push(e.x, e.y + (e.type === E.GOLEM ? 3.2 : e.type >= E.CROW ? 1.1 : 1.4), e.z, cam.yaw, 1.2, 1.2, 1.2, 0, 0, 1);
  }
  for (const o of OR) if (o.on) B.orb.push(o.x, o.y, o.z, t * 5, 1, 1, 1, t * 3, 0, 0.9);
  for (const b of BL) if (b.on) B.bolt.push(b.x, b.y, b.z, Math.atan2(b.vx, b.vz), 1, 1, 1, 0, 0, 1);
  if (car.stunT > 0 && !car.dead) for (let k = 0; k < 3; k++) { const a = t * 6 + k * TAU / 3; B.dizzy.push(car.x + Math.cos(a) * 0.6, car.y + 1.75 + car.hop, car.z + Math.sin(a) * 0.6, a * 2, 0.45, 0.45, 0.45, 0, 0, 0.8); }
  // clouds
  for (const c of clouds) {
    if (W.mode === 'island') B.cloud[c.m].push(Math.cos(c.a) * c.r, c.y, Math.sin(c.a) * c.r, -c.a, c.s, c.s * 0.8, c.s, 0, 0, 0.6);
    else {
      const x = car.x + wrap160(c.ox - car.x), z = car.z + wrap160(c.oz - car.z);
      B.cloud[c.m].push(x, c.y + 4, z, c.a, c.s * 1.4, c.s * 1.1, c.s * 1.4, 0, 0, 0.6);
    }
  }
  useCommon(progs.inst);
  for (const b of ALL_BATCHES) b.flush();

  if (pN > 0) {
    useCommon(progs.part);
    gl.bindVertexArray(partVao.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, partVao.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pBuf, 0, pN * 7);
    gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, pN);
  }
  gl.bindVertexArray(null);
}
const hurtTint = new Float32Array([1, 1, 1, 0.7]), stunTint = new Float32Array([1, 0.95, 0.6, 0.25]);
// the garage's paint: one car mesh per paint, built the first time it is worn
const paintMeshes = [];
let carMeshNow = M.carMesh;
function setPaint(i) { const p = PAINTS[i] || PAINTS[0]; carMeshNow = paintMeshes[i] ||= (i === 0 ? M.carMesh : M.carMeshFor(p.body, p.roof)); }
setPaint(save.paint);

/* ---------- camera ---------- */
function stepCamera(dt, boosting) {
  const speed = Math.hypot(car.vx, car.vz);
  if (S.mode === 'title') {
    const a = clock.t * 0.15 + 2.2;
    cam.x = car.x + Math.sin(a) * 10; cam.z = car.z + Math.cos(a) * 10; cam.y = 5.2;
    cam.lx = car.x; cam.ly = car.y + 2.6; cam.lz = car.z; cam.fov = 52; cam.yaw = a + Math.PI;
    return;
  }
  const velA = Math.atan2(car.vx, car.vz);
  let target = car.h;
  if (speed > 3 && car.vf > 0 && !car.fly) target = car.h + wrapA(velA - car.h) * 0.55;
  if (car.dead) target = cam.yaw + dt * 0.4;
  cam.yaw += wrapA(target - cam.yaw) * (1 - Math.exp(-(car.fly ? 2.4 : 3.2) * dt));
  const tall = Hh > Wd ? 1 : 0;
  const fly = car.wing;
  const dist = 6.4 + tall * 2.2 + speed * 0.07 + (boosting ? 1 : 0) + fly * 2.2 + (car.dead ? 3 : 0);
  const height = 3.5 + tall * 4.6 + speed * 0.05 + fly * 0.8 + (car.dead ? 2 : 0);
  const tx = car.x - Math.sin(cam.yaw) * dist, tz = car.z - Math.cos(cam.yaw) * dist;
  let ty = car.y * 0.85 + height; if (car.fly) ty = car.y + height * 0.75 - car.vy * 0.12;
  ty = Math.max(ty, groundAt(tx, tz) + 1.5);
  cam.x = damp(cam.x, tx, 7, dt); cam.z = damp(cam.z, tz, 7, dt); cam.y = damp(cam.y, ty, car.fly ? 3.5 : 5, dt);
  const fx = Math.sin(car.h), fz = Math.cos(car.h);
  cam.lx = damp(cam.lx, car.x + fx * (2 + tall * 0.8 + fly * 2), 12, dt); cam.lz = damp(cam.lz, car.z + fz * (2 + tall * 0.8 + fly * 2), 12, dt); cam.ly = damp(cam.ly, car.y + 0.5, 8, dt);
  const fovT = 54 + speed * (RM ? 0.2 : 0.55) + (boosting && !RM ? 8 : 0);
  cam.fov = damp(cam.fov, Math.min(fovT, 82), 4, dt);
  cam.shake = damp(cam.shake, 0, 7, dt);
}
// trees between the camera and the car shrink away so the car stays in view
function stepTreeVis(dt) {
  const ax = cam.x, az = cam.z, bx = car.x, bz = car.z, abx = bx - ax, abz = bz - az, L2 = abx * abx + abz * abz || 1;
  for (const t of W.objs) {
    if (!isTree(t.type)) continue;
    const ddx = t.x - car.x, ddz = t.z - car.z;
    if (ddx * ddx + ddz * ddz > 400) { t.vis = 1; continue; }
    const u = ((t.x - ax) * abx + (t.z - az) * abz) / L2;
    let hide = false;
    if (u > -0.15 && u < 0.92 && !(car.y > t.top + 1)) { const px = ax + abx * u - t.x, pz = az + abz * u - t.z; hide = px * px + pz * pz < (1.1 * t.s) * (1.1 * t.s); }
    if (!hide) { const dx = t.x - ax, dz = t.z - az; hide = dx * dx + dz * dz < 4; }
    t.vis = damp(t.vis, hide ? 0 : 1, hide ? 10 : 4, dt);
  }
}

/* ---------- body motion ---------- */
function stepBody(dt) {
  const k = 160, c = 12;
  car.sqV += (-k * car.sq - c * car.sqV) * dt; car.sq += car.sqV * dt; car.sq = clamp(car.sq, -0.35, 0.35);
  car.hopV -= 18 * dt; car.hop += car.hopV * dt; if (car.hop < 0) { car.hop = 0; car.hopV = 0; }
  const rollT = clamp(-(car.lat || 0) * 0.035 + (car.drifting ? -car.driftDir * 0.08 : 0), -0.2, 0.2);
  car.roll = damp(car.roll, rollT, 10, dt);
  const pitchT = car.air && !car.fly ? clamp(-car.vy * 0.03, -0.35, 0.35) : car.fly ? 0 : clamp(-input.thr * 0.05 * (car.vf < 13 ? 1 : 0), -0.08, 0.08);
  car.pitch = damp(car.pitch, pitchT, 8, dt);
  car.spin += car.vf * dt / 0.3;
  car.boat = damp(car.boat, car.boatOn ? 1 : 0, 9, dt);
  car.wing = damp(car.wing, car.fly ? 1 : 0, car.fly ? 7 : 9, dt);
}
function carFx(dt, boosting) {
  const speed = Math.hypot(car.vx, car.vz);
  if (car.dead) { if (rand() < dt * 12) emit(car.x, car.y + 0.8, car.z, (rand() - 0.5), 1.5 + rand(), (rand() - 0.5), 1.2, 0.3, [0.55, 0.52, 0.62], -1, 1, 1); return; }
  if (car.fly) {
    if (rand() < dt * 20) for (const sd of SIDES) { toWorld(sd * 1.9 * car.wing, -0.4, tmp2); emit(tmp2[0], car.y + 0.65, tmp2[1], 0, 0, 0, 0.35, 0.08, M.C.white, 0, 1); }
    if (boosting) { toWorld(0, -0.95, tmp2); emit(tmp2[0], car.y + 0.4, tmp2[1], -car.vx * 0.2, -1, -car.vz * 0.2, 0.3, 0.22, C_GOLD, 0, 2); }
    return;
  }
  if (car.air) return;
  if (car.boatOn) {
    if (speed > 2 && rand() < dt * speed * 1.5) { toWorld((rand() < 0.5 ? -1 : 1) * 0.7, -1.0, tmp2); emit(tmp2[0], car.y + 0.2, tmp2[1], (rand() - 0.5) * 2 - car.vx * 0.1, 1.5 + rand() * 1.5, (rand() - 0.5) * 2 - car.vz * 0.1, 0.5, 0.17, FOAM, 8, 1.5); }
    if (car.drifting && rand() < dt * 30) { toWorld(car.driftDir * -0.8, 0, tmp2); emit(tmp2[0], car.y + 0.3, tmp2[1], (rand() - 0.5) * 3, 2 + rand() * 2, (rand() - 0.5) * 3, 0.5, 0.2, FOAM, 8, 1.5); }
  } else if (car.drifting || Math.abs(car.lat) > 3) {
    for (const side of [-0.52, 0.52]) {
      toWorld(side, -0.6, tmp2);
      skid(tmp2[0], tmp2[1]);
      if (rand() < dt * 22) emit(tmp2[0], car.y + 0.15, tmp2[1], (rand() - 0.5), 0.8 + rand() * 0.6, (rand() - 0.5), 0.55, 0.24, [0.97, 0.95, 1], -0.5, 2.5, 1);
    }
  } else if (speed > 6 && rand() < dt * speed * 0.6) {
    toWorld((rand() < 0.5 ? -1 : 1) * 0.52, -0.6, tmp2);
    tileColor(tmp2[0], tmp2[1], tmpCol);
    emit(tmp2[0], car.y + 0.05, tmp2[1], (rand() - 0.5) * 1.5, 1 + rand() * 1.5, (rand() - 0.5) * 1.5, 0.45, 0.13, tmpCol, 7, 1.5);
  }
  if (car.drifting && car.level > 0 && rand() < dt * 80) {
    toWorld((rand() < 0.5 ? -0.52 : 0.52), -0.6, tmp2);
    const c = SPARK[car.level];
    emit(tmp2[0], car.y + 0.1, tmp2[1], -car.vx * 0.15 + (rand() - 0.5) * 3, 1.5 + rand() * 2.5, -car.vz * 0.15 + (rand() - 0.5) * 3, 0.35, 0.09, c, 12, 1);
  }
  if (boosting) {
    toWorld(0, -0.95, tmp2);
    for (let k = 0; k < 2; k++) {
      const q = rand();
      emit(tmp2[0], car.y + 0.32, tmp2[1], -Math.sin(car.h) * 5 + (rand() - 0.5) * 1.5, 0.5 + rand(), -Math.cos(car.h) * 5 + (rand() - 0.5) * 1.5, 0.3, 0.2 + q * 0.12, q < 0.5 ? [1, 0.85, 0.35] : [1, 0.45, 0.55], -1, 3);
    }
  }
}

/* ---------- ambient ---------- */
let ambT = 0;
const ambR = rng(5), ambXZ = [0, 0];
function ambient(dt) {
  if (RM) return;
  ambT -= dt;
  if (ambT <= 0) { ambT = 0.25 + rand() * 0.4; if (W.mode === 'island') { const i = Math.floor(rand() * 48) - 24, j = Math.floor(rand() * 48) - 24; ripple(i + 0.5, j + 0.5, 1.2, 0.06); } else ripple(Math.floor(car.x + (rand() - 0.5) * 40) + 0.5, Math.floor(car.z + (rand() - 0.5) * 40) + 0.5, 1.2, 0.06); }
  for (const c of clouds) c.a += c.v * dt;
}

/* ---------- HUD ---------- */
const hudState = { hp: 0, maxHp: 0, meter: 0, res: S.res, dist: 0, score: 0, stars: 0, mode: '', regen: false, zone: 1, station: 0, stationDir: 0, boostFull: false, vig: 0,
  fuel: 0, lowFuel: false, cp: 0, mult: 1, combo: 0, run: null };
let lastVig = 0;
function stepHud(dt, boosting) {
  hudState.hp = car.hp; hudState.maxHp = ST.maxHp; hudState.meter = car.meter; hudState.res = S.res; hudState.mode = S.mode; hudState.regen = car.regen;
  hudState.dist = Math.round(S.maxDist); hudState.score = S.mode === 'trip' || S.mode === 'dead' ? calcScore() : 0; hudState.stars = S.islandStars; hudState.zone = S.zone;
  if (S.mode === 'trip') {
    const k = Math.max(0, Math.round((car.z - STATION_Z0) / STATION_DZ + 0.5));
    const d = stationDesc(k), dz = d.padZ - car.z;
    hudState.station = Math.max(0, Math.round(Math.hypot(d.padX - car.x, dz)));
    if (hudState.station < 45 && hudState.station > 6) hint('station');
  } else hudState.station = 0;
  const R = S.run;
  hudState.run = R;
  hudState.fuel = R ? R.fuel : 0; hudState.lowFuel = !!R && R.timed && R.fuel < LOW_FUEL;
  hudState.cp = R ? Math.max(0, Math.ceil(STATION_Z0 + STATION_DZ * S.nextCp - car.z)) : 0;
  hudState.combo = R && R.comboT > 0 ? R.combo : 0; hudState.mult = R ? R.mult : 1;
  const vt = boosting ? (RM ? 0.3 : 0.7) : 0;
  lastVig += (vt - lastVig) * Math.min(1, dt * 6);
  hudState.vig = lastVig;
  ui.hud(hudState, dt);
}

/* ---------- main loop ---------- */
const perf = { frames: 0, acc: 0, ms: 0, worst: 0, cpuAcc: 0, cpu: 0, cpuWorst: 0 };
let running = true, raf = 0, last = performance.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { running = false; cancelAnimationFrame(raf); keys.clear(); suspendAudio(); }
  else if (!running) { running = true; last = performance.now(); if (S.mode !== 'title') resumeAudio(); raf = requestAnimationFrame(frame); }
});
function frame(now) {
  if (!running) return;
  raf = requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000; last = now;
  const t0 = performance.now();
  step(Math.min(rawDt, 1 / 20));
  const cpu = performance.now() - t0;
  perf.frames++; perf.acc += rawDt; perf.worst = Math.max(perf.worst, rawDt); perf.cpuAcc += cpu; perf.cpuWorst = Math.max(perf.cpuWorst, cpu);
  if (perf.acc > 2) {
    const ms = perf.acc / perf.frames * 1000;
    if (perf.lock) { /* a test or a screenshot holds the resolution */ }
    else if (ms > 24 && dpr > 1) dpr = Math.max(1, dpr - 0.35);
    else if (ms > 30 && dpr > 0.6) dpr = Math.max(0.6, dpr - 0.15);
    perf.ms = ms; perf.cpu = perf.cpuAcc / perf.frames; perf.frames = 0; perf.acc = 0; perf.cpuAcc = 0;
  }
}
function step(dt) {
  let boosting = false;
  const live = S.mode === 'tutorial' || S.mode === 'trip' || S.mode === 'dead';
  if (!S.paused && S.menu === null) {
    clock.t += dt;
    readInput(dt);
    if (live) {
      if (S.mode === 'trip' && !car.dead) S.time += dt;
      gatherProps();
      const steps = Math.ceil(dt / (1 / 120));
      for (let s = 0; s < steps; s++) { boosting = stepCar(dt / steps); stepProps(dt / steps); }
      car.boosting = boosting;
      stepHealth(dt); stepThings(dt); stepSky(); stepPickups(dt);
      stepEnemies(dt); stepOrbs(dt); stepWeapon(dt); stepBolts(dt); stepSpawner(dt);
      stepTutorial(dt);
      if (S.mode === 'trip') {
        stream(car.x, car.z, chunkOf(Math.floor(car.x), Math.floor(car.z)) ? 2 : 40);
        if (!car.dead) {
          S.maxDist = Math.max(S.maxDist, distOrigin());
          const z = 1 + Math.floor(S.maxDist / 250);
          if (z > S.zone) { S.zone = z; ui.toast(ui.tr('zone', { n: z }), 3); sfx.step(); }
        }
        stepRun(dt);
      }
      carFx(dt, boosting);
    }
    stepBody(dt);
    ambient(dt);
    stepParticles(dt);
    stepCamera(dt, boosting);
    stepTreeVis(dt);
  }
  render();
  stepHud(dt, boosting);
  engineSound(live && !S.paused && !car.dead && S.menu === null, Math.hypot(car.vx, car.vz), input.thr, boosting, car.fly ? 2 : car.boatOn ? 1 : 0);
}

/* ---------- start ---------- */
island = buildIsland();
car.x = ISLAND.spawn.x; car.z = ISLAND.spawn.z; car.h = ISLAND.spawn.h;
cam.lx = car.x; cam.lz = car.z;
ui.setMode('title'); ui.showTitle(save);
raf = requestAnimationFrame(frame);

// a small handle for tests and the curious. The handles that change a run (teleport, give, end it…) only exist with ?debug=1,
// so a run on the scoreboard was at least not played with them (the board is on this device only; see core/README.md 計分板).
const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
const handle = {
  car, S, ST, W, perf, EN, cam, get save() { return save; },
  get mode() { return S.mode; }, get dpr() { return dpr; }, set dpr(v) { dpr = clamp(+v || 1, 0.5, 2); perf.lock = true; }, get time() { return clock.t; }, get chunks() { return W.list.length; }, get objs() { return W.objs.length; },
  get enemies() { return EN.filter(e => e.on).length; }, get score() { return calcScore(); }, get gens() { return W.gens; },
  startTutorial, startTrip, toMenu, buy, closeShop, spawnEnemy: (type, dx = 0, dz = 8, dy) => spawnEnemy(type, car.x + dx, car.z + dz, dy === undefined ? undefined : car.y + dy),
  give: (w = 0, s = 0, i = 0, c = 0) => { S.res[0] += w; S.res[1] += s; S.res[2] += i; S.res[3] += c; },
  teleport: (x, z) => { car.x = x; car.z = z; stream(x, z, 200); car.y = groundAt(x, z); car.vx = car.vz = car.vy = 0; car.air = false; car.fly = false; ui.setFly(false); },
  hurt: (n, src = 'test') => hurt(n, src), tutStep: () => TUT[S.tutStep], E, O,
  find: type => W.objs.filter(o => o.type === type && !o.dead && !o.hidden).map(o => ({ x: o.x, y: o.y, z: o.z, ax: o.ax, az: o.az, yaw: o.yaw })),
  kindAt: (x, z) => kindXZ(x, z), biomeAt, roadX, blocked: (i, j, y) => blocked(i, j, y),
  colliders: () => W.objs.filter(o => o.r > 0 && !o.dead && !o.hidden && !isProp(o.type)).map(o => [o.x, o.z, o.r, o.type]),
  get run() { return S.run; }, endRun: (src = 'fuel') => endRun(src, 300), fuel: v => { if (S.run) S.run.fuel = v; }, ev, style,
  coins: n => { save.coins += n; writeSave(); },
};
const CHEATS = ['run', 'car', 'S', 'ST', 'W', 'EN', 'cam', 'save', 'startTutorial', 'startTrip', 'toMenu', 'buy', 'closeShop', 'spawnEnemy', 'give', 'teleport', 'hurt', 'endRun', 'fuel', 'ev', 'style', 'coins'];
if (!DEBUG) for (const k of CHEATS) delete handle[k];
window.tinyDrive = Object.freeze(handle);
