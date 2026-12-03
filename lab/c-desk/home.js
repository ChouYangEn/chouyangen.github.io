// Home: the desk. Objects come from the content API; this file only decides how they sit on the desk and how they move.
import { loadSite, reducedMotion } from '../../core/site.js';
import { renderHeader, renderFooter, copy, el, projectSheet, introSheet, mountBlocks, customPages, CORE_PAGES } from './desk.js';
import { shapes, shapeFor } from './objects.js';

const site = await loadSite();
const desk = document.querySelector('.desk');
const main = document.querySelector('main');
const status = document.querySelector('.desk-edge .status');
const STORE = 'desk-c-positions';
const GRID = matchMedia('(max-width: 719px)');

/* resting places, as fractions of the desk, plus a resting tilt */
const HOME = {
  idcard: { x: .05, y: .16, r: -6 }, notebook: { x: .25, y: .07, r: 4 }, folder: { x: .69, y: .40, r: -3 },
  keyboard: { x: .29, y: .52, r: -2 }, robot: { x: .53, y: .18, r: 3 }, pick: { x: .56, y: .72, r: 22 },
  drawer: { x: .76, y: .91, r: 0 }, sheet: { x: .60, y: .02, r: 2 }, mug: { x: .88, y: .54, r: 0 }, pencil: { x: .05, y: .60, r: -14 },
};
const SPARE = [{ x: .10, y: .78, r: 5 }, { x: .40, y: .80, r: -4 }, { x: .62, y: .03, r: 2 }, { x: .74, y: .06, r: -3 }, { x: .86, y: .22, r: 4 }];
let spare = 0; const taken = new Set();
const slot = (key, shape) => {
  const k = HOME[key] ? key : HOME[shape] && !taken.has(shape) ? shape : null;
  if (k) { taken.add(k); return HOME[k]; }
  return SPARE[spare++ % SPARE.length];
};

/* what is on the desk */
const pageById = id => site.pages.find(p => p.id === id);
const things = [
  { key: 'idcard', shape: 'idcard', kind: 'intro', label: () => site.t(copy.idCard) },
  ...site.projects.filter(p => p.focus || p.type !== 'repo').map(p => ({
    key: p.slug, shape: shapeFor(p), kind: 'project', project: p, label: () => site.t(p.title),
  })),
  pageById('gallery') && { key: 'drawer', shape: 'drawer', kind: 'link', page: pageById('gallery'), label: () => `${site.t(copy.drawer)} · ${site.t(pageById('gallery').label)}` },
  pageById('journey') && { key: 'notebook', shape: 'notebook', kind: 'link', page: pageById('journey'), label: () => `${site.t(copy.notebook)} · ${site.t(pageById('journey').label)}` },
  pageById('focus') && { key: 'folder', shape: 'folder', kind: 'link', page: pageById('focus'), label: () => `${site.t(copy.folder)} · ${site.t(pageById('focus').label)}` },
  ...customPages(site).map(p => ({ key: `page-${p.id}`, shape: 'sheet', kind: 'link', page: p, label: () => `${site.t(copy.pinned)} · ${site.t(p.label)}` })),
  { key: 'mug', shape: 'mug', kind: 'deco' }, { key: 'pencil', shape: 'pencil', kind: 'deco' },
].filter(Boolean);

