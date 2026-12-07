// Atlas — the travel map, on the "about me" side: a globe of our own with the places the owner would like to see (wish) and the
// places they have been (visited), each with its story. Data: data/travel.json (core/travel.js reads it); country shapes:
// assets/geo/countries.json (Natural Earth, simplified by tools/travel-geo.mjs). No libraries and no requests outside the site.
//
// The globe is one WebGL2 quad: the fragment shader casts each pixel onto a sphere (orthographic) and samples an equirectangular
// texture we paint with Canvas 2D from the shapes (ocean, land, borders, wish/visited fills; wish is also striped so the two never
// differ by colour alone). It is repainted only when the theme changes. Pins are real <button>s laid over the canvas, so they are
// focusable and readable. Drag turns it (with inertia), wheel/pinch/buttons zoom, arrow keys turn it, a click on a place flies there
// and opens the side card. The list below is the text version of the same map and the fallback when WebGL2 is missing.
// Frames are drawn only while something moves, and never while the tab is hidden or the globe is off screen; reduced motion turns
// off the idle spin, the inertia and the flights (they jump).
import { loadSite, previewMedia } from '../../core/site.js';
import { loadTravel, groupPlaces, countryStatus, countryCenter, viewMatrix, project, unproject, lonDelta, countryAt } from '../../core/travel.js';
import { copy, el, linkAttrs, mountChrome, mountElevator, stage, reveal, footerStage, LOAD, introTile, onTheme, postHref, reducedMotion, badge } from './chapters.js';

const [site, travel] = await Promise.all([loadSite(LOAD), loadTravel()]);
mountChrome(site, { pageId: 'journey' });   // a page of the About side: the About tab stays marked
mountElevator(site, []);
const main = document.getElementById('main');

const words = {
  label: { zh: '旅行地圖', en: 'Travel map' },
  title: { zh: '想去的地方，和去過的地方', en: 'Places I would like to see, and places I have been' },
  lead: { zh: '這是我的旅行地圖。一種顏色是想去的地方，另一種是已經去過的；點一個地方，看它的故事和心得。', en: 'This is my travel map. One colour marks places I would like to see, the other places I have been; pick one to read its story and what I took from it.' },
  samples: { zh: '目前地圖上的地點都是示意，用來看看畫面；真正的清單之後補上。', en: 'Every place on the map right now is a sample, there to show the layout; the real list is still to come.' },
  sample: { zh: '示意', en: 'Sample' },
  wish: { zh: '想去', en: 'Want to go' }, visited: { zh: '去過', en: 'Been there' },
  wishN: { zh: '想去 {n}', en: 'Want to go · {n}' }, visitedN: { zh: '去過 {n}', en: 'Been there · {n}' },
  legend: { zh: '圖例', en: 'Legend' },
  globe: { zh: '可以轉動的地球。拖曳或方向鍵轉動，滾輪、雙指或 + − 鍵縮放；下面的清單有全部的地點。', en: 'A globe you can turn. Drag or use the arrow keys to turn it, the wheel, a pinch or the + and − keys to zoom; the list below has every place.' },
  hint: { zh: '拖曳轉動 · 滾輪或雙指縮放 · 點地點看故事', en: 'Drag to turn · wheel or pinch to zoom · pick a place to read its story' },
  zoomIn: { zh: '放大', en: 'Zoom in' }, zoomOut: { zh: '縮小', en: 'Zoom out' }, reset: { zh: '回到全圖', en: 'Show the whole globe' },
  noGlobe: { zh: '這個瀏覽器畫不出地球（沒有 WebGL2），下面的清單有全部的地點。', en: 'This browser cannot draw the globe (no WebGL2); the list below has every place.' },
  pick: { zh: '點地球上的地點，或從下面的清單挑一個，故事會在這裡打開。', en: 'Pick a place on the globe or in the list below, and its story opens here.' },
  pickList: { zh: '從下面的清單挑一個地點，故事會在這裡打開。', en: 'Pick a place in the list below, and its story opens here.' },
  list: { zh: '地點清單', en: 'All places' },
  listLead: { zh: '和地球上的一樣，用文字列出來。', en: 'The same places as on the globe, as a list.' },
  none: { zh: '還沒有地點。', en: 'No places yet.' },
  story: { zh: '故事', en: 'Story' }, reflection: { zh: '心得', en: 'What I took from it' },
  photos: { zh: '照片', en: 'Photos' }, related: { zh: '相關', en: 'Related' },
  when: { zh: '時間', en: 'When' }, whenTodo: { zh: '時間待補', en: 'Dates to be added' },
  close: { zh: '關閉', en: 'Close' }, viewImage: { zh: '看大圖', en: 'view larger' },
  countryOnly: { zh: '整個國家', en: 'the whole country' },
  credit: { zh: '國界：Natural Earth（公有領域），經 world-atlas 簡化。', en: 'Borders: Natural Earth (public domain), simplified via world-atlas.' },
  todo: { zh: '待補', en: 'To be written' },
};
const t = (k, v) => site.t(k, v);
const regionNames = {};
const countryName = code => {
  const lang = site.lang === 'zh' ? 'zh-Hant-TW' : 'en';
  try { regionNames[lang] ??= new Intl.DisplayNames([lang], { type: 'region' }); return regionNames[lang].of(code) ?? code; } catch { return code; }
};
const placeLine = p => [p.city && t(p.city), countryName(p.country)].filter(Boolean).join(site.lang === 'zh' ? '・' : ', ');
const isTodoText = text => !text || /^\s*(待補|to be (written|added))\s*[。.]?\s*$/i.test(site.t(text));

