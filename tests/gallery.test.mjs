import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaults, readState, writeState, query, tagsOf, readView, withView, scrollKey, unfiltered, moods, firstSentence, techTags, interleave, isPlay, PLAY_EVERY, ratingOf, RATING_MAX, pack } from '../core/gallery.js';

const { projects } = JSON.parse(readFileSync(new URL('../data/lab-projects.json', import.meta.url), 'utf8'));
const ids = (patch, lang) => query(projects, { ...defaults, ...patch }, lang).items.map(p => p.slug);

test('default shows everything: own projects newest first, play items spread among them', () => {
  const list = query(projects, defaults).items;
  assert.equal(list.length, projects.length);
  assert.equal(ids({})[0], 'bookmark-tagger', 'the newest own project leads, not the games added the same day');
  assert.ok(!isPlay(list[0]) && !isPlay(list[1]), 'the list opens with own projects');
  // own projects keep their real dates in order (newest first, undated after)
  const own = list.filter(p => !isPlay(p)).map(p => p.added ?? '');
  assert.deepEqual(own, [...own].sort().reverse());
  // play items keep their order in data/lab-projects.json
  assert.deepEqual(list.filter(isPlay).map(p => p.slug), projects.filter(isPlay).map(p => p.slug));
  // never two play items side by side while own projects remain
  const lastOwn = list.findLastIndex(p => !isPlay(p));
  for (let i = 1; i <= lastOwn; i++) assert.ok(!(isPlay(list[i]) && isPlay(list[i - 1])), `${list[i - 1].slug} and ${list[i].slug} touch`);
});
test('play items carry no date: they take no part in the date order', () => {
  for (const p of projects.filter(isPlay)) assert.equal(p.added, undefined, `${p.slug}: the date belongs in its README`);
  const dated = projects.map(p => (isPlay(p) ? { ...p, added: '2099-01-01' } : p));
  assert.deepEqual(query(dated, defaults).items.map(p => p.slug), ids({}), 'even with a date written, play items do not jump to the top');
});
test('interleave: one play item after every two own projects, tighter only when needed', () => {
  const R = n => Array.from({ length: n }, (_, i) => ({ slug: `r${i + 1}`, category: 'tool' }));
  const P = n => Array.from({ length: n }, (_, i) => ({ slug: `p${i + 1}`, category: 'play' }));
  const run = (r, p, every) => interleave([...P(p), ...R(r)], every).map(x => x.slug).join(' ');
  assert.equal(PLAY_EVERY, 2);
  assert.equal(run(6, 2), 'r1 r2 p1 r3 r4 p2 r5 r6');
  assert.equal(run(5, 4), 'r1 r2 p1 r3 p2 r4 p3 r5 p4', 'the gap closes late so play items never touch');
  assert.equal(run(2, 4), 'r1 p1 r2 p2 p3 p4', 'only play items beyond the own projects close the list together');
  assert.equal(run(0, 2), 'p1 p2');
  assert.equal(run(3, 0), 'r1 r2 r3');
  assert.equal(run(9, 2, 3), 'r1 r2 r3 p1 r4 r5 r6 p2 r7 r8 r9');
  assert.equal(run(6, 2), interleave(interleave([...P(2), ...R(6)])).map(x => x.slug).join(' '), 'running it twice changes nothing');
});
test('sorting by name is a plain name order, play items included', () => {
  const byName = query(projects, { ...defaults, sort: 'name' }, 'en').items.map(p => p.title.en);
  assert.deepEqual(byName, [...byName].sort((a, b) => a.localeCompare(b, 'en')));
});
test('search covers both languages and tags', () => {
  assert.deepEqual(ids({ q: '注音' }), ['shunda']);
  assert.deepEqual(ids({ q: 'ZHUYIN offline' }), ['shunda']);
  assert.ok(ids({ q: 'tkinter' }).includes('infinity-treeview'));
});
test('search also reads the blurb and a collection\'s members, so a tool\'s name finds the collection it lives in', () => {
  assert.deepEqual(ids({ q: 'git helper pro' }), ['tool-zoo']);
  assert.deepEqual(ids({ q: '影片下載器' }), ['tool-zoo']);
  const list = [{ slug: 'a', title: { zh: '甲', en: 'A' }, summary: { zh: '一', en: 'one' }, tags: [], category: 'tool', blurb: { zh: '為了通勤', en: 'for the commute' } },
    { slug: 'b', title: { zh: '乙', en: 'B' }, summary: { zh: '二', en: 'two' }, tags: [], category: 'tool', blurb: null, members: [{ slug: 'm', title: { zh: '小鎚子', en: 'Hammer' }, tags: ['Rust'] }] }];
  const find = q => query(list, { ...defaults, q }).items.map(p => p.slug);
  assert.deepEqual(find('commute'), ['a']);
  assert.deepEqual(find('hammer'), ['b']);
  assert.deepEqual(find('rust'), ['b']);
  assert.deepEqual(find('nothing'), []);
});
test('topic is a filter like the category: each facet counts what picking it would show', () => {
  const ai = query(projects, { ...defaults, topic: 'ai' });
  assert.ok(ai.items.length > 0 && ai.items.every(p => p.topics?.includes('ai')));
  assert.equal(ai.counts.all, ai.items.length, 'category counts follow the topic');
  assert.equal(ai.counts.play, undefined, 'no game is in a topic');
  for (const [id, n] of Object.entries(ai.counts)) if (id !== 'all') assert.equal(query(projects, { ...defaults, topic: 'ai', category: id }).items.length, n, id);
  // topic counts ignore the chosen topic but follow the category, the tag and the search
  assert.deepEqual(ai.topics, query(projects, defaults).topics);
  const tools = query(projects, { ...defaults, category: 'tool' });
  for (const [id, n] of Object.entries(tools.topics)) assert.equal(query(projects, { ...defaults, category: 'tool', topic: id }).items.length, n, id);
  assert.deepEqual(query(projects, { ...defaults, category: 'play' }).topics, {});
  assert.deepEqual(query(projects, { ...defaults, topic: 'no-such-topic' }).items, []);
  // the default order still spreads nothing odd in: a topic keeps own projects newest first
  const dates = ai.items.map(p => p.added ?? '');
  assert.deepEqual(dates, [...dates].sort().reverse());
});
test('category counts ignore the chosen category but follow the search', () => {
  const result = query(projects, { ...defaults, category: 'play', tag: 'WebGL' });
  assert.deepEqual(result.items.map(p => p.slug), ['sky-hop', 'tiny-drive', 'paper-boat', 'snack-train', 'sprout-crew', 'castle-clash', 'egg-kitchen', 'nest-escape', 'castle-realm'], 'only play items: their order in the data');
  assert.deepEqual(result.counts, { all: result.items.length + 1, play: result.items.length, sim: 1 }, 'counts ignore the chosen category: the WebGL simulator (4d-slicer) is counted under sim');
});
test('state round-trips through the URL and keeps other params', () => {
  const state = { q: 'a b', category: 'tool', tag: 'Python', sort: 'name', topic: 'ai' };
  assert.deepEqual(readState(writeState(state, '?lang=en')), state);
  assert.deepEqual(readState('?topic=code&lang=en'), { ...defaults, topic: 'code' }, 'links from a topic page (gallery.html?topic=<id>) still work');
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
  assert.equal(scrollKey('/gallery.html', '?category=tool&view=synox'), scrollKey('/gallery.html', '?category=tool'));
  assert.notEqual(scrollKey('/gallery.html', '?category=tool'), scrollKey('/gallery.html', ''));
});

