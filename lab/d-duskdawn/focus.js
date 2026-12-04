import { loadSite, previewMedia } from '../../core/site.js';
import { copy, el, linkAttrs, mountScene, mountChrome, placeArt, blocksFor, reducedMotion } from './dusk.js';

const site = await loadSite();
// the walker stands by a lantern post; each featured project has its own post, and the lit one is the case being read
const scene = mountScene(site, { progress: .6, walker: .14 });
mountChrome(site, { hourLabel: 'deepest' }).setClock(.6);
const main = document.getElementById('main');
const page = site.page('focus');
const lampSvg = `<svg class="lamp" viewBox="0 0 64 88" aria-hidden="true"><circle class="halo" cx="32" cy="34" r="30" fill="#f2b65a" fill-opacity=".16"/><path d="M22 12 L42 12 L32 2 Z" fill="#9b8f7b"/><rect class="glass" x="18" y="14" width="28" height="36" rx="4" fill="#0a0b14" stroke="#9b8f7b" stroke-width="1.5"/><ellipse class="flame" cx="32" cy="34" rx="6" ry="10" fill="#ffd98a"/><rect x="30" y="50" width="4" height="36" fill="#9b8f7b"/></svg>`;
const postOf = i => Math.round(i * 4 / Math.max(1, site.featured.length - 1));   // which of the five posts this case stands at
let lit = -1;
// the lamp light over the lit case breathes only while the tab is visible
const tabHidden = () => document.documentElement.classList.toggle('tab-hidden', document.hidden);
document.addEventListener('visibilitychange', tabHidden);
tabHidden();
function light(i, cases) {
  if (i === lit) return;
  lit = i;
  cases.forEach((c, k) => { c.classList.toggle('is-lit', k === i); c.querySelector('.lamp-btn')?.setAttribute('aria-pressed', k === i); });
  for (let k = 0; k < 5; k++) scene.setLantern(k, k === postOf(i));
  scene.walkTo(scene.lanternAt(postOf(i)));
}

function caseOf(project, i) {
  const t = (k, v) => site.t(k, v), title = t(project.title);
  const category = site.categories.find(c => c.id === project.category);
  const placeholder = key => el('div', { class: 'step' }, el('b', {}, t(copy[key])), el('span', {}, t('todo')));
  // the case's picture is the preview: hover plays the clip in the lit case, click opens the project
  const cover = previewMedia(site, project, { cover: project.cover ? undefined : placeArt(project, { label: t(copy.noCover) + title }) });
  const sec = el('section', { class: 'case' + (i === 0 ? ' is-lit' : ''), 'aria-labelledby': `case-${project.slug}` },
    el('div', { class: 'case-grid' },
      el('div', {},
        el('p', { class: 'overline' }, `${i + 1} / ${site.featured.length} · ${category ? t(category.label) : project.category}`),
        el('h2', { id: `case-${project.slug}` }, title),
        el('p', { class: 'lede' }, t(project.summary)),
        el('ul', { class: 'facts' },
          el('li', {}, el('b', {}, t(copy.kind)), copy.types[project.type] ? t(copy.types[project.type]) : project.type),
          el('li', {}, el('b', {}, t(copy.where)), project.external ? t(copy.external) : t(copy.hosted)),
          el('li', {}, el('b', {}, t(copy.added)), project.added ?? t('todo')),
          el('li', {}, el('b', {}, t(copy.tagsLabel)), project.tags.join(' · '))),
        el('div', { class: 'actions' },
          el('a', { class: 'btn solid', ...linkAttrs(site, project) }, t('open')),
          project.repo && el('a', { class: 'btn', ...linkAttrs(site, project.repo) }, t('source'))),
        el('div', { class: 'story' }, el('p', { class: 'overline', style: 'margin:1.5rem 0 .25rem' }, t(copy.story)), placeholder('problem'), placeholder('approach'), placeholder('result'))),
      el('div', { class: 'case-cover' }, cover)));
  // reaching for the case brings the lamp over: the clip only ever plays in the lit case
  cover.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') light(i, [...main.querySelectorAll('.case')]); });
  cover.addEventListener('focus', () => light(i, [...main.querySelectorAll('.case')]));
  // the lamp is a button: light this one and walk over to it
  const lamp = el('button', { class: 'lamp-btn', type: 'button', 'aria-label': `${t(copy.lightThis)}：${title}`, 'aria-pressed': 'false',
    onclick() { light(i, [...main.querySelectorAll('.case')]); sec.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }); } });
  lamp.innerHTML = lampSvg;
  sec.prepend(lamp);
  return sec;
}

let io;
site.onLang(() => {
  const t = (k, v) => site.t(k, v);
  io?.disconnect(); lit = -1;
  main.replaceChildren(
    el('section', { class: 'page-head' }, el('div', { class: 'wrap' },
      el('p', { class: 'overline' }, `${t(copy.hour.deepest)} · ${t(copy.theme)}`),
      el('h1', { class: 'display' }, t(page.label)), el('p', { class: 'lede' }, `${t(copy.focusLede)} ${t(copy.lampHint)}`))),
    el('div', { class: 'ground' }, el('div', { class: 'wrap cases' }, site.featured.map(caseOf)), blocksFor(site, page)));
  const cases = [...main.querySelectorAll('.case')];
  light(0, cases);
  if (reducedMotion()) return;
  // one lamp: the most visible case is the lit one
  const ratios = new Map();
  io = new IntersectionObserver(entries => {
    for (const e of entries) ratios.set(e.target, e.intersectionRatio);
    const best = cases.reduce((a, b) => (ratios.get(b) ?? 0) > (ratios.get(a) ?? 0) ? b : a, cases[0]);
    light(cases.indexOf(best), cases);
  }, { threshold: [0, .2, .4, .6, .8, 1] });
  cases.forEach(c => io.observe(c));
});
