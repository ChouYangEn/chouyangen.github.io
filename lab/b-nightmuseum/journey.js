// Journey: three framed route maps (education, experience, competitions). Each stop is a button; a small light walks the route.
// Clicking a stop enlarges the exhibit in a vitrine, with a small path beside it to move along the entries (buttons, ← →).
import { loadSite, el, linkAttrs, reducedMotion } from '../../core/site.js';
import { T, shell, blocks, colophon, wingHead, stopPoints, routeArt } from './museum.js';

const site = await loadSite();
const main = shell(site, 'journey');
main.className = 'wing';

const current = new Map();   // track id → index of the stop the light stands on (kept across language changes)
const routes = new Map();    // track id → { setCurrent }
let vitrine = null;          // the open enlarged exhibit { dialog, trackId, render }

const todo = () => el('span', { class: 'todo' }, site.t('todo'));

/** One framed route map. */
function route(group, order) {
  const { track, entries } = group;
  const pts = stopPoints(entries);
  const art = routeArt(group, pts, { w: 600, h: 360 });
  const mat = el('div', { class: 'frame-mat route-mat' }, art.svg);
  const stops = entries.map((entry, i) => {
    const [x, y] = pts[i];
    const empty = !entry.summary && !entry.details?.length;
    return el('button', {
      type: 'button', class: `stop${empty ? ' is-empty' : ''}${x < 0.2 ? ' at-start' : x > 0.8 ? ' at-end' : ''}`, style: `left:${(x * 100).toFixed(2)}%; top:${(y * 100).toFixed(2)}%`,
      'aria-label': `${site.t(T.stop, { n: i + 1 })}: ${site.t(entry.title)}. ${site.t(T.enlarge)}`,
      onclick: () => { setCurrent(i); openVitrine(group, i); },
    }, el('span', { class: 'stop-no' }, String(i + 1)), el('span', { class: 'stop-label' }, site.t(entry.title)));
  });
  mat.append(...stops);
  if (!entries.length) mat.append(el('p', { class: 'route-empty' }, site.t(T.noStops)));

  // the light walks along the path (length is measured once the svg is in the document)
  let lengths = null, anim = 0;
  const measure = () => {
    if (!art.path || !art.path.isConnected) return false;
    const total = art.path.getTotalLength();
    lengths = pts.map(([x, y]) => {
      let best = 0, bestD = Infinity;
      for (let s = 0; s <= total; s += 3) { const p = art.path.getPointAtLength(s); const d = Math.hypot(p.x - x * art.w, p.y - y * art.h); if (d < bestD) { bestD = d; best = s; } }
      return best;
    });
    return true;
  };
  let at = current.get(track.id) ?? 0;
  const place = s => { const p = art.path.getPointAtLength(s); art.walker.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`); };
  const setCurrent = (i, instant = false) => {
    if (!entries.length) return;
    i = Math.max(0, Math.min(entries.length - 1, i));
    current.set(track.id, i);
    stops.forEach((b, j) => { b.classList.toggle('is-lit', j <= i); b.setAttribute('aria-current', j === i ? 'true' : 'false'); });
    if (!lengths && !measure()) return;
    cancelAnimationFrame(anim);
    const from = lengths[at], to = lengths[i];
    at = i;
    if (instant || reducedMotion() || from === to) { place(to); return; }
    const t0 = performance.now(), dur = 380 + Math.abs(to - from) * 0.9;
    const tick = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); place(from + (to - from) * e); if (k < 1) anim = requestAnimationFrame(tick); };
    anim = requestAnimationFrame(tick);
  };
  routes.set(track.id, { setCurrent });
  requestAnimationFrame(() => setCurrent(at, true));

  return el('article', { class: 'route', id: `route-${track.id}`, 'aria-labelledby': `route-h-${track.id}` },
    el('div', { class: 'plaque route-plaque' },
      el('p', { class: 'room-no' }, site.t(T.room, { n: order + 1 })),
      el('h2', { class: 'plaque-title', id: `route-h-${track.id}` }, site.t(track.label)),
      el('p', { class: 'plaque-meta' }, site.t(T.stops, { n: entries.length }))),
    el('div', { class: 'frame route-frame' }, mat));
}

/** The enlarged exhibit: one stop big, with the small path beside it. */
function openVitrine(group, index) {
  const { track, entries } = group;
  const opener = document.activeElement;
  if (vitrine) { const old = vitrine; vitrine = null; old.dialog.close(); }
  const body = el('div', { class: 'vitrine-body' });
  const close = el('button', { type: 'button', class: 'app-dialog-close', onclick: () => dialog.close() }, site.t('close'));
  const dialog = el('dialog', { class: 'app-dialog vitrine', 'aria-label': site.t(track.label) },
    el('div', { class: 'app-dialog-bar' }, el('strong', { class: 'app-dialog-title' }, site.t(track.label)), close), body);
  let i = index;
  const go = (n, focusStop = true) => {
    i = Math.max(0, Math.min(entries.length - 1, n));
    routes.get(track.id)?.setCurrent(i);
    render();
    if (focusStop) body.querySelector('.path-stop[aria-current="true"]')?.focus({ preventScroll: true });
  };
  function render() {
    const entry = entries[i];
    const when = site.period(entry);
    const empty = !entry.summary && !entry.details?.length;
    body.replaceChildren(
      el('div', { class: 'frame vitrine-frame' }, el('div', { class: 'frame-mat vitrine-mat' },
        el('p', { class: 'room-no' }, site.t(track.label), ' · ', site.t(T.stop, { n: i + 1 })),
        el('h3', { class: 'vitrine-title' }, site.t(entry.title)),
        el('dl', { class: 'label vitrine-label' },
          el('div', { class: 'label-row' }, el('dt', {}, site.t(T.org)), el('dd', {}, entry.org ? site.t(entry.org) : todo())),
          el('div', { class: 'label-row' }, el('dt', {}, site.t(T.when)), el('dd', {}, when ?? todo())),
          el('div', { class: 'label-row' }, el('dt', {}, site.t(T.label)), el('dd', {}, entry.summary ? site.t(entry.summary) : el('span', { class: 'todo' }, site.t(T.awaiting)))),
          entry.details?.length ? el('div', { class: 'label-row' }, el('dt', {}, site.t(T.details)), el('dd', {}, el('ul', { class: 'vitrine-details' }, entry.details.map(d => el('li', {}, site.t(d)))))) : null,
          entry.link ? el('div', { class: 'label-row' }, el('dt', {}, site.t(T.link)), el('dd', {}, el('a', linkAttrs(site, entry.link), entry.link.replace(/^https?:\/\//, '')))) : null),
        el('p', { class: 'plaque-small' }, el('span', {}, site.t(empty || entry.placeholder ? T.acquisitionPending : T.thisWing))))),
      el('nav', { class: 'path', 'aria-label': site.t(track.label) },
        el('p', { class: 'room-no' }, site.t(T.stops, { n: entries.length })),
        el('ol', { class: 'path-list' }, entries.map((e, j) => el('li', {},
          el('button', { type: 'button', class: `path-stop${j <= i ? ' is-lit' : ''}`, 'aria-current': j === i ? 'true' : 'false', onclick: () => go(j) },
            el('span', { class: 'stop-no' }, String(j + 1)), el('span', { class: 'path-title' }, site.t(e.title)))))),
        el('p', { class: 'path-buttons' },
          el('button', { type: 'button', class: 'path-btn', disabled: i === 0, onclick: () => go(i - 1, false) }, '← ', site.t(T.prevStop)),
          el('button', { type: 'button', class: 'path-btn', disabled: i === entries.length - 1, onclick: () => go(i + 1, false) }, site.t(T.nextStop), ' →')),
        el('p', { class: 'path-hint' }, site.t(T.routeHint))));
  }
  dialog.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); go(i + 1, false); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); go(i - 1, false); }
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (vitrine?.dialog === dialog) vitrine = null;
    const back = document.querySelector(`#route-${track.id} .stop[aria-current="true"]`) ?? opener;
    if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
  });
  render();
  document.body.append(dialog);
  vitrine = { dialog, trackId: track.id, render };
  dialog.showModal();
  close.focus({ preventScroll: true });
}

site.onLang(() => {
  const page = site.page('journey');
  const open = vitrine; if (open) { open.dialog.close(); }
  main.replaceChildren(
    wingHead(site, { no: site.t(T.journeyTitle), title: site.t(page?.label ?? { zh: '經歷', en: 'Journey' }), text: site.t(T.journeyText) }),
    el('div', { class: 'routes' }, site.journeyGroups.map((group, i) => route(group, i))),
    ...blocks(site, 'journey'),
    colophon(site, T.guardHome));
  if (open) openVitrine(site.journeyGroups.find(g => g.track.id === open.trackId), current.get(open.trackId) ?? 0);
});

// A link into one route (journey.html#route-<track>): the routes are drawn after the data loads, so jump once they exist.
const jump = () => { const m = /^#route-[a-z0-9-]+$/.exec(location.hash); const node = m && document.querySelector(m[0]); if (node) node.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'instant' : 'smooth' }); };
jump();
addEventListener('hashchange', jump);

