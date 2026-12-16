// 文章圖片燈箱的純邏輯（core/lightbox.js）：換張頭尾相接、按鍵、手指滑動、哪些圖可以點開、兩種尺寸、「第 n / 共 m 張」，
// 以及連續縮放與拖曳：以一點為中心縮放、邊界夾取、雙指捏合、滾輪、拖曳門檻、點兩下、手勢分流。
// 畫面（layout/lightbox.js）另外用瀏覽器實測；這裡鎖住它依賴的判斷，以及文章頁真的有接上。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stepIndex, keyAction, swipeAction, SWIPE, isSvgUrl, isImageUrl, opensImage, sizes, counterText, ZOOM, zoomLimits, clampScale, clampView,
  fitView, zoomAround, zoomAt, panBy, isZoomed, zoomPercent, distance, midpoint, pinchView, wheelFactor, movedPast, isDoubleTap, gestureMode } from '../core/lightbox.js';

test('switching pictures wraps around both ends', () => {
  assert.equal(stepIndex(0, 1, 7), 1);
  assert.equal(stepIndex(6, 1, 7), 0, 'after the last comes the first');
  assert.equal(stepIndex(0, -1, 7), 6, 'before the first comes the last');
  assert.equal(stepIndex(3, -10, 7), 0);
  assert.equal(stepIndex(0, 1, 1), 0, 'one picture stays put');
  assert.equal(stepIndex(2, 1, 0), 0, 'no pictures: 0, never NaN');
  assert.equal(stepIndex(undefined, 1, 3), 1);
});

test('keys: ← → switch, Home End jump, Esc closes; other keys and modified ones are left to the browser', () => {
  const k = (key, extra = {}) => keyAction({ key, ...extra });
  assert.deepEqual(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape', 'Left', 'Right', 'Esc'].map(x => k(x)),
    ['prev', 'next', 'first', 'last', 'close', 'prev', 'next', 'close']);
  assert.equal(k('Tab'), null, 'Tab moves the focus inside the dialog as usual');
  assert.equal(k('Enter'), null);
  assert.equal(k('ArrowLeft', { altKey: true }), null, 'Alt+← is the browser’s back');
  assert.equal(k('ArrowRight', { ctrlKey: true }), null);
  assert.equal(k('ArrowRight', { metaKey: true }), null);
  assert.equal(keyAction(null), null);
});

test('a swipe: sideways enough, straight enough and quick enough; left is next, right is previous', () => {
  assert.equal(swipeAction({ dx: -120, dy: 10, ms: 200 }), 'next');
  assert.equal(swipeAction({ dx: 120, dy: -20, ms: 200 }), 'prev');
  assert.equal(swipeAction({ dx: SWIPE.minDx - 1, dy: 0, ms: 100 }), null, 'too short: a tap or a wobble');
  assert.equal(swipeAction({ dx: 100, dy: 90, ms: 100 }), null, 'too diagonal: scrolling the caption, not switching');
  assert.equal(swipeAction({ dx: 200, dy: 0, ms: SWIPE.maxMs + 1 }), null, 'too slow: a drag, not a swipe');
  assert.equal(swipeAction({ dx: NaN, dy: 0, ms: 10 }), null);
  assert.equal(swipeAction({ dx: 30, dy: 0, ms: 10 }, { minDx: 20, ratio: 1, maxMs: 50 }), 'prev', 'the thresholds can be given');
});

test('which pictures open: a link to the picture itself or to another picture; a link to a page keeps being a link', () => {
  const src = 'https://x.github.io/assets/posts/a/ink-flow.zh.svg';
  assert.equal(opensImage(null, src), true, 'no link: the picture itself opens');
  assert.equal(opensImage(src, src), true, 'the posts write [![alt](x.svg)](x.svg)');
  assert.equal(opensImage(`${src}#top`, src), true);
  assert.equal(opensImage('https://x.github.io/assets/posts/a/big.webp', src), true, 'a thumbnail linking to a larger picture');
  assert.equal(opensImage('https://x.github.io/project.html?slug=a', src), false);
  assert.equal(opensImage('https://example.com/', src), false);
  assert.equal(isSvgUrl(src), true);
  assert.equal(isSvgUrl('a/b.SVG?v=2#x'), true);
  assert.equal(isSvgUrl('a/run.webp'), false);
  assert.deepEqual(['a.webp', 'a.png', 'a.JPG', 'a.jpeg', 'a.gif', 'a.avif', 'a.svg', 'a.html', 'a', null].map(isImageUrl),
    [true, true, true, true, true, true, true, false, false, false]);
});