// ---- the two moods of the works page ----
test('the page is unfiltered only without search, category, tag or topic; sort does not count', () => {
  assert.equal(unfiltered(defaults), true);
  assert.equal(unfiltered({ ...defaults, sort: 'name' }), true);
  assert.equal(unfiltered({ ...defaults, q: '  ' }), true, 'blank search is no search');
  assert.equal(unfiltered({ ...defaults, q: 'py' }), false);
  assert.equal(unfiltered({ ...defaults, category: 'tool' }), false);
  assert.equal(unfiltered({ ...defaults, tag: 'Python' }), false);
  assert.equal(unfiltered({ ...defaults, topic: 'ai' }), false);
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
test('in the default order the free mood spreads the play items again', () => {
  const { hard, free } = moods(query(projects, defaults).items, { interleaved: true });
  assert.ok(hard.every(p => !isPlay(p)));
  assert.deepEqual(free.map(p => p.slug), interleave(free).map(p => p.slug), 'already spread');
  assert.ok(!isPlay(free[0]), 'starts with an own project');
  const own = free.filter(p => !isPlay(p)).length, play = free.length - own;
  if (own - 1 >= play) assert.ok(!isPlay(free[1]), 'two own projects first while there are enough of them for the play items');
  const lastOwn = free.findLastIndex(p => !isPlay(p));
  for (let i = 1; i <= lastOwn; i++) assert.ok(!(isPlay(free[i]) && isPlay(free[i - 1])), `${free[i - 1].slug} and ${free[i].slug} touch`);
  const plain = moods([{ slug: 'p', category: 'play' }, { slug: 'r', category: 'tool' }]);
  assert.deepEqual(plain.free.map(p => p.slug), ['p', 'r'], 'without the option the order is left alone (sort by name)');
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
test('the owner\'s rating is a whole number of stars from 1 to RATING_MAX, otherwise nothing is drawn', () => {
  assert.equal(RATING_MAX, 5);
  for (const n of [1, 3, 5]) assert.equal(ratingOf({ rating: n }), n);
  for (const bad of [undefined, null, 0, 6, 2.5, '4', -1]) assert.equal(ratingOf({ rating: bad }), null, `rating ${bad}`);
  assert.equal(ratingOf(null), null);
});

// ---- packing the works grid without empty cells ----
const W = (slug, span = 1, category = 'tool') => ({ slug, span, category });
const packed = (items, cols) => pack(items, cols, { span: x => x.span }).map(x => x.span === x.item.span ? x.item.slug : `${x.item.slug}:${x.span}`).join(' ');
const rowsFull = (plan, cols) => { let used = 0; for (const { span } of plan) { if (used + span > cols) return false; used = (used + span) % cols; } return used === 0; };
test('pack: a wide tile that does not fit waits while a later narrow tile fills the gap', () => {
  assert.equal(packed([W('a'), W('wide', 2), W('b')], 2), 'a b wide', 'two columns: b moves up beside a');
  assert.equal(packed([W('a'), W('b'), W('c'), W('wide', 2), W('d'), W('e')], 4), 'a b c d wide e:2', 'four columns: d fills the row, the last row is stretched');
  assert.equal(packed([W('a'), W('wide', 2), W('b')], 4), 'a wide b', 'it fits: nothing moves');
});
test('pack: the last row and a row nothing can fill are stretched, so no cell is left empty', () => {
  assert.equal(packed([W('a'), W('b'), W('c')], 4), 'a:2 b c', 'the extra column goes to the first narrowest tile');
  assert.equal(packed([W('a')], 4), 'a:4', 'a lone tile takes the whole row');
  assert.equal(packed([W('a'), W('w1', 2), W('w2', 2)], 2), 'a:2 w1 w2', 'only wide tiles left: the short row is stretched');
  assert.equal(packed([W('a'), W('b', 3)], 2), 'a:2 b:2', 'a span wider than the grid is capped');
  assert.equal(packed([W('a'), W('w', 2), W('b')], 1), 'a w:1 b', 'one column: everything one wide, order kept');
});
test('pack: prefers a tile that keeps two play items apart', () => {
  const items = [W('r1'), W('r2'), W('p1', 1, 'play'), W('wide', 2), W('p2', 1, 'play'), W('r3')];
  assert.equal(packed(items, 2), 'r1 r2 p1 r3 wide p2:2', 'two columns: r3, not p2, moves up beside p1');
  const three = [W('r1'), W('r2'), W('p1', 1, 'play'), W('wide', 2), W('p2', 1, 'play'), W('r3'), W('r4')];
  assert.equal(packed(three, 4), 'r1 r2 p1 r3 wide p2 r4', 'r3 fills the row instead of p2, which would sit beside p1');
});
test('pack: the real works page leaves no empty cell at 4, 2 and 1 columns and keeps every tile once', () => {
  const { free } = moods(query(projects, defaults).items, { interleaved: true });
  for (const cols of [4, 2, 1]) {
    const plan = pack(free, cols, { span: p => p.focus || p.members?.length ? 2 : 1 });
    assert.equal(plan.length, free.length);
    assert.deepEqual(new Set(plan.map(x => x.item)), new Set(free));
    assert.ok(rowsFull(plan, cols), `${cols} columns: every row full`);
  }
});
