// Chapters — shared view code for this design. Content and behaviour come from core/site.js; this file only draws.
// The page is a maker's notebook read at night: deep ink-blue paper, cream text, one vermilion seal per chapter,
// and a thin chapter ruler on the left that follows the reader. A toggle switches to a warm daylight paper.
import { el, linkAttrs, renderBlocks, reducedMotion } from '../../core/site.js';
export { el, linkAttrs, reducedMotion };

const THEME_KEY = 'chapters-theme';
const THEME_COLOR = { dark: '#131a2b', light: '#f5efe4' };
const ZH_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

export const copy = {
  theme: { zh: '章節', en: 'Chapters' },
  tagline: { zh: '一本在夜裡翻開的製作紀錄', en: 'A maker’s notebook, opened at night' },
  skip: { zh: '跳到內容', en: 'Skip to content' },
  contents: { zh: '目錄', en: 'Contents' },
  chapter: { zh: '第 {n} 章', en: 'Chapter {n}' },
  toLight: { zh: '切換成白天的紙', en: 'Switch to daylight paper' },
  toDark: { zh: '切換成夜裡的紙', en: 'Switch to night paper' },
  nowLabel: { zh: '正在做', en: 'Currently' },
  // home chapters
  ch: {
    open: { zh: '開場', en: 'Opening' },
    how: { zh: '我怎麼做事', en: 'How I work' },
    works: { zh: '代表作', en: 'Selected work' },
    path: { zh: '一路走來', en: 'The road so far' },
    skills: { zh: '會的東西', en: 'What I use' },
    now: { zh: '現在', en: 'Now' },
    numbers: { zh: '數字', en: 'In numbers' },
    end: { zh: '結尾', en: 'Closing' },
  },
  hello: { zh: '你好，我是', en: 'Hello, I am' },
  seeWorks: { zh: '看作品', en: 'See the work' },
  seeJourney: { zh: '看經歷', en: 'See the journey' },
  projectsCount: { zh: '件作品', en: 'projects' },
  photoNote: { zh: '照片待補', en: 'Photo to be added' },
  principles: { zh: '幾條原則', en: 'A few principles' },
  firstPick: { zh: '主打', en: 'Headline' },
  alsoMade: { zh: '也做了', en: 'Also made' },
  problem: { zh: '問題', en: 'The problem' }, approach: { zh: '做法', en: 'The approach' }, result: { zh: '結果', en: 'What came of it' },
  caseNotes: { zh: '案例筆記', en: 'Case notes' },
  fullJourney: { zh: '完整經歷', en: 'Full journey' },
  trackTodo: { zh: '這一節還沒寫上去。', en: 'This part is not written yet.' },
  more: { zh: '還有 {n} 筆', en: '{n} more' },
  fromTags: { zh: '從作品的標籤整理出來，括號裡是用到的件數。', en: 'Gathered from the project tags; the number is how many projects use it.' },
  latest: { zh: '最近加入的作品', en: 'Recently added' },
  nowTodo: { zh: '這一章等真的有近況再寫。', en: 'This chapter waits for real news.' },
  nProjects: { zh: '件作品', en: 'projects' },
  nCategories: { zh: '個類別', en: 'categories' },
  nHosted: { zh: '件可以直接在這裡打開', en: 'open right here on this site' },
  nPreview: { zh: '件有預覽短片', en: 'with a preview clip' },
  numbersNote: { zh: '只放算得出來的數字。', en: 'Only numbers that can be counted.' },
  closing: { zh: '翻到這裡了。想一起做點什麼，或是看看程式，都歡迎。', en: 'You have reached the last page. If you want to build something together, or just read the code, you are welcome.' },
  copyMail: { zh: '複製 Email', en: 'Copy email' }, copied: { zh: '已複製', en: 'Copied' },
  backTop: { zh: '回到第一章', en: 'Back to chapter one' },
  colophon: { zh: '內容都從同一份資料來；字體為 Noto Serif TC 與 Literata。', en: 'All content comes from one shared data file; set in Noto Serif TC and Literata.' },
  // journey
  journeyLede: { zh: '一條一條記下來的路。還沒寫上去的，先留著位置。', en: 'The road, one entry at a time. Unwritten parts keep their place.' },
  entryTodo: { zh: '待補', en: 'To be added' },
  link: { zh: '相關連結', en: 'Related link' },
  // gallery
  galleryLede: { zh: '所有作品。可以搜尋、照類別或標籤翻。', en: 'Every project. Search, or leaf through by category or tag.' },
  tagsLabel: { zh: '標籤', en: 'Tags' }, allTags: { zh: '所有標籤', en: 'All tags' },
  // focus
  focusLede: { zh: '一次讀一件作品。停在圖上會播一小段短片，點一下打開。', en: 'One project at a time. Rest on the picture to play a short clip, click to open.' },
  kind: { zh: '形式', en: 'Form' }, where: { zh: '在哪裡', en: 'Where' }, added: { zh: '加入日期', en: 'Added' }, category: { zh: '類別', en: 'Category' },
  external: { zh: '外部連結', en: 'External' }, hosted: { zh: '在這個網站上', en: 'Hosted here' },
  types: { hosted: { zh: '網頁作品', en: 'Web app' }, repo: { zh: '程式庫', en: 'Repository' }, game: { zh: '小遊戲', en: 'Game' } },
  noCover: { zh: '沒有封面，畫一張：', en: 'No cover yet, a drawn one: ' },
  // page
  notFound: { zh: '這本筆記裡沒有這一頁。', en: 'This notebook has no such page.' },
  backHome: { zh: '回到第一章', en: 'Back to chapter one' },
};

