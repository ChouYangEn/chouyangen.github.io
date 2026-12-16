// The owner's pick, the same mark wherever a project is shown: a flat square tile with one star, in the shape of the project's own mark (.icon-box).
// Rating 1 is a tile filled with the accent and a solid star; 0.5 is an outlined tile with an outlined star: the pair the site's filled and
// outlined buttons already make, so the second level reads as "also", not as less. Sizes, places and colours: chapters.css (.pick).
import { el } from '../../core/site.js';

// one five-point star around 0,0; the viewBox below is its box plus the stroke, so it sits in the middle of the tile
const STAR = 'M0,-15 L3.88,-5.34 L14.27,-4.64 L6.28,2.04 L8.82,12.14 L0,6.6 L-8.82,12.14 L-6.28,2.04 L-14.27,-4.64 L-3.88,-5.34 Z';

/**
 * label: what the mark says where nothing else says it (the project page's head, the peek): it becomes an image with that name.
 * Without one the mark is decoration: inside a link card the link's aria-label already carries the rating (withRating in chapters.js).
 */
export function pickMark(rating, label = '') {
  const m = el('span', { class: `pick ${rating === 1 ? 'pick-top' : 'pick-good'}`, ...(label ? { role: 'img', 'aria-label': label, title: label } : { 'aria-hidden': 'true' }) });
  m.innerHTML = `<svg viewBox="-17 -18.43 34 34" focusable="false" aria-hidden="true"><path d="${STAR}"/></svg>`;
  return m;
}
