// Home: a sideways walk through rooms. Wheel, drag, arrow keys and swipe all walk; on phones the rooms stack and snap.
import { loadSite, el, reducedMotion } from '../../core/site.js';
import { T, shell, card, picture, blocks, colophon } from './museum.js';

const wide = () => matchMedia('(min-width: 900px)').matches;
const site = await loadSite();
const main = shell(site, 'home', { hall: true });
main.className = 'hall';
main.tabIndex = 0;
main.setAttribute('aria-roledescription', 'rooms');

function render() {
  const rooms = [];
  rooms.push(el('section', { class: 'room room-entrance', 'aria-labelledby': 'intro-h' },
    el('div', { class: 'parallax', style: '--depth: 6px' },
      el('p', { class: 'room-no' }, site.t(T.entrance), ' · ', site.t(T.afterHours)),
      el('h1', { id: 'intro-h' }, site.name.split(' ')[0], ' ', el('em', {}, site.name.split(' ').slice(1).join(' '))),
      el('p', { class: 'intro' }, site.t(site.intro)),
      el('p', { class: 'about' }, site.t(site.about)),
      el('p', { class: 'hint' }, site.t(matchMedia('(min-width: 900px)').matches ? T.walkHint : T.swipeHint))),
    el('div', { class: 'portrait parallax', style: '--depth: 16px' },
      el('div', { class: 'frame' },
        el('div', { class: 'frame-mat' }, site.photo ? el('img', { src: site.photo, alt: site.name }) : el('span', {}, site.t('photo')))),
      el('div', { class: 'plaque' },
        el('p', { class: 'plaque-title' }, site.t(T.portrait)),
        el('p', { class: 'plaque-meta' }, site.name, ' · ', site.t(T.nd)),
        el('p', { class: 'plaque-small' }, el('span', {}, site.t(T.lentBy)))))));

  site.featured.forEach((project, i) => {
    const work = card(site, project, { reflection: true, size: { w: 640, h: 400 } });
    const frame = work.querySelector('.frame'); const plaque = work.querySelector('.plaque');
    frame.classList.add('parallax'); frame.style.setProperty('--depth', '14px');
    plaque.classList.add('parallax'); plaque.style.setProperty('--depth', '4px');
    rooms.push(el('section', { class: 'room room-work', 'aria-label': `${site.t(T.room, { n: i + 1 })}: ${site.t(project.title)}` },
      el('div', { class: 'exhibit' }, frame),
      el('div', {},
        el('p', { class: 'room-no' }, site.t(T.room, { n: i + 1 }), ' · ', site.t('featured')),
        plaque)));
  });

  const galleryPage = site.pages.find(p => p.id === 'gallery');
  const others = site.projects.filter(p => !p.focus);
  rooms.push(el('section', { class: 'room room-corridor', 'aria-labelledby': 'corridor-h' },
    el('div', { class: 'parallax', style: '--depth: 5px' },
      el('p', { class: 'room-no' }, site.t(T.corridor)),
      el('h2', { id: 'corridor-h', style: 'font-size: clamp(2rem, 4vw, 3.4rem)' }, site.t('seeAll')),
      el('div', { class: 'thumbs', 'aria-hidden': 'true' }, others.slice(0, 7).map(p => el('div', { class: 'frame' }, el('div', { class: 'frame-mat' }, picture(site, p, { w: 300, h: 300 }))))),
      el('p', { class: 'about', style: 'font-style: italic; color: var(--ink-dim); margin-top: 1.5rem' }, site.t(T.doNotTouch)),
      galleryPage && el('a', { class: 'door', href: galleryPage.file }, site.t(galleryPage.label)),
      colophon(site, T.nightLight))));

  const extra = blocks(site, 'home');
  if (extra.length) rooms.push(el('section', { class: 'room room-blocks', 'aria-label': site.t(T.sideGallery) },
    el('p', { class: 'room-no' }, site.t(T.sideGallery)), ...extra));

  rooms.forEach((room, i) => { room.id = `room-${i + 1}`; });
  main.replaceChildren(...rooms);
  renderMap();

}

// ---- Room map (desktop) ----
let map;
function renderMap() {
  map?.remove();
  const rooms = [...main.children];
  map = el('ol', { class: 'map', 'aria-label': site.t(T.museum) }, rooms.map((room, i) =>
    el('li', {}, el('button', { type: 'button', 'aria-label': room.getAttribute('aria-label') ?? room.querySelector('h1,h2')?.textContent ?? String(i + 1), onclick: () => walkTo(i) }))));
  document.body.append(map);
  updateMap();
}
function updateMap() {
  if (!map) return;
  const i = Math.round(main.scrollLeft / main.clientWidth);
  map.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-current', String(j === i)));
  document.querySelector('.walls')?.style.setProperty('--sx', `${main.scrollLeft * 0.4}px`);
}

