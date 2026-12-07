// Site layout — upcoming games (data/site.json upcoming, core/games.js upcomingOf): one locked card each with name, one line, genre and status.
// Used on Works (gallery.html, after the play area) and on the games hub (games/index.html, its own row). Not playable, links nowhere.
// The cover is the generated lock pattern (lockSvg) unless the entry says reveal: true and gives a cover image.
import { el } from './chapters.js';
import { upcomingOf, upcomingWords as W, lockSvg } from '../core/games.js';

function card(site, u) {
  const t = (k, v) => site.t(k, v), id = `upc-${u.id}`;
  const art = el('div', { class: 'upc-art' });
  if (u.cover) art.append(el('img', { src: u.cover, alt: `${t(u.title)} — ${t(W.coverAlt)}`, loading: 'lazy', decoding: 'async' }));
  else { art.innerHTML = lockSvg(u.id); art.append(el('span', { class: 'sr-only' }, t(W.locked))); }
  art.append(el('span', { class: 'upc-badge' }, t(W.badge)));
  return el('article', { class: 't upc-card', 'aria-labelledby': id, 'data-upcoming': u.id },
    art,
    el('div', { class: 'upc-body' },
      el('h3', { class: 'tt upc-title', id }, t(u.title)),
      u.pitch ? el('p', { class: 'p' }, t(u.pitch)) : null,
      el('p', { class: 'upc-meta' },
        u.genre ? el('span', { class: 'game-chip' }, t(u.genre)) : null,
        el('span', { class: 'game-chip upc-status' }, t(W[u.status])),
        u.target ? el('span', { class: 'k' }, u.target) : null)));
}

/** The heading and the cards, or nothing when there are no upcoming games. headingId keeps the anchor unique per page. */
export function upcomingSection(site, { headingId = 'upcoming' } = {}) {
  const list = upcomingOf(site.upcoming);
  if (!list.length) return [];
  const t = k => site.t(k);
  return [el('div', { class: 'sec-h', id: headingId }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, t(W.title))), el('span', { class: 'k' }, t(W.lead))),
    el('div', { class: 'c4 upc-grid' }, ...list.map(u => card(site, u)))];
}
