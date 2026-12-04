// Home: the desk. Objects come from the content API; this file only decides how they sit on the desk and how they move.
// Everything is a real control (button or link) that works with a click or the keyboard; dragging, tossing, shaking and
// knocking things about is the bonus. The simulation only runs while something moves and sleeps the moment everything rests.
import { loadSite, reducedMotion } from '../../core/site.js';
import { renderHeader, renderFooter, copy, el, projectSheet, introSheet, mountBlocks, customPages } from './desk.js';
import { shapes, shapeFor } from './objects.js';
import { createDrawing } from './draw.js';

const site = await loadSite();
const desk = document.querySelector('.desk');
const wrap = document.querySelector('.desk-wrap');
const main = document.querySelector('main');
const status = document.querySelector('.desk-edge .status');
const STORE = 'desk-c-scene';
const EXPLORED = 'desk-c-explored';   // keys of the things the visitor has already opened, shaken, switched or used
const PHONE = matchMedia('(max-width: 719px)');   // phones: the same scene, smaller; tap to open, wiggle the bag to shake it
const still = () => reducedMotion();

/* resting places, as fractions of the desk, plus a resting tilt; a second, taller arrangement for phones */
const HOME = {
  idcard: { x: .04, y: .09, r: -6 }, notebook: { x: .25, y: .08, r: 4 }, bag: { x: .62, y: .24, r: 3 },
  drawer: { x: .72, y: .72, r: 0 }, mug: { x: .48, y: .60, r: 0 }, pencil: { x: .06, y: .70, r: -14 },
};
const HOME_PHONE = {
  idcard: { x: .03, y: .03, r: -4 }, notebook: { x: .62, y: .30, r: 3 }, bag: { x: .06, y: .34, r: 2 },   // the lamp owns the top-right corner
  drawer: { x: .50, y: .82, r: 0 }, mug: { x: .74, y: .60, r: 0 }, pencil: { x: .04, y: .93, r: -8 },
};
const SPARE = [{ x: .18, y: .60, r: 5 }, { x: .40, y: .34, r: -4 }, { x: .30, y: .72, r: 2 }, { x: .52, y: .06, r: -3 }, { x: .86, y: .08, r: 4 }];
let spare = 0; const taken = new Set();
const slot = (key, shape) => {
  const k = HOME[key] ? key : HOME[shape] && !taken.has(shape) ? shape : null;
  if (k) { taken.add(k); return k; }
  return SPARE[spare++ % SPARE.length];
};
const homeOf = t => typeof t.slot === 'string' ? (PHONE.matches ? HOME_PHONE : HOME)[t.slot] : t.slot;

