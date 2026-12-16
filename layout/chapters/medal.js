// The owner's pick on a works card: a round medal set half over the card's right edge. Gold with a whole star (rating 1), silver with a star
// whose right half is cut in (0.5). Original drawing. The gradients and the two symbols are put in the page once; every medal points at them.
import { el } from '../../core/site.js';

const DEFS = [
  '<linearGradient id="medal-gold-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6cf"/><stop offset=".28" stop-color="#f7cf55"/><stop offset=".55" stop-color="#b9790f"/><stop offset=".78" stop-color="#e9b233"/><stop offset="1" stop-color="#8f5a08"/></linearGradient>',
  '<linearGradient id="medal-gold-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#f6c343"/><stop offset="1" stop-color="#d9951a"/></linearGradient>',
  '<linearGradient id="medal-silver-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".28" stop-color="#d5dbe4"/><stop offset=".55" stop-color="#7b8592"/><stop offset=".78" stop-color="#c5ccd6"/><stop offset="1" stop-color="#5c6572"/></linearGradient>',
  '<linearGradient id="medal-silver-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#dfe4eb"/><stop offset="1" stop-color="#aab2be"/></linearGradient>',
  '<radialGradient id="medal-face" cx=".4" cy=".32" r=".8"><stop offset="0" stop-color="#343a4b"/><stop offset=".6" stop-color="#171a24"/><stop offset="1" stop-color="#0d0f15"/></radialGradient>',
  '<path id="medal-star" d="M0,-15 L3.88,-5.34 L14.27,-4.64 L6.28,2.04 L8.82,12.14 L0,6.6 L-8.82,12.14 L-6.28,2.04 L-14.27,-4.64 L-3.88,-5.34 Z"/>',
  '<path id="medal-star-l" d="M0,-15 L0,6.6 L-8.82,12.14 L-6.28,2.04 L-14.27,-4.64 L-3.88,-5.34 Z"/>',
  '<path id="medal-star-r" d="M0,-15 L3.88,-5.34 L14.27,-4.64 L6.28,2.04 L8.82,12.14 L0,6.6 Z"/>',
  '<symbol id="medal-full" viewBox="0 0 64 64"><circle cx="32" cy="34" r="28" fill="#6b4106"/><circle cx="32" cy="31" r="28" fill="url(#medal-gold-rim)"/><circle cx="32" cy="31" r="22" fill="#4d2e04"/><circle cx="32" cy="31.6" r="21" fill="url(#medal-face)"/><path d="M7.57,22.11 A26,26 0 0 1 36.51,5.4" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.4" stroke-linecap="round"/><use href="#medal-star" transform="translate(32 33.6)" fill="#000" fill-opacity=".55"/><use href="#medal-star" transform="translate(32 32.4)" fill="url(#medal-gold-fill)" stroke="#fff3b0" stroke-width=".6" stroke-linejoin="round"/></symbol>',
  '<symbol id="medal-half" viewBox="0 0 64 64"><circle cx="32" cy="34" r="28" fill="#414955"/><circle cx="32" cy="31" r="28" fill="url(#medal-silver-rim)"/><circle cx="32" cy="31" r="22" fill="#2c323c"/><circle cx="32" cy="31.6" r="21" fill="url(#medal-face)"/><path d="M7.57,22.11 A26,26 0 0 1 36.51,5.4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.4" stroke-linecap="round"/><use href="#medal-star-r" transform="translate(32 32.4)" fill="#05060a" stroke="#8d96a3" stroke-opacity=".8" stroke-width=".9" stroke-linejoin="round"/><use href="#medal-star-l" transform="translate(32 33.6)" fill="#000" fill-opacity=".55"/><use href="#medal-star-l" transform="translate(32 32.4)" fill="url(#medal-silver-fill)" stroke="#ffffff" stroke-width=".6" stroke-linejoin="round"/></symbol>',
].join('');

/** Not display:none: some browsers drop the gradients of a hidden svg. */
function ensureDefs() {
  if (document.getElementById('medal-full')) return;
  const host = el('div', { class: 'medal-defs', 'aria-hidden': 'true' });
  host.innerHTML = `<svg width="0" height="0" focusable="false"><defs>${DEFS}</defs></svg>`;
  document.body.append(host);
}
/** Decorative: the card's own link already says the rating (withRating in chapters.js). */
export function medal(rating) {
  ensureDefs();
  const m = el('span', { class: 'medal', 'aria-hidden': 'true' });
  m.innerHTML = `<svg viewBox="0 0 64 64" focusable="false"><use href="#medal-${rating === 1 ? 'full' : 'half'}"/></svg><span class="medal-shine"></span>`;
  return m;
}
