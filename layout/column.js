// Site layout — column (column.html): the "All series" grid (one card per series: episode count, done/ongoing, title, dek, read progress) and,
// below it, only the series the reader has opened. A card is a toggle button (aria-expanded): click it to open that series' block (kicker, title,
// dek, intro, its episodes as a numbered timeline), click it again to close it; any number can be open at once. The open series live in the URL
// (?open=a,b, core/columns.js readOpen/withOpen), so a reload or a shared link shows the same ones; a #<id> link (the series bar on a post)
// opens that series and scrolls to it. Episodes this browser has opened carry the site's "Read" mark (layout/chapters.js readVisited, recorded by
// layout/post.js). Everything — series, episodes, every number — comes from the viewer-filtered list (core/columns.js loadColumns → columnsFor):
// a visitor never sees a series with reviewed: false or without one public episode; the developer sees it with the "Developer only" badge.
import { loadSite } from '../core/site.js';
import { loadColumns, isColumnSeries, columnsFor, isPublicSeries, epLabel, readOpen, withOpen, readProgress } from '../core/columns.js';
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

/* ---------- which series are open: ?open=a,b (unknown ids dropped); a #<id> anchor adds its series and is folded into the query ---------- */
const known = new Set(columns.map(s => s.id));
let open = readOpen(location.search).filter(id => known.has(id));
const anchor = decodeURIComponent(location.hash.slice(1));
let scrollTo = known.has(anchor) ? anchor : null;
if (scrollTo && !open.includes(scrollTo)) open.push(scrollTo);
const saveOpen = () => { const q = withOpen(location.search, open); history.replaceState(history.state, '', `${location.pathname}${q ? `?${q}` : ''}`); };
if (scrollTo || location.search.includes('open=')) saveOpen();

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

/** An open series: kicker (episodes, published, read), status, a close button, the title, dek, intro and the full episode timeline. */
function seriesBlock(series, visited) {
  const t = (k, v) => site.t(k, v);
  const out = published(series).length;
  const { read, total } = readProgress(series, visited);
  return el('section', { class: 't c4 series-block', id: series.id, 'aria-labelledby': `${series.id}-h` },
    el('div', { class: 'row between series-kicker' },
      el('span', { class: 'k', title: devEpisodes(series.episodes) }, el('b', {}, t(copy.seriesKicker)), ' · ', t(copy.episodesN, { n: series.episodes.length }),
        out ? ` · ${t(copy.publishedOfN, { n: out })}` : '', total ? ` · ${t(copy.readOfN, { n: read, total })}` : ''),
      el('span', { class: 'row gap-10 series-kicker-right' }, seriesDevBadge(series), statusBadge(series),
        el('button', { type: 'button', class: 'series-close', 'aria-label': t(copy.closeSeries), title: t(copy.closeSeries), onclick: () => toggle(series.id) },
          el('span', { class: 'series-toggle', 'aria-hidden': 'true' })))),
    el('h2', { class: 'h-sec series-title', id: `${series.id}-h` }, t(series.title)),
    series.dek && el('p', { class: 'lead series-dek' }, t(series.dek)),
    series.intro && el('p', { class: 'p series-intro' }, t(series.intro)),
    el('ol', { class: 'ep-list' }, series.episodes.map((p, i) => episode(p, i + 1, visited))));
}

/* ---------- open / close: the cards stay, only their aria-expanded changes; blocks are kept by id so an open one does not re-animate ---------- */
let blocks = new Map(), openBox = null;
function showOpen() {
  const visited = new Set(readVisited());
  for (const card of document.querySelectorAll('.series-card')) card.setAttribute('aria-expanded', String(open.includes(card.dataset.series)));
  const next = new Map();
  for (const s of columns) if (open.includes(s.id)) next.set(s.id, blocks.get(s.id) ?? seriesBlock(s, visited));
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

function render() {
  const t = (k, v) => site.t(k, v);
  const label = page ? t(page.label) : t(copy.seriesKicker);
  const visited = new Set(readVisited());
  const episodes = columns.flatMap(published);
  const publicSeries = columns.filter(isPublicSeries).length;
  document.title = `${site.name} — ${label}`;
  blocks = new Map();
  openBox = el('div', { class: 'series-open' });
  main.replaceChildren(stage(4, { id: 'column-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label, title: label, lead: t(copy.columnLead), devNote: devEpisodes(episodes) }),
    ...(columns.length ? [
      el('section', { class: 't c4 series-overview', 'aria-labelledby': 'series-overview-h' },
        el('h2', { class: 'h-sec', id: 'series-overview-h' }, t(copy.allSeries)),
        el('p', { class: 'p' }, t(copy.pickSeries)),
        el('span', { class: 'k series-count', title: devNote(columns.length, publicSeries) }, t(copy.seriesCountN, { n: columns.length, eps: episodes.length })),
        el('div', { class: 'grid grid-auto series-overview-grid' }, columns.map(s => seriesCard(s, visited)))),
      openBox,
    ] : [el('section', { class: 't c4' }, el('span', { class: 'todo-note' }, t(copy.noSeries)))]),
    ...(page ? blocksFor(site, page) : []))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  showOpen();
  if (scrollTo) { blocks.get(scrollTo)?.scrollIntoView(); scrollTo = null; }
}
site.onLang(render);
// back from a post (page restored from the back/forward cache): redraw so the "Read" marks and progress include what was just opened
addEventListener('pageshow', e => { if (e.persisted) render(); });
