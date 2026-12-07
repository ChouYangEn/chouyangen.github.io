import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaults, readState, writeState, query, tagsOf, readView, withView, scrollKey, unfiltered, moods, firstSentence, techTags } from '../core/gallery.js';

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
  assert.deepEqual(result.items.map(p => p.slug), ['tiny-drive', 'paper-boat', 'sky-hop', '4d-slicer', 'sprout-crew', 'snack-train']);
  assert.deepEqual(result.counts, { all: 6, play: 6 });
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

// ---- the two moods of the works page ----
test('the page is unfiltered only without search, category or tag; sort does not count', () => {
  assert.equal(unfiltered(defaults), true);
  assert.equal(unfiltered({ ...defaults, sort: 'name' }), true);
  assert.equal(unfiltered({ ...defaults, q: '  ' }), true, 'blank search is no search');
  assert.equal(unfiltered({ ...defaults, q: 'py' }), false);
  assert.equal(unfiltered({ ...defaults, category: 'tool' }), false);
  assert.equal(unfiltered({ ...defaults, tag: 'Python' }), false);
});
test('moods split featured from the rest and keep the order', () => {
  const list = [{ slug: 'a', focus: true }, { slug: 'b' }, { slug: 'c', focus: true }, { slug: 'd', focus: false }];
  const { hard, free } = moods(list);
  assert.deepEqual(hard.map(p => p.slug), ['a', 'c']);
  assert.deepEqual(free.map(p => p.slug), ['b', 'd']);
  const real = moods(query(projects, defaults).items);
  assert.equal(real.hard.length + real.free.length, projects.length);
  assert.ok(real.hard.every(p => p.focus) && real.free.every(p => !p.focus));
});
test('first sentence: Chinese and English, closing quotes, no sentence end', () => {
  assert.equal(firstSentence('用了一陣子後選字越用越差。用詞庫複本重現。'), '用了一陣子後選字越用越差。');
  assert.equal(firstSentence('它回「已記下。」後來才發現。'), '它回「已記下。」');
  assert.equal(firstSentence('A model said "noted" in 3 of 9 trials. Cards stop it.'), 'A model said "noted" in 3 of 9 trials.');
  assert.equal(firstSentence('Costs 0.5 s per call. Then more.'), 'Costs 0.5 s per call.', 'a decimal point is not a sentence end');
  assert.equal(firstSentence('It said "done." Nothing ran.'), 'It said "done."');
  assert.equal(firstSentence('  no end here  '), 'no end here');
  assert.equal(firstSentence(null), '');
  for (const p of projects.filter(p => p.focus && p.deep?.hardest)) {
    for (const lang of ['zh', 'en']) {
      const line = firstSentence(p.deep.hardest[lang]);
      assert.ok(line && p.deep.hardest[lang].startsWith(line), `${p.slug} ${lang}: the line is the start of the original text`);
    }
  }
});
test('tech tags drop what repeats the type or category and keep at most n', () => {
  assert.deepEqual(techTags({ type: 'game', category: 'play', tags: ['game', 'WebGL'] }), ['WebGL']);
  assert.deepEqual(techTags({ type: 'repo', category: 'tool', tags: ['Python', 'FastAPI', 'LINE'] }), ['Python', 'FastAPI']);
  assert.deepEqual(techTags({ type: 'repo', category: 'tool', tags: ['Python', 'FastAPI', 'LINE'] }, 3), ['Python', 'FastAPI', 'LINE']);
  assert.deepEqual(techTags({ type: 'repo' }), []);
});
