// Atlas — the log: one timeline of hand-written entries (data/log.json) and GitHub activity (data/activity.json), in weeks, newest first.
// Each week opens with the owner's line for that week and the week's numbers (only when the data covers it); topic chips filter (state in the URL).
// With no entries at all, the days projects were added stand in, as on the home page.
import { loadSite } from '../../core/site.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, footerStage, blocksFor, LOAD, logRow, introTile, chipRow, queryParam, setQuery, keepTheme, iconBox, latestFirst } from './chapters.js';

const site = await loadSite(LOAD);
mountChrome(site, { pageId: 'log' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('log');
let topic = queryParam('topic');

function render() {
  const t = (k, v) => site.t(k, v);
  const nf = n => n.toLocaleString(site.lang === 'zh' ? 'zh-Hant-TW' : 'en');
  document.title = `${site.name} — ${t(copy.topicLog)}`;
  const topics = site.topics.filter(x => x.public && x.entries.length);
  if (!topics.some(x => x.id === topic)) topic = '';
  const has = e => !topic || e.topics.includes(topic);
  const weeks = site.log.weeks.map(w => ({ ...w, entries: w.entries.filter(has) })).filter(w => w.entries.length || (!topic && w.note));

  const filters = topics.length ? el('div', { class: 'sec-h', style: 'padding-top:28px' }, el('div', { class: 'filters' },
    chipRow(site, { label: t(copy.topicLabel), value: topic, onPick: id => { topic = id; setQuery({ topic: id }); render(); },
      items: [{ id: '', label: t(copy.topicAll) }, ...topics.map(x => ({ id: x.id, label: t(x.label), n: x.entries.length }))] }))) : null;

  const weekTile = w => {
    const nums = w.numbers && t(copy.weekNums, { commits: nf(w.numbers.commits), releases: nf(w.numbers.releases) });
    return el('section', { class: 't c4 week', 'aria-labelledby': `w-${w.week}` },
      el('div', { class: 'week-head' },
        el('b', { class: 'tt', id: `w-${w.week}` }, t(copy.weekRange, { from: w.from, to: w.to })),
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

  main.replaceChildren(stage(3, { id: 'log-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' },
    introTile(site, { label: t(copy.topicLog), title: t(copy.topicLog), lead: t(copy.logLead) }),
    filters,
    ...(weeks.length ? weeks.map(weekTile) : [fallback()]),
    ...blocksFor(site, page))] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  keepTheme(document);
  reveal(document);
}
site.onLang(render);
