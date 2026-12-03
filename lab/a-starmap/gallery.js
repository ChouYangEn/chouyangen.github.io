import { loadSite, createGallery, el } from '../../core/site.js';
import { copy, shell, card, mountBlocks } from './theme.js';

const site = await loadSite();
shell(site, 'gallery');
const $ = id => document.getElementById(id);
const q = $('q'), tag = $('tag'), sort = $('sort'), chips = $('chips'), plates = $('plates'), empty = $('empty'), count = $('count');

const gallery = createGallery(site, ({ items, counts, shown, total, state, tags }) => {
  if (q.value !== state.q) q.value = state.q;
  tag.replaceChildren(el('option', { value: '' }, site.t('all')), ...tags.map(t => el('option', { value: t.tag, selected: t.tag === state.tag }, `${t.tag} (${t.count})`)));
  tag.value = state.tag;
  sort.replaceChildren(...['newest', 'name'].map(s => el('option', { value: s, selected: s === state.sort }, site.t('sort.' + s))));
  sort.value = state.sort;
  chips.replaceChildren(...[{ id: 'all', label: { zh: site.t('all'), en: site.t('all') } }, ...site.categories].map(c =>
    el('li', {}, el('button', { type: 'button', 'aria-pressed': String(state.category === c.id), onclick: () => gallery.set({ category: c.id }) },
      el('span', {}, site.t(c.label)), el('span', { class: 'n' }, String(counts[c.id] ?? 0))))));
  count.textContent = site.t('count', { shown, total });
  plates.replaceChildren(...items.map(p => el('li', {}, card(site, p, site.projects.indexOf(p) + 1))));
  empty.hidden = items.length > 0;
  if (!items.length) empty.replaceChildren(
    el('svg', { viewBox: '0 0 120 80', 'aria-hidden': 'true' },
      el('ellipse', { cx: 60, cy: 40, rx: 54, ry: 30, fill: 'none', stroke: 'rgba(222,170,92,.3)', 'stroke-dasharray': '2 4' }),
      el('path', { d: 'M20 50 L45 30 L70 44 L98 26', fill: 'none', stroke: 'rgba(222,170,92,.35)' }),
      ...[[20, 50], [45, 30], [70, 44], [98, 26]].map(([x, y]) => el('circle', { cx: x, cy: y, r: 1.6, fill: 'none', stroke: '#e2a94f', 'stroke-dasharray': '1 1.5' }))),
    el('p', {}, site.t('empty')),
    el('button', { type: 'button', class: 'btn', onclick: () => gallery.reset() }, site.t('reset')));
});
q.addEventListener('input', () => gallery.set({ q: q.value }));
tag.addEventListener('change', () => gallery.set({ tag: tag.value }));
sort.addEventListener('change', () => gallery.set({ sort: sort.value }));
$('controls').addEventListener('submit', e => e.preventDefault());
site.onLang(() => {
  for (const node of document.querySelectorAll('[data-t-copy]')) node.textContent = site.t(copy[node.dataset.tCopy]);
  for (const node of document.querySelectorAll('[data-t-page]')) node.textContent = site.t(site.page(node.dataset.tPage)?.label ?? copy.indexPlates);
  q.placeholder = site.t('search');
  document.title = `${site.t(site.page('gallery')?.label ?? copy.indexPlates)} · ${site.name}`;
});
mountBlocks(site, 'gallery', $('blocks'));
