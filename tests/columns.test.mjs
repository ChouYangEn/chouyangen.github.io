// 專欄（data/columns.json）：core/columns.js 的整理與定位、tools/content.mjs 的檢查，以及網站上真的那一份。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildColumns, episodeOf, epLabel, columnsFor, isPublicSeries, readOpen, withOpen, readProgress, readIds, withExpand, allSeriesHref, columnView, seriesHref, pendingSeriesIds } from '../core/columns.js';
import { buildPosts } from '../core/posts.js';
import { read, format, validate, validateColumns, FILES } from '../tools/content.mjs';

const post = (id, order, extra = {}) => ({ id, kind: 'research', status: 'planned', title: { zh: `第 ${order} 篇`, en: null }, summary: null,
  date: null, topics: [], tags: [], langs: [], refs: { projects: [], posts: [] }, series: { id: 's', order }, ...extra });
const series = (extra = {}) => ({ id: 's', title: { zh: '系列', en: 'Series' }, dek: null, intro: { zh: '介紹', en: 'Intro' }, status: 'ongoing',
  episodes: ['a', 'b', 'c'], ...extra });
const raw = () => ({ posts: [post('a', 1), post('b', 2), post('c', 3)] });

test('series keep their episode order and skip what is not on the site', () => {
  const posts = buildPosts({ posts: [post('a', 1, { status: 'published', date: '2026-12-01', langs: ['zh'] }), post('b', 2), post('c', 3, { status: 'draft' })] });
  const [s, ...rest] = buildColumns({ series: [series(), series({ id: 'empty', episodes: ['nope'] }), { id: 'x', title: { zh: '' } }] }, posts);
  assert.equal(rest.length, 0);
  assert.deepEqual(s.episodes.map(p => p.id), ['a', 'b']);
  assert.equal(s.title.en, 'Series');
  assert.equal(s.dek, null);
  assert.deepEqual(buildColumns(null, posts), []);
});

test('an episode knows its series, number and neighbours', () => {
  const posts = buildPosts(raw());
  const columns = buildColumns({ series: [series()] }, posts);
  const b = episodeOf(columns, posts.find(p => p.id === 'b'));
  assert.equal(b.series.id, 's');
  assert.deepEqual([b.n, b.total, b.prev.id, b.next.id], [2, 3, 'a', 'c']);
  const a = episodeOf(columns, posts.find(p => p.id === 'a'));
  assert.equal(a.prev, null);
  assert.equal(episodeOf(columns, { id: 'other' }), null);
  assert.equal(epLabel(3), 'Ep.03');
});

test('the checker wants episodes that exist and point back to their series in order', () => {
  assert.deepEqual(validateColumns({ series: [series()] }, raw()), []);
  assert.match(validateColumns({}, raw()).join('\n'), /格式壞了/);
  const p = raw();
  p.posts[1].series.order = 5;
  p.posts.push(post('d', 4));
  const errors = validateColumns({ series: [series({ id: 's', status: 'paused', title: { zh: '系列', en: '' }, episodes: ['a', 'b', 'c', 'zz'], extra: 1 }),
    series({ id: 's', episodes: ['a'] })] }, p).join('\n');
  for (const part of ['代號要是獨一無二', '標題要中英文都填', '狀態要是 ongoing', '不認得的欄位 extra', '「b」：這篇文章的 series 要寫 \\{ "id": "s", "order": 2 \\}',
    '「zz」：posts.json 裡沒有這篇文章', '一篇只能在一個系列', '文章「第 4 篇」：series 指到系列「s」']) assert.match(errors, new RegExp(part));
  assert.match(validateColumns({ series: [series({ episodes: [] })] }, raw()).join('\n'), /單集（episodes）要是一個不空/);
  const orphan = raw();
  orphan.posts.push(post('e', 1, { series: { id: 'ai-path', order: 1 } }));
  assert.match(validateColumns({ series: [series()] }, orphan).join('\n'), /文章「第 1 篇」：series 只用在專欄，data\/columns\.json 沒有系列「ai-path」/);
});

