// 首頁的星空：所有作品排成一個星座（一隻展翅的鶴），還沒有作品的位置畫成未點亮的暗星，星圖會隨作品增加慢慢填滿。
// 類別用星的顏色分（見圖例）。可以拖曳平移、拉星、聚焦、點開資料面板。SVG 畫，星本身是可用鍵盤操作的按鈕。
// 銀河與塵埃星是三張畫一次的 canvas，閃爍與漂移全交給 CSS（合成器），主執行緒閒置時幾乎不動。
import { el, linkAttrs, animate, reducedMotion } from '../../core/site.js';
import { copy, rng, categoryLabel, kindLabel, roman } from './theme.js';

const SPRING = 0.09, DAMP = 0.78, ZOOM = 2.1;
const PHONE = () => innerWidth <= 760;   // 手機：進場短一點、星畫大一點、圖例排成一列、面板是底部抽屜
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * 星座圖形：一隻朝右飛的鶴。slots 是圖上的每個位置（世界座標，w 是這顆星該有多亮），
 * edges 用索引連線，order 是「有新作品時先點亮哪裡」：頭、心、頸、翼尖……最後才是腳。
 */
const FIGURE = {
  // 從上面看的一隻鶴：頸伸向右、兩翼向上下張開、尾羽與雙腿拖在左邊。
  slots: [
    { x: 540, y: -8, w: 2 },     // 0 喙
    { x: 470, y: -10, w: 3 },    // 1 頭（主星）
    { x: 390, y: -6, w: 1 },     // 2 頸
    { x: 300, y: -2, w: 2 },     // 3 頸
    { x: 210, y: 0, w: 2 },      // 4 肩（頸根）
    { x: 90, y: 0, w: 3 },       // 5 心（主星）
    { x: -60, y: 0, w: 2 },      // 6 身
    { x: -170, y: 0, w: 1 },     // 7 尾根
    { x: -280, y: -45, w: 2 },   // 8 尾羽
    { x: -280, y: 45, w: 1 },    // 9 尾羽
    { x: 160, y: -110, w: 1 },   // 10 上翼前緣
    { x: 140, y: -230, w: 2 },   // 11 上翼前緣
    { x: 90, y: -340, w: 1 },    // 12 上翼前緣
    { x: -20, y: -430, w: 2 },   // 13 上翼尖（初級飛羽）
    { x: -95, y: -405, w: 1 },   // 14 飛羽
    { x: -145, y: -345, w: 1 },  // 15 飛羽
    { x: -135, y: -225, w: 1 },  // 16 上翼後緣
    { x: -115, y: -105, w: 1 },  // 17 上翼後緣（近身）
    { x: 160, y: 110, w: 1 },    // 18 下翼前緣
    { x: 140, y: 230, w: 2 },    // 19 下翼前緣
    { x: 90, y: 340, w: 1 },     // 20 下翼前緣
    { x: -20, y: 430, w: 2 },    // 21 下翼尖（初級飛羽）
    { x: -95, y: 405, w: 1 },    // 22 飛羽
    { x: -145, y: 345, w: 1 },   // 23 飛羽
    { x: -135, y: 225, w: 1 },   // 24 下翼後緣
    { x: -115, y: 105, w: 1 },   // 25 下翼後緣（近身）
    { x: -330, y: 6, w: 1 },     // 26 腿
    { x: -440, y: 12, w: 1 },    // 27 足
  ],
  edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [7, 9],
    [4, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 16], [16, 17], [17, 6],
    [4, 18], [18, 19], [19, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 25], [25, 6],
    [7, 26], [26, 27]],
  order: [1, 5, 13, 21, 4, 0, 11, 19, 8, 6, 3, 15, 23, 2, 16, 24, 9, 7, 10, 18, 12, 20, 14, 22, 17, 25, 26, 27],
  name: { x: 60, y: 490 },
  tilt: -9,   // 整隻稍微抬頭，不要跟儀器的赤道線疊在一起
};
{ // 套上傾斜
  const t = FIGURE.tilt * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  const turn = p => Object.assign(p, { x: Math.round(p.x * c - p.y * s), y: Math.round(p.x * s + p.y * c) });
  FIGURE.slots.forEach(turn); turn(FIGURE.name);
}