test('two sizes: a drawing fills the window, a screenshot never grows past its own pixels, zoom is twice the fit or the real size', () => {
  const svg = sizes({ natW: 800, natH: 400, boxW: 1600, boxH: 1000, svg: true });
  assert.deepEqual(svg.fit, { w: 1600, h: 800, scale: 2 }, 'a vector drawing grows to fill the window');
  assert.deepEqual(svg.zoom, { w: 3200, h: 1600, scale: 4 });
  const big = sizes({ natW: 2400, natH: 1500, boxW: 1200, boxH: 800 });
  assert.deepEqual([big.fit.w, big.fit.h, big.fit.scale], [1200, 750, 0.5], 'a large screenshot is shrunk to fit');
  assert.deepEqual(big.zoom, { w: 2400, h: 1500, scale: 1 }, 'zoom shows its real pixels');
  const small = sizes({ natW: 300, natH: 200, boxW: 1200, boxH: 800 });
  assert.equal(small.fit.scale, 1, 'a small screenshot is not blown up to fit');
  assert.equal(small.zoom.scale, 2);
  const tall = sizes({ natW: 1000, natH: 4000, boxW: 1000, boxH: 800, svg: true });
  assert.deepEqual([tall.fit.w, tall.fit.h], [200, 800], 'the height decides for a tall picture');
  assert.equal(sizes({ natW: 0, natH: 100, boxW: 10, boxH: 10 }), null, 'unknown size: leave it to the browser');
  assert.equal(sizes({ natW: 100, natH: 100, boxW: NaN, boxH: 10 }), null);
  assert.equal(sizes({ natW: 1000, natH: 1000, boxW: 1000, boxH: 1000 }).zoom.scale, 2, 'already at its real size: zoom still doubles it');
});

// 圖上的哪一點在框裡的 p 底下：(p - 左上角) / 倍率
const under = (v, p) => ({ x: (p.x - v.x) / v.s, y: (p.y - v.y) / v.s });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
// 一張 2000×1000 的截圖放進 1000×800 的框：適應視窗 0.5 倍
const G = { natW: 2000, natH: 1000, boxW: 1000, boxH: 800, ...zoomLimits(0.5) };

test('keys while zoomed: the arrows move the picture, + = − _ 0 zoom and reset; Home End Esc are the same in both states', () => {
  const z = key => keyAction({ key }, { zoomed: true });
  assert.deepEqual(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].map(z), ['panLeft', 'panRight', 'panUp', 'panDown']);
  assert.deepEqual(['ArrowUp', 'ArrowDown'].map(key => keyAction({ key })), [null, null], 'fitted: ↑ ↓ are not used');
  assert.deepEqual(['+', '=', '-', '_', '0'].map(key => keyAction({ key })), ['zoomIn', 'zoomIn', 'zoomOut', 'zoomOut', 'reset']);
  assert.deepEqual(['Home', 'End', 'Escape'].map(z), ['first', 'last', 'close']);
  assert.equal(keyAction({ key: '+', ctrlKey: true }), null, 'Ctrl + + is the browser’s own zoom');
  assert.equal(keyAction({ key: '+', shiftKey: true }), 'zoomIn', 'Shift is how + is typed on many keyboards');
});