/* ---------- theme (dark by default; the choice is remembered) ---------- */
export function currentTheme() { return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'; }
export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* not allowed to store: the choice lasts for this page only */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

/* ---------- motion: one class on <html>; reveals and count-ups only happen when it is there ---------- */
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const applyMotion = () => document.documentElement.classList.toggle('anim', !motionQuery.matches);
applyMotion();
motionQuery.addEventListener('change', applyMotion);

/* ---------- small helpers ---------- */
export const chapterNo = (site, n) => site.lang === 'zh' ? (ZH_NUM[n - 1] ?? String(n)) : String(n);
export const chapterLabel = (site, n) => site.t(copy.chapter, { n: site.lang === 'zh' ? chapterNo(site, n) : n });
export const isTodo = entry => entry.placeholder || (!entry.summary && !entry.org && !entry.from && !entry.to);
export const latestFirst = (a, b) => (b.added ?? '') < (a.added ?? '') ? -1 : (b.added ?? '') > (a.added ?? '') ? 1 : 0;
/** Optional fields this design can read; all may be missing (see the plan). Nothing is invented when they are. */
export const extra = site => ({
  now: site.now && typeof site.now === 'object' ? site.now : null,
  principles: Array.isArray(site.principles) ? site.principles.filter(p => p?.title || p?.text) : [],
  skills: Array.isArray(site.skills) ? site.skills.filter(s => s?.items?.length) : [],
  contact: site.contact && typeof site.contact === 'object' ? site.contact : null,
});

/** The seal: a small vermilion square with the chapter numeral. */
export const seal = (site, n, extraClass = '') => el('span', { class: `seal ${extraClass}`.trim(), 'aria-hidden': 'true' }, chapterNo(site, n));

/** The head of a chapter: seal + "第 n 章 · title". */
export function chapterHead(site, n, title, { tag = 'h2', id } = {}) {
  return el('header', { class: 'ch-head' },
    seal(site, n),
    el('p', { class: 'overline' }, chapterLabel(site, n)),
    el(tag, { class: 'ch-title', id }, title));
}

/* ---------- the site chrome: header with nav, language and theme ---------- */
export function mountChrome(site, { pageId } = {}) {
  const t = (k, v) => site.t(k, v);
  document.body.classList.add('chapters');
  const skip = el('a', { class: 'skip', href: '#main' }, t(copy.skip));
  const nav = el('nav', { class: 'site-nav', 'aria-label': 'Site' });
  const themeBtn = el('button', { class: 'tool theme-toggle', type: 'button', onclick() { setTheme(currentTheme() === 'dark' ? 'light' : 'dark'); labelTheme(); } });
  const langBtn = el('button', { class: 'tool lang-toggle', type: 'button', lang: site.lang === 'zh' ? 'en' : 'zh-Hant', onclick: () => site.toggleLang() });
  const header = el('header', { class: 'site-header' },
    el('div', { class: 'wrap bar' },
      el('a', { class: 'brand', href: 'index.html' }, el('span', { class: 'brand-seal', 'aria-hidden': 'true' }, '章'), el('span', {}, site.name)),
      nav,
      el('div', { class: 'tools' }, langBtn, themeBtn)));
  const labelTheme = () => {
    const dark = currentTheme() === 'dark';
    themeBtn.textContent = dark ? '☼' : '☾';
    themeBtn.setAttribute('aria-label', t(dark ? copy.toLight : copy.toDark));
    themeBtn.title = t(dark ? copy.toLight : copy.toDark);
  };
  const render = () => {
    nav.replaceChildren(...site.pages.map(p => el('a', { href: p.file, 'aria-current': p.id === pageId ? 'page' : null }, t(p.label))));
    langBtn.textContent = t('language');
    langBtn.setAttribute('lang', site.lang === 'zh' ? 'en' : 'zh-Hant');
    labelTheme();
  };
  site.onLang(render);
  document.body.prepend(skip, header);
  return header;
}

/* ---------- the chapter ruler: fixed on the left on wide screens, a scrollable row under the hero on phones ---------- */
let railState = null;
export function mountRail(site, chapters, { label } = {}) {
  railState?.stop();
  document.querySelector('.rail')?.remove();
  if (!chapters.length) return null;
  const t = (k, v) => site.t(k, v);
  const links = chapters.map(c => el('a', { href: `#${c.id}`, class: 'rail-link' },
    el('span', { class: 'rail-no', 'aria-hidden': 'true' }, chapterNo(site, c.n)),
    el('span', { class: 'rail-title' }, c.title)));
  const marker = el('span', { class: 'rail-marker', 'aria-hidden': 'true' });
  const rail = el('nav', { class: 'rail', 'aria-label': label ?? t(copy.contents) }, marker, el('ol', {}, links.map(a => el('li', {}, a))));
  const fit = () => rail.classList.toggle('compact', innerWidth < 1120 + 2 * (240 + 28));
  fit();
  addEventListener('resize', fit, { passive: true });
  document.body.append(rail);
  const sections = chapters.map(c => document.getElementById(c.id)).filter(Boolean);
  let current = -1;
  const setCurrent = i => {
    if (i === current) return;
    current = i;
    links.forEach((a, k) => k === i ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'));
    const a = links[i];
    if (a) { marker.style.transform = `translateY(${a.offsetTop + a.offsetHeight / 2}px)`; marker.style.opacity = '1'; }
  };
  // the chapter crossing the reading line (40% down the viewport) is the current one; no scroll handler, only the observer
  const crossing = new Set();
  const io = new IntersectionObserver(entries => {
    for (const e of entries) e.isIntersecting ? crossing.add(e.target) : crossing.delete(e.target);
    if (!crossing.size) return;
    const idx = sections.reduce((best, s, i) => crossing.has(s) ? i : best, -1);
    if (idx >= 0) setCurrent(idx);
  }, { rootMargin: '-40% 0px -59% 0px', threshold: 0 });
  sections.forEach(s => io.observe(s));
  setCurrent(0);
  railState = { stop: () => { io.disconnect(); removeEventListener('resize', fit); } };
  return rail;
}

/* ---------- reveals and count-ups: only when html.anim; the observer forgets each element once it has shown ---------- */
let revealIO = null;
export function reveal(root = document) {
  const targets = [...root.querySelectorAll('.reveal:not(.is-in)')];
  if (!document.documentElement.classList.contains('anim')) { targets.forEach(x => x.classList.add('is-in')); return; }
  revealIO ??= new IntersectionObserver(entries => {
    const seen = entries.filter(e => e.isIntersecting).map(e => e.target).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    seen.forEach((x, i) => { revealIO.unobserve(x); x.style.setProperty('--i', String(Math.min(i, 6))); x.classList.add('is-in'); if (x.dataset.count) countUp(x); });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
  targets.forEach(x => revealIO.observe(x));
}
function countUp(node) {
  const target = Number(node.dataset.count);
  if (!Number.isFinite(target) || target <= 0) return;
  const t0 = performance.now(), dur = Math.min(900, 400 + target * 12);
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    node.textContent = String(Math.round(target * (1 - (1 - k) ** 3)));
    if (k < 1 && !document.hidden) requestAnimationFrame(step); else node.textContent = String(target);
  };
  node.textContent = '0';
  requestAnimationFrame(step);
}

/* ---------- a drawn cover for projects without one: ruled paper, the title's first letter, a small seal ---------- */
export function drawnCover(site, project, { label } = {}) {
  const title = site.t(project.title);
  const hash = [...project.slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7);
  const lines = Array.from({ length: 7 }, (_, i) => `<line x1="24" y1="${44 + i * 22}" x2="${296 - (i * 37 + hash) % 90}" y2="${44 + i * 22}" />`).join('');
  const svg = el('svg', { viewBox: '0 0 320 200', class: 'drawn', role: 'img', 'aria-label': label ?? title, focusable: 'false' });
  svg.innerHTML = `<rect width="320" height="200" rx="6" class="paper"/><g class="rules">${lines}</g>
    <text x="24" y="168" class="initial">${title.trim().charAt(0).toUpperCase()}</text>
    <rect x="262" y="24" width="34" height="34" rx="3" class="stamp"/><text x="279" y="48" text-anchor="middle" class="stamp-text">${(project.category || '?').charAt(0).toUpperCase()}</text>`;
  return svg;
}

/* ---------- a project card: used by gallery, home "also made" and custom blocks ---------- */
export function card(site, project, { size = 'small' } = {}) {
  const t = (k, v) => site.t(k, v), title = t(project.title);
  const category = site.categories.find(c => c.id === project.category);
  return el('article', { class: `card card-${size} reveal` },
    el('a', { class: 'card-cover', ...linkAttrs(site, project), 'aria-label': `${t('open')}：${title}`, tabindex: '-1' },
      project.cover ? el('img', { src: project.cover, alt: '', loading: 'lazy', decoding: 'async' }) : drawnCover(site, project, { label: '' })),
    el('div', { class: 'card-body' },
      el('p', { class: 'overline' }, category ? t(category.label) : project.category, project.added ? ` · ${project.added.slice(0, 4)}` : ''),
      el('h3', {}, el('a', { ...linkAttrs(site, project) }, title)),
      el('p', { class: 'card-text' }, t(project.summary)),
      el('ul', { class: 'tags', 'aria-label': t(copy.tagsLabel) }, project.tags.map(x => el('li', {}, x))),
      el('div', { class: 'actions' },
        el('a', { class: 'btn solid', ...linkAttrs(site, project) }, t('open')),
        project.repo && el('a', { class: 'btn', ...linkAttrs(site, project.repo) }, t('source')))));
}

export const blocksFor = (site, page) => {
  const blocks = renderBlocks(site, page, p => card(site, p));
  return blocks.length ? el('div', { class: 'wrap blocks' }, blocks) : null;
};

/* ---------- footer ---------- */
export function footer(site) {
  const t = (k, v) => site.t(k, v);
  return el('footer', { class: 'site-footer' }, el('div', { class: 'wrap' },
    el('p', {}, el('strong', {}, site.name), ' · ', t(copy.theme)),
    el('nav', { 'aria-label': 'Pages' }, site.pages.map(p => el('a', { href: p.file }, t(p.label))), el('a', { ...linkAttrs(site, site.github) }, 'GitHub')),
    el('p', { class: 'muted small' }, t(copy.colophon)),
    el('a', { class: 'back-top', href: '#top' }, t(copy.backTop))));
}

/** A page head for the lighter pages (journey, gallery, focus, page). */
export function pageHead(site, title, lede, n = 1) {
  return el('section', { class: 'page-head wrap', id: 'top' },
    chapterHead(site, n, title, { tag: 'h1' }),
    lede && el('p', { class: 'lede' }, lede));
}
