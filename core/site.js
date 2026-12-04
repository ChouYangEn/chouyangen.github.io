// 所有版型共用的 API：載入內容、雙語、經歷、Gallery 狀態、開啟作品、捲動位置。只給資料和行為，不帶任何樣式。說明見 core/README.md。
import { defaults, readState, writeState, query, tagsOf, readView, withView, scrollKey } from './gallery.js';
import { sortJourney, groupJourney, period } from './journey.js';

const ROOT = new URL('../', import.meta.url);
const LANG_KEY = 'site-lang';
const NOTE_ID = 'site-new-tab-note';
const isExternal = url => /^https?:/i.test(url);
/** 新加的介面文字；data/site.json 的 ui 有寫就用那邊的。 */
const UI_DEFAULTS = {
  newTab: { zh: '（在新分頁開啟）', en: '(opens in a new tab)' },
};

/** 建立元素。文字一律當純文字，不會被當成 HTML。on* 是事件，null／false 的屬性略過。 */
export function el(tag, attrs = {}, ...children) {
  const svg = ['svg', 'g', 'path', 'line', 'circle', 'rect', 'text', 'polyline', 'polygon', 'ellipse', 'defs'].includes(tag);
  const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(c => c != null && c !== false));
  return node;
}

function initialLang() {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'zh' || asked === 'en') return asked;
  try { const saved = localStorage.getItem(LANG_KEY); if (saved === 'zh' || saved === 'en') return saved; } catch { /* 不能存就算了 */ }
  return 'zh';
}

