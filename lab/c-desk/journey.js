// Journey: a real notebook. Entries are luggage tags clipped onto ruled pages; the pages are laid out by measuring, a spread
// (left + right) at a time on wide screens and one page at a time on phones. Turning a page is one CSS 3D rotation of one
// leaf; nothing runs while the book lies still. Previous/next buttons, arrow keys and a sideways swipe all turn pages.
import { loadSite, reducedMotion, linkAttrs } from '../../core/site.js';
import { renderHeader, renderFooter, copy, el, mountBlocks } from './desk.js';

const site = await loadSite();
const main = document.querySelector('main');
const ONE = matchMedia('(max-width: 860px)');   // one page at a time
const still = () => reducedMotion();
const GAP = 22;                                   // between items on a page (matches .leaf-flow gap)

let book, leftLeaf, rightLeaf, measureLeaf, counter, prevBtn, nextBtn;
let pages = [];        // pages[i] = array of items
let cur = 0;           // index of the left (or only) page
let flipping = false;
let pending = 0;       // a turn asked for while one is in progress

/* ---------- what goes in the book: a list of items, in reading order ---------- */
function items() {
  const list = [{ kind: 'about', build: () => el('div', { class: 'about' },
    el('p', { class: 'eyebrow dark' }, site.name),
    el('p', { class: 'hand' }, site.t(site.about))) }];
  for (const { track, entries } of site.journeyGroups) {
    if (!entries.length) continue;
    list.push({ kind: 'track', build: () => el('p', { class: 'eyebrow dark track-head' }, site.t(track.label)) });
    entries.forEach((entry, i) => list.push({ kind: 'entry', build: () => tag(entry, i) }));
  }
  list.forEach((it, i) => { it.idx = i; });
  return list;
}
function tag(entry, i) {
  const todo = () => el('span', { class: 'stamp todo' }, site.t('todo'));
  return el('article', { class: 'luggage', style: `--tilt:${(i % 2 ? 1 : -1) * (.8 + (i % 3) * .4)}deg` },
    el('span', { class: 'hole', 'aria-hidden': 'true' }),
    el('span', { class: 'string', 'aria-hidden': 'true' }),
    el('h2', {}, site.t(entry.title)),
    entry.org && el('p', { class: 'org' }, site.t(entry.org)),
    el('p', { class: 'period' }, el('span', { class: 'k' }, site.t(copy.period)), ' ', site.period(entry) ?? todo()),
    entry.summary ? el('p', {}, site.t(entry.summary)) : el('p', { class: 'blank' }, todo()),
    entry.details?.length ? el('ul', { class: 'details' }, entry.details.map(d => el('li', {}, site.t(d)))) : null,
    entry.link && el('p', { class: 'more' }, el('a', linkAttrs(site, entry.link), site.t(copy.more))));
}

/* ---------- pagination: measure every item at the page's real width, then fill pages top to bottom ---------- */
function paginate() {
  const list = items();
  measureLeaf.replaceChildren(...list.map(it => el('div', { class: 'm' }, it.build())));
  const cs = getComputedStyle(measureLeaf);
  const room = measureLeaf.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const heights = [...measureLeaf.children].map(n => n.offsetHeight);
  measureLeaf.replaceChildren();
  pages = [[]]; let used = 0;
  list.forEach((it, i) => {
    const h = heights[i], withNext = it.kind === 'track' && i + 1 < list.length ? heights[i + 1] + GAP : 0;   // a heading stays with its first entry
    const need = (used ? GAP : 0) + h + withNext;
    if (used && used + need > room) { pages.push([]); used = 0; }
    pages[pages.length - 1].push(it); used += (used ? GAP : 0) + h;
  });
  if (!ONE.matches && pages.length % 2) pages.push([]);   // a spread always has two leaves
}
function leaf(i, side) {
  const page = pages[i] ?? [];
  return el('section', { class: `leaf ${side} ruled`, 'aria-label': `${site.t(copy.page)} ${i + 1} / ${pages.length}` },
    el('div', { class: 'leaf-flow' }, page.length ? page.map(it => it.build()) : el('p', { class: 'blank-page' }, site.t(copy.blankPage))),
    el('span', { class: 'pageno', 'aria-hidden': 'true' }, String(i + 1)));
}
const per = () => ONE.matches ? 1 : 2;
const lastStart = () => Math.max(0, Math.ceil(pages.length / per()) - 1) * per();