test('zoom limits: from fit to 8 times the fit or 4 times the picture’s own pixels, whichever is more', () => {
  assert.deepEqual(zoomLimits(0.5), { min: 0.5, max: 4 }, 'a large screenshot: up to 4× its pixels');
  assert.deepEqual(zoomLimits(2), { min: 2, max: 16 }, 'a drawing blown up to fit: up to 8× the fit');
  assert.equal(zoomLimits(0), null);
  assert.equal(zoomLimits(NaN), null);
  assert.equal(clampScale(10, { min: 1, max: 4 }), 4);
  assert.equal(clampScale(0.1, { min: 1, max: 4 }), 1);
  for (const fit of [0.1, 0.5, 1, 2, 7]) { const L = zoomLimits(fit); const tap = sizes({ natW: 100, natH: 100, boxW: 100 * fit, boxH: 100 * fit, svg: true }).zoom.scale; assert.ok(tap > L.min && tap <= L.max, `the click size is inside the range (fit ${fit})`); }
});

test('fit centres the picture; a picture larger than the box can never be dragged off it', () => {
  assert.deepEqual(fitView(0.5, G), { s: 0.5, x: 0, y: 150 }, '1000×500 in 1000×800: centred top to bottom');
  const z = { s: 2, x: 0, y: 0 };   // 4000×2000
  assert.deepEqual(panBy(z, 500, 500, G), { s: 2, x: 0, y: 0 }, 'not past the top-left corner');
  assert.deepEqual(panBy(z, -99999, -99999, G), { s: 2, x: -3000, y: -1200 }, 'not past the bottom-right corner');
  assert.deepEqual(panBy(z, -120, -40, G), { s: 2, x: -120, y: -40 }, 'inside the range it follows the pointer');
  const tall = clampView({ s: 1, x: -500, y: 300 }, { natW: 400, natH: 3000, boxW: 1000, boxH: 800 });
  assert.deepEqual(tall, { s: 1, x: 300, y: 0 }, 'narrower than the box: centred that way, clamped the other');
  const out = clampView({ s: 99, x: 0, y: 0 }, G);
  assert.equal(out.s, 4, 'the scale is clamped too when the limits are given');
  // with the view at the start of the move: the empty bands may stay as wide as they were, never wider
  const start = { s: 1, x: 100, y: -50 };   // 2000×1000 with a 100 px band on the left
  assert.deepEqual(panBy(start, 300, 0, G), { s: 1, x: 100, y: -50 }, 'dragging right cannot widen the band');
  assert.deepEqual(panBy(start, -60, 0, G), { s: 1, x: 40, y: -50 }, 'dragging left narrows it, no jump to the edge first');
  assert.deepEqual(panBy(start, -5000, 0, G), { s: 1, x: -1000, y: -50 }, 'and the far edge still holds');
});

test('zooming around a point keeps that point of the picture under the pointer', () => {
  const v = { s: 1, x: -300, y: -100 }, p = { x: 420, y: 333 };
  const z = zoomAround(v, 2.5, p);
  const a = under(v, p), b = under(z, p);
  assert.ok(near(a.x, b.x) && near(a.y, b.y), 'the same picture point before and after');
  // with the limits and edges, away from the edges: still the same point
  const w = zoomAt(v, 1.6, p, G);
  assert.ok(near(under(w, p).x, a.x) && near(under(w, p).y, a.y));
  assert.equal(w.s, 1.6);
  // from fit, zooming in at the middle of the box: the middle of the picture stays in the middle
  const f = fitView(0.5, G), mid = { x: 500, y: 400 };
  const m = zoomAt(f, 3, mid, G);
  assert.deepEqual(under(m, mid), { x: 1000, y: 500 });
  // zooming out past fit stops at fit, centred
  assert.deepEqual(zoomAt(m, 0.01, mid, G), fitView(0.5, G));
  // zooming at a point in the empty band above a fitted picture: the band does not grow (the point is not on the picture), sideways the point is kept
  const e = zoomAt(fitView(0.5, G), 2, { x: 5, y: 5 }, G);
  assert.equal(e.y, 150);
  assert.equal(e.x, -5);
  // a picture narrower than the box: zooming in near its left edge keeps the point, even when the picture just outgrows the box
  const N = { natW: 900, natH: 600, boxW: 1200, boxH: 700, ...zoomLimits(1) };
  let v2 = fitView(1, N);
  const q = { x: v2.x + 90, y: 350 };
  const a2 = under(v2, q);
  for (let k = 0; k < 6; k++) {
    v2 = zoomAt(v2, 1.25, q, N);
    const b2 = under(v2, q);
    assert.ok(near(b2.x, a2.x) && near(b2.y, a2.y), `step ${k}: the point stays`);
    if (k === 1) assert.ok(900 * v2.s > 1200 && v2.x > 0 && v2.x < fitView(1, N).x, 'just wider than the box: a narrower band stays on the left instead of a jump to the edge');
  }
  assert.ok(v2.x < 0, 'zoomed in far enough, the band is gone by itself');
  // and zooming back out ends centred, at fit
  for (let k = 0; k < 12; k++) v2 = zoomAt(v2, 0.8, q, N);
  assert.deepEqual(v2, fitView(1, N));
});

