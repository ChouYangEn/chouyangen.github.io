// Chapters — shared view code for this design. Content and behaviour come from core/site.js; this file only draws.
// The story is told stage by stage: each stage is a layered scene (sky, far hills, props, ground) carrying a bento grid of tiles.
// An elevator on the side marks the stage you are on. Night by default; a toggle opens a circle of daylight from where you clicked.
import { el, linkAttrs, renderBlocks, reducedMotion } from '../../core/site.js';
export { el, linkAttrs, reducedMotion };

const THEME_KEY = 'chapters-theme';
const THEME_COLOR = { dark: '#111214', light: '#efeeea' };
window.__motion = true;   // the inline head script drops html.anim if this module never arrives

export const copy = {
  theme: { zh: '章節', en: 'Chapters' },
  skip: { zh: '跳到主要內容', en: 'Skip to main content' },
  stages: { zh: '關卡', en: 'Stages' },
  stage: { zh: 'STAGE', en: 'STAGE' },
  toLight: { zh: '切成白天', en: 'Switch to day' }, toDark: { zh: '切成晚上', en: 'Switch to night' },
  themeTileLight: { zh: '按這格，把關卡切成白天。', en: 'Tap here to turn the stages to day.' },
  themeTileDark: { zh: '按這格，把關卡切成晚上。', en: 'Tap here to turn the stages to night.' },
  // stage names
  s1: { zh: '起點', en: 'Start' }, s2: { zh: '作品', en: 'Work' }, s3: { zh: '最近', en: 'Lately' }, s4: { zh: '經歷', en: 'Path' }, s5: { zh: '終點', en: 'Goal' },
  // stage 1
  hi: { zh: '嗨，我是', en: 'Hi, I am' },
  latestAdded: { zh: '最近加入', en: 'Latest' },
  nowLabel: { zh: '正在做', en: 'Now' },
  contactMe: { zh: '聯絡我', en: 'Contact me' }, aboutMe: { zh: '關於我', en: 'About me' },
  madeThings: { zh: '做過的東西', en: 'Things made' }, piece: { zh: '件', en: '' },
  countNote: { zh: '產品、小工具、函式庫，和好玩的東西。', en: 'Products, tools, libraries, and things made for fun.' },
  photoTodo: { zh: '照片待補', en: 'Photo to be added' },
  photoCap: { zh: '完整的自我介紹', en: 'The longer introduction' },
  // stage 2
  pickTitle: { zh: '挑幾件做過的東西給你看看', en: 'A few things I have made' },
  allN: { zh: '全部 {n} 件', en: 'All {n}' },
  openIt: { zh: '打開', en: 'Open' }, play: { zh: '開始玩', en: 'Play' }, source: { zh: '原始碼', en: 'Source' },
  byCategory: { zh: '分類', en: 'By category' }, piecesN: { zh: '{n} 件', en: '{n}' },
  // stage 3
  latelyTitle: { zh: '最近在動的東西', en: 'What has moved lately' },
  logTitle: { zh: '加入紀錄', en: 'Additions' },
  logRange: { zh: '{from} 到 {to}，{weeks} 週', en: '{from} to {to}, {weeks} weeks' },
  logNote: { zh: '有新作品加入這個網站的日子（依作品的加入日期）。', en: 'Days a project was added to this site (by its added date).' },
  heatLabel: { zh: '最近 {weeks} 週有作品加入的日子', en: 'Days with a project added in the last {weeks} weeks' },
  less: { zh: '少', en: 'Less' }, more: { zh: '多', en: 'More' },
  hereTitle: { zh: '在這裡就能打開', en: 'Opens right here' },
  hereNote: { zh: '放在這個網站上的作品', en: 'Projects hosted on this site' },
  nProjects: { zh: '件作品', en: 'projects' }, nCategories: { zh: '個類別', en: 'categories' }, nHosted: { zh: '件可在站內打開', en: 'open on this site' }, nClips: { zh: '件有預覽短片', en: 'with a clip' },
  // stage 4
  pathTitle: { zh: '走過的路，和常用的工具', en: 'The road so far, and the tools' },
  fullPath: { zh: '完整經歷', en: 'Full journey' },
  pathTile: { zh: '經歷', en: 'Experience' },
  todo: { zh: '待補', en: 'To be added' },
  todoN: { zh: '{n} 筆待補', en: '{n} to be added' },
  toolsTitle: { zh: '作品用到的東西', en: 'What the projects use' },
  toolsNote: { zh: '從作品的標籤整理出來；數字是用到的件數。', en: 'Gathered from the project tags; the number is how many projects use it.' },
  // stage 5
  goalTitle: { zh: '走到這裡了，一起做點什麼？', en: 'You made it. Shall we build something?' },
  goalText: { zh: '合作、工作機會、對作品的回饋或 bug，都歡迎到 GitHub 找我。', en: 'Collaboration, work, feedback on a project or a bug: find me on GitHub.' },
  onGitHub: { zh: '到 GitHub 找我', en: 'Find me on GitHub' },
  copyMail: { zh: '複製 Email', en: 'Copy email' }, copied: { zh: '已複製', en: 'Copied' },
  brandLine: { zh: '把複雜的想法，變成真正能運作的東西。', en: 'Turning complicated ideas into things that actually run.' },
  pages: { zh: '頁面', en: 'Pages' }, elsewhere: { zh: '其他地方', en: 'Elsewhere' }, thisSite: { zh: '這個網站', en: 'This site' },
  otherStyles: { zh: '其他版型', en: 'Other designs' }, mainSite: { zh: '正式首頁', en: 'Main site' },
  colophon: { zh: '內容來自同一份資料；畫面與場景都是自己畫的。', en: 'Content from one shared data file; the scenes are hand-drawn.' },
  thanks: { zh: '謝謝你走完這一趟', en: 'Thanks for walking through' },
  backToStart: { zh: '回到第 1 關', en: 'Back to stage 1' },
  // journey (the expanded about page)
  meRole: { zh: '做系統、做 AI agent、做好玩的小東西', en: 'Systems, AI agents, and small things for fun' },
  here: { zh: '這裡是完整版', en: 'This is the long version' },
  findMe: { zh: '找到我', en: 'Find me' },
  skills: { zh: '會的東西', en: 'What I use' },
  made: { zh: '做的東西', en: 'Things made' },
  seeWall: { zh: '看作品牆', en: 'See the wall' },
  entryTodo: { zh: '這一筆還沒寫上去。', en: 'This entry is not written yet.' },
  link: { zh: '相關連結', en: 'Related link' },
  // gallery (the works wall)
  wallTitle: { zh: '做過的東西', en: 'Things made' },
  wallLead: { zh: '所有作品。停在卡片上會多看到一點；手機點一下。', en: 'Every project. Rest on a card to see more; tap on a phone.' },
  peekHint: { zh: '停在卡片上可以多看一點', en: 'Rest on a card to see more' },
  total: { zh: '全部', en: 'All' },
  searchPh: { zh: '搜尋', en: 'Search' },
  category: { zh: '類別', en: 'Category' },
  // focus
  focusLead: { zh: '一次讀一件作品。停在圖上會播一小段短片，點一下打開。', en: 'One project at a time. Rest on the picture to play a short clip, click to open.' },
  kind: { zh: '形式', en: 'Form' }, where: { zh: '在哪裡', en: 'Where' }, added: { zh: '加入日期', en: 'Added' }, tagsLabel: { zh: '標籤', en: 'Tags' },
  external: { zh: '外部連結', en: 'External' }, hosted: { zh: '在這個網站上', en: 'Hosted here' },
  types: { hosted: { zh: '網頁作品', en: 'Web app' }, repo: { zh: '程式庫', en: 'Repository' }, game: { zh: '小遊戲', en: 'Game' } },
  caseNotes: { zh: '案例筆記', en: 'Case notes' },
  problem: { zh: '問題', en: 'The problem' }, approach: { zh: '做法', en: 'The approach' }, result: { zh: '結果', en: 'What came of it' },
  // page
  notFound: { zh: '沒有這一頁。', en: 'There is no such page.' },
  backHome: { zh: '回到首頁', en: 'Back to the start' },
};

