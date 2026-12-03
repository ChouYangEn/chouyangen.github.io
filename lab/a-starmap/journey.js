// 經歷頁：一條時間的河，三道水流（學歷、經歷、比賽）從左邊的源頭流到右邊的此刻；每筆經歷是河上的一站，點了打開細節
// （寬螢幕在河的右邊、跟著捲；窄螢幕是底部抽屜），河始終留在畫面上。
// 寬螢幕橫著流，窄螢幕（≤760px）改成直著流。河床是一張依比例拉伸的 SVG，站是真正的按鈕（鍵盤可用）。
import { loadSite, el, linkAttrs } from '../../core/site.js';
import { copy, shell, mountBlocks, roman } from './theme.js';

const site = await loadSite();
shell(site, 'journey');
const river = document.getElementById('river'), detail = document.getElementById('river-detail'), body = document.getElementById('journey-body');
const narrowQuery = matchMedia('(max-width: 760px)'), wideQuery = matchMedia('(min-width: 1000px)');
const LANE = [0.2, 0.5, 0.8];          // 三道水流的中心（佔河寬的比例）
const WAVE = 0.035;                    // 水流起伏（佔河寬的比例）
const wave = (f, lane) => Math.sin(f * Math.PI * 2.2 + lane * 1.9) * WAVE;

/** 一道水流裡的順序（過去 → 現在）：site.journey 是有時間的新的在前、沒時間的照原順序在後，所以有時間的反過來、沒時間的照舊。 */
const flow = entries => { const timed = entries.filter(e => e.from || e.to), free = entries.filter(e => !e.from && !e.to); return [...timed.reverse(), ...free]; };

/** 每筆經歷沿河的位置 0..1：有時間的照時間，沒有的在自己那道水流上平均分配；同一道裡太近就推開。 */
function positions(groups) {
  const year = s => (s === 'now' ? new Date().getFullYear() + 0.5 : s ? Number(String(s).slice(0, 4)) + (Number(String(s).slice(5, 7)) || 6) / 12 : null);
  const mid = e => { const a = year(e.from), b = year(e.to) ?? a; return a == null ? null : (a + b) / 2; };
  const timed = groups.flatMap(g => g.entries).map(mid).filter(v => v != null);
  const lo = Math.min(...timed), hi = Math.max(...timed), span = hi - lo || 1;
  const out = new Map();
  for (const g of groups) {
    const list = flow(g.entries), free = list.filter(e => mid(e) == null);
    list.forEach(e => {
      const m = mid(e);
      out.set(e.id, m != null ? 0.1 + 0.8 * (m - lo) / span : 0.12 + 0.76 * (free.indexOf(e) + 0.5) / free.length);
    });
    const sorted = list.map(e => ({ e, f: out.get(e.id) })).sort((a, b) => a.f - b.f);
    for (let i = 1; i < sorted.length; i++) if (sorted[i].f - sorted[i - 1].f < 0.1) sorted[i].f = sorted[i - 1].f + 0.1;
    const over = sorted.length ? sorted[sorted.length - 1].f - 0.92 : 0;
    for (const s of sorted) out.set(s.e.id, over > 0 ? s.f - over : s.f);
  }
  return out;
}

