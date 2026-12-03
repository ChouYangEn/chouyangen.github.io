import { loadSite, el } from '../../core/site.js';
import { copy, shell, mountBlocks } from './theme.js';

const site = await loadSite();
const page = site.page();
shell(site, page?.id);
const head = document.getElementById('leaf-head'), title = document.getElementById('leaf-title'), missing = document.getElementById('not-found');
site.onLang(() => {
  for (const node of document.querySelectorAll('[data-t-copy]')) node.textContent = site.t(copy[node.dataset.tCopy]);
  if (page) {
    title.textContent = site.t(page.label);
    document.title = `${site.t(page.label)} · ${site.name}`;
  } else {
    head.hidden = true;
    missing.hidden = false;
    missing.replaceChildren(el('h1', {}, site.t(copy.notFound)), el('a', { class: 'btn', href: 'index.html' }, site.t(copy.backHome)));
    document.title = `${site.t(copy.notFound)} · ${site.name}`;
  }
});
if (page) mountBlocks(site, page.id, document.getElementById('blocks'));
