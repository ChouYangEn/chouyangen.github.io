// The site's layout — shared view code for every page (Home · Works · Writing · Log · About, plus topic, post, project and travel pages).
// The pages are the HTML files in the site root; their code and styles live here in layout/. Content and behaviour come from core/site.js;
// this file only draws. Each stage is a scene of our own carrying a bento grid of tiles; an elevator on the side marks the stage you are on.
// Eight themes (THEMES below, themes.css); day or night per theme, and a toggle opens a circle of the other one from where you clicked.
import { el, linkAttrs, renderBlocks, reducedMotion } from '../core/site.js';
import { gamesOf, playTarget, introHref } from '../core/games.js';
import { ratingOf, firstSentence } from '../core/gallery.js';
import { pickMark } from './chapters/pick.js';
import { toggleDevMode, setDevMode, viewerRender } from '../core/dev-mode.js';
export { el, linkAttrs, reducedMotion };
import { copy } from './chapters/copy.js';
export { copy } from './chapters/copy.js';
import { categoryOf, extra, icons, drawnCover, iconColor, iconBox } from './chapters/marks.js';
export { readVisited, markVisited, seriesColor, isTodo, latestFirst, categoryOf, extra, icons, drawnCover, iconColor, iconBox } from './chapters/marks.js';
export { badge, devOnly, kindOf, topicName, postHref, devBadge, devHiddenNotice, devCounts, postRow, kindIcon, postCard, researchCard, adrCard, logRow, introTile, chipRow, queryParam, setQuery } from './chapters/posts.js';

const THEME_KEY = 'chapters-theme';   // day/night, a visitor preference remembered across visits (the key keeps its old name so earlier choices stay)

/**
 * The site's themes (?theme=<id>; boot.js sets <html data-skin> before the page paints, remembered for the visit). atlas is the base look in
 * chapters.css, the rest are in themes.css. The first one is the default (gallery, chosen 2026-12-07) and is never written into links.
 * Keep the ids in step with boot.js and the table at the top of themes.css.
 */
export const THEMES = [
  { id: 'gallery', label: { zh: '畫廊白', en: 'Gallery White' } },
  { id: 'mint', label: { zh: '薄荷', en: 'Studio Mint' } },
  { id: 'starmap', label: { zh: '星空', en: 'Starmap' } },
  { id: 'dusk', label: { zh: '黃昏到黎明', en: 'Dusk to Dawn' } },
  { id: 'atlas', label: { zh: '地圖', en: 'Atlas' } },
  { id: 'graphite', label: { zh: '石墨', en: 'Graphite' } },
  { id: 'blueprint', label: { zh: '藍圖薄荷', en: 'Blueprint Mint' } },
  { id: 'observatory', label: { zh: '觀測站', en: 'Observatory' } }];
export const DEFAULT_THEME = THEMES[0].id;
/** The pages this design has; core only lists pages whose needs are in here (see core/README.md). */
export const SUPPORTS = ['writing', 'column', 'log', 'topic', 'post'];
/** What every page of this design loads: posts and the log too, so whether a topic is public (header, footer, About) is the same on every page. */
export const LOAD = { posts: true, log: true, supports: SUPPORTS };
/** Header order and the labels the layout uses for the shared pages (data/site.json keeps its own labels). */
const NAV = ['home', 'gallery', 'writing', 'column', 'log', 'journey'];
const THEME_COLOR = { dark: '#111214', light: '#efeeea' };
window.__motion = true;   // boot.js drops html.anim if this module never arrives

/* ---------- theme (night by default; the choice is remembered; a circle of the new theme opens from the click point) ---------- */
export function currentTheme() { return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'; }
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* not allowed to store: the choice lasts for this page only */ }
  syncThemeColor(theme);
  for (const fn of themeListeners) fn(theme);
}
/** The browser chrome follows the page background of the current skin and theme (falls back to the default look's colours). */
function syncThemeColor(theme = currentTheme()) {
  let bg = '';
  try { bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); } catch { /* fine: use the default */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', /^#[0-9a-f]{3,8}$/i.test(bg) ? bg : THEME_COLOR[theme]);
}
const themeListeners = new Set();
export const onTheme = fn => { themeListeners.add(fn); return () => themeListeners.delete(fn); };
/** Switch theme; x,y is where the click happened, so the new theme grows from there. Falls back to a plain switch. */
export function toggleTheme(x = innerWidth / 2, y = innerHeight / 2) {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  const root = document.documentElement;
  if (!document.startViewTransition || reducedMotion() || document.hidden) { applyTheme(next); return; }
  root.classList.add('vt-still');   // chapters.css: no page slide and no header morph during the circle
  const vt = document.startViewTransition(() => applyTheme(next));
  vt.ready.then(() => {
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 700, easing: 'cubic-bezier(.3, .8, .3, 1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => {});
  vt.finished.finally(() => root.classList.remove('vt-still'));
}
const clickPoint = (node, e) => e.clientX || e.clientY ? [e.clientX, e.clientY] : (b => [b.left + b.width / 2, b.top + b.height / 2])(node.getBoundingClientRect());
export const themeClick = node => e => toggleTheme(...clickPoint(node, e));

/* ---------- developer mode: a hidden gesture on the day/night switch (core/dev-mode.js holds the flag itself; ?dev=1 / ?dev=0 in the URL
   is the plain way in and out). Tap or click the switch 14 times (7 round trips) within DEV_GESTURE_WINDOW, the mouse never leaving it, and
   it toggles on (then the same gesture turns it off again). Quiet on purpose: a small flash on the button, nothing that explains itself.
   Counted by where the click lands, not by its target: during the 700 ms theme circle (a view transition) the browser hit-tests the whole
   page as <html>, so clicks then never reach the button and it gets mouseleave/blur; listening on the button itself could never get past 1. */
const DEV_GESTURE_WINDOW = 10000;   // ms: the whole run of clicks has to fit in this long
const DEV_GESTURE_CLICKS = 14;      // 7 round trips
function flashDevGesture(node) {
  if (reducedMotion() || typeof node.animate !== 'function') return;
  try { node.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9) saturate(1.3)' }, { filter: 'brightness(1)' }],
    { duration: 220, iterations: 2, easing: 'ease-in-out' }); } catch { /* no Web Animations: skip the flash, the flag is still set */ }
}
function wireDevGesture(themeBtn) {
  let count = 0, firstAt = 0;
  const reset = () => { count = 0; firstAt = 0; };
  const onButton = e => {
    if (!themeBtn.isConnected) return false;
    if (themeBtn.contains(e.target)) return true;
    const r = themeBtn.getBoundingClientRect();   // keyboard clicks have no point (0,0) and a target, handled above
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };
  // the mouse left the button (by position, so the transition's mouseleave does not count); touch has no hover, so taps elsewhere reset
  document.addEventListener('pointermove', e => { if (count && e.pointerType === 'mouse' && !onButton(e)) reset(); }, { passive: true });
  document.addEventListener('click', e => {
    if (!onButton(e)) { reset(); return; }
    const now = Date.now();
    if (!firstAt || now - firstAt > DEV_GESTURE_WINDOW) { firstAt = now; count = 0; }
    count += 1;
    if (count < DEV_GESTURE_CLICKS) return;
    reset();
    toggleDevMode();
    flashDevGesture(themeBtn);
  }, true);
}
/* the developer banner: a small fixed pill (bottom left) on every page while the viewer is a developer, so the mode is never a secret
   to the person in it; "Leave" turns the flag off. Fades in and out, instantly under reduced motion. */