/* what is on the desk: a few things to start with; the featured work (first) and the other playable things wait in the backpack */
const pageById = id => site.pages.find(p => p.id === id);
const focusPage = pageById('focus');
const inBag = [...site.projects.filter(p => p.focus), ...site.projects.filter(p => !p.focus && p.type !== 'repo')];
const things = [
  { key: 'idcard', shape: 'idcard', kind: 'intro', label: () => site.t(copy.idCard) },
  pageById('journey') && { key: 'notebook', shape: 'notebook', kind: 'link', page: pageById('journey'), label: () => `${site.t(copy.notebook)} · ${site.t(pageById('journey').label)}` },
  { key: 'bag', shape: 'bag', kind: 'bag', page: focusPage,
    label: () => bagEmpty() ? `${site.t(copy.bag)}：${site.t(copy.bagEmpty)}${focusPage ? ` · ${site.t(focusPage.label)}` : ''}` : `${site.t(copy.bag)}：${site.t('featured')} · ${site.t(copy.bagHint)}` },
  pageById('gallery') && { key: 'drawer', shape: 'drawer', kind: 'link', page: pageById('gallery'), label: () => `${site.t(copy.drawer)} · ${site.t(pageById('gallery').label)}` },
  ...customPages(site).map(p => ({ key: `page-${p.id}`, shape: 'sheet', kind: 'link', page: p, label: () => `${site.t(copy.pinned)} · ${site.t(p.label)}` })),
  ...inBag.map(p => ({ key: p.slug, shape: shapeFor(p), kind: 'project', project: p, inBag: true, label: () => site.t(p.title) })),
  { key: 'mug', shape: 'mug', kind: 'deco' },
  { key: 'pencil', shape: 'pencil', kind: 'pencil', label: () => drawing?.active ? site.t(copy.putDown) : `${site.t(copy.pencil)} · ${site.t(copy.pencilHint)}` },
].filter(Boolean);
const bag = things.find(t => t.key === 'bag');
const pencil = things.find(t => t.key === 'pencil');
const items = things.filter(t => t.inBag);
let saved = {};
try { saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') ?? {}; } catch { saved = {}; }
const out = new Set(Array.isArray(saved.out) ? saved.out : []);   // keys of the things that have come out of the bag
const bagEmpty = () => items.every(t => out.has(t.key));
let explored = new Set();
try { const e = JSON.parse(localStorage.getItem(EXPLORED) ?? '[]'); if (Array.isArray(e)) explored = new Set(e); } catch { /* fine */ }

for (const t of things) {
  t.slot = slot(t.key, t.shape);
  const home = t.home = homeOf(t);
  t.restR = home.r;
  t.pos = { ...(saved.pos?.[t.key] ?? home) };
  t.v = { x: 0, y: 0 }; t.z = 0; t.vz = 0;
  const tag = t.kind === 'link' || (t.kind === 'bag' && t.page) ? 'a' : t.kind === 'deco' ? 'div' : 'button';
  t.node = el(tag, {
    class: `obj obj-${t.shape}${t.kind === 'deco' ? ' deco' : ''}${t.inBag ? ' item' : ''}`, 'data-key': t.key,
    type: tag === 'button' ? 'button' : null, href: t.page?.file ?? null, 'aria-hidden': t.kind === 'deco' ? 'true' : null,
    'aria-pressed': t.kind === 'pencil' ? 'false' : null,
    draggable: 'false',   // links would otherwise start a native drag and cancel the pointer stream
  });
  const art = el('span', { class: 'obj-art', 'aria-hidden': 'true' });
  if (t.shape === 'notebook') {
    art.append(el('span', { class: 'nb-pages' }), el('span', { class: 'nb-cover' }));
    art.firstChild.innerHTML = shapes.notebookPages();
    art.lastChild.innerHTML = shapes.notebook();
  } else art.innerHTML = shapes[t.shape]();
  if (t.shape === 'idcard') {
    art.append(el('span', { class: 'obj-photo' }, site.photo ? el('img', { src: site.photo, alt: '' }) : el('span', { 'data-t': 'photo' })),
      el('span', { class: 'obj-name' }, site.name));
  }
  if (t.page) (t.shape === 'notebook' ? art.lastChild : art).append(t.tag = el('span', { class: 'obj-tag' }));
  if (t.project?.focus) art.append(el('span', { class: 'obj-sticker' }, '★'));
  t.node.append(art);
  if (t.kind !== 'deco') t.node.append(t.labelNode = el('span', { class: 'obj-label' }));
  if (t.inBag && !out.has(t.key)) t.node.hidden = true;
  t.node.addEventListener('click', e => onClick(t, e), true);
  if (t.kind !== 'deco') t.node.addEventListener('keydown', e => onKey(t, e));
  desk.append(t.node);
}

/* the lamp: a toggle button; its head can be pulled and swings back. The light is a separate clipped layer that turns with it. */
const lamp = { node: desk.querySelector('.lamp'), on: saved.lamp !== false, a: 0, w: 0, moving: false, drag: null };
lamp.node.querySelector('.lamp-base').innerHTML = shapes.lampBase();
lamp.node.querySelector('.lamp-head').innerHTML = shapes.lampHead();
desk.querySelector('.lamp-glow').innerHTML = shapes.lampGlow();
function setLamp(on, announce = false) {
  lamp.on = on;
  desk.classList.toggle('dark', !on);
  lamp.node.setAttribute('aria-pressed', String(on));
  if (announce) say(site.t(on ? copy.lampOn : copy.lampOff));
}
setLamp(lamp.on);

/* the drawing layer and the pencil's "put down" button: the labels need them, so they come before the first render */
const drawing = createDrawing(desk, desk.querySelector('canvas.draw'));
const putDownBtn = document.querySelector('.putdown');

function say(text) {
  status.textContent = text;
  clearTimeout(say.timer);
  say.timer = setTimeout(() => { status.textContent = ''; }, 2400);
}
/* "not yet explored": a yellow dashed ring on everything the visitor has not opened, shaken, switched or used yet */
const fresh = key => !explored.has(key);
function applyExplored() {
  for (const t of things) if (t.kind !== 'deco') t.node.classList.toggle('unexplored', fresh(t.key));
  lamp.node.classList.toggle('unexplored', fresh('lamp'));
}
function markExplored(key) {
  if (explored.has(key)) return;
  explored.add(key);
  try { localStorage.setItem(EXPLORED, JSON.stringify([...explored])); } catch { /* fine */ }
  applyExplored(); labels();
}
function labels() {
  const tail = key => fresh(key) ? ` · ${site.t(copy.unexplored)}` : '';
  for (const t of things) {
    if (t.labelNode) { t.labelNode.textContent = t.label(); t.node.setAttribute('aria-label', `${t.label()}${t.kind === 'project' ? ` · ${site.t(copy.openObj)}` : ''}${tail(t.key)}`); }
    if (t.tag) t.tag.textContent = site.t(t.page.label);
  }
  lamp.node.setAttribute('aria-label', `${site.t(copy.lamp)} · ${site.t(copy.lampHint)}${tail('lamp')}`);
  putDownBtn.textContent = site.t(copy.putDown);
}
site.onLang(() => {
  renderHeader(site); renderFooter(site); desk.setAttribute('aria-label', site.t(copy.deskLabel));
  document.querySelector('.intro-line').replaceChildren(site.t(site.intro));
  labels(); applyExplored();
  document.querySelector('.desk-edge .hint').textContent = site.t(PHONE.matches ? copy.hintTouch : copy.hint);
  document.querySelector('.desk-edge .kbd').textContent = PHONE.matches ? '' : site.t(copy.nudge);
  document.querySelector('.tidy').textContent = site.t(copy.tidy);
  mountBlocks(site, 'home', main);
});

/* ---------- placing ---------- */
const MARGIN = 14;
function measure(t) {
  const art = t.node.firstElementChild;
  t.w = art.offsetWidth; t.h = art.offsetHeight;
  t.rad = Math.min(t.w, t.h) / 2 * .9 + Math.abs(t.w - t.h) / 8;   // a rough circle for bumping into things
  t.mass = Math.max(.3, t.w * t.h / 10000);
}
function clampPos(t) {
  const W = desk.clientWidth, H = desk.clientHeight;
  // a tilted thing is wider and taller than its box: keep the rotated corners on the desk too
  const a = Math.abs(t.pos.r) * Math.PI / 180, sin = Math.sin(a), cos = Math.cos(a);
  const ex = (t.w * cos + t.h * sin - t.w) / 2, ey = (t.w * sin + t.h * cos - t.h) / 2;
  t.px = Math.min(Math.max(t.pos.x * W, MARGIN + ex), Math.max(MARGIN + ex, W - t.w - MARGIN - ex));
  t.py = Math.min(Math.max(t.pos.y * H, MARGIN + ey), Math.max(MARGIN + ey, H - t.h - MARGIN - ey));
}
function place(t) {
  clampPos(t);
  const s = t.node.style;
  s.setProperty('--x', `${t.px.toFixed(1)}px`);
  s.setProperty('--y', `${t.py.toFixed(1)}px`);
  s.setProperty('--r', `${t.pos.r.toFixed(2)}deg`);
  s.setProperty('--z', `${t.z.toFixed(1)}px`);
  const lifted = t.z > 2;
  if (lifted !== t.lifted) { t.lifted = lifted; t.node.classList.toggle('lifted', lifted); }
}
function placeAll() {
  desk.classList.toggle('phone', PHONE.matches);
  for (const t of things) { if (!t.node.hidden) { measure(t); place(t); } }
}
PHONE.addEventListener('change', () => {
  for (const t of things) {   // the arrangement differs by screen: whatever still sits at home moves to the new home
    const atHome = t.pos.x === t.home.x && t.pos.y === t.home.y;
    t.home = homeOf(t); t.restR = t.home.r;
    if (atHome) t.pos = { ...t.home };
  }
  placeAll(); site.setLang(site.lang);
});
addEventListener('resize', placeAll);
placeAll();

/** A clear spot on the desk for `t`, near `from`: things that tumble out of the bag must not cover anything. */
function freeSpot(t, from) {
  const W = desk.clientWidth, H = desk.clientHeight, step = 36, CLEAR = 22;
  const ln = lamp.node, lw = ln.offsetWidth;   // the lamp is not a thing, but nothing should land under its shade or stalk either
  // things still in the air count where they are going to land, not where they are now
  const others = [...things.filter(o => o !== t && !o.node.hidden).map(o => o.target ?? { cx: o.px + o.w / 2, cy: o.py + o.h / 2, rad: o.rad }),
    { cx: ln.offsetLeft + lw * .3, cy: ln.offsetTop + lw * .3, rad: lw * .3 },
    { cx: ln.offsetLeft + lw * .5, cy: ln.offsetTop + lw * .8, rad: lw * .32 }];
  let best = null;
  for (let y = MARGIN + t.h / 2; y <= H - MARGIN - t.h / 2; y += step) {
    for (let x = MARGIN + t.w / 2; x <= W - MARGIN - t.w / 2; x += step) {
      let room = Infinity;   // the clearance the tightest neighbour leaves
      for (const o of others) room = Math.min(room, Math.hypot(o.cx - x, o.cy - y) - o.rad - t.rad);
      const d = Math.hypot(x - from.x, y - from.y);
      if (d < 60) continue;                                            // not right where it came from
      const score = room >= CLEAR ? d : 4000 + (CLEAR - room) * 30 + d;   // a clear spot nearby beats a cramped one
      if (!best || score < best.score) best = { x: x - t.w / 2, y: y - t.h / 2, score };
    }
  }
  return best ?? { x: from.x - t.w / 2, y: from.y - t.h / 2 };
}

let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const pos = {}; for (const t of things) pos[t.key] = t.pos;
    try { localStorage.setItem(STORE, JSON.stringify({ pos, out: [...out], lamp: lamp.on })); } catch { /* fine */ }
  }, 300);
}

