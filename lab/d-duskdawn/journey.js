import { loadSite } from '../../core/site.js';
import { copy, el, linkAttrs, mountScene, mountChrome, blocksFor, reducedMotion, WALKER } from './dusk.js';

const site = await loadSite();
mountScene(site, { progress: .3, walker: .3 });
mountChrome(site, { hourLabel: 'evening' }).setClock(.3);
const main = document.getElementById('main');
const page = site.page('journey');
const SVG = 'http://www.w3.org/2000/svg';
const MW = 560, MH = 640;   // map size (viewBox units)

const isTodo = j => !site.period(j) && !j.summary;
const stopName = (j, n) => { const when = site.period(j); return `${site.t(copy.stop, { n })} · ${site.t(j.title)}${when ? ` · ${when}` : ''}`; };

/**
 * The trail map. One band per track (education at the bottom, the latest track at the top), the path snakes
 * through them from the dusk corner to the dawn corner. Stops carry only their number so nine of them fit;
 * the name and details show in a card when you point at a stop. The walker stands at the stop you are reading.
 */
function trailMap(t, groups) {
  const t0 = 30, bands = groups.length, bandH = (MH - 150) / bands;
  const stops = [];   // { j, n, x, y, dir }
  let ordinal = 0;
  const rows = groups.map(({ track, entries }, k) => {
    const dir = k % 2 ? -1 : 1;
    const yc = MH - 95 - k * bandH - bandH * .42;
    const left = 100, right = MW - 100, span = right - left;
    const pts = entries.map((j, i) => {
      const f = (i + .5) / entries.length;
      const x = dir > 0 ? left + f * span : right - f * span;
      const y = yc + Math.sin(f * Math.PI * 2 + k) * 14;
      const stop = { j, n: ++ordinal, x, y, dir, track };
      stops.push(stop); return stop;
    });
    return { track, pts, dir, yc, k };
  });
  // the path: start marker → every stop in order, turning at the side between bands → end marker
  const start = [t0, MH - 46], lastDir = rows[rows.length - 1]?.dir ?? 1;
  const end = [lastDir > 0 ? MW - t0 : t0, 48];
  let d = `M${start[0]} ${start[1]}`;
  rows.forEach((row, k) => {
    row.pts.forEach(p => { d += ` L${p.x.toFixed(1)} ${p.y.toFixed(1)}`; });
    const next = rows[k + 1];
    if (next) { const sx = row.dir > 0 ? MW - 44 : 44, p = row.pts[row.pts.length - 1], q = next.pts[0]; d += ` Q${sx} ${p.y.toFixed(1)} ${sx} ${((p.y + q.y) / 2).toFixed(1)} Q${sx} ${q.y.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`; }
  });
  d += ` L${end[0]} ${end[1]}`;

  const svg = el('svg', { viewBox: `0 0 ${MW} ${MH}`, role: 'group', 'aria-label': t(copy.mapLabel), focusable: 'false' });
  svg.innerHTML = `<defs><linearGradient id="tm" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#cf7540"/><stop offset=".5" stop-color="#3e3658"/><stop offset="1" stop-color="#e8ad50"/></linearGradient>
      <radialGradient id="tmglow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset=".5" stop-color="#f2a94a" stop-opacity=".16"/><stop offset="1" stop-color="#f2a94a" stop-opacity="0"/></radialGradient></defs>
    <rect width="${MW}" height="${MH}" rx="18" fill="rgba(8,9,18,.78)" stroke="rgba(244,234,217,.12)"/>
    ${rows.map(r => `<rect class="track-band" x="14" y="${(r.yc - bandH * .46).toFixed(0)}" width="${MW - 28}" height="${(bandH * .92).toFixed(0)}" rx="12"/>
      <path d="M14 ${(r.yc + bandH * .3).toFixed(0)} Q${MW / 4} ${(r.yc + bandH * .3 - 26).toFixed(0)} ${MW / 2} ${(r.yc + bandH * .3).toFixed(0)} T${MW - 14} ${(r.yc + bandH * .3).toFixed(0)}" fill="none" stroke="rgba(244,234,217,.07)" stroke-width="1"/>`).join('')}
    <path class="trail-path" d="${d}" fill="none" stroke="url(#tm)" stroke-width="2.5" stroke-dasharray="6 7" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${start[0]}" cy="${start[1]}" r="6" fill="#cf7540"/><circle cx="${end[0]}" cy="${end[1]}" r="6" fill="#e8ad50"/>`;
  rows.forEach(r => svg.append(el('text', { class: 'track-label', x: r.dir > 0 ? 28 : MW - 28, y: r.yc - bandH * .46 + 20, 'text-anchor': r.dir > 0 ? 'start' : 'end' }, t(r.track.label))));
  svg.append(el('text', { x: t0 + 14, y: MH - 20 }, t(copy.mapStart)), el('text', { x: end[0] + (lastDir > 0 ? -14 : 14), y: 28, 'text-anchor': lastDir > 0 ? 'end' : 'start' }, t(copy.mapEnd)));

  // the stops: SVG links (focusable), number only
  const nodes = stops.map(s => {
    const a = document.createElementNS(SVG, 'a');
    a.setAttribute('href', `#j-${s.j.id}`); a.setAttribute('class', `wp${isTodo(s.j) ? ' todo' : ''}`); a.setAttribute('aria-label', stopName(s.j, s.n));
    a.dataset.i = s.n - 1;
    a.innerHTML = `<circle class="wp-glow" cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="34" fill="url(#tmglow)"/>
      <g class="wp-scale"><circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="22" fill="transparent"/><circle class="wp-ring" cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="14"/>
      <path class="wp-flag" d="M${(s.x + 9).toFixed(1)} ${(s.y - 11).toFixed(1)} l0 -14 l9 4 l-9 4" />
      <text x="${s.x.toFixed(1)}" y="${(s.y + 5).toFixed(1)}" text-anchor="middle" font-size="13">${s.n}</text></g>`;
    svg.append(a); return a;
  });
  // the walker on the map
  const walker = document.createElementNS(SVG, 'g');
  walker.setAttribute('class', 'map-walker'); walker.setAttribute('aria-hidden', 'true');
  walker.innerHTML = `<circle class="lantern-light" cx="17" cy="-14" r="46" fill="url(#tmglow)"/><g class="figure">${WALKER}</g>`;
  svg.append(walker);
  return { svg, stops, nodes, walker, path: svg.querySelector('.trail-path') };
}

