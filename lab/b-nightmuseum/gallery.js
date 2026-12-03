// Gallery: a salon-hung catalogue wall with a visitor's desk of filters.
import { loadSite, createGallery, el } from '../../core/site.js';
import { T, shell, card, blocks, colophon, wingHead, hash } from './museum.js';

const site = await loadSite();
const main = shell(site, 'gallery');
main.className = 'wing';

const head = el('div');
const desk = el('form', { class: 'desk', role: 'search', onsubmit: e => e.preventDefault() });
const wall = el('div', { class: 'salon' });
const status = el('p', { class: 'status', role: 'status' });
const extra = el('div');
main.append(head, desk, status, wall, extra, colophon(site));

let state;
const gallery = createGallery(site, view);
function view({ items, counts, shown, total, state: s, tags }) {
  state = s;
  head.replaceChildren(wingHead(site, { no: site.t(T.catalogue), title: site.t(site.page('gallery')?.label ?? { zh: '作品', en: 'Gallery' }), text: site.t(T.catalogueText) }));
  desk.replaceChildren(
    el('label', { class: 'desk-search' },
      el('span', { class: 'desk-label' }, site.t('search')),
      el('input', { type: 'search', value: state.q, placeholder: site.t('search'), oninput: e => gallery.set({ q: e.target.value }) })),
    el('label', { class: 'desk-sort' },
      el('span', { class: 'desk-label' }, site.t('sort')),
      el('select', { onchange: e => gallery.set({ sort: e.target.value }) },
        el('option', { value: 'newest', selected: state.sort === 'newest' }, site.t('sort.newest')),
        el('option', { value: 'name', selected: state.sort === 'name' }, site.t('sort.name')))),
    el('div', { class: 'desk-row', role: 'group', 'aria-label': site.t(T.category) },
      el('span', { class: 'desk-label' }, site.t(T.category)),
      chip(site.t('all'), counts.all ?? 0, state.category === 'all', () => gallery.set({ category: 'all' })),
      ...site.categories.map(c => chip(site.t(c.label), counts[c.id] ?? 0, state.category === c.id, () => gallery.set({ category: c.id })))),
    el('div', { class: 'desk-row desk-tags', role: 'group', 'aria-label': site.t('tags') },
      el('span', { class: 'desk-label' }, site.t('tags')),
      ...tags.map(({ tag, count }) => chip(tag, count, state.tag === tag, () => gallery.set({ tag: state.tag === tag ? '' : tag }), true))));
  status.textContent = site.t('count', { shown, total });
  if (!items.length) {
    wall.replaceChildren(el('div', { class: 'empty' },
      el('div', { class: 'frame' }, el('div', { class: 'frame-mat empty-mat' }, el('p', {}, site.t(T.noResultTitle)), el('p', {}, site.t('empty')))),
      el('button', { type: 'button', class: 'door', onclick: () => gallery.reset() }, site.t('reset'))));
  } else {
    wall.replaceChildren(...items.map(p => {
      const h = hash(p.slug + 'hang');
      const big = p.focus || p.cover || h % 5 === 0;
      const tall = !big && h % 3 === 0;
      const node = card(site, p, { size: big ? { w: 640, h: 400 } : tall ? { w: 300, h: 380 } : { w: 400, h: 300 } });
      node.classList.add(big ? 'hang-wide' : tall ? 'hang-tall' : 'hang-small');
      node.style.setProperty('--tilt', `${((h % 7) - 3) * 0.25}deg`);
      node.style.setProperty('--drop', `${(h % 5) * 0.5}rem`);
      return node;
    }));
  }
  extra.replaceChildren(...blocks(site, 'gallery'));
}
function chip(label, count, on, onclick, small = false) {
  return el('button', { type: 'button', class: `chip${small ? ' chip-small' : ''}`, 'aria-pressed': String(on), onclick },
    label, el('span', { class: 'chip-count' }, String(count)));
}