async function getJson(path) {
  const response = await fetch(new URL(path, ROOT));
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

/** 載入全站內容。失敗時在 <main> 放一行提示，並把錯誤丟出來。 */
export async function loadSite() {
  import('./style-switcher.js').catch(() => {}); // 暫時：挑設計用的側邊清單
  let info, data;
  try {
    [info, data] = await Promise.all([getJson('data/site.json'), getJson('data/lab-projects.json')]);
  } catch (error) {
    document.querySelector('main')?.append(el('p', { class: 'load-error', role: 'alert' }, '內容沒有載入成功，請重新整理。 The content did not load. Please refresh.'));
    throw error;
  }
  const projects = data.projects.map(p => ({
    ...p,
    url: new URL(p.url, ROOT).href,
    cover: p.cover && new URL(p.cover, ROOT).href,
    external: isExternal(p.url),
  }));
  const listeners = new Set();
  info.ui = { ...UI_DEFAULTS, ...info.ui };
  const tracks = info.tracks ?? [];
  const site = {
    ...info,
    tracks,
    /** 排好的經歷：照 tracks 的順序，同一條裡新的在前，沒有時間的放最後。 */
    journey: sortJourney(tracks, info.journey ?? []),
    /** 依 tracks 分組：[{ track, entries }]，沒有內容的 track 也在（entries 是空的）。 */
    journeyGroups: groupJourney(tracks, info.journey ?? []),
    /** 一筆經歷的時間，用目前的語言：「2019 – 2023」「2021 年 9 月 – 至今」；沒有時間回傳 null。 */
    period: entry => period(entry, site.lang),
    photo: info.photo && new URL(info.photo, ROOT).href,
    projects,
    featured: projects.filter(p => p.focus),
    categories: Object.entries(data.categories).map(([id, label]) => ({ id, label })),
    pages: info.pages.filter(p => p.show),
    /** 依 id 找頁面；自訂頁用 page.html?id=xxx，沒給 id 就看網址。找不到或沒公開回傳 undefined。 */
    page: (id = new URLSearchParams(location.search).get('id')) => info.pages.find(p => p.id === id && p.show),
    lang: initialLang(),
    /** 取目前語言的文字：t('search')、t('count', {shown, total})，或直接給 {zh, en}。 */
    t(key, values = {}) {
      const entry = typeof key === 'string' ? info.ui[key] : key;
      return (entry?.[site.lang] ?? String(key)).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
    },
    setLang(lang) {
      site.lang = lang;
      try { localStorage.setItem(LANG_KEY, lang); } catch { /* 不能存就算了 */ }
      const url = new URL(location.href);
      if (url.searchParams.has('lang')) { url.searchParams.set('lang', lang); history.replaceState(history.state, '', url); }
      apply();
    },
    toggleLang() { site.setLang(site.lang === 'zh' ? 'en' : 'zh'); },
    /** 立刻執行一次，之後每次換語言再執行。畫面的 render 放這裡。 */
    onLang(fn) { listeners.add(fn); fn(site.lang); return () => listeners.delete(fn); },
  };
  function apply() {
    document.documentElement.lang = site.lang === 'zh' ? 'zh-Hant' : 'en';
    for (const node of document.querySelectorAll('[data-t]')) node.textContent = site.t(node.dataset.t);
    const note = document.getElementById(NOTE_ID);
    if (note) note.textContent = site.t('newTab');
    listeners.forEach(fn => fn(site.lang));
  }
  apply();
  watchView(site);
  keepScroll();
  import('./device-note.js').then(m => m.showDeviceNote(site.lang)).catch(() => {}); // 手機上提示電腦版有更多互動
  return site;
}

/** Gallery 控制器：狀態在網址查詢字串。onChange 收到 {items, counts, shown, total, state, tags}。 */
export function createGallery(site, onChange) {
  let state = readState(location.search);
  const tags = tagsOf(site.projects);
  const emit = () => onChange({ ...query(site.projects, state, site.lang), state: { ...state }, tags });
  const set = patch => {
    state = { ...state, ...patch };
    history.replaceState(history.state, '', location.pathname + writeState(state, location.search) + location.hash);
    emit();
  };
  site.onLang(emit);
  return { set, reset: () => set(defaults) };
}

/** 給螢幕閱讀器的「在新分頁開啟」：整頁只放一個（hidden），外部連結用 aria-describedby 指過來。 */
function newTabNote(site) {
  if (!document.getElementById(NOTE_ID)) document.body.append(el('span', { id: NOTE_ID, hidden: true }, site.t('newTab')));
  return NOTE_ID;
}
const externalAttrs = (site, href) => ({ href, target: '_blank', rel: 'noopener', 'data-external': true, 'aria-describedby': newTabNote(site) });

/**
 * 連結要用的屬性：el('a', linkAttrs(site, project), ...children)。也可以給網址字串：linkAttrs(site, project.repo)。
 * - 外部網址（https://…，例如 GitHub）：新分頁打開，加 data-external（版型用它畫 ↗），
 *   並用 aria-describedby 讓螢幕閱讀器念出「在新分頁開啟」。不會動到 children，版型照原本的方式放文字。
 * - 網站裡的作品：在頁內的作品檢視窗打開（openProject）；按 Ctrl／Shift／中鍵照一般連結。
 * - 網站裡的其他網址字串：一般連結。
 */
export function linkAttrs(site, target) {
  if (typeof target === 'string') return isExternal(target) ? externalAttrs(site, target) : { href: new URL(target, ROOT).href };
  const project = target;
  if (project.external) return externalAttrs(site, project.url);
  return {
    href: project.url,
    onclick(event) {
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openProject(site, project);
    },
  };
}

let viewer = null;   // 開著的檢視窗 { dialog, slug }

/**
 * 作品檢視窗：網站裡的作品都用它，不管 open 是什麼。沒有樣式，各版型自己畫：
 * .app-dialog（也有 .app-viewer）、.app-dialog-bar、.app-dialog-title、.app-dialog-full、.app-dialog-close、.app-dialog-frame。
 * open 是 "page" 時，「整頁開啟」是預設動作（有 data-default，打開時焦點在它上面）；否則是「關閉」。
 * 打開時網址加 ?view=<slug>（瀏覽器多一筆紀錄，按上一頁就關掉）；關掉時拿掉。Esc 關閉，焦點回到原本按的那個元素。
 * history: false 是網址已經有 ?view= 時用的（分享的連結、按下一頁）。
 */
export function openProject(site, project, { history: push = true } = {}) {
  if (viewer?.slug === project.slug) return viewer.dialog;
  if (viewer) { const old = viewer; viewer = null; old.dialog.close(); }
  const opener = document.activeElement;
  const title = site.t(project.title);
  const fullFirst = project.open === 'page';
  const full = el('a', { class: 'app-dialog-full', href: project.url, 'data-default': fullFirst }, site.t('openFull'));
  const close = el('button', { type: 'button', class: 'app-dialog-close', 'data-default': !fullFirst, onclick: () => dialog.close() }, site.t('close'));
  const dialog = el('dialog', { class: 'app-dialog app-viewer', 'aria-label': title, 'data-slug': project.slug },
    el('div', { class: 'app-dialog-bar' }, el('strong', { class: 'app-dialog-title' }, title), full, close),
    el('iframe', { class: 'app-dialog-frame', src: project.url, title, allow: 'fullscreen' }));
  const current = { dialog, slug: project.slug };
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (viewer !== current) return;   // 被另一個檢視窗換掉了，網址由新的那個管
    viewer = null;
    const strip = () => history.replaceState(history.state, '', location.pathname + withView(location.search, null) + location.hash);
    if (readView(location.search) === project.slug) {
      if (history.state?.view === project.slug) {
        history.back();   // 是自己加的那筆紀錄：退回去
        // 作品在框裡換過頁時，退的可能是框裡的那一頁；網址還有 view 就直接拿掉。
        setTimeout(() => { if (!viewer && readView(location.search) === project.slug) strip(); }, 400);
      } else strip();
    }
    if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
  });
  document.body.append(dialog);
  viewer = current;
  dialog.showModal();
  (fullFirst ? full : close).focus({ preventScroll: true });
  if (push && readView(location.search) !== project.slug) {
    const state = history.state && typeof history.state === 'object' ? history.state : {};
    history.pushState({ ...state, view: project.slug }, '', location.pathname + withView(location.search, project.slug) + location.hash);
  }
  return dialog;
}

