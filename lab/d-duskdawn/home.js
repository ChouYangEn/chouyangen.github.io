import { loadSite } from '../../core/site.js';
import { copy, el, linkAttrs, mountScene, mountChrome, scrollHour, placeArt, placeFor, placeBadge, blocksFor } from './dusk.js';

const site = await loadSite();
const scene = mountScene(site, { progress: 0, walker: null });
const chrome = mountChrome(site, { hourLabel: 'dusk' });
const main = document.getElementById('main');
const lit = new Set();
let starsCalled = 0;

function render() {
  const t = (k, v) => site.t(k, v);
  const litMsg = el('output', { 'aria-live': 'polite' });
  const updateLit = () => { litMsg.textContent = lit.size === 5 ? t(copy.allLit) : t(copy.lit, { n: lit.size, total: 5 }); };
  const lanternBtn = i => el('button', {
    class: 'lantern-btn', type: 'button', 'aria-pressed': lit.has(i) ? 'true' : 'false', 'aria-label': t(copy.lanternN, { n: i + 1 }),
    onclick(e) { const on = !lit.has(i); on ? lit.add(i) : lit.delete(i); e.currentTarget.setAttribute('aria-pressed', on); scene.setLantern(i, on); updateLit(); },
  });
  const lanternIcon = `<svg viewBox="0 0 26 40" aria-hidden="true"><path d="M8 6 L18 6 L13 1 Z" fill="currentColor"/><rect x="7" y="7" width="12" height="18" rx="2" fill="#0a0b14" stroke="currentColor"/><rect class="g" x="10" y="10" width="6" height="12" rx="1"/><rect x="12" y="25" width="2" height="12" fill="currentColor"/></svg>`;
  const starMsg = el('output', { 'aria-live': 'polite', class: 'muted' });

  const place = project => {
    const title = t(project.title);
    const category = site.categories.find(c => c.id === project.category);
    return el('article', { class: 'place', 'data-place': placeFor(project) },
      el('div', { class: 'place-art' }, project.cover ? el('img', { src: project.cover, alt: title, loading: 'lazy' }) : placeArt(project, { label: t(copy.noCover) + title })),
      el('div', {},
        el('p', { class: 'overline' }, placeBadge(project), category ? t(category.label) : project.category),
        el('h3', {}, title),
        el('p', {}, t(project.summary)),
        el('ul', { class: 'tags', 'aria-label': t(copy.tagsLabel) }, project.tags.map(x => el('li', {}, x))),
        el('div', { class: 'actions' },
          el('a', { class: 'btn solid', ...linkAttrs(site, project) }, t('open')),
          project.repo && el('a', { class: 'btn', ...linkAttrs(site, project.repo) }, t('source')))));
  };

  main.replaceChildren(
    el('section', { class: 'hero' },
      el('div', { class: 'wrap' },
        el('div', {},
          el('p', { class: 'overline' }, t(copy.theme), ' · ', t(copy.walk)),
          el('h1', { class: 'display' }, site.name),
          el('p', { class: 'lede' }, t(site.intro))),
        // the portrait: small as before; pointing at it (or tabbing to it) magnifies it like a lens, the orbits keep crossing behind
        el('div', { class: 'portrait-wrap' },
          el('span', { class: 'orbit o1', 'aria-hidden': 'true' }, el('span', { class: 'orbit-ring' })),
          el('span', { class: 'orbit o2', 'aria-hidden': 'true' }, el('span', { class: 'orbit-ring' })),
          // a tap (or Enter/Space) toggles the lens too, for screens without hover; tapping elsewhere lets it go
          el('div', { class: 'portrait', tabindex: '0', role: 'img', 'aria-label': site.lang === 'zh' ? `${site.photo ? site.name : t('photo')}（${t(copy.magnify)}）` : `${site.photo ? site.name : t('photo')} (${t(copy.magnify)})`,
            onclick(e) { e.currentTarget.classList.toggle('zoomed'); },
            onkeydown(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.classList.toggle('zoomed'); } },
            onblur(e) { e.currentTarget.classList.remove('zoomed'); } },
            site.photo ? el('img', { src: site.photo, alt: '' }) : el('span', {}, t('photo'))))),
      el('p', { class: 'scroll-hint', 'aria-hidden': 'true' }, t(copy.scrollHint))),
    el('div', { class: 'ground' },
      el('section', { class: 'stage about' },
        el('div', { class: 'wrap' },
          el('div', { class: 'panel' },
            el('p', { class: 'overline' }, t(copy.aboutHead)),
            el('p', { class: 'lede' }, t(site.about)),
            el('p', { class: 'muted', style: 'margin:1.5rem 0 0' }, t(copy.lightLanterns)),
            el('div', { class: 'lanterns' }, [0, 1, 2, 3, 4].map(i => { const b = lanternBtn(i); b.innerHTML = lanternIcon; return b; }), litMsg)))),
      el('section', { class: 'stage works', 'aria-labelledby': 'works-h' },
        el('div', { class: 'wrap' },
          el('div', { class: 'works-head' },
            el('div', {}, el('p', { class: 'overline' }, t('featured')), el('h2', { class: 'display', id: 'works-h' }, t(copy.worksHead))),
            el('div', { class: 'night-tools' },
              el('button', { class: 'btn', type: 'button', onclick() { scene.shootingStar(); starsCalled++; starMsg.textContent = `${t(copy.starCame)} ✦ ${starsCalled}`; } }, t(copy.shootingStar)), starMsg)),
          ...site.featured.map(place))),
      el('section', { class: 'dawn' },
        el('div', { class: 'wrap' },
          el('div', { class: 'panel' },
            el('div', {},
              el('p', { class: 'overline' }, t(copy.dawnHead)),
              el('h2', { class: 'display' }, el('span', { class: 'count-big' }, String(site.projects.length)), ' ', t(copy.projects)),
              el('p', { class: 'lede' }, t(copy.dawnText))),
            el('a', { class: 'btn solid', href: 'gallery.html' }, t('seeAll'))))),
      blocksFor(site, site.page('home')),
      el('footer', {}, el('div', { class: 'wrap' }, el('span', {}, site.name), el('a', { ...linkAttrs(site, site.github) }, 'GitHub')))));
  updateLit();
}
site.onLang(render);
scrollHour(scene, p => chrome.setClock(p));
