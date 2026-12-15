// Site layout — the picture viewer on a post (2026-12-15): every picture in the post's text (not the site's icons, not covers) can be opened
// large in a simple window that looks like the project viewer (.app-dialog): a bar with "n of m", zoom, the original and ✕; the picture with its
// alt text as the caption; ‹ › on the sides. ← → / buttons / a finger swipe switch pictures (it wraps around), Esc / ✕ / a click outside the
// picture close it, a click on the picture zooms in and out (the point clicked stays under the pointer). A native <dialog> (showModal), so the
// focus stays inside and goes back to the picture it came from; the page behind does not scroll (.app-dialog rule in chapters.css).
// The decisions (which index, which key, what counts as a swipe, the two sizes) are in core/lightbox.js and tested there.
import { el } from '../core/site.js';
import { stepIndex, keyAction, swipeAction, isSvgUrl, opensImage, sizes, zoomScroll, counterText } from '../core/lightbox.js';
import { copy } from './chapters/copy.js';

const NS = 'http://www.w3.org/2000/svg';
const glyph = d => {   // a small line icon, built node by node like everything else here (el())
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' })) s.setAttribute(k, v);
  for (const path of d) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', path); s.append(p); }
  return s;
};
const ICON = {
  zoom: ['M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M15 15l5 5', 'M10.5 8v5M8 10.5h5'],
  prev: ['M15 5l-7 7 7 7'], next: ['M9 5l7 7-7 7'], close: ['M6 6l12 12M18 6L6 18'],
};
const plainClick = e => !(e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);

/**
 * Make the pictures in a post's rendered text (root, e.g. the .prose of post.js) open in the viewer. A picture wrapped in a link to itself (the
 * posts write [![alt](x.svg)](x.svg)) keeps its link: a plain click opens the viewer, Ctrl/⌘-click or the middle button still opens the file. A
 * picture inside a link to another page is left alone. A picture without a link is wrapped in a button. Safe to call again on a new render.
 */
export function mountLightbox(site, root) {
  const t = k => site.t(copy[k]);
  const items = [];
  for (const img of root.querySelectorAll('img')) {
    if (img.closest('.zoomable')) continue;
    const link = img.closest('a');
    if (link && (img.parentElement !== link || !opensImage(link.href, img.src))) continue;
    const index = items.length;
    const trigger = link ?? el('button', { type: 'button' });
    if (!link) { img.replaceWith(trigger); trigger.append(img); }
    trigger.classList.add('zoomable');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.title = t('lbTitle');
    trigger.append(el('span', { class: 'zoom-hint', 'aria-hidden': 'true' }, glyph(ICON.zoom), el('span', {}, t('lbHint'))));
    trigger.addEventListener('click', e => { if (!plainClick(e)) return; e.preventDefault(); open(site, items, index, trigger); });
    items.push({ src: img.currentSrc || img.src, alt: img.alt, href: link?.href ?? img.src });
  }
  return items.length;
}