const places = travel.places;
const byId = new Map(places.map(p => [p.id, p]));
const statusOf = countryStatus(places);
const countryById = new Map(travel.countries.filter(c => c.id).map(c => [c.id, c]));
const anySample = places.some(p => p.sample);

/* ---------- the globe ---------- */
const globe = createGlobe();
let selected = null;   // the open place
let opener = null;     // what opened the card, to give focus back on close

/** Open a place: fly there, mark its pin, fill the card, remember it in the URL (?place=id). */
function select(place, { from = null, fly = true, focus = true } = {}) {
  selected = place;
  opener = from;
  const url = new URL(location.href);
  if (place) url.searchParams.set('place', place.id); else url.searchParams.delete('place');
  history.replaceState(history.state, '', url);
  globe?.mark(place?.id ?? null);
  if (place && fly) globe?.flyTo(target(place));
  renderCard();
  if (!place) { opener?.focus?.({ preventScroll: true }); return; }
  const card = document.getElementById('tv-card');
  if (from?.closest?.('.tv-list') && card) {
    const box = document.getElementById('tv-map')?.getBoundingClientRect();
    if (box && (box.top < 0 || box.bottom > innerHeight)) document.getElementById('tv-map').scrollIntoView({ behavior: reducedMotion() ? 'instant' : 'smooth', block: 'start' });
  }
  if (focus) document.getElementById('tv-card-h')?.focus({ preventScroll: true });
}
/** Where to look for a place: its own point, else the middle of its country; closer for a city than for a whole country. */
function target(p) {
  if (p.lat != null) return { lat: p.lat, lon: p.lon, zoom: 2.2 };
  const c = countryById.get(p.country), mid = countryCenter(c);
  if (!mid) return null;
  const [w, s, e, n] = c.box, size = Math.max(e - w, (n - s) * 1.4);
  return { lat: mid.lat, lon: mid.lon, zoom: Math.max(1.2, Math.min(3, 70 / Math.max(size, 1))) };
}

