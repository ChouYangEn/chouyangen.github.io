// Site layout — writing: the posts in sections, one per topic (the topic with the most posts first), each post one simple card: the kind's icon
// and name, the title, one line, the date. One row of chips picks the kind (article, tutorial, curated note; the state is in the URL); a topic
// page's link (writing.html?topic=) puts that topic's section first. A post with several topics is under its first public one, so nothing shows
// twice; posts outside the public topics are under "other". The planned titles come last, faded and not links. Research posts (kind: "research")
// and any post that belongs to a column series (its `series` field) have their own page (column.html), so they are not repeated here.
import { isWritingPost } from '../core/posts.js';
import { loadSite } from '../core/site.js';
import { loadColumns, episodeOf } from '../core/columns.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, footerStage, blocksFor, LOAD, devCounts, postCard, introTile, chipRow, queryParam, setQuery, keepTheme } from './chapters.js';

const site = await loadSite(LOAD);
const columns = await loadColumns(site);
mountChrome(site, { pageId: 'writing' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('writing');
const state = { kind: queryParam('kind'), topic: queryParam('topic'), sort: queryParam('sort') };
// writing.html: everything that is not a column episode (core/posts.js isWritingPost); the series with place: writing (teaching,
// reflection) show here as series, see the 'series' sort.
const KINDS = ['article', 'tutorial', 'note'];
const inScope = isWritingPost;   // core/posts.js: the same split the home and about counts use
// 'topic' (the usual sections), 'time' (one list, newest first) or 'series' (series grouped together, by episode order; the rest after, by time).
// Note: writing.html excludes every post that is in a column series (see inScope above), so right now "by series" has no series posts to group
// and falls back to the same single "other" bucket "by time" would give. Kept literal on purpose — see the commit message for the mismatch.
const SORTS = ['topic', 'time', 'series'];

function render() {
  const t = (k, v) => site.t(k, v);
  document.title = `${site.name} — ${t(copy.sWriting)}`;
  const published = site.postsBy({ status: 'published' }).filter(inScope);
  const planned = site.postsBy({ status: 'planned' }).filter(inScope);
  const kinds = KINDS.filter(k => published.some(p => p.kind === k));
  if (!kinds.includes(state.kind)) state.kind = '';
  if (!SORTS.includes(state.sort)) state.sort = SORTS[0];
  const pick = patch => { Object.assign(state, patch); setQuery(state); render(); };
  const shown = state.kind ? published.filter(p => p.kind === state.kind) : published;
  const shownPlanned = state.kind ? planned.filter(p => p.kind === state.kind) : planned;
  const byTime = list => [...list].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  const chips = kinds.length > 1 ? el('div', { class: 'sec-h kind-bar' }, chipRow(site, { label: t(copy.kindLabel), value: state.kind, onPick: kind => pick({ kind }),
    items: [{ id: '', label: t('all'), n: published.length }, ...kinds.map(k => ({ id: k, label: t(copy.kinds[k]), n: published.filter(p => p.kind === k).length }))] })) : null;
  const sortBar = el('div', { class: 'sec-h sort-bar' }, chipRow(site, { label: t(copy.sortLabel), value: state.sort, onPick: sort => pick({ sort }),
    items: [{ id: 'topic', label: t(copy.sortByTopic) }, { id: 'time', label: t(copy.sortByTime) }, { id: 'series', label: t(copy.sortBySeries) }] }));

  const card = p => postCard(site, p, episodeOf(columns, p));
  const section = (id, title, line, list, cls = '') => [
    el('div', { class: 'sec-h topic-h', id }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, title), line ? el('p', { class: 'p topic-line' }, line) : null), el('span', { class: 'k', title: devCounts(site, list) }, t(copy.postsN, { n: list.length }))),
    el('div', { class: `c4 post-grid${cls}` }, list.map(card))];

  // 'topic': the sections as before (the topic asked for first, then by number of posts; "other" last among equals).
  // 'time': every shown post in one list, newest first, no sections.
  // 'series': one section per series (by episode order within it), then everything with no series, by time.
  let sections;
  if (state.sort === 'time') {
    sections = shown.length ? section('all-time', t(copy.sortByTime), null, byTime(shown)) : [];
  } else if (state.sort === 'series') {
    const inSeries = shown.filter(p => episodeOf(columns, p));
    const seriesIds = [...new Set(inSeries.map(p => episodeOf(columns, p).series.id))];
    const seriesSections = seriesIds.flatMap(id => {
      const posts = inSeries.filter(p => episodeOf(columns, p).series.id === id).sort((a, b) => episodeOf(columns, a).n - episodeOf(columns, b).n);
      return section(`series-${id}`, t(episodeOf(columns, posts[0]).series.title), null, posts);
    });
    const rest = byTime(shown.filter(p => !episodeOf(columns, p)));
    sections = [...seriesSections, ...(rest.length ? section('series-other', t(copy.otherPosts), null, rest) : [])];
  } else {
    const topics = site.topics.filter(x => x.public);
    const homeOf = p => p.topics.map(id => topics.find(x => x.id === id)).find(Boolean) ?? null;   // the post's own first public topic
    const asked = g => g.topic && g.topic.id === state.topic ? 1 : 0;
    const groups = [...topics, null].map(x => ({ topic: x, posts: shown.filter(p => homeOf(p) === x) })).filter(g => g.posts.length)
      .sort((a, b) => asked(b) - asked(a) || b.posts.length - a.posts.length);
    sections = groups.flatMap(g => section(`topic-${g.topic?.id ?? 'other'}`, g.topic ? t(g.topic.label) : t(copy.otherPosts), g.topic?.line ? t(g.topic.line) : null, g.posts));
  }
  const empty = sections.length ? null : el('div', { class: 't c4 writing-empty' }, el('span', { class: 'todo-note' }, t(published.length ? copy.noPosts : copy.firstPost)));
  const plannedPart = shownPlanned.length ? section('planned', t(copy.plannedTitle), null, shownPlanned, ' is-planned') : [];

  main.replaceChildren(stage(4, { id: 'writing-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label: t(copy.sWriting), title: t(copy.writingTitle), lead: t(copy.writingLead), devNote: devCounts(site, published) }),
    chips, sortBar, empty, ...sections, ...plannedPart, ...blocksFor(site, page))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
}
site.onLang(render);
