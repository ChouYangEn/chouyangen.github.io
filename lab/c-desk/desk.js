// Design C shared view code: header tape, index cards, generated covers, paper sheets. Content always comes from core/site.js.
import { el, linkAttrs, renderBlocks } from '../../core/site.js';
export { el, linkAttrs, renderBlocks };

/** Theme-only copy (room names, captions). Never project or profile text. */
export const copy = {
  tagline: { zh: '夜裡的工作桌', en: 'A work desk, late at night' },
  hint: { zh: '搖一搖書包，東西會掉出來。桌上的東西都能點開，也能拿起來丟。', en: 'Shake the backpack and things tumble out. Everything opens with a click, and you can toss things about.' },
  bag: { zh: '書包', en: 'Backpack' },
  bagHint: { zh: '搖一搖', en: 'shake it' },
  bagEmpty: { zh: '空了', en: 'empty' },
  spilled: { zh: '都掉出來了。', en: 'Everything is out.' },
  lamp: { zh: '檯燈', en: 'Desk lamp' },
  lampHint: { zh: '點一下開關，拉一下燈頭會晃', en: 'click to switch it, pull the head to make it swing' },
  lampOn: { zh: '燈開了。', en: 'Lamp on.' },
  lampOff: { zh: '燈關了。', en: 'Lamp off.' },
  hintTouch: { zh: '點一下或左右搖書包，東西會掉出來；點桌上的東西就能打開。', en: 'Tap or wiggle the backpack and things tumble out; tap anything to open it.' },
  tidy: { zh: '收拾桌面', en: 'Tidy up' },
  tidied: { zh: '收好了。', en: 'All tidy.' },
  deskLabel: { zh: '桌面上的東西', en: 'Things on the desk' },
  idCard: { zh: '識別證：關於我', en: 'ID card: about me' },
  drawer: { zh: '抽屜', en: 'Drawer' },
  notebook: { zh: '筆記本', en: 'Notebook' },
  folder: { zh: '專案資料夾', en: 'Project folder' },
  pinned: { zh: '釘著的紙', en: 'Pinned sheet' },
  openObj: { zh: '打開', en: 'Open' },
  nudge: { zh: '方向鍵可以移動', en: 'Arrow keys move it' },
  keptHere: { zh: '放在這張桌上的', en: 'Kept on this desk' },
  catalog: { zh: '卡片櫃', en: 'Card catalog' },
  galleryLead: { zh: '每件作品一張索引卡。抽出來看看。', en: 'One index card per project. Pull one out.' },
  journeyLead: { zh: '一本還在寫的筆記本。', en: 'A notebook still being written.' },
  focusLead: { zh: '攤開在桌上的資料夾。', en: 'Folders open on the desk.' },
  facts: { zh: '檔案資料', en: 'On file' },
  notes: { zh: '手記', en: 'Notes' },
  category: { zh: '分類', en: 'Category' },
  added: { zh: '收錄', en: 'Added' },
  kind: { zh: '形式', en: 'Form' },
  type: { hosted: { zh: '網頁作品', en: 'Web app' }, repo: { zh: '程式庫', en: 'Repository' }, game: { zh: '遊戲', en: 'Game' } },
  pageMissing: { zh: '這張紙不在桌上。', en: 'That sheet is not on this desk.' },
  backHome: { zh: '回到桌面', en: 'Back to the desk' },
  period: { zh: '期間', en: 'When' },
  tagsOf: { zh: '標籤', en: 'Tags' },
  github: { zh: 'GitHub 上的我', en: 'Me on GitHub' },
  cardFor: { zh: '索引卡', en: 'Index card' },
  // the notebook on the journey page
  page: { zh: '頁', en: 'Page' },
  bookRole: { zh: '筆記本', en: 'notebook' },
  prevPage: { zh: '上一頁', en: 'Previous' },
  nextPage: { zh: '下一頁', en: 'Next' },
  blankPage: { zh: '這一頁還空著。', en: 'This page is still blank.' },
  more: { zh: '相關連結', en: 'Related link' },
  keysHint: { zh: '← → 方向鍵也能翻頁', en: 'Arrow keys turn the pages too' },
  swipeHint: { zh: '左右滑動翻頁', en: 'Swipe sideways to turn the page' },
  // the pencil on the desk
  pencil: { zh: '鉛筆', en: 'Pencil' },
  pencilHint: { zh: '拿起來就能在桌上畫畫', en: 'pick it up to draw on the desk' },
  pencilUp: { zh: '拿起鉛筆了，在桌上畫畫吧。', en: 'Pencil in hand. Draw on the desk.' },
  pencilDown: { zh: '鉛筆放下了。', en: 'Pencil put down.' },
  putDown: { zh: '放下鉛筆', en: 'Put down' },
  unexplored: { zh: '還沒玩過', en: 'not yet explored' },
};

