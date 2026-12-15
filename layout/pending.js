// Site layout — the "still being reviewed" notice (2026-12-15). A visitor can follow a link to a post or a column series the author has not reviewed yet
// (reviewed is not true; core/posts.js postAccess, core/columns.js columnView mode 'pending'). Instead of "there is no such post" they get this friendly
// tile: a small drawn cat in a hard hat reviewing a pile of papers, a few warm words, and two ways back.
// Privacy: this module is only ever handed a kind ('post' or 'series') and where to go back to — never the post or the series — so there is no way for it
// to print a title, summary, series name or episode number. The data file is still a plain static file (posts.json can be fetched by anyone); this page
// is about being kind and not misleading, not about hiding anything.
// The picture is one inline SVG (no image file, no font, no CDN) drawn with the site's theme colours (.pending-art in column.css), so every theme and
// day/night looks right; its two small animations (blinking, the stamp coming down) only run when the visitor has not asked for less motion.
import { copy, el } from './chapters.js';

const NS = 'http://www.w3.org/2000/svg';
// the drawing, static and trusted (no data goes in): viewBox 320 × 220, the cat behind a desk, a clipboard with a progress bar on the left, papers and a stamp on the right
const ART = `<svg xmlns="${NS}" viewBox="0 0 320 220" class="pending-art" focusable="false">
<title id="pending-art-t"></title>
<ellipse class="pa-blob" cx="160" cy="124" rx="150" ry="90"/>
<g class="pa-spark"><path d="M44 52 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z"/><path d="M280 46 l2.4 6.4 6.4 2.4 -6.4 2.4 -2.4 6.4 -2.4 -6.4 -6.4 -2.4 6.4 -2.4z"/><circle cx="262" cy="92" r="3"/><circle cx="58" cy="102" r="2.5"/></g>
<g class="pa-cat">
<ellipse class="pa-fur" cx="160" cy="160" rx="50" ry="42"/>
<path class="pa-fur" d="M113 92 L100 44 L148 68 Z"/><path class="pa-fur" d="M207 92 L220 44 L172 68 Z"/>
<path class="pa-ear" d="M117 80 L110 58 L136 71 Z"/><path class="pa-ear" d="M203 80 L210 58 L184 71 Z"/>
<circle class="pa-fur" cx="160" cy="100" r="44"/>
<g class="pa-eyes"><ellipse class="pa-eye" cx="142" cy="104" rx="4.6" ry="6.2"/><ellipse class="pa-eye" cx="178" cy="104" rx="4.6" ry="6.2"/></g>
<circle class="pa-shine" cx="143.6" cy="101.4" r="1.6"/><circle class="pa-shine" cx="179.6" cy="101.4" r="1.6"/>
<ellipse class="pa-cheek" cx="128" cy="116" rx="8" ry="5"/><ellipse class="pa-cheek" cx="192" cy="116" rx="8" ry="5"/>
<path class="pa-nose" d="M156.5 111 h7 l-3.5 4.2z"/>
<path class="pa-line" d="M160 115.2 v2.2 M160 117.4 q-4.6 5 -9 0.6 M160 117.4 q4.6 5 9 0.6"/>
<path class="pa-line pa-whisker" d="M116 112 l-13 -3 M116 118 l-14 2 M204 112 l13 -3 M204 118 l14 2"/>
<path class="pa-hat" d="M120 82 Q120 46 160 46 Q200 46 200 82 Z"/><rect class="pa-hat" x="110" y="78" width="100" height="11" rx="5.5"/>
<rect class="pa-hat-rib" x="153.5" y="46" width="13" height="32" rx="5"/><path class="pa-hat-shine" d="M130 70 Q132 58 144 54"/>
</g>
<g class="pa-desk"><rect class="pa-top" x="26" y="152" width="268" height="15" rx="7.5"/><rect class="pa-front" x="42" y="167" width="236" height="46" rx="11"/><rect class="pa-drawer" x="140" y="178" width="40" height="8" rx="4"/></g>
<g class="pa-board"><rect class="pa-clip" x="38" y="96" width="68" height="56" rx="8"/><rect class="pa-clip-top" x="60" y="91" width="24" height="9" rx="4.5"/>
<path class="pa-line pa-thin" d="M50 112 h44 M50 121 h30"/><rect class="pa-track" x="50" y="132" width="44" height="7" rx="3.5"/><rect class="pa-bar" x="50" y="132" width="27" height="7" rx="3.5"/></g>
<g class="pa-papers"><rect class="pa-paper" x="214" y="138" width="70" height="14" rx="3"/><rect class="pa-paper" x="218" y="127" width="64" height="13" rx="3" transform="rotate(-2 250 133)"/><rect class="pa-paper" x="216" y="116" width="66" height="13" rx="3" transform="rotate(2.5 249 122)"/>
<path class="pa-line pa-thin" d="M224 133 h30 M224 122 h12"/><circle class="pa-mark" cx="264" cy="122" r="5.5"/></g>
<ellipse class="pa-paw" cx="130" cy="148" rx="11" ry="9"/>
<g class="pa-stamping"><path class="pa-arm" d="M194 148 Q208 138 240 112"/><path class="pa-arm-in" d="M194 148 Q208 138 240 112"/>
<rect class="pa-stamp-handle" x="234" y="84" width="12" height="22" rx="6"/><rect class="pa-stamp-base" x="224" y="104" width="32" height="9" rx="4"/><ellipse class="pa-paw" cx="240" cy="106" rx="9" ry="8"/></g>
<g class="pa-tag" transform="rotate(-6 256 182)"><rect x="224" y="168" width="64" height="26" rx="8"/><text x="256" y="186" text-anchor="middle" id="pending-art-stamp"></text></g>
</svg>`;

/** The picture as an element; its <title> (what a screen reader says) and the little stamp-tag word follow the page language. */
export function pendingArt(site) {
  const svg = document.importNode(new DOMParser().parseFromString(ART, 'image/svg+xml').documentElement, true);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-labelledby', 'pending-art-t');
  svg.querySelector('#pending-art-t').textContent = site.t(copy.pendingArt);
  svg.querySelector('#pending-art-stamp').textContent = site.t(copy.pendingStamp);
  return svg;
}

/**
 * The notice tile. what: 'post' | 'series' (only the wording differs); back: { href, label } the way back to the list (the column or the writing page);
 * the second button is always the home page. Returns one element for paint(); also sets the page title and the meta description (no title of the post).
 */
export function pendingTile(site, { what, back }) {
  const t = k => site.t(copy[k]);
  const title = t(what === 'series' ? 'pendingSeriesTitle' : 'pendingPostTitle');
  const lead = t(what === 'series' ? 'pendingSeriesBody' : 'pendingPostBody');
  document.title = `${site.name} — ${title}`;
  document.querySelector('meta[name="description"]')?.setAttribute('content', lead);
  return el('section', { class: 't c4 pending', role: 'status', 'aria-labelledby': 'pending-h' },
    el('div', { class: 'pending-pic' }, pendingArt(site)),
    el('div', { class: 'pending-text' },
      el('span', { class: 'k pending-kicker' }, t('pendingKicker')),
      el('h1', { class: 'h-page', id: 'pending-h' }, title),
      el('p', { class: 'lead' }, lead),
      el('div', { class: 'row gap-10 pending-actions' },
        el('a', { class: 'pill pill-dark', href: back.href }, back.label),
        el('a', { class: 'pill pill-line', href: 'index.html' }, t('backHome')))));
}
