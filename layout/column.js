// Site layout — column (column.html). Two views, chosen once when the page loads (core/columns.js columnView), never switched by a click:
// - menu (the normal page): the "All series" grid (one card per series: episode count, done/ongoing, title, dek, read progress) and, below it,
//   only the series the reader has opened. A card is a toggle button (aria-expanded): click it to open that series' block (kicker, title, dek,
//   intro, its episodes as a numbered timeline), click it again to close it; any number can be open at once. The open series live in the URL
//   as ?expand=a,b (core/columns.js withExpand), so a reload or a shared link shows the same menu with the same ones open.
// - focus (a link with ?open=a,b — the series bar on a post, a project page, a résumé): only those series, open, with a quiet "← All series"
//   link back to the menu; no intro, no grid. If none of the ids is a series this reader can see, the menu is shown with a short note instead.
// - pending (the same links, but the series exists and a visitor cannot see it yet): a friendly "still being reviewed" tile instead of the menu, without the series name.
// Both read a #<id> anchor: that series is opened too and scrolled to. Episodes this browser has opened carry the site's "Read" mark (layout/chapters.js readVisited, recorded by
// layout/post.js). Everything — series, episodes, every number — comes from the viewer-filtered list (core/columns.js loadColumns → columnsFor):
// a visitor never sees a series with reviewed: false or without one public episode; the developer sees it with the "Developer only" badge.
import { loadSite } from '../core/site.js';
import { loadColumns, isColumnSeries, columnsFor, isPublicSeries, epLabel, columnView, withOpen, withExpand, allSeriesHref, readProgress } from '../core/columns.js';
import { pendingTile } from './pending.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, footerStage, blocksFor, LOAD, badge, devBadge, postHref, introTile, keepTheme, readVisited, reducedMotion } from './chapters.js';

