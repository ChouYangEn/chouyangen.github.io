// Site layout — column (column.html): an overview grid (one small card per series: title, dek, episode count, done/ongoing) so every series is
// visible without scrolling, then each series in data/columns.json as a collapsible block (kicker "Series", title, dek, intro, status) with its
// episodes as a numbered timeline (Ep.01…: title, date, summary, a link to the post) — closed by default, opened by clicking its overview card or
// its own summary. Planned episodes are faded and are not links. Each block carries the series id as its anchor (column.html#<id>), which the
// series bar on a post links back to; visiting that anchor (or an overview card) opens the matching block and scrolls it into view.
import { loadSite } from '../core/site.js';
import { loadColumns, epLabel } from '../core/columns.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, footerStage, blocksFor, LOAD, badge, devBadge, devCounts, postHref, introTile, keepTheme } from './chapters.js';

const site = await loadSite(LOAD);
const columns = await loadColumns(site);
mountChrome(site, { pageId: 'column' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('column');

/** One episode on the timeline: the number, the title, the date and summary; a link when it is out, faded text when planned. */
function episode(post, n) {
  const t = k => site.t(k);
  const parts = [
    el('span', { class: 'ep-n mono', 'aria-hidden': 'true' }, String(n).padStart(2, '0')),
    el('span', { class: 'ep-body' },
      el('span', { class: 'k mono' }, epLabel(n), post.date && ` · ${post.date}`),
      el('span', { class: 'ep-title' }, t(post.title), site.lang === 'en' && post.title.enMissing ? badge(site, 'zhOnly', 'soft') : null),
      post.summary && el('span', { class: 'p' }, t(post.summary)),
      (post.planned || !site.isPublicPost(post)) && el('span', { class: 'post-meta' }, post.sample && badge(site, 'sample'), devBadge(site, post), post.planned && badge(site, 'planned', 'soft')))];
  return el('li', { class: `ep${post.planned ? ' is-planned' : ''}` },
    post.planned ? el('div', { class: 'ep-row' }, ...parts) : el('a', { class: 'ep-row', href: postHref(post) }, ...parts));
}

/** One series on the overview grid: a small card with its badge, title and dek. Opens the matching block below (open attribute) and scrolls to it;
    the href keeps the same #<id> anchor the series bar on a post links to, so a plain click (no JS) still lands on the right block. */
function seriesCard(series) {
  const t = (k, v) => site.t(k, v);
  return el('a', { class: 't c2 series-card', href: `#${series.id}`, onclick: () => { const d = document.getElementById(series.id); if (d) d.open = true; } },
    el('div', { class: 'row between series-kicker' },
      el('span', { class: 'k', title: devCounts(site, series.episodes) }, t(copy.episodesN, { n: series.episodes.length })),
      badge(site, series.status === 'done' ? 'seriesDone' : 'seriesOngoing', series.status === 'done' ? '' : 'dashed')),
    el('b', { class: 'series-card-title' }, t(series.title)),
    series.dek && el('p', { class: 'p series-card-dek' }, t(series.dek)));
}

/** A series as a collapsible block: the summary (kicker, title, dek) is always visible and toggles the block; the intro and the full episode
    timeline are the collapsed body, open only once the reader picks this series (from its card above, its own summary, or a #<id> link). */
function seriesBlock(series) {
  const t = (k, v) => site.t(k, v);
  const out = series.episodes.filter(p => !p.planned).length;
  return el('details', { class: 't c4 series-block', id: series.id },
    el('summary', { class: 'series-summary' },
      el('div', { class: 'row between series-kicker' },
        el('span', { class: 'k', title: devCounts(site, series.episodes) }, el('b', {}, t(copy.seriesKicker)), ' · ', t(copy.episodesN, { n: series.episodes.length }), out ? ` · ${t(copy.publishedOfN, { n: out })}` : ''),
        el('span', { class: 'row gap-10 series-kicker-right' },
          badge(site, series.status === 'done' ? 'seriesDone' : 'seriesOngoing', series.status === 'done' ? '' : 'dashed'),
          el('span', { class: 'series-toggle', 'aria-hidden': 'true' }))),
      el('h2', { class: 'h-sec series-title' }, t(series.title)),
      series.dek && el('p', { class: 'lead series-dek' }, t(series.dek))),
    series.intro && el('p', { class: 'p series-intro' }, t(series.intro)),
    el('ol', { class: 'ep-list' }, series.episodes.map((p, i) => episode(p, i + 1))));
}

function render() {
  const t = (k, v) => site.t(k, v);
  const label = page ? t(page.label) : t(copy.seriesKicker);
  document.title = `${site.name} — ${label}`;
  main.replaceChildren(stage(4, { id: 'column-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label, title: label, lead: t(copy.columnLead), devNote: devCounts(site, columns.flatMap(s => s.episodes).filter(p => !p.planned)) }),
    ...(columns.length ? [
      el('section', { class: 't c4 series-overview', 'aria-labelledby': 'series-overview-h' },
        el('h2', { class: 'h-sec', id: 'series-overview-h' }, t(copy.allSeries)),
        el('p', { class: 'p' }, t(copy.pickSeries)),
        el('div', { class: 'grid grid-auto series-overview-grid' }, columns.map(seriesCard))),
      ...columns.map(seriesBlock),
    ] : [el('section', { class: 't c4' }, el('span', { class: 'todo-note' }, t(copy.noSeries)))]),
    ...(page ? blocksFor(site, page) : []))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
  if (location.hash) {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target?.tagName === 'DETAILS') target.open = true;
    target?.scrollIntoView();
  }
}
site.onLang(render);