function open(site, items, start, opener) {
  const t = k => site.t(copy[k]);
  const many = items.length > 1;
  let i = start, zoomed = false, fit = null;
  const capId = `lb-cap-${Date.now()}`;
  const img = el('img', { class: 'lb-img', alt: '', decoding: 'async', draggable: 'false' });
  const stage = el('div', { class: 'lb-stage' }, img);
  const cap = el('figcaption', { class: 'lb-cap', id: capId });
  const counter = el('span', { class: 'lb-count mono', 'aria-live': 'polite', hidden: !many });
  const zoomBtn = el('button', { type: 'button', class: 'app-dialog-full lb-zoom', 'aria-pressed': 'false', onclick: () => toggleZoom() });
  const orig = el('a', { class: 'app-dialog-full lb-orig', target: '_blank', rel: 'noopener', title: t('lbOriginalTitle') }, t('lbOriginal'));
  const close = el('button', { type: 'button', class: 'app-dialog-close lb-close', 'data-default': true, 'aria-label': t('lbClose'), title: t('lbClose'), onclick: () => dialog.close() }, glyph(ICON.close));
  const nav = (cls, key, delta, icon) => el('button', { type: 'button', class: `lb-nav ${cls}`, 'aria-label': t(key), title: t(key), hidden: !many, onclick: () => go(delta) }, glyph(icon));
  const dialog = el('dialog', { class: 'app-dialog lightbox', 'aria-label': t('lbDialog'), 'aria-describedby': capId },
    el('div', { class: 'app-dialog-bar lb-bar' }, counter, el('span', { class: 'lb-keys k' }, t('lbKeys')), zoomBtn, orig, close),
    el('figure', { class: 'lb-figure' }, el('div', { class: 'lb-view' }, stage, nav('lb-prev', 'lbPrev', -1, ICON.prev), nav('lb-next', 'lbNext', 1, ICON.next)), cap));

  function layout() {
    const pad = getComputedStyle(stage), px = k => parseFloat(pad[k]) || 0;   // clientWidth counts the padding; the picture fits inside it
    const box = { boxW: stage.clientWidth - px('paddingLeft') - px('paddingRight'), boxH: stage.clientHeight - px('paddingTop') - px('paddingBottom') };
    fit = sizes({ natW: img.naturalWidth, natH: img.naturalHeight, ...box, svg: isSvgUrl(img.src) });
    if (!fit) { img.style.width = img.style.height = ''; img.classList.add('lb-auto'); zoomBtn.hidden = true; return; }
    img.classList.remove('lb-auto');
    const s = zoomed ? fit.zoom : fit.fit;
    img.style.width = `${s.w}px`; img.style.height = `${s.h}px`;
    zoomBtn.hidden = false;
    zoomBtn.textContent = t(zoomed ? 'lbFit' : 'lbZoomIn');
    zoomBtn.setAttribute('aria-pressed', String(zoomed));
    dialog.classList.toggle('is-zoomed', zoomed);
    img.classList.add('can-zoom');
  }
  function toggleZoom(point = null) {
    if (!fit) return;
    const r = img.getBoundingClientRect(), b = stage.getBoundingClientRect();
    const at = point ?? { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    const rx = Math.min(1, Math.max(0, (at.x - r.left) / r.width)), ry = Math.min(1, Math.max(0, (at.y - r.top) / r.height));
    zoomed = !zoomed;
    layout();
    if (zoomed) { const s = fit.zoom; const to = zoomScroll({ rx, ry, px: at.x - b.left, py: at.y - b.top, w: s.w, h: s.h, boxW: stage.clientWidth, boxH: stage.clientHeight }); stage.scrollTo(to.left, to.top); }
  }
  function show(n) {
    i = n; zoomed = false; fit = null;
    const it = items[i];
    img.classList.add('lb-auto'); img.style.width = img.style.height = '';
    img.src = it.src; img.alt = it.alt;
    cap.textContent = it.alt; cap.hidden = !it.alt;
    counter.textContent = counterText(site.lang, i + 1, items.length);
    orig.href = it.href;
    stage.scrollTo(0, 0);
    if (img.complete && img.naturalWidth) layout();
    for (const d of [-1, 1]) if (many) { const pre = new Image(); pre.decoding = 'async'; pre.src = items[stepIndex(i, d, items.length)].src; }
  }
  const go = d => { if (many) show(stepIndex(i, d, items.length)); };

  img.addEventListener('load', layout);
  img.addEventListener('click', e => { e.stopPropagation(); toggleZoom({ x: e.clientX, y: e.clientY }); });
  // a click outside the picture (the dark band around the window, or the empty space around the picture) closes it
  dialog.addEventListener('click', e => { if (e.target === dialog || e.target === stage || e.target.classList?.contains('lb-view') || e.target.classList?.contains('lb-figure')) dialog.close(); });
  dialog.addEventListener('keydown', e => {
    const act = keyAction(e);
    if (!act) return;
    if (act === 'close') { e.preventDefault(); dialog.close(); return; }
    if (!many) return;
    e.preventDefault();
    if (act === 'prev' || act === 'next') go(act === 'prev' ? -1 : 1);
    else show(act === 'first' ? 0 : items.length - 1);
  });
  // one finger, mostly sideways, quickly: the next or previous picture. Not while zoomed (then a finger pans) and not after a pinch.
  let touch = null;
  stage.addEventListener('touchstart', e => { touch = e.touches.length === 1 && !zoomed ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now() } : null; }, { passive: true });
  stage.addEventListener('touchmove', e => { if (e.touches.length > 1) touch = null; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (!touch || !many) return;
    const p = e.changedTouches[0];
    const act = swipeAction({ dx: p.clientX - touch.x, dy: p.clientY - touch.y, ms: Date.now() - touch.at });
    touch = null;
    if (act) go(act === 'prev' ? -1 : 1);
  });
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (img.naturalWidth) layout(); }) : null;
  dialog.addEventListener('close', () => {
    watch?.disconnect();
    dialog.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });

  document.body.append(dialog);
  dialog.showModal();
  close.focus({ preventScroll: true });
  watch?.observe(stage);
  show(start);
}
