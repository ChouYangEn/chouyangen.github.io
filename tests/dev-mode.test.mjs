// The two viewers (core/dev-mode.js): one flag decides developer or visitor, and switching it tells whoever subscribed.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { getViewer, isDevMode, setDevMode, toggleDevMode, onViewerChange, viewerRender, heartbeat, expireIfStale, STALE_MS, devParam, withoutDevParam } = await import('../core/dev-mode.js');

test('the viewer follows the one flag: visitor until it is on', () => {
  store.clear();
  assert.equal(getViewer(), 'visitor');
  assert.equal(isDevMode(), false);
  setDevMode(true);
  assert.equal(getViewer(), 'developer');
  assert.equal(isDevMode(), true);
  toggleDevMode();
  assert.equal(getViewer(), 'visitor');
});

test('switching tells subscribers the new viewer, only when it changes, until they cancel', () => {
  store.clear();
  const seen = [];
  const off = onViewerChange(v => seen.push(v));
  setDevMode(true);
  setDevMode(true);          // no change, no event
  toggleDevMode();
  off();
  setDevMode(true);          // cancelled: not heard
  assert.deepEqual(seen, ['developer', 'visitor']);
});

test('viewerRender draws once now, then again on every switch', () => {
  store.clear();
  const seen = [];
  const off = viewerRender(v => seen.push(v));
  setDevMode(true);
  off();
  setDevMode(false);
  assert.deepEqual(seen, ['visitor', 'developer']);
});

test('without storage the viewer is a visitor and nothing throws', () => {
  const keep = globalThis.localStorage;
  globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  try {
    assert.equal(getViewer(), 'visitor');
    assert.equal(setDevMode(true), true);
  } finally { globalThis.localStorage = keep; }
});

// Reopening the site resets to visitor: every open page writes a heartbeat while in developer mode; a page that loads and finds the flag on
// but the last heartbeat older than STALE_MS (no page alive) turns the flag off. Time is passed in.
test('a stale heartbeat means the site was reopened: back to visitor', () => {
  store.clear();
  setDevMode(true);
  heartbeat(1_000_000);
  const seen = [];
  const off = onViewerChange(v => seen.push(v));
  assert.equal(expireIfStale(1_000_000 + STALE_MS + 1), true);
  off();
  assert.equal(getViewer(), 'visitor');
  assert.deepEqual(seen, ['visitor']);
});

test('a fresh heartbeat (another tab alive, or the page just switched) keeps the developer', () => {
  store.clear();
  setDevMode(true);
  heartbeat(1_000_000);
  assert.equal(expireIfStale(1_000_000 + 2000), false);
  assert.equal(expireIfStale(1_000_000 + STALE_MS), false);
  assert.equal(getViewer(), 'developer');
});

test('developer flag with no heartbeat at all counts as stale', () => {
  store.clear();
  store.set('dev-mode', '1');
  assert.equal(expireIfStale(5_000_000), true);
  assert.equal(getViewer(), 'visitor');
});

test('no heartbeat is written for a visitor, and a visitor is never "expired"', () => {
  store.clear();
  assert.equal(heartbeat(1_000_000), false);
  assert.equal(store.has('dev-mode-seen'), false);
  setDevMode(true);
  setDevMode(false);
  store.delete('dev-mode-seen');
  assert.equal(heartbeat(2_000_000), false);
  assert.equal(store.has('dev-mode-seen'), false);
  assert.equal(expireIfStale(9_000_000), false);
});

test('turning developer mode on writes a heartbeat right away', () => {
  store.clear();
  setDevMode(true);
  assert.ok(Number(store.get('dev-mode-seen')) > 0);
  assert.equal(expireIfStale(Date.now()), false);
});

// The plain way in and out: ?dev=1 / ?dev=0 in the URL; anything else leaves the flag alone. The parameter is then taken out of the URL.
test('?dev=1 means developer, ?dev=0 visitor, anything else is ignored', () => {
  assert.equal(devParam('?dev=1'), true);
  assert.equal(devParam('?lang=en&dev=1'), true);
  assert.equal(devParam('dev=0'), false);
  assert.equal(devParam('?dev=0&lang=zh'), false);
  assert.equal(devParam(''), null);
  assert.equal(devParam('?lang=en'), null);
  assert.equal(devParam('?dev=yes'), null);
  assert.equal(devParam('?dev'), null);
});

test('the dev parameter is taken out of the URL, other parameters and the hash stay', () => {
  assert.equal(withoutDevParam('https://x.test/index.html?dev=1'), 'https://x.test/index.html');
  assert.equal(withoutDevParam('https://x.test/index.html?dev=1&lang=en#top'), 'https://x.test/index.html?lang=en#top');
  assert.equal(withoutDevParam('https://x.test/post.html?id=a&dev=0'), 'https://x.test/post.html?id=a');
});