/** 把作品放到圖形上：主要作品先拿最亮的位置，其餘照星表順序；位置用完就繞著圖形外圍再放。 */
function layout(site) {
  const ordered = [...site.featured, ...site.projects.filter(p => !p.focus)];
  const used = new Set();
  const stars = ordered.map((p, i) => {
    const idx = FIGURE.order[i];
    let x, y, w = 1;
    if (idx != null) { ({ x, y, w } = FIGURE.slots[idx]); used.add(idx); }
    else { const next = rng('extra:' + p.slug); const a = next() * Math.PI * 2; x = Math.cos(a) * 560; y = Math.sin(a) * 300; }
    return { p, slot: idx, x, y, r: p.focus ? 5.2 : 2.3 + w * 0.8, dx: 0, dy: 0, vx: 0, vy: 0 };
  });
  const bySlot = new Map(stars.filter(s => s.slot != null).map(s => [s.slot, s]));
  const unlit = FIGURE.slots.map((s, i) => ({ ...s, slot: i, dx: 0, dy: 0 })).filter(s => !used.has(s.slot));
  const node = i => bySlot.get(i) ?? unlit.find(u => u.slot === i);
  const edges = FIGURE.edges.map(([a, b]) => ({ a: node(a), b: node(b), lit: bySlot.has(a) && bySlot.has(b) }));
  const pts = [...FIGURE.slots, FIGURE.name, ...stars];
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const bounds = { x0: Math.min(...xs) - 24, x1: Math.max(...xs) + 24, y0: Math.min(...ys) - 24, y1: Math.max(...ys) + 24 };
  return { stars, unlit, edges, bounds };
}

/** 銀河與塵埃：畫在三張 canvas 上（底、閃爍 A、閃爍 B），之後只靠 CSS 動。 */
function paintDeep(canvases, w, h) {
  const dpr = Math.min(devicePixelRatio || 1, 1.25);
  const ctxs = canvases.map(c => { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; const ctx = c.getContext('2d'); ctx.scale(dpr, dpr); return ctx; });
  const [base, a, b] = ctxs;
  const next = rng('deep');
  const gauss = () => { const u = 1 - next(), v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // 銀河帶：從左下到右上，先鋪幾層很淡的霧，再撒密一點的星塵。
  const x0 = -0.05 * w, y0 = 0.98 * h, x1 = 1.05 * w, y1 = 0.02 * h;
  const len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, R = 0.34 * h;
  const haze = base.createLinearGradient(mx - nx * R, my - ny * R, mx + nx * R, my + ny * R);
  for (const [at, alpha] of [[0, 0], [0.2, 0.02], [0.38, 0.055], [0.5, 0.09], [0.62, 0.055], [0.8, 0.02], [1, 0]]) haze.addColorStop(at, `rgba(216, 210, 196, ${alpha})`);
  base.fillStyle = haze; base.fillRect(0, 0, w, h);
  const core = base.createLinearGradient(mx - nx * R * 0.45, my - ny * R * 0.45, mx + nx * R * 0.45, my + ny * R * 0.45);
  for (const [at, alpha] of [[0, 0], [0.5, 0.05], [1, 0]]) core.addColorStop(at, `rgba(205, 214, 240, ${alpha})`);
  base.fillStyle = core; base.fillRect(0, 0, w, h);
  const dot = (ctx, x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); };
  const tints = ['rgba(236, 228, 210, A)', 'rgba(236, 228, 210, A)', 'rgba(205, 218, 255, A)', 'rgba(246, 207, 134, A)'];
  const colour = alpha => tints[Math.floor(next() * tints.length)].replace('A', alpha.toFixed(2));
  for (let i = 0; i < 700; i++) {
    const t = next(), off = gauss() * 0.07 * h;
    dot(base, x0 + (x1 - x0) * t + nx * off, y0 + (y1 - y0) * t + ny * off, 0.35 + next() * 0.75, colour(0.25 + next() * 0.55));
  }
  for (let i = 0; i < 200; i++) dot(base, next() * w, next() * h, 0.4 + next() * 0.9, colour(0.3 + next() * 0.5));
  for (const ctx of [a, b]) for (let i = 0; i < 80; i++) {
    const r = 0.7 + next() * 0.9, x = next() * w, y = next() * h;
    dot(ctx, x, y, r * 2.4, colour(0.08)); dot(ctx, x, y, r, colour(0.75 + next() * 0.25));
  }
}

