// Dusk to dawn — shared view code. Content and behaviour come from core/site.js; this file only draws.
//
// Where a project's building stands (the shared rule for growing designs, core/README.md「會長大的設計」):
//   A project's fixed place = its index among projects of the SAME CATEGORY in data/lab-projects.json order
//   (studio and the importer append new projects at the end, so that index never changes).
//   BUILDING_SITES[category] is that category's ordered list of sites on the ridges: project n of a category takes site n,
//   and a building that already stands never moves when a new project arrives. The building's shape (cabin, tower, ferry,
//   tent, lighthouse) still comes from the slug (placeFor); the site only says where it stands.
//   When a category has more projects than sites, the extra ones are still built, spread along the middle of the front
//   ridge (behind the cards), and one console.info says so; adding sites or redrawing the village is the owner's call then.
//   A site: x is a fraction of the sky's width; ridge 4 is the front ridge (full size), ridge 3 the one behind (smaller,
//   its foot often hidden by the front ridge). Products and tools stand in front (left / right margin beside the cards),
//   libraries and play pieces on the ridge behind. Occupied today (2026-12): product 2 of 3, tool 4 of 5, library 4 of 5, play 1 of 3.
import { el, linkAttrs, renderBlocks, reducedMotion, openProject } from '../../core/site.js';

const BUILDING_SITES = {
  product: [{ x: .05, ridge: 4 }, { x: .125, ridge: 4 }, { x: .2, ridge: 4 }],
  tool:    [{ x: .95, ridge: 4 }, { x: .875, ridge: 4 }, { x: .8, ridge: 4 }, { x: .725, ridge: 4 }, { x: .65, ridge: 4 }],
  library: [{ x: .03, ridge: 3 }, { x: .09, ridge: 3 }, { x: .15, ridge: 3 }, { x: .21, ridge: 3 }, { x: .27, ridge: 3 }],
  play:    [{ x: .97, ridge: 3 }, { x: .91, ridge: 3 }, { x: .85, ridge: 3 }],
};
/** The n-th project past the end of its category's site list: along the middle of the front ridge, spread by the golden angle. */
const overflowSite = n => ({ x: .32 + ((n * .618) % 1) * .36, ridge: 4 });

/* ---------- which projects the visitor has opened (so the gallery can build their houses again on the next visit) ----------
   One small localStorage key: { o: slugs opened, s: slugs whose house the gallery has already shown standing }.
   Opening a project adds it to `o` and takes it out of `s`; a gallery visit builds `o` minus `s` with the effect, the rest settled. */
const BUILT_KEY = 'dusk.built', BUILT_MAX = 40;
function builtMemory() {
  try { const m = JSON.parse(localStorage.getItem(BUILT_KEY)); if (m && Array.isArray(m.o) && Array.isArray(m.s)) return m; } catch { /* no storage or bad data: start empty */ }
  return { o: [], s: [] };
}
function saveBuilt(m) { try { localStorage.setItem(BUILT_KEY, JSON.stringify(m)); } catch { /* not allowed to store: the effect just will not replay */ } }
function rememberOpened(slug) {
  const m = builtMemory();
  m.o = [...m.o.filter(s => s !== slug), slug].slice(-BUILT_MAX);
  m.s = m.s.filter(s => s !== slug);
  saveBuilt(m);
}
/**
 * Build the houses of the projects opened before: the ones opened since the gallery last showed them play the build effect
 * (scaffold, house rises, windows light), the others simply stand. Returns how many were built with the effect.
 */
export function rebuildRemembered(site, scene) {
  const m = builtMemory(), bySlug = new Map(site.projects.map(p => [p.slug, p]));
  const fresh = m.o.filter(s => !m.s.includes(s) && bySlug.has(s));
  scene.landmarks(m.o.filter(s => bySlug.has(s)).map(slug => ({ project: bySlug.get(slug), mode: fresh.includes(slug) ? 'build' : 'settled' })));
  if (fresh.length) { m.s = m.o.slice(); saveBuilt(m); }
  return fresh.length;
}

