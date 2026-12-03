// Night museum: shared shell (floor plan header, walls, flashlight), frames, plaques and etchings.
// Only theme copy lives here; every fact comes from core/site.js.
import { el, linkAttrs, renderBlocks, reducedMotion } from '../../core/site.js';

export const T = {
  museum: { zh: '夜間展館', en: 'Night Museum' },
  afterHours: { zh: '閉館後仍開放參觀', en: 'Open after closing time' },
  entrance: { zh: '入口大廳', en: 'Entrance hall' },
  room: { zh: '第 {n} 展室', en: 'Room {n}' },
  corridor: { zh: '通往作品牆的走廊', en: 'Corridor to the gallery' },
  sideGallery: { zh: '側廊', en: 'Side gallery' },
  portrait: { zh: '藝術家肖像', en: 'Portrait of the artist' },
  lentBy: { zh: '藝術家本人出借', en: 'Lent by the artist' },
  nd: { zh: '年代不詳', en: 'n.d.' },
  walkHint: { zh: '滾動、拖曳或按方向鍵往前走', en: 'Scroll, drag or press the arrow keys to walk' },
  swipeHint: { zh: '往下捲動，一間一間參觀', en: 'Scroll down, one room at a time' },
  awaiting: { zh: '此作尚未掛上', en: 'Awaiting its picture' },
  acquisitionPending: { zh: '館方正在洽談中', en: 'Acquisition in progress' },
  notFound: { zh: '這一側翼今晚沒有開放。', en: 'This wing is closed tonight.' },
  notFoundText: { zh: '可能是搬展中，或者從來就沒有這一間。入口大廳的燈還亮著。', en: 'It may be between exhibitions, or it may never have existed. The lights are still on in the entrance hall.' },
  backHome: { zh: '回到入口大廳', en: 'Back to the entrance hall' },
  catalogue: { zh: '館藏目錄', en: 'The catalogue wall' },
  catalogueText: { zh: '沙龍式掛法：大小不一，高低錯落。請自行拿著手電筒。', en: 'Hung salon style, large beside small. Flashlight provided; please return it on your way out.' },
  journeyTitle: { zh: '尚未掛上的畫', en: 'Frames awaiting pictures' },
  journeyText: { zh: '這一間先掛好了框。畫作到館之後，會在同一個位置出現。', en: 'The frames are up first. The pictures will appear in the same places when they arrive.' },
  exhibition: { zh: '個展', en: 'Solo exhibition' },
  focusText: { zh: '一次只看一件作品。燈光集中，說明牌寫得比較長。', en: 'One work at a time, with the lights turned down and a longer label than usual.' },
  object: { zh: '展品', en: 'Object' },
  medium: { zh: '媒材', en: 'Medium' },
  acquired: { zh: '入藏', en: 'Acquired' },
  provenance: { zh: '來源', en: 'Provenance' },
  label: { zh: '說明', en: 'Label' },
  noRepo: { zh: '原始碼未展出', en: 'Source not on display' },
  notLent: { zh: '此件不外借', en: 'Not available for loan' },
  doNotTouch: { zh: '請勿觸摸展品。點擊則非常歡迎。', en: 'Please do not touch the exhibits. Clicking is encouraged.' },
  guardHome: { zh: '警衛已經下班了。', en: 'The guard has gone home.' },
  nightLight: { zh: '手電筒由館方提供。', en: 'Flashlight provided by the museum.' },
  onLoan: { zh: '外站借展', en: 'On loan from elsewhere' },
  thisWing: { zh: '本館藏品', en: 'In the collection' },
  category: { zh: '類別', en: 'Category' },
  filtersFor: { zh: '參觀路線', en: 'Visitor route' },
  noResultTitle: { zh: '這面牆目前是空的。', en: 'This wall is empty for now.' },
  skipToContent: { zh: '跳到內容', en: 'Skip to content' },
  openWork: { zh: '走近看', en: 'Step closer' },
};

