// The two viewers (core/dev-mode.js): one flag decides developer or visitor, and switching it tells whoever subscribed.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { getViewer, isDevMode, setDevMode, toggleDevMode, onViewerChange, viewerRender } = await import('../core/dev-mode.js');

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