/* ---------- the desk tilts a little towards the pointer (one transform on one element, only while the pointer moves) ---------- */
let tiltRaf = 0, tiltX = 0, tiltY = 0;
const setTilt = () => { tiltRaf = 0; desk.style.setProperty('--ry', `${(tiltX * 3).toFixed(2)}deg`); desk.style.setProperty('--rx', `${(tiltY * -2).toFixed(2)}deg`); };
wrap.addEventListener('pointermove', e => {
  if (PHONE.matches || still() || drag.t || lamp.drag || drawing.active || e.pointerType !== 'mouse') return;
  const r = wrap.getBoundingClientRect();
  tiltX = (e.clientX - r.left) / r.width - .5; tiltY = (e.clientY - r.top) / r.height - .5;
  if (!tiltRaf) tiltRaf = requestAnimationFrame(setTilt);
});
wrap.addEventListener('pointerleave', () => { tiltX = tiltY = 0; if (!tiltRaf) tiltRaf = requestAnimationFrame(setTilt); });

/* ---------- picking up, dragging, throwing ---------- */
let zTop = 10;
const drag = { t: null, pointer: 0, startX: 0, startY: 0, originX: 0, originY: 0, moved: false, samples: [], scale: 1, shakes: 0, lastDir: 0, lastDrop: 0 };
desk.addEventListener('pointerdown', e => {
  if (e.button) return;
  if (e.target.closest('.lamp')) return lampDown(e);
  const node = e.target.closest('.obj'); if (!node) return;
  const t = things.find(x => x.node === node); if (!t) return;
  if (PHONE.matches && t !== bag) return;   // phones: tap to open; only the bag listens for a sideways wiggle
  if (t === pencil && drawing.active) return;   // the pencil in hand stays where it is; a click puts it down
  stopMotion(t);
  drag.t = t; drag.pointer = e.pointerId; drag.moved = false; drag.samples = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
  drag.startX = e.clientX; drag.startY = e.clientY; drag.originX = t.px; drag.originY = t.py;
  drag.scale = desk.clientWidth / (desk.getBoundingClientRect().width || desk.clientWidth);   // the desk is drawn in perspective
  drag.shakes = 0; drag.lastDir = 0;
  node.style.zIndex = ++zTop;
  node.setPointerCapture(e.pointerId);
});
desk.addEventListener('pointermove', e => {
  if (lamp.drag) return lampMove(e);
  const t = drag.t; if (!t || e.pointerId !== drag.pointer) return;
  const dx = (e.clientX - drag.startX) * drag.scale, dy = (e.clientY - drag.startY) * drag.scale;
  if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; if (!PHONE.matches) { t.node.classList.add('held'); if (!still()) { t.z = 44; t.vz = 0; } } }
  if (!drag.moved) return;
  drag.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
  if (drag.samples.length > 6) drag.samples.shift();
  const v = velocity();
  if (!PHONE.matches) {   // on phones the bag stays put: the wiggle only shakes it
    const W = desk.clientWidth, H = desk.clientHeight;
    t.pos.x = (drag.originX + dx) / W; t.pos.y = (drag.originY + dy) / H;
    const tilt = still() ? 0 : Math.max(-14, Math.min(14, v.x * 9));
    t.pos.r = t.pos.r + (t.restR + tilt - t.pos.r) * .25;
    place(t);
  }
  if (still()) return;
  if (!PHONE.matches) shove(t, v);
  if (t === bag) {   // a quick back-and-forth is a shake: look at the very last movement, not the average
    const s = drag.samples, a = s[s.length - 2], b = s[s.length - 1];
    const vx = (b.x - a.x) / Math.max(1, b.t - a.t);
    const dir = Math.abs(vx) > .4 ? Math.sign(vx) : 0;
    if (dir && drag.lastDir && dir !== drag.lastDir && ++drag.shakes >= 2 && e.timeStamp - drag.lastDrop > 220) {
      drag.shakes = 0; drag.lastDrop = e.timeStamp; shake(1);
    }
    if (dir) drag.lastDir = dir;
  }
});
const release = e => {
  if (lamp.drag) return lampUp(e);
  const t = drag.t; if (!t || e.pointerId !== drag.pointer) return;
  drag.t = null;
  t.node.classList.remove('held');
  if (!drag.moved) return;
  t.suppressClick = true; setTimeout(() => { t.suppressClick = false; }, 0);
  const v = velocity();
  if (still() || PHONE.matches) { t.pos.r = t.restR + (t.pos.r - t.restR) * .5; place(t); save(); return; }
  t.v = Math.hypot(v.x, v.y) < .25 ? { x: 0, y: 0 } : { x: Math.max(-2.2, Math.min(2.2, v.x)), y: Math.max(-2.2, Math.min(2.2, v.y)) };
  t.vz = 0;                       // let go: it drops back onto the desk
  startMotion(t);
};
desk.addEventListener('pointerup', release);
desk.addEventListener('pointercancel', release);
desk.addEventListener('dragstart', e => e.preventDefault());
function velocity() {
  const s = drag.samples; if (s.length < 2) return { x: 0, y: 0 };
  const a = s[0], b = s[s.length - 1], dt = Math.max(16, b.t - a.t);
  return { x: (b.x - a.x) / dt * drag.scale, y: (b.y - a.y) / dt * drag.scale };   // desk px per ms
}
/** The thing being carried pushes whatever it runs into. */
function shove(t, v) {
  const speed = Math.max(.35, Math.min(1.6, Math.hypot(v.x, v.y)));
  for (const o of things) {
    if (o === t || o.node.hidden) continue;
    const n = overlap(t, o); if (!n) continue;
    o.px += n.x * n.depth; o.py += n.y * n.depth;
    o.pos.x = o.px / desk.clientWidth; o.pos.y = o.py / desk.clientHeight;
    o.v.x += n.x * speed * .6; o.v.y += n.y * speed * .6;
    place(o); startMotion(o);
  }
}
/** Circle overlap from a to b: unit normal pointing from a to b and how deep. */
function overlap(a, b) {
  const dx = (b.px + b.w / 2) - (a.px + a.w / 2), dy = (b.py + b.h / 2) - (a.py + a.h / 2);
  const dist = Math.hypot(dx, dy), min = a.rad + b.rad;
  if (dist >= min) return null;
  if (dist < 1) return { x: 1, y: 0, depth: min };
  return { x: dx / dist, y: dy / dist, depth: min - dist };
}