test('two fingers: the scale follows the distance, the point between them stays between them', () => {
  assert.equal(distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.deepEqual(midpoint({ x: 0, y: 10 }, { x: 20, y: 30 }), { x: 10, y: 20 });
  const start = { s: 1, x: -500, y: -100 };
  const a0 = { x: 400, y: 400 }, b0 = { x: 600, y: 400 };
  const a1 = { x: 300, y: 400 }, b1 = { x: 700, y: 400 };   // spread to twice the distance around the same middle
  const v = pinchView(start, [a0, b0], [a1, b1], G);
  assert.equal(v.s, 2);
  assert.deepEqual(under(v, { x: 500, y: 400 }), under(start, { x: 500, y: 400 }), 'the middle point of the picture stays put');
  const moved = pinchView(start, [a0, b0], [{ x: 350, y: 450 }, { x: 550, y: 450 }], G);   // same distance, both fingers moved by (−50, +50)
  assert.deepEqual(moved, { s: 1, x: -550, y: -50 }, 'two fingers moving together carry the picture');
  assert.equal(pinchView(start, [a0, b0], [{ x: 499, y: 400 }, { x: 501, y: 400 }], G).s, 0.5, 'pinched closed: stops at fit');
  assert.deepEqual(pinchView(start, [a0, a0], [a1, b1], G), clampView(start, G), 'two fingers on one spot: nothing to measure');
});

test('the wheel: up zooms in, down zooms out, lines and pages count as pixels, a touchpad pinch (Ctrl) is more sensitive', () => {
  assert.ok(wheelFactor({ deltaY: -100 }) > 1);
  assert.ok(wheelFactor({ deltaY: 100 }) < 1);
  assert.equal(wheelFactor({ deltaY: 0 }), 1);
  assert.equal(wheelFactor({ deltaY: NaN }), 1);
  assert.ok(near(wheelFactor({ deltaY: 100 }) * wheelFactor({ deltaY: -100 }), 1), 'one notch in and one out comes back');
  assert.ok(near(wheelFactor({ deltaY: 3, deltaMode: 1 }), wheelFactor({ deltaY: 48 })), 'three lines = 48 pixels');
  assert.equal(wheelFactor({ deltaY: 5000 }), wheelFactor({ deltaY: ZOOM.wheelMax }), 'one huge event is capped');
  assert.ok(wheelFactor({ deltaY: -10, ctrlKey: true }) > wheelFactor({ deltaY: -10 }), 'pinch deltas are small: more zoom per pixel');
  const notch = wheelFactor({ deltaY: -100 });
  assert.ok(notch > 1.1 && notch < 1.4, 'one mouse notch is a noticeable but small step');
});

test('drag or click, double click, and which gesture a pointer starts', () => {
  assert.equal(movedPast(3, 4), false, 'five pixels is still a click');
  assert.equal(movedPast(4, 4), true);
  assert.equal(movedPast(NaN, 0), false);
  const a = { t: 1000, x: 100, y: 100 };
  assert.equal(isDoubleTap(a, { t: 1200, x: 110, y: 95 }), true);
  assert.equal(isDoubleTap(a, { t: 1000 + ZOOM.doubleTapMs + 1, x: 100, y: 100 }), false, 'too slow: two clicks');
  assert.equal(isDoubleTap(a, { t: 1100, x: 200, y: 100 }), false, 'too far apart: two clicks');
  assert.equal(isDoubleTap(null, a), false);
  assert.equal(gestureMode({ pointers: 2, zoomed: false, pointerType: 'touch' }), 'pinch');
  assert.equal(gestureMode({ pointers: 1, zoomed: true, pointerType: 'touch' }), 'pan', 'zoomed: one finger moves the picture');
  assert.equal(gestureMode({ pointers: 1, zoomed: true, pointerType: 'mouse' }), 'pan');
  assert.equal(gestureMode({ pointers: 1, zoomed: false, pointerType: 'touch' }), 'swipe', 'fitted: one finger switches pictures');
  assert.equal(gestureMode({ pointers: 1, zoomed: false, pointerType: 'pen' }), 'swipe');
  assert.equal(gestureMode({ pointers: 1, zoomed: false, pointerType: 'mouse' }), 'none', 'fitted: a mouse drag does nothing');
});

test('zoomed or not, and the zoom level against the fit', () => {
  assert.equal(isZoomed({ s: 0.5 }, 0.5), false);
  assert.equal(isZoomed({ s: 0.5000001 }, 0.5), false, 'rounding is not zooming');
  assert.equal(isZoomed({ s: 0.6 }, 0.5), true);
  assert.equal(isZoomed(null, 0.5), false);
  assert.equal(zoomPercent(0.5, 0.5), 100);
  assert.equal(zoomPercent(0.75, 0.5), 150);
  assert.equal(zoomPercent(undefined, 0.5), 100);
});

test('the counter reads "第 n / 共 m 張" and "n of m"', () => {
  assert.equal(counterText('zh', 1, 7), '第 1 / 共 7 張');
  assert.equal(counterText('en', 3, 7), '3 of 7');
});

test('the post page wires the viewer to the text only, and every word of it is in both languages', async () => {
  const post = readFileSync(new URL('../layout/post.js', import.meta.url), 'utf8');
  assert.match(post, /import \{ mountLightbox \} from '\.\/lightbox\.js'/);
  assert.match(post, /bodyTile\.replaceChildren\(prose\);\r?\n\s*mountLightbox\(site, prose\)/, 'only the rendered text, after it is in the page');
  const viewer = readFileSync(new URL('../layout/lightbox.js', import.meta.url), 'utf8');
  assert.doesNotMatch(viewer, /innerHTML|fetch\(|https?:\/\/(?!www\.w3\.org\/2000\/svg)/, 'no innerHTML and nothing fetched from outside the site');
  assert.match(viewer, /addEventListener\('wheel', [\s\S]*?\{ passive: false \}\)/, 'the wheel listener can stop the page from scrolling');
  assert.doesNotMatch(viewer, /touchstart|touchmove|touchend/, 'mouse and fingers go through Pointer Events only');
  const { copy } = await import('../layout/chapters/copy.js');
  const keys = [...viewer.matchAll(/'(lb[A-Z]\w*)'/g)].map(m => m[1]);
  assert.ok(keys.length >= 8);
  for (const k of new Set(keys)) assert.ok(copy[k]?.zh && copy[k]?.en, `copy.${k} has zh and en`);
  const css = readFileSync(new URL('../layout/chapters.css', import.meta.url), 'utf8');
  assert.match(css, /\.lb-img\[src\*="\/assets\/posts\/"\]\[src\*="\/ink-"\]\[src\$="\.svg"\]/, 'ink drawings flip in the dark theme inside the viewer too');
  assert.match(css, /\.lb-stage \{[^}]*touch-action: none/, 'fingers on the picture belong to the viewer, not to the page');
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{ \.lb-img\.lb-anim \{ transition/, 'the glide only when motion is welcome');
});
