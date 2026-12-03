import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaults, readState, writeState, query, tagsOf } from '../core/gallery.js';

const { projects } = JSON.parse(readFileSync(new URL('../data/lab-projects.json', import.meta.url), 'utf8'));
const ids = (patch, lang) => query(projects, { ...defaults, ...patch }, lang).items.map(p => p.slug);

test('default shows everything, newest first', () => {
  assert.equal(ids({}).length, projects.length);
  assert.equal(ids({})[0], 'guitar');
});
test('search covers both languages and tags', () => {
  assert.deepEqual(ids({ q: '注音' }), ['shunda']);
  assert.deepEqual(ids({ q: 'ZHUYIN offline' }), ['shunda']);
  assert.ok(ids({ q: 'tkinter' }).includes('infinity-treeview'));
});
test('category counts ignore the chosen category but follow the search', () => {
  const result = query(projects, { ...defaults, category: 'play', tag: 'web' });
  assert.deepEqual(result.items.map(p => p.slug), ['catch-star']);
  assert.deepEqual(result.counts, { all: 2, tool: 1, play: 1 });
});
test('state round-trips through the URL and keeps other params', () => {
  const state = { q: 'a b', category: 'tool', tag: 'Python', sort: 'name' };
  assert.deepEqual(readState(writeState(state, '?lang=en')), state);
  assert.match(writeState(state, '?lang=en'), /lang=en/);
  assert.equal(writeState(defaults), '');
  assert.equal(readState('?sort=bogus').sort, 'newest');
});
test('tags are counted', () => {
  assert.equal(tagsOf(projects)[0].tag, 'Python');
});
