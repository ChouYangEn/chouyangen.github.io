// Owner-made page: its label as the title, its blocks as pinned sheets. Missing id → a friendly slip.
import { loadSite } from '../../core/site.js';
import { renderHeader, renderFooter, copy, el, mountBlocks } from './desk.js';

const site = await loadSite();
const main = document.querySelector('main');
site.onLang(() => {
  renderHeader(site); renderFooter(site);
  const page = site.page();
  if (!page) {
    document.title = `${site.t(copy.pageMissing)} · ${site.name}`;
    main.replaceChildren(el('div', { class: 'paper notfound' },
      el('span', { class: 'stamp todo' }, '404'),
      el('h1', {}, site.t(copy.pageMissing)),
      el('a', { class: 'btn', href: 'index.html' }, site.t(copy.backHome))));
    return;
  }
  document.title = `${site.t(page.label)} · ${site.name}`;
  main.replaceChildren(el('div', { class: 'page-head' },
    el('div', {}, el('p', { class: 'eyebrow' }, site.t(copy.pinned)), el('h1', {}, site.t(page.label)))));
  mountBlocks(site, page.id, main);
});
