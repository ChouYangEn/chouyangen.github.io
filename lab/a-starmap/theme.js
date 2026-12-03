// 星圖版型共用的畫面零件：主題文字、頁首頁尾、作品圖版卡、沒有封面時畫的星座小圖。內容一律從 core 來。
import { el, linkAttrs, renderBlocks } from '../../core/site.js';

export const copy = {
  atlas: { zh: '星圖', en: 'Star Atlas' },
  skyLabel: { zh: '作品星圖：每顆星是一件作品，一起排成一隻鶴；還沒點亮的位置留給之後的作品。', en: 'Map of works: every star is a project and together they form a crane; unlit positions wait for future work.' },
  skyHint: { zh: '拖曳天空可以平移，拉動一顆星它會彈回來；點一顆星看它的故事。鍵盤：Tab 選星，方向鍵平移，Home 回到原位。', en: 'Drag the sky to pan, pull a star and it springs back; choose a star to read about it. Keyboard: Tab between stars, arrow keys pan, Home recentres.' },
  figureName: { zh: '鶴座 · The Crane', en: 'The Crane · 鶴座' },
  unlit: { zh: '{n} 個位置尚未點亮', en: '{n} positions still unlit' },
  stars: { zh: '{n} 顆星', en: '{n} stars' },
  star: { zh: '{n} 顆星', en: '{n} star' },
  plate: { zh: '圖版', en: 'Plate' },
  indexPlates: { zh: '索引圖版', en: 'Index plates' },
  indexLead: { zh: '所有作品，依圖版編號排列。可以搜尋、篩選、重排。', en: 'Every project, arranged as numbered plates. Search, filter and re-order as you like.' },
  ephemeris: { zh: '軌道曆', en: 'Ephemeris' },
  ephemerisLead: { zh: '一條時間的河，分成三道水流：學歷、經歷、比賽。點一站看細節；還沒測定的，先畫虛線。', en: 'A river of time in three streams: education, experience, competitions. Open a stop for its details; positions not yet fixed are drawn dotted.' },
  river: { zh: '時間之河', en: 'River of time' },
  source: { zh: '源頭', en: 'Source' },
  now: { zh: '此刻', en: 'Now' },
  prevStop: { zh: '上一站', en: 'Previous stop' },
  nextStop: { zh: '下一站', en: 'Next stop' },
  stopHint: { zh: '點河上的一站看細節。鍵盤：Tab 選站，Enter 打開，Esc 關閉。', en: 'Choose a stop on the river for its details. Keyboard: Tab between stops, Enter opens, Esc closes.' },
  details: { zh: '細節', en: 'Details' },
  link: { zh: '連結', en: 'Link' },
  notFixed: { zh: '位置尚未測定', en: 'Position not yet fixed' },
  closeUp: { zh: '特寫圖版', en: 'Close-up plates' },
  closeUpLead: { zh: '把望遠鏡對準幾件主要作品，看清楚一點。', en: 'The telescope turned on a few main works, to see them a little closer.' },
  looseLeaf: { zh: '散頁', en: 'Loose leaf' },
  notFound: { zh: '這一頁不在圖冊裡。', en: 'This leaf is not in the atlas.' },
  backHome: { zh: '回到星圖', en: 'Back to the sky' },
  catalogue: { zh: '星表', en: 'Catalogue' },
  constellation: { zh: '星座', en: 'Constellation' },
  constellations: { zh: '星座', en: 'Constellations' },
  added: { zh: '收錄', en: 'Catalogued' },
  kind: { zh: '類型', en: 'Kind' },
  notes: { zh: '觀測筆記', en: 'Observing notes' },
  observer: { zh: '觀測者', en: 'The observer' },
  below: { zh: '往下看', en: 'Read on' },
  detail: { zh: '星的資料', en: 'About this star' },
  skipSky: { zh: '跳過星圖', en: 'Skip the sky' },
  starList: { zh: '星圖上的作品清單', en: 'Projects on the map' },
  'type.hosted': { zh: '線上作品', en: 'Hosted work' },
  'type.repo': { zh: '程式庫', en: 'Repository' },
  'type.game': { zh: '遊戲', en: 'Game' },
  'type.external': { zh: '外部連結', en: 'External link' },
  magnitude: { zh: '主星', en: 'Principal star' },
};