/* ---------- small helpers ---------- */
export const isTodo = entry => entry.placeholder || (!entry.summary && !entry.org && !entry.from && !entry.to);
export const latestFirst = (a, b) => (b.added ?? '') < (a.added ?? '') ? -1 : (b.added ?? '') > (a.added ?? '') ? 1 : 0;
export const categoryOf = (site, p) => { const c = site.categories.find(c => c.id === p.category); return c ? site.t(c.label) : p.category; };
/** Optional fields this design can read; all may be missing. Nothing is invented when they are. */
export const extra = site => ({
  now: site.now && typeof site.now === 'object' ? site.now : null,
  principles: Array.isArray(site.principles) ? site.principles.filter(p => p?.title || p?.text) : [],
  skills: Array.isArray(site.skills) ? site.skills.filter(s => s?.items?.length) : [],
  contact: site.contact && typeof site.contact === 'object' ? site.contact : null,
});
const svg = (viewBox, inner, attrs = {}) => { const s = el('svg', { viewBox, 'aria-hidden': 'true', focusable: 'false', ...attrs }); s.innerHTML = inner; return s; };
export const icons = {
  github: () => svg('0 0 24 24', '<path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/>'),
  arrow: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6"/>'),
  up: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M7 17L17 7M9 7h8v8"/>'),
  sun: () => svg('0 0 24 24', '<circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>'),
  moon: () => svg('0 0 24 24', '<path fill="currentColor" d="M14.5 2.5a9.5 9.5 0 1 0 7 15.5A8 8 0 0 1 14.5 2.5z"/>'),
  search: () => svg('0 0 24 24', '<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 16l5 5"/>'),
  grid: () => svg('0 0 24 24', '<rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor" opacity=".55"/><rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor" opacity=".3"/>'),
};

