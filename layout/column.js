// Site layout — column (column.html): the page intro, then each series in data/columns.json as a large magazine-style block (kicker "Series",
// title, dek, intro, status) with its episodes as a numbered timeline (Ep.01…: title, date, summary, a link to the post). Planned episodes are faded
// and are not links. Each block carries the series id as its anchor (column.html#<id>), which the series bar on a post links back to.
import { loadSite } from '../core/site.js';
import { loadColumns, epLabel } from '../core/columns.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, footerStage, blocksFor, LOAD, badge, postHref, introTile, keepTheme } from './chapters.js';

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
      (post.planned || post.sample) && el('span', { class: 'post-meta' }, post.sample && badge(site, 'sample'), post.planned && badge(site, 'planned', 'soft')))];
  return el('li', { class: `ep${post.planned ? ' is-planned' : ''}` },
    post.planned ? el('div', { class: 'ep-row' }, ...parts) : el('a', { class: 'ep-row', href: postHref(post) }, ...parts));
}

function seriesBlock(series) {
  const t = (k, v) => site.t(k, v);
  const out = series.episodes.filter(p => !p.planned).length;
  return el('section', { class: 't c4 series-block', id: series.id, 'aria-labelledby': `${series.id}-h` },
    el('div', { class: 'row between series-kicker' },
      el('span', { class: 'k' }, el('b', {}, t(copy.seriesKicker)), ' · ', t(copy.episodesN, { n: series.episodes.length }), out ? ` · ${t(copy.publishedOfN, { n: out })}` : ''),
      badge(site, series.status === 'done' ? 'seriesDone' : 'seriesOngoing', series.status === 'done' ? '' : 'dashed')),
    el('h2', { class: 'h-sec series-title', id: `${series.id}-h` }, t(series.title)),
    series.dek && el('p', { class: 'lead series-dek' }, t(series.dek)),
    series.intro && el('p', { class: 'p series-intro' }, t(series.intro)),
    el('ol', { class: 'ep-list' }, series.episodes.map((p, i) => episode(p, i + 1))));
}

function render() {
  const t = (k, v) => site.t(k, v);
  const label = page ? t(page.label) : t(copy.seriesKicker);
  document.title = `${site.name} — ${label}`;
  main.replaceChildren(stage(4, { id: 'column-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label, title: label, lead: t(copy.columnLead) }),
    ...(columns.length ? columns.map(seriesBlock) : [el('section', { class: 't c4' }, el('span', { class: 'todo-note' }, t(copy.noSeries)))]),
    ...(page ? blocksFor(site, page) : []))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
}
site.onLang(render);