/* ---------- drawing the page (again on every language change; the globe itself is kept) ---------- */
function render() {
  document.title = `${site.name} — ${t(words.label)}`;
  const groups = groupPlaces(places);
  const n = s => groups.find(g => g.status === s).places.length;
  const intro = introTile(site, { label: t(copy.nav.journey), title: t(words.title), lead: t(words.lead), id: 'tv-h' });
  if (anySample) intro.append(el('p', { class: 'tv-sample-note' }, el('span', { class: 'badge' }, t(words.sample)), el('span', {}, t(words.samples))));

  const legend = el('div', { class: 'tv-legend', role: 'group', 'aria-label': t(words.legend) },
    el('span', { class: 'tv-key' }, el('i', { class: 'tv-dot is-visited', 'aria-hidden': 'true' }), el('i', { class: 'tv-sq is-visited', 'aria-hidden': 'true' }), t(words.visitedN, { n: n('visited') })),
    el('span', { class: 'tv-key' }, el('i', { class: 'tv-dot is-wish', 'aria-hidden': 'true' }), el('i', { class: 'tv-sq is-wish', 'aria-hidden': 'true' }), t(words.wishN, { n: n('wish') })));
  let mapSide;
  if (globe) {
    globe.label(t(words.globe), { in: t(words.zoomIn), out: t(words.zoomOut), reset: t(words.reset) });
    globe.pins(places.filter(p => p.lat != null).map(p => ({ id: p.id, lat: p.lat, lon: p.lon, status: p.status,
      label: site.lang === 'zh' ? `${t(p.title)}（${placeLine(p)}）` : `${t(p.title)} (${placeLine(p)})`, short: p.city ? t(p.city) : countryName(p.country) })), p => select(byId.get(p.id), { from: document.activeElement }));
    mapSide = el('div', { class: 'tv-side' }, el('div', { class: 'tv-globe-wrap' }, globe.root, legend), el('p', { class: 'k tv-hint' }, t(words.hint)));
  } else {
    mapSide = el('div', { class: 'tv-side' }, el('div', { class: 'tv-noglobe' }, el('span', { class: 'todo-note' }, t(words.noGlobe)), legend));
  }
  const mapTile = el('section', { class: 't c4 tv-map', id: 'tv-map', 'aria-labelledby': 'tv-h' },
    el('div', { class: 'tv-main' }, mapSide, el('aside', { class: 'tv-card', id: 'tv-card', 'aria-live': 'polite' })));

  const listTile = el('section', { class: 't c4 tv-list', id: 'tv-list', 'aria-labelledby': 'tv-list-h' },
    el('div', { class: 'row between' }, el('h2', { class: 'tt', id: 'tv-list-h' }, t(words.list)), el('span', { class: 'k' }, t(words.listLead))),
    places.length ? groups.filter(g => g.places.length).map(g => el('div', { class: 'tv-group' },
      el('h3', { class: 'k tv-group-h' }, el('i', { class: `tv-dot is-${g.status}`, 'aria-hidden': 'true' }), t(words[g.status]), ` · ${g.places.length}`),
      el('ul', { class: 'tv-rows' }, g.places.map(p => el('li', {}, row(p))))))
      : el('span', { class: 'todo-note' }, t(words.none)),
    el('p', { class: 'k tv-credit' }, t(words.credit)));

  main.replaceChildren(stage(4, { id: 'travel', plain: true, children: [el('div', { class: 'grid grid-auto tv', style: 'padding-top:24px' }, intro, mapTile, listTile)] }));
  renderCard();
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  reveal(document);
  globe?.resize();
}

/** One place in the list: a button that opens it on the globe. */
function row(p) {
  const when = p.status === 'visited' ? p.period(site.lang) : null;
  return el('button', { class: 'li tv-row', type: 'button', 'data-place': p.id, 'aria-pressed': String(selected?.id === p.id), onclick: e => select(p, { from: e.currentTarget }) },
    el('i', { class: `tv-dot is-${p.status}`, 'aria-hidden': 'true' }),
    el('span', { class: 'grow' }, el('b', {}, t(p.title)), el('span', { class: 'p' }, placeLine(p), p.city ? '' : ` · ${t(words.countryOnly)}`)),
    el('span', { class: 'tv-row-tags' }, p.sample && el('span', { class: 'badge' }, t(words.sample)), el('span', { class: 'sr-only' }, t(words[p.status])), when && el('span', { class: 'k mono' }, when)));
}

