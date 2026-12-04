import { loadSite, el, linkAttrs, previewMedia } from '../../core/site.js';
import { copy, shell, mountBlocks, roman, glyph, categoryLabel, kindLabel } from './theme.js';

const site = await loadSite();
shell(site, 'focus');
const host = document.getElementById('closeups');
// the starlight around each disc breathes only while the tab is visible
const tabHidden = () => document.documentElement.classList.toggle('tab-hidden', document.hidden);
document.addEventListener('visibilitychange', tabHidden);
tabHidden();

/** 目鏡的刻度環。 */
function ring() {
  const svg = el('svg', { class: 'ring', viewBox: '0 0 100 100', 'aria-hidden': 'true' },
    el('circle', { cx: 50, cy: 50, r: 49.4 }), el('circle', { cx: 50, cy: 50, r: 45.5 }),
    el('line', { class: 'cross', x1: 50, y1: 4, x2: 50, y2: 14 }), el('line', { class: 'cross', x1: 50, y1: 86, x2: 50, y2: 96 }),
    el('line', { class: 'cross', x1: 4, y1: 50, x2: 14, y2: 50 }), el('line', { class: 'cross', x1: 86, y1: 50, x2: 96, y2: 50 }));
  for (let a = 0; a < 360; a += 3) {
    const t = (a - 90) * Math.PI / 180, big = a % 30 === 0, r1 = 49.4, r2 = big ? 46.4 : 47.8;
    svg.append(el('line', { class: big ? 'tick big' : 'tick', x1: 50 + Math.cos(t) * r1, y1: 50 + Math.sin(t) * r1, x2: 50 + Math.cos(t) * r2, y2: 50 + Math.sin(t) * r2 }));
    if (big && a % 90 !== 0) svg.append(el('text', { x: 50 + Math.cos(t) * 43.3, y: 50 + Math.sin(t) * 43.3 + 0.8 }, String(a)));
  }
  return svg;
}
site.onLang(() => {
  for (const node of document.querySelectorAll('[data-t-copy]')) node.textContent = site.t(copy[node.dataset.tCopy]);
  for (const node of document.querySelectorAll('[data-t-page]')) node.textContent = site.t(site.page(node.dataset.tPage)?.label ?? copy.closeUp);
  document.title = `${site.t(site.page('focus')?.label ?? copy.closeUp)} · ${site.name}`;
  host.replaceChildren(...site.featured.map(p => el('article', { class: 'closeup', 'aria-labelledby': `cu-${p.slug}` },
    el('div', { class: 'eyepiece' },
      el('div', { class: 'disc' }, previewMedia(site, p, { cover: p.cover ? undefined : glyph(p, 400, 400) })),
      ring()),
    el('div', { class: 'closeup-text' },
      el('p', { class: 'kicker' }, `${site.t(copy.plate)} ${roman(site.projects.indexOf(p) + 1)} · ${categoryLabel(site, p.category)}`),
      el('h2', { id: `cu-${p.slug}` }, site.t(p.title)),
      el('p', { class: 'summary' }, site.t(p.summary)),
      el('dl', { class: 'facts' },
        el('dt', {}, site.t(copy.constellation)), el('dd', {}, categoryLabel(site, p.category)),
        el('dt', {}, site.t(copy.kind)), el('dd', {}, kindLabel(site, p)),
        el('dt', {}, site.t(copy.added)), el('dd', {}, p.added ? el('time', { datetime: p.added }, p.added) : el('span', { class: 'mono' }, site.t('todo'))),
        el('dt', {}, site.t('tags')), el('dd', {}, el('ul', { class: 'tags' }, p.tags.map(t => el('li', {}, t))))),
      el('div', { class: 'notes' },
        el('h3', {}, site.t(copy.notes)),
        el('span', { class: 'todo-slot' }, site.t('todo'))),
      el('p', { class: 'panel-actions' },
        el('a', { class: 'btn', ...linkAttrs(site, p) }, site.t('open')),
        p.repo && p.repo !== p.url ? el('a', { class: 'btn ghost', ...linkAttrs(site, p.repo) }, site.t('source')) : null)))));
});
mountBlocks(site, 'focus', document.getElementById('blocks'));