export const copy = {
  theme: { zh: '黃昏到黎明', en: 'Dusk to dawn' },
  walk: { zh: '一趟越過山脊的夜行', en: 'one night walk over the ridge' },
  scrollHint: { zh: '往下走', en: 'Walk on' },
  hour: {
    dusk: { zh: '黃昏', en: 'Dusk' }, evening: { zh: '入夜', en: 'Nightfall' }, night: { zh: '深夜', en: 'Deep night' },
    deepest: { zh: '夜最深', en: 'The deepest hour' }, before: { zh: '天將亮', en: 'Before dawn' }, dawn: { zh: '黎明', en: 'Dawn' },
  },
  aboutHead: { zh: '上路', en: 'Setting out' },
  lightLanterns: { zh: '順手把路上的燈點亮', en: 'Light the lanterns along the way' },
  lanternN: { zh: '點亮第 {n} 盞燈', en: 'Light lantern {n}' },
  lit: { zh: '{n} / {total} 盞亮了', en: '{n} of {total} lit' },
  allLit: { zh: '整條路都亮了。', en: 'The whole path is lit.' },
  worksHead: { zh: '路上亮著燈的地方', en: 'Lit places along the way' },
  shootingStar: { zh: '叫一顆流星', en: 'Call a shooting star' },
  starCame: { zh: '流星來了', en: 'A star fell' },
  dawnHead: { zh: '天亮了', en: 'First light' },
  dawnText: { zh: '走到這裡，所有作品都看得見了。', en: 'From here you can see every project in the first light.' },
  projects: { zh: '件作品', en: 'projects' },
  galleryLede: { zh: '天亮以後回頭看，一路上經過的每個地方。', en: 'Looking back at dawn over every place the path went past.' },
  journeyLede: { zh: '這條路線圖上，有些路段還沒標上去。', en: 'A trail map, with a few sections still to be marked.' },
  mapStart: { zh: '起點 · 黃昏', en: 'Start · dusk' },
  mapEnd: { zh: '終點 · 黎明', en: 'End · dawn' },
  unmarked: { zh: '這段路還沒標上。', en: 'This stretch is not marked yet.' },
  focusLede: { zh: '夜最深的時候，只點一盞燈，一次看一件作品。', en: 'At the deepest hour, one lamp, one project at a time.' },
  category: { zh: '類別', en: 'Category' }, added: { zh: '加入日期', en: 'Added' }, kind: { zh: '形式', en: 'Form' }, where: { zh: '在哪裡', en: 'Where' },
  external: { zh: '外部連結', en: 'External' }, hosted: { zh: '在這個網站上', en: 'Hosted here' },
  story: { zh: '案例說明', en: 'Case notes' },
  problem: { zh: '問題', en: 'The problem' }, approach: { zh: '做法', en: 'The approach' }, result: { zh: '結果', en: 'What came of it' },
  waypoint: { zh: '路上的一站', en: 'A waypoint' },
  types: { hosted: { zh: '網頁作品', en: 'Web app' }, repo: { zh: '程式庫', en: 'Repository' }, game: { zh: '小遊戲', en: 'Game' } },
  notFound: { zh: '這條路上沒有這個地方。', en: 'There is no such place on this path.' },
  backHome: { zh: '回到黃昏的起點', en: 'Back to the start at dusk' },
  sceneAlt: { zh: '夜色中的山脊剪影，一位提著燈的旅人沿著山徑前進；畫面隨著頁面捲動，從黃昏走到黎明。', en: 'Layered mountain ridges at night with a small walker carrying a lantern along the path; as the page scrolls, the sky moves from dusk through night to dawn.' },
  tagsLabel: { zh: '標籤', en: 'Tags' }, allTags: { zh: '所有標籤', en: 'All tags' },
  noCover: { zh: '夜裡的一處亮光：', en: 'A lit place in the night: ' },
  magnify: { zh: '把照片放大看', en: 'Magnify the portrait' },
  opening: { zh: '正在走過去', en: 'Walking over' },
  link: { zh: '相關連結', en: 'Related link' },
  mapLabel: { zh: '路線圖：指著一站可以放大看，點一下走過去。', en: 'Trail map: point at a stop to enlarge it, click to walk there.' },
  walkThere: { zh: '走過去看', en: 'Walk there' },
  stop: { zh: '第 {n} 站', en: 'Stop {n}' },
  reached: { zh: '走到第 {n} 站：{title}', en: 'Reached stop {n}: {title}' },
  lightThis: { zh: '把這盞燈點亮，看這件作品', en: 'Light this lamp and look at this project' },
  lampHint: { zh: '燈可以點。', en: 'The lamps can be clicked.' },
};