/** 給 svg 用的穩定雜湊。 */
export function hash(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
const rng = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

/** 沒有封面時，畫一張銅版畫風格的「蝕刻」：深綠底、黃銅線條、依類別換構圖。 */
export function etching(site, project, { w = 480, h = 300 } = {}) {
  const seed = hash(project.slug);
  const r = rng(seed);
  const id = `e${seed.toString(36)}`;
  const brass = '#c9a450';
  const kids = [];
  const stroke = (opacity = 0.9, width = 1.2) => ({ fill: 'none', stroke: brass, 'stroke-width': width, opacity });
  // hatch background
  kids.push(el('defs', {},
    el('pattern', { id: `${id}h`, width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(35)' },
      el('line', { x1: 0, y1: 0, x2: 0, y2: 7, stroke: brass, 'stroke-width': 0.6, opacity: 0.35 })),
    el('radialGradient', { id: `${id}g`, cx: '35%', cy: '30%', r: '80%' },
      el('stop', { offset: '0', 'stop-color': '#1a2b25' }), el('stop', { offset: '1', 'stop-color': '#07100e' }))));
  kids.push(el('rect', { width: w, height: h, fill: `url(#${id}g)` }));
  kids.push(el('rect', { x: 14, y: 14, width: w - 28, height: h - 28, fill: `url(#${id}h)`, opacity: 0.5 }));
  kids.push(el('rect', { x: 14.5, y: 14.5, width: w - 29, height: h - 29, ...stroke(0.5, 1) }));
  const cx = w / 2, cy = h / 2;
  switch (project.category) {
    case 'product': { // arches and a pediment: something built
      for (let i = 0; i < 5; i++) {
        const x = 60 + i * (w - 120) / 4, rr = 28 + r() * 14, top = cy - 20 + r() * 20;
        kids.push(el('path', { d: `M${x - rr} ${h - 60} V${top} A${rr} ${rr} 0 0 1 ${x + rr} ${top} V${h - 60}`, ...stroke(0.85, 1.4) }));
        kids.push(el('line', { x1: x - rr - 8, y1: h - 60, x2: x + rr + 8, y2: h - 60, ...stroke(0.6, 1) }));
      }
      kids.push(el('path', { d: `M50 ${cy - 50} L${cx} 40 L${w - 50} ${cy - 50}`, ...stroke(0.8, 1.4) }));
      kids.push(el('line', { x1: 40, y1: h - 48, x2: w - 40, y2: h - 48, ...stroke(0.8, 2) }));
      break;
    }
    case 'tool': { // gears, cogs and a rule
      for (let i = 0; i < 3; i++) {
        const gx = 110 + i * 130 + (r() - 0.5) * 30, gy = cy + (r() - 0.5) * 60, R = 30 + r() * 30, teeth = 8 + Math.floor(r() * 8);
        let d = '';
        for (let t = 0; t < teeth * 2; t++) {
          const a = (t / (teeth * 2)) * Math.PI * 2, rad = t % 2 ? R : R + 9;
          d += `${t ? 'L' : 'M'}${(gx + Math.cos(a) * rad).toFixed(1)} ${(gy + Math.sin(a) * rad).toFixed(1)} `;
        }
        kids.push(el('path', { d: d + 'Z', ...stroke(0.85, 1.3) }));
        kids.push(el('circle', { cx: gx, cy: gy, r: R * 0.45, ...stroke(0.7, 1) }));
        kids.push(el('circle', { cx: gx, cy: gy, r: 3, fill: brass, opacity: 0.9 }));
      }
      for (let x = 40; x < w - 30; x += 12) kids.push(el('line', { x1: x, y1: h - 40, x2: x, y2: h - (x % 60 === 40 ? 56 : 48), ...stroke(0.6, 1) }));
      break;
    }
    case 'library': { // shelves of spines
      for (let row = 0; row < 2; row++) {
        const y = 70 + row * 100; let x = 50;
        while (x < w - 60) {
          const bw = 14 + r() * 22, bh = 60 + r() * 30;
          kids.push(el('rect', { x, y: y + 90 - bh, width: bw, height: bh, ...stroke(0.75 + r() * 0.2, 1.2), transform: r() > 0.85 ? `rotate(-8 ${x} ${y + 90})` : null }));
          if (r() > 0.5) kids.push(el('line', { x1: x + 4, y1: y + 90 - bh + 10, x2: x + bw - 4, y2: y + 90 - bh + 10, ...stroke(0.5, 1) }));
          x += bw + 5;
        }
        kids.push(el('line', { x1: 40, y1: y + 91, x2: w - 40, y2: y + 91, ...stroke(0.9, 2) }));
      }
      break;
    }
    default: { // play: constellation and paper stars
      const pts = [];
      for (let i = 0; i < 9; i++) pts.push([50 + r() * (w - 100), 40 + r() * (h - 80)]);
      for (let i = 1; i < pts.length; i++) kids.push(el('line', { x1: pts[i - 1][0], y1: pts[i - 1][1], x2: pts[i][0], y2: pts[i][1], ...stroke(0.45, 0.8) }));
      for (const [x, y] of pts) {
        const s = 4 + r() * 9;
        kids.push(el('path', { d: `M${x} ${y - s} L${x + s * .3} ${y - s * .3} L${x + s} ${y} L${x + s * .3} ${y + s * .3} L${x} ${y + s} L${x - s * .3} ${y + s * .3} L${x - s} ${y} L${x - s * .3} ${y - s * .3} Z`, fill: brass, opacity: 0.6 + r() * 0.4 }));
      }
      kids.push(el('circle', { cx: w - 90, cy: 70, r: 26, ...stroke(0.8, 1.3) }));
      kids.push(el('path', { d: `M${w - 100} 52 A26 26 0 0 0 ${w - 100} 88`, fill: brass, opacity: 0.35 }));
    }
  }
  // engraved initial, bottom right
  kids.push(el('text', { x: w - 30, y: h - 26, 'text-anchor': 'end', fill: brass, opacity: 0.8, 'font-family': 'Cormorant Garamond, serif', 'font-style': 'italic', 'font-size': 22 }, site.t(project.title).slice(0, 1)));
  return el('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': site.t(project.title), preserveAspectRatio: 'xMidYMid slice' }, ...kids);
}

/** 封面或蝕刻。 */
export function picture(site, project, size) {
  return project.cover
    ? el('img', { src: project.cover, alt: site.t(project.title), loading: 'lazy' })
    : etching(site, project, size);
}

/** 年份，像館藏標籤：有日期就取年，沒有就寫 n.d. */
export function year(site, project) { return project.added ? project.added.slice(0, 4) : site.t(T.nd); }
export function categoryLabel(site, project) { return site.t(site.categories.find(c => c.id === project.category)?.label ?? { zh: project.category, en: project.category }); }
export function metaLine(site, project) { return `${year(site, project)} · ${categoryLabel(site, project)} · ${project.tags.join(', ')}`; }

/** 一張掛在牆上的作品：外框、作品、底下的黃銅說明牌。 */
export function card(site, project, { reflection = false, size, longText = true } = {}) {
  const frame = el('div', { class: 'frame', style: '--lit:0.35' },
    el('div', { class: 'frame-mat' }, picture(site, project, size)),
    reflection && el('div', { class: 'reflection', 'aria-hidden': 'true' }, picture(site, project, size)));
  const plaque = el('div', { class: 'plaque' },
    el('h3', { class: 'plaque-title' }, el('a', linkAttrs(site, project), site.t(project.title))),
    el('p', { class: 'plaque-meta' }, metaLine(site, project)),
    longText && el('p', { class: 'plaque-text' }, site.t(project.summary)),
    el('p', { class: 'plaque-small' },
      el('span', {}, site.t(project.external ? T.onLoan : T.thisWing)),
      project.repo && el('a', { href: project.repo, target: '_blank', rel: 'noopener' }, site.t('source'))));
  return el('article', { class: `work work-${project.category}`, 'data-slug': project.slug }, frame, plaque);
}

/** 頁面骨架：牆、手電筒、樓層平面圖（選單）。回傳 main。 */
export function shell(site, pageId, { hall = false } = {}) {
  document.body.prepend(el('div', { class: 'walls', 'aria-hidden': 'true' }), el('div', { class: 'beam', 'aria-hidden': 'true' }));
  const header = el('header', { class: 'plan' },
    el('a', { class: 'plan-name', href: 'index.html' }, el('small', { 'data-theme-t': 'museum' }, site.t(T.museum)), site.name),
    el('nav', { 'aria-label': 'Rooms' }));
  document.body.prepend(header);
  const nav = header.querySelector('nav');
  site.onLang(() => {
    nav.replaceChildren(
      ...site.pages.map(p => el('a', { href: p.file, 'aria-current': p.id === pageId ? 'page' : null }, site.t(p.label))),
      el('button', { class: 'lang', type: 'button', onclick: () => site.toggleLang(), lang: site.lang === 'zh' ? 'en' : 'zh-Hant' }, site.t('language')));
    for (const node of document.querySelectorAll('[data-theme-t]')) node.textContent = site.t(T[node.dataset.themeT]);
    document.title = `${site.name} · ${site.t(T.museum)}${pageId !== 'home' ? ' · ' + site.t(site.page(pageId)?.label ?? site.pages.find(p => p.id === pageId)?.label ?? { zh: '', en: '' }) : ''}`;
  });
  flashlight();
  return document.querySelector('main');
}

/** 手電筒：游標位置寫進 .walls／.beam 的 --fx/--fy，視差寫進 .parallax 的 --mx/--my，每個 .frame 依距離算 --lit。不寫在 :root，免得每次移動都重算整頁樣式。 */
export function flashlight() {
  if (reducedMotion() || !matchMedia('(pointer: fine)').matches) return;
  let x = innerWidth / 2, y = innerHeight * 0.42, queued = false;
  const paint = () => {
    queued = false;
    for (const node of document.querySelectorAll('.walls, .beam')) {
      node.style.setProperty('--fx', `${x}px`);
      node.style.setProperty('--fy', `${y}px`);
    }
    for (const node of document.querySelectorAll('.parallax')) {
      node.style.setProperty('--mx', ((x / innerWidth) * 2 - 1).toFixed(3));
      node.style.setProperty('--my', ((y / innerHeight) * 2 - 1).toFixed(3));
    }
    const reach = Math.max(innerWidth, innerHeight) * 0.55;
    for (const frame of document.querySelectorAll('.frame')) {
      const b = frame.getBoundingClientRect();
      if (b.bottom < -200 || b.top > innerHeight + 200 || b.right < -200 || b.left > innerWidth + 200) continue;
      const dx = Math.max(b.left - x, 0, x - b.right), dy = Math.max(b.top - y, 0, y - b.bottom);
      const lit = Math.max(0, 1 - Math.hypot(dx, dy) / reach);
      frame.style.setProperty('--lit', (0.25 + lit * 0.75).toFixed(2));
    }
  };
  addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; if (!queued) { queued = true; requestAnimationFrame(paint); } }, { passive: true });
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(paint); } }, { passive: true, capture: true });
  paint();
}

/** 頁尾：署名、GitHub、一句安靜的玩笑。 */
export function colophon(site, joke = T.guardHome) {
  return el('footer', { class: 'colophon' },
    el('span', {}, site.name),
    el('a', { href: site.github, target: '_blank', rel: 'noopener' }, 'GitHub'),
    el('span', { class: 'quiet' }, site.t(joke)));
}

/** 這一頁的自訂板塊。 */
export function blocks(site, pageId) { return renderBlocks(site, site.page(pageId), p => card(site, p, { longText: true })); }

/** 區域標題。 */
export function wingHead(site, { no, title, text }) {
  return el('div', { class: 'wing-head' },
    el('p', { class: 'room-no' }, no),
    el('h1', {}, title),
    text && el('p', {}, text));
}
