// Site layout — upcoming games (data/site.json upcoming, core/games.js upcomingOf): one locked card each with name, one line, genre and status.
// Used on Works (gallery.html, after the tiles) and on the games hub (games/index.html, its own row). Not playable, links nowhere.
// Works uses the same card for the works still being made (data/site.json upcomingWorks) with its own heading words.
// The card is the works card (layout/chapters.css .item): a cover generated from the entry's first character (chapters.js cardCover), slightly
// desaturated, with its status as the pill; a real picture only when the entry says reveal: true and gives a cover image. No gameplay is shown.
// So that "not done yet" reads at a glance (the old locked tile said it with a lock): the status pill is amber with a small lock, the card is
// dimmed and has a dashed edge, and it cannot be clicked, unlike every other works card.
import { el, icons, iconBox, cardCover } from './chapters.js';
import { upcomingOf, upcomingWords as W } from '../core/games.js';

function card(site, u) {
  const t = (k, v) => site.t(k, v), id = `upc-${u.id}`, mark = { slug: u.id, title: u.title };
  return el('article', { class: `t item upc-card${u.cover ? ' has-shot' : ''}`, 'aria-labelledby': id, 'data-upcoming': u.id },
    cardCover(site, mark, { cover: u.cover }),
    u.cover ? null : el('span', { class: 'sr-only' }, t(W.locked)),
    el('div', { class: 'top' }, iconBox(site, mark), el('span', { class: 'st st-soon' }, icons.lock(), t(W[u.status]))),
    el('div', { class: 'item-body' },
      u.genre || u.target ? el('span', { class: 'kind' }, [u.genre && t(u.genre), u.target].filter(Boolean).join(' · ')) : null,
      el('h3', { class: 'name', id }, t(u.title)),
      u.pitch ? el('p', { class: 'desc' }, t(u.pitch)) : null));
}

/**
 * The heading and the cards, or nothing when the list is empty. headingId keeps the anchor unique per page. list defaults to the upcoming
 * games; words replaces the heading (Works passes its own for upcomingWorks).
 */
export function upcomingSection(site, { headingId = 'upcoming', list = site.upcoming, words = {} } = {}) {
  const items = upcomingOf(list);
  if (!items.length) return [];
  const w = { ...W, ...words }, t = k => site.t(k);
  return [el('div', { class: 'sec-h', id: headingId }, el('div', { class: 'stack' }, el('h2', { class: 'h-sec' }, t(w.title)))),
    el('div', { class: 'c4 upc-grid' }, ...items.map(u => card(site, u)))];
}