// ---- Walking ----
let target = 0, moving = false, idle = 0;
const maxScroll = () => main.scrollWidth - main.clientWidth;
function step() {
  const diff = target - main.scrollLeft;
  if (Math.abs(diff) < 0.5) { main.scrollLeft = target; moving = false; updateMap(); return; }
  main.scrollLeft += diff * 0.16;
  updateMap();
  requestAnimationFrame(step);
}
function walk(delta, snap = true) {
  target = Math.max(0, Math.min(maxScroll(), (moving ? target : main.scrollLeft) + delta));
  if (reducedMotion()) { main.scrollLeft = target; updateMap(); return; }
  if (!moving) { moving = true; requestAnimationFrame(step); }
  clearTimeout(idle);
  if (snap) idle = setTimeout(() => walk(Math.round(target / main.clientWidth) * main.clientWidth - target, false), 160);
}
function walkTo(i) { walk(i * main.clientWidth - (moving ? target : main.scrollLeft), false); }
const canScrollY = (node, dy) => {
  for (; node && node !== main; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight + 1 && getComputedStyle(node).overflowY !== 'visible') {
      if (dy > 0 ? node.scrollTop + node.clientHeight < node.scrollHeight - 1 : node.scrollTop > 0) return true;
    }
  }
  return false;
};
main.addEventListener('wheel', e => {
  if (!wide() || e.ctrlKey) return;
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // trackpad sideways: native
  if (canScrollY(e.target, e.deltaY)) return;           // a tall room scrolls itself first
  const at = main.scrollLeft, dir = Math.sign(e.deltaY);
  if ((dir < 0 && at <= 0) || (dir > 0 && at >= maxScroll() - 1)) return; // at an end: never trap the visitor
  e.preventDefault();
  const px = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * main.clientWidth : e.deltaY;
  walk(px * 1.4);
}, { passive: false });

let drag = null;
main.addEventListener('pointerdown', e => {
  if (!wide() || e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('a, button, input, select, textarea, iframe')) return;
  drag = { x: e.clientX, from: main.scrollLeft, moved: false };
  main.classList.add('dragging');
});
addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (Math.abs(dx) > 4) drag.moved = true;
  moving = false; clearTimeout(idle);
  main.scrollLeft = drag.from - dx; updateMap();
});
addEventListener('pointerup', () => { if (!drag) return; main.classList.remove('dragging'); if (drag.moved) walk(0); drag = null; });
main.addEventListener('click', e => { if (drag?.moved) e.preventDefault(); }, true);

addEventListener('keydown', e => {
  if (!wide() || e.target.closest?.('input, select, textarea') || e.altKey || e.metaKey || e.ctrlKey) return;
  const w = main.clientWidth;
  const move = { ArrowRight: w, ArrowLeft: -w, PageDown: w, PageUp: -w }[e.key];
  if (move) { e.preventDefault(); walkTo(Math.round((moving ? target : main.scrollLeft) / w) + Math.sign(move)); }
  else if (e.key === 'Home') { e.preventDefault(); walkTo(0); }
  else if (e.key === 'End') { e.preventDefault(); walkTo(main.children.length - 1); }
});
main.addEventListener('scroll', () => { if (!moving) updateMap(); }, { passive: true });
main.addEventListener('focusin', e => {
  if (!wide()) return;
  const room = e.target.closest('.room'); if (!room) return;
  walkTo([...main.children].indexOf(room));
});
document.documentElement.classList.add('hall-snap');
const plan = document.querySelector('.plan');
const measurePlan = () => document.documentElement.style.setProperty('--plan-h', `${plan.offsetHeight}px`);
new ResizeObserver(measurePlan).observe(plan);
measurePlan();
addEventListener('resize', () => { if (wide()) { target = Math.round(main.scrollLeft / main.clientWidth) * main.clientWidth; main.scrollLeft = target; } });

function jumpToHash() {
  const asked = /^#room-(d+)$/.exec(location.hash);
  if (!asked || !wide()) return;
  moving = false; clearTimeout(idle);
  main.scrollLeft = (Number(asked[1]) - 1) * main.clientWidth; updateMap()
}
addEventListener('hashchange', jumpToHash);
site.onLang(render);
if (document.readyState === 'complete') jumpToHash(); else addEventListener('load', () => requestAnimationFrame(jumpToHash));
setTimeout(jumpToHash, 60);
