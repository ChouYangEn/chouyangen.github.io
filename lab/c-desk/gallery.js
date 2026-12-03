// Gallery: a card catalog. Controls sit on the drawer front; projects are index cards.
import { loadSite, createGallery } from '../../core/site.js';
import { renderHeader, renderFooter, copy, el, card, mountBlocks } from './desk.js';

const site = await loadSite();
const main = document.querySelector('main');
const head = el('div', { class: 'page-head' });
const catalog = el('section', { class: 'catalog', 'aria-label': 'filters' });
const list = el('ul', { class: 'cards' });
const empty = el('div', { class: 'paper empty', hidden: true });
main.append(head, catalog, list, empty);

let last = null, wantFocus = false; // typing re-renders the controls, so focus goes back into the search box
const gallery = createGallery(site, result => { last = result; render(); });

function render() {
  if (!last) return;
  const { items, counts, shown, total, state, tags } = last;
  const page = site.page('gallery');
  head.replaceChildren(
    el('div', {}, el('p', { class: 'eyebrow' }, site.t(copy.catalog)), el('h1', {}, site.t(page.label))),
    el('p', {}, site.t(copy.galleryLead)));

  const search = el('input', { type: 'search', value: state.q, placeholder: site.t('search'), 'aria-label': site.t('search'),
    oninput: e => { wantFocus = true; gallery.set({ q: e.target.value }); } });
  const sort = el('select', { 'aria-label': site.t('sort'), onchange: e => gallery.set({ sort: e.target.value }) },
    ['newest', 'name'].map(v => el('option', { value: v, selected: state.sort === v }, site.t(`sort.${v}`))));
  const chip = (pressed, onclick, label, n, extra = '') => el('button', { type: 'button', class: `chip ${extra}`, 'aria-pressed': String(pressed), onclick },
    label, n != null && el('span', { class: 'n' }, String(n)));
  const cats = el('div', { class: 'chips', role: 'group', 'aria-label': site.t(copy.category) },
    chip(state.category === 'all', () => gallery.set({ category: 'all' }), site.t('all'), counts.all),
    site.categories.map(c => chip(state.category === c.id, () => gallery.set({ category: c.id }), site.t(c.label), counts[c.id] ?? 0)));
  const tagRow = el('div', { class: 'chips', role: 'group', 'aria-label': site.t('tags') },
    el('span', { class: 'field' }, site.t('tags')),
    tags.map(({ tag, count }) => chip(state.tag === tag, () => gallery.set({ tag: state.tag === tag ? '' : tag }), tag, count, 'tag')));
  catalog.replaceChildren(
    el('div', { class: 'row' }, search, el('label', { class: 'field' }, site.t('sort'), sort), el('span', { class: 'count' }, site.t('count', { shown, total }))),
    cats, tagRow);
  if (wantFocus) { wantFocus = false; search.focus(); search.setSelectionRange(search.value.length, search.value.length); }

  list.replaceChildren(...items.map(p => el('li', {}, card(site, p))));
  empty.hidden = items.length > 0;
  empty.replaceChildren(el('p', {}, site.t('empty')),
    el('button', { type: 'button', class: 'btn', onclick: () => gallery.reset() }, site.t('reset')));
  mountBlocks(site, 'gallery', main);
}
site.onLang(() => { renderHeader(site); renderFooter(site); });