let saved = {};
try { saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') ?? {}; } catch { saved = {}; }

for (const t of things) {
  const home = slot(t.key, t.shape);
  t.home = home;
  t.pos = { ...(saved[t.key] ?? home) };
  const tag = t.kind === 'link' ? 'a' : t.kind === 'deco' ? 'div' : 'button';
  t.node = el(tag, {
    class: `obj obj-${t.shape}${t.kind === 'deco' ? ' deco' : ''}`, 'data-key': t.key,
    type: tag === 'button' ? 'button' : null, href: t.page?.file ?? null, 'aria-hidden': t.kind === 'deco' ? 'true' : null,
  });
  const art = el('span', { class: 'obj-art', 'aria-hidden': 'true' });
  art.innerHTML = shapes[t.shape]();
  if (t.shape === 'idcard') {
    art.append(el('span', { class: 'obj-photo' }, site.photo ? el('img', { src: site.photo, alt: '' }) : el('span', { 'data-t': 'photo' })),
      el('span', { class: 'obj-name' }, site.name));
  }
  if (t.kind === 'link') art.append(t.tag = el('span', { class: 'obj-tag' }));
  if (t.project?.focus) art.append(el('span', { class: 'obj-sticker' }, '★'));
  t.node.append(art);
  if (t.kind !== 'deco') t.node.append(t.labelNode = el('span', { class: 'obj-label' }));
  t.node.addEventListener('click', e => onClick(t, e), true);
  if (t.kind !== 'deco') t.node.addEventListener('keydown', e => onKey(t, e));
  desk.append(t.node);
}

site.onLang(() => {
  renderHeader(site); renderFooter(site); desk.setAttribute("aria-label", site.t(copy.deskLabel));
  document.querySelector('.intro-line').replaceChildren(site.t(site.intro));
  for (const t of things) {
    if (t.labelNode) { t.labelNode.textContent = t.label(); t.node.setAttribute('aria-label', `${t.label()}${t.kind === 'project' ? ` · ${site.t(copy.openObj)}` : ''}`); }
    if (t.tag) t.tag.textContent = site.t(t.page.label);
  }
  document.querySelector('.desk-edge .hint').textContent = site.t(GRID.matches ? copy.hintTouch : copy.hint);
  document.querySelector('.desk-edge .kbd').textContent = GRID.matches ? '' : site.t(copy.nudge);
  document.querySelector('.tidy').textContent = site.t(copy.tidy);
  mountBlocks(site, 'home', main);
});

/* ---------- placing ---------- */
const size = t => ({ w: t.node.offsetWidth, h: t.node.offsetHeight });
function clampPos(t) {
  const { w, h } = size(t);
  const W = desk.clientWidth, H = desk.clientHeight;
  t.px = Math.min(Math.max(t.pos.x * W, -w * .15), W - w * .85);
  t.py = Math.min(Math.max(t.pos.y * H, -h * .1), H - h * .55);
}
function place(t) {
  if (GRID.matches) return;
  clampPos(t);
  t.node.style.setProperty('--x', `${t.px.toFixed(1)}px`);
  t.node.style.setProperty('--y', `${t.py.toFixed(1)}px`);
  t.node.style.setProperty('--r', `${t.pos.r.toFixed(2)}deg`);
}
function placeAll() {
  desk.classList.toggle('grid', GRID.matches);
  things.forEach(place);
}
GRID.addEventListener('change', () => { placeAll(); site.setLang(site.lang); });
addEventListener('resize', placeAll);
placeAll();

let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const out = {}; for (const t of things) out[t.key] = t.pos;
    try { localStorage.setItem(STORE, JSON.stringify(out)); } catch { /* fine */ }
  }, 300);
}

