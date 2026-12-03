import { loadSite } from '../../core/site.js';
import { copy, el, mountScene, mountChrome, blocksFor, hourOf } from './dusk.js';

const site = await loadSite();
const page = site.page();
// each waypoint gets its own hour between dusk and nightfall, from its id
const p = page ? .08 + ([...page.id].reduce((h, c) => h + c.charCodeAt(0), 0) % 30) / 100 : .15;
mountScene(site, { progress: p, walker: .15 + p });
mountChrome(site, { hourLabel: hourOf(p) }).setClock(p);
const main = document.getElementById('main');

site.onLang(() => {
  const t = (k, v) => site.t(k, v);
  if (!page) {
    document.title = `${site.name} — ${t(copy.notFound)}`;
    main.replaceChildren(el('div', { class: 'wrap notfound' }, el('h1', {}, t(copy.notFound)), el('a', { class: 'btn', href: 'index.html' }, t(copy.backHome))));
    return;
  }
  document.title = `${site.name} — ${t(page.label)}`;
  main.replaceChildren(
    el('section', { class: 'page-head' }, el('div', { class: 'wrap' },
      el('p', { class: 'overline' }, `${t(copy.waypoint)} · ${t(copy.hour[hourOf(p)])}`),
      el('h1', { class: 'display' }, t(page.label)))),
    el('div', { class: 'ground' }, blocksFor(site, page) ?? el('div', { class: 'wrap blocks' }, el('p', { class: 'muted' }, t('todo')))));
});
