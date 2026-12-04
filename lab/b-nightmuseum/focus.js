// Focus: one solo exhibition per featured work, with a long label built only from facts in the data.
import { loadSite, el, linkAttrs, previewMedia } from '../../core/site.js';
import { T, shell, etching, blocks, colophon, wingHead, year, categoryLabel } from './museum.js';

const site = await loadSite();
const main = shell(site, 'focus');
main.className = 'wing';
// the picture lights breathe only while the tab is visible
const tabHidden = () => document.documentElement.classList.toggle('tab-hidden', document.hidden);
document.addEventListener('visibilitychange', tabHidden);
tabHidden();

const row = (term, ...value) => el('div', { class: 'label-row' }, el('dt', {}, term), el('dd', {}, ...value));
const todo = () => el('span', { class: 'todo' }, site.t('todo'));

site.onLang(() => {
  const page = site.page('focus');
  main.replaceChildren(
    wingHead(site, { no: site.t(T.exhibition), title: site.t(page?.label ?? { zh: '專注', en: 'Focus' }), text: site.t(T.focusText) }),
    ...site.featured.map((p, i) => el('section', { class: 'solo', 'aria-labelledby': `solo-${p.slug}` },
      el('p', { class: 'room-no' }, site.t(T.room, { n: i + 1 })),
      el('div', { class: 'solo-grid' },
        el('div', { class: `solo-exhibit${p.cover ? ' has-cover' : ''}` }, el('div', { class: 'frame solo-frame' }, el('div', { class: 'frame-mat' }, previewMedia(site, p, { cover: p.cover ? undefined : etching(site, p, { w: 800, h: 500 }) })))),
        el('div', { class: 'plaque solo-plaque' },
          el('h2', { class: 'plaque-title', id: `solo-${p.slug}` }, site.t(p.title)),
          el('p', { class: 'plaque-meta' }, site.name, ', ', year(site, p)),
          el('dl', { class: 'label' },
            row(site.t(T.object), categoryLabel(site, p)),
            row(site.t(T.medium), p.tags.length ? p.tags.join(', ') : todo()),
            row(site.t(T.acquired), p.added ?? todo()),
            row(site.t(T.provenance), p.repo ? el('a', { ...linkAttrs(site, p.repo) }, p.repo.replace(/^https?:\/\//, '')) : el('span', { class: 'todo' }, site.t(T.noRepo))),
            row(site.t(T.label), site.t(p.summary))),
          el('p', { class: 'solo-actions' },
            el('a', { class: 'door', ...linkAttrs(site, p) }, site.t(T.openWork)),
            el('span', { class: 'plaque-small' }, site.t(p.external ? T.onLoan : T.thisWing))))))),
    ...blocks(site, 'focus'),
    colophon(site, T.doNotTouch));
});
