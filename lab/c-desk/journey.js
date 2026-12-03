// Journey: a notebook lying open, entries clipped in as luggage tags. Null parts are stamped "to be added".
import { loadSite } from '../../core/site.js';
import { renderHeader, renderFooter, copy, el, mountBlocks } from './desk.js';

const site = await loadSite();
const main = document.querySelector('main');
site.onLang(() => {
  renderHeader(site); renderFooter(site);
  const page = site.page('journey');
  main.replaceChildren(
    el('div', { class: 'page-head' },
      el('div', {}, el('p', { class: 'eyebrow' }, site.t(copy.notebook)), el('h1', {}, site.t(page.label))),
      el('p', {}, site.t(copy.journeyLead))),
    el('div', { class: 'notebook' },
      el('div', { class: 'spine', 'aria-hidden': 'true' }, Array.from({ length: 14 }, () => el('span'))),
      el('section', { class: 'leaf left ruled', 'aria-label': site.name },
        el('p', { class: 'eyebrow dark' }, site.name),
        el('p', { class: 'hand' }, site.t(site.about))),
      el('section', { class: 'leaf right ruled', 'aria-label': site.t(page.label) },
        el('ol', { class: 'tags-list' }, site.journey.map((entry, i) => el('li', { class: 'luggage', style: `--tilt:${(i % 2 ? 1 : -1) * (1.2 + i * .4)}deg` },
          el('span', { class: 'hole', 'aria-hidden': 'true' }),
          el('span', { class: 'string', 'aria-hidden': 'true' }),
          el('h2', {}, site.t(entry.title)),
          el('p', { class: 'period' }, el('span', { class: 'k' }, site.t(copy.period)), ' ',
            entry.period ? site.t(entry.period) : el('span', { class: 'stamp todo' }, site.t('todo'))),
          entry.text ? el('p', {}, site.t(entry.text)) : el('p', { class: 'blank' }, el('span', { class: 'stamp todo' }, site.t('todo')))))))));
  mountBlocks(site, 'journey', main);
});
