import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaults, readState, writeState, query, tagsOf, readView, withView, scrollKey } from '../core/gallery.js';

const { projects } = JSON.parse(readFileSync(new URL('../data/lab-projects.json', import.meta.url), 'utf8'));
const ids = (patch, lang) => query(projects, { ...defaults, ...patch }, lang).items.map(p => p.slug);

test('default shows everything, newest first', () => {
  assert.equal(ids({}).length, projects.length);
  assert.equal(ids({})[0], 'tiny-drive');
});
test('search covers both languages and tags', () => {
  assert.deepEqual(ids({ q: '注音' }), ['shunda']);
  assert.deepEqual(ids({ q: 'ZHUYIN offline' }), ['shunda']);
  assert.ok(ids({ q: 'tkinter' }).includes('infinity-treeview'));
});
test('category counts ignore the chosen category but follow the search', () => {
  const result = query(projects, { ...defaults, category: 'play', tag: 'WebGL' });
  assert.deepEqual(result.items.map(p => p.slug), ['tiny-drive', 'paper-boat', 'sky-hop', 'sprout-crew', 'snack-train']);
  assert.deepEqual(result.counts, { all: 5, play: 5 });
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
test('the viewer param is added and removed without touching filters or language', () => {
  const search = writeState({ ...defaults, category: 'tool', q: 'a b' }, '?lang=en');
  const opened = withView(search, 'synox');
  assert.equal(readView(opened), 'synox');
  assert.deepEqual(readState(opened), { ...defaults, category: 'tool', q: 'a b' });
  assert.equal(withView(opened, null), search, 'closing gives back the same URL');
  assert.equal(withView('?view=synox', null), '');
  assert.equal(readView('?view=Bad%20Slug'), null);
  assert.equal(readView(''), null);
  assert.equal(readState(writeState({ ...defaults, tag: 'web' }, opened)).tag, 'web', 'filter changes keep the viewer open');
  assert.equal(readView(writeState({ ...defaults, tag: 'web' }, opened)), 'synox');
});
test('the scroll key ignores the viewer but not the filters', () => {
  assert.equal(scrollKey('/lab/a/gallery.html', '?category=tool&view=synox'), scrollKey('/lab/a/gallery.html', '?category=tool'));
  assert.notEqual(scrollKey('/lab/a/gallery.html', '?category=tool'), scrollKey('/lab/a/gallery.html', ''));
});