/** The side card: the open place, or a line saying how to open one. */
function renderCard() {
  const card = document.getElementById('tv-card');
  if (!card) return;
  for (const b of document.querySelectorAll('.tv-row')) b.setAttribute('aria-pressed', String(b.dataset.place === selected?.id));
  const p = selected;
  if (!p) { card.replaceChildren(el('div', { class: 'tv-card-empty' }, el('span', { class: 'tv-compass', 'aria-hidden': 'true' }), el('p', { class: 'p' }, t(globe ? words.pick : words.pickList)))); card.classList.remove('is-open'); return; }
  card.classList.add('is-open');
  const when = p.period(site.lang);
  const text = (label, value) => el('section', { class: 'tv-sec' }, el('h3', { class: 'k' }, t(label)),
    isTodoText(value) ? el('span', { class: 'todo-note' }, t(words.todo)) : t(value).split(/\n{2,}/).map(para => el('p', { class: 'p' }, para)),
    value?.enMissing && site.lang === 'en' ? badge(site, 'zhOnly', 'soft') : null);
  const refs = [
    ...p.refs.posts.map(id => site.post(id)).filter(x => x && !x.planned).map(x => el('a', { class: 'pill pill-line pill-sm', href: postHref(x) }, t(x.title))),
    ...p.refs.projects.map(s => site.projects.find(x => x.slug === s)).filter(Boolean).map(x => el('a', { class: 'pill pill-line pill-sm', ...linkAttrs(site, x) }, t(x.title)))];
  card.replaceChildren(...[
    el('div', { class: 'tv-card-top' },
      el('span', { class: `tv-status is-${p.status}` }, el('i', { class: `tv-dot is-${p.status}`, 'aria-hidden': 'true' }), t(words[p.status])),
      p.sample && el('span', { class: 'badge' }, t(words.sample)),
      el('button', { class: 'tv-close', type: 'button', 'aria-label': t(words.close), title: t(words.close), onclick: () => select(null) }, '×')),
    el('h2', { class: 'tv-card-h', id: 'tv-card-h', tabindex: '-1' }, t(p.title)),
    el('p', { class: 'k' }, placeLine(p), p.status === 'visited' ? ` · ${when ?? t(words.whenTodo)}` : when ? ` · ${when}` : ''),
    text(words.story, p.story),
    p.reflection || p.status === 'visited' ? text(words.reflection, p.reflection) : null,
    p.photos.length ? el('section', { class: 'tv-sec' }, el('h3', { class: 'k' }, t(words.photos)), el('div', { class: 'job-thumbs' }, p.photos.map(img => photo(p, img)))) : null,
    refs.length ? el('section', { class: 'tv-sec' }, el('h3', { class: 'k' }, t(words.related)), el('div', { class: 'tags' }, refs)) : null].filter(Boolean));
}
/** A photo: a small thumbnail that opens the full image in the shared viewer (the same as the About page's certificates). */
function photo(p, img) {
  const link = previewMedia(site, { slug: img.slug, title: img.alt, url: img.src, cover: img.src, preview: null, open: 'embed', external: false });
  link.setAttribute('aria-label', `${t(img.alt)}：${t(words.viewImage)}`);
  return el('figure', { class: 'job-thumb' }, link, img.caption && el('figcaption', { class: 'k' }, t(img.caption)));
}

site.onLang(render);
onTheme(() => globe?.repaint());
addEventListener('keydown', e => { if (e.key === 'Escape' && selected && !document.querySelector('dialog[open]')) select(null); });
{
  const first = byId.get(new URLSearchParams(location.search).get('place') ?? '');
  if (first) select(first, { focus: false });
}

/* ================= the globe itself ================= */

