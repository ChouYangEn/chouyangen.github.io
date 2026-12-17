// 審核（reviewed）的判定只有一處：core/posts.js 的 isReviewed／REVIEWED_DEFAULT。這裡鎖住現行行為：
// 文章沒寫＝未審（訪客看不到），系列沒寫＝已審。要改預設只改 REVIEWED_DEFAULT，並同步改這個測試。
import test from 'node:test';
import assert from 'node:assert/strict';
import { REVIEWED_DEFAULT, isReviewed, buildPosts, isPublicPost, postsFor, postAccess, REVIEW_STATES, REVIEW_LABELS, reviewState, reviewValue } from '../core/posts.js';
import { buildColumns, isPublicSeries, columnsFor } from '../core/columns.js';
import { read, validatePosts, validateColumns } from '../tools/content.mjs';
import { readFileSync } from 'node:fs';
import { copy } from '../layout/chapters/copy.js';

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

// ---- 三態（2026-12-17）：未審／待終審（reviewed: "final"）／已審。待終審對訪客跟未審一樣看不到，只是分得出來。 ----

test('three states: the raw value maps to unreviewed / final / reviewed, and back', () => {
  assert.deepEqual(REVIEW_STATES, ['unreviewed', 'final', 'reviewed']);
  assert.deepEqual(REVIEW_LABELS, { unreviewed: '未審', final: '待終審', reviewed: '已審' });
  for (const [raw, state] of [[{}, 'unreviewed'], [{ reviewed: false }, 'unreviewed'], [{ reviewed: 'final' }, 'final'], [{ reviewed: true }, 'reviewed'],
    [{ reviewed: 'Final' }, 'unreviewed'], [{ reviewed: 'yes' }, 'unreviewed'], [{ reviewed: 1 }, 'unreviewed'], [null, 'unreviewed']])
    assert.equal(reviewState(raw), state, JSON.stringify(raw));
  assert.deepEqual(REVIEW_STATES.map(reviewValue), [undefined, 'final', true]);
  for (const state of REVIEW_STATES) assert.equal(reviewState({ reviewed: reviewValue(state) }), state, 'round trip');
  // "final" is not a boolean: the old two-state judgement still says "not reviewed", so nothing that only knew true/false changes
  assert.equal(isReviewed({ reviewed: 'final' }, 'post'), false);
});

test('three states: a visitor sees only reviewed; final is hidden like unreviewed; the developer sees all three, told apart', () => {
  const posts = buildPosts({ posts: [post('u'), post('f', { reviewed: 'final' }), post('r', { reviewed: true }), post('off', { reviewed: false })] });
  const byId = Object.fromEntries(posts.map(p => [p.id, p]));
  assert.deepEqual(['u', 'f', 'r', 'off'].map(id => [byId[id].reviewed, byId[id].review]),
    [[false, 'unreviewed'], [false, 'final'], [true, 'reviewed'], [false, 'unreviewed']]);
  assert.deepEqual(postsFor(posts, 'visitor').map(p => p.id), ['r']);
  assert.deepEqual(postsFor(posts, 'developer').map(p => p.id).sort(), ['f', 'off', 'r', 'u']);
  assert.equal(isPublicPost(byId.f), false);
  // a visitor following a link to a final post gets the same "still being reviewed" tile as an unreviewed one (no title leaks)
  assert.deepEqual(postAccess(posts, 'f', 'visitor'), { status: 'pending', place: 'writing' });
  assert.deepEqual(postAccess(posts, 'f', 'developer'), { status: 'open', place: null });
  // a series whose only episodes are final stays hidden from visitors
  const columns = buildColumns({ series: [series('s', ['f']), series('t', ['f', 'r'])] }, posts);
  assert.deepEqual(columnsFor(columns, 'visitor').map(s => [s.id, s.episodes.map(p => p.id)]), [['t', ['r']]]);
});

test('three states: check-site accepts true, "final", false and no field on a post, and rejects anything else; series stay boolean', () => {
  const site = read('site'), data = read('projects');
  const errs = reviewed => validatePosts({ posts: [post('x', { status: 'planned', date: null, langs: [], reviewed })] }, site, data).errors.filter(e => e.includes('reviewed'));
  for (const ok of [undefined, true, false, 'final']) assert.deepEqual(errs(ok), [], String(ok));
  for (const bad of ['yes', 'Final', 'FINAL', 1, null, 'reviewed']) assert.equal(errs(bad).length, 1, String(bad));
  const posts = { posts: [post('x', { reviewed: true })] };
  assert.ok(validateColumns({ series: [series('s', ['x'], { reviewed: 'final' })] }, posts).some(e => e.includes('reviewed')), 'a series is not three-state');
});

test('three states: the developer badge and the top-of-page note say "final check" for a final post', () => {
  const src = readFileSync(new URL('../layout/chapters/posts.js', import.meta.url), 'utf8');
  assert.match(src, /post\.review === 'final' \? badge\(site, 'devFinal', 'dashed dev-only dev-final'\) : badge\(site, 'devOnly', 'soft dev-only'\)/);
  assert.match(src, /post\?\.review === 'final' \? copy\.devHiddenNoteFinal : copy\.devHiddenNote/);
  assert.match(readFileSync(new URL('../layout/post.js', import.meta.url), 'utf8'), /devHiddenNotice\(site, copy\.devWhatPost, post\)/);
  for (const k of ['devFinal', 'devHiddenNoteFinal', 'devToFinal']) for (const lang of ['zh', 'en']) assert.ok(copy[k]?.[lang], `copy.${k}.${lang}`);
  assert.equal(copy.devFinal.zh, '待終審');
  assert.match(readFileSync(new URL('../layout/chapters.css', import.meta.url), 'utf8'), /\.badge\.dashed\.dev-final \{/);
});

test('the real data: every post\'s reviewed is one of the three, and the internals series 1-4 are published (2026-12-17), 5 is not', () => {
  const raw = read('posts').posts;
  for (const p of raw) assert.ok(p.reviewed === undefined || typeof p.reviewed === 'boolean' || p.reviewed === 'final', p.id);
  const state = id => reviewState(raw.find(p => p.id === id));
  assert.deepEqual(['col-dpi-1-feature-shape', 'col-dpi-2-derived-state', 'col-dpi-3-gate-trust', 'col-dpi-4-ai-node', 'col-dpi-5-debts'].map(state),
    ['reviewed', 'reviewed', 'reviewed', 'reviewed', 'unreviewed']);
});

test('a series still under review can name a public stand-in: its link opens that series instead of the pending page', async () => {
  const { columnView, standInsFor } = await import('../core/columns.js');
  const raw = { series: [{ id: 'er', standIn: 'aca' }, { id: 'aca' }, { id: 'q' }] };
  const map = standInsFor(raw, ['er', 'q']);
  assert.deepEqual(map, { er: 'aca' });
  assert.deepEqual(columnView('', '#er', ['aca'], ['er', 'q'], map), { mode: 'focus', open: ['aca'], scrollTo: null, missing: false, standingIn: ['er'] });
  assert.deepEqual(columnView('?open=er', '', ['aca'], ['er', 'q'], map).open, ['aca']);
  assert.equal(columnView('?open=q', '', ['aca'], ['er', 'q'], map).mode, 'pending', 'no stand-in: still the pending page');
  assert.equal(standInsFor(raw, []).er, undefined, 'a developer (nothing pending) is never redirected');
});
