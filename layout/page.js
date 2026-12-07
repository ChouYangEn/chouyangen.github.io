// Site layout — a custom page (page.html?id=…): its blocks from data/site.json, each in a tile on the first stage's scene.
import { loadSite } from '../core/site.js';
import { copy, el, mountChrome, mountElevator, stage, reveal, blocksFor, footerStage, LOAD } from './chapters.js';

const site = await loadSite(LOAD);
const page = site.page();
mountChrome(site, { pageId: page?.id });
mountElevator(site, []);
const main = document.getElementById('main');

site.onLang(() => {
  const t = (k, v) => site.t(k, v);
  const body = !page
    ? [el('div', { class: 't c4 notfound' }, el('h1', { class: 'h-page' }, t(copy.notFound)), el('p', {}, el('a', { class: 'pill pill-dark', href: 'index.html' }, t(copy.backHome))))]
    : [el('div', { class: 't c4 intro-tile' }, el('h1', { class: 'h-page' }, t(page.label))), ...(blocksFor(site, page).length ? blocksFor(site, page) : [el('div', { class: 't c4 todo-tile' }, el('span', { class: 'todo-note' }, t(copy.todo)))])];
  document.title = `${site.name} — ${page ? t(page.label) : t(copy.notFound)}`;
  main.replaceChildren(stage(1, { id: 'page-stage', plain: true, children: [el('div', { class: 'grid grid-auto', style: 'padding-top:24px' }, ...body)] }));
  document.querySelector('footer.lv')?.remove();
  main.after(footerStage(site));
  reveal(document);
});