const site = await loadSite(LOAD);
const columns = (await loadColumns(site)).filter(isColumnSeries);   // place: writing series live on writing.html
mountChrome(site, { pageId: 'column' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('column');

// what a visitor would see of this same list (the developer's list is the full one): the "public" side of the developer's counts
const publicIds = new Set(columnsFor(columns, 'visitor').flatMap(s => s.episodes.map(p => p.id)));
const published = series => series.episodes.filter(p => !p.planned);
/** "Developer: all N / public M", for the developer only (null for a visitor, whose list is already the public one). */
const devNote = (all, pub) => site.viewer === 'developer' ? site.t(copy.devCounts, { all, pub }) : null;
const devEpisodes = list => devNote(list.length, list.filter(p => publicIds.has(p.id)).length);
const seriesDevBadge = series => isPublicSeries(series) ? null : badge(site, 'devOnly', 'soft dev-only');
const statusBadge = series => badge(site, series.status === 'done' ? 'seriesDone' : 'seriesOngoing', series.status === 'done' ? '' : 'dashed');

/* ---------- which view and which series are open (core/columns.js columnView; unknown ids dropped, a #<id> anchor folded into the query) ---------- */
const view = columnView(location.search, location.hash, columns.map(s => s.id), site.pendingSeries, site.standIns);
const focus = view.mode === 'focus';
const pending = view.mode === 'pending';   // the link points to a series that exists but is still being reviewed (visitors only)
let open = view.open;
let scrollTo = view.scrollTo;
/** Write the open series back: ?open= in focus (only the ids that exist), ?expand= in the menu (and never ?open=, so a reload stays the menu). */
const saveOpen = () => {
  const q = focus ? withOpen(location.search, open) : withExpand(location.search, open);
  const url = `${location.pathname}${q ? `?${q}` : ''}`;
  if (url !== `${location.pathname}${location.search}`) history.replaceState(history.state, '', url);
};
if (!pending) saveOpen();

/** One episode on the timeline: the number, the title, the date and summary, "Read" once opened; a link when it is out, faded text when planned. */
function episode(post, n, visited) {
  const t = k => site.t(k);
  const read = !post.planned && visited.has(post.id);
  const parts = [
    el('span', { class: 'ep-n mono', 'aria-hidden': 'true' }, String(n).padStart(2, '0')),
    el('span', { class: 'ep-body' },
      el('span', { class: 'ep-head' }, el('span', { class: 'k mono' }, epLabel(n), post.date && ` · ${post.date}`), read && el('span', { class: 'ep-read' }, `✓ ${t(copy.visitedBadge)}`)),
      el('span', { class: 'ep-title' }, t(post.title), site.lang === 'en' && post.title.enMissing ? badge(site, 'zhOnly', 'soft') : null),
      post.summary && el('span', { class: 'p' }, t(post.summary)),
      (post.planned || !site.isPublicPost(post)) && el('span', { class: 'post-meta' }, post.sample && badge(site, 'sample'), devBadge(site, post), post.planned && badge(site, 'planned', 'soft')))];
  return el('li', { class: `ep${post.planned ? ' is-planned' : ''}${read ? ' is-visited' : ''}` },
    post.planned ? el('div', { class: 'ep-row' }, ...parts) : el('a', { class: 'ep-row', href: postHref(post) }, ...parts));
}

/** One series on the grid: a toggle button with its episode count, status, title, dek and read progress; opens or closes its block below. */
function seriesCard(series, visited) {
  const t = (k, v) => site.t(k, v);
  const { read, total } = readProgress(series, visited);
  return el('button', { type: 'button', class: 't c2 series-card', 'data-series': series.id, 'aria-expanded': String(open.includes(series.id)), onclick: () => toggle(series.id) },
    el('span', { class: 'row between series-kicker' },
      el('span', { class: 'k', title: devEpisodes(series.episodes) }, t(copy.episodesN, { n: series.episodes.length })),
      el('span', { class: 'row gap-10 series-kicker-right' }, seriesDevBadge(series), statusBadge(series), el('span', { class: 'series-toggle', 'aria-hidden': 'true' }))),
    el('b', { class: 'series-card-title' }, t(series.title)),
    series.dek && el('span', { class: 'p series-card-dek' }, t(series.dek)),
    total ? el('span', { class: `k series-progress${read ? ' has-read' : ''}` }, t(copy.readOfN, { n: read, total })) : null);
}

/** An open series: kicker (episodes, published, read), status, a close button (not in focus: there is nothing to go back to there), the title
    (the page's h1 when it is the only one in focus), dek, intro and the full episode timeline. */
function seriesBlock(series, visited) {
  const t = (k, v) => site.t(k, v);
  const out = published(series).length;
  const { read, total } = readProgress(series, visited);
  return el('section', { class: 't c4 series-block', id: series.id, 'aria-labelledby': `${series.id}-h` },
    el('div', { class: 'row between series-kicker' },
      el('span', { class: 'k', title: devEpisodes(series.episodes) }, el('b', {}, t(copy.seriesKicker)), ' · ', t(copy.episodesN, { n: series.episodes.length }),
        out ? ` · ${t(copy.publishedOfN, { n: out })}` : '', total ? ` · ${t(copy.readOfN, { n: read, total })}` : ''),
      el('span', { class: 'row gap-10 series-kicker-right' }, seriesDevBadge(series), statusBadge(series),
        !focus && el('button', { type: 'button', class: 'series-close', 'aria-label': t(copy.closeSeries), title: t(copy.closeSeries), onclick: () => toggle(series.id) },
          el('span', { class: 'series-toggle', 'aria-hidden': 'true' })))),
    el(focus && open.length === 1 ? 'h1' : 'h2', { class: 'h-sec series-title', id: `${series.id}-h` }, t(series.title)),
    series.dek && el('p', { class: 'lead series-dek' }, t(series.dek)),
    series.intro && el('p', { class: 'p series-intro' }, t(series.intro)),
    el('ol', { class: 'ep-list' }, series.episodes.map((p, i) => episode(p, i + 1, visited))));
}

/* ---------- open / close: the cards stay, only their aria-expanded changes; blocks are kept by id so an open one does not re-animate ---------- */
let blocks = new Map(), openBox = null;
/** The open series in the order they show: the link's own order in focus, the grid's (data/columns.json) order in the menu. */
const shownSeries = () => focus ? open.map(id => columns.find(s => s.id === id)).filter(Boolean) : columns.filter(s => open.includes(s.id));
function showOpen() {
  const visited = new Set(readVisited());
  for (const card of document.querySelectorAll('.series-card')) card.setAttribute('aria-expanded', String(open.includes(card.dataset.series)));
  const next = new Map();
  for (const s of shownSeries()) next.set(s.id, blocks.get(s.id) ?? seriesBlock(s, visited));
  blocks = next;
  openBox?.replaceChildren(...blocks.values());
  reveal(document);
}
function toggle(id) {
  const opening = !open.includes(id);
  open = opening ? [...open, id] : open.filter(x => x !== id);
  saveOpen();
  showOpen();
  if (opening) blocks.get(id)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

/** Focus: a quiet link back to the menu, then only the asked-for series, all open (an h1 for screen readers when there are several). */
function renderFocus(label) {
  const t = k => site.t(k);
  const shown = shownSeries();
  document.title = `${site.name} — ${shown.map(s => t(s.title)).join('、')}`;
  blocks = new Map();
  openBox = el('div', { class: 'series-open' });
  main.replaceChildren(stage(4, { id: 'column-stage', plain: true, children: [el('div', { class: 'grid grid-auto series-focus', style: 'padding-top:24px' },
    el('nav', { class: 'c4 series-back-row', 'aria-label': label },
      el('a', { class: 'series-back', href: allSeriesHref(location.search) }, el('span', { 'aria-hidden': 'true' }, '←'), t(copy.allSeries))),
    view.standingIn && el('p', { class: 'c4 note series-standin' }, t(copy.seriesStandIn)),
    shown.length > 1 && el('h1', { class: 'sr-only' }, label),
    openBox)] }));
}

function render() {
  const t = (k, v) => site.t(k, v);
  const label = page ? t(page.label) : t(copy.seriesKicker);
  if (pending) {   // no series name, no episodes: only a kind note and the way back to the whole column (layout/pending.js)
    main.replaceChildren(stage(4, { id: 'column-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
      pendingTile(site, { what: 'series', back: { href: allSeriesHref(location.search), label: t(copy.pendingBackColumn) } }))] }));
    document.querySelector('footer.lv')?.remove();
    main.after(footerStage(site));
    keepTheme(document);
    reveal(document);
    return;
  }
  if (focus) { renderFocus(label); return finish(); }
  const visited = new Set(readVisited());
  const episodes = columns.flatMap(published);
  const publicSeries = columns.filter(isPublicSeries).length;
  document.title = `${site.name} — ${label}`;
  blocks = new Map();
  openBox = el('div', { class: 'series-open' });
  main.replaceChildren(stage(4, { id: 'column-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label, title: label, lead: t(copy.columnLead), devNote: devEpisodes(episodes) }),
    view.missing && el('p', { class: 'c4 series-missing', role: 'status' }, el('span', { class: 'todo-note' }, t(copy.seriesNotFound))),
    ...(columns.length ? [
      el('section', { class: 't c4 series-overview', 'aria-labelledby': 'series-overview-h' },
        el('h2', { class: 'h-sec', id: 'series-overview-h' }, t(copy.allSeries)),
        el('p', { class: 'p' }, t(copy.pickSeries)),
        el('span', { class: 'k series-count', title: devNote(columns.length, publicSeries) }, t(copy.seriesCountN, { n: columns.length, eps: episodes.length })),
        el('div', { class: 'grid grid-auto series-overview-grid' }, columns.map(s => seriesCard(s, visited)))),
      openBox,
    ] : [el('section', { class: 't c4' }, el('span', { class: 'todo-note' }, t(copy.noSeries)))]),
    ...(page ? blocksFor(site, page) : []))] }));
  finish();
}
/** Both views: the footer, the theme on links, the open blocks, and the one-time scroll to a #<id> anchor. */
function finish() {
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  showOpen();
  // in focus the first series is already at the top, under the back link: scrolling to it would only hide that link
  if (scrollTo && !(focus && scrollTo === [...blocks.keys()][0])) blocks.get(scrollTo)?.scrollIntoView();
  scrollTo = null;
}
site.onLang(render);
// back from a post (page restored from the back/forward cache): redraw so the "Read" marks and progress include what was just opened
addEventListener('pageshow', e => { if (e.persisted) render(); });
