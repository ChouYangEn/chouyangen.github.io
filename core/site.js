// 所有版型共用的 API：載入內容、雙語、Gallery 狀態、開啟作品。只給資料和行為，不帶任何樣式。說明見 core/README.md。
import { defaults, readState, writeState, query, tagsOf } from './gallery.js';

const ROOT = new URL('../', import.meta.url);
const LANG_KEY = 'site-lang';
const isExternal = url => /^https?:/i.test(url);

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
  const site = {
    ...info,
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
    listeners.forEach(fn => fn(site.lang));
  }
  apply();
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

/** 作品連結要用的屬性：el('a', linkAttrs(site, p), ...)。embed 的作品在頁內視窗打開，其他照一般連結。 */
export function linkAttrs(site, project) {
  const attrs = { href: project.url };
  if (project.external) return { ...attrs, target: '_blank', rel: 'noopener' };
  if (project.open !== 'embed') return attrs;
  return {
    ...attrs,
    onclick(event) {
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openProject(site, project);
    },
  };
}

/** 頁內視窗。樣式由各版型決定：.app-dialog、.app-dialog-bar、.app-dialog-frame。 */
export function openProject(site, project) {
  const title = site.t(project.title);
  const dialog = el('dialog', { class: 'app-dialog', 'aria-label': title },
    el('div', { class: 'app-dialog-bar' },
      el('strong', {}, title),
      el('a', { href: project.url }, site.t('openFull')),
      el('button', { type: 'button', onclick: () => dialog.close() }, site.t('close'))),
    el('iframe', { class: 'app-dialog-frame', src: project.url, title }));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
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
    links: b => el('ul', {}, b.items.map(l => el('li', {}, el('a', { href: url(l.url), ...(isExternal(l.url) && { target: '_blank', rel: 'noopener' }) }, site.t(l.label))))),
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
