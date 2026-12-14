// 系列順序的單一來源（任務 A）：集數以 data/columns.json 的 episodes 為準；文章的 series.order 可以不寫，有寫就要對得上。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildPosts, episodeOrder, withSeriesOrder } from '../core/posts.js';
import { buildColumns, episodeOf } from '../core/columns.js';
import { read, validatePosts, validateColumns } from '../tools/content.mjs';

const HASH = { a: 'aaaaaaa', b: 'bbbbbbb', c: 'ccccccc', x: 'ddddddd' };
const post = (id, series, extra = {}) => ({ id, hash: HASH[id],
  kind: 'research', status: 'planned', title: { zh: `文章 ${id}`, en: null }, summary: null, date: null, topics: [], tags: [], langs: [],
  refs: { projects: [], posts: [] }, ...(series ? { series } : {}), ...extra });
const columns = { series: [{ id: 's', title: { zh: '系列', en: 'Series' }, dek: null, intro: null, status: 'ongoing', episodes: ['a', 'b', 'c'] }] };
const raw = (...series) => ({ posts: ['a', 'b', 'c'].map((id, i) => post(id, series[i])) });
const root = mkdtempSync(join(tmpdir(), 'series-order-'));
test.after(() => rmSync(root, { recursive: true, force: true }));
// the real site.json, minus the topics' learning paths (they name the real posts, not these)
const site = () => { const s = read('site'); return { ...s, topics: (s.topics ?? []).map(t => ({ ...t, path: [] })) }; };

test('episodeOrder reads positions from columns.json; the first series wins a duplicate', () => {
  const where = episodeOrder({ series: [...columns.series, { id: 't', episodes: ['c', 'd'] }, null, { id: 'u' }] });
  assert.deepEqual([...where], [['a', { id: 's', order: 1 }], ['b', { id: 's', order: 2 }], ['c', { id: 's', order: 3 }], ['d', { id: 't', order: 2 }]]);
  assert.equal(episodeOrder(null).size, 0);
});

test('series.order left out: the checker accepts it and the loader fills it from the episodes', () => {
  const r = raw({ id: 's' }, { id: 's' }, { id: 's' });
  assert.deepEqual(validateColumns(columns, r), []);
  assert.deepEqual(validatePosts(r, site(), read('projects'), root).errors, []);
  const posts = withSeriesOrder(buildPosts(r), columns);
  assert.deepEqual(posts.map(p => [p.id, p.series.order]), [['a', 1], ['b', 2], ['c', 3]]);
  // the page side never read series.order: episode numbers come from the episodes, written or not
  assert.equal(episodeOf(buildColumns(columns, posts), posts[1]).n, 2);
});

test('series.order written and right: unchanged, still accepted', () => {
  const r = raw({ id: 's', order: 1 }, { id: 's' }, { id: 's', order: 3 });
  assert.deepEqual(validateColumns(columns, r), []);
  assert.deepEqual(validatePosts(r, site(), read('projects'), root).errors, []);
  const built = buildPosts(r);
  const filled = withSeriesOrder(built, columns);
  assert.equal(filled[0], built[0]);   // already had its order: the very same object
  assert.deepEqual(filled.map(p => p.series.order), [1, 2, 3]);
});

test('series.order written but wrong, or not a positive integer: the checker refuses it', () => {
  const wrong = validateColumns(columns, raw({ id: 's', order: 2 }, { id: 's' }, { id: 's' })).join('\n');
  assert.match(wrong, /第 1 集「a」：這篇文章的 series 要寫 \{ "id": "s", "order": 1 \}，或省略 order/);
  for (const order of [0, -1, 1.5, '1', null]) {
    const errors = validatePosts(raw({ id: 's', order }, { id: 's' }, { id: 's' }), site(), read('projects'), root).errors.join('\n');
    assert.match(errors, /系列要像 \{ "id": "agent-path" \}/, `order ${JSON.stringify(order)}`);
  }
  // a wrong written order is left as written by the loader (the checker is what stops it)
  assert.equal(withSeriesOrder(buildPosts(raw({ id: 's', order: 5 })), columns)[0].series.order, 5);
});

test('a post in no episodes, or pointing at another series, is not filled', () => {
  const posts = buildPosts({ posts: [post('x', { id: 's' }), post('a', { id: 'other' })] });
  assert.deepEqual(withSeriesOrder(posts, columns).map(p => p.series.order), [0, 0]);
  assert.deepEqual(withSeriesOrder(null, columns), []);
});

test('the site\'s own data: every episode gets the same number from posts.json and from columns.json', () => {
  const cols = read('columns'), posts = withSeriesOrder(buildPosts(read('posts')), cols);
  const where = episodeOrder(cols);
  for (const p of posts.filter(p => p.series && where.has(p.id))) assert.equal(p.series.order, where.get(p.id).order, p.id);
});
