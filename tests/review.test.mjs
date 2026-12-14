// 審核（reviewed）的判定只有一處：core/posts.js 的 isReviewed／REVIEWED_DEFAULT。這裡鎖住現行行為：
// 文章沒寫＝未審（訪客看不到），系列沒寫＝已審。要改預設只改 REVIEWED_DEFAULT，並同步改這個測試。
import test from 'node:test';
import assert from 'node:assert/strict';
import { REVIEWED_DEFAULT, isReviewed, buildPosts, isPublicPost, postsFor } from '../core/posts.js';
import { buildColumns, isPublicSeries, columnsFor } from '../core/columns.js';
import { read } from '../tools/content.mjs';

const post = (id, extra = {}) => ({ id, kind: 'article', status: 'published', title: { zh: id, en: null }, date: '2026-12-01', langs: ['zh'], ...extra });
const series = (id, episodes, extra = {}) => ({ id, title: { zh: id, en: id }, status: 'ongoing', episodes, ...extra });

test('the defaults: a post without reviewed is not reviewed, a series without it is', () => {
  assert.deepEqual(REVIEWED_DEFAULT, { post: false, series: true });
  assert.ok(Object.isFrozen(REVIEWED_DEFAULT));
  for (const [raw, post, series] of [[{}, false, true], [{ reviewed: true }, true, true], [{ reviewed: false }, false, false],
    [{ reviewed: 'yes' }, false, true], [{ reviewed: null }, false, true], [null, false, true]]) {
    assert.equal(isReviewed(raw, 'post'), post, `post ${JSON.stringify(raw)}`);
    assert.equal(isReviewed(raw, 'series'), series, `series ${JSON.stringify(raw)}`);
  }
});

test('posts: only reviewed: true (and not a sample) is public', () => {
  const posts = buildPosts({ posts: [post('a'), post('b', { reviewed: true }), post('c', { reviewed: false }), post('d', { reviewed: 'yes' }),
    post('e', { reviewed: true, sample: true })] });
  const byId = Object.fromEntries(posts.map(p => [p.id, p]));
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map(id => byId[id].reviewed), [false, true, false, false, true]);
  assert.deepEqual(postsFor(posts, 'visitor').map(p => p.id), ['b']);
  assert.equal(postsFor(posts, 'developer').length, 5);
  assert.equal(isPublicPost(byId.e), false);
});

test('series: hidden only with reviewed: false, and only shown with a public episode', () => {
  const posts = buildPosts({ posts: [post('a', { reviewed: true }), post('b')] });
  const columns = buildColumns({ series: [series('plain', ['a']), series('off', ['a'], { reviewed: false }), series('typo', ['a'], { reviewed: 'no' }),
    series('unreviewed-episodes', ['b'])] }, posts);
  assert.deepEqual(columns.map(s => [s.id, s.reviewed, isPublicSeries(s)]),
    [['plain', true, true], ['off', false, false], ['typo', true, true], ['unreviewed-episodes', true, false]]);
  assert.deepEqual(columnsFor(columns, 'visitor').map(s => s.id), ['plain', 'typo']);
});

test('the real data: what a visitor sees equals the raw reviewed: true, non-sample posts', () => {
  const raw = read('posts').posts;
  const expected = raw.filter(p => p.reviewed === true && p.sample !== true && ['published', 'planned'].includes(p.status)).map(p => p.id).sort();
  assert.deepEqual(postsFor(buildPosts({ posts: raw }), 'visitor').map(p => p.id).sort(), expected);
});