/* ---------- the simulation: runs only while something moves ---------- */
const moving = new Set(); let raf = 0, last = 0;
const G = .0028;   // px per ms²: how fast things fall back onto the desk
function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }
function startMotion(t) { moving.add(t); wake(); }
function stopMotion(t) { moving.delete(t); }
function step(now) {
  const dt = Math.min(40, now - last); last = now;
  const W = desk.clientWidth, H = desk.clientHeight;
  const k = Math.exp(-dt / 320);
  for (const t of moving) {
    const flying = t.z > 0;
    let x = t.px + t.v.x * dt, y = t.py + t.v.y * dt;
    const maxX = W - t.w - MARGIN, maxY = H - t.h - MARGIN;
    if (x < MARGIN) { x = MARGIN; t.v.x = -t.v.x * .4; }
    if (x > maxX) { x = maxX; t.v.x = -t.v.x * .4; }
    if (y < MARGIN) { y = MARGIN; t.v.y = -t.v.y * .4; }
    if (y > maxY) { y = maxY; t.v.y = -t.v.y * .4; }
    if (!flying) { t.v.x *= k; t.v.y *= k; }   // friction only once it is on the desk
    t.px = x; t.py = y;
    t.pos.r += t.v.x * dt * .08;
    t.pos.r += (t.restR - t.pos.r) * (1 - Math.exp(-dt / 700));
    if (flying || t.vz) {
      t.vz -= G * dt; t.z += t.vz * dt;
      if (t.z <= 0) { t.z = 0; t.vz = Math.abs(t.vz) > .25 ? -t.vz * .3 : 0; }
    }
    if (!flying) for (const o of things) {
      if (o === t || o.node.hidden || o === drag.t || o.z > 0) continue;
      const n = overlap(t, o); if (!n) continue;
      const share = o.mass / (t.mass + o.mass);
      t.px -= n.x * n.depth * share; t.py -= n.y * n.depth * share;
      o.px += n.x * n.depth * (1 - share); o.py += n.y * n.depth * (1 - share);
      const rel = (t.v.x - o.v.x) * n.x + (t.v.y - o.v.y) * n.y;
      if (rel > 0) {
        const j = (1.3 * rel) / (1 / t.mass + 1 / o.mass);
        t.v.x -= j / t.mass * n.x; t.v.y -= j / t.mass * n.y;
        o.v.x += j / o.mass * n.x; o.v.y += j / o.mass * n.y;
        o.pos.r += (Math.random() - .5) * 6;
      }
      o.pos.x = o.px / W; o.pos.y = o.py / H;
      place(o); moving.add(o);
    }
    t.pos.x = t.px / W; t.pos.y = t.py / H;
    place(t);
    if (!t.z && !t.vz && Math.hypot(t.v.x, t.v.y) < .02) { t.v.x = t.v.y = 0; t.target = null; moving.delete(t); save(); }
  }
  if (lamp.moving) swing(dt);
  raf = moving.size || lamp.moving ? requestAnimationFrame(step) : 0;
}

