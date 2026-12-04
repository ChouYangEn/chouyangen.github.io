// 預覽短片的純邏輯（core/preview.js）與 preview 欄位的檢查（tools/content.mjs）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { clipRange, pastEnd, decide, frugal } from '../core/preview.js';
import { read, validate } from '../tools/content.mjs';

test('clip range: start at least 0, end after start and inside the video', () => {
  assert.deepEqual(clipRange({ start: 26, end: 37 }), { start: 26, end: 37 });
  assert.deepEqual(clipRange({ start: 26, end: 37 }, 163), { start: 26, end: 37 });
  assert.deepEqual(clipRange({}), { start: 0, end: null });
  assert.deepEqual(clipRange(null, 10), { start: 0, end: null });
  assert.deepEqual(clipRange({ start: -3, end: null }), { start: 0, end: null });
  assert.deepEqual(clipRange({ start: 5, end: 5 }), { start: 5, end: null }, 'an empty range plays to the end');
  assert.deepEqual(clipRange({ start: 5, end: 99 }, 30), { start: 5, end: null }, 'end past the video: play to its end');
  assert.deepEqual(clipRange({ start: 50, end: 60 }, 20), { start: 19.5, end: null }, 'start past the video: the last half second');
  assert.deepEqual(clipRange({ start: 2, end: 8 }, NaN), { start: 2, end: 8 }, 'duration unknown yet');
});

test('past the end, with a small tolerance; no end means the video decides', () => {
  assert.equal(pastEnd(36.9, { start: 26, end: 37 }), false);
  assert.equal(pastEnd(36.96, { start: 26, end: 37 }), true);
  assert.equal(pastEnd(40, { start: 26, end: 37 }), true);
  assert.equal(pastEnd(9999, { start: 0, end: null }), false);
});

test('hover and keyboard focus play; leaving or ending returns to the still', () => {
  const still = { state: 'still', hasPreview: true, autoplay: true };
  const playing = { ...still, state: 'playing' };
  assert.equal(decide('enter', still), 'play');
  assert.equal(decide('focus', still), 'play');
  assert.equal(decide('enter', playing), 'none', 'already playing');
  for (const event of ['leave', 'blur', 'end', 'hidden', 'other', 'away']) {
    assert.equal(decide(event, playing), 'stop', event);
    assert.equal(decide(event, { ...playing, state: 'loading' }), 'stop', `${event} while loading`);
    assert.equal(decide(event, still), 'none', `${event} when idle does nothing`);
  }
  assert.equal(decide('unknown', playing), 'none');
});

test('clicking: open when playing or with a hover pointer, play first on touch', () => {
  const still = { state: 'still', hasPreview: true, autoplay: true };
  assert.equal(decide('activate', { ...still, input: 'mouse' }), 'open');
  assert.equal(decide('activate', { ...still, input: 'keyboard' }), 'open');
  assert.equal(decide('activate', { ...still, input: 'touch' }), 'play', 'first tap plays');
  assert.equal(decide('activate', { ...still, state: 'loading', input: 'touch' }), 'open', 'second tap opens, even before the video starts');
  assert.equal(decide('activate', { ...still, state: 'playing', input: 'touch' }), 'open');
  assert.equal(decide('activate', { ...still, hasPreview: false, input: 'touch' }), 'open', 'no preview: always open');
});

test('reduced motion or data saver: never autoplay, a click plays, the next click opens', () => {
  const quiet = { state: 'still', hasPreview: true, autoplay: false };
  assert.equal(decide('enter', quiet), 'none');
  assert.equal(decide('focus', quiet), 'none');
  for (const input of ['mouse', 'pen', 'keyboard', 'touch']) assert.equal(decide('activate', { ...quiet, input }), 'play', input);
  assert.equal(decide('activate', { ...quiet, state: 'playing', input: 'mouse' }), 'open');
  assert.equal(decide('enter', { state: 'still', hasPreview: false, autoplay: true }), 'none');
});

test('data saver and slow connections are frugal', () => {
  assert.equal(frugal(undefined), false);
  assert.equal(frugal({ saveData: false, effectiveType: '4g' }), false);
  assert.equal(frugal({ saveData: true, effectiveType: '4g' }), true);
  assert.equal(frugal({ effectiveType: '2g' }), true);
  assert.equal(frugal({ effectiveType: 'slow-2g' }), true);
  assert.equal(frugal({ effectiveType: '3g' }), false);
});

const withPreview = preview => {
  const site = read('site'), data = read('projects');
  data.projects[0].preview = preview;
  return validate(site, data);
};

test('the current preview data is valid; null or missing means no preview', () => {
  assert.ok(read('projects').projects.find(p => p.slug === 'synox').preview);
  assert.deepEqual(withPreview(null), []);
  assert.deepEqual(withPreview(undefined), []);
  assert.deepEqual(withPreview({ src: 'https://cdn.example/clip.webm?v=2', poster: null, start: 0, end: null }), []);
  assert.deepEqual(withPreview({ src: 'apps/synox/media/synox-intro.mp4', poster: null, start: 0, end: 4.5 }), []);
});

test('preview errors are readable Chinese', () => {
  const one = preview => { const errors = withPreview(preview); assert.equal(errors.length, 1, JSON.stringify(errors)); return errors[0]; };
  const good = { src: 'apps/synox/media/synox-intro.mp4', poster: 'apps/synox/media/synox-intro-poster.jpg', start: 2, end: 9 };
  assert.match(one('clip.mp4'), /^作品「SYNOX」：預覽影片的格式壞了/);
  assert.match(one({ ...good, src: '' }), /^作品「SYNOX」的預覽影片：要選一支影片/);
  assert.match(one({ ...good, src: 'apps/synox/index.html' }), /只能用 \.mp4 或 \.webm/);
  assert.match(one({ ...good, src: 'apps/synox/media/clip.mov' }), /只能用 \.mp4 或 \.webm/);
  assert.match(one({ ...good, src: 'javascript:alert(1)//x.mp4' }), /不能用，要是 https:\/\/ 開頭/);
  assert.match(one({ ...good, src: 'http://plain.example/x.mp4' }), /不能用/);
  assert.match(one({ ...good, src: '../outside/x.mp4' }), /不能用/);
  assert.match(one({ ...good, src: 'apps/synox/media/missing.mp4' }), /找不到檔案 apps\/synox\/media\/missing\.mp4/);
  assert.match(one({ ...good, poster: 'apps/synox/media/synox-intro.mp4' }), /靜態圖：要是一張圖片/);
  assert.match(one({ ...good, poster: 'assets/nope.png' }), /的靜態圖：找不到檔案/);
  assert.match(one({ ...good, start: -1 }), /開始秒數要是 0 或更大的數字/);
  assert.match(one({ ...good, start: '5' }), /開始秒數要是 0 或更大的數字/);
  assert.match(one({ ...good, end: 'end' }), /結束秒數要是數字/);
  assert.match(one({ ...good, start: 9, end: 9 }), /結束秒數（9）要比開始秒數（9）大/);
  assert.match(one({ ...good, start: 9, end: 3 }), /結束秒數（3）要比開始秒數（9）大/);
});