/** 建立星空。回傳 {root, destroy}。root 放進頁面後呼叫 fit() 一次。 */
export function createSky(site) {
  const { stars, unlit, edges, bounds } = layout(site);
  const motionOff = () => reducedMotion();
  const cam = { x: 0, y: 0, s: 1, tx: 0, ty: 0, ts: 1 };
  const home = { x: 0, y: 0, s: 1 };
  let W = 1200, H = 700, headBottom = 0, hover = null, open = null, hiCat = null, fitted = false, drawn = '', deepSize = '', meteorTimer = 0;

  // 遠景：銀河與塵埃（canvas），外層跟著鏡頭做一點視差，內層由 CSS 慢慢漂移、閃爍。
  const canvases = [el('canvas', { class: 'deep-base' }), el('canvas', { class: 'deep-a' }), el('canvas', { class: 'deep-b' })];
  const deep = el('div', { class: 'sky-deep' }, ...canvases);
  const deepWrap = el('div', { class: 'sky-deep-wrap', 'aria-hidden': 'true' }, deep);

  const svg = el('svg', { class: 'sky-svg', role: 'group', 'aria-roledescription': 'map', 'aria-describedby': 'sky-hint', tabindex: '0' });
  svg.append(el('defs', {}, el('radialGradient', { id: 'star-glow' },
    el('stop', { offset: '0', 'stop-color': '#fff6dc', 'stop-opacity': '0.9' }),
    el('stop', { offset: '0.35', 'stop-color': '#f6cf86', 'stop-opacity': '0.35' }),
    el('stop', { offset: '1', 'stop-color': '#f6cf86', 'stop-opacity': '0' }))));
  const world = el('g', { class: 'world' });
  const gGrid = el('g', { class: 'grid', 'aria-hidden': 'true' },
    el('ellipse', { cx: 0, cy: 0, rx: 760, ry: 390, pathLength: 1 }),
    el('ellipse', { cx: 0, cy: 0, rx: 540, ry: 270, class: 'grid-inner', pathLength: 1 }),
    el('path', { d: 'M-1300 60 C -700 -170, 700 230, 1300 -40', class: 'ecliptic', pathLength: 1 }),
    el('line', { x1: -1300, y1: 0, x2: 1300, y2: 0, pathLength: 1 }), el('line', { x1: 0, y1: -800, x2: 0, y2: 800, pathLength: 1 }));
  const gTicks = el('g', { class: 'grid-ticks' });
  for (let a = 0; a < 360; a += 5) {
    const t = a * Math.PI / 180, big = a % 30 === 0, r1 = 1, r2 = big ? 0.965 : 0.982;
    gTicks.append(el('line', { x1: Math.cos(t) * 760 * r1, y1: Math.sin(t) * 390 * r1, x2: Math.cos(t) * 760 * r2, y2: Math.sin(t) * 390 * r2, class: big ? 'tick big' : 'tick' }));
  }
  gGrid.append(gTicks);
  const gLines = el('g', { class: 'lines', 'aria-hidden': 'true' }, edges.map(e => (e.node = el('line', { class: e.lit ? 'lit' : 'unlit', pathLength: 1 }))));
  const gUnlit = el('g', { class: 'unlit-stars', 'aria-hidden': 'true' }, unlit.map(u => (u.node = el('g', { class: 'slot' },
    el('circle', { class: 'slot-ring', r: 4.2 }), el('circle', { class: 'slot-core', r: 1.1 })))));
  const figureName = el('text', { class: 'figure-name', x: FIGURE.name.x, y: FIGURE.name.y, 'aria-hidden': 'true' });
  const gStars = el('g', { class: 'stars' });
  const label = el('g', { class: 'star-name', 'aria-hidden': 'true' }, el('line', {}), el('text', { class: 'name' }), el('text', { class: 'cat' }));

  stars.forEach((s, i) => {
    const sz = s.r;
    s.node = el('g', { class: 'star' + (s.p.focus ? ' is-focus' : ''), role: 'button', tabindex: '0', 'data-cat': s.p.category, style: `--i:${i}` },
      el('circle', { class: 'hit', r: 22 }),
      el('circle', { class: 'glow', r: sz * 7 }),
      el('path', { class: 'rays', d: `M0 ${-sz * 3.2}V${sz * 3.2}M${-sz * 3.2} 0H${sz * 3.2}` }),
      el('circle', { class: 'halo', r: sz * 2.2 }),
      el('circle', { class: 'core', r: sz }));
    s.node.addEventListener('pointerenter', () => setHover(s));
    s.node.addEventListener('pointerleave', () => { if (hover === s && !s.dragging) setHover(null); });
    s.node.addEventListener('focus', () => setHover(s));
    s.node.addEventListener('blur', () => { if (hover === s) setHover(null); });
    s.node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStar(s); } });
    s.node.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.stopPropagation();
      settle();
      s.dragging = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
      s.node.setPointerCapture(e.pointerId);
    });
    s.node.addEventListener('pointermove', e => {
      const d = s.dragging; if (!d || d.id !== e.pointerId) return;
      const mx = e.clientX - d.x0, my = e.clientY - d.y0;
      if (Math.hypot(mx, my) > 4) d.moved = true;
      s.dx = mx / cam.s; s.dy = my / cam.s; s.vx = s.vy = 0;
      render();
    });
    const release = e => {
      const d = s.dragging; if (!d || d.id !== e.pointerId) return;
      s.dragging = null;
      if (!d.moved) openStar(s); else if (motionOff()) { s.dx = s.dy = 0; render(); }
      if (e.pointerType !== 'mouse') setHover(null);
    };
    s.node.addEventListener('pointerup', release);
    s.node.addEventListener('pointercancel', release);
    gStars.append(s.node);
  });
  world.append(gGrid, gLines, gUnlit, figureName, gStars, label);
  svg.append(world);

  // 儀器邊框：上緣與左緣的座標刻度，跟著平移走。
  const ticksTop = el('div', { class: 'ticks ticks-top', 'aria-hidden': 'true' });
  const ticksLeft = el('div', { class: 'ticks ticks-left', 'aria-hidden': 'true' });
  const meteors = el('div', { class: 'meteors', 'aria-hidden': 'true' });

  // 右側（窄螢幕是下方）的資料面板。
  const panel = el('aside', { class: 'star-panel', role: 'dialog', 'aria-labelledby': 'star-panel-title', hidden: true });
  const closeBtn = el('button', { type: 'button', class: 'panel-close' });
  closeBtn.addEventListener('click', () => closeStar());

  // 圖例：類別的顏色與數量，點了就飛去看那幾顆星；最後一行是還沒點亮的位置數。
  const legend = el('ul', { class: 'legend', 'aria-label': site.t(copy.constellations) });
  const hint = el('p', { class: 'sky-hint', id: 'sky-hint' });
  const starList = el('nav', { class: 'sr-only', 'aria-label': site.t(copy.starList) });

  const root = el('section', { class: 'sky' }, deepWrap, svg, meteors, ticksTop, ticksLeft, legend, hint, panel, starList);

  // ---- 進場：銀河先亮、流星劃過、再把儀器的環與星座描出來。點一下、按鍵、捲動都可以跳過；減少動態時直接是完成的樣子。----
  let introTimer = 0;
  function settle() {
    if (!root.classList.contains('is-intro')) return;
    root.classList.remove('is-intro');
    clearTimeout(introTimer);
    for (const name of ['pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart']) removeEventListener(name, settle, true);
  }
  if (!motionOff()) {
    const quick = PHONE();
    root.style.setProperty('--intro', quick ? '0.6' : '1');   // CSS 裡所有進場的時間都乘這個數
    root.classList.add('is-intro');
    introTimer = setTimeout(settle, quick ? 1700 : 2600);
    for (const name of ['pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart']) addEventListener(name, settle, { capture: true, passive: true });
    for (const delay of quick ? [100, 500] : [150, 600, 1000]) shootingStar(delay);
  }
  /** 一顆流星：一個 div 從右上往左下劃過，動畫在 CSS；偶爾（每半分鐘左右）再來一顆。 */
  function shootingStar(delay = 0, seed = Math.random) {
    const x = (0.35 + seed() * 0.6) * W, y = (0.12 + seed() * 0.4) * H;
    const node = el('span', { class: 'meteor', style: `left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;--ang:${(148 + seed() * 18).toFixed(0)}deg;--len:${(260 + seed() * 180).toFixed(0)}px;animation-delay:${delay}ms` });
    node.addEventListener('animationend', () => node.remove());
    meteors.append(node);
  }
  function scheduleMeteor() {
    meteorTimer = setTimeout(() => { if (!document.hidden && !motionOff() && !open) shootingStar(); scheduleMeteor(); }, 26000 + Math.random() * 24000);
  }
  scheduleMeteor();

  // ---- 狀態 ----
  function setHover(s) {
    hover = s;
    for (const t of stars) t.node.classList.toggle('is-hover', t === s);
    setHiCat(s ? s.p.category : open ? open.p.category : null);
    render();
  }
  function setHiCat(id) {
    hiCat = id;
    root.classList.toggle('has-hi', Boolean(id));
    for (const s of stars) s.node.classList.toggle('is-dim', Boolean(id) && s.p.category !== id);
    for (const li of legend.children) li.classList.toggle('is-hi', li.dataset.cat === id);
  }
  function panelOffset() { return W > 760 ? (Math.min(400, W * 0.3) + 60) / 2 : 0; }
  function flyTo(x, y, s) {
    cam.tx = x; cam.ty = y; cam.ts = s;
    if (motionOff()) { cam.x = x; cam.y = y; cam.s = s; }
    render();
  }
  function openStar(s) {
    settle();
    open = s;
    s.dx = s.dy = 0;
    renderPanel();
    panel.hidden = false;
    root.classList.add('is-open');
    setHiCat(s.p.category);
    const zoom = Math.max(home.s * ZOOM, 1.5);
    // 窄螢幕：面板是底部抽屜（最高 60%），星要停在抽屜上方、頁首下方那一段的中間。
    flyTo(s.x + panelOffset() / zoom, s.y + (W <= 760 ? (H / 2 - (headBottom + 0.38 * H) / 2) / zoom : 0), zoom);
    for (const t of stars) t.node.classList.toggle('is-open', t === s);
    requestAnimationFrame(() => closeBtn.focus());
  }
  function closeStar() {
    const was = open; open = null;
    panel.hidden = true;
    root.classList.remove('is-open');
    for (const t of stars) t.node.classList.remove('is-open');
    setHiCat(hover ? hover.p.category : null);
    flyTo(home.x, home.y, home.s);
    was?.node.focus();
  }
  function renderPanel() {
    if (!open) return;
    const p = open.p, idx = site.projects.indexOf(p) + 1;
    panel.replaceChildren(
      el('p', { class: 'panel-kicker' }, `${site.t(copy.plate)} ${roman(idx)} · ${categoryLabel(site, p.category)}`),
      el('h2', { id: 'star-panel-title', class: 'panel-title' }, site.t(p.title)),
      el('p', { class: 'panel-summary' }, site.t(p.summary)),
      el('dl', { class: 'panel-facts' },
        el('dt', {}, site.t(copy.kind)), el('dd', {}, kindLabel(site, p)),
        p.added ? el('dt', {}, site.t(copy.added)) : null, p.added ? el('dd', {}, el('time', { datetime: p.added }, p.added)) : null,
        el('dt', {}, site.t('tags')), el('dd', {}, p.tags.join(' · '))),
      el('p', { class: 'panel-actions' },
        el('a', { class: 'btn', ...linkAttrs(site, p) }, site.t('open')),
        p.repo && p.repo !== p.url ? el('a', { class: 'btn ghost', ...linkAttrs(site, p.repo) }, site.t('source')) : null),
      closeBtn);
    closeBtn.textContent = site.t('close');
    panel.setAttribute('aria-label', site.t(copy.detail));
  }

  // ---- 文字（換語言重畫）----
  site.onLang(() => {
    svg.setAttribute('aria-label', site.t(copy.skyLabel));
    hint.textContent = site.t(copy.skyHint);
    figureName.textContent = site.t(copy.figureName);
    for (const s of stars) s.node.setAttribute('aria-label', `${site.t(s.p.title)} · ${categoryLabel(site, s.p.category)}`);
    legend.replaceChildren(...site.categories.map(c => {
      const n = stars.filter(s => s.p.category === c.id).length;
      const btn = el('button', { type: 'button' }, el('span', { class: 'legend-dot', 'data-cat': c.id }), el('span', {}, site.t(c.label)), el('span', { class: 'legend-n' }, site.t(n === 1 ? copy.star : copy.stars, { n })));
      btn.addEventListener('pointerenter', () => !open && setHiCat(c.id));
      btn.addEventListener('pointerleave', () => !open && setHiCat(hover?.p.category ?? null));
      btn.addEventListener('focus', () => !open && setHiCat(c.id));
      btn.addEventListener('blur', () => !open && setHiCat(hover?.p.category ?? null));
      btn.addEventListener('click', () => {
        settle();
        if (open) closeStar();
        const group = stars.filter(s => s.p.category === c.id);
        if (!group.length) return flyTo(home.x, home.y, home.s);
        const x = group.reduce((t, s) => t + s.x, 0) / group.length, y = group.reduce((t, s) => t + s.y, 0) / group.length;
        flyTo(x, y, home.s * 1.35);
      });
      return el('li', { 'data-cat': c.id }, btn);
    }), unlit.length ? el('li', { class: 'legend-unlit' }, el('span', { class: 'legend-dot slot' }), el('span', {}, site.t(copy.unlit, { n: unlit.length }))) : null);
    starList.replaceChildren(el('ul', {}, stars.map(s => el('li', {}, el('a', linkAttrs(site, s.p), `${site.t(s.p.title)} · ${categoryLabel(site, s.p.category)}`)))));
    renderPanel();
    render();
  });

  // ---- 平移天空 ----
  let pan = null;
  svg.addEventListener('pointerdown', e => {
    if (e.button) return;
    pan = { id: e.pointerId, x: e.clientX, y: e.clientY };
    svg.setPointerCapture(e.pointerId);
    svg.classList.add('is-panning');
  });
  svg.addEventListener('pointermove', e => {
    if (!pan || pan.id !== e.pointerId) return;
    cam.tx -= (e.clientX - pan.x) / cam.s; cam.ty -= (e.clientY - pan.y) / cam.s;
    cam.x = cam.tx; cam.y = cam.ty;
    pan.x = e.clientX; pan.y = e.clientY;
    render();
  });
  const endPan = e => { if (pan && pan.id === e.pointerId) { pan = null; svg.classList.remove('is-panning'); } };
  svg.addEventListener('pointerup', endPan);
  svg.addEventListener('pointercancel', endPan);
  svg.addEventListener('keydown', e => {
    if (e.target !== svg) return;
    const step = 80 / cam.s;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) { e.preventDefault(); cam.tx += moves[e.key][0]; cam.ty += moves[e.key][1]; if (motionOff()) { cam.x = cam.tx; cam.y = cam.ty; } render(); }
    if (e.key === 'Home') { e.preventDefault(); flyTo(home.x, home.y, home.s); }
  });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.preventDefault(); closeStar(); } });

  // ---- 畫 ----
  function render() {
    // 星的大小：桌機隨鏡頭開根號縮放；窄螢幕整張圖縮得小，星改成固定在螢幕上約 0.85 倍大，才看得清、點得到。
    const cx = W / 2, cy = H / 2, k = W <= 760 ? Math.min(0.85 / cam.s, 3) : 1 / Math.sqrt(cam.s);
    world.setAttribute('transform', `translate(${cx} ${cy}) scale(${cam.s}) translate(${-cam.x} ${-cam.y})`);
    // 遠景視差：鏡頭移動的四分之一，縮放的五分之一。
    const px = -(cam.x - home.x) * cam.s * 0.25, py = -(cam.y - home.y) * cam.s * 0.25, ps = 1 + (cam.s / home.s - 1) * 0.2;
    deepWrap.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) scale(${ps.toFixed(3)})`;
    for (const s of stars) s.node.setAttribute('transform', `translate(${s.x + s.dx} ${s.y + s.dy}) scale(${k})`);
    for (const u of unlit) u.node.setAttribute('transform', `translate(${u.x} ${u.y}) scale(${k})`);
    for (const e of edges) {
      e.node.setAttribute('x1', e.a.x + e.a.dx); e.node.setAttribute('y1', e.a.y + e.a.dy);
      e.node.setAttribute('x2', e.b.x + e.b.dx); e.node.setAttribute('y2', e.b.y + e.b.dy);
    }
    const target = hover ?? open;
    for (const e of edges) e.node.classList.toggle('is-hi', Boolean(target) && (e.a === target || e.b === target));
    if (target) {
      const x = target.x + target.dx, y = target.y + target.dy;
      label.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
      label.style.display = '';
      const [line, name, cat] = label.children;
      line.setAttribute('x1', 10); line.setAttribute('y1', -10); line.setAttribute('x2', 26); line.setAttribute('y2', -26);
      name.setAttribute('x', 30); name.setAttribute('y', -28); name.textContent = site.t(target.p.title);
      cat.setAttribute('x', 30); cat.setAttribute('y', -12); cat.textContent = categoryLabel(site, target.p.category);
    } else label.style.display = 'none';
    figureName.setAttribute('font-size', 16 * k);
    // 邊框刻度：每 100 個單位一格，標成時角與赤緯的樣子。
    const stepPx = 100 * cam.s;
    const topStart = -((cam.x * cam.s - cx) % stepPx + stepPx) % stepPx;
    const leftStart = -((cam.y * cam.s - cy) % stepPx + stepPx) % stepPx;
    const tops = [], lefts = [];
    for (let px = topStart, i = 0; px <= W; px += stepPx, i++) {
      const wx = Math.round((px - cx) / cam.s + cam.x);
      const hour = (((wx / 100) % 24) + 24) % 24;
      tops.push(el('span', { style: `left:${px}px`, class: hour % 6 === 0 ? 'big' : '' }, hour % 2 === 0 ? `${hour}h` : ''));
    }
    for (let px = leftStart; px <= H; px += stepPx) {
      const wy = Math.round((px - cy) / cam.s + cam.y);
      const deg = -Math.round(wy / 100) * 10;
      lefts.push(el('span', { style: `top:${px}px`, class: deg % 30 === 0 ? 'big' : '' }, deg % 20 === 0 ? `${deg > 0 ? '+' : ''}${deg}°` : ''));
    }
    ticksTop.replaceChildren(...tops); ticksLeft.replaceChildren(...lefts);
  }
  // 畫面會變的東西湊成一個字串；跟上一格一樣就不用重畫。閒置時這一格只有這一行在跑。
  const snapshot = () => [cam.x.toFixed(2), cam.y.toFixed(2), cam.s.toFixed(4), stars.map(s => s.dx.toFixed(1) + ',' + s.dy.toFixed(1)).join(), stars.indexOf(hover ?? open), site.lang, W, H].join('|');
  function step(now, dt) {
    const k = Math.min(1, dt / 16);
    cam.x = lerp(cam.x, cam.tx, 0.08 * k); cam.y = lerp(cam.y, cam.ty, 0.08 * k); cam.s = lerp(cam.s, cam.ts, 0.08 * k);
    for (const s of stars) {
      if (s.dragging) continue;
      s.vx = (s.vx - s.dx * SPRING) * DAMP; s.vy = (s.vy - s.dy * SPRING) * DAMP;
      s.dx += s.vx; s.dy += s.vy;
      if (Math.abs(s.dx) < 0.05 && Math.abs(s.vx) < 0.05) s.dx = s.vx = 0;
      if (Math.abs(s.dy) < 0.05 && Math.abs(s.vy) < 0.05) s.dy = s.vy = 0;
    }
    const next = snapshot();
    if (next !== drawn) { drawn = next; render(); }
    drift(now);
  }
  // 遠景慢慢漂、兩層星塵輪流閃：每秒只改 10 次三個元素的 transform／opacity（合成器屬性），比 CSS 動畫整段跑還省。
  let drifted = 0;
  function drift(now) {
    if (now - drifted < 100) return;
    drifted = now;
    const t = now / 1000, ph = (t % 280) / 280 * Math.PI * 2;
    deep.style.transform = `translate3d(${(-26 + 26 * Math.cos(ph)).toFixed(2)}px, ${(11 - 11 * Math.cos(ph)).toFixed(2)}px, 0) rotate(${(0.3 - 0.3 * Math.cos(ph)).toFixed(3)}deg)`;
    canvases[1].style.opacity = (0.62 + 0.38 * Math.sin(t * Math.PI * 2 / 3.6)).toFixed(3);
    canvases[2].style.opacity = (0.62 + 0.38 * Math.sin(t * Math.PI * 2 / 5.3 + 1)).toFixed(3);
  }
  /**
   * 量畫面、算鏡頭的「家」：整個星座要落在頁首下方、刻度邊框內、圖例上方的安全區裡，任何高度都不會有星被頁首蓋住。
   */
  function fit() {
    const box = svg.getBoundingClientRect();
    W = Math.max(320, box.width); H = Math.max(320, box.height);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const size = `${Math.round(W)}x${Math.round(H)}`;
    if (size !== deepSize) { deepSize = size; deep.style.width = `${W + 80}px`; deep.style.height = `${H + 40}px`; requestAnimationFrame(() => paintDeep(canvases, W + 80, H + 40)); }   // 晚一格畫：先把星座放上去
    const header = document.querySelector('.top');
    headBottom = header ? Math.max(0, header.offsetHeight - (box.top + scrollY)) : 0;
    const narrow = W <= 760;
    // 窄螢幕沒有左邊刻度條，圖例排成一列在底部；星的點擊範圍也放大到 44px。
    for (const s of stars) s.node.firstChild.setAttribute('r', narrow ? 26 : 22);
    const safe = { x0: narrow ? 14 : 34 + 16, x1: W - (narrow ? 14 : 16), y0: headBottom + (narrow ? 30 : 44), y1: H - (narrow ? 112 : 64) };
    const figW = bounds.x1 - bounds.x0, figH = bounds.y1 - bounds.y0;
    const s = Math.min(1.1, (safe.x1 - safe.x0) / figW, (safe.y1 - safe.y0) / figH);
    const fcx = (bounds.x0 + bounds.x1) / 2, fcy = (bounds.y0 + bounds.y1) / 2;
    home.s = s;
    home.x = fcx - ((safe.x0 + safe.x1) / 2 - W / 2) / s;
    home.y = fcy - ((safe.y0 + safe.y1) / 2 - H / 2) / s;
    if (!open) { cam.tx = home.x; cam.ty = home.y; cam.ts = home.s; if (!fitted || motionOff()) { cam.x = home.x; cam.y = home.y; cam.s = home.s; } }
    fitted = true;
    render();
  }
  const ro = new ResizeObserver(fit);
  ro.observe(svg);
  const stop = animate(step);
  return { root, fit, destroy: () => { stop(); ro.disconnect(); settle(); clearTimeout(meteorTimer); } };
}
