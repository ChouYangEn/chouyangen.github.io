// 首頁的星空：作品分成四個星座，一個類別一個圖形（船、鑰匙、書、風箏），還沒有作品的位置畫成未點亮的暗星，星圖會隨作品增加慢慢填滿。
// 類別用星的顏色分（見圖例）。可以拖曳平移、拉星、聚焦、點開資料面板。SVG 畫，星本身是可用鍵盤操作的按鈕。
// 銀河與塵埃星是三張畫一次的 canvas，閃爍與漂移全交給 CSS（合成器），主執行緒閒置時幾乎不動。
//
// 作品放在哪顆星（會長大的設計的共用規則，見 core/README.md「會長大的設計」）：
//   一件作品的固定位置 = 它在 data/lab-projects.json 裡「同類別」作品中的序號（studio 與匯入工具都把新作品加在最後）。
//   每個星座有一份排好順序的位置清單 FIGURES[類別].order：同類別第 n 件作品拿第 n 個位置，已經有的作品永遠不會因為新作品而移動；
//   還沒輪到的位置畫成暗星。作品比位置多時照樣畫：多出來的繞在該星座外圍，並 console.info 一次提醒（要不要重畫星座由擁有者決定）。
import { el, linkAttrs, animate, reducedMotion } from '../../core/site.js';
import { copy, rng, categoryLabel, kindLabel, roman } from './theme.js';

const SPRING = 0.09, DAMP = 0.78, ZOOM = 2.1;
const PHONE = () => innerWidth <= 760;   // 手機：進場短一點、星畫大一點、圖例排成一列、面板是底部抽屜
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * 四個星座，一個類別一個，圖形跟類別的意思有關：
 *   產品 → 船（把人帶到某處）、小工具 → 鑰匙（打開一件事）、函式庫 → 書（給別人用）、好玩的 → 風箏（純粹好玩）。
 * slots 是圖上的每個位置（圖形自己的座標，w 是這顆星該有多亮），edges 用索引連線，
 * order 是位置清單：同類別第 n 件作品點亮 order[n] 這顆星（主要的位置排前面）。
 * label 是星座名的位置（手機上有 labelPhone 就用它）；desk／phone 是整個圖形在天空上的中心（手機排得窄而高）。
 */
const FIGURES = {
  product: {
    name: { zh: '船座 · The Ship', en: 'The Ship · 船座' },
    // 一艘朝右航行的帆船：船首、桅頂、船尾、龍骨、帆的兩角、船尾樓、桅腳。
    slots: [
      { x: 150, y: 30, w: 3 },     // 0 船首（主星）
      { x: 0, y: -150, w: 3 },     // 1 桅頂（主星）
      { x: -130, y: 40, w: 2 },    // 2 船尾
      { x: 0, y: 85, w: 1 },       // 3 龍骨
      { x: 95, y: -110, w: 2 },    // 4 帆的上角（帆桁末端）
      { x: 70, y: 0, w: 1 },       // 5 帆的下角
      { x: -100, y: -12, w: 1 },   // 6 船尾樓
      { x: 0, y: 50, w: 1 },       // 7 桅腳（甲板）
    ],
    edges: [[2, 3], [3, 0], [0, 7], [7, 2], [7, 1], [1, 4], [4, 5], [5, 7], [0, 1], [2, 6]],
    order: [0, 1, 4, 2, 3, 7, 5, 6],
    label: { x: 0, y: 130 },
    desk: { x: -440, y: -185 }, phone: { x: -165, y: -345 },
  },
  tool: {
    name: { zh: '鑰座 · The Key', en: 'The Key · 鑰座' },
    // 一把橫放的鑰匙：左邊是環（四顆星），往右是柄與尖端，兩個齒朝下。
    slots: [
      { x: -110, y: -58, w: 2 },   // 0 環的上緣
      { x: -168, y: 0, w: 1 },     // 1 環的左緣
      { x: -110, y: 58, w: 2 },    // 2 環的下緣
      { x: -52, y: 0, w: 3 },      // 3 環與柄的接點（主星）
      { x: 95, y: 0, w: 1 },       // 4 柄中段
      { x: 160, y: 0, w: 2 },      // 5 尖端
      { x: 95, y: 42, w: 1 },      // 6 第一個齒
      { x: 150, y: 38, w: 1 },     // 7 第二個齒
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [4, 6], [5, 7]],
    order: [3, 5, 4, 0, 2, 6, 1, 7],
    label: { x: 0, y: 105 },
    desk: { x: 420, y: -235 }, phone: { x: 185, y: -195 },
  },
  library: {
    name: { zh: '書座 · The Book', en: 'The Book · 書座' },
    // 一本攤開的書：中間是書脊，兩邊各一頁，頁緣微微翹起。
    slots: [
      { x: 0, y: -20, w: 3 },      // 0 書脊上端（主星）
      { x: -150, y: -50, w: 2 },   // 1 左頁外上角
      { x: 150, y: -50, w: 2 },    // 2 右頁外上角
      { x: 0, y: 80, w: 2 },       // 3 書脊下端
      { x: -150, y: 40, w: 1 },    // 4 左頁外下角
      { x: 150, y: 40, w: 1 },     // 5 右頁外下角
      { x: -75, y: -42, w: 1 },    // 6 左頁頁緣
      { x: 75, y: -42, w: 1 },     // 7 右頁頁緣
    ],
    edges: [[1, 6], [6, 0], [0, 7], [7, 2], [1, 4], [2, 5], [4, 3], [3, 5], [0, 3]],
    order: [0, 3, 6, 7, 1, 2, 4, 5],
    label: { x: 0, y: 125 },
    desk: { x: -330, y: 150 }, phone: { x: -150, y: 60 },
  },
  play: {
    name: { zh: '風箏座 · The Kite', en: 'The Kite · 風箏座' },
    // 一只菱形風箏：四個角、兩根骨架，尾巴往下飄三節。
    slots: [
      { x: 0, y: -130, w: 3 },     // 0 頂角（主星）
      { x: -70, y: -40, w: 2 },    // 1 左角
      { x: 70, y: -40, w: 2 },     // 2 右角
      { x: 0, y: 60, w: 2 },       // 3 底角
      { x: 30, y: 120, w: 1 },     // 4 尾巴
      { x: -20, y: 170, w: 1 },    // 5 尾巴
      { x: 25, y: 215, w: 1 },     // 6 尾巴末端
    ],
    edges: [[0, 1], [1, 3], [3, 2], [2, 0], [0, 3], [1, 2], [3, 4], [4, 5], [5, 6]],
    order: [0, 3, 1, 2, 4, 5, 6],
    label: { x: -130, y: 190 }, labelPhone: { x: -10, y: 262 },   // 桌機：名字放在尾巴左邊，才不會跟右下角的提示疊在一起；手機：放在尾巴下面
    desk: { x: 440, y: 70 }, phone: { x: 170, y: 205 },
  },
};
/** 資料裡多出一個沒畫過圖形的類別時的備用星座：一條短短的弧，放在天空下方；名字用類別名。 */
function fallbackFigure(i) {
  const slots = Array.from({ length: 6 }, (_, k) => ({ x: (k - 2.5) * 56, y: Math.round(Math.sin(k * 0.9) * 40), w: k === 2 ? 3 : 1 }));
  return { name: null, slots, edges: slots.slice(1).map((_, k) => [k, k + 1]), order: [2, 3, 1, 4, 0, 5], label: { x: 0, y: 90 }, desk: { x: 0, y: 440 + i * 160 }, phone: { x: 0, y: 540 + i * 160 } };
}

