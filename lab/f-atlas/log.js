// Atlas — the log: one timeline of hand-written entries (data/log.json) and GitHub activity (data/activity.json), in weeks, newest first.
// Each week opens with the owner's line for that week and the week's numbers (only when the data covers it). Category chips (the five in
// site.json's logCategories) filter it, and it is cut into pages of PAGE_SIZE entries (core/log.js). Category and page live in the URL
// (?cat=…&page=…) and every change adds a history entry, so back and forward step through them. Old ?topic=… links still filter by that topic.
// With no entries at all, the days projects were added stand in, as on the home page.
import { loadSite, reducedMotion } from '../../core/site.js';
import { pageWeeks } from '../../core/log.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, footerStage, blocksFor, LOAD, logRow, introTile, chipRow, keepTheme, iconBox, latestFirst, topicName } from './chapters.js';

const site = await loadSite(LOAD);
mountChrome(site, { pageId: 'log' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('log');
const words = {
  catLabel: { zh: '分類', en: 'Category' }, catAll: { zh: '全部', en: 'All' },
  pages: { zh: '日誌頁數', en: 'Log pages' }, prev: { zh: '上一頁', en: 'Previous' }, next: { zh: '下一頁', en: 'Next' },
  pageOf: { zh: '第 {page} / {pages} 頁', en: 'Page {page} of {pages}' }, pageN: { zh: '第 {n} 頁', en: 'Page {n}' },
  shown: { zh: '共 {n} 條', en: '{n} entries' }, continued: { zh: '（續）', en: '(continued)' },
  noneHere: { zh: '這個分類還沒有日誌。', en: 'Nothing in this category yet.' },
  topicOn: { zh: '主題：{name}', en: 'Topic: {name}' }, clearTopic: { zh: '拿掉主題篩選', en: 'clear the topic filter' },
};

/** The state the URL describes. An old ?topic=<category id> link becomes that category; unknown values are dropped. */
function readState() {
  const q = new URLSearchParams(location.search);
  let cat = q.get('cat') ?? '', topic = q.get('topic') ?? '';
  if (!cat && site.logCategories.some(c => c.id === topic)) { cat = topic; topic = ''; }
  if (!site.logCategories.some(c => c.id === cat)) cat = '';
  if (topic && !site.topic(topic)?.public) topic = '';
  return { cat, topic, page: q.get('page') ?? '1' };
}
let state = readState();

const hrefFor = next => {
  const url = new URL(location.href);
  const page = String(next.page) === '1' ? '' : String(next.page);
  for (const [k, v] of Object.entries({ cat: next.cat, topic: next.topic, page })) v ? url.searchParams.set(k, v) : url.searchParams.delete(k);
  return url.pathname + url.search + url.hash;
};
/** Change the category, topic or page: a new history entry, a fresh render; after a page change the list top comes into view. */
function go(patch, { scroll = false } = {}) {
  state = { ...state, ...patch, page: String(patch.page ?? state.page) };
  history.pushState(history.state, '', hrefFor(state));
  render();
  if (!scroll) return;
  const top = document.getElementById('log-list');
  if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ behavior: reducedMotion() ? 'instant' : 'smooth', block: 'start' });
  top?.focus({ preventScroll: true });
}
addEventListener('popstate', () => {
  const next = readState();
  if (next.cat === state.cat && next.topic === state.topic && next.page === state.page) return;   // e.g. the project viewer's ?view=
  state = next;
  render();
});