/* ---------- the lamp: switch with a click or Enter, pull its head and it swings back ---------- */
const lampAngle = () => desk.style.setProperty('--la', `${lamp.a.toFixed(2)}deg`);
function lampDown(e) {
  if (!e.target.closest('.lamp-head') || still()) return;   // the switch on the stand just clicks
  lamp.drag = { pointer: e.pointerId, startX: e.clientX, startA: lamp.a, moved: false, samples: [{ t: e.timeStamp, a: lamp.a }] };
  lamp.moving = false;
  lamp.node.setPointerCapture(e.pointerId);
}
function lampMove(e) {
  const d = lamp.drag; if (e.pointerId !== d.pointer) return;
  const dx = e.clientX - d.startX;
  if (!d.moved && Math.abs(dx) > 4) { d.moved = true; lamp.node.classList.add('held'); }
  if (!d.moved) return;
  lamp.a = Math.max(-42, Math.min(42, d.startA + dx * .4));
  d.samples.push({ t: e.timeStamp, a: lamp.a }); if (d.samples.length > 6) d.samples.shift();
  lampAngle();
}
function lampUp(e) {
  const d = lamp.drag; if (e.pointerId !== d.pointer) return;
  lamp.drag = null; lamp.node.classList.remove('held');
  if (!d.moved) return;
  lamp.suppressClick = true; setTimeout(() => { lamp.suppressClick = false; }, 0);
  const a = d.samples[0], b = d.samples[d.samples.length - 1];
  lamp.w = Math.max(-.25, Math.min(.25, (b.a - a.a) / Math.max(16, b.t - a.t)));
  lamp.moving = true; wake();
  markExplored('lamp');
}
function swing(dt) {
  lamp.w += (-lamp.a * .00004 - lamp.w * .003) * dt;
  lamp.a += lamp.w * dt;
  if (Math.abs(lamp.a) < .2 && Math.abs(lamp.w) < .0006) { lamp.a = 0; lamp.w = 0; lamp.moving = false; }
  lampAngle();
}
function pushLamp(dir) {
  markExplored('lamp');
  if (still()) return;
  lamp.w += dir * .09; lamp.moving = true; wake();
}
lamp.node.addEventListener('click', e => {
  if (lamp.suppressClick) { e.preventDefault(); return; }
  setLamp(!lamp.on, true); save(); markExplored('lamp');
});
lamp.node.addEventListener('keydown', e => {
  const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!dir) return;
  e.preventDefault(); pushLamp(dir);
});