/** Builds the globe, or returns null when WebGL2 or the shapes are missing (the page then shows the list only). */
function createGlobe() {
  if (!travel.countries.length) return null;
  const canvas = el('canvas', { class: 'tv-canvas', tabindex: '0', role: 'img' });
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: true, alpha: true });
  if (!gl) return null;
  const program = buildProgram(gl);
  if (!program) return null;

  const pinLayer = el('div', { class: 'tv-pins' });
  const zoomIn = el('button', { class: 'tv-tool', type: 'button', onclick: () => zoomBy(1.4) }, '+');
  const zoomOut = el('button', { class: 'tv-tool', type: 'button', onclick: () => zoomBy(1 / 1.4) }, '−');
  const resetBtn = el('button', { class: 'tv-tool', type: 'button', onclick: () => { select(null); fly({ lat: 20, lon: view.lon, zoom: 1 }); } }, '⟲');
  const root = el('div', { class: 'tv-globe' }, canvas, pinLayer, el('div', { class: 'tv-tools' }, zoomIn, zoomOut, resetBtn));

  // state: the point in the middle (lat, lon), the zoom, the motion
  const view = { lat: 20, lon: 100, zoom: 1 };
  let spin = !reducedMotion(), vel = { lat: 0, lon: 0 }, flight = null, drag = null, pinch = null;
  let size = { w: 0, h: 0, dpr: 1 }, raf = 0, onScreen = true, last = 0, marked = null, pinNodes = [];
  const MAX_ZOOM = 6;
  const clampLat = v => Math.max(-80, Math.min(80, v));
  const radius = () => Math.min(size.w, size.h) * 0.44 * view.zoom;   // CSS px

  // GL: one triangle pair over the canvas, a texture with the painted map
  const loc = name => gl.getUniformLocation(program, name);
  const U = { res: loc('u_res'), r: loc('u_r'), m: loc('u_m'), tex: loc('u_tex'), glow: loc('u_glow'), light: loc('u_light') };
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  let colors = null;

  /** Paint the map texture in the current theme's colours (on start and when the theme changes). */
  function repaint() {
    colors = palette(root);
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const W = Math.min(max, matchMedia('(max-width: 600px)').matches ? 2048 : 4096), H = W / 2;
    const map = paintMap(W, H, colors);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, map);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // the map is stretched sideways toward the poles; anisotropic filtering keeps the far north and south sharp instead of smeared
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    request();
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    size = { w: box.width, h: box.height, dpr };
    canvas.width = Math.round(box.width * dpr);
    canvas.height = Math.round(box.height * dpr);
    request();
  }

  function draw() {
    if (!colors) repaint();
    const m = viewMatrix(view.lat, view.lon);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(U.tex, 0);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform1f(U.r, radius() * size.dpr);
    gl.uniformMatrix3fv(U.m, false, m);   // GLSL reads the array as columns, so the rows of m become columns: the shader gets mᵀ, view → world
    gl.uniform4f(U.glow, ...colors.glow);
    gl.uniform1f(U.light, colors.light);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    placePins(m);
  }

  function placePins(m) {
    const r = radius(), cx = size.w / 2, cy = size.h / 2;
    for (const { node, pin } of pinNodes) {
      const q = project(m, pin.lat, pin.lon);
      const x = cx + q.x * r, y = cy - q.y * r;
      const show = q.z > 0.05 && x > -20 && y > -20 && x < size.w + 20 && y < size.h + 20;
      node.hidden = !show;
      if (show) { node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; node.style.opacity = String(Math.min(1, q.z * 5)); }
    }
  }

  // motion: one loop that runs only while something moves and the globe can be seen
  const moving = () => drag || pinch || flight || spin || Math.abs(vel.lat) + Math.abs(vel.lon) > 0.5;
  function request() { if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    if (flight) {
      const k = Math.min(1, (now - flight.t0) / flight.ms), e = k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      view.lat = flight.from.lat + (flight.to.lat - flight.from.lat) * e;
      view.lon = flight.from.lon + flight.dLon * e;
      view.zoom = flight.from.zoom * (flight.to.zoom / flight.from.zoom) ** e;
      if (k >= 1) flight = null;
    } else if (!drag && !pinch) {
      if (spin) view.lon += 4 * dt;
      view.lon += vel.lon * dt; view.lat = clampLat(view.lat + vel.lat * dt);
      const decay = Math.exp(-dt * 3.2);
      vel.lon *= decay; vel.lat *= decay;
    }
    view.lon = ((view.lon + 540) % 360) - 180;
    draw();
    if (moving()) request(); else last = 0;
  }
  const stopAuto = () => { spin = false; flight = null; };
  function fly(to) {
    if (!to) return;
    stopAuto(); vel = { lat: 0, lon: 0 };
    const goal = { lat: clampLat(to.lat), lon: to.lon, zoom: Math.max(1, Math.min(MAX_ZOOM, to.zoom ?? view.zoom)) };
    if (reducedMotion()) { Object.assign(view, goal); request(); return; }
    flight = { from: { ...view }, to: goal, dLon: lonDelta(view.lon, goal.lon), t0: performance.now(), ms: 1100 };
    request();
  }
  function zoomBy(f) { stopAuto(); view.zoom = Math.max(1, Math.min(MAX_ZOOM, view.zoom * f)); request(); }

  // pointer: drag to turn (inertia on release), a short tap picks the place under it
  const degPerPx = () => 180 / Math.PI / radius();
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || pinch) return;
    stopAuto(); vel = { lat: 0, lon: 0 };
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), t0: performance.now(), moved: 0 };
    canvas.setPointerCapture?.(e.pointerId);
    root.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) { if (e.pointerType === 'mouse' && !drag) hover(e); return; }
    if (pinch) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now(), k = degPerPx();
    view.lon -= dx * k; view.lat = clampLat(view.lat + dy * k);
    const dt = Math.max(1, now - drag.t) / 1000;
    vel = { lon: vel.lon * 0.5 + (-dx * k / dt) * 0.5, lat: vel.lat * 0.5 + (dy * k / dt) * 0.5 };
    drag.x = e.clientX; drag.y = e.clientY; drag.t = now; drag.moved += Math.abs(dx) + Math.abs(dy);
    request();
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = drag.moved < 6 && performance.now() - drag.t0 < 600 && e.type === 'pointerup';
    if (tap || reducedMotion() || performance.now() - drag.t > 140) vel = { lat: 0, lon: 0 };   // held still before letting go: no throw
    drag = null;
    root.classList.remove('is-dragging');
    if (tap) pickAt(e.clientX, e.clientY);
    request();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018))); }, { passive: false });
  // two fingers: pinch to zoom (touch events, so the page does not zoom instead)
  const span = ts => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  canvas.addEventListener('touchstart', e => { if (e.touches.length === 2) { e.preventDefault(); stopAuto(); drag = null; pinch = { d: span(e.touches), z: view.zoom }; } }, { passive: false });
  canvas.addEventListener('touchmove', e => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    view.zoom = Math.max(1, Math.min(MAX_ZOOM, pinch.z * span(e.touches) / pinch.d));
    request();
  }, { passive: false });
  canvas.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });
  canvas.addEventListener('keydown', e => {
    const step = 12 / view.zoom;
    const keys = { ArrowLeft: () => { view.lon -= step; }, ArrowRight: () => { view.lon += step; }, ArrowUp: () => { view.lat = clampLat(view.lat + step); },
      ArrowDown: () => { view.lat = clampLat(view.lat - step); }, '+': () => zoomBy(1.25), '=': () => zoomBy(1.25), '-': () => zoomBy(0.8), Home: () => resetBtn.click() };
    if (!keys[e.key]) return;
    e.preventDefault(); stopAuto(); keys[e.key](); request();
  });

  /** The place under a point on the screen: the nearest pin within reach, else a place in the country there. */
  function placeAt(clientX, clientY) {
    const box = canvas.getBoundingClientRect(), r = radius();
    const x = (clientX - box.left - size.w / 2) / r, y = -(clientY - box.top - size.h / 2) / r;
    const hit = unproject(viewMatrix(view.lat, view.lon), x, y);
    if (!hit) return null;
    const code = countryAt(travel.countries, hit.lat, hit.lon, new Set(statusOf.keys()));
    if (!code) return null;
    const here = places.filter(p => p.country === code);
    const near = p => p.lat == null ? Infinity : Math.hypot(p.lat - hit.lat, lonDelta(hit.lon, p.lon) * Math.cos(hit.lat * Math.PI / 180));
    return here.sort((a, b) => near(a) - near(b))[0] ?? null;
  }
  function pickAt(clientX, clientY) { const p = placeAt(clientX, clientY); if (p) select(p, { from: canvas }); }
  let hoverAt = 0;
  function hover(e) {
    if (e.timeStamp - hoverAt < 60) return;
    hoverAt = e.timeStamp;
    root.classList.toggle('is-over-place', Boolean(placeAt(e.clientX, e.clientY)));
  }

  // only draw while it can be seen
  new IntersectionObserver(es => { onScreen = es.some(x => x.isIntersecting); if (onScreen) request(); }).observe(root);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = 0; request(); } });
  new ResizeObserver(resize).observe(root);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', e => { if (e.matches) { spin = false; vel = { lat: 0, lon: 0 }; } });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; root.classList.add('is-lost'); });

  return {
    root, resize, repaint,
    flyTo: fly,
    mark(id) { marked = id; for (const { node, pin } of pinNodes) node.classList.toggle('is-on', pin.id === id); },
    label(text, tools) {
      canvas.setAttribute('aria-label', text);
      for (const [b, k] of [[zoomIn, 'in'], [zoomOut, 'out'], [resetBtn, 'reset']]) { b.setAttribute('aria-label', tools[k]); b.title = tools[k]; }
    },
    pins(list, onPick) {
      pinNodes = list.map(pin => ({ pin, node: el('button', { class: `tv-pin is-${pin.status}${pin.id === marked ? ' is-on' : ''}`, type: 'button', 'aria-label': pin.label, hidden: true,
        onclick: () => onPick(pin) }, el('span', { class: 'tv-pin-label', 'aria-hidden': 'true' }, pin.short)) }));
      pinLayer.replaceChildren(...pinNodes.map(x => x.node));
      request();
    },
  };
}

