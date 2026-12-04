// Chapters — a custom page (page.html?id=…): its blocks from data/site.json, drawn as one more chapter of the notebook.
import { loadSite } from '../../core/site.js';
import { copy, el, mountChrome, mountRail, pageHead, reveal, blocksFor, footer } from './chapters.js';

const site = await loadSite();
const page = site.page();
mountChrome(site, { pageId: page?.id });
mountRail(site, []);
const main = document.getElementById('main');

site.onLang(() => {
  const t = (k, v) => site.t(k, v);
  if (!page) {
    document.title = `${site.name} — ${t(copy.notFound)}`;
    main.replaceChildren(...[el('div', { class: 'wrap notfound' }, el('h1', {}, t(copy.notFound)), el('p', {}, el('a', { class: 'btn', href: 'index.html' }, t(copy.backHome)))), footer(site)].flat().filter(Boolean));
    return;
  }
  document.title = `${site.name} — ${t(page.label)}`;
  main.replaceChildren(...[pageHead(site, t(page.label), null), blocksFor(site, page) ?? el('div', { class: 'wrap blocks' }, el('p', { class: 'todo' }, t('todo'))), footer(site)].flat().filter(Boolean));
  reveal(main);
});
