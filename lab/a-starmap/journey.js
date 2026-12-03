import { loadSite, el } from '../../core/site.js';
import { copy, shell, mountBlocks, roman } from './theme.js';

const site = await loadSite();
shell(site, 'journey');
const entries = document.getElementById('entries'), orbit = document.getElementById('orbit');

/** 一條橢圓軌道，每個條目一個位置；沒資料的畫成虛線圓。 */
function drawOrbit(list) {
  const w = 300, h = 560, cx = 150, cy = 280, rx = 110, ry = 250;
  const svg = el('svg', { viewBox: `0 0 ${w} ${h}` },
    el('ellipse', { class: 'path', cx, cy, rx, ry }),
    el('ellipse', { class: 'path', cx, cy, rx: rx * 0.55, ry: ry * 0.55 }),
    el('circle', { class: 'sun', cx, cy, r: 5 }),
    el('path', { class: 'path solid', d: `M${cx} ${cy - ry - 14}V${cy + ry + 14}` }));
  list.forEach((entry, i) => {
    const t = -Math.PI / 2 + (i + 0.5) / list.length * Math.PI * 1.3;
    const x = cx + Math.cos(t) * rx, y = cy + Math.sin(t) * ry;
    svg.append(el('circle', { class: 'node' + (entry.period ? '' : ' todo'), cx: x, cy: y, r: 4.5 }),
      el('text', { x: x + (Math.cos(t) >= 0 ? 10 : -10), y: y + 3, 'text-anchor': Math.cos(t) >= 0 ? 'start' : 'end' }, roman(i + 1)));
  });
  return svg;
}
site.onLang(() => {
  for (const node of document.querySelectorAll('[data-t-copy]')) node.textContent = site.t(copy[node.dataset.tCopy]);
  for (const node of document.querySelectorAll('[data-t-page]')) node.textContent = site.t(site.page(node.dataset.tPage)?.label ?? copy.ephemeris);
  document.title = `${site.t(site.page('journey')?.label ?? copy.ephemeris)} · ${site.name}`;
  orbit.replaceChildren(drawOrbit(site.journey));
  const todo = () => el('span', { class: 'todo-slot' }, site.t('todo'), el('small', {}, site.t(copy.notFixed)));
  entries.replaceChildren(...site.journey.map((entry, i) => el('li', { class: 'entry' },
    el('span', { class: 'idx' }, roman(i + 1)),
    el('div', {},
      el('h2', {}, site.t(entry.title)),
      el('p', { class: 'period' }, entry.period ? entry.period : todo()),
      el('div', { class: 'text' }, entry.text ? el('p', {}, entry.text) : el('div', { class: 'ruled', role: 'img', 'aria-label': site.t('todo') }, el('span'), el('span'), el('span')))))));
});
mountBlocks(site, 'journey', document.getElementById('blocks'));
