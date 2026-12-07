import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPosts, filterPosts, bodyFile, bilingual, yearsOf, buildAdr } from '../core/posts.js';
import { buildLog, ownerEntries } from '../core/log.js';
import { buildTopics } from '../core/topics.js';
import { buildActivity } from '../core/activity.js';
import { pageListed } from '../core/site.js';

const post = (id, extra = {}) => ({ id, kind: 'article', status: 'published', title: { zh: id, en: null }, summary: null, date: '2026-12-01',
  topics: [], tags: [], langs: ['zh'], refs: { projects: [], posts: [] }, ...extra });

test('posts: drafts never show, published newest first, then planned in file order', () => {
  const posts = buildPosts({ posts: [
    post('old', { date: '2026-01-01' }), post('plan-b', { status: 'planned', date: null, langs: [] }), post('draft', { status: 'draft' }),
    post('new', { date: '2026-12-05' }), post('plan-a', { status: 'planned', date: null }), { id: 'broken' }, null] });
  assert.deepEqual(posts.map(p => p.id), ['new', 'old', 'plan-b', 'plan-a']);
  assert.equal(posts[2].planned, true);
  assert.deepEqual(posts[3].langs, [], 'a planned post has no body to read');
  assert.deepEqual(buildPosts(null), []);
  assert.deepEqual(buildPosts({ posts: 'x' }), []);
});

test('posts: English may be missing and borrows the Chinese, marked', () => {
  assert.deepEqual(bilingual({ zh: '中', en: null }), { zh: '中', en: '中', enMissing: true });
  assert.deepEqual(bilingual({ zh: '中', en: 'en' }), { zh: '中', en: 'en' });
  assert.equal(bilingual({ zh: '', en: 'en' }), null);
  assert.equal(bilingual(null), null);
});

test('posts: filters and the body file with a language fallback', () => {
  const posts = buildPosts({ posts: [post('a', { topics: ['ai'], kind: 'note', langs: ['zh', 'en'] }), post('b', { topics: ['code'], date: '2025-03-01', sample: true }),
    post('c', { status: 'planned', topics: ['ai'] })] });
  assert.deepEqual(filterPosts(posts, { topic: 'ai' }).map(p => p.id), ['a', 'c']);
  assert.deepEqual(filterPosts(posts, { kind: 'note' }).map(p => p.id), ['a']);
  assert.deepEqual(filterPosts(posts, { status: 'published', sample: false }).map(p => p.id), ['a']);
  assert.deepEqual(filterPosts(posts, { year: 2025 }).map(p => p.id), ['b']);
  assert.deepEqual(yearsOf(posts), ['2026', '2025']);
  assert.deepEqual(bodyFile(posts[0], 'en'), { file: 'posts/a.en.md', lang: 'en', fallback: false });
  assert.deepEqual(bodyFile(posts[1], 'en'), { file: 'posts/b.zh.md', lang: 'zh', fallback: true });
  assert.equal(bodyFile(posts[2], 'zh'), null);
});

const today = '2026-12-07';   // 週一
const activity = buildActivity({ schema: 'activity/1', generated: today, source: 'actions', window: { from: '2026-09-07', to: today }, calendar: null,
  days: [{ date: '2026-12-02', commits: 3, releases: 0, repos: ['someone/tool'] }, { date: '2026-12-07', commits: 1, releases: 1, repos: ['someone/tool'] }],
  items: [{ id: 'commits:someone/tool:2026-12-02', type: 'commits', repo: 'someone/tool', count: 3, url: 'https://github.com/someone/tool', date: '2026-12-02' }],
  repos: {}, totals: { commits30: 4, releases90: 1, activeRepos30: 1, repos: 1, partial: false }, errors: 0 },
{ weeks: [{ week: '2026-W49', text: { zh: '這週寫文章', en: 'Writing this week' } }] },
[{ slug: 'tool', title: { zh: '工具', en: 'Tool' }, repo: 'https://github.com/someone/tool', topics: ['code'] }], { today });

test('log: owner entries, GitHub items and the weekly line, grouped by ISO week', () => {
  const raw = { entries: [
    { date: '2026-12-02', text: { zh: '寫完第一篇', en: null }, topics: ['ai'], refs: { posts: ['a'] } },
    { date: '2026-12-07', text: { zh: '開始做日誌頁', en: 'Started the log page' }, topics: [], pin: true },
    { date: 'nope', text: { zh: 'x', en: 'x' } }, { date: '2026-12-03', text: null }] };
  assert.equal(ownerEntries(raw).length, 2);
  const log = buildLog({ raw, activity, weeks: [{ week: '2026-W49', text: { zh: '這週寫文章', en: 'Writing this week' } }], topicsOf: p => p.topics });
  assert.deepEqual(log.weeks.map(w => w.week), ['2026-W50', '2026-W49']);
  const w49 = log.weeks[1];
  assert.equal(w49.from, '2026-11-30');
  assert.equal(w49.note.zh, '這週寫文章');
  assert.deepEqual(w49.numbers, { commits: 3, releases: 0 });
  assert.deepEqual(w49.entries.map(e => e.source), ['owner', 'github'], 'same day: the hand-written one first');
  assert.deepEqual(w49.entries[1].topics, ['code'], 'GitHub items take the topics of their project');
  assert.equal(w49.entries[0].text.enMissing, true);
  assert.deepEqual(log.latest(2).map(e => e.text.zh), ['開始做日誌頁', '寫完第一篇'], 'hand-written first, pinned first');
  assert.equal(log.latest(3)[2].source, 'github');
});