/** Header: name on a strip of label tape, pages from site.pages, language toggle that stays on this page. */
export function renderHeader(site, root = document.querySelector('header.tape')) {
  const here = location.pathname.split('/').pop() || 'index.html';
  const pageId = new URLSearchParams(location.search).get('id');
  root.replaceChildren(
    el('a', { class: 'brand', href: 'index.html' }, site.name, el('small', {}, site.t(copy.tagline))),
    el('nav', { 'aria-label': 'pages' },
      site.pages.map(p => {
        const file = p.file.split('?')[0];
        const current = file === here && (!p.file.includes('?id=') || p.file.endsWith(`id=${pageId}`));
        return el('a', { href: p.file, 'aria-current': current ? 'page' : null }, site.t(p.label));
      }),
      el('button', { type: 'button', class: 'lang', onclick: () => site.toggleLang() }, site.t('language'))));
}

export function renderFooter(site, root = document.querySelector('footer.edge')) {
  if (!root) return;
  root.replaceChildren(
    el('span', {}, site.name),
    el('a', { ...linkAttrs(site, site.github) }, site.t(copy.github)));
}

const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Generated cover for projects with cover: null. A rubber stamp with a motif per category and a pattern from the slug. */
export function stampArt(site, project) {
  const h = hash(project.slug);
  const rot = (h % 11) - 5;
  const initial = project.title.en.replace(/[^A-Za-z0-9]/g, '').slice(0, 1) || project.title.en.slice(0, 1);
  const motifs = {
    product: el('g', { stroke: '#c9574d', fill: 'none', 'stroke-width': 3 },
      el('path', { d: 'M40 70 L80 50 L120 70 L120 120 L80 140 L40 120 Z' }), el('path', { d: 'M40 70 L80 90 L120 70 M80 90 L80 140' })),
    tool: el('g', { stroke: '#c9574d', fill: 'none', 'stroke-width': 3 },
      el('circle', { cx: 84, cy: 94, r: 24 }), el('circle', { cx: 84, cy: 94, r: 8 }),
      Array.from({ length: 8 }, (_, i) => el('rect', { x: 79, y: 56, width: 10, height: 14, rx: 2, transform: `rotate(${i * 45} 84 94)` }))),
    library: el('g', { stroke: '#c9574d', fill: 'none', 'stroke-width': 3 },
      el('rect', { x: 44, y: 56, width: 22, height: 84 }), el('rect', { x: 70, y: 48, width: 22, height: 92 }), el('path', { d: 'M96 60 l24 -6 l10 86 l-24 6 Z' })),
    play: el('g', { stroke: '#c9574d', fill: 'none', 'stroke-width': 3 },
      el('rect', { x: 46, y: 56, width: 76, height: 76, rx: 12, transform: 'rotate(-8 84 94)' }),
      el('g', { fill: '#c9574d', stroke: 'none' }, el('circle', { cx: 66, cy: 78, r: 6 }), el('circle', { cx: 84, cy: 94, r: 6 }), el('circle', { cx: 102, cy: 110, r: 6 }))),
  };
  const dots = [];
  for (let i = 0; i < 18; i++) {
    const a = ((h >> (i % 7)) * (i + 3)) % 360;
    dots.push(el('circle', { cx: 190 + Math.cos(a / 57.3) * (48 + (i % 4) * 11), cy: 100 + Math.sin(a / 57.3) * (48 + (i % 4) * 11), r: 2.2 + (i % 3), fill: i % 3 ? '#d9f23a' : '#c9574d', opacity: .8 }));
  }
  return el('svg', { class: 'stamp-art', viewBox: '0 0 320 200', role: 'img', 'aria-label': site.t(project.title) },
    el('rect', { width: 320, height: 200, fill: '#eadfc8' }),
    el('g', { transform: `rotate(${rot} 84 94)` },
      el('rect', { x: 24, y: 36, width: 120, height: 116, rx: 10, fill: 'none', stroke: '#c9574d', 'stroke-width': 3, 'stroke-dasharray': h % 2 ? '0' : '10 5', opacity: .85 }),
      motifs[project.category] ?? motifs.tool),
    el('g', { transform: 'translate(0 0)' }, dots),
    el('text', { x: 296, y: 172, 'text-anchor': 'end', 'font-size': 96, 'font-weight': 300, 'font-style': 'italic', fill: '#2a1a24', opacity: .85 }, initial));
}