/** 網址的 ?view= 跟檢視窗同步：載入時打開、上一頁／下一頁時開或關。整頁只裝一次。 */
let watching = false;
function watchView(site) {
  if (watching) return;
  watching = true;
  const sync = () => {
    const slug = readView(location.search);
    if (viewer && viewer.slug !== slug) viewer.dialog.close();
    if (!slug || viewer) return;
    const project = site.projects.find(p => p.slug === slug && !p.external);
    if (project) openProject(site, project, { history: false });
    else history.replaceState(history.state, '', location.pathname + withView(location.search, null) + location.hash);
  };
  addEventListener('popstate', sync);
  if (new URLSearchParams(location.search).has('view')) setTimeout(sync, 0);   // 等版型第一次畫完
}

/**
 * 按上一頁（或重新整理）回來時，回到原本捲到的位置。內容是讀完資料才畫的，所以等版型畫完才捲；
 * 版面還不夠高就每一格再試（最多約 2 秒），使用者自己捲了就停。位置存在 sessionStorage，鍵是路徑加查詢字串（不含 view）。
 * 一般點連結進來的不會捲，從最上面開始。
 */
let keeping = false;
function keepScroll() {
  if (keeping || !('scrollRestoration' in history)) return;
  keeping = true;
  history.scrollRestoration = 'manual';
  const key = () => scrollKey(location.pathname, location.search);
  const save = () => { try { sessionStorage.setItem(key(), String(Math.round(scrollY))); } catch { /* 不能存就算了 */ } };
  addEventListener('pagehide', save);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  const type = performance.getEntriesByType?.('navigation')[0]?.type;
  if (type !== 'back_forward' && type !== 'reload') return;
  let target = 0;
  try { target = Number(sessionStorage.getItem(key())) || 0; } catch { /* 沒有就算了 */ }
  if (target <= 0) return;
  let stopped = false, last = null, frames = 0;
  const stop = () => { stopped = true; };
  for (const name of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(name, stop, { once: true, passive: true });
  const step = () => {
    if (stopped || (last !== null && Math.abs(scrollY - last) > 2)) return;   // 位置不是我們捲的：使用者在動
    const max = document.documentElement.scrollHeight - innerHeight;
    scrollTo({ top: Math.min(target, max), behavior: 'instant' });
    last = scrollY;
    if ((max >= target && document.readyState === 'complete') || ++frames > 120) return;
    requestAnimationFrame(step);
  };
  setTimeout(() => requestAnimationFrame(step), 0);   // loadSite 之後版型同步畫的內容先畫完
}

/**
 * 頁面上的自訂板塊（data/site.json 的 pages[].blocks），回傳元素陣列，沒有樣式。
 * class：.block .block-<type> .block-title .block-body。card(project) 由版型提供，回傳一張作品卡。
 */
export function renderBlocks(site, page, card) {
  const url = value => new URL(value, ROOT).href;
  const body = {
    text: b => site.t(b.text).split(/\n{2,}/).map(p => el('p', {}, p)),
    projects: b => site.projects.filter(p => b.slugs?.length ? b.slugs.includes(p.slug) : p.category === b.category).map(card),
    links: b => el('ul', {}, b.items.map(l => el('li', {}, el('a', linkAttrs(site, l.url), site.t(l.label))))),
    image: b => el('img', { src: url(b.url), alt: site.t(b.alt), loading: 'lazy' }),
    embed: b => el('iframe', { src: url(b.url), title: b.title ? site.t(b.title) : site.t(page.label), loading: 'lazy' }),
  };
  return (page?.blocks ?? []).filter(b => body[b.type]).map(b =>
    el('section', { class: `block block-${b.type}` },
      b.title && el('h2', { class: 'block-title' }, site.t(b.title)),
      el('div', { class: 'block-body' }, body[b.type](b))));
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 動畫迴圈：分頁隱藏時瀏覽器會自己停。回傳停止函式；減少動態時只畫一格。 */
export function animate(draw) {
  let id = 0, last = performance.now();
  const step = now => { draw(now, Math.min(now - last, 50)); last = now; if (!reducedMotion()) id = requestAnimationFrame(step); };
  id = requestAnimationFrame(step);
  return () => cancelAnimationFrame(id);
}