/* ---------- showing a spread, with or without the turn ---------- */
function show(i) {
  cur = Math.min(Math.max(0, i), lastStart());
  leftLeaf.replaceWith(leftLeaf = leaf(cur, 'left'));
  if (ONE.matches) rightLeaf.hidden = true;
  else { rightLeaf.replaceWith(rightLeaf = leaf(cur + 1, 'right')); rightLeaf.hidden = false; }
  const to = Math.min(cur + per(), pages.length);
  counter.textContent = to === cur + 1 ? `${cur + 1} / ${pages.length}` : `${cur + 1}–${to} / ${pages.length}`;
  prevBtn.disabled = cur === 0; nextBtn.disabled = cur >= lastStart();
  book.classList.toggle('one', ONE.matches);
}
function turn(dir) {
  const target = cur + dir * per();
  if (target < 0 || target > lastStart()) return;
  if (flipping) { pending = dir; return; }
  if (still()) { show(target); return; }
  flipping = true;
  const flip = el('div', { class: `flip ${dir > 0 ? 'fwd' : 'rev'}`, 'aria-hidden': 'true' });
  const front = el('div', { class: 'face front' }), back = el('div', { class: 'face back' });
  flip.append(front, back);
  const old = cur;
  if (ONE.matches) {
    // one page: forward, the old leaf lifts away until it is edge-on; back, the previous leaf comes down from edge-on
    if (dir > 0) { front.append(leaf(old, 'left')); show(target); }
    else { front.append(leaf(target, 'left')); flip.classList.add('from-edge'); }
  } else if (dir > 0) {
    // forward: the right leaf turns over; its back is the next left page. The new right page is already underneath.
    front.append(leaf(old + 1, 'right')); back.append(leaf(target, 'left'));
    rightLeaf.replaceWith(rightLeaf = leaf(target + 1, 'right'));
  } else {
    // back: the left leaf turns over; its back is the previous right page. The new left page is already underneath.
    front.append(leaf(old, 'left')); back.append(leaf(target + 1, 'right'));
    leftLeaf.replaceWith(leftLeaf = leaf(target, 'left'));
  }
  book.append(flip);
  const done = () => {
    if (!flip.isConnected) return;
    flip.remove(); flipping = false;
    show(target);
    if (pending) { const d = pending; pending = 0; turn(d); }
  };
  flip.addEventListener('transitionend', e => { if (e.target === flip && e.propertyName === 'transform') done(); });   // not the shadow's fade
  setTimeout(done, 1000);   // never stuck if the transition is interrupted
  requestAnimationFrame(() => requestAnimationFrame(() => flip.classList.add('go')));
}

/* ---------- the page ---------- */
site.onLang(() => {
  renderHeader(site); renderFooter(site);
  const page = site.page('journey');
  const keep = cur;
  main.replaceChildren(
    el('div', { class: 'page-head' },
      el('div', {}, el('p', { class: 'eyebrow' }, site.t(copy.notebook)), el('h1', {}, site.t(page.label))),
      el('p', {}, site.t(copy.journeyLead))),
    book = el('div', { class: 'book', role: 'group', 'aria-roledescription': site.t(copy.bookRole), 'aria-label': site.t(page.label) },
      leftLeaf = el('section', { class: 'leaf left' }),
      el('div', { class: 'spine', 'aria-hidden': 'true' }, Array.from({ length: 14 }, () => el('span'))),
      rightLeaf = el('section', { class: 'leaf right' }),
      measureLeaf = el('div', { class: 'leaf measure', 'aria-hidden': 'true' })),
    el('div', { class: 'book-nav' },
      prevBtn = el('button', { type: 'button', class: 'btn ghost prev', onclick: () => turn(-1) }, '‹ ', site.t(copy.prevPage)),
      counter = el('span', { class: 'counter', role: 'status', 'aria-live': 'polite' }),
      nextBtn = el('button', { type: 'button', class: 'btn ghost next', onclick: () => turn(1) }, site.t(copy.nextPage), ' ›'),
      el('span', { class: 'turn-hint' }, site.t(ONE.matches ? copy.swipeHint : copy.keysHint))));
  mountBlocks(site, 'journey', main);
  paginate();
  show(keep - keep % per());
  // a sideways swipe or drag turns the page (vertical swipes still scroll)
  let start = null;
  book.addEventListener('pointerdown', e => { if (!e.button) start = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  book.addEventListener('pointerup', e => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y; start = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
  });
  book.addEventListener('pointercancel', () => { start = null; });
});

addEventListener('keydown', e => {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if (document.querySelector('dialog[open]') || /^(input|textarea|select)$/i.test(e.target.tagName)) return;
  const dir = { ArrowLeft: -1, ArrowRight: 1, PageUp: -1, PageDown: 1 }[e.key];
  if (!dir) return;
  e.preventDefault(); turn(dir);
});
let resizeTimer = 0, lastW = innerWidth, lastH = innerHeight;
addEventListener('resize', () => {
  if (innerWidth === lastW && innerHeight === lastH) return;   // phones fire resize while scrolling (the address bar); only a real change re-flows
  lastW = innerWidth; lastH = innerHeight;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!book) return;
    const first = pages[cur]?.[0]?.idx ?? 0;
    paginate();
    const i = Math.max(0, pages.findIndex(p => p.some(it => it.idx === first)));
    show(i - i % per());
  }, 150);
});