function mountDevBanner(site) {
  const label = el('span', { class: 'dev-banner-k' });
  // how much is still waiting for review (published, not a sample, not reviewed): the developer's to-do, always in sight
  const waiting = site.viewer === 'developer' ? site.posts.filter(p => !p.planned && !p.sample && !site.isPublicPost(p)) : [];
  const toReview = waiting.length, toFinal = waiting.filter(p => p.review === 'final').length;   // of those, how many are in final check (core/posts.js reviewState)
  const todo = el('span', { class: 'dev-banner-todo', hidden: !toReview });
  const leave = el('button', { type: 'button', class: 'dev-banner-leave', onclick: () => setDevMode(false) });
  const banner = el('div', { class: 'dev-banner', role: 'status', hidden: true }, el('i', { 'aria-hidden': 'true' }), label, todo, leave);
  site.onLang(() => { label.textContent = site.t(copy.devBanner); todo.textContent = site.t(copy.devToReview, { n: toReview }) + (toFinal ? site.t(copy.devToFinal, { n: toFinal }) : ''); leave.textContent = site.t(copy.devLeave); });
  const fade = (from, to) => reducedMotion() || typeof banner.animate !== 'function' ? null
    : banner.animate([{ opacity: from, translate: `0 ${8 * (1 - from)}px` }, { opacity: to, translate: `0 ${8 * (1 - to)}px` }], { duration: 200, easing: 'ease-out' });
  let showing = false;
  viewerRender(v => {
    showing = v === 'developer';
    if (showing) { if (banner.hidden) { banner.hidden = false; fade(0, 1); } return; }
    if (banner.hidden) return;
    const out = fade(1, 0);
    if (out) out.onfinish = () => { banner.hidden = showing ? banner.hidden : true; };   // re-entered mid-fade: stay up
    else banner.hidden = true;
  });
  document.body.append(banner);
}

/* ---------- motion: html.anim is set by the inline head script; pause everything while the tab is hidden ---------- */
document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('paused', document.hidden));
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', e => { if (e.matches) document.documentElement.classList.remove('anim'); });