/* ---------- colours: read from the skin's colour variables, mixed here so every skin and both themes work ---------- */
function palette(root) {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const style = getComputedStyle(root);
  const rgb = name => {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#808080';
    probe.fillStyle = style.getPropertyValue(name).trim() || '#808080';
    probe.fillRect(0, 0, 1, 1);
    return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  };
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const css = c => `rgb(${c.join(' ')})`;
  const light = document.documentElement.dataset.theme === 'light';
  const tile = rgb('--tile'), ink = rgb('--ink'), bg = rgb('--bg'), acc = rgb('--tv-visited'), wish = rgb('--tv-wish');
  const land = mix(tile, ink, light ? 0.13 : 0.15);
  const ocean = mix(light ? tile : bg, acc, light ? 0.13 : 0.16);
  return {
    light: light ? 1 : 0,
    ocean: css(ocean), grid: css(mix(ocean, ink, light ? 0.08 : 0.1)), land: css(land), border: css(mix(land, ink, light ? 0.3 : 0.32)),
    visited: css(mix(land, acc, 0.85)), visitedLine: css(mix(acc, ink, light ? 0.35 : 0.1)),
    wish: css(mix(land, wish, light ? 0.28 : 0.3)), wishStripe: css(mix(land, wish, 0.9)), wishLine: css(mix(wish, ink, light ? 0.3 : 0.1)),
    glow: [...acc.map(v => v / 255), light ? 0.22 : 0.35],
  };
}