/** The detail card for one stop. */
function detailCard(t, s) {
  const j = s.j, when = site.period(j);
  return [
    el('p', { class: 'overline' }, `${t(copy.stop, { n: s.n })} · ${t(s.track.label)}`),
    el('h3', {}, t(j.title)),
    el('p', { class: `period${when ? '' : ' todo'}` }, [when ?? t('todo'), j.org && ' · ', j.org && t(j.org)]),
    el('p', { class: `text${j.summary ? '' : ' todo'}` }, j.summary ? t(j.summary) : t(copy.unmarked)),
    j.details?.length ? el('ul', { class: 'details' }, j.details.slice(0, 4).map(x => el('li', {}, t(x)))) : null,
    j.link && el('p', { class: 'more' }, el('a', linkAttrs(site, j.link), t(copy.link))),
  ];
}

let stopScroll = null;
site.onLang(() => {
  const t = (k, v) => site.t(k, v);
  stopScroll?.();
  const groups = site.journeyGroups.filter(g => g.entries.length);
  const map = trailMap(t, groups);
  const detail = el('div', { class: 'wp-detail', 'aria-hidden': 'true' });
  const mapBox = el('div', { class: 'trail-map' }, el('div', { class: 'map-frame' }, map.svg, detail), el('p', { class: 'map-note' }, t(copy.mapLabel)));
  const live = el('p', { class: 'sr-only', 'aria-live': 'polite' });
  const items = [];   // list entries, in walking order

  main.replaceChildren(
    el('section', { class: 'page-head' }, el('div', { class: 'wrap' },
      el('p', { class: 'overline' }, `${t(copy.hour.evening)} · ${t(copy.theme)}`),
      el('h1', { class: 'display' }, t(page.label)), el('p', { class: 'lede' }, t(copy.journeyLede)))),
    el('div', { class: 'ground' }, el('div', { class: 'wrap trail' },
      mapBox,
      // the entries, grouped by track; the numbers follow the map
      el('ol', { class: 'waypoints' }, groups.flatMap(({ track, entries }) => [
        el('li', { class: 'waypoint-track' }, el('p', { class: 'overline' }, t(track.label))),
        ...entries.map(j => {
          const when = site.period(j), s = map.stops.find(x => x.j === j);
          const li = el('li', { class: `waypoint${isTodo(j) ? ' todo' : ''}`, id: `j-${j.id}`, tabindex: '-1' },
            el('span', { class: 'mark', 'aria-hidden': 'true' }, String(s.n)),
            el('div', { class: 'panel' },
              el('h3', {}, t(j.title)),
              el('p', { class: `period${when ? '' : ' todo'}` }, [when ?? t('todo'), j.org && ' · ', j.org && t(j.org)]),
              el('p', { class: `text${j.summary ? '' : ' todo'}` }, j.summary ? t(j.summary) : t(copy.unmarked)),
              j.details?.length ? el('ul', { class: 'details' }, j.details.map(x => el('li', {}, t(x)))) : null,
              j.link && el('p', { class: 'more' }, el('a', linkAttrs(site, j.link), t(copy.link)))));
          items.push(li); return li;
        })]),
      live)),
      blocksFor(site, page)));

  // ---- the walker: where each stop sits along the path, and walking between them ----
  const path = map.path, total = path.getTotalLength();
  const samples = Array.from({ length: 600 }, (_, i) => { const p = path.getPointAtLength(total * i / 599); return [p.x, p.y, total * i / 599]; });
  const lengthAt = s => samples.reduce((best, c) => (c[0] - s.x) ** 2 + (c[1] - s.y) ** 2 < (best[0] - s.x) ** 2 + (best[1] - s.y) ** 2 ? c : best)[2];
  const stopLen = map.stops.map(lengthAt);
  let here = -1, at = 0, raf = 0, litCount = -1;
  const figure = map.walker.querySelector('.figure');
  const place = len => {
    const p = path.getPointAtLength(len), ahead = path.getPointAtLength(Math.min(total, len + 2));
    map.walker.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - 4).toFixed(1)}px) scale(.85)`;   // CSS transform: paint only, no SVG re-layout per frame
    figure.classList.toggle('flip', ahead.x < p.x - .05);
    // stops light up as the walker passes them (classes only change when a stop is passed, not every frame)
    const count = stopLen.filter(l => l <= len + 1).length;
    if (count === litCount) return;
    litCount = count;
    map.nodes.forEach((a, i) => a.classList.toggle('lit', i < count));
    items.forEach((li, i) => li.classList.toggle('lit', i < count));
  };
  const walkTo = i => {
    cancelAnimationFrame(raf);
    const target = stopLen[i], from = at;
    if (reducedMotion() || Math.abs(target - from) < 1) { at = target; place(at); return; }
    const t0 = performance.now(), dur = Math.min(1100, 350 + Math.abs(target - from) * 2.2);
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      at = from + (target - from) * e; place(at);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  const setHere = i => {
    if (i === here) return;
    here = i;
    map.nodes.forEach((a, k) => a.classList.toggle('here', k === i));
    items.forEach((li, k) => li.classList.toggle('is-here', k === i));
    live.textContent = t(copy.reached, { n: i + 1, title: t(map.stops[i].j.title) });
    walkTo(i);
  };
  // the entry nearest the reading line is the one the walker stands at; at the very bottom it is the last one
  const LINE = .38, anchor = r => r.top + Math.min(r.height, 220) / 2;
  let queued = false, pinnedUntil = 0;
  const pick = () => {
    queued = false;
    if (!items.length || performance.now() < pinnedUntil) return;   // a clicked stop stays chosen while the page scrolls to it
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) return setHere(items.length - 1);
    const line = innerHeight * LINE;
    let best = 0, dist = Infinity;
    items.forEach((li, i) => { const d = Math.abs(anchor(li.getBoundingClientRect()) - line); if (d < dist) { dist = d; best = i; } });
    setHere(best);
  };
  /** Clicking a stop: choose it and bring its entry onto the reading line. */
  const goTo = i => {
    pinnedUntil = performance.now() + 1200;
    setHere(i);
    const top = scrollY + anchor(items[i].getBoundingClientRect()) - innerHeight * LINE;
    scrollTo({ top: Math.max(0, top), behavior: reducedMotion() ? 'instant' : 'smooth' });
    items[i].focus({ preventScroll: true });
  };
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(pick); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  stopScroll = () => { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  at = stopLen[0]; place(at); pick();

  // ---- pointing at a stop enlarges it and shows its details; clicking walks there ----
  // On a phone (no hover, map above the list) the first tap shows the card under the map and moves the walker;
  // the card's button, or a second tap on the same stop, walks to the entry. A tap outside the map closes the card.
  const phone = () => matchMedia('(max-width: 760px)').matches;
  let open = null;
  const show = i => {
    const s = map.stops[i], fx = s.x / MW, fy = s.y / MH;
    detail.replaceChildren(...detailCard(t, s).filter(Boolean),
      el('button', { class: 'btn walk', type: 'button', onclick: () => goTo(i) }, t(copy.walkThere)));
    // beside the stop, on whichever side has room: right of stops on the left half, above stops in the lower half
    detail.style.left = `${fx * 100}%`; detail.style.top = `${fy * 100}%`;
    detail.style.setProperty('--dx', fx < .5 ? '28px' : 'calc(-100% - 28px)');
    detail.style.setProperty('--dy', fy > .45 ? 'calc(-100% + 18px)' : '-18px');
    detail.classList.add('show');
    map.nodes.forEach((a, k) => a.classList.toggle('open', k === i));
    open = i;
  };
  const hide = () => { detail.classList.remove('show'); map.nodes.forEach(a => a.classList.remove('open')); open = null; };
  map.nodes.forEach((a, i) => {
    a.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') show(i); });
    // on a phone a tap focuses the stop before the click; the click decides there, so focus only opens the card on larger screens
    a.addEventListener('focus', () => { if (!phone()) show(i); });
    a.addEventListener('blur', () => { if (!phone()) hide(); });
    a.addEventListener('click', event => {
      event.preventDefault();
      if (phone() && open !== i) {
        show(i); pinnedUntil = performance.now() + 1500; setHere(i);
        detail.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'instant' : 'smooth' });   // the card sits under the map; bring it in if it is below the fold
        return;
      }
      goTo(i);
    });
  });
  map.svg.addEventListener('pointerleave', event => { if (event.pointerType === 'touch' || document.activeElement?.classList?.contains('wp')) return; hide(); });
  map.svg.addEventListener('keydown', event => { if (event.key === 'Escape' && open !== null) { hide(); event.target.blur?.(); } });
  const outside = event => { if (open !== null && !mapBox.contains(event.target)) hide(); };
  document.addEventListener('pointerdown', outside);
  const prevStop = stopScroll;
  stopScroll = () => { prevStop(); document.removeEventListener('pointerdown', outside); };
});