/* ---------- the site chrome: pill logo, pill nav, language and theme ---------- */
/** The header pages in this design's order: Home, Works, Writing, Column, Log, About; custom pages (page.html?id=) after them. Focus is reached from Works. */
export function navPages(site) {
  const listed = NAV.map(id => site.pages.find(p => p.id === id)).filter(Boolean);
  const custom = site.pages.filter(p => !NAV.includes(p.id) && p.id !== 'focus');
  return [...listed, ...custom].map(p => ({ ...p, label: copy.nav[p.id] ?? p.label }));
}
export function mountChrome(site, { pageId } = {}) {
  const t = (k, v) => site.t(k, v);
  const skip = el('a', { class: 'skip', href: '#main' }, t(copy.skip));
  const nav = el('nav', { class: 'navp', 'aria-label': 'Site' });
  // day/night: a switch (role switch, checked = night); the knob carries the icon of the side it is on
  const knob = el('span', { class: 'theme-knob', 'aria-hidden': 'true' });
  const themeBtn = el('button', { class: 'theme-toggle', type: 'button', role: 'switch' }, knob);
  themeBtn.addEventListener('click', themeClick(themeBtn));
  wireDevGesture(themeBtn);   // hidden: 14 fast clicks/taps (7 round trips) on the switch toggle dev mode (core/dev-mode.js)
  const langBtn = el('button', { class: 'lang-switch', type: 'button', onclick: () => site.toggleLang() });
  const header = el('header', { class: 'site-header' },
    el('div', { class: 'box header-inner' },
      el('a', { class: 'logo', href: 'index.html' }, site.name, el('span', { class: 'dot-mark' }, '.')),
      nav,
      el('div', { class: 'header-tools' }, langBtn, themeBtn)));
  const labelTheme = () => {
    const dark = currentTheme() === 'dark';
    knob.replaceChildren(dark ? icons.moon() : icons.sun());
    themeBtn.setAttribute('aria-checked', String(dark));
    themeBtn.setAttribute('aria-label', t(dark ? copy.toLight : copy.toDark));
    themeBtn.title = t(dark ? copy.toLight : copy.toDark);
  };
  site.onLang(() => {
    nav.replaceChildren(...navPages(site).map(p => el('a', { href: p.file, 'aria-current': p.id === pageId ? 'page' : null }, t(p.label))));
    keepTheme(header);
    langBtn.textContent = t('language');
    langBtn.setAttribute('lang', site.lang === 'zh' ? 'en' : 'zh-Hant');
    labelTheme();
    keepChrome(header, site.lang);
  });
  onTheme(() => { labelTheme(); keepChrome(header, site.lang); });
  syncThemeColor();
  // boot.js may have put last page's header up already (keepChrome): the real one takes its place, so nothing moves
  const early = document.querySelector('.site-header.is-kept');
  if (early) { early.replaceWith(header); document.body.prepend(skip); } else document.body.prepend(skip, header);
  mountDevBanner(site);
  homeReturn(site, pageId === 'home');
  return header;
}
/* ---------- the header between pages: the pages draw everything after their data loads, so a new page would start with no header and the
   page transition (chapters.css, @view-transition) would have nothing to carry over. The drawn header is kept in sessionStorage (with the
   language and day/night it was drawn for) and boot.js puts it back before the next page's first paint; mountChrome then swaps in the real one.
   Our own markup from the same origin, nothing from outside. ---------- */
const CHROME_KEY = 'site-chrome';
function keepChrome(header, lang) {
  store(s => s.setItem(CHROME_KEY, JSON.stringify({ lang, theme: currentTheme(), html: header.outerHTML })));
}

/* ---------- coming back home: the visitor left home from a block, then clicked the site's Home link (logo, nav, footer) on another page:
   home opens where they were reading, not at the top. Stored per language in sessionStorage as the stage they were in plus the offset
   inside it (so a different layout after a language or width change still lands in the right stage). Only after a Home-link click
   (a short-lived flag set on that click); fresh visits, typed URLs and other links start at the top, and back/forward is left to core.
   The jump is always instant, so reduced motion is respected. ---------- */
const RETURN_KEY = lang => `atlas-home-return:${lang}`;
const RETURN_ARM = 'atlas-home-return-armed';
const HOME_DIR = new URL('../', import.meta.url).pathname;   // the pages sit in the site root, this file in layout/
const isHomeLink = a => {
  if (!a || a.target && a.target !== '_self' || a.hasAttribute('download')) return false;
  try {
    const u = new URL(a.href, location.href);
    return u.origin === location.origin && (u.pathname === HOME_DIR || u.pathname === `${HOME_DIR}index.html`) && !u.hash;
  } catch { return false; }
};
const store = (fn, fallback = null) => { try { return fn(sessionStorage); } catch { return fallback; } };
function homeReturn(site, isHome) {
  if (!isHome) {
    document.addEventListener('click', e => {
      if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (isHomeLink(e.target.closest?.('a[href]'))) store(s => s.setItem(RETURN_ARM, String(Date.now())));
    });
    return;
  }
  const where = () => {
    const top = (document.querySelector('.site-header')?.offsetHeight ?? 0) + 8;
    const stages = [...document.querySelectorAll('.lv[id]')];
    const here = stages.filter(s => s.getBoundingClientRect().top <= top).pop() ?? stages[0];
    return { id: here?.id ?? null, off: here ? Math.round(scrollY - (here.getBoundingClientRect().top + scrollY)) : 0, y: Math.round(scrollY) };
  };
  const save = () => store(s => s.setItem(RETURN_KEY(site.lang), JSON.stringify(where())));
  addEventListener('pagehide', save);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });

  const armed = Number(store(s => { const v = s.getItem(RETURN_ARM); s.removeItem(RETURN_ARM); return v; }));
  const type = performance.getEntriesByType?.('navigation')[0]?.type ?? 'navigate';
  if (!armed || Date.now() - armed > 60000 || type !== 'navigate') return;
  const saved = store(s => JSON.parse(s.getItem(RETURN_KEY(site.lang)) ?? 'null'));
  if (!saved || typeof saved !== 'object' || !(saved.y > 0)) return;
  // the content is drawn after the data loads and images keep arriving: retry each frame (about 2 s at most) until the page is tall enough;
  // stop as soon as the visitor scrolls, taps or types
  let stopped = false, last = null, frames = 0;
  const stop = () => { stopped = true; };
  for (const name of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(name, stop, { once: true, passive: true });
  const step = () => {
    if (stopped || (last !== null && Math.abs(scrollY - last) > 2)) return;
    const anchor = saved.id && document.getElementById(saved.id);
    const target = anchor ? anchor.getBoundingClientRect().top + scrollY + (Number(saved.off) || 0) : saved.y;
    const max = document.documentElement.scrollHeight - innerHeight;
    scrollTo({ top: Math.max(0, Math.min(target, max)), behavior: 'instant' });
    last = scrollY;
    if ((anchor && max >= target && document.readyState === 'complete') || ++frames > 120) return;
    requestAnimationFrame(step);
  };
  setTimeout(() => requestAnimationFrame(step), 0);   // after home's first render, which runs right after loadSite
}

