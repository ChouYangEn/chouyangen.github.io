// Chapters — gallery: every project, with search, category chips, tag and sort (state lives in the URL via core createGallery).
import { loadSite, createGallery } from '../../core/site.js';
import { copy, el, mountChrome, mountRail, pageHead, reveal, card, blocksFor, footer } from './chapters.js';

const site = await loadSite();
mountChrome(site, { pageId: 'gallery' });
mountRail(site, []);
const main = document.getElementById('main');
const page = site.page('gallery');

const input = el('input', { type: 'search', id: 'q', autocomplete: 'off' });
const chips = el('ul', { class: 'chips' });
const tagSel = el('select', { id: 'tag' }), sortSel = el('select', { id: 'sort' });
const count = el('p', { class: 'count', role: 'status' });
const list = el('div', { class: 'cards' });
const empty = el('div', { class: 'empty', hidden: true });
const resetBtn = el('button', { class: 'reset', type: 'button' });
const searchLabel = el('span', { class: 'sr-only' }), tagLabel = el('span'), sortLabel = el('span');
const head = el('div');

main.append(...[head,
  el('div', { class: 'wrap gallery-main' },
    el('div', { class: 'toolbar' },
      el('div', { class: 'row' },
        el('label', { class: 'search', for: 'q' }, searchLabel, input),
        el('label', { class: 'field' }, tagLabel, tagSel),
        el('label', { class: 'field' }, sortLabel, sortSel)),
      chips,
      el('div', { class: 'status' }, count, resetBtn)),
    list, empty),
  blocksFor(site, page), footer(site)].filter(Boolean));

const gallery = createGallery(site, ({ items, counts, shown, total, state, tags }) => {
  const t = (k, v) => site.t(k, v);
  document.title = `${site.name} — ${t(page.label)}`;
  head.replaceChildren(pageHead(site, t(page.label), t(copy.galleryLede)));
  input.placeholder = t('search'); searchLabel.textContent = t('search');
  if (input.value !== state.q) input.value = state.q;
  tagLabel.textContent = t(copy.tagsLabel); sortLabel.textContent = t('sort');
  chips.replaceChildren(...[{ id: 'all', label: { zh: t('all'), en: t('all') } }, ...site.categories].map(c =>
    el('li', {}, el('button', { class: 'chip', type: 'button', 'aria-pressed': state.category === c.id ? 'true' : 'false', onclick: () => gallery.set({ category: c.id }) },
      t(c.label), el('small', {}, String(counts[c.id] ?? 0))))));
  tagSel.replaceChildren(el('option', { value: '' }, t(copy.allTags)), ...tags.map(x => el('option', { value: x.tag, selected: state.tag === x.tag }, `${x.tag} (${x.count})`)));
  tagSel.value = state.tag;
  sortSel.replaceChildren(el('option', { value: 'newest' }, t('sort.newest')), el('option', { value: 'name' }, t('sort.name')));
  sortSel.value = state.sort;
  count.textContent = t('count', { shown, total }); resetBtn.textContent = t('reset');
  list.replaceChildren(...items.map(p => card(site, p)));
  empty.hidden = items.length > 0; list.hidden = !items.length;
  empty.replaceChildren(el('p', {}, t('empty')), el('button', { class: 'btn', type: 'button', onclick: () => gallery.reset() }, t('reset')));
  reveal(main);
});
input.addEventListener('input', () => gallery.set({ q: input.value }));
tagSel.addEventListener('change', () => gallery.set({ tag: tagSel.value }));
sortSel.addEventListener('change', () => gallery.set({ sort: sortSel.value }));
resetBtn.addEventListener('click', () => gallery.reset());