test('log: without data the timeline is empty, not invented', () => {
  const log = buildLog();
  assert.deepEqual(log.entries, []);
  assert.deepEqual(log.weeks, []);
  assert.deepEqual(log.latest(), []);
});

test('topics: counts, the learning path, and show auto hides an empty topic', () => {
  const projects = [{ slug: 'p1', topics: ['ai'] }, { slug: 'p2' }];
  const posts = buildPosts({ posts: [post('a', { topics: ['ai'] }), post('s', { topics: ['trading'], sample: true }), post('plan', { status: 'planned', topics: ['ai'] })] });
  const entries = ownerEntries({ entries: [{ date: '2026-12-01', text: { zh: '一', en: null }, topics: ['ai'] }, { date: '2026-12-01', text: { zh: '範例', en: null }, topics: ['trading'], sample: true }] });
  const topics = buildTopics([
    { id: 'ai', label: { zh: 'AI', en: 'AI' }, intro: null, line: { zh: '一句', en: 'a line' }, path: ['plan', 'a', 'gone'], show: 'auto' },
    { id: 'trading', label: { zh: '交易', en: 'Trading' }, show: 'auto' },
    { id: 'code', label: { zh: '程式', en: 'Code' }, show: true },
    { id: 'off', label: { zh: '關', en: 'Off' }, show: false },
    { id: 'bad' }], { projects, posts, entries });
  assert.deepEqual(topics.map(t => [t.id, t.public, t.count]), [['ai', true, 3], ['trading', false, 0], ['code', true, 0], ['off', false, 0]]);
  const ai = topics[0];
  assert.deepEqual(ai.path.map(p => p.id), ['plan', 'a'], 'path keeps its order, unknown ids dropped');
  assert.deepEqual(ai.planned.map(p => p.id), ['plan']);
  assert.equal(ai.latest.text.zh, '一');
  assert.equal(topics[1].posts.length, 1, 'samples are listed but do not make a topic public');
});

test('pages with needs only show in designs that support them', () => {
  const pages = [{ id: 'home', show: true }, { id: 'writing', show: true, needs: 'writing' }, { id: 'notes', show: false }];
  assert.deepEqual(pages.filter(p => pageListed(p)).map(p => p.id), ['home']);
  assert.deepEqual(pages.filter(p => pageListed(p, ['writing', 'log'])).map(p => p.id), ['home', 'writing']);
  assert.deepEqual(pages.filter(p => pageListed(p, new Set(['writing']))).map(p => p.id), ['home', 'writing']);
});

const bi = (zh, en = zh) => ({ zh, en });
const goodAdr = () => ({ context: bi('背景'), options: [{ name: bi('甲'), tradeoff: bi('代價') }, { name: bi('乙'), tradeoff: null }],
  decision: bi('選乙'), consequences: bi('後果'), evidence: [{ label: bi('出處'), url: 'https://example.com' }, { label: bi('私有'), url: null }] });

test('research: the ADR summary is kept for research posts only, and a half-filled one is dropped', () => {
  const posts = buildPosts({ posts: [
    post('r', { kind: 'research', adr: goodAdr(), refs: { projects: ['p1'], posts: [] } }),
    post('half', { kind: 'research', adr: { ...goodAdr(), decision: null } }),
    post('a', { adr: goodAdr() })] });
  const [r, half, a] = ['r', 'half', 'a'].map(id => posts.find(p => p.id === id));
  assert.equal(r.kind, 'research');
  assert.deepEqual(r.adr.options.map(o => o.name.zh), ['甲', '乙']);
  assert.equal(r.adr.options[1].tradeoff, null);
  assert.deepEqual(r.adr.evidence.map(x => x.url), ['https://example.com', null]);
  assert.equal(half.adr, null, 'no half card: context, decision, consequences and an option are all needed');
  assert.equal(a.adr, null, 'only research posts carry an ADR');
  assert.equal(buildAdr({ ...goodAdr(), options: [] }), null);
  assert.deepEqual(filterPosts(posts, { kind: 'research', project: 'p1' }).map(p => p.id), ['r']);
  assert.deepEqual(filterPosts(posts, { project: 'nope' }), []);
});
