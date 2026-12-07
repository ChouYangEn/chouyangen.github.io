// Site layout — upcoming games (data/site.json upcoming, core/games.js upcomingOf): one locked card each with name, one line, genre and status.
// Used on Works (gallery.html, after the tiles) and on the games hub (games/index.html, its own row). Not playable, links nowhere.
// Works uses the same card for the works still being made (data/site.json upcomingWorks) with its own heading words.
// The cover is the generated lock pattern (lockSvg) unless the entry says reveal: true and gives a cover image.
import { el } from './chapters.js';
import { upcomingOf, upcomingWords as W, lockSvg } from '../core/games.js';

function card(site, u, w, todo) {
  const t = (k, v) => site.t(k, v), id = `upc-${u.id}`;
  const art = el('div', { class: 'upc-art' });
  if (u.cover) art.append(el('img', { src: u.cover, alt: `${t(u.title)} — ${t(W.coverAlt)}`, loading: 'lazy', decoding: 'async' }));
  else { art.innerHTML = lockSvg(u.id); art.append(el('span', { class: 'sr-only' }, t(W.locked))); }
  art.append(el('span', { class: 'upc-badge' }, t(w.badge)));
  return el('article', { class: 't upc-card', 'aria-labelledby': id, 'data-upcoming': u.id },
    art,
    el('div', { class: 'upc-body' },
      el('h3', { class: 'tt upc-title', id }, t(u.title)),
      u.pitch ? el('p', { class: 'p' }, t(u.pitch)) : null,
      el('p', { class: 'upc-meta' },
        u.genre ? el('span', { class: 'game-chip' }, t(u.genre)) : null,
        el('span', { class: 'game-chip upc-status' }, t(W[u.status])),
        u.target ? el('span', { class: 'k' }, u.target) : null,
        u.coverTodo && todo ? el('span', { class: 'k' }, t(todo)) : null)));
}

/**
 * The heading and the cards, or nothing when the list is empty. headingId keeps the anchor unique per page. list defaults to the upcoming
 * games; words replaces the heading, lead and badge (Works passes its own for upcomingWorks); todo is the note for an entry with coverTodo.
 */
export function upcomingSection(site, { headingId = 'upcoming', list = site.upcoming, words = {}, todo = null } = {}) {
  const items = upcomingOf(list);
  if (!items.length) return [];
  const w = { ...W, ...words }, t = k => site.t(k);
  return [el('div', { class: 'sec-h', id: headingId }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, t(w.title))), el('span', { class: 'k' }, t(w.lead))),
    el('div', { class: 'c4 upc-grid' }, ...items.map(u => card(site, u, w, todo)))];
}