/* ---------- picking up, dragging, throwing ---------- */
let zTop = 10;
const drag = { t: null, pointer: 0, startX: 0, startY: 0, originX: 0, originY: 0, moved: false, samples: [] };
desk.addEventListener('pointerdown', e => {
  if (GRID.matches || e.button) return;
  const node = e.target.closest('.obj'); if (!node) return;
  const t = things.find(x => x.node === node); if (!t) return;
  stopMotion(t);
  drag.t = t; drag.pointer = e.pointerId; drag.moved = false; drag.samples = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
  drag.startX = e.clientX; drag.startY = e.clientY; drag.originX = t.px; drag.originY = t.py;
  node.style.zIndex = ++zTop;
  node.setPointerCapture(e.pointerId);
});
desk.addEventListener('pointermove', e => {
  const t = drag.t; if (!t || e.pointerId !== drag.pointer) return;
  const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
  if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; t.node.classList.add('held'); }
  if (!drag.moved) return;
  drag.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
  if (drag.samples.length > 6) drag.samples.shift();
  const W = desk.clientWidth, H = desk.clientHeight;
  t.pos.x = (drag.originX + dx) / W; t.pos.y = (drag.originY + dy) / H;
  const v = velocity();
  const tilt = reducedMotion() ? 0 : Math.max(-14, Math.min(14, v.x * 9));
  t.pos.r = t.pos.r + (t.home.r + tilt - t.pos.r) * .25;
  place(t);
});
const release = e => {
  const t = drag.t; if (!t || e.pointerId !== drag.pointer) return;
  drag.t = null;
  t.node.classList.remove('held');
  if (!drag.moved) return;
  t.suppressClick = true; setTimeout(() => { t.suppressClick = false; }, 0);
  const v = velocity();
  if (reducedMotion() || Math.hypot(v.x, v.y) < .25) { t.pos.r = t.home.r + (t.pos.r - t.home.r) * .5; place(t); save(); return; }
  t.v = { x: Math.max(-2.2, Math.min(2.2, v.x)), y: Math.max(-2.2, Math.min(2.2, v.y)) };
  startMotion(t);
};
desk.addEventListener('pointerup', release);
desk.addEventListener('pointercancel', release);
function velocity() {
  const s = drag.samples; if (s.length < 2) return { x: 0, y: 0 };
  const a = s[0], b = s[s.length - 1], dt = Math.max(16, b.t - a.t);
  return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };   // px per ms
}

const moving = new Set(); let raf = 0, last = 0;
function startMotion(t) { moving.add(t); if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }
function stopMotion(t) { moving.delete(t); }
function step(now) {
  const dt = Math.min(40, now - last); last = now;
  const W = desk.clientWidth, H = desk.clientHeight;
  for (const t of moving) {
    const { w, h } = size(t);
    const k = Math.exp(-dt / 260);
    let x = t.px + t.v.x * dt, y = t.py + t.v.y * dt;
    if (x < -w * .15) { x = -w * .15; t.v.x = -t.v.x * .35; }
    if (x > W - w * .85) { x = W - w * .85; t.v.x = -t.v.x * .35; }
    if (y < -h * .1) { y = -h * .1; t.v.y = -t.v.y * .35; }
    if (y > H - h * .55) { y = H - h * .55; t.v.y = -t.v.y * .35; }
    t.v.x *= k; t.v.y *= k;
    t.pos.x = x / W; t.pos.y = y / H;
    t.pos.r += t.v.x * dt * .09;
    t.pos.r += (t.home.r - t.pos.r) * (1 - Math.exp(-dt / 500));
    place(t);
    if (Math.hypot(t.v.x, t.v.y) < .02) { moving.delete(t); save(); }
  }
  raf = moving.size ? requestAnimationFrame(step) : 0;
}

/* ---------- opening without dragging ---------- */
function onClick(t, e) {
  if (t.suppressClick) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (t.kind === 'project') projectSheet(site, t.project);
  else if (t.kind === 'intro') introSheet(site);
  /* links navigate on their own */
}
function onKey(t, e) {
  if (GRID.matches) return;
  const stepPx = e.shiftKey ? 48 : 16;
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  stopMotion(t);
  t.pos.x = (t.px + d[0] * stepPx) / desk.clientWidth; t.pos.y = (t.py + d[1] * stepPx) / desk.clientHeight;
  t.node.style.zIndex = ++zTop;
  place(t); save();
}

/* ---------- tidy up ---------- */
document.querySelector('.tidy').addEventListener('click', () => {
  for (const t of things) {
    stopMotion(t);
    t.node.classList.add('tidying');
    t.pos = { ...t.home }; t.node.style.zIndex = '';
    place(t);
  }
  try { localStorage.removeItem(STORE); } catch { /* fine */ }
  setTimeout(() => things.forEach(t => t.node.classList.remove('tidying')), 800);
  status.textContent = site.t(copy.tidied);
  setTimeout(() => { status.textContent = ''; }, 2400);
});
