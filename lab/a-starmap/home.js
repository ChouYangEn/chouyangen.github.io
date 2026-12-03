import { loadSite, el, linkAttrs } from '../../core/site.js';
import { copy, shell, card, mountBlocks } from './theme.js';
import { createSky } from './sky.js';

const site = await loadSite();
shell(site, 'home');
const sky = createSky(site);
document.getElementById('sky-host').replaceWith(sky.root);
sky.fit();

document.getElementById('name').textContent = site.name;
for (const [key, value] of Object.entries(linkAttrs(site, site.github))) document.getElementById('github').setAttribute(key, value === true ? '' : value);
const portrait = document.getElementById('portrait');
site.onLang(() => {
  for (const node of document.querySelectorAll('[data-t-copy]')) node.textContent = site.t(copy[node.dataset.tCopy]);
  document.getElementById('intro').textContent = site.t(site.intro);
  document.getElementById('about').textContent = site.t(site.about);
  document.title = `${site.name} · ${site.t(copy.atlas)}`;
  portrait.replaceChildren(site.photo
    ? el('img', { src: site.photo, alt: site.name })
    : el('div', { class: 'photo-todo' },
      el('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' },
        el('circle', { cx: 50, cy: 50, r: 36, fill: 'none', stroke: 'rgba(222,170,92,.35)', 'stroke-dasharray': '2 4' }),
        el('circle', { cx: 50, cy: 50, r: 24, fill: 'none', stroke: 'rgba(222,170,92,.5)' }),
        el('path', { d: 'M50 10V22M50 78V90M10 50H22M78 50H90', stroke: 'rgba(222,170,92,.7)', 'stroke-width': 0.8 }),
        el('circle', { cx: 50, cy: 50, r: 2.2, fill: '#f6cf86' })),
      el('span', {}, site.t('photo'))));
  document.getElementById('featured').replaceChildren(...site.featured.map((p, i) => el('li', {}, card(site, p, site.projects.indexOf(p) + 1))));
});
mountBlocks(site, 'home', document.getElementById('blocks'));
