// Focus: each featured project is an opened folder. Only facts in the data; the rest are labelled placeholders.
import { loadSite, previewMedia } from '../../core/site.js';
import { renderHeader, renderFooter, copy, el, linkAttrs, stampArt, mountBlocks } from './desk.js';

const site = await loadSite();
const main = document.querySelector('main');
site.onLang(() => {
  renderHeader(site); renderFooter(site);
  const page = site.page('focus');
  main.replaceChildren(
    el('div', { class: 'page-head' },
      el('div', {}, el('p', { class: 'eyebrow' }, site.t('featured')), el('h1', {}, site.t(page.label))),
      el('p', {}, site.t(copy.focusLead))),
    el('div', { class: 'folders' }, site.featured.map((p, i) => folder(p, i))));
  mountBlocks(site, 'focus', main);
});

function folder(p, i) {
  const category = site.categories.find(c => c.id === p.category);
  const fact = (k, v) => el('div', { class: 'fact' }, el('dt', {}, k), el('dd', {}, v ?? el('span', { class: 'stamp todo' }, site.t('todo'))));
  return el('article', { class: 'folder', style: `--tilt:${i % 2 ? .8 : -.6}deg`, 'aria-label': site.t(p.title) },
    el('div', { class: 'tab' }, el('span', { class: 'eyebrow' }, category ? site.t(category.label) : p.category)),
    el('div', { class: 'inside' },
      el('figure', { class: 'photo' },
        // the photo is the preview: hover plays the clip like a little screen in the folder, click opens the project
        previewMedia(site, p, { cover: p.cover ? undefined : stampArt(site, p) }),
        el('span', { class: 'clip', 'aria-hidden': 'true' })),
      el('div', { class: 'brief paper redline' },
        el('h2', {}, site.t(p.title)),
        el('p', { class: 'lead' }, site.t(p.summary)),
        el('dl', { class: 'facts' },
          fact(site.t(copy.category), category ? site.t(category.label) : p.category),
          fact(site.t(copy.kind), copy.type[p.type] ? site.t(copy.type[p.type]) : p.type),
          fact(site.t(copy.added), p.added),
          fact(site.t(copy.tagsOf), el('span', { class: 'tags' }, p.tags.map(t => el('span', { class: 'tag-chip' }, t))))),
        el('div', { class: 'actions' },
          el('a', { class: 'btn', ...linkAttrs(site, p) }, site.t('open')),
          p.repo ? el('a', { class: 'btn ghost', ...linkAttrs(site, p.repo) }, site.t('source'))
                 : el('span', { class: 'stamp todo' }, `${site.t('source')} · ${site.t('todo')}`))),
      el('div', { class: 'notes paper ruled' },
        el('h3', {}, site.t(copy.notes)),
        el('p', { class: 'muted' }, el('span', { class: 'stamp todo' }, site.t('todo'))))));
}
