// Phone controls that feel like an app: every game and playground gets this through promo.js (no libraries, no network requests).
// On a phone the page itself must not move while a thumb is on the joystick or swiping on the game: no pull-to-refresh, no rubber-band
// bounce, no page scroll, no LINE in-app browser sheet being dragged down, no double-tap zoom, no long-press callout or text selection.
// - CSS: overscroll-behavior: none on html/body, touch-action: manipulation on the page (pinch still works, double-tap zoom does not),
//   buttons never select text or show the iOS callout.
// - A "locked" page is one whose html or body has overflow hidden/clip (every full-screen game). There a non-passive touchmove listener
//   cancels every finger move that would not scroll something inside the page, because iOS Safari (before 16) and some WebViews ignore
//   overscroll-behavior and still drag the whole page. Inner panels that can scroll (a recipe list, a side panel, the scoreboard dialog)
//   keep scrolling, until their edge; form fields and sliders are left alone. Locked pages also turn off text selection and the callout.
// - A page that scrolls (the playground notes with readable text) is not locked: it scrolls as usual, and only finger moves that start on
//   something marked touch-action: none (the canvas being played on) are cancelled.
// - iOS can leave a locked page scrolled after the keyboard closes (the scoreboard's name field); it is put back at the top.
// The decisions are pure functions (exported for tests); mount() wires them to the page.

/** True when the page cannot scroll by design: html or body hides its overflow. */
export const lockedOverflow = (htmlOverflowY, bodyOverflowY) => [htmlOverflowY, bodyOverflowY].some(o => o === 'hidden' || o === 'clip');

/**
 * Can this box still scroll when the finger moves by (dx, dy)? A finger moving down (dy > 0) shows content above, so it needs scrollTop > 0.
 * box: { overflowX, overflowY, scrollTop, scrollLeft, scrollHeight, scrollWidth, clientHeight, clientWidth }
 */
export function canScroll(box, dx, dy) {
  const scrolls = o => o === 'auto' || o === 'scroll';
  if (Math.abs(dy) >= Math.abs(dx)) {
    if (!scrolls(box.overflowY) || box.scrollHeight <= box.clientHeight + 1) return false;
    return dy > 0 ? box.scrollTop > 0 : box.scrollTop + box.clientHeight < box.scrollHeight - 1;
  }
  if (!scrolls(box.overflowX) || box.scrollWidth <= box.clientWidth + 1) return false;
  return dx > 0 ? box.scrollLeft > 0 : box.scrollLeft + box.clientWidth < box.scrollWidth - 1;
}

/**
 * Cancel this finger move? locked: the page is a full-screen game; field: it started on a form field or slider; scroller: something
 * between the finger and the page can still scroll this way; noTouch: something on that path has touch-action: none (the game surface).
 */
export function blockMove({ locked, field, scroller, noTouch }) {
  if (field || scroller) return false;
  return locked || noTouch;
}

const CSS = `
html{-webkit-text-size-adjust:100%;text-size-adjust:100%;touch-action:manipulation;overscroll-behavior:none}
body{overscroll-behavior:none}
button,summary{touch-action:manipulation;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
html.gt-locked,html.gt-locked body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
html.gt-locked input,html.gt-locked textarea,html.gt-locked [contenteditable]{-webkit-user-select:text;user-select:text}
`;
const FIELD = 'input,textarea,select,[contenteditable]:not([contenteditable="false"])';

function mount() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const root = document.documentElement;
  const locked = () => lockedOverflow(getComputedStyle(root).overflowY, getComputedStyle(document.body).overflowY);
  if (locked()) root.classList.add('gt-locked');

  let lastX = 0, lastY = 0;
  addEventListener('touchstart', e => { const t = e.touches[0]; if (t) { lastX = t.clientX; lastY = t.clientY; } }, { capture: true, passive: true });
  addEventListener('touchmove', e => {
    if (!e.cancelable) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - lastX, dy = t.clientY - lastY;
    lastX = t.clientX; lastY = t.clientY;
    const start = e.target instanceof Element ? e.target : null;
    let scroller = false, noTouch = false;
    for (let n = start; n && n !== document.body && n !== root; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.touchAction === 'none') { noTouch = true; break; }
      if (canScroll({ overflowX: cs.overflowX, overflowY: cs.overflowY, scrollTop: n.scrollTop, scrollLeft: n.scrollLeft, scrollHeight: n.scrollHeight,
        scrollWidth: n.scrollWidth, clientHeight: n.clientHeight, clientWidth: n.clientWidth }, dx, dy)) { scroller = true; break; }
    }
    // on a locked page this also cancels a two-finger pinch: it is a pinch on the game, not a zoom of the page
    if (blockMove({ locked: root.classList.contains('gt-locked'), field: !!start?.closest(FIELD), scroller, noTouch })) e.preventDefault();
  }, { capture: true, passive: false });
  // iOS pinch on a locked page (Safari's own gesture events)
  addEventListener('gesturestart', e => { if (root.classList.contains('gt-locked')) e.preventDefault(); }, { passive: false });
  // iOS scrolls a locked page to show a focused field and may leave it there
  addEventListener('focusout', () => setTimeout(() => {
    if (root.classList.contains('gt-locked') && !document.activeElement?.matches?.(FIELD) && (scrollX || scrollY)) scrollTo(0, 0);
  }, 100));
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
}