/** The equirectangular map: ocean, a 30° graticule, land, borders; wish countries striped, visited ones filled. */
function paintMap(W, H, c) {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const X = lon => (lon + 180) / 360 * W, Y = lat => (90 - lat) / 180 * H;
  g.fillStyle = c.ocean; g.fillRect(0, 0, W, H);
  g.strokeStyle = c.grid; g.lineWidth = W / 2048;
  g.beginPath();
  for (let lon = -180; lon <= 180; lon += 30) { g.moveTo(X(lon), 0); g.lineTo(X(lon), H); }
  for (let lat = -60; lat <= 60; lat += 30) { g.moveTo(0, Y(lat)); g.lineTo(W, Y(lat)); }
  g.stroke();
  // a ring unwrapped past ±180° (core/travel.js decodeGeo) is drawn again one turn over, so both edges of the map have it
  const path = country => {
    const p = new Path2D(), [w, , e] = country.box;
    for (const shift of [0, e > 180 ? -360 : null, w < -180 ? 360 : null]) {
      if (shift === null) continue;
      for (const r of country.rings) { p.moveTo(X(r[0] + shift), Y(r[1])); for (let i = 2; i < r.length; i += 2) p.lineTo(X(r[i] + shift), Y(r[i + 1])); p.closePath(); }
    }
    return p;
  };
  const stripes = (() => {
    const s = Math.round(W / 512) * 4 || 8, tile = document.createElement('canvas');
    tile.width = tile.height = s;
    const k = tile.getContext('2d');
    k.fillStyle = c.wish; k.fillRect(0, 0, s, s);
    k.strokeStyle = c.wishStripe; k.lineWidth = s * 0.28;
    k.beginPath(); k.moveTo(-s / 2, s / 2); k.lineTo(s / 2, -s / 2); k.moveTo(0, s); k.lineTo(s, 0); k.moveTo(s / 2, s * 1.5); k.lineTo(s * 1.5, s / 2); k.stroke();
    return g.createPattern(tile, 'repeat');
  })();
  const paths = travel.countries.map(country => ({ country, p: path(country), status: country.id ? statusOf.get(country.id) : null }));
  g.lineJoin = 'round';
  for (const { p, status } of paths) { g.fillStyle = status === 'visited' ? c.visited : status === 'wish' ? stripes : c.land; g.fill(p, 'evenodd'); }
  g.strokeStyle = c.border; g.lineWidth = W / 2600;
  for (const { p, status } of paths) if (!status) g.stroke(p);
  for (const { p, status } of paths) if (status) { g.strokeStyle = status === 'visited' ? c.visitedLine : c.wishLine; g.lineWidth = W / 1400; g.stroke(p); }
  return cv;
}