/** One index card. Used by the gallery, by project blocks and by the focus page's shelf. */
export function card(site, project) {
  const category = site.categories.find(c => c.id === project.category);
  return el('article', { class: 'paper icard', 'aria-label': `${site.t(copy.cardFor)}: ${site.t(project.title)}` },
    el('span', { class: 'cat' }, category ? site.t(category.label) : project.category),
    el('span', { class: 'added' }, project.added ?? ''),
    el('div', { class: 'cover' }, project.cover ? el('img', { src: project.cover, alt: '', loading: 'lazy' }) : stampArt(site, project)),
    el('h3', {}, el('a', linkAttrs(site, project), site.t(project.title))),
    el('p', { class: 'summary' }, site.t(project.summary)),
    el('div', { class: 'tags' }, project.tags.map(t => el('span', { class: 'tag-chip' }, t))),
    el('div', { class: 'foot' },
      el('a', { class: 'btn', ...linkAttrs(site, project) }, site.t('open')),
      project.repo && el('a', { class: 'src', ...linkAttrs(site, project.repo) }, site.t('source'))));
}

/** A paper sheet that something on the desk opens into. Returns the dialog. */
export function openSheet(site, label, ...content) {
  const dialog = el('dialog', { class: 'sheet', 'aria-label': label });
  const paper = el('div', { class: 'paper redline' },
    el('button', { type: 'button', class: 'close', onclick: () => dialog.close() }, site.t('close')),
    ...content);
  dialog.append(paper);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/** The sheet for one project: title, category stamp, summary, tags, open and source. */
export function projectSheet(site, project) {
  const category = site.categories.find(c => c.id === project.category);
  return openSheet(site, site.t(project.title),
    category && el('span', { class: 'stamp' }, site.t(category.label)),
    el('h2', {}, site.t(project.title)),
    el('p', {}, site.t(project.summary)),
    el('div', { class: 'tags' }, project.tags.map(t => el('span', { class: 'tag-chip' }, t))),
    el('div', { class: 'actions' },
      el('a', { class: 'btn', ...linkAttrs(site, project) }, site.t('open')),
      project.repo && el('a', { class: 'btn ghost', ...linkAttrs(site, project.repo) }, site.t('source'))));
}

/** The ID card opens into the introduction: photo slot, name, intro, about, GitHub. */
export function introSheet(site) {
  return openSheet(site, site.t(copy.idCard),
    el('div', { class: 'photo' }, site.photo ? el('img', { src: site.photo, alt: site.name }) : site.t('photo')),
    el('span', { class: 'stamp' }, site.t(copy.idCard)),
    el('h2', {}, site.name),
    el('p', {}, site.t(site.intro)),
    el('p', { class: 'muted' }, site.t(site.about)),
    el('div', { class: 'actions' },
      el('a', { class: 'btn', href: 'gallery.html' }, site.t('seeAll')),
      el('a', { class: 'btn ghost', ...linkAttrs(site, site.github) }, 'GitHub')));
}

/** Appends the page's owner-made blocks to main, inside a .blocks wrapper. */
export function mountBlocks(site, pageId, main) {
  main.querySelector('.blocks')?.remove();
  const nodes = renderBlocks(site, site.page(pageId), p => card(site, p));
  if (nodes.length) main.append(el('div', { class: 'blocks' }, nodes));
}

/** Core pages have fixed files; anything else with show:true is an owner-made page shown as a pinned sheet. */
export const CORE_PAGES = ['home', 'journey', 'gallery', 'focus'];
export const customPages = site => site.pages.filter(p => !CORE_PAGES.includes(p.id));
