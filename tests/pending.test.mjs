// 「還在審核中」的提示（layout/pending.js）：判斷哪一種的純邏輯（core/posts.js postAccess），以及它不洩漏標題的結構保證。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPosts, postAccess, isPendingPost, isPublicPost, withSeriesOrder } from '../core/posts.js';
import { pendingSeriesIds } from '../core/columns.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const raw = (id, extra = {}) => ({ id, kind: 'article', status: 'published', title: { zh: `標題-${id}`, en: `Title-${id}` }, summary: { zh: `摘要-${id}`, en: null }, date: '2026-12-01', langs: ['zh'], ...extra });
const posts = buildPosts({ posts: [
  raw('pub', { hash: '1111111', reviewed: true }), raw('wait', { hash: '2222222' }), raw('off', { hash: '3333333', reviewed: false }),
  raw('smp', { hash: '4444444', sample: true }), raw('plan', { status: 'planned' }),
  raw('ep', { hash: '5555555', series: { id: 's', order: 1 } }), { ...raw('bad'), kind: 'nonsense' }] });

test('visitor: public opens, unreviewed is pending, everything else is missing', () => {
  const at = key => postAccess(posts, key, 'visitor');
  assert.deepEqual(at('pub'), { status: 'open', place: null });
  assert.deepEqual(at('1111111'), { status: 'open', place: null });            // a 7-char hash finds the same post as the id
  assert.equal(at('wait').status, 'pending');
  assert.equal(at('2222222').status, 'pending');
  assert.equal(at('off').status, 'pending');                                    // reviewed: false is the same as not written
  assert.deepEqual([at('smp'), at('plan'), at('bad'), at('zzzzzzz'), at(''), at(null), at(undefined)].map(x => x.status), Array(7).fill('missing'));
  assert.deepEqual(at('5555555'), { status: 'pending', place: 'column' });      // a column episode: the way back is the column
  assert.equal(at('wait').place, 'writing');
});

test('developer: sees everything that exists, so there is no "reviewing" for them', () => {
  const at = key => postAccess(posts, key, 'developer').status;
  assert.deepEqual(['pub', 'wait', 'off', 'smp', 'plan', '2222222'].map(at), Array(6).fill('open'));
  assert.deepEqual(['zzzzzzz', '', 'bad'].map(at), ['missing', 'missing', 'missing']);
});

test('the answer carries no title, summary, series or date: only a status and where to go back to', () => {
  for (const key of ['pub', 'wait', 'off', '5555555', 'zzzzzzz']) {
    const answer = postAccess(posts, key, 'visitor');
    assert.deepEqual(Object.keys(answer).sort(), ['place', 'status']);
    assert.doesNotMatch(JSON.stringify(answer), /標題|Title|摘要|2026|series/);
  }
  assert.equal(isPendingPost(posts.find(p => p.id === 'wait')), true);
  assert.equal(isPendingPost(posts.find(p => p.id === 'pub')), false);
  assert.equal(isPublicPost(posts.find(p => p.id === 'wait')), false);
});

test('layout/pending.js is given only a kind and a way back; it never touches a post or a series', () => {
  const src = read('layout/pending.js').replace(/^\s*\/\/.*$/gm, '').replace(/const NS = .*;/, '');   // the comments say "title"; the SVG namespace is an identifier, not a request
  assert.doesNotMatch(src, /\b(post|series|episode|entry)\.\w+|\.summary|\.episodes|innerHTML|https?:|<image|@import|font-face/, 'no title, no series, no external thing');
  assert.match(src, /role', 'img'/);
  assert.match(src, /aria-labelledby/);
  const post = read('layout/post.js');
  const branch = post.slice(post.indexOf("access.status === 'pending'"), post.indexOf('if (!post) {'));
  assert.doesNotMatch(branch, /post\.|site\.post\(/, 'the pending branch of post.js does not read the post');
});

test('the drawing and its words: both languages, a title for screen readers, motion only when allowed', () => {
  const css = read('layout/column.css');
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)\s*\{[\s\S]*?pa-blink[\s\S]*?pa-stamp/);
  const animated = css.replace(/@media \(prefers-reduced-motion: no-preference\)\s*\{[^{]*\{[^}]*\}[^{]*\{[^}]*\}\s*\}/, '');
  assert.doesNotMatch(animated, /animation\s*:/, 'no animation outside the no-preference block');
  assert.doesNotMatch(css.slice(css.indexOf('.pending {')), /background(-color)?:\s*(#|white)/i, 'no hard-coded white background');
  const copy = read('layout/chapters/copy.js');
  for (const key of ['pendingKicker', 'pendingStamp', 'pendingPostTitle', 'pendingPostBody', 'pendingSeriesTitle', 'pendingSeriesBody', 'pendingBackColumn', 'pendingArt']) {
    assert.match(copy, new RegExp(`${key}: \\{ zh: '[^']+', en: '[^']+' \\}`), `${key} in zh and en`);
  }
});

test('the real data: a visitor is told "pending" exactly for the posts that exist and are not reviewed (and never for a public one)', () => {
  const real = withSeriesOrder(buildPosts(JSON.parse(read('data/posts.json'))), JSON.parse(read('data/columns.json')));
  for (const p of real) {
    const visitor = postAccess(real, p.id, 'visitor').status;
    assert.equal(visitor, isPublicPost(p) ? 'open' : p.sample || p.planned ? 'missing' : 'pending', p.id);
    assert.equal(postAccess(real, p.hash ?? p.id, 'visitor').status, visitor, `${p.id}: hash and id agree`);
    assert.equal(postAccess(real, p.id, 'developer').status, 'open');
  }
  const waiting = pendingSeriesIds(JSON.parse(read('data/columns.json')), real, 'visitor');
  assert.deepEqual(pendingSeriesIds(JSON.parse(read('data/columns.json')), real, 'developer'), []);
  for (const id of waiting) assert.match(id, /^[a-z0-9-]+$/);
});