test('the site\'s own columns.json is valid, formatted, and its page sits right after writing', () => {
  const columns = read('columns');
  assert.equal(format('columns', columns), readFileSync(FILES.columns, 'utf8').replace(/\r\n/g, '\n'));   // a Windows checkout (core.autocrlf) has CRLF
  assert.deepEqual(validateColumns(columns, read('posts')), []);
  const site = read('site');
  assert.deepEqual(validate(site, read('projects')), []);
  const ids = site.pages.map(p => p.id);
  assert.equal(ids.indexOf('column'), ids.indexOf('writing') + 1);
  const page = site.pages.find(p => p.id === 'column');
  assert.deepEqual([page.file, page.needs, page.label.zh, page.label.en], ['column.html', 'column', '專欄', 'Column']);
  assert.match(readFileSync('layout/chapters.js', 'utf8'), /export const SUPPORTS = \[[^\]]*'column'/);
});

test('a visitor sees only reviewed series with a public episode; the developer sees all', async () => {
  const pub = post('a', 1, { status: 'published', date: '2026-12-01', langs: ['zh'], reviewed: true });
  const hidden = post('b', 2, { status: 'published', date: '2026-12-02', langs: ['zh'], reviewed: false });
  const posts = buildPosts({ posts: [pub, hidden, post('c', 1, { status: 'published', date: '2026-12-03', langs: ['zh'], reviewed: false })] });
  const columns = buildColumns({ series: [series({ episodes: ['a', 'b'] }), series({ id: 'all-hidden', episodes: ['c'] }), series({ id: 'unreviewed', episodes: ['a'], reviewed: false })] }, posts);
  assert.deepEqual(columns.map(s => [s.id, s.reviewed, isPublicSeries(s)]), [['s', true, true], ['all-hidden', true, false], ['unreviewed', false, false]]);
  assert.equal(columnsFor(columns, 'developer'), columns);
  const seen = columnsFor(columns, 'visitor');
  assert.deepEqual(seen.map(s => [s.id, s.episodes.map(p => p.id)]), [['s', ['a']]]);
  assert.equal(columns[0].episodes.length, 2);   // the developer's list is untouched
  assert.deepEqual(validateColumns({ series: [series({ reviewed: false })] }, raw()), []);
  assert.match(validateColumns({ series: [series({ reviewed: 'no' })] }, raw()).join('\n'), /reviewed 只能是 true 或 false/);
});

test('the open series live in ?open=a,b and read progress counts published episodes only', () => {
  assert.deepEqual(readOpen('?open=a,b,a,,%20c'), ['a', 'b', 'c']);
  assert.deepEqual(readOpen(''), []);
  assert.equal(withOpen('?lang=en&open=x', ['a', 'b']), 'lang=en&open=a,b');
  assert.equal(withOpen('?lang=en&open=x', []), 'lang=en');
  const s = { episodes: [{ id: 'a' }, { id: 'b' }, { id: 'c', planned: true }] };
  assert.deepEqual(readProgress(s, ['a', 'c', 'zz']), { read: 1, total: 2 });
  assert.deepEqual(readProgress(s, null), { read: 0, total: 2 });
});

test('the menu keeps what is open in ?expand= and never writes ?open=, so a reload stays the menu', () => {
  assert.deepEqual(readIds('?expand=b,a,b', 'expand'), ['b', 'a']);
  assert.equal(withExpand('?lang=en&open=x&theme=mint', ['a', 'b']), 'lang=en&theme=mint&expand=a,b');
  assert.equal(withExpand('?lang=en&expand=a', []), 'lang=en');
  assert.equal(allSeriesHref('?lang=en&open=a,b&expand=c&theme=mint'), 'column.html?lang=en&theme=mint');
  assert.equal(allSeriesHref('?open=a'), 'column.html');
  assert.equal(allSeriesHref(''), 'column.html');
});

