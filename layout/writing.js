// Site layout — writing: every post, newest first, with chips for the kind (research, article, tutorial, curated note) and the topic and a year menu
// (state in the URL), then the planned titles, faded and not links, as a road map. With nothing published yet the page says the first post is being written.
// Published research posts are pinned above the list in a "research column" of larger cards (and left out of the list below so nothing shows twice);
// the "research" chip shows that column alone.
import { loadSite } from '../core/site.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, footerStage, blocksFor, LOAD, postRow, researchCard, introTile, chipRow, queryParam, setQuery, keepTheme } from './chapters.js';

const site = await loadSite(LOAD);
mountChrome(site, { pageId: 'writing' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('writing');
const state = { kind: queryParam('kind'), topic: queryParam('topic'), year: queryParam('year') };

function render() {
  const t = (k, v) => site.t(k, v);
  document.title = `${site.name} — ${t(copy.sWriting)}`;
  const published = site.postsBy({ status: 'published' });
  const planned = site.postsBy({ status: 'planned' });
  const kinds = ['research', 'article', 'tutorial', 'note'].filter(k => published.some(p => p.kind === k) || planned.some(p => p.kind === k));
  const topics = site.topics.filter(x => x.public && (x.posts.length || x.planned.length));
  if (!kinds.includes(state.kind)) state.kind = '';
  if (!topics.some(x => x.id === state.topic)) state.topic = '';
  if (!site.postYears().includes(state.year)) state.year = '';
  const pick = patch => { Object.assign(state, patch); setQuery(state); render(); };
  const query = { kind: state.kind || undefined, topic: state.topic || undefined };
  const shown = site.postsBy({ ...query, status: 'published', year: state.year || undefined });
  const shownPlanned = state.year ? [] : site.postsBy({ ...query, status: 'planned' });

  const yearSel = el('select', { class: 'select', id: 'year', onchange: e => pick({ year: e.target.value }) },
    el('option', { value: '' }, t(copy.allYears)), ...site.postYears().map(y => el('option', { value: y, selected: y === state.year }, y)));
  const filters = el('div', { class: 'sec-h', style: 'padding-top:28px' }, el('div', { class: 'filters' },
    kinds.length > 1 && chipRow(site, { label: t(copy.kindLabel), value: state.kind, onPick: kind => pick({ kind }),
      items: [{ id: '', label: t('all') }, ...kinds.map(k => ({ id: k, label: t(copy.kinds[k]), n: published.filter(p => p.kind === k).length }))] }),
    el('div', { class: 'row' },
      topics.length > 1 && chipRow(site, { label: t(copy.topicLabel), value: state.topic, onPick: topic => pick({ topic }),
        items: [{ id: '', label: t(copy.topicAll) }, ...topics.map(x => ({ id: x.id, label: t(x.label), n: x.posts.length }))] }),
      site.postYears().length > 1 && [el('label', { class: 'sr-only', for: 'year' }, t(copy.yearLabel)), yearSel])));

  // the research column: pinned above the list when no kind or "research" is picked; the list then leaves those posts out
  const research = shown.filter(p => p.kind === 'research');
  const researchTile = research.length && (!state.kind || state.kind === 'research') ? el('section', { class: 't c4 research-tile', 'aria-labelledby': 'research-h' },
    el('div', { class: 'row between' }, el('b', { class: 'tt', id: 'research-h' }, t(copy.researchTitle)), el('span', { class: 'k' }, t(copy.piecesN, { n: research.length }))),
    el('p', { class: 'p' }, t(copy.researchLead)),
    el('div', { class: 'research-grid' }, research.map(p => researchCard(site, p)))) : null;
  const rest = researchTile ? shown.filter(p => p.kind !== 'research') : shown;
  const listTile = researchTile && state.kind === 'research' ? null : el('section', { class: 't c4 writing-tile', 'aria-label': t(copy.sWriting) },
    el('div', { class: 'row between' }, el('b', { class: 'tt' }, t(copy.sWriting)), el('span', { class: 'k', role: 'status' }, t(copy.piecesN, { n: rest.length }))),
    rest.length ? el('div', { class: 'post-list' }, rest.map(p => postRow(site, p)))
      : el('span', { class: 'todo-note' }, published.length ? t(copy.noPosts) : t(copy.firstPost)));
  const plannedTile = shownPlanned.length ? el('section', { class: 't c4 planned-tile', 'aria-label': t(copy.plannedTitle) },
    el('div', { class: 'row between' }, el('b', { class: 'tt' }, t(copy.plannedTitle)), el('span', { class: 'k' }, t(copy.piecesN, { n: shownPlanned.length }))),
    el('div', { class: 'post-list' }, shownPlanned.map(p => postRow(site, p)))) : null;

  main.replaceChildren(stage(4, { id: 'writing-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label: t(copy.sWriting), title: t(copy.writingTitle), lead: t(copy.writingLead) }),
    filters, researchTile, listTile, plannedTile, ...blocksFor(site, page))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
}
site.onLang(render);