/* ---------- opening without dragging ---------- */
const plain = e => !(e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);
function onClick(t, e) {
  if (t.suppressClick) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (t.kind === 'project') { projectSheet(site, t.project); markExplored(t.key); }
  else if (t.kind === 'intro') { introSheet(site); markExplored(t.key); }
  else if (t.kind === 'pencil') { drawing.active ? putDown() : pickUp(); }
  else if (t.kind === 'bag') {
    if (bagEmpty() && focusPage) { markExplored(t.key); return; }   // the emptied bag is the way to the focus page
    e.preventDefault(); shake(2);
  } else if (t.kind === 'link') {
    markExplored(t.key);
    if ((t.shape === 'notebook' || t.shape === 'drawer') && plain(e) && !still()) {
      e.preventDefault();                                      // open it first, then go
      if (t.opening) return;
      t.opening = true; t.node.classList.add('opening'); t.node.style.zIndex = ++zTop;
      setTimeout(() => { location.href = t.node.href; }, t.shape === 'notebook' ? 650 : 520);
    }
  }
  /* other links navigate on their own */
}

/* ---------- the pencil: pick it up and the pointer draws on the desk; click it again, Escape or "Put down" to stop ---------- */
function pickUp() {
  stopMotion(pencil); pencil.v = { x: 0, y: 0 }; pencil.z = 0; pencil.vz = 0; place(pencil);
  drawing.start();
  pencil.node.classList.add('inhand'); pencil.node.setAttribute('aria-pressed', 'true'); pencil.node.style.zIndex = ++zTop;
  putDownBtn.hidden = false;
  desk.style.setProperty('--ry', '0deg'); desk.style.setProperty('--rx', '0deg');   // a steady desk to draw on
  markExplored('pencil'); labels(); say(site.t(copy.pencilUp));
}
function putDown(quiet = false) {
  if (!drawing.active) return;
  drawing.stop();
  pencil.node.classList.remove('inhand'); pencil.node.setAttribute('aria-pressed', 'false');
  putDownBtn.hidden = true;
  labels(); if (!quiet) say(site.t(copy.pencilDown));
}
putDownBtn.addEventListener('click', () => { putDown(); pencil.node.focus(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && drawing.active && !document.querySelector('dialog[open]')) { putDown(); pencil.node.focus(); } });
function onKey(t, e) {
  const stepPx = e.shiftKey ? 48 : 16;
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  stopMotion(t);
  t.pos.x = (t.px + d[0] * stepPx) / desk.clientWidth; t.pos.y = (t.py + d[1] * stepPx) / desk.clientHeight;
  t.node.style.zIndex = ++zTop;
  place(t);
  if (!still()) shove(t, { x: d[0] * .5, y: d[1] * .5 });
  save();
}

