import { loadSite } from '../../core/site.js';
import { copy, el, mountScene, mountChrome, blocksFor, svgTitle } from './dusk.js';

const site = await loadSite();
mountScene(site, { progress: .3, walker: .3 });
mountChrome(site, { hourLabel: 'evening' }).setClock(.3);
const main = document.getElementById('main');
const page = site.page('journey');

function trailMap(t) {
  const n = site.journey.length;
  const pts = site.journey.map((_, i) => { const f = (i + 1) / (n + 1); return [60 + f * 400, 420 - f * 320 + Math.sin(f * 6) * 40]; });
  const path = ['M30 440', ...pts.map(([x, y]) => `L${x} ${y}`), 'L500 60'].join(' ');
  const svg = el('svg', { viewBox: '0 0 520 480', role: 'img', focusable: 'false' });
  svg.append(svgTitle(`${t(copy.mapStart)} → ${t(copy.mapEnd)}`));
  svg.innerHTML += `<defs><linearGradient id="tm" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#cf7540"/><stop offset=".5" stop-color="#3e3658"/><stop offset="1" stop-color="#e8ad50"/></linearGradient></defs>
    <rect width="520" height="480" rx="18" fill="rgba(8,9,18,.78)" stroke="rgba(244,234,217,.12)"/>
    ${[0, 1, 2, 3].map(i => `<path d="M0 ${180 + i * 80} Q130 ${140 + i * 80} 260 ${180 + i * 80} T520 ${180 + i * 80}" fill="none" stroke="rgba(244,234,217,.06)" stroke-width="1"/>`).join('')}
    <path d="${path}" fill="none" stroke="url(#tm)" stroke-width="2.5" stroke-dasharray="6 7" stroke-linecap="round"/>
    <circle cx="30" cy="440" r="6" fill="#cf7540"/><circle cx="500" cy="60" r="6" fill="#e8ad50"/>`;
  pts.forEach(([x, y], i) => {
    const todo = !site.period(site.journey[i]) && !site.journey[i].summary;
    const g = el('g', {});
    g.innerHTML = `<circle cx="${x}" cy="${y}" r="14" fill="rgba(8,9,18,.9)" stroke="${todo ? '#9b8f7b' : '#f2b65a'}" stroke-width="1.5" ${todo ? 'stroke-dasharray="3 3"' : ''}/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="13">${i + 1}</text>`;
    const label = el('text', { x: x + 22, y: y + 5 }, t(site.journey[i].title)); g.append(label); svg.append(g);
  });
  svg.append(el('text', { x: 44, y: 462 }, t(copy.mapStart)), el('text', { x: 500, y: 42, 'text-anchor': 'end' }, t(copy.mapEnd)));
  return svg;
}

site.onLang(() => {
  const t = (k, v) => site.t(k, v);
  main.replaceChildren(
    el('section', { class: 'page-head' }, el('div', { class: 'wrap' },
      el('p', { class: 'overline' }, `${t(copy.hour.evening)} · ${t(copy.theme)}`),
      el('h1', { class: 'display' }, t(page.label)), el('p', { class: 'lede' }, t(copy.journeyLede)))),
    el('div', { class: 'ground' }, el('div', { class: 'wrap trail' },
      el('div', { class: 'trail-map' }, trailMap(t)),
      // 依 tracks 分組（學歷、經歷、比賽），每組前面一行組名；編號接續地圖上的號碼。沒標上的照舊是虛線。
      el('ol', { class: 'waypoints' }, site.journeyGroups.filter(g => g.entries.length).flatMap(({ track, entries }) => [
        el('li', { class: 'waypoint-track' }, el('p', { class: 'overline' }, t(track.label))),
        ...entries.map(j => {
          const when = site.period(j), n = site.journey.indexOf(j) + 1;
          return el('li', { class: `waypoint${when || j.summary ? '' : ' todo'}` },
            el('span', { class: 'mark', 'aria-hidden': 'true' }, String(n)),
            el('div', { class: 'panel' },
              el('h3', {}, t(j.title)),
              el('p', { class: `period${when ? '' : ' todo'}` }, when ?? t('todo')),
              el('p', { class: `text${j.summary ? '' : ' todo'}` }, j.summary ? t(j.summary) : t(copy.unmarked))));
        })]))),
      blocksFor(site, page)));
});
