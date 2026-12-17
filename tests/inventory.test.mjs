// 盤點工具（tools/inventory.mjs）：唯讀、輸出形狀固定、ReviewList 格式。用暫存資料夾裡的假網站，另外對真資料跑一次。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { inventory, reviewList, listPosts, imageCount, protectedOut, SUMMARY_LIMIT } from '../tools/inventory.mjs';

const root = mkdtempSync(join(tmpdir(), 'inventory-'));
test.after(() => rmSync(root, { recursive: true, force: true }));
const put = (rel, text) => { mkdirSync(join(root, rel, '..'), { recursive: true }); writeFileSync(join(root, rel), text); };
const post = (id, hash, extra = {}) => ({ id, hash, kind: 'article', status: 'published', title: { zh: `標題${id}`, en: null }, summary: { zh: '短', en: null },
  date: '2026-12-01', langs: ['zh'], ...extra });
put('data/posts.json', JSON.stringify({ posts: [
  post('a', 'aaaaaaa', { langs: ['zh', 'en'], series: { id: 's' }, reviewed: true, summary: { zh: '長'.repeat(SUMMARY_LIMIT + 1), en: null } }),
  post('b', 'bbbbbbb', { series: { id: 's', order: 2 }, kind: 'research', adr: { context: {} } }),
  post('c', 'ccccccc', { date: '2026-12-02', reviewed: 'final' }),
  post('p', 'ddddddd', { status: 'planned', date: null, langs: [] }),
  post('x', 'eeeeeee', { sample: true, reviewed: true, date: '2026-12-02' }),
] }));
put('data/columns.json', JSON.stringify({ series: [{ id: 's', title: { zh: '系列', en: 'S' }, status: 'ongoing', place: 'writing', episodes: ['a', 'b', 'ghost'] }] }));
put('posts/a.zh.md', '# 標題\n\n中文一二三 and two words\n\n![圖](x.png)\n');
put('posts/a.en.md', 'Hello there, world.\n\n![one](a.png) ![two](b.png)\n');
put('posts/b.zh.md', '四五\n');
put('posts/c.zh.md', '六\n');
put('posts/x.zh.md', '七\n');
const snapshot = () => Object.fromEntries(readdirSync(root, { recursive: true }).filter(f => statSync(join(root, f)).isFile())
  .map(f => [f, readFileSync(join(root, f), 'utf8')]));

test('rows carry the artifact\'s fields plus reviewed and sample', () => {
  const inv = inventory({ root });
  const [s] = inv.secs;
  assert.deepEqual([s.id, s.place, s.reviewed, s.eps.map(r => r.id), s.extra], ['s', 'writing', true, ['a', 'b'], ['ghost']]);
  const a = s.eps[0];
  assert.deepEqual(Object.keys(a), ['id', 'hash', 'title', 'date', 'updated', 'status', 'kind', 'langs', 'zc', 'ec', 'imgs', 'adr', 'hasen', 'sumlen',
    'order', 'series', 'reviewed', 'review', 'sample', 'path', 'url']);
  // 字數：中日韓一字算一、英文一詞算一（core/markdown.js textLength）
  assert.deepEqual([a.langs, a.zc, a.ec, a.imgs, a.hasen, a.order, a.reviewed, a.url], ['zh/en', 2 + 5 + 3, 3, 3, true, 1, true,
    'https://chouyangen.github.io/post.html?id=aaaaaaa']);
  assert.deepEqual([s.eps[1].order, s.eps[1].adr, s.eps[1].reviewed], [2, true, false]);
  assert.deepEqual(inv.singles.map(r => r.id), ['c', 'p', 'x']);
  assert.equal(inv.singles[1].langs, '');
  assert.deepEqual(inv.secs[0].eps.map(r => [r.review, r.path]), [['reviewed', ['posts/a.zh.md', 'posts/a.en.md']], ['unreviewed', ['posts/b.zh.md']]]);
  assert.deepEqual(inv.singles.map(r => r.review), ['final', 'unreviewed', 'reviewed'], '待終審（"final"）不算已審，也不是未審');
});

test('the summary: same-day dates, no English, no image, long summaries, counts', () => {
  const inv = inventory({ root });
  assert.deepEqual(inv.top, [['2026-12-01', ['a', 'b']], ['2026-12-02', ['c', 'x']]]);
  assert.deepEqual(inv.summary.busiestDate, { date: '2026-12-01', count: 2 });
  assert.deepEqual(inv.noen, ['b', 'c', 'p', 'x']);
  assert.deepEqual(inv.noimg, ['b', 'c', 'p', 'x']);
  assert.deepEqual(inv.long, [['a', SUMMARY_LIMIT + 1]]);
  assert.deepEqual(inv.stats, { series: 1, total: 5, pub: 4, plan: 1, both: 1, noimg: 4, reviewed: 2, public: 1 });
  assert.equal(imageCount('![a](b) [not](c) ![](d)'), 2);
  assert.equal(JSON.stringify(inventory({ root })), JSON.stringify(inv));   // deterministic
});