/* ---------- shaking the backpack: a few things tumble out each time (featured work first) ---------- */
function shake(count) {
  markExplored('bag');
  const next = items.filter(t => !out.has(t.key)).slice(0, count);
  if (!next.length) return;
  next.forEach(t => out.add(t.key));
  if (!still()) {
    bag.node.classList.remove('shaking'); void bag.node.offsetWidth; bag.node.classList.add('shaking');
  }
  // things come out of the top of the bag and hop to a clear spot on the desk, so nothing gets covered
  const cx = bag.px + bag.w / 2, top = bag.py + 10;
  next.forEach((t, i) => {
    const show = () => {
      t.node.hidden = false; measure(t);
      t.node.style.zIndex = ++zTop;
      t.restR = (Math.random() - .5) * 24;
      const W = desk.clientWidth, H = desk.clientHeight;
      const spot = freeSpot(t, { x: cx, y: top });
      t.target = { cx: spot.x + t.w / 2, cy: spot.y + t.h / 2, rad: t.rad };
      if (still()) { t.pos = { x: spot.x / W, y: spot.y / H, r: t.restR }; t.target = null; place(t); return; }
      t.pos = { x: (cx - t.w / 2) / W, y: (top - t.h / 2) / H, r: bag.pos.r };
      t.z = 24; t.vz = .55 + Math.random() * .2;
      place(t);
      // a hop of 2·vz/G ms, then about 320 ms of sliding to rest: aim so it lands on the spot
      const flight = 2 * t.vz / G + 320;
      t.v = { x: (spot.x - t.px) / flight, y: (spot.y - t.py) / flight };
      startMotion(t);
    };
    still() ? show() : setTimeout(show, 120 + i * 150);
  });
  after();
  function after() {
    labels();
    if (bagEmpty()) say(site.t(copy.spilled));
    save();
  }
}

