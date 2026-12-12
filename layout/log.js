// Site layout — the log: one timeline of hand-written entries (data/log.json) and GitHub activity (data/activity.json), in weeks, newest first.
// Entries are folded by year, then month (core/log.js foldMonths): the newest year and month start open, older ones closed, and a closing
// line says there is nothing before April 2025. Category chips (site.json's logCategories) filter it; the category lives in the URL (?cat=…)
// and every change adds a history entry. Old ?topic=… links still filter by that topic. Dates marked approx show only the month (~YYYY-MM).
// With no entries at all, the days projects were added stand in, as on the home page.
import { loadSite, reducedMotion } from '../core/site.js';
import { foldMonths } from '../core/log.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, footerStage, blocksFor, LOAD, logRow, introTile, chipRow, keepTheme, iconBox, latestFirst, topicName } from './chapters.js';

const site = await loadSite(LOAD);
mountChrome(site, { pageId: 'log' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('log');
const words = {
  catLabel: { zh: '分類', en: 'Category' }, catAll: { zh: '全部', en: 'All' },
  shown: { zh: '共 {n} 條', en: '{n} entries' }, yearN: { zh: '{year} 年', en: '{year}' }, count: { zh: '{n} 條', en: '{n} entries' },
  earlier: { zh: '更早以前沒有紀錄（2025 年 4 月以前）。標「~」的日期只確定到月份。', en: 'No records before this (April 2025). Dates marked “~” are known only to the month.' },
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
  const years = foldMonths(weeks);
  const shownN = years.reduce((n, y) => n + y.n, 0);
  const total = site.log.entries.length;
  // the chips count rows as the list shows them: GitHub commits are merged per repo and month (foldMonths), so count after folding
  const rowsWhere = keep => foldMonths(site.log.weeks.map(w => ({ ...w, entries: w.entries.filter(keep) }))).reduce((n, y) => n + y.n, 0);

  const cats = site.logCategories;
  const topicChip = state.topic && el('div', { class: 'chips', role: 'group', 'aria-label': t(copy.topicLabel) },
    el('button', { class: 'chip', type: 'button', 'aria-pressed': 'true', 'aria-label': `${t(words.topicOn, { name: topicName(site, state.topic) })}, ${t(words.clearTopic)}`,
      onclick: () => go({ topic: '', page: 1 }) }, t(words.topicOn, { name: topicName(site, state.topic) }), el('span', { class: 'n', 'aria-hidden': 'true' }, '×')));
  const filters = total && cats.length ? el('div', { class: 'sec-h', style: 'padding-top:28px' }, el('div', { class: 'filters' },
    chipRow(site, { label: t(words.catLabel), value: state.cat, onPick: cat => go({ cat, page: 1 }),
      items: [{ id: '', label: t(words.catAll), n: rowsWhere(() => true) }, ...cats.map(c => ({ id: c.id, label: t(c.label), n: rowsWhere(e => e.category === c.id) }))] }),
    topicChip)) : null;

  // year → month, both foldable: the newest year and its newest month start open, the rest closed so a long history stays short
  const monthName = m => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(site.lang === 'zh' ? 'zh-Hant-TW' : 'en', { year: 'numeric', month: 'long', timeZone: 'UTC' });
  const monthFold = (m, open) => el('details', { class: 'log-fold log-month', open },
    el('summary', {}, el('b', { class: 'tt' }, monthName(m.month)), el('span', { class: 'k mono' }, t(words.count, { n: nf(m.n) }))),
    ...m.notes.map(note => el('p', { class: 'week-note' }, t(note))),
    m.entries.length ? el('div', {}, m.entries.map(e => logRow(site, e))) : null);
  const yearTile = (y, i) => el('details', { class: 't c4 week log-fold log-year', open: i === 0 },
    el('summary', {}, el('b', { class: 'tt' }, t(words.yearN, { year: y.year })), el('span', { class: 'k mono' }, t(words.count, { n: nf(y.n) }))),
    ...y.months.map((m, j) => monthFold(m, i === 0 && j === 0)));
  const earlier = () => el('section', { class: 't c4 week' }, el('span', { class: 'todo-note' }, t(words.earlier)));
  // nothing in the log yet: the days projects were added, as on the home page, so the page is not empty
  const fallback = () => {
    const dated = site.projects.filter(p => p.added).sort(latestFirst);
    return el('section', { class: 't c4 week' },
      el('span', { class: 'todo-note' }, t(dated.length ? copy.logFallback : copy.logEmpty)),
      dated.length ? el('div', {}, dated.map(p => el('div', { class: 'li log-row' }, iconBox(site, p, 'xs'),
        el('span', { class: 'grow' }, el('span', { class: 'entry' }, t(p.title), ' · ', t(p.summary))), el('span', { class: 'k mono' }, p.added)))) : null);
  };
  const empty = () => el('section', { class: 't c4 week' }, el('span', { class: 'todo-note' }, t(words.noneHere)));

  // the top of the list: how many entries
  const status = total ? el('div', { class: 'c4 log-status k', id: 'log-list', tabindex: '-1', role: 'status' }, t(words.shown, { n: nf(shownN) })) : null;

  main.replaceChildren(stage(3, { id: 'log-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label: t(copy.topicLog), title: t(copy.topicLog), lead: t(copy.logLead) }),
    filters, status,
    ...(!total ? [fallback()] : years.length ? [...years.map(yearTile), earlier()] : [empty()]),
    ...blocksFor(site, page))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
}
site.onLang(render);