/** 河床：三道水流的帶子，從源頭窄、到此刻寬。畫在 0..1000 × 0..1000 的框裡，再由 CSS 拉成河的形狀。 */
function bed(vertical) {
  const svg = el('svg', { class: 'river-bed', viewBox: '0 0 1000 1000', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const pt = (f, across) => (vertical ? `${(across * 1000).toFixed(1)},${(f * 1000).toFixed(1)}` : `${(f * 1000).toFixed(1)},${(across * 1000).toFixed(1)}`);
  LANE.forEach((centre, lane) => {
    const up = [], down = [];
    for (let i = 0; i <= 40; i++) {
      const f = i / 40, half = (0.035 + 0.045 * f) / 2, c = centre + wave(f, lane);
      up.push(pt(f, c - half)); down.unshift(pt(f, c + half));
    }
    svg.append(el('polygon', { class: 'lane-band', 'data-lane': lane, points: [...up, ...down].join(' ') }));
    const mid = [];
    for (let i = 0; i <= 40; i++) { const f = i / 40; mid.push(pt(f, centre + wave(f, lane))); }
    svg.append(el('polyline', { class: 'lane-current', 'data-lane': lane, points: mid.join(' ') }));
  });
  return svg;
}

let active = null, stops = [];
function closeDetail(refocus = true) {
  const was = active; active = null;
  detail.hidden = true;
  for (const s of stops) s.node.setAttribute('aria-expanded', 'false');
  river.classList.remove('has-open');
  body.classList.remove('has-open');
  if (refocus) was?.node.focus({ preventScroll: true });
}
function openDetail(stop) {
  active = stop;
  const { entry, track, lane } = stop;
  const when = site.period(entry), org = entry.org && site.t(entry.org), text = entry.summary && site.t(entry.summary);
  const todo = () => el('span', { class: 'todo-slot' }, site.t('todo'), el('small', {}, site.t(copy.notFixed)));
  const siblings = stops.filter(s => s.lane === lane), at = siblings.indexOf(stop);
  const nav = (dir, label) => {
    const target = siblings[at + dir];
    return el('button', { type: 'button', class: 'btn ghost', disabled: !target, onclick: () => target && openDetail(target) }, label);
  };
  detail.replaceChildren(...[
    el('p', { class: 'kicker' }, `${site.t(track.label)} · ${roman(at + 1)} / ${roman(siblings.length)}`),
    el('h2', { id: 'river-detail-title', tabindex: '-1' }, site.t(entry.title)),
    el('p', { class: 'period' }, when || org ? [org, when].filter(Boolean).join(' · ') : todo()),
    el('div', { class: 'text' }, text || entry.details?.length
      ? [text && el('p', {}, text), entry.details?.length ? el('ul', {}, entry.details.map(d => el('li', {}, site.t(d)))) : null]
      : el('div', { class: 'ruled', role: 'img', 'aria-label': site.t('todo') }, el('span'), el('span'), el('span'))),
    entry.link ? el('p', { class: 'panel-actions' }, el('a', { class: 'btn', ...linkAttrs(site, entry.link) }, site.t(copy.link))) : null,
    el('p', { class: 'detail-nav' }, nav(-1, site.t(copy.prevStop)), nav(1, site.t(copy.nextStop)),
      el('button', { type: 'button', class: 'detail-close', onclick: () => closeDetail() }, site.t('close'))),
  ].filter(Boolean));
  detail.hidden = false;
  river.classList.add('has-open');
  for (const s of stops) s.node.setAttribute('aria-expanded', String(s === stop));
  body.classList.add('has-open');
  requestAnimationFrame(() => {
    detail.querySelector('h2').focus({ preventScroll: true });
    // 寬螢幕細節在右邊跟著捲，不動頁面；窄螢幕細節是底部抽屜，把那一站捲到畫面上方四分之一處，河還看得到。
    if (!wideQuery.matches) { const r = stop.node.getBoundingClientRect(); scrollBy({ top: r.top - innerHeight * 0.22, behavior: 'smooth' }); }
  });
}

function drawRiver() {
  const vertical = narrowQuery.matches;
  const groups = site.journeyGroups;
  const pos = positions(groups);
  const lanes = el('div', { class: 'lanes' });
  stops = [];
  groups.forEach(({ track, entries }, lane) => {
    const centre = LANE[lane % LANE.length] ?? 0.5;
    lanes.append(el('span', { class: 'lane-label', 'data-lane': lane, style: vertical ? `left:${centre * 100}%` : `top:${centre * 100}%` }, site.t(track.label)));
    flow(entries).forEach((entry, i) => {
      const f = pos.get(entry.id), across = centre + wave(f, lane);
      const when = site.period(entry);
      const stop = { entry, track, lane };
      const style = vertical ? `top:${(f * 100).toFixed(2)}%;left:${(across * 100).toFixed(2)}%` : `left:${(f * 100).toFixed(2)}%;top:${(across * 100).toFixed(2)}%`;
      stop.node = el('button', {
        type: 'button', class: 'stop' + (entry.placeholder || !when ? ' is-todo' : '') + (i % 2 ? ' is-flip' : ''), 'data-lane': lane, style: style + `;--i:${stops.length}`,
        'aria-expanded': 'false', 'aria-controls': 'river-detail',
        onclick: () => (active === stop ? closeDetail() : openDetail(stop)),
      },
        el('span', { class: 'stop-dot' }),
        el('span', { class: 'stop-text' },
          el('span', { class: 'stop-name' }, site.t(entry.title)),
          el('span', { class: 'stop-when' }, when || (entry.org ? site.t(entry.org) : site.t('todo')))));
      stops.push(stop);
      lanes.append(stop.node);
    });
  });
  const axis = el('div', { class: 'river-axis', 'aria-hidden': 'true' }, el('span', {}, site.t(copy.source)), el('span', {}, site.t(copy.now)));
  river.replaceChildren(bed(vertical), lanes, axis);
  river.classList.toggle('is-vertical', vertical);
  river.setAttribute('aria-label', site.t(copy.river));
  if (active) { const again = stops.find(s => s.entry.id === active.entry.id); again ? openDetail(again) : closeDetail(false); }
}

site.onLang(() => {
  for (const node of document.querySelectorAll('[data-t-copy]')) node.textContent = site.t(copy[node.dataset.tCopy]);
  for (const node of document.querySelectorAll('[data-t-page]')) node.textContent = site.t(site.page(node.dataset.tPage)?.label ?? copy.ephemeris);
  document.title = `${site.t(site.page('journey')?.label ?? copy.ephemeris)} · ${site.name}`;
  drawRiver();
});
narrowQuery.addEventListener('change', drawRiver);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && active) { e.preventDefault(); closeDetail(); } });
mountBlocks(site, 'journey', document.getElementById('blocks'));