/* ---------- colours by hour ---------- */
const keys = [
  { p: 0,   top: '#121a3a', mid: '#353a62', hor: '#d9824a', ground: '#0a0c18', star: .2, sun: 0, moon: .9 },
  { p: .3,  top: '#0a0d20', mid: '#192242', hor: '#3e3658', ground: '#06070e', star: .85, sun: 0, moon: 1 },
  { p: .6,  top: '#04060e', mid: '#0a1028', hor: '#141c3c', ground: '#030408', star: 1, sun: 0, moon: 1 },
  { p: .85, top: '#0f1731', mid: '#2a385c', hor: '#7a5e5e', ground: '#06080f', star: .5, sun: .2, moon: .5 },
  { p: 1,   top: '#1a2846', mid: '#3f5376', hor: '#e3a64c', ground: '#0b0e18', star: .05, sun: 1, moon: 0 },
];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
export function palette(p) {
  p = Math.max(0, Math.min(1, p));
  let a = keys[0], b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) if (p >= keys[i].p && p <= keys[i + 1].p) { a = keys[i]; b = keys[i + 1]; }
  const t = a === b ? 0 : (p - a.p) / (b.p - a.p);
  const num = k => a[k] + (b[k] - a[k]) * t;
  const out = { top: mix(a.top, b.top, t), mid: mix(a.mid, b.mid, t), hor: mix(a.hor, b.hor, t), ground: mix(a.ground, b.ground, t), star: num('star'), sun: num('sun'), moon: num('moon') };
  out.ridges = [.62, .46, .3, .15, 0].map((k, i) => mix(mix(out.ground, out.mid, k), out.hor, i === 0 ? .14 : i === 1 ? .06 : 0));
  return out;
}
export function hourOf(p) {
  if (p < .12) return 'dusk'; if (p < .35) return 'evening'; if (p < .55) return 'night'; if (p < .72) return 'deepest'; if (p < .9) return 'before'; return 'dawn';
}
export function clockOf(p) {
  const minutes = Math.round((18 * 60 + p * 12 * 60) / 10) * 10;
  const h = Math.floor(minutes / 60) % 24, m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export function applyHour(p) {
  const c = palette(p), s = document.documentElement.style;
  s.setProperty('--sky-top', c.top); s.setProperty('--sky-mid', c.mid); s.setProperty('--horizon', c.hor); s.setProperty('--ground', c.ground);
  c.ridges.forEach((r, i) => s.setProperty(`--r${i}`, r));
  s.setProperty('--star', c.star); s.setProperty('--sun', c.sun); s.setProperty('--moon', c.moon);
}

/* ---------- the landscape ---------- */
const ridgeSpec = [
  { base: 450, a: [95, 40, 12], f: [.0028, .0071, .021], ph: [0.4, 2.1, 1.0] },
  { base: 530, a: [80, 36, 10], f: [.0034, .0088, .025], ph: [2.2, 0.7, 3.1] },
  { base: 610, a: [62, 30, 9],  f: [.0041, .0105, .03],  ph: [4.0, 1.9, 0.2] },
  { base: 690, a: [48, 24, 7],  f: [.0052, .013, .036],  ph: [1.1, 3.3, 2.5] },
  { base: 775, a: [34, 16, 5],  f: [.0063, .016, .044],  ph: [3.6, 0.3, 1.7] },
];
const ridgeY = (i, x) => { const r = ridgeSpec[i]; return r.base - r.a.reduce((s, a, k) => s + a * Math.sin(x * r.f[k] + r.ph[k]), 0); };
const rand = seed => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/** The small walker with a lantern (feet at 0,0; lantern at 17,-14). Shared by the landscape and the journey map. */
export const WALKER = `<g fill="#05060b"><circle cx="0" cy="-36" r="6"/><path d="M-7 -29 L7 -29 L10 -4 L4 -4 L2 2 L-2 2 L-4 -4 L-10 -4 Z"/><path d="M5 -24 L16 -18" stroke="#05060b" stroke-width="2.6" stroke-linecap="round"/></g>
    <g transform="translate(17,-14)"><line x1="0" y1="-5" x2="0" y2="-2" stroke="#05060b" stroke-width="1.5"/><rect x="-4" y="-2" width="8" height="10" rx="1.5" fill="#1a1510"/><rect x="-2.5" y="0" width="5" height="6" rx="1" fill="#ffd98a"/></g>`;

export function mountScene(site, { progress = 0, walker = .2 } = {}) {
  const H = 900;
  const scene = el('div', { class: 'scene', 'aria-hidden': 'true' });
  const desc = el('p', { class: 'sr-only' }, site.t(copy.sceneAlt));
  site.onLang(() => { desc.textContent = site.t(copy.sceneAlt); });
  scene.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" preserveAspectRatio="none" focusable="false">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style="stop-color:var(--sky-top)"/><stop offset=".5" style="stop-color:var(--sky-mid)"/><stop offset=".82" style="stop-color:var(--horizon)"/>
      </linearGradient>
      <radialGradient id="glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset=".45" stop-color="#f2a94a" stop-opacity=".18"/><stop offset="1" stop-color="#f2a94a" stop-opacity="0"/></radialGradient>
      <radialGradient id="moonglow"><stop offset="0" stop-color="#f1e6cf" stop-opacity=".16"/><stop offset="1" stop-color="#f1e6cf" stop-opacity="0"/></radialGradient>
      <radialGradient id="sunglow"><stop offset="0" stop-color="#ffe3a3" stop-opacity=".9"/><stop offset=".5" stop-color="#f0b452" stop-opacity=".35"/><stop offset="1" stop-color="#f0b452" stop-opacity="0"/></radialGradient>
      <linearGradient id="streakg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff6dc"/><stop offset=".35" stop-color="#fff6dc" stop-opacity=".55"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></linearGradient>
      <radialGradient id="streakhead"><stop offset="0" stop-color="#fffaf0"/><stop offset=".35" stop-color="#fff0c8" stop-opacity=".7"/><stop offset="1" stop-color="#fff0c8" stop-opacity="0"/></radialGradient>
    </defs>
    <rect class="sky" width="100%" height="100%" fill="url(#sky)"/>
    <g class="stars"></g>
    <g class="moon"><circle r="120" fill="url(#moonglow)"/><circle r="34" fill="#f1e6cf" opacity=".95"/><circle r="5" cx="-9" cy="-8" fill="#ddd0b4" opacity=".6"/><circle r="3" cx="10" cy="6" fill="#ddd0b4" opacity=".5"/><circle r="4" cx="4" cy="-14" fill="#ddd0b4" opacity=".4"/></g>
    <g class="sun"><ellipse rx="560" ry="130" fill="url(#sunglow)"/></g>
    <g class="streak"><g class="streak-body"><line x1="0" y1="0" x2="340" y2="-190" stroke="url(#streakg)" stroke-width="3" stroke-linecap="round"/><circle r="14" fill="url(#streakhead)"/><circle r="3.2" fill="#fffaf0"/></g></g>
    <g class="ridges"></g>
    <g class="landmarks"></g>
    <g class="lanterns"></g>
    <g class="walker"></g>
  </svg>`;
  scene.append(desc);
  document.body.prepend(scene);
  const svg = scene.querySelector('svg');
  const q = sel => svg.querySelector(sel);
  const ridgesG = q('.ridges'), starsG = q('.stars'), lanternsG = q('.lanterns'), landmarksG = q('.landmarks'), walkerG = q('.walker'), moon = q('.moon'), sun = q('.sun'), streak = q('.streak'), streakBody = q('.streak-body');
  // buildings on the ridge behind the front one: drawn between those two ridge layers, so the front ridge hides their feet
  const landmarksBackG = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  landmarksBackG.setAttribute('class', 'landmarks landmarks-back');

  // stars: fixed seed so the sky is the same every visit
  const rnd = rand(7);
  for (let i = 0; i < 140; i++) {
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    const x = rnd(), y = rnd() ** 1.6 * .62, r = .6 + rnd() * 1.4;
    star.setAttribute('cx', (x * 100).toFixed(2) + '%'); star.setAttribute('cy', (y * H).toFixed(1)); star.setAttribute('r', r.toFixed(2));
    star.setAttribute('fill', '#f6efe0'); if (i % 5 === 0) { star.classList.add('twinkle'); star.style.animationDelay = `${(rnd() * 3).toFixed(2)}s`; }
    starsG.append(star);
  }
  // the walker, drawn once, moved on scroll
  walkerG.innerHTML = `<circle class="lantern-light" cx="17" cy="-14" r="110" fill="url(#glow)"/>${WALKER}`;

  let W = 1440, lanternXs = [];
  // walker: null follows the hour (the long walk home); a number is a fixed place on the path that walkTo() can move
  // landmarks: one per opened project, { slug, kind, site, mode }; mode is grow (opened just now) / build (return visit) / settled
  const state = { p: progress, lit: new Set(), walker, landmarks: [] };
  let overflowNoted = false;

  function build() {
    W = Math.max(380, Math.round(innerWidth / Math.max(innerHeight, 320) * H));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    ridgesG.innerHTML = '';
    ridgeSpec.forEach((_, i) => {
      let d = `M-200 ${H + 100} L-200 ${ridgeY(i, -200).toFixed(1)}`;
      for (let x = -180; x <= W + 220; x += 20) d += ` L${x} ${ridgeY(i, x).toFixed(1)}`;
      d += ` L${W + 220} ${H + 100} Z`;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d); path.setAttribute('class', `layer layer-${i}`); path.style.fill = `var(--r${i})`;
      if (i === 4) ridgesG.append(landmarksBackG);
      ridgesG.append(path);
    });
    // the path, a faint line just above the front ridge
    let d = '';
    for (let x = -180; x <= W + 220; x += 20) d += `${d ? 'L' : 'M'}${x} ${(ridgeY(4, x) + 3).toFixed(1)} `;
    const trail = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    trail.setAttribute('d', d); trail.setAttribute('fill', 'none'); trail.setAttribute('stroke', 'rgba(244,234,217,.14)'); trail.setAttribute('stroke-width', '1.5'); trail.setAttribute('stroke-dasharray', '2 9');
    ridgesG.append(trail);
    // lantern posts along the path
    lanternXs = [.14, .3, .48, .66, .84].map(f => f * W);
    lanternsG.innerHTML = lanternXs.map((x, i) => `<g class="lantern${state.lit.has(i) ? ' lit' : ''}" transform="translate(${x.toFixed(1)} ${ridgeY(4, x).toFixed(1)})">
      <circle class="lantern-glow" cy="-34" r="70" fill="url(#glow)"/><line x1="0" y1="0" x2="0" y2="-30" stroke="#05060b" stroke-width="2.5"/>
      <rect class="glass" x="-4" y="-40" width="8" height="11" rx="1.5"/><path d="M-6 -40 L6 -40 L0 -46 Z" fill="#05060b"/></g>`).join('');
    sun.setAttribute('transform', `translate(${(W * .7).toFixed(0)} ${(ridgeY(0, W * .7) + 20).toFixed(0)})`);
    drawLandmarks();
    update();
  }
  function update() {
    const p = state.p, para = reducedMotion() ? 0 : 1;
    const shift = i => `translate(${(-p * (4 - i) * 38 * para).toFixed(1)}px, ${(p * (i - 2) * 16 * para).toFixed(1)}px)`;
    ridgesG.querySelectorAll('.layer').forEach((layer, i) => { layer.style.transform = shift(i); });
    // the buildings move with the ridge they stand on
    landmarksBackG.style.transform = shift(3); landmarksG.style.transform = shift(4);
    const fixed = typeof state.walker === 'number';
    const wx = 70 + (fixed ? state.walker : p) * (W - 140);
    walkerG.setAttribute('transform', `translate(${wx.toFixed(1)} ${(ridgeY(4, wx) + 3).toFixed(1)}) scale(${state.facing < 0 ? '-1.15 1.15' : '1.15'})`);
    // on the long walk the moon crosses the sky; on a page with a fixed hour it sits in the right margin, in open sky beside the content
    moon.setAttribute('transform', fixed ? `translate(${(W - 72).toFixed(0)} 190) scale(.8)` : `translate(${(W * (.82 - .64 * p)).toFixed(0)} ${(430 - 330 * Math.sin(Math.PI * p)).toFixed(0)})`);
  }
  function setProgress(p) { state.p = p; applyHour(p); update(); }
  function setLantern(i, on) { on ? state.lit.add(i) : state.lit.delete(i); lanternsG.children[i]?.classList.toggle('lit', on); }
  /** Where the lantern posts stand, as fractions of the walker's path (for walkTo). */
  const lanternAt = i => (lanternXs[i] - 70) / (W - 140);
  let walking = 0;
  /** Walk the figure to a place on the path (0–1). Animated for ~.9 s unless motion is reduced; only runs while moving. */
  function walkTo(target) {
    cancelAnimationFrame(walking);
    const from = typeof state.walker === 'number' ? state.walker : state.p;
    if (reducedMotion() || Math.abs(target - from) < .002) { state.walker = target; update(); return; }
    state.facing = target < from ? -1 : 1;
    const t0 = performance.now(), dur = 900;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      state.walker = from + (target - from) * e; update();
      if (k < 1) walking = requestAnimationFrame(step);
    };
    walking = requestAnimationFrame(step);
  }
  /** A shooting star: it streaks down across the sky from a random spot near the top. */
  function shootingStar() {
    const narrow = W < 700;   // a phone sky: start further right and fly a shorter way, so the whole streak is seen
    const x = W * (narrow ? .6 + Math.random() * .35 : .3 + Math.random() * .6), y = 60 + Math.random() * 200;
    streakBody.classList.remove('go'); streakBody.classList.toggle('short', narrow); void streakBody.getBoundingClientRect();
    streak.setAttribute('transform', `translate(${x.toFixed(0)} ${y.toFixed(0)})`); streakBody.classList.add('go');
  }
  /** The site a project's building stands on: site n of its category for the n-th project of that category (see the top of this file). */
  function siteFor(project) {
    const peers = site.projects.filter(p => p.category === project.category);
    const n = peers.findIndex(p => p.slug === project.slug), list = BUILDING_SITES[project.category] ?? [];
    if (n >= 0 && n < list.length) return list[n];
    if (!overflowNoted) { overflowNoted = true; console.info(`dusk: category "${project.category}" has more projects than building sites (${list.length}); the extra ones stand along the middle of the ridge. Add sites to BUILDING_SITES in dusk.js to give them a place.`); }
    return overflowSite(Math.max(0, n - list.length));
  }
  /**
   * A project's building stands on its site and lights up. mode: 'grow' (opened just now: it grows out of the ground),
   * 'build' (a return visit: scaffold, the house rises, windows light one after another), 'settled' (already there, no animation).
   */
  function landmark(project, mode = 'grow') { landmarks([{ project, mode }]); }
  /** Several at once (a return visit), drawn in one pass so each keeps its own animation and its turn in the stagger. */
  function landmarks(entries) {
    for (const { project, mode = 'grow' } of entries) {
      let known = state.landmarks.find(l => l.slug === project.slug);
      if (!known) { known = { slug: project.slug, kind: placeFor(project), site: siteFor(project) }; state.landmarks.push(known); }
      known.mode = reducedMotion() ? 'settled' : mode;
    }
    drawLandmarks();
  }
  function drawLandmarks() {
    const html = { 3: '', 4: '' };
    let building = 0;
    const narrow = W < 700;   // a phone sky: pull the sites in from the edges so no house stands half off-screen
    for (const l of state.landmarks) {
      const x = (narrow ? .12 + l.site.x * .76 : l.site.x) * W, y = ridgeY(l.site.ridge, x) + 2, scale = l.site.ridge === 4 ? 1.25 : 1;
      const art = places[l.kind].replace(/class="win( beacon)?"/g, 'class="win"').replace(/class="halo"/g, 'class="halo" fill="url(#glow)"').replace(/#0d0f1a/g, '#05060b');
      const mode = l.mode ?? 'settled';
      l.mode = 'settled';   // an animation plays once; any later redraw (resize, another building) shows it standing
      const stagger = mode === 'build' ? ` style="--d:${(building++ * .35).toFixed(2)}s"` : '';
      html[l.site.ridge] += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale}) translate(-160 -200)"><g class="landmark-art ${mode}"${stagger}>${mode === 'build' ? SCAFFOLD : ''}<g class="house">${art}</g></g></g>`;
    }
    landmarksG.innerHTML = html[4]; landmarksBackG.innerHTML = html[3];
  }
  addEventListener('resize', build, { passive: true });
  applyHour(progress); build();
  activeScene = { setProgress, setLantern, shootingStar, walkTo, lanternAt, landmark, landmarks, get progress() { return state.p; } };
  return activeScene;
}
let activeScene = null;