/* ---------- theme (night by default; the choice is remembered; a circle of the new theme opens from the click point) ---------- */
export function currentTheme() { return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'; }
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* not allowed to store: the choice lasts for this page only */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
  for (const fn of themeListeners) fn(theme);
}
const themeListeners = new Set();
export const onTheme = fn => { themeListeners.add(fn); return () => themeListeners.delete(fn); };
/** Switch theme; x,y is where the click happened, so the new theme grows from there. Falls back to a plain switch. */
export function toggleTheme(x = innerWidth / 2, y = innerHeight / 2) {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  const root = document.documentElement;
  if (!document.startViewTransition || reducedMotion() || document.hidden) { applyTheme(next); return; }
  const vt = document.startViewTransition(() => applyTheme(next));
  vt.ready.then(() => {
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 700, easing: 'cubic-bezier(.3, .8, .3, 1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => {});
}
const clickPoint = (node, e) => e.clientX || e.clientY ? [e.clientX, e.clientY] : (b => [b.left + b.width / 2, b.top + b.height / 2])(node.getBoundingClientRect());
export const themeClick = node => e => toggleTheme(...clickPoint(node, e));

/* ---------- motion: html.anim is set by the inline head script; pause everything while the tab is hidden ---------- */
document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('paused', document.hidden));
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', e => { if (e.matches) document.documentElement.classList.remove('anim'); });

/* ---------- the site chrome: pill logo, pill nav, language and theme ---------- */
export function mountChrome(site, { pageId } = {}) {
  const t = (k, v) => site.t(k, v);
  const skip = el('a', { class: 'skip', href: '#main' }, t(copy.skip));
  const nav = el('nav', { class: 'navp', 'aria-label': 'Site' });
  const themeBtn = el('button', { class: 'theme-toggle', type: 'button' });
  themeBtn.addEventListener('click', themeClick(themeBtn));
  const langBtn = el('button', { class: 'lang-switch', type: 'button', onclick: () => site.toggleLang() });
  const header = el('header', { class: 'site-header' },
    el('div', { class: 'box header-inner' },
      el('a', { class: 'logo', href: 'index.html' }, site.name, el('span', { class: 'dot-mark' }, '.')),
      nav,
      el('div', { class: 'header-tools' }, langBtn, themeBtn)));
  const labelTheme = () => {
    const dark = currentTheme() === 'dark';
    themeBtn.replaceChildren(dark ? icons.sun() : icons.moon());
    themeBtn.setAttribute('aria-label', t(dark ? copy.toLight : copy.toDark));
    themeBtn.title = t(dark ? copy.toLight : copy.toDark);
  };
  site.onLang(() => {
    nav.replaceChildren(...site.pages.map(p => el('a', { href: p.file, 'aria-current': p.id === pageId ? 'page' : null }, t(p.label))));
    langBtn.textContent = t('language');
    langBtn.setAttribute('lang', site.lang === 'zh' ? 'en' : 'zh-Hant');
    labelTheme();
  });
  onTheme(labelTheme);
  document.body.prepend(skip, header);
  return header;
}

/* ---------- the scene behind a stage: sky (sun/moon/clouds/stars), far hills, props on the ground, the ground ---------- */
const hills = (n, h) => {
  const seed = n * 7919;
  const pts = Array.from({ length: 9 }, (_, i) => `${i * 40},${h - 10 - ((seed * (i + 3)) % 23)}`).join(' ');
  const pts2 = Array.from({ length: 9 }, (_, i) => `${i * 40 + 20},${h - 2 - ((seed * (i + 5)) % 15)}`).join(' ');
  return svg(`0 0 320 ${h}`, `<polyline class="hill" points="0,${h} ${pts} 320,${h}"/><polyline class="hill-2" points="-20,${h} ${pts2} 340,${h}"/>`, { preserveAspectRatio: 'none' });
};
const PROPS = {
  tree: () => svg('0 0 60 90', '<rect class="trunk" x="26" y="58" width="8" height="32" rx="2"/><polygon class="leaf" points="30,4 56,54 4,54"/><polygon class="leaf-2" points="30,22 50,56 10,56"/>'),
  tree2: () => svg('0 0 60 90', '<rect class="trunk" x="27" y="52" width="6" height="38" rx="2"/><circle class="leaf" cx="30" cy="34" r="26"/><circle class="leaf-2" cx="40" cy="28" r="12"/>'),
  flowers: () => svg('0 0 80 40', '<rect class="stem" x="12" y="18" width="3" height="22"/><rect class="stem" x="38" y="12" width="3" height="28"/><rect class="stem" x="62" y="20" width="3" height="20"/><circle class="flower" cx="13.5" cy="14" r="7"/><circle class="flower" cx="39.5" cy="8" r="8"/><circle class="flower" cx="63.5" cy="16" r="6"/>'),
  rock: () => svg('0 0 40 24', '<path class="rock" d="M2 24 Q6 6 18 4 Q32 2 38 24 Z"/>'),
  cactus: () => svg('0 0 40 70', '<rect class="cactus" x="14" y="4" width="12" height="66" rx="6"/><rect class="cactus" x="2" y="26" width="8" height="22" rx="4"/><rect class="cactus" x="2" y="40" width="14" height="8" rx="4"/><rect class="cactus" x="30" y="16" width="8" height="26" rx="4"/><rect class="cactus" x="24" y="34" width="14" height="8" rx="4"/>'),
  boat: () => svg('0 0 60 44', '<path class="boat" d="M2 32 L58 32 L50 44 L10 44 Z"/><rect class="trunk" x="29" y="4" width="3" height="28"/><polygon class="sail" points="32,6 52,28 32,28"/>'),
  reeds: () => svg('0 0 60 70', '<rect class="reed" x="10" y="10" width="3" height="60" rx="1"/><rect class="reed" x="24" y="0" width="3" height="70" rx="1"/><rect class="reed" x="40" y="16" width="3" height="54" rx="1"/><ellipse class="trunk" cx="11.5" cy="12" rx="3" ry="8"/><ellipse class="trunk" cx="25.5" cy="4" rx="3" ry="8"/><ellipse class="trunk" cx="41.5" cy="18" rx="3" ry="8"/>'),
  lamp: () => svg('0 0 30 90', '<rect class="post" x="13" y="14" width="4" height="76"/><rect class="post" x="6" y="8" width="18" height="8" rx="2"/><circle class="lamp" cx="15" cy="12" r="6"/>'),
};
const prop = (kind, style, extraClass = '') => el('span', { class: `prop prop-${kind} ${extraClass}`.trim(), style }, PROPS[kind]());
const SCENES = {
  1: { body: el => el('span', { class: 'sun sun-rise' }), clouds: ['width:210px;left:3%;top:120px', 'width:120px;left:21%;top:48px', 'width:180px;left:78%;top:40px', 'width:100px;left:52%;top:26px'],
    on: [['tree', 'width:150px;left:calc(50% - 712px)'], ['flowers', 'width:96px;right:calc(50% - 700px)'], ['rock', 'width:42px;left:calc(50% + 120px)'], ['flowers', 'width:80px;left:calc(50% - 330px)'], ['flowers', 'width:60px;right:14px', 'lv-m']] },
  2: { body: el => el('span', { class: 'sun sun-noon' }), clouds: ['width:130px;left:8%;top:60px', 'width:170px;left:70%;top:150px', 'width:90px;left:40%;top:30px'],
    on: [['tree2', 'width:136px;right:calc(50% - 734px)'], ['flowers', 'width:100px;left:calc(50% - 700px)'], ['flowers', 'width:70px;left:calc(50% + 180px)'], ['flowers', 'width:64px;left:14px', 'lv-m']] },
  3: { body: el => el('span', { class: 'sun sun-set' }), clouds: ['width:120px;left:12%;top:70px', 'width:150px;left:58%;top:40px'],
    on: [['cactus', 'width:48px;left:calc(50% - 680px)'], ['cactus', 'width:40px;right:calc(50% - 650px)'], ['rock', 'width:42px;left:calc(50% + 120px)'], ['cactus', 'width:32px;right:18px', 'lv-m']] },
  4: { body: el => el('span', { class: 'moon moon-dusk' }), clouds: ['width:150px;left:6%;top:50px', 'width:120px;left:64%;top:90px'],
    on: [['boat', 'width:60px;right:calc(50% - 690px);bottom:14px'], ['reeds', 'width:72px;left:calc(50% - 700px)'], ['reeds', 'width:48px;left:12px', 'lv-m']] },
  5: { body: el => el('span', { class: 'moon moon-night' }), clouds: [],
    on: [['lamp', 'width:30px;left:calc(50% - 640px)'], ['tree', 'width:120px;right:calc(50% - 720px)'], ['lamp', 'width:24px;right:16px', 'lv-m']] },
};
/** A stage: <section class="lv lv-n"> with its scene layers around the content. */
export function stage(n, { id, tag = 'section', children = [], label } = {}) {
  const s = SCENES[n] ?? SCENES[1];
  const sky = el('div', { class: 'lv-sky' }, el('div', { class: 'stars' }, el('i')), s.body(el), ...s.clouds.map(style => el('span', { class: 'cloud', style })), el('div', { class: 'lv-far' }, hills(n, 240)));
  const on = el('div', { class: 'lv-on' }, ...s.on.map(([kind, style, cls]) => prop(kind, style, cls)));
  return el(tag, { class: `lv lv-${n}`, id, 'aria-label': label }, sky, el('div', { class: 'lv-in' }, el('div', { class: 'box' }, ...children)), on, el('div', { class: 'lv-ground' }));
}
/** The "STAGE n · name" tag that heads each stage. */
export const stageTag = (site, n, name) => el('span', { class: 'lv-tag' }, el('span', { class: 'mono' }, `${site.t(copy.stage)} ${n}`), el('b', {}, name));

/* ---------- the elevator: fixed on the side, marks the current stage, flashes the name on change ---------- */
let elevState = null;
export function mountElevator(site, stages) {
  elevState?.stop();
  document.querySelector('.elev')?.remove();
  if (!stages.length) return null;
  const items = stages.map(s => el('a', { class: 'elev-item', href: `#${s.id}`, 'data-name': s.name, 'aria-label': `${site.t(copy.stage)} ${s.n} · ${s.name}` },
    el('span', { class: 'n', 'aria-hidden': 'true' }, String(s.n).padStart(2, '0')), el('span', { class: 'name', 'aria-hidden': 'true' }, s.name)));
  const label = el('span', { class: 'elev-label', 'aria-hidden': 'true' });
  const nav = el('nav', { class: 'elev', 'aria-label': site.t(copy.stages) }, el('span', { class: 'elev-track' }, el('i')), label, ...items);
  document.body.append(nav);
  const sections = stages.map(s => document.getElementById(s.id));
  let current = -1, flashTimer = 0, queued = false;
  const update = () => {
    const line = innerHeight * .45;
    let idx = 0;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= line) idx = i; });
    if (idx !== current) {
      const first = current === -1;
      current = idx;
      items.forEach((a, i) => { a.classList.toggle('on', i === idx); a.classList.remove('flash'); i === idx ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'); });
      nav.style.setProperty('--elev-p', String(idx / Math.max(1, items.length - 1)));
      label.textContent = stages[idx].name;
      if (!first) { items[idx].classList.add('flash'); clearTimeout(flashTimer); flashTimer = setTimeout(() => items[idx].classList.remove('flash'), 1400); }
    }
    nav.classList.toggle('is-shown', scrollY > 160);
  };
  const onScroll = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; update(); }); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  update();
  elevState = { stop() { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); clearTimeout(flashTimer); } };
  return nav;
}

