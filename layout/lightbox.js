// Site layout — the picture viewer on a post (2026-12-15): every picture in the post's text (not the site's icons, not covers) can be opened
// large in a simple window that looks like the project viewer (.app-dialog): a bar with "n of m", the zoom level, zoom, the original and ✕; the
// picture with its alt text as the caption; ‹ › on the sides. ← → / buttons / a finger swipe switch pictures (it wraps around), Esc / ✕ / a click
// outside the picture close it. A native <dialog> (showModal), so the focus stays inside and goes back to the picture it came from; the page
// behind does not scroll (.app-dialog rule in chapters.css).
// Zoom and pan (same day, second round): the wheel (and a touchpad pinch, which arrives as Ctrl+wheel) zooms smoothly around the pointer, a
// click or a tap toggles between "fit" and a closer look at that point (a double click counts once), + − 0 zoom and reset, and while zoomed the
// mouse or one finger drags the picture and the arrows move it; two fingers pinch around their middle. One finger on a picture that fits still
// swipes to the next one. Mouse and touch go through the same Pointer Events (touch-action: none on the stage, so the browser neither scrolls
// nor zooms the page). A move past a few pixels is a drag, never a click: letting go does not zoom and does not close the viewer.
// The picture moves with a CSS transform while a gesture is going on; when it stops the real width and height are set to the new scale, so a
// drawing (SVG) is drawn again sharp at any size and the transform is back to a plain translate.
// The decisions (which index, which key, what counts as a swipe or a drag or a double tap, the zoom maths and the edges) are in core/lightbox.js.
import { el } from '../core/site.js';
import { stepIndex, keyAction, swipeAction, isSvgUrl, opensImage, sizes, counterText, ZOOM, zoomLimits, clampView, fitView, zoomAround, zoomAt,
  panBy, isZoomed, zoomPercent, pinchView, wheelFactor, movedPast, isDoubleTap, gestureMode } from '../core/lightbox.js';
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
  const capId = `lb-cap-${Date.now()}`;
  const img = el('img', { class: 'lb-img', alt: '', decoding: 'async', draggable: 'false' });
  const stage = el('div', { class: 'lb-stage' }, img);
  const cap = el('figcaption', { class: 'lb-cap', id: capId });
  const counter = el('span', { class: 'lb-count mono', 'aria-live': 'polite', hidden: !many });
  const pct = el('button', { type: 'button', class: 'app-dialog-full lb-pct', title: t('lbPctTitle'), onclick: () => toFit() });
  const zoomBtn = el('button', { type: 'button', class: 'app-dialog-full lb-zoom', 'aria-pressed': 'false', onclick: () => toggleZoom() });
  const orig = el('a', { class: 'app-dialog-full lb-orig', target: '_blank', rel: 'noopener', title: t('lbOriginalTitle') }, t('lbOriginal'));
  const close = el('button', { type: 'button', class: 'app-dialog-close lb-close', 'data-default': true, 'aria-label': t('lbClose'), title: t('lbClose'), onclick: () => dialog.close() }, glyph(ICON.close));
  const nav = (cls, key, delta, icon) => el('button', { type: 'button', class: `lb-nav ${cls}`, 'aria-label': t(key), title: t(key), hidden: !many, onclick: () => go(delta) }, glyph(icon));
  const dialog = el('dialog', { class: 'app-dialog lightbox', 'aria-label': t('lbDialog'), 'aria-describedby': capId },
    el('div', { class: 'app-dialog-bar lb-bar' }, counter, el('span', { class: 'lb-keys k', title: t('lbKeys') }, t('lbKeys')), pct, zoomBtn, orig, close),
    el('figure', { class: 'lb-figure' }, el('div', { class: 'lb-view' }, stage, nav('lb-prev', 'lbPrev', -1, ICON.prev), nav('lb-next', 'lbNext', 1, ICON.next)), cap));

  // ---- the view: { s, x, y } (scale against the picture's own pixels, top-left corner inside the stage); base is the scale the img's real
  // width and height are set to, the transform covers the rest (scale(s / base)) until the gesture stops and commit() makes base = s.
  let i = start, view = null, base = 1, fitScale = 0, geom = null, raf = 0, settle = 0, follow = 0;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const zoomedNow = () => isZoomed(view, fitScale);
  const paint = () => { if (view) img.style.transform = `translate(${view.x + follow}px, ${view.y}px) scale(${view.s / base})`; };
  function commit() {
    clearTimeout(settle); settle = 0;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    img.classList.remove('lb-anim');
    dialog.classList.remove('is-moving');
    if (!view) return;
    base = view.s;
    img.style.width = `${geom.natW * base}px`; img.style.height = `${geom.natH * base}px`;
    paint();
  }
  function syncBar() {
    const z = zoomedNow();
    dialog.classList.toggle('is-zoomed', z);
    const label = t(z ? 'lbFit' : 'lbZoomIn');
    if (zoomBtn.textContent !== label) zoomBtn.textContent = label;
    zoomBtn.setAttribute('aria-pressed', String(z));
    const p = `${zoomPercent(view?.s, fitScale)}%`;
    if (pct.textContent !== p) pct.textContent = p;
    pct.disabled = !z;
    pct.setAttribute('aria-label', `${t('lbPct')} ${p}`);
    // a disabled button, or one the narrow layout hides (there the zoom button and the % take turns), would drop the focus out of the dialog
    const f = document.activeElement;
    if ((f === pct || f === zoomBtn) && (f.disabled || !f.getClientRects().length)) (f === pct ? zoomBtn : pct).focus({ preventScroll: true });
  }
  /** how: 'live' (during a gesture: paint on the next frame, commit later), 'anim' (a short glide, then commit), 'now' (commit at once). */
  function setView(next, how = 'now') {
    view = next; syncBar();
    if (how === 'live') {
      clearTimeout(settle); settle = 0;
      img.classList.remove('lb-anim');
      dialog.classList.add('is-moving');
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); });
    } else if (how === 'anim' && !still()) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      clearTimeout(settle);
      img.classList.add('lb-anim');
      paint();
      settle = setTimeout(commit, 200);
    } else commit();
  }
  const commitLater = ms => { clearTimeout(settle); settle = setTimeout(commit, ms); };
  const local = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const center = () => ({ x: stage.clientWidth / 2, y: stage.clientHeight / 2 });

  function layout() {
    const pad = getComputedStyle(stage), px = k => parseFloat(pad[k]) || 0;   // clientWidth counts the padding; the fitted picture stays inside it
    const box = { boxW: stage.clientWidth - px('paddingLeft') - px('paddingRight'), boxH: stage.clientHeight - px('paddingTop') - px('paddingBottom') };
    const sz = sizes({ natW: img.naturalWidth, natH: img.naturalHeight, ...box, svg: isSvgUrl(img.src) });
    if (!sz) {   // a size we cannot know (an SVG without one): the browser lays it out, no zoom
      view = null; geom = null; fitScale = 0;
      img.style.width = img.style.height = img.style.transform = '';
      img.classList.add('lb-auto'); img.classList.remove('can-zoom');
      zoomBtn.hidden = pct.hidden = true; dialog.classList.remove('is-zoomed');
      return;
    }
    const wasZoomed = zoomedNow();
    fitScale = sz.fit.scale;
    geom = { natW: img.naturalWidth, natH: img.naturalHeight, boxW: stage.clientWidth, boxH: stage.clientHeight, ...zoomLimits(fitScale), tap: sz.zoom.scale };
    img.classList.remove('lb-auto'); img.classList.add('can-zoom');
    zoomBtn.hidden = pct.hidden = false;
    setView(wasZoomed && view ? clampView(view, geom) : fitView(fitScale, geom));
  }
  /** a click, a tap or the zoom button: from fit to the closer look at that point (or the middle), from any zoom back to fit */
  function toggleZoom(point = center()) {
    if (!view) return;
    if (zoomedNow()) toFit();
    else setView(clampView(zoomAround(view, Math.min(geom.max, geom.tap), point), geom, view), 'anim');
  }
  function toFit() { if (view) setView(fitView(fitScale, geom), 'anim'); }
  function show(n) {
    i = n; view = null; fitScale = 0; geom = null; follow = 0; base = 1;
    pointers.clear(); gesture = null;
    commit();
    const it = items[i];
    img.classList.add('lb-auto'); img.classList.remove('can-zoom');
    img.style.width = img.style.height = img.style.transform = '';
    dialog.classList.remove('is-zoomed');
    img.src = it.src; img.alt = it.alt;
    cap.textContent = it.alt; cap.hidden = !it.alt;
    counter.textContent = counterText(site.lang, i + 1, items.length);
    orig.href = it.href;
    syncBar();
    if (img.complete && img.naturalWidth) layout();
    for (const d of [-1, 1]) if (many) { const pre = new Image(); pre.decoding = 'async'; pre.src = items[stepIndex(i, d, items.length)].src; }
  }
  const go = d => { if (many) show(stepIndex(i, d, items.length)); };

  // ---- pointers (mouse, finger, pen alike). gesture = { mode, start: { x, y, t }, from: view at the start, pair: two fingers at the start,
  // moved: past the drag threshold (then the click that follows is not a click) }
  const pointers = new Map();
  let gesture = null, dragged = false, lastTap = null;
  function begin(e) {
    const pts = [...pointers.values()];
    const mode = gestureMode({ pointers: pts.length, zoomed: zoomedNow(), pointerType: e.pointerType });
    gesture = { mode, start: { ...pts[0], t: e.timeStamp }, from: view, pair: mode === 'pinch' ? pts.slice(0, 2) : null, moved: gesture?.moved || mode === 'pinch', type: e.pointerType };
    if (gesture.moved) dragged = true;
  }
  stage.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pointers.size >= 2) return;
    if (!pointers.size) { dragged = false; gesture = null; }
    pointers.set(e.pointerId, local(e));
    try { e.target.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    if (e.pointerType === 'mouse') e.preventDefault();   // no text selection, no native image drag; the focus stays where it was
    begin(e);
  });
  stage.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    const g = gesture;
    if (g.mode === 'pinch') {
      const now = [...pointers.values()];
      if (now.length >= 2 && view) setView(pinchView(g.from, g.pair, now.slice(0, 2), geom), 'live');
      return;
    }
    const dx = p.x - g.start.x, dy = p.y - g.start.y;
    if (!g.moved && movedPast(dx, dy)) { g.moved = dragged = true; if (g.mode === 'pan') dialog.classList.add('is-panning'); }
    if (!g.moved) return;
    if (g.mode === 'pan' && view) setView(panBy(g.from, dx, dy, geom), 'live');
    else if (g.mode === 'swipe' && many && view && !zoomedNow()) { follow = dx * ZOOM.swipeFollow; dialog.classList.add('is-moving'); if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
  });
  function end(e, cancelled) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    const g = gesture;
    dialog.classList.remove('is-panning');
    if (pointers.size) {   // one finger of a pinch lifted: the other one goes on as a drag (while zoomed), never as a swipe
      if (g?.mode === 'pinch') { begin(e); if (gesture.mode === 'swipe') gesture.mode = 'none'; gesture.moved = true; }
      return;
    }
    gesture = null;
    if (!g) return;
    if (g.mode === 'swipe' && follow) { follow = 0; if (view) setView(view, 'anim'); }
    if (!cancelled && g.mode === 'swipe' && g.moved && many) {
      const p = local(e);
      const act = swipeAction({ dx: p.x - g.start.x, dy: p.y - g.start.y, ms: e.timeStamp - g.start.t });
      if (act) { go(act === 'prev' ? -1 : 1); return; }
    }
    if (g.mode === 'pinch' && view && view.s < fitScale * 1.02) setView(fitView(fitScale, geom), 'anim');   // pinched back to about fit: snap
    else if (view && (g.mode === 'pan' || g.mode === 'pinch')) commit();
  }
  stage.addEventListener('pointerup', e => end(e, false));
  stage.addEventListener('pointercancel', e => end(e, true));
  stage.addEventListener('wheel', e => {
    if (!view) return;
    e.preventDefault();   // the wheel zooms the picture; the page behind never scrolls (the listener is not passive)
    setView(zoomAt(view, wheelFactor(e), local(e), geom), 'live');
    commitLater(160);
  }, { passive: false });

  img.addEventListener('load', layout);
  img.addEventListener('click', e => {
    e.stopPropagation();
    if (dragged) return;   // the end of a drag or a pinch, not a click
    const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (isDoubleTap(lastTap, tap)) { lastTap = null; return; }   // the second click of a double click: it already toggled once
    lastTap = tap;
    toggleZoom(local(e));
  });
  // a click outside the picture (the dark band around the window, or the empty space around the picture) closes it; not the end of a drag
  dialog.addEventListener('click', e => {
    if (dragged) return;
    if (e.target === dialog || e.target === stage || e.target.classList?.contains('lb-view') || e.target.classList?.contains('lb-figure')) dialog.close();
  });
  dialog.addEventListener('keydown', e => {
    const act = keyAction(e, { zoomed: zoomedNow() });
    if (!act) return;
    if (act === 'close') { e.preventDefault(); dialog.close(); return; }
    if (act === 'zoomIn' || act === 'zoomOut' || act === 'reset' || act.startsWith('pan')) {
      if (!view) return;
      e.preventDefault();
      if (act === 'reset') toFit();
      else if (act.startsWith('pan')) {
        const step = ZOOM.keyPan, dx = act === 'panLeft' ? 1 : act === 'panRight' ? -1 : 0, dy = act === 'panUp' ? 1 : act === 'panDown' ? -1 : 0;
        setView(panBy(view, dx * step * geom.boxW, dy * step * geom.boxH, geom), 'anim');
      } else {
        const next = zoomAt(view, act === 'zoomIn' ? ZOOM.keyStep : 1 / ZOOM.keyStep, center(), geom);
        setView(next.s < fitScale * 1.02 ? fitView(fitScale, geom) : next, 'anim');
      }
      return;
    }
    if (!many) return;
    e.preventDefault();
    if (act === 'prev' || act === 'next') go(act === 'prev' ? -1 : 1);
    else show(act === 'first' ? 0 : items.length - 1);
  });
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (img.naturalWidth) layout(); }) : null;
  dialog.addEventListener('close', () => {
    watch?.disconnect();
    clearTimeout(settle); if (raf) cancelAnimationFrame(raf);
    dialog.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });

  document.body.append(dialog);
  dialog.showModal();
  close.focus({ preventScroll: true });
  watch?.observe(stage);
  show(start);
}