/* ---------- scroll drives the hour on long pages ---------- */
export function scrollHour(scene, onChange, { from = 0, to = 1 } = {}) {
  let queued = false;
  const tick = () => {
    queued = false;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const p = from + (to - from) * Math.max(0, Math.min(1, scrollY / max));
    scene.setProgress(p); onChange?.(p);
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(tick); } }, { passive: true });
  addEventListener('resize', tick, { passive: true });
  tick();
}

/* ---------- top bar and clock ---------- */
export function mountChrome(site, { hourLabel } = {}) {
  const here = location.pathname.split('/').pop() || 'index.html';
  const hereId = new URLSearchParams(location.search).get('id');
  const isCurrent = page => {
    const [file, query] = page.file.split('?');
    return file === here && (!query || new URLSearchParams(query).get('id') === hereId);
  };
  const list = el('ul');
  const langBtn = el('button', { class: 'lang', type: 'button', onclick: () => site.toggleLang() });
  const header = el('header', { class: 'topbar' },
    el('a', { class: 'brand', href: 'index.html' }, site.name, el('small', {}, site.t(copy.theme))),
    el('nav', { 'aria-label': 'Site' }, list), langBtn);
  const clockTime = el('b'), clockLabel = el('span');
  const clock = el('div', { class: 'clock', 'aria-hidden': 'true' }, clockTime, clockLabel);
  let currentHour = hourLabel ?? 'dusk';
  site.onLang(() => {
    header.querySelector('.brand small').textContent = site.t(copy.theme);
    langBtn.textContent = site.t('language'); langBtn.setAttribute('lang', site.lang === 'zh' ? 'en' : 'zh-Hant');
    list.replaceChildren(...site.pages.map(page => el('li', {}, el('a', { href: page.file, 'aria-current': isCurrent(page) ? 'page' : null }, site.t(page.label)))));
    clockLabel.textContent = site.t(copy.hour[currentHour]);
  });
  document.body.prepend(header);
  document.body.prepend(el('a', { class: 'skip', href: '#main' }, site.lang === 'zh' ? '跳到內容' : 'Skip to content'));
  document.body.append(clock);
  return { setClock(p) { clockTime.textContent = clockOf(p); const h = hourOf(p); if (h !== currentHour) { currentHour = h; clockLabel.textContent = site.t(copy.hour[h]); } } };
}