/* ---------- the scene behind a stage: all our own. A sky, a few abstract layers (.bg-1/.bg-2/.bg-3) and one orb;
   what they look like is decided per theme in chapters.css (atlas) and themes.css (gallery wall, mint blobs, a star chart, a dusk-to-dawn sky with
   blueprint rulers, a technical drawing, a blueprint sheet, an observatory). Cheap: gradients and transforms only, paused while hidden, still under reduced motion. ---------- */
/** n picks the scene (1–6). Only the home story numbers its stages; the other pages pass plain: true and borrow a scene without the stage numeral. */
export function stage(n, { id, tag = 'section', children = [], label, plain = false } = {}) {
  const sky = el('div', { class: 'lv-sky', 'aria-hidden': 'true' },
    el('div', { class: 'stars' }, el('i')),
    el('span', { class: 'orb' }), el('span', { class: 'bg bg-1' }), el('span', { class: 'bg bg-2' }), el('span', { class: 'bg bg-3' }));
  return el(tag, { class: `lv lv-${n}${plain ? ' lv-plain' : ''}`, id, 'aria-label': label }, sky, el('div', { class: 'lv-in' }, el('div', { class: 'box' }, ...children)));
}
/** The theme on this page (boot.js put it on <html data-skin>). */
export const skin = () => { const s = document.documentElement.dataset.skin; return THEMES.some(x => x.id === s) ? s : DEFAULT_THEME; };
/** The theme picker in the credits: one link per theme, by name, to this same page with ?theme=<id>; the current one marked.
    The links use the page's own path, so they also work on games/index.html, which sets <base href="../">. */
