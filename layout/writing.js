// Site layout — writing: the posts in sections, one per topic (the topic with the most posts first), each post one simple card: the kind's icon
// and name, the title, one line, the date. One row of chips picks the kind (article, tutorial, curated note; the state is in the URL); a topic
// page's link (writing.html?topic=) puts that topic's section first. A post with several topics is under its first public one, so nothing shows
// twice; posts outside the public topics are under "other". The planned titles come last, faded and not links. Research posts (kind: "research")
// and any post that belongs to a column series (its `series` field) have their own page (column.html), so they are not repeated here.
import { loadSite } from '../core/site.js';
import { loadColumns, episodeOf } from '../core/columns.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, footerStage, blocksFor, LOAD, postCard, introTile, chipRow, queryParam, setQuery, keepTheme } from './chapters.js';

const site = await loadSite(LOAD);
const columns = await loadColumns(site);
mountChrome(site, { pageId: 'writing' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('writing');
const state = { kind: queryParam('kind'), topic: queryParam('topic') };
// research posts and anything in a column series live on column.html only; writing.html keeps the rest.
const KINDS = ['article', 'tutorial', 'note'];
const inScope = p => p.kind !== 'research' && !p.series;

function render() {
  const t = (k, v) => site.t(k, v);
  document.title = `${site.name} — ${t(copy.sWriting)}`;
  const published = site.postsBy({ status: 'published' }).filter(inScope);
  const planned = site.postsBy({ status: 'planned' }).filter(inScope);
  const kinds = KINDS.filter(k => published.some(p => p.kind === k));
  if (!kinds.includes(state.kind)) state.kind = '';
  const pick = patch => { Object.assign(state, patch); setQuery(state); render(); };
  const shown = state.kind ? published.filter(p => p.kind === state.kind) : published;
  const shownPlanned = state.kind ? planned.filter(p => p.kind === state.kind) : planned;

  const chips = kinds.length > 1 ? el('div', { class: 'sec-h kind-bar' }, chipRow(site, { label: t(copy.kindLabel), value: state.kind, onPick: kind => pick({ kind }),
    items: [{ id: '', label: t('all'), n: published.length }, ...kinds.map(k => ({ id: k, label: t(copy.kinds[k]), n: published.filter(p => p.kind === k).length }))] })) : null;

  // the sections: the topic asked for first, then by number of posts; "other" (no public topic) last among equals
  const topics = site.topics.filter(x => x.public);
  const homeOf = p => p.topics.map(id => topics.find(x => x.id === id)).find(Boolean) ?? null;   // the post's own first public topic
  const asked = g => g.topic && g.topic.id === state.topic ? 1 : 0;
  const groups = [...topics, null].map(x => ({ topic: x, posts: shown.filter(p => homeOf(p) === x) })).filter(g => g.posts.length)
    .sort((a, b) => asked(b) - asked(a) || b.posts.length - a.posts.length);
  const card = p => postCard(site, p, episodeOf(columns, p));
  const section = (id, title, line, list, cls = '') => [
    el('div', { class: 'sec-h topic-h', id }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, title), line ? el('p', { class: 'p topic-line' }, line) : null), el('span', { class: 'k' }, t(copy.postsN, { n: list.length }))),
    el('div', { class: `c4 post-grid${cls}` }, list.map(card))];
  const sections = groups.flatMap(g => section(`topic-${g.topic?.id ?? 'other'}`, g.topic ? t(g.topic.label) : t(copy.otherPosts), g.topic?.line ? t(g.topic.line) : null, g.posts));
  const empty = sections.length ? null : el('div', { class: 't c4 writing-empty' }, el('span', { class: 'todo-note' }, t(published.length ? copy.noPosts : copy.firstPost)));
  const plannedPart = shownPlanned.length ? section('planned', t(copy.plannedTitle), null, shownPlanned, ' is-planned') : [];

  main.replaceChildren(stage(4, { id: 'writing-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label: t(copy.sWriting), title: t(copy.writingTitle), lead: t(copy.writingLead) }),
    chips, empty, ...sections, ...plannedPart, ...blocksFor(site, page))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
}
site.onLang(render);