/* ---------- lit places: cabin, tower, ferry, tent, lighthouse ---------- */
const places = {
  cabin: `<path d="M110 150 L160 105 L210 150 Z" fill="#0d0f1a"/><rect x="118" y="150" width="84" height="50" fill="#0d0f1a"/><rect x="150" y="172" width="16" height="28" fill="#1a1612"/><rect x="128" y="160" width="14" height="14" class="win"/><rect x="178" y="160" width="14" height="14" class="win"/><rect x="186" y="112" width="8" height="22" fill="#0d0f1a"/><circle cx="135" cy="167" r="40" class="halo"/>`,
  tower: `<path d="M150 200 L158 90 L162 90 L170 200 Z" fill="#0d0f1a"/><path d="M140 200 L160 150 L180 200 Z" fill="#0d0f1a" opacity=".8"/><line x1="146" y1="140" x2="174" y2="140" stroke="#0d0f1a" stroke-width="3"/><line x1="150" y1="115" x2="170" y2="115" stroke="#0d0f1a" stroke-width="3"/><circle cx="160" cy="86" r="5" class="win beacon"/><circle cx="160" cy="86" r="34" class="halo"/>`,
  ferry: `<path d="M100 185 L220 185 L205 200 L115 200 Z" fill="#0d0f1a"/><rect x="125" y="165" width="70" height="20" fill="#0d0f1a"/><rect x="135" y="171" width="9" height="8" class="win"/><rect x="152" y="171" width="9" height="8" class="win"/><rect x="169" y="171" width="9" height="8" class="win"/><rect x="150" y="150" width="8" height="15" fill="#0d0f1a"/><circle cx="160" cy="176" r="46" class="halo"/>`,
  tent: `<path d="M115 200 L160 130 L205 200 Z" fill="#0d0f1a"/><path d="M150 200 L160 150 L170 200 Z" class="win"/><circle cx="160" cy="185" r="38" class="halo"/>`,
  lighthouse: `<path d="M148 200 L152 110 L168 110 L172 200 Z" fill="#0d0f1a"/><rect x="146" y="98" width="28" height="14" fill="#0d0f1a"/><rect x="152" y="100" width="16" height="10" class="win"/><path d="M168 105 L250 70 L250 140 Z" fill="#ffd98a" opacity=".12"/><circle cx="160" cy="105" r="36" class="halo"/>`,
};
const placeNames = Object.keys(places);
/** The scaffold around a house being built on a return visit (same drawing space as `places`; it rises first, then fades). */
const SCAFFOLD = `<g class="scaffold" fill="none" stroke="#f2b65a" stroke-width="1.3" stroke-dasharray="5 3"><rect x="106" y="90" width="108" height="110"/><line x1="106" y1="127" x2="214" y2="127"/><line x1="106" y1="164" x2="214" y2="164"/><line x1="142" y1="90" x2="142" y2="200"/><line x1="178" y1="90" x2="178" y2="200"/><line x1="106" y1="200" x2="214" y2="90"/><line x1="214" y1="80" x2="214" y2="90"/><line x1="214" y1="80" x2="262" y2="80"/><line x1="250" y1="80" x2="250" y2="98"/></g>`;
export const svgTitle = text => { const n = document.createElementNS('http://www.w3.org/2000/svg', 'title'); n.textContent = text; return n; };
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const placeFor = project => placeNames[(hash(project.slug) + project.slug.length * 3) % placeNames.length];
/** A small badge of the same place, for headings. */
export function placeBadge(project) { const svg = el('svg', { class: 'place-badge', viewBox: '96 60 128 144', 'aria-hidden': 'true', focusable: 'false' }); svg.innerHTML = places[placeFor(project)].replace(/class="win( beacon)?"/g, 'fill="#ffd98a"').replace(/class="halo"/g, 'fill="#f2b65a" fill-opacity=".12"').replace(/#0d0f1a/g, '#f4ead9'); return svg; }

/** A small night landscape with one lit place. Used for featured works and as the cover when a project has none. */
export function placeArt(project, { dawn = false, label } = {}) {
  const kind = placeFor(project), seed = hash(project.slug);
  const r = rand(seed);
  const ridge = (base, amp, f, ph) => { let d = `M0 220 L0 ${base}`; for (let x = 0; x <= 320; x += 16) d += ` L${x} ${(base - amp * Math.sin(x * f + ph) - amp * .4 * Math.sin(x * f * 2.7 + ph * 2)).toFixed(1)}`; return d + ' L320 220 Z'; };
  const sky = dawn ? ['#2a3f63', '#6f7f9c', '#e4a84c'] : ['#0a0e22', '#1a2144', '#3a3458'];
  const stars = Array.from({ length: 26 }, () => `<circle cx="${(r() * 320).toFixed(0)}" cy="${(r() * 110).toFixed(0)}" r="${(0.5 + r()).toFixed(1)}" fill="#f6efe0" opacity="${dawn ? .25 : .9}"/>`).join('');
  const id = `pa${seed.toString(36)}${dawn ? 'd' : 'n'}`;
  const svg = el('svg', { viewBox: '0 0 320 200', role: label ? 'img' : null, 'aria-hidden': label ? null : 'true', focusable: 'false' });
  if (label) svg.append(svgTitle(label));
  svg.innerHTML += `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".6" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
    <radialGradient id="${id}g"><stop offset="0" stop-color="#ffd27a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs>
    <rect width="320" height="200" fill="url(#${id})"/>${stars}
    <path d="${ridge(120 + r() * 20, 22, .02 + r() * .01, r() * 6)}" fill="${dawn ? '#3b4a68' : '#161b36'}"/>
    <path d="${ridge(150 + r() * 15, 16, .025 + r() * .01, r() * 6)}" fill="${dawn ? '#222d47' : '#0f1328'}"/>
    ${kind === 'ferry' ? '<rect y="186" width="320" height="14" fill="#0b1326"/><path d="M0 188 Q80 184 160 188 T320 188" fill="none" stroke="#1d2a4a" stroke-width="1"/><rect x="120" y="190" width="80" height="2" fill="#ffd98a" opacity=".25"/>' : `<path d="${ridge(185, 10, .03, r() * 6)}" fill="#090b14"/>`}
    <g class="place-grow">${places[kind].replace(/class="win( beacon)?"/g, 'fill="#ffd98a"').replace(/class="halo"/g, `fill="url(#${id}g)"`)}</g>`;
  return svg;
}

/* ---------- one project card, shared by gallery, blocks and focus ---------- */
export function makeCard(site, project) {
  const title = site.t(project.title);
  const visual = project.cover
    ? el('img', { src: project.cover, alt: title, loading: 'lazy' })
    : placeArt(project, { dawn: true, label: site.t(copy.noCover) + title });
  const category = site.categories.find(c => c.id === project.category);
  // the back of the card: the same place at night, large, with the name in big type; shown while the project opens
  const nightArt = placeArt(project, { dawn: false });
  nightArt.setAttribute('preserveAspectRatio', 'xMidYMax slice');   // fill the whole back, keep the ground at the bottom
  const back = el('div', { class: 'card-back', 'aria-hidden': 'true' },
    nightArt,
    el('div', { class: 'card-back-text' }, el('span', { class: 'overline' }, site.t(copy.opening)), el('strong', {}, title)));
  const card = el('article', { class: 'card', 'data-place': placeFor(project) },
    el('div', { class: 'card-inner' },
      el('div', { class: 'card-front' },
        el('div', { class: 'card-visual' }, visual),
        el('div', { class: 'card-body' },
          el('span', { class: 'card-kind' }, category ? site.t(category.label) : project.category),
          el('h3', {}, el('a', linkAttrs(site, project), title)),
          el('p', {}, site.t(project.summary)),
          el('ul', { class: 'tags', 'aria-label': site.t(copy.tagsLabel) }, project.tags.map(t => el('li', {}, t))),
          el('div', { class: 'actions' },
            el('a', linkAttrs(site, project), site.t('open')),
            project.repo && project.repo !== project.url && el('a', { ...linkAttrs(site, project.repo) }, site.t('source'))))),
      back));
  card.addEventListener('click', event => flipOpen(event, site, project, card), true);
  return card;
}

/**
 * Opening a card flips it over and grows the matching building in the landscape, then the project opens.
 * Runs in the capture phase so it can stop core's own click handler (it checks defaultPrevented) until the flip is done.
 * External projects keep their new tab (that must happen inside the click), so they only flip for a moment.
 */
function flipOpen(event, site, project, card) {
  const link = event.target.closest('a');
  if (!link || link.href !== project.url || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  rememberOpened(project.slug);
  activeScene?.landmark(project);
  if (reducedMotion()) return;
  if (card.classList.contains('flipped')) { event.preventDefault(); return; }
  card.classList.add('flipped');
  if (project.external) { setTimeout(() => card.classList.remove('flipped'), 1800); return; }
  event.preventDefault();
  setTimeout(() => {
    const dialog = openProject(site, project);
    dialog.addEventListener('close', () => card.classList.remove('flipped'), { once: true });
  }, 780);
}

/** Owner-made blocks for this page, in a wrapper when there are any. */
export function blocksFor(site, page) {
  const nodes = renderBlocks(site, page, project => makeCard(site, project));
  return nodes.length ? el('div', { class: 'wrap blocks' }, nodes) : null;
}

export { el, linkAttrs, reducedMotion };