function render() {
  const t = (k, v) => site.t(k, v);
  const nf = n => n.toLocaleString(site.lang === 'zh' ? 'zh-Hant-TW' : 'en');
  document.title = `${site.name} — ${t(copy.topicLog)}`;
  const has = e => (!state.cat || e.category === state.cat) && (!state.topic || e.topics.includes(state.topic));
  const filtering = Boolean(state.cat || state.topic);
  const weeks = site.log.weeks.map(w => ({ ...w, entries: w.entries.filter(has) })).filter(w => w.entries.length || (!filtering && w.note));
  const paged = pageWeeks(weeks, state.page);
  const total = site.log.entries.length;

  const cats = site.logCategories;
  const topicChip = state.topic && el('div', { class: 'chips', role: 'group', 'aria-label': t(copy.topicLabel) },
    el('button', { class: 'chip', type: 'button', 'aria-pressed': 'true', 'aria-label': `${t(words.topicOn, { name: topicName(site, state.topic) })}, ${t(words.clearTopic)}`,
      onclick: () => go({ topic: '', page: 1 }) }, t(words.topicOn, { name: topicName(site, state.topic) }), el('span', { class: 'n', 'aria-hidden': 'true' }, '×')));
  const filters = total && cats.length ? el('div', { class: 'sec-h', style: 'padding-top:28px' }, el('div', { class: 'filters' },
    chipRow(site, { label: t(words.catLabel), value: state.cat, onPick: cat => go({ cat, page: 1 }),
      items: [{ id: '', label: t(words.catAll), n: total }, ...cats.map(c => ({ id: c.id, label: t(c.label), n: c.n }))] }),
    topicChip)) : null;

  const weekTile = w => {
    const nums = !w.continued && w.numbers && t(copy.weekNums, { commits: nf(w.numbers.commits), releases: nf(w.numbers.releases) });
    const id = `w-${w.week}`;
    return el('section', { class: 't c4 week', 'aria-labelledby': id },
      el('div', { class: 'week-head' },
        el('b', { class: 'tt', id }, t(copy.weekRange, { from: w.from, to: w.to }), w.continued ? ` ${t(words.continued)}` : ''),
        el('span', { class: 'k mono' }, [w.week, nums].filter(Boolean).join(' · '))),
      w.note && el('p', { class: 'week-note' }, t(w.note)),
      w.entries.length ? el('div', {}, w.entries.map(e => logRow(site, e))) : null);
  };
  // nothing in the log yet: the days projects were added, as on the home page, so the page is not empty
  const fallback = () => {
    const dated = site.projects.filter(p => p.added).sort(latestFirst);
    return el('section', { class: 't c4 week' },
      el('span', { class: 'todo-note' }, t(dated.length ? copy.logFallback : copy.logEmpty)),
      dated.length ? el('div', {}, dated.map(p => el('div', { class: 'li log-row' }, iconBox(site, p, 'xs'),
        el('span', { class: 'grow' }, el('span', { class: 'entry' }, t(p.title), ' · ', t(p.summary))), el('span', { class: 'k mono' }, p.added)))) : null);
  };
  const empty = () => el('section', { class: 't c4 week' }, el('span', { class: 'todo-note' }, t(words.noneHere)));

  // page controls: real links (a middle click opens that page in a new tab), a plain click is handled here
  const pageLink = (n, label, attrs = {}) => el('a', { class: 'chip log-page', href: hrefFor({ ...state, page: n }), ...attrs,
    onclick: e => { if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); go({ page: n }, { scroll: true }); } }, label);
  const numbers = () => {
    const { page: at, pages } = paged;
    const shown = [...new Set([1, pages, at - 1, at, at + 1])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
    return shown.flatMap((n, i) => [
      i && n - shown[i - 1] > 1 ? el('span', { class: 'log-gap', 'aria-hidden': 'true' }, '…') : null,
      n === at ? el('span', { class: 'chip log-page', 'aria-current': 'page', 'aria-label': t(words.pageN, { n }) }, String(n))
        : pageLink(n, String(n), { 'aria-label': t(words.pageN, { n }) })]).filter(Boolean);
  };
  const edge = (n, label, rel) => n ? pageLink(n, label, { rel }) : el('span', { class: 'chip log-page', 'aria-disabled': 'true' }, label);
  const pager = paged.pages > 1 ? el('nav', { class: 'c4 log-pager', 'aria-label': t(words.pages) },
    edge(paged.page > 1 && paged.page - 1, `← ${t(words.prev)}`, 'prev'),
    el('span', { class: 'log-pages' }, numbers()),
    edge(paged.page < paged.pages && paged.page + 1, `${t(words.next)} →`, 'next')) : null;
  // the top of the list: how many entries and which page; the focus lands here after a page change
  const status = total ? el('div', { class: 'c4 log-status k', id: 'log-list', tabindex: '-1', role: 'status' },
    [t(words.shown, { n: nf(paged.total) }), paged.pages > 1 && t(words.pageOf, { page: paged.page, pages: paged.pages })].filter(Boolean).join(' · ')) : null;

  main.replaceChildren(stage(3, { id: 'log-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label: t(copy.topicLog), title: t(copy.topicLog), lead: t(copy.logLead) }),
    filters, status,
    ...(!total ? [fallback()] : paged.weeks.length ? paged.weeks.map(weekTile) : [empty()]),
    pager,
    ...blocksFor(site, page))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
}
site.onLang(render);