/** 穩定的 32 位元雜湊，讓每件作品每次都落在同一個位置。 */
export function hash(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** 從種子取 0..1 的穩定亂數序列。 */
export function rng(seed) {
  let s = hash(seed) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
export const roman = n => ROMAN[n] ?? String(n);

export const categoryLabel = (site, id) => site.t(site.categories.find(c => c.id === id)?.label ?? { zh: id, en: id });
export const kindLabel = (site, p) => site.t(copy[`type.${p.type}`] ?? copy['type.external']);

const pageFile = location.pathname.split('/').pop() || 'index.html';
const currentId = () => new URLSearchParams(location.search).get('id');

/** 頁首：圖冊名、頁面選單（來自 site.pages）、語言切換。 */
export function header(site, activeId) {
  const nav = el('nav', { class: 'top-nav', 'aria-label': 'Site' });
  const langBtn = el('button', { type: 'button', class: 'lang', onclick: () => site.toggleLang() });
  const brand = el('a', { class: 'brand', href: 'index.html' },
    el('span', { class: 'brand-name' }, site.name),
    el('span', { class: 'brand-sub' }));
  const head = el('header', { class: 'top' }, brand, nav, langBtn);
  site.onLang(() => {
    brand.querySelector('.brand-sub').textContent = site.t(copy.atlas);
    langBtn.textContent = site.t('language');
    langBtn.setAttribute('aria-label', site.t('language'));
    nav.replaceChildren(...site.pages.map(p => {
      const file = p.file.split('?')[0];
      const here = p.id === activeId || (file === pageFile && (!p.file.includes('?id=') || p.file.endsWith('id=' + currentId())));
      return el('a', { href: p.file, 'aria-current': here ? 'page' : null }, site.t(p.label));
    }));
  });
  return head;
}

/** 頁尾：名字與 GitHub。 */
export function footer(site) {
  const foot = el('footer', { class: 'foot' },
    el('span', { class: 'rule' }),
    el('p', {}, el('span', {}, site.name), ' · ', el('a', { ...linkAttrs(site, site.github) }, 'GitHub')));
  return foot;
}

/** 沒有封面時畫的小星座：幾顆星依種子落位、用細線連起來，邊上有刻度。 */
export function glyph(project, w = 320, h = 200) {
  const next = rng(project.slug);
  const n = 5 + Math.floor(next() * 4);
  const pts = Array.from({ length: n }, () => ({ x: 28 + next() * (w - 56), y: 24 + next() * (h - 48), r: 1.2 + next() * 2.4 }));
  pts.sort((a, b) => a.x - b.x);
  const svg = el('svg', { class: 'glyph', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true', focusable: 'false' });
  const ticks = el('g', { class: 'glyph-ticks' });
  for (let x = 20; x < w; x += 20) ticks.append(el('line', { x1: x, y1: 0, x2: x, y2: x % 60 === 0 ? 7 : 3 }), el('line', { x1: x, y1: h, x2: x, y2: h - (x % 60 === 0 ? 7 : 3) }));
  for (let y = 20; y < h; y += 20) ticks.append(el('line', { x1: 0, y1: y, x2: y % 60 === 0 ? 7 : 3, y2: y }), el('line', { x1: w, y1: y, x2: w - (y % 60 === 0 ? 7 : 3), y2: y }));
  const faint = el('g', { class: 'glyph-dust' });
  for (let i = 0; i < 26; i++) faint.append(el('circle', { cx: next() * w, cy: next() * h, r: 0.6 + next() * 0.6 }));
  const lines = el('polyline', { class: 'glyph-line', points: pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') });
  const stars = el('g', { class: 'glyph-stars' }, pts.map((p, i) => el('g', {},
    el('circle', { cx: p.x, cy: p.y, r: p.r }),
    i === 0 || p.r > 3 ? el('path', { d: `M${p.x} ${p.y - p.r * 3}V${p.y + p.r * 3}M${p.x - p.r * 3} ${p.y}H${p.x + p.r * 3}` }) : null)));
  svg.append(ticks, faint, lines, stars);
  return svg;
}

/** 一張圖版卡：封面（或畫的星座）、編號、標題、摘要、標籤、連結。plate 給編號就印在角落。 */
export function card(site, project, plate) {
  const title = site.t(project.title);
  const figure = el('figure', { class: 'plate-figure' },
    project.cover ? el('img', { src: project.cover, alt: '', loading: 'lazy' }) : glyph(project),
    el('figcaption', { class: 'plate-corner' }, plate ? `${site.t(copy.plate)} ${roman(plate)}` : categoryLabel(site, project.category)));
  return el('article', { class: 'plate' + (project.focus ? ' is-focus' : '') },
    figure,
    el('div', { class: 'plate-body' },
      el('p', { class: 'plate-meta' },
        el('span', {}, categoryLabel(site, project.category)),
        project.added ? el('time', { datetime: project.added }, project.added) : null),
      el('h3', { class: 'plate-title' }, el('a', { class: 'plate-link', ...linkAttrs(site, project) }, title)),
      el('p', { class: 'plate-summary' }, site.t(project.summary)),
      el('ul', { class: 'tags', 'aria-label': site.t('tags') }, project.tags.map(t => el('li', {}, t))),
      el('p', { class: 'plate-actions' },
        el('a', { class: 'btn', ...linkAttrs(site, project) }, site.t('open')),
        project.repo && project.repo !== project.url ? el('a', { class: 'btn ghost', ...linkAttrs(site, project.repo) }, site.t('source')) : null)));
}

/** 把版面設定裡這一頁的板塊放進 host；每次換語言重畫。 */
export function mountBlocks(site, pageId, host) {
  site.onLang(() => {
    const page = pageId ? site.page(pageId) : site.page();
    host.replaceChildren(...renderBlocks(site, page, p => card(site, p)));
    host.hidden = !host.childElementCount;
  });
}

/** 每一頁共用的骨架：頁首、主內容、頁尾。 */
export function shell(site, activeId) {
  document.body.prepend(header(site, activeId));
  document.body.append(footer(site));
}
