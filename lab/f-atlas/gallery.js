// Atlas — works: an intro tile, the counts per category, chips to filter by category and by topic (state in the URL), then one tile per project.
// Resting on a tile shows a closer look (the peek); on touch the peek is a sheet. At the end, the play area: slots for small games, linking nowhere until filled.
import { loadSite, createGallery } from '../../core/site.js';
import { copy, el, linkAttrs, icons, mountChrome, mountElevator, stage, reveal, iconBox, peekCard, mountPeek, blocksFor, footerStage, categoryOf,
  LOAD, queryParam, setQuery, keepTheme } from './chapters.js';

const site = await loadSite(LOAD);
mountChrome(site, { pageId: 'gallery' });
mountElevator(site, []);
const main = document.getElementById('main');
const page = site.page('gallery');
let topic = site.topics.some(x => x.public && x.id === queryParam('topic')) ? queryParam('topic') : '';

const intro = el('section', { class: 't c2 intro-tile', 'aria-labelledby': 'wall-h' });
const counts = el('div', { class: 't c2 counts' });
const chips = el('div', { class: 'chips', role: 'group' });
const topicChips = el('div', { class: 'chips', role: 'group' });
const input = el('input', { type: 'search', id: 'q', autocomplete: 'off' });
const searchLabel = el('label', { class: 'sr-only', for: 'q' });
const tagSel = el('select', { class: 'select', id: 'tag' }), sortSel = el('select', { class: 'select', id: 'sort' });
const tagLabel = el('label', { class: 'sr-only', for: 'tag' }), sortLabel = el('label', { class: 'sr-only', for: 'sort' });
const status = el('span', { class: 'k', role: 'status' });
const resetBtn = el('button', { class: 'reset', type: 'button' });
const hint = el('span', { class: 'k peek-hint hide-m' });
const tools = el('div', { class: 'sec-h', style: 'padding-top:28px' },
  el('div', { class: 'wall-tools' },
    chips,
    el('div', { class: 'row gap-8', style: 'flex-wrap:wrap' },
      el('span', { class: 'search' }, icons.search(), searchLabel, input), tagLabel, tagSel, sortLabel, sortSel)),
  el('div', { class: 'wall-tools' }, topicChips),
  el('div', { class: 'wall-tools' }, el('span', { class: 'row gap-10' }, status, resetBtn), hint));
const wall = el('div', { class: 'grid', id: 'wall' });
const play = el('div', { class: 'grid', id: 'play', style: 'margin-top:16px' });
main.append(stage(2, { id: 'wall-stage', plain: true, children: [el('div', { class: 'grid', style: 'padding-top:24px' }, intro, counts, tools), wall, play,
  ...blocksFor(site, page).length ? [el('div', { class: 'grid', style: 'margin-top:16px' }, ...blocksFor(site, page))] : []] }));
document.querySelector('footer.lv')?.remove();
main.after(footerStage(site));

const tile = p => {
  const t = (k, v) => site.t(k, v), title = t(p.title);
  const open = p.type === 'game' ? t(copy.play) : t(copy.openIt);
  const a = el('a', { class: `t item${p.focus ? ' c2' : ''}${p.cover ? ' has-bg' : ''}`, ...linkAttrs(site, p), 'data-peek': title, 'aria-label': `${open}：${title}` },
    p.cover && el('img', { class: 'item-bg', src: p.cover, alt: '', loading: 'lazy', decoding: 'async' }),
    el('div', { class: 'top' }, iconBox(site, p), el('span', { class: 'st' }, el('span', { class: `dot${p.external ? '' : ' live'}` }), p.external ? t(copy.external) : t(copy.hosted))),
    el('span', { class: 'k mt-auto' }, categoryOf(site, p), p.added ? ` · ${p.added.slice(0, 4)}` : ''),
    el('b', { class: `name${p.focus ? ' bigname' : ''}` }, title),
    el('span', { class: 'p', style: 'font-size:14px' }, t(p.summary)));
  a.__peek = () => peekCard(site, p);
  return a;
};

