// Part of layout/chapters.js, moved here unchanged (2026-12-14): small helpers and marks shared by the cards and lists: visited posts, series colours, icons, project marks (iconBox) and drawn covers.
// Pages import these names from layout/chapters.js as before; see docs/handoff/20261214-architecture-refactor.md.
import { el } from '../../core/site.js';

/* ---------- visited posts: which ones this browser has opened (layout/post.js records; the Writing cards below read it back). Front-end only,
   one browser's own localStorage, never sent anywhere. A read that fails (storage blocked) is treated as "nothing visited yet". The column page
   (layout/column.js) reads the same list for its episodes' "Read" mark and each series' progress. ---------- */
const VISITED_KEY = 'visited-posts';
export const readVisited = () => { try { const v = JSON.parse(localStorage.getItem(VISITED_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
/** Called from a post page once it has a real post to show, so a card here knows it was opened. */
export function markVisited(id) {
  if (!id) return;
  try {
    const list = readVisited();
    if (!list.includes(id)) localStorage.setItem(VISITED_KEY, JSON.stringify([...list, id]));
  } catch { /* storage blocked: visited state just does not persist */ }
}
export const isVisited = id => readVisited().includes(id);

/* ---------- a column series' colour, fixed per series id (layout/writing.js's series banner and sort-by-series). The palette is 8 mid-tone,
   fairly saturated colours spaced around the hue wheel so neighbours read as different at a glance but none clashes; all are dark enough for
   white text (same contrast band as ICON_COLORS above). The hash (not Math.random) means a series keeps the same colour on every visit and
   render, without storing anything. ---------- */
const SERIES_COLORS = ['#2563eb', '#0d9488', '#b45309', '#be123c', '#7c3aed', '#0e7490', '#4d7c0f', '#a21caf'];
export const seriesColor = id => SERIES_COLORS[[...String(id ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 11) % SERIES_COLORS.length];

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
  // the kinds of post: research (a flask), article (a pen), tutorial (an open book), curated note (a bookmark)
  flask: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9 3h6M10 3v6.5L4.6 18.6A2 2 0 0 0 6.3 21.5h11.4a2 2 0 0 0 1.7-2.9L14 9.5V3M7 16h10"/>'),
  pen: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20zM14 7.5l2.5 2.5"/>'),
  book: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 6.5C10.5 5.2 8.6 4.5 6.5 4.5H3v14h3.5c2.1 0 4 .7 5.5 2 1.5-1.3 3.4-2 5.5-2H21v-14h-3.5c-2.1 0-4 .7-5.5 2zM12 6.5v14"/>'),
  // a thing still being made (upcoming.js): a small lock in its status pill
  lock: () => svg('0 0 24 24', '<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.4" fill="currentColor"/>'),
  bookmark: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M6 3.5h12v17l-6-4-6 4z"/>'),
  grid: () => svg('0 0 24 24', '<rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor" opacity=".55"/><rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor" opacity=".3"/>'),
};

/* ---------- drawn pictures for projects without a cover: a big initial on a soft tile with a cut shape ---------- */
export function drawnCover(site, project) {
  const title = site.t(project.title);
  const hash = [...project.slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7);
  const cx = 200 + (hash % 90), cy = 60 + (hash % 50), r = 70 + (hash % 40);
  return svg('0 0 320 200', `<rect class="paper" width="320" height="200"/><circle class="shape" cx="${cx}" cy="${cy}" r="${r}"/><rect class="shape-2" x="${(hash % 60) - 20}" y="110" width="${140 + hash % 60}" height="120" rx="24" transform="rotate(-8 100 170)"/>
    <text class="initial" x="26" y="166">${title.trim().charAt(0).toUpperCase()}</text>`, { class: 'drawn', role: 'img', 'aria-label': title });
}
/* ---------- a project's own mark (data field `icon`; see docs/design/showcase-card-template.md) ----------
   icon: "assets/icons/x.svg" (a logo file) | { glyph: "順", fg: "#2255D6", bg: "#FFFFFF" } (a styled character) | missing.
   Missing → the title's first character on a colour picked from the slug, so every project keeps the same colour.
   Never the screenshot: the cover is the picture of the UI, the icon is the project's face. */
const ICON_COLORS = ['#2563eb', '#0f766e', '#b45309', '#7c3aed', '#be123c', '#0369a1', '#4d7c0f', '#a21caf', '#c2410c', '#475569'];
export const iconColor = slug => ICON_COLORS[[...String(slug ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) % ICON_COLORS.length];
export function iconBox(site, project, size = '') {
  const ic = project.icon;
  const box = el('span', { class: `icon-box ${size}`.trim(), 'aria-hidden': 'true' });
  if (typeof ic === 'string' && ic) {
    box.classList.add('has-logo');
    box.append(el('img', { src: ic, alt: '', loading: 'lazy', decoding: 'async' }));
    return box;
  }
  const spec = ic && typeof ic === 'object' ? ic : {};
  box.classList.add('glyph');
  box.style.setProperty('--ib-bg', spec.bg ?? iconColor(project.slug));
  box.style.setProperty('--ib-fg', spec.fg ?? '#ffffff');
  box.textContent = spec.glyph ?? site.t(project.title).trim().charAt(0).toUpperCase();
  return box;
}
