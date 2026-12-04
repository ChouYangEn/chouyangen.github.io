// Chapters — journey: one chapter per track, one numbered entry per item; unwritten entries keep their place, dashed.
import { loadSite } from '../../core/site.js';
import { copy, el, linkAttrs, mountChrome, mountRail, chapterHead, pageHead, reveal, blocksFor, footer, isTodo } from './chapters.js';

const site = await loadSite();
mountChrome(site, { pageId: 'journey' });
const main = document.getElementById('main');
const page = site.page('journey');

site.onLang(() => {
  const t = (k, v) => site.t(k, v);
  document.title = `${site.name} — ${t(page.label)}`;
  let n = 0;
  const groups = site.journeyGroups.filter(g => g.entries.length);
  const chapters = groups.map((g, i) => ({ id: `track-${g.track.id || 'other'}`, n: i + 2, title: t(g.track.label) }));
  const entry = j => {
    const when = site.period(j), todo = isTodo(j);
    return el('li', { class: `entry reveal${todo ? ' is-todo' : ''}`, id: `j-${j.id}` },
      el('span', { class: 'mark', 'aria-hidden': 'true' }, String(++n)),
      el('div', {},
        el('h3', {}, t(j.title)),
        el('p', { class: 'period' }, [when ?? t(copy.entryTodo), j.org && ' · ', j.org && t(j.org)]),
        j.summary ? el('p', { class: 'text' }, t(j.summary)) : todo ? el('p', { class: 'text todo' }, t(copy.trackTodo)) : null,
        j.details?.length ? el('ul', { class: 'details' }, j.details.map(d => el('li', {}, t(d)))) : null,
        j.link && el('p', { class: 'more' }, el('a', linkAttrs(site, j.link), t(copy.link)))));
  };
  main.replaceChildren(...[
    pageHead(site, t(page.label), t(copy.journeyLede)),
    ...groups.map((g, i) => el('section', { class: 'j-track', id: chapters[i].id, 'aria-labelledby': `${chapters[i].id}-h` },
      el('div', { class: 'wrap' }, chapterHead(site, i + 2, t(g.track.label), { id: `${chapters[i].id}-h` }), el('ol', { class: 'entries' }, g.entries.map(entry))))),
    blocksFor(site, page), footer(site)].flat().filter(Boolean));
  mountRail(site, [{ id: 'top', n: 1, title: t(page.label) }, ...chapters]);
  reveal(main);
});