/** The play area: one slot per entry in site.json play; a placeholder slot is a dashed tile, not a link. */
function drawPlay() {
  const t = (k, v) => site.t(k, v);
  const slots = Array.isArray(site.play) ? site.play : [];
  if (!slots.length) { play.replaceChildren(); return; }
  play.replaceChildren(
    el('div', { class: 'sec-h' }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, t(copy.playTitle))), el('span', { class: 'k' }, t(copy.playLead))),
    ...slots.map((s, i) => {
      const live = s.url && !s.placeholder;
      const body = [el('span', { class: `icon-box${live ? '' : ' dashed'}`, 'aria-hidden': 'true' }, live ? '▶' : String(i + 1)),
        el('b', {}, t(s.label)), s.text ? el('span', { class: 'p' }, t(s.text)) : el('span', { class: 'todo-note' }, t(copy.todo))];
      return live ? el('a', { class: 't play-slot', ...linkAttrs(site, s.url) }, ...body) : el('div', { class: 't play-slot todo-tile' }, ...body);
    }));
}

const gallery = createGallery(site, ({ items, counts: byCat, total, state, tags }) => {
  const t = (k, v) => site.t(k, v);
  document.title = `${site.name} — ${t(copy.nav.gallery)}`;
  const shownItems = topic ? items.filter(p => Array.isArray(p.topics) && p.topics.includes(topic)) : items;
  intro.replaceChildren(el('span', { class: 'k' }, t(copy.nav.gallery)), el('h1', { class: 'h-page', id: 'wall-h' }, t(copy.wallTitle)), el('p', { class: 'lead mt-auto' }, t(copy.wallLead)));
  counts.replaceChildren(
    el('div', {}, el('div', { class: 'num', 'data-count': String(total) }, String(total)), el('div', { class: 'k' }, t(copy.total))),
    ...site.categories.map(c => el('div', {}, el('div', { class: 'num', 'data-count': String(byCat[c.id] ?? 0) }, String(byCat[c.id] ?? 0)), el('div', { class: 'k' }, t(c.label)))));
  chips.setAttribute('aria-label', t(copy.category));
  chips.replaceChildren(...[{ id: 'all', label: { zh: t('all'), en: t('all') } }, ...site.categories].map(c =>
    el('button', { class: 'chip', type: 'button', 'aria-pressed': state.category === c.id ? 'true' : 'false', onclick: () => gallery.set({ category: c.id }) },
      t(c.label), el('span', { class: 'n' }, String(byCat[c.id] ?? 0)))));
  // topics: only the public ones that have projects
  const withWork = site.topics.filter(x => x.public && x.projects.length);
  topicChips.setAttribute('aria-label', t(copy.topicLabel));
  topicChips.replaceChildren(...withWork.length ? [{ id: '', label: copy.topicAll, n: null }, ...withWork.map(x => ({ id: x.id, label: x.label, n: x.projects.length }))].map(x =>
    el('button', { class: 'chip', type: 'button', 'aria-pressed': String(topic === x.id), onclick: () => { topic = x.id; setQuery({ topic: x.id }); gallery.set({}); } },
      t(x.label), x.n != null && el('span', { class: 'n' }, String(x.n)))) : []);
  input.placeholder = t('search'); searchLabel.textContent = t('search');
  if (input.value !== state.q) input.value = state.q;
  tagLabel.textContent = t(copy.tagsLabel); sortLabel.textContent = t('sort');
  tagSel.replaceChildren(el('option', { value: '' }, t(copy.tagsLabel)), ...tags.map(x => el('option', { value: x.tag }, `${x.tag} (${x.count})`)));
  tagSel.value = state.tag;
  sortSel.replaceChildren(el('option', { value: 'newest' }, t('sort.newest')), el('option', { value: 'name' }, t('sort.name')));
  sortSel.value = state.sort;
  status.textContent = t('count', { shown: shownItems.length, total }); resetBtn.textContent = t('reset'); hint.textContent = t(copy.peekHint);
  const tiles = shownItems.map(tile);
  wall.replaceChildren(...tiles.length ? tiles : [el('div', { class: 'wall-empty' }, el('p', {}, t('empty')), el('button', { class: 'pill pill-line', type: 'button', onclick: reset }, t('reset')))]);
  mountPeek(site, tiles);
  drawPlay();
  keepTheme(document);
  reveal(document);
});
function reset() { topic = ''; setQuery({ topic: '' }); gallery.reset(); }
input.addEventListener('input', () => gallery.set({ q: input.value }));
tagSel.addEventListener('change', () => gallery.set({ tag: tagSel.value }));
sortSel.addEventListener('change', () => gallery.set({ sort: sortSel.value }));
resetBtn.addEventListener('click', reset);
if (location.hash === '#play') requestAnimationFrame(() => play.scrollIntoView());