/* ---------- tidy up: everything back where it lives, the bag refilled, the lamp back on ---------- */
document.querySelector('.tidy').addEventListener('click', () => {
  out.clear();
  putDown(true); drawing.clear();                               // the pencil goes back, the drawing is rubbed out
  explored.clear(); try { localStorage.removeItem(EXPLORED); } catch { /* fine */ }   // everything is new again
  applyExplored();
  const cx = bag.home.x * desk.clientWidth + bag.w / 2, cy = bag.home.y * desk.clientHeight + bag.h / 2;
  for (const t of things) {
    stopMotion(t); t.v = { x: 0, y: 0 }; t.z = 0; t.vz = 0;
    t.node.classList.add('tidying'); t.node.classList.remove('opening', 'shaking'); t.opening = false;
    t.restR = t.home.r;
    t.pos = t.inBag && !t.node.hidden ? { x: (cx - t.w / 2) / desk.clientWidth, y: (cy - t.h / 2) / desk.clientHeight, r: 0 } : { ...t.home };
    t.node.style.zIndex = t.inBag ? '1' : '';   // the items slide back underneath the bag
    place(t);
  }
  bag.node.style.zIndex = '3';
  lamp.a = 0; lamp.w = 0; lamp.moving = false; lampAngle(); setLamp(true);
  try { localStorage.removeItem(STORE); } catch { /* fine */ }
  setTimeout(() => {
    for (const t of things) { t.node.classList.remove('tidying'); if (t.inBag) { t.node.hidden = true; t.node.style.zIndex = ''; } }
    bag.node.style.zIndex = '';
    labels();
  }, still() ? 0 : 750);
  labels();
  say(site.t(copy.tidied));
});