/* ---------- reveal: tiles pop in reading order (top, then left), heat cells scale in, numbers count up ---------- */
let revealIO = null;
export function reveal(root = document) {
  const targets = [...root.querySelectorAll('.lv .t, .lv .lv-tag, .lv .stack > h2, .heat, [data-count]')].filter(x => !x.classList.contains('is-in') && !x.dataset.seen);
  if (!document.documentElement.classList.contains('anim')) { targets.forEach(x => { x.classList.add('is-in', 'is-done'); x.dataset.seen = '1'; }); return; }
  revealIO ??= new IntersectionObserver(entries => {
    const seen = entries.filter(e => e.isIntersecting).map(e => e.target)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    let i = 0;
    for (const x of seen) {
      revealIO.unobserve(x);
      x.dataset.seen = '1';
      if (x.dataset.count !== undefined) { countUp(x); continue; }
      if (x.classList.contains('t')) x.style.setProperty('--i', String(Math.min(i++, 8)));
      x.classList.add('is-in');
      x.addEventListener('animationend', e => { if (e.target === x) x.classList.add('is-done'); });
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: .01 });
  targets.forEach(x => revealIO.observe(x));
}
function countUp(node) {
  const target = Number(node.dataset.count);
  if (!Number.isFinite(target) || target <= 0) return;
  const t0 = performance.now(), dur = Math.min(1400, 500 + target * 6);
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    node.textContent = String(Math.round(target * (1 - (1 - k) ** 3)));
    if (k < 1 && !document.hidden) requestAnimationFrame(step); else node.textContent = String(target);
  };
  node.textContent = '0';
  requestAnimationFrame(step);
}