test('the review list follows ReviewList.md: singles, then each series, planned last', () => {
  const text = reviewList(inventory({ root }));
  assert.match(text, /^# 人工審核清單/);
  const lines = text.split('\n').filter(l => l.startsWith('- ') || l.startsWith('## '));
  assert.deepEqual(lines, ['## 單篇', '- [~] `ccccccc` · 標題c · `c`', '- [x] `eeeeeee` · 標題x · `x`',
    '## 專欄：系列（`s`）', '- [x] `aaaaaaa` · 標題a · `a`', '- [ ] `bbbbbbb` · 標題b · `b`', '## 規劃中（不用審）', '- `ddddddd` · 標題p · `p`']);
});

test('the review list marks 待終審 as [~] (not back to [ ])', () => {
  const text = reviewList(inventory({ root }));
  assert.match(text, /^- \[~\] `ccccccc` · 標題c · `c`$/m);
  assert.equal((text.match(/^- \[~\]/gm) ?? []).length, 1);
  assert.match(text, /\[~\]/, 'the header explains the third mark');
});

test('--list: one line per post (hash, id, title, body files), filtered by review state, planned posts left out', () => {
  const inv = inventory({ root });
  assert.deepEqual(listPosts(inv, 'final'), ['ccccccc\tc\t標題c\tposts/c.zh.md']);
  assert.deepEqual(listPosts(inv, 'unreviewed'), ['bbbbbbb\tb\t標題b\tposts/b.zh.md']);
  assert.deepEqual(listPosts(inv, 'reviewed'), ['eeeeeee\tx\t標題x\tposts/x.zh.md', 'aaaaaaa\ta\t標題a\tposts/a.zh.md,posts/a.en.md']);
  assert.deepEqual(listPosts(inv, 'all').map(l => l.split('\t')[1]), ['c', 'x', 'a', 'b'], 'singles first, then each series; planned "p" is left out');
  assert.throws(() => listPosts(inv, 'finals'), /--list 只收/);
  assert.throws(() => listPosts(inv, undefined), /--list 只收/);
});

test('read-only: the CLI writes nothing but --out, and refuses content paths', () => {
  const before = snapshot();
  const out = execFileSync(process.execPath, ['tools/inventory.mjs', '--root', root], { encoding: 'utf8' });
  assert.equal(JSON.parse(out).stats.total, 5);
  assert.match(execFileSync(process.execPath, ['tools/inventory.mjs', '--root', root, '--review-list'], { encoding: 'utf8' }), /## 單篇/);
  const run = args => execFileSync(process.execPath, ['tools/inventory.mjs', '--root', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.equal(run(['--list', 'final']), 'ccccccc\tc\t標題c\tposts/c.zh.md\n');
  assert.equal(run(['--list', 'all']).trim().split('\n').length, 4);
  assert.throws(() => run(['--list', 'nope']), /--list 只收/);
  assert.throws(() => run(['--list']), /--list 只收/);
  assert.deepEqual(snapshot(), before);
  for (const p of ['data/x.json', 'posts/a.json', 'ReviewList.md']) assert.equal(protectedOut(join(root, p), root), true, p);
  assert.equal(protectedOut(join(root, 'out/inv.json'), root), false);
  assert.throws(() => execFileSync(process.execPath, ['tools/inventory.mjs', '--root', root, '--out', join(root, 'data/inv.json')], { stdio: 'pipe' }));
  assert.deepEqual(snapshot(), before);
  const dest = join(root, 'inv.json');
  execFileSync(process.execPath, ['tools/inventory.mjs', '--root', root, '--out', dest], { stdio: 'pipe' });
  assert.equal(JSON.parse(readFileSync(dest, 'utf8')).stats.total, 5);
  rmSync(dest);
});

test('the real site: every post and series is counted once', () => {
  const inv = inventory();
  const posts = JSON.parse(readFileSync('data/posts.json', 'utf8')).posts;
  const ids = [...inv.singles, ...inv.secs.flatMap(s => s.eps)].map(r => r.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, posts.length);
  assert.equal(inv.stats.total, posts.length);
  assert.equal(inv.stats.public, posts.filter(p => p.reviewed === true && p.sample !== true).length);
});
