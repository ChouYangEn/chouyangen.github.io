import { loadSite, createGallery } from '../../core/site.js';
import { copy, el, mountScene, mountChrome, makeCard, blocksFor, rebuildRemembered } from './dusk.js';

const site = await loadSite();
const scene = mountScene(site, { progress: 1, walker: .86 });
mountChrome(site, { hourLabel: 'dawn' }).setClock(1);
// the houses of the projects opened before stand in the landscape; the ones opened since the last visit get built on arrival
// (also when the browser restores this page from its back/forward cache after "open full page")
rebuildRemembered(site, scene);
addEventListener('pageshow', e => { if (e.persisted) rebuildRemembered(site, scene); });
const main = document.getElementById('main');
const page = site.page('gallery');

const input = el('input', { type: 'search', id: 'q', autocomplete: 'off' });
const chips = el('ul', { class: 'chips' });
const tagSel = el('select', { id: 'tag' }), sortSel = el('select', { id: 'sort' });
const count = el('p', { class: 'count', role: 'status' });
const list = el('div', { class: 'cards' });
const empty = el('div', { class: 'empty', hidden: true });
const resetBtn = el('button', { class: 'reset', type: 'button' });
const h1 = el('h1', { class: 'display' }), lede = el('p', { class: 'lede' });
const tagLabel = el('span'), sortLabel = el('span');

main.append(
  el('section', { class: 'page-head' }, el('div', { class: 'wrap' }, el('p', { class: 'overline' }, el('span', {}, '')), h1, lede)),
  el('div', { class: 'ground gallery-main' }, el('div', { class: 'wrap' },
    el('div', { class: 'toolbar' },
      el('div', { class: 'row' },
        el('label', { class: 'search', for: 'q' }, el('span', { class: 'sr-only' }), input),
        el('label', { class: 'field' }, tagLabel, tagSel),
        el('label', { class: 'field' }, sortLabel, sortSel)),
      chips,
      el('div', { class: 'status' }, count, resetBtn)),
    list, empty),
    blocksFor(site, page)));

const gallery = createGallery(site, ({ items, counts, shown, total, state, tags }) => {
  const t = (k, v) => site.t(k, v);
  h1.textContent = t(page.label); lede.textContent = t(copy.galleryLede);
  main.querySelector('.overline span').textContent = `${t(copy.hour.dawn)} · ${t(copy.theme)}`;
  input.placeholder = t('search'); input.previousElementSibling.textContent = t('search');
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
  list.replaceChildren(...items.map(p => makeCard(site, p)));
  empty.hidden = items.length > 0; list.hidden = !items.length;
  empty.replaceChildren(el('p', {}, t('empty')), el('button', { class: 'btn', type: 'button', onclick: () => gallery.reset() }, t('reset')));
});
input.addEventListener('input', () => gallery.set({ q: input.value }));
tagSel.addEventListener('change', () => gallery.set({ tag: tagSel.value }));
sortSel.addEventListener('change', () => gallery.set({ sort: sortSel.value }));
resetBtn.addEventListener('click', () => gallery.reset());