/* ---------- the heat map: one cell per day, 7 per column, from real dates only ---------- */
const dayMs = 86400000;
const iso = d => d.toISOString().slice(0, 10);
/** dates: ['YYYY-MM-DD', …]. The window ends on the latest date (so it is never empty) and covers `weeks` weeks. */
export function heatMap(site, dates, { weeks = 8 } = {}) {
  const counts = new Map();
  for (const d of dates) if (/^\d{4}-\d{2}-\d{2}$/.test(d)) counts.set(d, (counts.get(d) ?? 0) + 1);
  const latest = [...counts.keys()].sort().pop();
  if (!latest) return null;
  const end = new Date(latest + 'T00:00:00Z');
  const endDow = end.getUTCDay();
  const last = new Date(end.getTime() + (6 - endDow) * dayMs);           // pad to the end of that week
  const first = new Date(last.getTime() - (weeks * 7 - 1) * dayMs);
  const max = Math.max(...counts.values());
  const level = n => !n ? 0 : Math.max(1, Math.min(4, Math.ceil(n / max * 4)));
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = iso(new Date(first.getTime() + i * dayMs));
    const n = counts.get(d) ?? 0;
    const c = el('span', { class: `hc${n ? ` l${level(n)}` : ''}`, title: n ? `${d} · ${n}` : null });
    c.style.setProperty('--c', String(Math.floor(i / 7) * 3 + i % 7));
    cells.push(c);
  }
  const grid = el('div', { class: 'heat', role: 'img', 'aria-label': site.t(copy.heatLabel, { weeks }) }, ...cells);
  return { grid, from: iso(first), to: latest, weeks, total: dates.filter(d => d >= iso(first) && d <= latest).length };
}