/* ---------- the shader: each pixel inside the disc is a point on the sphere; outside, a thin glow ---------- */
function buildProgram(gl) {
  const vs = `#version 300 es
layout(location = 0) in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;
  const fs = `#version 300 es
precision highp float;
uniform vec2 u_res;      // canvas size in device pixels
uniform float u_r;       // globe radius in device pixels
uniform mat3 u_m;        // view -> world
uniform sampler2D u_tex; // equirectangular map
uniform vec4 u_glow;     // rim colour and strength
uniform float u_light;   // 1 in the light theme
out vec4 o;
const float PI = 3.14159265358979;
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_r;
  float d = length(p);
  float aa = 1.5 / u_r;
  float halo = u_glow.a * pow(clamp(1.0 - (d - 1.0) / 0.07, 0.0, 1.0), 2.0) * step(1.0, d);
  if (d > 1.0 + aa) { o = vec4(u_glow.rgb * halo, halo); return; }
  vec3 v = vec3(p, sqrt(max(0.0, 1.0 - d * d)));
  vec3 w = u_m * v;
  float lat = asin(clamp(w.y, -1.0, 1.0));
  float lon = atan(w.x, w.z);
  vec2 uv = vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  if (abs(dx.x) > 0.5) dx.x -= sign(dx.x);
  if (abs(dy.x) > 0.5) dy.x -= sign(dy.x);
  vec3 c = textureGrad(u_tex, uv, dx, dy).rgb;
  float shade = mix(mix(0.74, 0.86, u_light), 1.0, pow(v.z, 0.6));
  vec3 col = c * shade + u_glow.rgb * pow(1.0 - v.z, 3.0) * 0.18;
  float a = clamp((1.0 - d) / aa + 0.5, 0.0, 1.0);
  o = vec4(col * a + u_glow.rgb * halo * (1.0 - a), a + halo * (1.0 - a));
}`;
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } return s; };
  const v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, v); gl.attachShader(prog, f);
  gl.bindAttribLocation(prog, 0, 'a_pos');
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(prog)); return null; }
  return prog;
}