/** 把作品放到四個星座上：同類別第 n 件拿 order[n] 的位置；位置用完就繞在那個星座外圍，並提醒一次。 */
function layout(site) {
  const phone = PHONE();
  const stars = [], unlit = [], edges = [], figures = [], crowded = [];
  let i = 0, extra = 0;
  for (const cat of site.categories) {
    const fig = FIGURES[cat.id] ?? fallbackFigure(extra++);
    const at = phone ? fig.phone : fig.desk;
    const group = site.projects.filter(p => p.category === cat.id);
    const nodes = fig.slots.map((s, slot) => ({ x: at.x + s.x, y: at.y + s.y, w: s.w, slot, dx: 0, dy: 0 }));
    const reach = Math.max(...fig.slots.map(s => Math.hypot(s.x, s.y)));
    const lit = new Set();
    const mine = [];
    group.forEach((p, n) => {
      const idx = fig.order[n];
      let star;
      if (idx != null && nodes[idx]) { star = nodes[idx]; lit.add(idx); }
      else { const a = -1.2 + (n - fig.order.length) * 1.9; star = { x: at.x + Math.cos(a) * (reach + 46), y: at.y + Math.sin(a) * (reach + 46) * 0.8, w: 1, slot: null, dx: 0, dy: 0 }; }
      Object.assign(star, { p, r: p.focus ? 5.2 : 2.3 + star.w * 0.8, vx: 0, vy: 0, i: i++ });
      stars.push(star); mine.push(star);
    });
    if (group.length > fig.order.length) crowded.push(`${cat.id}: ${group.length} projects, ${fig.order.length} slots`);
    for (const node of nodes) if (!lit.has(node.slot)) unlit.push(node);
    for (const [a, b] of fig.edges) edges.push({ a: nodes[a], b: nodes[b], lit: lit.has(a) && lit.has(b) });
    const lab = (phone && fig.labelPhone) || fig.label;
    figures.push({ id: cat.id, name: fig.name, label: { x: at.x + lab.x, y: at.y + lab.y }, x: at.x, y: at.y, reach, stars: mine });
  }
  if (crowded.length) console.info('starmap: more projects than constellation slots, extras placed around the figure (' + crowded.join('; ') + ')');
  const pts = [...stars, ...unlit, ...figures.flatMap(f => [{ x: f.label.x - 90, y: f.label.y - 14 }, { x: f.label.x + 90, y: f.label.y + 6 }])];
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const bounds = { x0: Math.min(...xs) - 24, x1: Math.max(...xs) + 24, y0: Math.min(...ys) - 24, y1: Math.max(...ys) + 24 };
  return { stars, unlit, edges, figures, bounds };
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
  const { stars, unlit, edges, figures, bounds } = layout(site);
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
  const gNames = el('g', { class: 'figure-names', 'aria-hidden': 'true' }, figures.map(f => (f.node = el('text', { class: 'figure-name', x: f.label.x, y: f.label.y, 'data-cat': f.id }))));
  const gStars = el('g', { class: 'stars' });
  const label = el('g', { class: 'star-name', 'aria-hidden': 'true' }, el('line', {}), el('text', { class: 'name' }), el('text', { class: 'cat' }));

  stars.forEach((s, i) => {
    const sz = s.r;
    s.node = el('g', { class: 'star' + (s.p.focus ? ' is-focus' : ''), role: 'button', tabindex: '0', 'data-cat': s.p.category, style: `--i:${s.i}` },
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
  world.append(gGrid, gLines, gUnlit, gNames, gStars, label);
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
  const figName = id => { const f = figures.find(f => f.id === id); return f?.name ? ' · ' + site.t(f.name) : ''; };
  function renderPanel() {
    if (!open) return;
    const p = open.p, idx = site.projects.indexOf(p) + 1;
    panel.replaceChildren(
      el('p', { class: 'panel-kicker' }, `${site.t(copy.plate)} ${roman(idx)} · ${categoryLabel(site, p.category)}${figName(p.category)}`),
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
    for (const f of figures) f.node.textContent = f.name ? site.t(f.name) : categoryLabel(site, f.id);
    for (const s of stars) s.node.setAttribute('aria-label', `${site.t(s.p.title)} · ${categoryLabel(site, s.p.category)}`);
    legend.replaceChildren(...site.categories.map(c => {
      const n = stars.filter(s => s.p.category === c.id).length;
      const btn = el('button', { type: 'button' }, el('span', { class: 'legend-dot', 'data-cat': c.id }), el('span', {}, site.t(c.label)), el('span', { class: 'legend-fig' }, figName(c.id).slice(3)), el('span', { class: 'legend-n' }, site.t(n === 1 ? copy.star : copy.stars, { n })));
      btn.addEventListener('pointerenter', () => !open && setHiCat(c.id));
      btn.addEventListener('pointerleave', () => !open && setHiCat(hover?.p.category ?? null));
      btn.addEventListener('focus', () => !open && setHiCat(c.id));
      btn.addEventListener('blur', () => !open && setHiCat(hover?.p.category ?? null));
      btn.addEventListener('click', () => {
        settle();
        if (open) closeStar();
        const f = figures.find(f => f.id === c.id);
        if (!f) return flyTo(home.x, home.y, home.s);
        // 飛到那個星座：放大到它連名字大約佔畫面短邊的六成，但最多放大到原本的 2.2 倍。
        const zoom = Math.min(home.s * 2.2, Math.max(home.s * 1.2, 0.6 * Math.min(W, H) / (2 * f.reach + 80)));
        flyTo(f.x, f.y + 24, zoom);
      });
      return el('li', { 'data-cat': c.id }, btn);
    }), unlit.length ? el('li', { class: 'legend-unlit' }, el('span', { class: 'legend-dot slot' }), el('span', {}, site.t(copy.unlit, { n: unlit.length }))) : null);
    starList.replaceChildren(el('ul', {}, stars.map(s => el('li', {}, el('a', linkAttrs(site, s.p), `${site.t(s.p.title)} · ${categoryLabel(site, s.p.category)}`)))));
    renderPanel();
    render();
  });

  // ---- 平移天空 ----
  // 鏡頭最多離「家」畫面寬 60%、高 50%：再遠就沒有星座可看，遠景也會露出邊。
  const clampCam = () => {
    const mx = W * 0.6 / cam.ts, my = H * 0.5 / cam.ts;
    cam.tx = Math.min(home.x + mx, Math.max(home.x - mx, cam.tx));
    cam.ty = Math.min(home.y + my, Math.max(home.y - my, cam.ty));
  };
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
    clampCam();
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
    if (moves[e.key]) { e.preventDefault(); cam.tx += moves[e.key][0]; cam.ty += moves[e.key][1]; clampCam(); if (motionOff()) { cam.x = cam.tx; cam.y = cam.ty; } render(); }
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
    for (const f of figures) f.node.setAttribute('font-size', 16 * k);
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
    if (size !== deepSize) {
      // 遠景要蓋住：視差最多移動鏡頭範圍的四分之一（寬 15%、高 12.5%），再加上漂移 52 × 22 px。
      deepSize = size;
      const ex = Math.round(Math.max(W * 0.25, W * 0.15 + 70)), ey = Math.round(Math.max(H * 0.25, H * 0.125 + 40)), dw = W + 2 * ex, dh = H + 2 * ey;
      Object.assign(deep.style, { left: `${-ex}px`, top: `${-ey}px`, width: `${dw}px`, height: `${dh}px` });
      requestAnimationFrame(() => paintDeep(canvases, dw, dh));
    }   // 晚一格畫：先把星座放上去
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
