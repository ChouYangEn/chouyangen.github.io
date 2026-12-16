import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: k => { mem.delete(k); },
};
const { loadSave, writeSave, clearSave, SAVE_PREFIX, MAX_BYTES } = await import('../games/shared/save.js');

test('a save round-trips and can be cleared', () => {
  assert.equal(loadSave('nest-escape'), null);
  assert.equal(writeSave('nest-escape', { cleared: [1, 2] }), true);
  assert.deepEqual(loadSave('nest-escape'), { cleared: [1, 2] });
  clearSave('nest-escape');
  assert.equal(loadSave('nest-escape'), null);
});

test('bad slugs, bad data and damaged storage give no save', () => {
  assert.equal(writeSave('../x', { a: 1 }), false);
  assert.equal(writeSave('ok', null), false);
  mem.set(SAVE_PREFIX + 'ok', '{not json');
  assert.equal(loadSave('ok'), null);
  mem.set(SAVE_PREFIX + 'ok', JSON.stringify({ v: 2, data: {} }));
  assert.equal(loadSave('ok'), null);
  assert.equal(writeSave('ok', { big: 'x'.repeat(MAX_BYTES) }), false);
});