export function skinPicker(site) {
  const here = location.pathname;
  const q = new URLSearchParams(location.search);
  const current = skin();
  return el('span', { class: 'skin-pick', role: 'group', 'aria-label': site.t(copy.look) },
    el('span', { class: 'k' }, site.t(copy.look)),
    ...THEMES.map(x => {
      q.set('theme', x.id);
      return el('a', { href: here + '?' + q, 'data-skin': x.id, 'aria-current': x.id === current ? 'true' : null, title: site.t(copy.lookPick, { name: site.t(x.label) }) }, site.t(x.label));
    }));
}
/** Same-folder page links (and the games hub, games/) carry ?theme= so the pick survives the tabs, the language switch and sharing. */
export function keepTheme(root = document) {
  const s = skin();
  if (s === DEFAULT_THEME) return;
  for (const a of root.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href');
    if (!/^([a-z]+\.html|games\/(index\.html)?)(\?|#|$)/.test(href) || /[?&]theme=/.test(href)) continue;
    const [path, hash = ''] = href.split('#');
    a.setAttribute('href', path + (path.includes('?') ? '&' : '?') + 'theme=' + s + (hash ? '#' + hash : ''));
  }
}
/** The "STAGE n · name" tag that heads each stage. */
export const stageTag = (site, n, name) => el('span', { class: 'lv-tag' }, el('span', { class: 'mono' }, `${site.t(copy.stage)} ${n}`), el('b', {}, name));

/* ---------- the elevator: fixed on the side (a bar at the bottom up to 1280 px wide), marks the current stage. Its numbers, names and order are the
   home plan's, the same the stage tags print, and a stage counts as current once its tag has come up into the top 80% of the window, so the tag
   you can read and the lit number agree. The name shows on hover or focus only: a name flashing on every change sat over the tiles. ---------- */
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
  // each stage is marked by its tag ("STAGE n · name"); a stage without one falls back to its top edge
  const markers = sections.map(s => s?.querySelector('.lv-tag') ?? s);
  let current = -1, queued = false;
  const update = () => {
    const line = innerHeight * .8;
    let idx = 0;
    markers.forEach((m, i) => { if (m && m.getBoundingClientRect().top <= line) idx = i; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) idx = markers.length - 1;   // the very end is the last stage
    if (idx !== current) {
      current = idx;
      items.forEach((a, i) => { a.classList.toggle('on', i === idx); i === idx ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'); });
      nav.style.setProperty('--elev-p', String(idx / Math.max(1, items.length - 1)));
      label.textContent = stages[idx].name;
    }
    nav.classList.toggle('is-shown', scrollY > 160);
  };
  const onScroll = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; update(); }); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  update();
  elevState = { stop() { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); } };
  return nav;
}

/* ---------- reveal: tiles pop in reading order (top, then left), heat cells scale in, numbers count up ---------- */
let revealIO = null;
export function reveal(root = document) {
  keepTheme(root);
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
/**
 * dates: ['YYYY-MM-DD', …] (one per event) or a Map of 'YYYY-MM-DD' → count (site.activity.heat.days).
 * The window covers `weeks` weeks and ends on `end` when given (today for fresh GitHub data, so quiet weeks show),
 * otherwise on the latest date (so it is never empty). `label` replaces the default aria-label.
 */
export function heatMap(site, dates, { weeks = 8, end: endDay = null, label = null } = {}) {
  const counts = new Map();
  const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (dates instanceof Map) { for (const [d, n] of dates) if (isDay(d) && n > 0) counts.set(d, n); }
  else for (const d of dates) if (isDay(d)) counts.set(d, (counts.get(d) ?? 0) + 1);
  const latest = endDay && isDay(endDay) ? endDay : [...counts.keys()].sort().pop();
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
  const grid = el('div', { class: 'heat', role: 'img', 'aria-label': label ?? site.t(copy.heatLabel, { weeks }) }, ...cells);
  const total = [...counts].reduce((sum, [d, n]) => d >= iso(first) && d <= latest ? sum + n : sum, 0);
  return { grid, from: iso(first), to: latest, weeks, total };
}

/**
 * The picture a works card is laid on (layout/gallery.js, layout/upcoming.js; docs/design/showcase-card-template.md): the real screenshot (cover) when
 * there is one. Without one a cover is generated from the project's own mark and never imitates a screenshot: its mark colour fading into near-black,
 * the mark itself huge and faint, a dot pattern. Decorative (aria-hidden): the card's name and label say what it is.
 */
const lightColor = c => { const m = /^#([0-9a-f]{6})$/i.exec(c ?? ''); if (!m) return false; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 200; };
export function cardCover(site, project, { cover = project.cover } = {}) {
  if (cover) return el('span', { class: 'item-bg', 'aria-hidden': 'true' }, el('img', { src: cover, alt: '', loading: 'lazy', decoding: 'async' }));
  const ic = project.icon, spec = ic && typeof ic === 'object' ? ic : {};
  const base = spec.bg && !lightColor(spec.bg) ? spec.bg : spec.fg && !lightColor(spec.fg) ? spec.fg : iconColor(project.slug);
  const bg = el('span', { class: 'item-bg gen', 'aria-hidden': 'true' });
  bg.style.setProperty('--c', base);
  bg.append(typeof ic === 'string' && ic ? el('img', { class: 'gen-mark', src: ic, alt: '', loading: 'lazy', decoding: 'async' })
    : el('span', { class: 'gen-mark' }, spec.glyph ?? site.t(project.title).trim().charAt(0).toUpperCase()));
  return bg;
}

/* ---------- the owner's rating (data field `rating`, 1 or 0.5; docs/design/showcase-card-template.md) ----------
   One mark everywhere (chapters/pick.js): a flat square tile with a star, filled (1: see this first) or outlined (0.5: also worth a look).
   Only good work is marked, so there is no low score to read. No rating → null, so nothing is drawn and no number is made up.
   On a card that is one big link the link's aria-label is what is read, so the cards add ratingNote() to it and their mark is decoration. */
export const ratingNote = (site, p) => ratingOf(p) ? site.t(ratingOf(p) === 1 ? copy.ratingTop : copy.ratingGood) : '';
/** The mark for a project, or null without a rating. said: outside a link (the project page's head, the peek) the mark names itself. */
export const ratingMark = (site, p, { said = false } = {}) => ratingOf(p) ? pickMark(ratingOf(p), said ? ratingNote(site, p) : '') : null;
/** A link card's aria-label with the rating added when there is one. */
export const withRating = (site, p, label) => ratingOf(p) ? `${label}（${ratingNote(site, p)}）` : label;

/* ---------- the full-bleed showcase card (docs/design/showcase-card-template.md): a dark card, the screenshot fills it as background,
   title + summary + open overlaid. Used for a collection's members with a real screenshot on the project page. Everywhere a project is listed
   (Works, the home's picks, a topic, custom blocks) the works card below is the one card. ---------- */
const openLabelOf = (site, p) => p.type === 'game' ? site.t(copy.play) : site.t(copy.openIt);
export function showcaseBleed(site, p, { meta = null } = {}) {
  const t = (k, v) => site.t(k, v);
  return el('a', { class: 't c2 shot-tile showcase-bleed', ...linkAttrs(site, p), 'aria-label': withRating(site, p, `${openLabelOf(site, p)}：${t(p.title)}`) },
    p.cover ? el('img', { class: 'shot-img', src: p.cover, alt: '', loading: 'lazy', decoding: 'async' }) : el('span', { class: 'shot-img' }, drawnCover(site, p)),
    el('div', { class: 'col shot-text' },
      el('span', { class: 'k' }, meta ?? categoryOf(site, p)),
      el('b', { class: 'name tt' }, t(p.title)),
      el('p', { class: 'p', style: 'font-size:14px' }, t(p.summary)),
      el('span', { class: 'pill pill-line pill-sm', style: 'margin-top:auto;align-self:flex-start' }, openLabelOf(site, p))),
    ratingMark(site, p));
}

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
  // hover intent: the pointer has to rest on a tile for a moment before the card shows, so crossing the wall opens nothing; once a card is up,
  // moving to the next tile switches quickly. Leaving before the wait is over cancels it. Keyboard focus opens at once; touch is a tap (below).
  const REST = 350, SWITCH = 90, GRACE = 120;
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
  const closeSoon = () => { clearTimeout(closeTimer); closeTimer = setTimeout(close, GRACE); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  // scrolling closes the card, except the scroll that focusing a tile below the fold causes itself
  const onScroll = () => { if (active && !peek.classList.contains('is-sheet') && performance.now() - openedAt > 400) close(); };
  peek.addEventListener('click', e => { if (e.target.closest('[data-peek-close]')) close(); });
  backdrop.addEventListener('click', close);
  addEventListener('keydown', onKey); addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', close);
  for (const tile of tiles) {
    if (hoverable) {
      tile.addEventListener('mouseenter', () => { clearTimeout(closeTimer); clearTimeout(openTimer); openTimer = setTimeout(() => open(tile, false), peek.hidden ? REST : SWITCH); });
      tile.addEventListener('mouseleave', () => { clearTimeout(openTimer); closeSoon(); });
      tile.addEventListener('focus', () => { if (tile.matches(':focus-visible')) { clearTimeout(openTimer); open(tile, false); } });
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
/** A game's intro view on the games hub, when the game's own link does not already go there (core/games.js playTarget); otherwise null. */
function introOf(site, project) {
  if (!['play', 'sim'].includes(project.category)) return null;
  const game = gamesOf(site.play, site.projects).find(g => g.id === project.slug);
  return game && !playTarget(game).intro ? new URL(`../${introHref(game.id)}`, import.meta.url).href : null;
}
/** The content of a peek card for one project: the picture, the words, and every link the project has (open, source, deep dive, how to play). */
export function peekCard(site, project, notes = []) {
  const t = (k, v) => site.t(k, v), title = t(project.title);
  return el('div', { class: 'peek-inner' },
    el('button', { class: 'peek-close', type: 'button', 'data-peek-close': true, 'aria-label': t('close') }, '×'),
    el('div', { class: 'peek-shot' }, project.cover ? el('img', { src: project.cover, alt: '', loading: 'lazy', decoding: 'async' }) : cardCover(site, project)),
    el('div', { class: 'peek-body' },
      el('div', { class: 'peek-head' }, iconBox(site, project, 'sm'), el('div', {}, el('b', {}, title), el('span', { class: 'k' }, project.positioning ? t(project.positioning) : categoryOf(site, project))),
        el('span', { class: 'st' }, el('span', { class: `dot${project.external ? '' : ' live'}` }), project.external ? t(copy.external) : t(copy.hosted))),
      // the owner's pick sits across the picture's lower edge, as it sits across the card's edge on the wall
      ratingMark(site, project, { said: true }),
      el('p', { class: 'p' }, t(project.summary)),
      el('div', { class: 'tags' }, project.tags.map(x => el('span', { class: 'tag' }, x))),
      el('div', { class: 'peek-actions' },
        el('a', { class: 'pill pill-dark pill-sm', ...linkAttrs(site, project) }, project.type === 'game' ? t(copy.play) : t(copy.openIt), project.external && el('span', { class: 'ext-mark' })),
        project.repo && project.repo !== project.url && el('a', { class: 'pill pill-line pill-sm', ...linkAttrs(site, project.repo) }, t(copy.source), el('span', { class: 'ext-mark' })),
        project.deep && el('a', { class: 'pill pill-soft pill-sm', href: `project.html?id=${project.slug}#deep` }, t(copy.deepDive)),
        // a game that opens straight into play (its own title card) still has an intro on the games hub: the controls and the visitor's best
        introOf(site, project) && el('a', { class: 'pill pill-soft pill-sm', href: introOf(site, project) }, t(copy.howToPlay))),
      // the facts a small card leaves out (the caller's notes: latest release, last update…), then the date it was added
      [...notes, project.added && `${t(copy.added)} · ${project.added}`].some(Boolean) && el('p', { class: 'peek-note' }, [...notes, project.added && `${t(copy.added)} · ${project.added}`].filter(Boolean).join(' · '))));
}

/* ---------- the works card (canonical; docs/design/showcase-card-template.md "作品卡"): one picture block for every project, the same card
   wherever a project is shown: the Works page (layout/gallery.js), the home's picks, a topic's work, custom blocks. The picture (the real
   screenshot, or a cover generated from the mark: cardCover) is the background; on it the mark, a status, the kind, the name and one line.
   workCard is the small card (a collection is wide, with its members' marks); workCardWide is the featured card (a project with focus: true)
   with the panel, "where it got hard" and one button. Both read data only; a page that wants the peek (the closer look on hover) calls mountPeek. */
/** The top of a small card: the project's mark, and the owner's pick at the other end of the row when it has one. */
export const markRow = (site, p, size = '') => ratingOf(p) ? el('span', { class: 'mark-row' }, iconBox(site, p, size), ratingMark(site, p)) : iconBox(site, p, size);
const cardWords = {
  hardPart: { zh: '難在哪', en: 'Where it got hard' },
  latest: { zh: '最新 {tag}', en: 'latest {tag}' },
  updated: { zh: '{month} 更新', en: 'updated {month}' },
  archived: { zh: '已封存', en: 'Archived' },
  playable: { zh: '可以玩', en: 'Playable' },
  released: { zh: '有發布', en: 'Released' },
  onSite: { zh: '本站', en: 'On site' },
  offSite: { zh: '外部', en: 'External' },
  count: { zh: '{n} 個{noun}', en: '{n} {noun}' },
  seeMembers: { zh: '看裡面的 {n} 個{noun}', en: 'See the {n} {noun} inside' },
  shotTodo: { zh: '截圖待補', en: 'Screenshots to come' },
};
/**
 * The status on a card: a dot and two to four characters, from data that exists and nothing else. In this order: archived (project.live), a game
 * played here, a published release (project.live.release; a collection's newest tag is one member's, so not for collections), an external link,
 * otherwise a page on this site. The version and the dates are in the peek (cardFacts).
 */
export const statusOf = (site, p) => {
  if (p.live?.archived) return { kind: 'off', text: site.t(cardWords.archived) };
  if (p.type === 'game') return { kind: 'play', text: site.t(cardWords.playable) };
  if (p.live?.release?.tag && !p.members?.length) return { kind: 'rel', text: site.t(cardWords.released) };
  return p.external && !p.members?.length ? { kind: 'ext', text: site.t(cardWords.offSite) } : { kind: 'site', text: site.t(cardWords.onSite) };
};
const statusPill = (site, p) => { const s = statusOf(site, p); return el('span', { class: `st st-${s.kind}` }, el('span', { class: 'dot' }), s.text); };
/** What the small card leaves out, for the peek: the latest release, the month of the last update, screenshots still to be taken. */
export const cardFacts = (site, p) => [
  p.live?.release?.tag && !p.members?.length && site.t(cardWords.latest, { tag: p.live.release.tag }),
  typeof p.live?.pushedAt === 'string' && site.t(cardWords.updated, { month: p.live.pushedAt.slice(0, 7) }),
  p.coverTodo && !p.cover && site.t(cardWords.shotTodo)];
/** The name as a card shows it: without the real name in parentheses (the whole title is in the card's label, the peek and the project's page). */
export const shortName = (site, p) => { const title = site.t(p.title); return title.replace(/\s*[（(].*$/, '') || title; };
/**
 * The real name the short name leaves out, for the card's kicker line (「小工具 · KaraStrum」), so a search hit on it shows on the card. Only when
 * the parenthesis holds a name: its text is part of the English title. The English card already shows that name, so it gets nothing; neither do
 * notes such as （學習筆記） or （原 ntu_easy_llm）.
 */
export const hiddenName = (site, p) => {
  const title = site.t(p.title), en = p.title?.en, m = title.match(/[（(]\s*([^（()）]+?)\s*[)）]\s*$/);
  return m && typeof en === 'string' && title !== en && en.includes(m[1]) ? m[1] : null;
};
/** The kicker line on a card: what it is (category or positioning), then the hidden real name if there is one. */
const kindLine = (site, p, kind) => { const name = hiddenName(site, p); return name ? [kind, ' ', el('span', { class: 'kind-name' }, '· ', name)] : kind; };
/** A collection says how many it holds and shows the first few members' marks. */
const membersOf = (site, p) => el('span', { class: 'member-strip', 'aria-hidden': 'true' },
  el('span', { class: 'member-n' }, site.t(cardWords.count, { n: p.members.length, noun: site.t(p.memberNoun) })),
  p.members.slice(0, 5).map(m => iconBox(site, m, 'xs')),
  p.members.length > 5 && el('span', { class: 'member-more' }, `+${p.members.length - 5}`));
/** The small works card. One link covers it; a collection (members) opens its own page, where every member is shown. */
export function workCard(site, p) {
  const t = (k, v) => site.t(k, v), title = t(p.title);
  const open = p.type === 'game' ? t(copy.play) : t(copy.openIt);
  const many = p.members?.length ? p.members : null;
  const link = many ? { href: `project.html?id=${p.slug}` } : linkAttrs(site, p);
  const label = withRating(site, p, many ? `${t(cardWords.seeMembers, { n: many.length, noun: t(p.memberNoun) })}：${title}` : `${open}：${title}`);
  const a = el('a', { class: `t item${p.focus || many ? ' c2' : ''}${p.cover ? ' has-shot' : ''}${many ? ' collection' : ''}${ratingOf(p) ? ' rated' : ''}`, ...link, 'data-peek': title, 'aria-label': label },
    cardCover(site, p),
    el('span', { class: 'top' }, iconBox(site, p), statusPill(site, p)),
    el('span', { class: 'item-body' },
      el('span', { class: 'kind' }, kindLine(site, p, categoryOf(site, p))),
      el('b', { class: 'name' }, shortName(site, p)),
      el('span', { class: 'desc' }, t(p.summary)),
      many && membersOf(site, p)),
    ratingMark(site, p));
  a.__peek = () => peekCard(site, p, cardFacts(site, p));
  a.__project = p;
  return a;
}
/**
 * The featured works card (a project with focus: true), wide: the picture, and on it a panel with what it is (positioning), the name, one line,
 * where it got hard (the first sentence of deep.hardest, as written) and one button. One link covers the whole card (.cover-link), the button
 * says where it goes; a collection (members) opens its own page. The deep dive is a quiet link beside the button. wide: the whole row.
 */
export function workCardWide(site, p, { wide = false } = {}) {
  const t = (k, v) => site.t(k, v), title = t(p.title), id = `hard-${p.slug}`;
  const pick = [p.deep?.hardest, p.deep?.problem].find(v => v && typeof v === 'object');
  const line = pick ? firstSentence(t(pick)) : '';
  const many = p.members?.length ? p.members : null;
  const href = `project.html?id=${p.slug}`;
  const link = many ? { href } : linkAttrs(site, p);
  const go = many ? t(cardWords.seeMembers, { n: many.length, noun: t(p.memberNoun) }) : p.type === 'game' ? t(copy.play) : t(copy.openIt);
  return el('article', { class: `t ${wide ? 'c4' : 'c2'} item hard${p.cover ? ' has-shot' : ''}${many ? ' collection' : ''}${ratingOf(p) ? ' rated' : ''}`, 'aria-labelledby': id },
    cardCover(site, p),
    el('a', { class: 'cover-link', ...link, 'aria-label': withRating(site, p, `${go}：${title}`) }),
    el('div', { class: 'top' }, iconBox(site, p), statusPill(site, p)),
    el('div', { class: 'item-body' },
      el('span', { class: 'kind' }, kindLine(site, p, p.positioning ? t(p.positioning) : categoryOf(site, p))),
      el('h3', { class: 'name', id }, shortName(site, p)),
      el('p', { class: 'desc' }, t(p.summary)),
      line ? el('p', { class: 'hard-line' }, el('span', { class: 'hard-k' }, t(cardWords.hardPart)), el('span', { class: 'hard-t' }, line)) : null,
      many && membersOf(site, p),
      el('div', { class: 'actions' },
        el('span', { class: 'pill pill-sm card-go', 'aria-hidden': 'true' }, go, many ? ' →' : p.external && el('span', { class: 'ext-mark' })),
        p.deep && el('a', { class: 'quiet-link', href: `${href}#deep` }, t(copy.deepDive), ' →'))),
    ratingMark(site, p));
}
/** A page's custom blocks (data/site.json pages[].blocks); a projects block lists works cards. */
export const blocksFor = (site, page) => {
  const blocks = renderBlocks(site, page, p => workCard(site, p));
  return blocks.length ? blocks.map(b => el('div', { class: 't c4 grid-auto-tile' }, b)) : [];
};

/* ---------- the ending. Home gets the full stage 5: the tag, the contact card, the footer tiles and the credits.
   Every other page gets footerStage: the same footer tiles (brand with GitHub and email, the page links) and the credits, with no
   stage tag and no contact card, so a visitor always has a way to reach the owner without the story's ending being repeated. ---------- */
const ownerMail = site => { const x = extra(site); return typeof x.contact?.email === 'string' && x.contact.email.includes('@') ? x.contact.email : null; };
function footerTiles(site) {
  const t = (k, v) => site.t(k, v), mail = ownerMail(site);
  const page = id => site.pages.find(p => p.id === id);
  const link = (id, label) => page(id) && el('a', { href: page(id).file }, t(label ?? copy.nav[id] ?? page(id).label));
  const topics = site.topics.filter(x => x.public).map(x => el('a', { href: 'topic.html?id=' + x.id }, t(x.label)));
  return el('div', { class: 'grid grid-auto footer-grid' },
    el('div', { class: 't c2 footer-brand' },
      el('a', { class: 'logo', href: 'index.html' }, site.name, el('span', { class: 'dot-mark' }, '.')),
      el('p', { class: 'p' }, t(copy.brandLine)),
      el('div', { class: 'footer-social' },
        el('a', { ...linkAttrs(site, site.github), 'aria-label': 'GitHub' }, icons.github()),
        mail && el('a', { class: 'footer-mail mono', href: `mailto:${mail}` }, mail))),
    el('nav', { class: 't c2 footer-links', 'aria-label': t(copy.pages) },
      el('div', {}, el('span', { class: 'k' }, t(copy.colWorks)), link('gallery', copy.colWorks), link('focus', copy.featuredLink), el('a', { href: 'games/' }, t(copy.allGames))),
      el('div', {}, el('span', { class: 'k' }, t(copy.colWriting)), link('writing'), link('log'), ...topics),
      el('div', {}, el('span', { class: 'k' }, t(copy.colAbout)), link('journey'), el('a', { href: 'travel.html' }, t(copy.travelMap)), el('a', { ...linkAttrs(site, site.github) }, 'GitHub', el('span', { class: 'ext-mark' })))));
}
/** The light footer for every page but home. */
export function footerStage(site) {
  const t = (k, v) => site.t(k, v);
  const credits = el('div', { class: 'lv-credits' },
    el('span', {}, t(copy.colophon)),
    skinPicker(site),
    el('a', { href: 'index.html' }, t(copy.backHome), ' ↑'));
  return stage(6, { id: 'site-footer', tag: 'footer', plain: true, children: [footerTiles(site), credits] });
}
/** Home's last stage: the goal (contact card), then the footer. n is its number in the story (stages with nothing to show are left out). */
export function goalStage(site, n = 6) {
  const t = (k, v) => site.t(k, v);
  const x = extra(site), mail = ownerMail(site);
  const scene = el('div', { class: 'goal-mark hide-m', 'aria-hidden': 'true' }, el('span', { class: 'goal-ring' }), el('span', { class: 'goal-ring' }), el('span', { class: 'goal-ring' }));
  const contactTile = el('section', { class: 't contact', id: 'contact', 'aria-labelledby': 'contact-h' },
    el('div', { class: 'col' },
      el('h2', { class: 'h-sec contact-h', id: 'contact-h' }, t(copy.goalTitle)),
      el('p', { class: 'p' }, t(copy.goalText)),
      el('div', { class: 'row', style: 'flex-wrap:wrap;margin-top:6px' },
        el('a', { class: 'pill pill-dark pill-lg', ...linkAttrs(site, site.github) }, icons.github(), t(copy.onGitHub), el('span', { class: 'ext-mark' })),
        mail && el('a', { class: 'pill pill-soft pill-lg mono', href: `mailto:${mail}` }, mail),
        mail && el('button', { class: 'pill pill-line pill-lg', type: 'button', onclick(e) { const b = e.currentTarget; navigator.clipboard?.writeText(mail).then(() => { b.textContent = t(copy.copied); }).catch(() => { location.href = `mailto:${mail}`; }); } }, t(copy.copyMail)),
        ...(Array.isArray(x.contact?.links) ? x.contact.links.filter(l => l?.url && l?.label).map(l => el('a', { class: 'pill pill-line pill-lg', ...linkAttrs(site, l.url) }, t(l.label), el('span', { class: 'ext-mark' }))) : []))),
    scene);
  const credits = el('div', { class: 'lv-credits' },
    el('span', {}, el('span', { class: 'mono' }, t(copy.thanks).toUpperCase()), ' · ', t(copy.colophon)),
    skinPicker(site),
    el('a', { href: '#lv-1' }, t(copy.backToStart), ' ↑'));
  return stage(n, { id: 'lv-goal', tag: 'footer', children: [
    el('div', { class: 'sec-h lv-sec goal-h' }, stageTag(site, n, t(copy.s5))),
    contactTile, footerTiles(site), credits] });
}

