// 文章圖片燈箱的純邏輯（core/lightbox.js）：換張頭尾相接、按鍵、手指滑動、哪些圖可以點開、兩種尺寸、「第 n / 共 m 張」。
// 畫面（layout/lightbox.js）另外用瀏覽器實測；這裡鎖住它依賴的判斷，以及文章頁真的有接上。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stepIndex, keyAction, swipeAction, SWIPE, isSvgUrl, isImageUrl, opensImage, sizes, zoomScroll, counterText } from '../core/lightbox.js';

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

test('zooming keeps the clicked point under the pointer and never scrolls past the edges', () => {
  assert.deepEqual(zoomScroll({ rx: 0.5, ry: 0.5, px: 500, py: 400, w: 2000, h: 1600, boxW: 1000, boxH: 800 }), { left: 500, top: 400 });
  assert.deepEqual(zoomScroll({ rx: 0, ry: 0, px: 300, py: 300, w: 2000, h: 1600, boxW: 1000, boxH: 800 }), { left: 0, top: 0 }, 'not before the start');
  assert.deepEqual(zoomScroll({ rx: 1, ry: 1, px: 0, py: 0, w: 2000, h: 1600, boxW: 1000, boxH: 800 }), { left: 1000, top: 800 }, 'not past the end');
  assert.deepEqual(zoomScroll({ rx: 0.5, ry: 0.5, px: 10, py: 10, w: 500, h: 500, boxW: 1000, boxH: 800 }), { left: 0, top: 0 }, 'smaller than the box: no scrolling');
});

test('the counter reads "第 n / 共 m 張" and "n of m"', () => {
  assert.equal(counterText('zh', 1, 7), '第 1 / 共 7 張');
  assert.equal(counterText('en', 3, 7), '3 of 7');
});

test('the post page wires the viewer to the text only, and every word of it is in both languages', async () => {
  const post = readFileSync(new URL('../layout/post.js', import.meta.url), 'utf8');
  assert.match(post, /import \{ mountLightbox \} from '\.\/lightbox\.js'/);
  assert.match(post, /bodyTile\.replaceChildren\(prose\);\n\s*mountLightbox\(site, prose\)/, 'only the rendered text, after it is in the page');
  const viewer = readFileSync(new URL('../layout/lightbox.js', import.meta.url), 'utf8');
  assert.doesNotMatch(viewer, /innerHTML|fetch\(|https?:\/\/(?!www\.w3\.org\/2000\/svg)/, 'no innerHTML and nothing fetched from outside the site');
  const { copy } = await import('../layout/chapters/copy.js');
  const keys = [...viewer.matchAll(/'(lb[A-Z]\w*)'/g)].map(m => m[1]);
  assert.ok(keys.length >= 8);
  for (const k of new Set(keys)) assert.ok(copy[k]?.zh && copy[k]?.en, `copy.${k} has zh and en`);
  const css = readFileSync(new URL('../layout/chapters.css', import.meta.url), 'utf8');
  assert.match(css, /\.lb-img\[src\*="\/assets\/posts\/"\]\[src\*="\/ink-"\]\[src\$="\.svg"\]/, 'ink drawings flip in the dark theme inside the viewer too');
});