/* ---------- drawn pictures for projects without a cover: a big initial on a soft tile with a cut shape ---------- */
export function drawnCover(site, project) {
  const title = site.t(project.title);
  const hash = [...project.slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7);
  const cx = 200 + (hash % 90), cy = 60 + (hash % 50), r = 70 + (hash % 40);
  return svg('0 0 320 200', `<rect class="paper" width="320" height="200"/><circle class="shape" cx="${cx}" cy="${cy}" r="${r}"/><rect class="shape-2" x="${(hash % 60) - 20}" y="110" width="${140 + hash % 60}" height="120" rx="24" transform="rotate(-8 100 170)"/>
    <text class="initial" x="26" y="166">${title.trim().charAt(0).toUpperCase()}</text>`, { class: 'drawn', role: 'img', 'aria-label': title });
}
/** A small square mark for a project: its cover cropped, or its initial. */
export const iconBox = (site, project, size = '') => el('span', { class: `icon-box ${size}`.trim(), 'aria-hidden': 'true' },
  project.cover ? el('img', { src: project.cover, alt: '', loading: 'lazy', decoding: 'async' }) : site.t(project.title).trim().charAt(0).toUpperCase());

/* ---------- the works-wall peek: a card beside the tile on hover (desktop), a sheet on touch ---------- */
let peekState = null;
export function mountPeek(site, tiles) {
  peekState?.stop();
  document.querySelector('.peek')?.remove(); document.querySelector('.peek-backdrop')?.remove();
  if (!tiles.length) return;
  const hoverable = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const peek = el('div', { class: 'peek', hidden: true, role: 'dialog' });
  const backdrop = el('div', { class: 'peek-backdrop', hidden: true });
  document.body.append(backdrop, peek);
  let active = null, openTimer = 0, closeTimer = 0, returnTo = null, openedAt = 0;
  const position = tile => {
    const r = tile.getBoundingClientRect(), w = peek.offsetWidth, h = peek.offsetHeight, gap = 14, m = 12;
    let left, origin;
    if (innerWidth - r.right >= w + gap + m) { left = r.right + gap; origin = 'left'; }
    else if (r.left >= w + gap + m) { left = r.left - gap - w; origin = 'right'; }
    else { left = Math.min(Math.max(m, r.left + r.width / 2 - w / 2), innerWidth - w - m); origin = 'center'; }
    const top = Math.min(Math.max(m + 70, r.top + r.height / 2 - h / 2), innerHeight - h - m);
    peek.style.left = `${Math.round(left)}px`; peek.style.top = `${Math.round(top)}px`; peek.style.transformOrigin = `${origin} center`;
  };
  const open = (tile, sheet) => {
    clearTimeout(closeTimer);
    if (active === tile && !peek.hidden) return;
    active?.classList.remove('is-peeking');
    active = tile; tile.classList.add('is-peeking');
    peek.replaceChildren(tile.__peek());
    peek.classList.toggle('is-sheet', sheet);
    peek.setAttribute('aria-label', tile.dataset.peek ?? '');
    sheet ? peek.setAttribute('aria-modal', 'true') : peek.removeAttribute('aria-modal');
    peek.hidden = false; backdrop.hidden = !sheet; openedAt = performance.now();
    peek.classList.remove('is-in');
    if (sheet) { peek.style.left = peek.style.top = ''; document.documentElement.classList.add('peek-lock'); returnTo = tile; requestAnimationFrame(() => peek.querySelector('a, button')?.focus({ preventScroll: true })); }
    else position(tile);
    requestAnimationFrame(() => peek.classList.add('is-in'));
  };
  const close = () => {
    clearTimeout(openTimer);
    if (peek.hidden) return;
    peek.classList.remove('is-in'); active?.classList.remove('is-peeking');
    const sheet = peek.classList.contains('is-sheet');
    active = null; backdrop.hidden = true; document.documentElement.classList.remove('peek-lock');
    setTimeout(() => { if (!active) peek.hidden = true; }, 160);
    if (sheet) returnTo?.focus({ preventScroll: true });
  };
  const closeSoon = () => { clearTimeout(closeTimer); closeTimer = setTimeout(close, 140); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  // scrolling closes the card, except the scroll that focusing a tile below the fold causes itself
  const onScroll = () => { if (active && !peek.classList.contains('is-sheet') && performance.now() - openedAt > 400) close(); };
  peek.addEventListener('click', e => { if (e.target.closest('[data-peek-close]')) close(); });
  backdrop.addEventListener('click', close);
  addEventListener('keydown', onKey); addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', close);
  for (const tile of tiles) {
    if (hoverable) {
      tile.addEventListener('mouseenter', () => { clearTimeout(closeTimer); clearTimeout(openTimer); openTimer = setTimeout(() => open(tile, false), peek.hidden ? 260 : 60); });
      tile.addEventListener('mouseleave', () => { clearTimeout(openTimer); closeSoon(); });
      tile.addEventListener('focus', () => open(tile, false));
      tile.addEventListener('blur', e => { if (!peek.contains(e.relatedTarget)) closeSoon(); });
    } else {
      // capture: runs before the link's own handler, which then sees defaultPrevented and leaves the viewer closed
      tile.addEventListener('click', e => { if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(tile, true); }, { capture: true });
    }
  }
  peek.addEventListener('mouseenter', () => clearTimeout(closeTimer));
  peek.addEventListener('mouseleave', () => { if (!peek.classList.contains('is-sheet')) closeSoon(); });
  peek.addEventListener('focusout', e => { if (!peek.classList.contains('is-sheet') && !peek.contains(e.relatedTarget) && e.relatedTarget !== active) closeSoon(); });
  peekState = { stop() { removeEventListener('keydown', onKey); removeEventListener('scroll', onScroll); removeEventListener('resize', close); } };
}
/** The content of a peek card for one project. */
export function peekCard(site, project) {
  const t = (k, v) => site.t(k, v), title = t(project.title);
  return el('div', { class: 'peek-inner' },
    el('button', { class: 'peek-close', type: 'button', 'data-peek-close': true, 'aria-label': t('close') }, '×'),
    el('div', { class: 'peek-shot' }, project.cover ? el('img', { src: project.cover, alt: '', loading: 'lazy', decoding: 'async' }) : drawnCover(site, project)),
    el('div', { class: 'peek-body' },
      el('div', { class: 'peek-head' }, iconBox(site, project, 'sm'), el('div', {}, el('b', {}, title), el('span', { class: 'k' }, categoryOf(site, project))),
        el('span', { class: 'st' }, el('span', { class: `dot${project.external ? '' : ' live'}` }), project.external ? t(copy.external) : t(copy.hosted))),
      el('p', { class: 'p' }, t(project.summary)),
      el('div', { class: 'tags' }, project.tags.map(x => el('span', { class: 'tag' }, x))),
      el('div', { class: 'peek-actions' },
        el('a', { class: 'pill pill-dark pill-sm', ...linkAttrs(site, project) }, project.type === 'game' ? t(copy.play) : t(copy.openIt), project.external && el('span', { class: 'ext-mark' })),
        project.repo && project.repo !== project.url && el('a', { class: 'pill pill-line pill-sm', ...linkAttrs(site, project.repo) }, t(copy.source), el('span', { class: 'ext-mark' }))),
      project.added && el('p', { class: 'peek-note' }, `${t(copy.added)} · ${project.added}`)));
}

/* ---------- a small project tile (custom blocks and the "also made" row) ---------- */
export function miniTile(site, project) {
  const t = (k, v) => site.t(k, v);
  return el('a', { class: 't mini', ...linkAttrs(site, project), 'aria-label': `${t(copy.openIt)}：${t(project.title)}` },
    iconBox(site, project), el('b', {}, t(project.title)), el('span', { class: 'p' }, categoryOf(site, project), ' · ', t(project.summary)));
}
export const blocksFor = (site, page) => {
  const blocks = renderBlocks(site, page, p => miniTile(site, p));
  return blocks.length ? blocks.map(b => el('div', { class: 't c4 grid-auto-tile' }, b)) : [];
};

/* ---------- stage 5: the goal, then the footer tiles (GitHub only; email only when the owner has filled one in) ---------- */
export function goalStage(site, { home = true } = {}) {
  const t = (k, v) => site.t(k, v);
  const x = extra(site), mail = typeof x.contact?.email === 'string' && x.contact.email.includes('@') ? x.contact.email : null;
  const scene = el('div', { class: 'goal-scene hide-m', 'aria-hidden': 'true' },
    svg('0 0 300 180', '<rect class="plat" x="30" y="150" width="240" height="30" rx="8"/><rect class="plat-2" x="60" y="140" width="180" height="12" rx="6"/><rect class="flag-pole" x="150" y="40" width="4" height="102" rx="2"/><path class="flag" d="M154 44 L214 58 L154 72 Z"/><circle class="plat-2" cx="100" cy="130" r="12"/><circle class="plat-2" cx="200" cy="134" r="8"/>'));
  const contactTile = el('section', { class: 't contact', id: 'contact', 'aria-labelledby': 'contact-h' },
    el('div', { class: 'col' },
      el('h2', { class: 'h-sec contact-h', id: 'contact-h' }, t(copy.goalTitle)),
      el('p', { class: 'p' }, t(copy.goalText)),
      el('div', { class: 'row', style: 'flex-wrap:wrap;margin-top:6px' },
        el('a', { class: 'pill pill-dark pill-lg', ...linkAttrs(site, site.github) }, icons.github(), t(copy.onGitHub), el('span', { class: 'ext-mark' })),
        mail && el('a', { class: 'pill pill-soft pill-lg mono', href: `mailto:${mail}` }, mail),
        mail && el('button', { class: 'pill pill-line pill-lg', type: 'button', onclick(e) { navigator.clipboard?.writeText(mail).then(() => { e.currentTarget.textContent = t(copy.copied); }).catch(() => { location.href = `mailto:${mail}`; }); } }, t(copy.copyMail)),
        ...(Array.isArray(x.contact?.links) ? x.contact.links.filter(l => l?.url && l?.label).map(l => el('a', { class: 'pill pill-line pill-lg', ...linkAttrs(site, l.url) }, t(l.label), el('span', { class: 'ext-mark' }))) : []))),
    scene);
  const grid = el('div', { class: 'grid grid-auto' },
    el('div', { class: 't c2 footer-brand' },
      el('a', { class: 'logo', href: 'index.html' }, site.name, el('span', { class: 'dot-mark' }, '.')),
      el('p', { class: 'p' }, t(copy.brandLine)),
      el('div', { class: 'footer-social' }, el('a', { ...linkAttrs(site, site.github), 'aria-label': 'GitHub' }, icons.github()))),
    el('nav', { class: 't c2 footer-links', 'aria-label': t(copy.pages) },
      el('div', {}, el('span', { class: 'k' }, t(copy.pages)), ...site.pages.map(p => el('a', { href: p.file }, t(p.label)))),
      el('div', {}, el('span', { class: 'k' }, t(copy.elsewhere)), el('a', { ...linkAttrs(site, site.github) }, 'GitHub', el('span', { class: 'ext-mark' }))),
      el('div', {}, el('span', { class: 'k' }, t(copy.thisSite)), el('a', { href: '../index.html' }, t(copy.otherStyles)), el('a', { href: '../../index.html' }, t(copy.mainSite)))));
  const credits = el('div', { class: 'lv-credits' },
    el('span', {}, el('span', { class: 'mono' }, t(copy.thanks).toUpperCase()), ' · ', t(copy.colophon)),
    el('a', { href: home ? '#lv-1' : 'index.html' }, t(copy.backToStart), ' ↑'));
  return stage(5, { id: 'lv-5', tag: 'footer', children: [
    el('div', { class: 'sec-h lv-sec goal-h' }, stageTag(site, 5, t(copy.s5))),
    contactTile, grid, credits] });
}