test('a ?open= link that names a series this reader can see is the focus view; anything else is the menu', () => {
  const ids = ['a', 'b', 'c'];
  assert.deepEqual(columnView('?open=b', '', ids), { mode: 'focus', open: ['b'], scrollTo: null, missing: false });
  assert.deepEqual(columnView('?open=c,zz,a', '', ids), { mode: 'focus', open: ['c', 'a'], scrollTo: null, missing: false });   // unknown ids dropped, order kept
  assert.deepEqual(columnView('?open=b', '#b', ids), { mode: 'focus', open: ['b'], scrollTo: 'b', missing: false });   // what seriesHref writes
  assert.deepEqual(columnView('?open=b', '#a', ids).open, ['b', 'a']);
  // nothing the reader can see (not found, or not public for a visitor, whose list has no such id): the menu, with a note
  assert.deepEqual(columnView('?open=zz', '', ids), { mode: 'menu', open: [], scrollTo: null, missing: true });
  assert.deepEqual(columnView('?open=a', '', []), { mode: 'menu', open: [], scrollTo: null, missing: true });
  // the plain menu: ?expand= (what a click writes) and a #<id> anchor open series there, without a note
  assert.deepEqual(columnView('', '', ids), { mode: 'menu', open: [], scrollTo: null, missing: false });
  assert.deepEqual(columnView('?expand=c,zz', '#a', ids), { mode: 'menu', open: ['c', 'a'], scrollTo: 'a', missing: false });
  assert.deepEqual(columnView('?expand=a', '#%E0%A4%A', ids), { mode: 'menu', open: ['a'], scrollTo: null, missing: false });   // a broken anchor is ignored
  // the link the series bar on a post and the project page use opens that series in focus
  const href = seriesHref({ id: 'b', place: 'column' });
  const [search, hash] = href.slice('column.html'.length).split('#');
  assert.equal(columnView(search, hash, ids).mode, 'focus');
});

test('a link to a series that exists but is still being reviewed is the pending view (no series name, nothing else); everything else is as before', () => {
  const ids = ['a', 'b'], waiting = ['p', 'q'];
  assert.deepEqual(columnView('?open=p', '', ids, waiting), { mode: 'pending', open: [], scrollTo: null, missing: false, pending: ['p'] });
  assert.deepEqual(columnView('?open=zz,q,p', '', ids, waiting).pending, ['q', 'p']);   // the asked order, unknown ids dropped
  assert.deepEqual(columnView('', '#p', ids, waiting), { mode: 'pending', open: [], scrollTo: null, missing: false, pending: ['p'] });   // an anchor alone
  assert.equal(columnView('?open=p', '#p', ids, waiting).pending.length, 1);   // the same id twice counts once
  assert.equal(columnView('?open=p,b', '', ids, waiting).mode, 'focus');   // something to show wins: the reviewing one is dropped quietly
  assert.equal(columnView('?open=zz', '', ids, waiting).mode, 'menu');   // really missing: the old note
  assert.equal(columnView('?open=zz', '', ids, waiting).missing, true);
  assert.equal(columnView('?open=p', '', ids).mode, 'menu');   // no list given: same as before
  assert.equal(columnView('?expand=p', '', ids, waiting).mode, 'menu');   // ?expand= is the reader's own menu, not a link to one series
  assert.equal(columnView('?open=p', '', ids, []).missing, true);
});

test('pendingSeriesIds: column series that exist but a visitor cannot see yet; never a writing series, a sample, a plan or a developer', () => {
  const raw = { series: [
    { id: 'open', title: { zh: 'o' }, episodes: ['pub', 'wait'] },        // has a public episode: visible, not pending
    { id: 'wait', title: { zh: 'w' }, episodes: ['wait', 'wait2'] },      // only unreviewed episodes: pending
    { id: 'off', title: { zh: 'f' }, episodes: ['pub'], reviewed: false },  // the series itself is switched off: pending
    { id: 'writ', title: { zh: 'x' }, place: 'writing', episodes: ['wait'] },   // a writing series has no place on column.html
    { id: 'smp', title: { zh: 's' }, episodes: ['smp'] },                  // only a sample: counts as not there
    { id: 'plan', title: { zh: 'p' }, episodes: ['plan'] },                // only a planned one: not "being reviewed"
    { id: 'none', title: { zh: 'n' }, episodes: ['nope'] },               // no episode found at all
  ] };
  const posts = buildPosts({ posts: [
    { id: 'pub', kind: 'article', status: 'published', title: { zh: 'pub' }, reviewed: true },
    { id: 'wait', kind: 'article', status: 'published', title: { zh: 'wait' } },
    { id: 'wait2', kind: 'article', status: 'published', title: { zh: 'wait2' }, reviewed: false },
    { id: 'smp', kind: 'article', status: 'published', title: { zh: 'smp' }, sample: true },
    { id: 'plan', kind: 'article', status: 'planned', title: { zh: 'plan' } }] });
  assert.deepEqual(pendingSeriesIds(raw, posts, 'visitor'), ['wait', 'off']);
  assert.deepEqual(pendingSeriesIds(raw, posts, 'developer'), []);
  assert.deepEqual(pendingSeriesIds(null, posts, 'visitor'), []);
  assert.ok(pendingSeriesIds(raw, posts, 'visitor').every(id => typeof id === 'string'), 'ids only, no titles or episodes');
});
