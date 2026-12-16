import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPosts, filterPosts, bodyFile, bilingual, yearsOf, buildAdr, isPublicPost, postsFor, adrLines, adrParts, adrLabelKind, adrLead } from '../core/posts.js';
import { buildLog, ownerEntries, buildCategories, pageWeeks, PAGE_SIZE, foldMonths, collapseCommits } from '../core/log.js';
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

test('log categories: hand-written entries keep a known category, GitHub items take the first category among their project topics', () => {
  const raw = { entries: [
    { date: '2026-12-02', text: { zh: '做了一個遊戲', en: null }, category: 'games' },
    { date: '2026-12-03', text: { zh: '不認得的分類', en: null }, category: 'nope' },
    { date: '2026-12-04', text: { zh: '沒有分類', en: null } }] };
  const categories = ['ai', 'games', 'code'];
  const log = buildLog({ raw, activity, topicsOf: p => p.topics, categories });
  const by = zh => log.entries.find(e => e.text.zh === zh);
  assert.equal(by('做了一個遊戲').category, 'games');
  assert.equal(by('不認得的分類').category, null, 'an unknown category counts as none');
  assert.equal(by('沒有分類').category, null);
  assert.equal(log.entries.find(e => e.source === 'github').category, 'code', 'from the project topics');
  assert.equal(buildLog({ raw, activity, topicsOf: p => p.topics }).entries.every(e => e.category === null), true, 'no categories defined: none');

  const topics = [{ id: 'ai', label: { zh: 'AI研究', en: 'AI research' } }, { id: 'games', label: { zh: '遊戲開發', en: 'Game dev' } },
    { id: 'code', label: { zh: '程式與工具', en: 'Code & tools' } }];
  const cats = buildCategories(['ai', 'games', 'code', 'games', 'missing'], topics, log.entries);
  assert.deepEqual(cats.map(c => [c.id, c.label.en, c.n]), [['ai', 'AI research', 0], ['games', 'Game dev', 1], ['code', 'Code & tools', 1]],
    'in the given order, named after the topic, duplicates and unknown ids dropped');
  assert.deepEqual(buildCategories(undefined, topics, log.entries), []);

  const built = buildTopics(topics, { entries: log.entries });
  assert.equal(built.find(t => t.id === 'games').entries.length, 1, 'an entry in a category belongs to that topic too');
  assert.equal(built.find(t => t.id === 'games').public, true);
});

test('log pages: at most n entries a page, weeks kept in order, a week split across pages is marked continued', () => {
  const week = (w, n, note = null) => ({ week: w, from: 'x', to: 'y', note, numbers: null, entries: Array.from({ length: n }, (_, i) => ({ id: `${w}-${i}` })) });
  const weeks = [week('W3', 3, 'third'), week('W2', 0, 'only a note'), week('W1', 4, 'first')];
  const p1 = pageWeeks(weeks, 1, 3);
  assert.equal(p1.pages, 3);
  assert.equal(p1.total, 7, 'a week with only a note is shown but not counted as an entry');
  assert.deepEqual(p1.weeks.map(w => [w.week, w.entries.length, w.continued]), [['W3', 3, false]]);
  const p2 = pageWeeks(weeks, 2, 3);
  assert.deepEqual(p2.weeks.map(w => [w.week, w.entries.length, w.continued, w.note]), [['W2', 0, false, 'only a note'], ['W1', 2, false, 'first']]);
  const p3 = pageWeeks(weeks, 3, 3);
  assert.deepEqual(p3.weeks.map(w => [w.week, w.entries.map(e => e.id), w.continued, w.note]), [['W1', ['W1-2', 'W1-3'], true, null]], 'the note is not repeated');
  assert.equal(pageWeeks(weeks, 99, 3).page, 3, 'past the end: the last page');
  assert.equal(pageWeeks(weeks, 'abc', 3).page, 1, 'not a number: the first page');
  assert.equal(pageWeeks(weeks, -2, 3).page, 1);
  assert.deepEqual(pageWeeks([], 1), { page: 1, pages: 1, total: 0, weeks: [] }, 'nothing: one empty page');
  assert.equal(pageWeeks([week('W9', PAGE_SIZE + 1)]).pages, 2, `the default is ${PAGE_SIZE} a page`);
});

test('approx entries keep their flag; foldMonths groups by year then month, newest first', () => {
  const raw = { entries: [
    { date: '2026-07-01', approx: true, text: { zh: '約七月', en: null } },
    { date: '2026-06-30', text: { zh: '六月底', en: null } },
    { date: '2025-04-01', approx: true, text: { zh: '去年', en: null } }] };
  const log = buildLog({ raw });
  assert.equal(log.entries[0].approx, true);
  assert.equal(log.entries[1].approx, false);
  const years = foldMonths(log.weeks);
  assert.deepEqual(years.map(y => [y.year, y.n]), [['2026', 2], ['2025', 1]]);
  assert.deepEqual(years[0].months.map(m => m.month), ['2026-07', '2026-06'], 'a week across two months is split by entry date');
  assert.deepEqual(foldMonths([]), []);
});

test('collapseCommits: one row per repo per month, hand-written entries untouched', () => {
  const gh = (date, count) => ({ date, source: 'github', type: 'commits', repo: 'me/synox', count, name: { zh: 'SYNOX', en: 'SYNOX' }, text: {}, refs: { projects: [], posts: [] } });
  const own = { date: '2026-12-01', source: 'owner', text: { zh: '手寫', en: 'mine' }, refs: { projects: [], posts: [] } };
  const out = collapseCommits([gh('2026-12-03', 2), own, gh('2026-12-05', 3)], '2026-12');
  assert.equal(out.length, 2);
  const row = out.find(e => e.collapsed);
  assert.equal(row.count, 5);
  assert.equal(row.date, '2026-12-05');
  assert.match(row.text.zh, /本月 5 個 commit/);
  assert.equal(row.url, 'https://github.com/me/synox/commits');
  assert.ok(out.includes(own));
});

test('posts by viewer: a visitor gets only posts marked reviewed: true (never samples), the developer all of them', () => {
  const posts = buildPosts({ posts: [post('plain'), post('sample', { sample: true, reviewed: true }), post('unreviewed', { reviewed: false }),
    post('reviewed', { reviewed: true }), post('planned', { status: 'planned', date: null, langs: [], reviewed: true })] });
  assert.deepEqual(posts.filter(isPublicPost).map(p => p.id).sort(), ['planned', 'reviewed'], 'no reviewed field = not reviewed');
  assert.deepEqual(postsFor(posts, 'visitor').map(p => p.id).sort(), ['planned', 'reviewed']);
  assert.deepEqual(postsFor(posts, 'developer').map(p => p.id).sort(), ['plain', 'planned', 'reviewed', 'sample', 'unreviewed']);
  assert.equal(postsFor(posts, undefined).length, 2, 'anything but developer is a visitor');
  // the numbers come from the same lists, so a visitor's count is never above the developer's
  const published = viewer => filterPosts(postsFor(posts, viewer), { status: 'published' }).length;
  assert.equal(published('visitor'), 1);
  assert.equal(published('developer'), 4);
});

test('ADR text with "\\n": one line each, a short leading label split off; without "\\n" it stays one piece (older data unchanged)', () => {
  assert.equal(adrLines('好處：不開 port。代價：請求沒有前向保密。'), null, 'no line break: drawn as written');
  assert.equal(adrLines(null), null);
  assert.deepEqual(adrLines('好處：不開 port、管理頁沒有對外路徑。\n代價與已知限制：請求沒有前向保密；解密端看得到明文。'), [
    { label: '好處', text: '不開 port、管理頁沒有對外路徑。' },
    { label: '代價與已知限制', text: '請求沒有前向保密；解密端看得到明文。' }]);
  assert.deepEqual(adrLines('Benefits: no open port.\r\nCosts and known limits: no forward secrecy; the decrypting host sees plain text.'), [
    { label: 'Benefits', text: 'no open port.' },
    { label: 'Costs and known limits', text: 'no forward secrecy; the decrypting host sees plain text.' }]);
  assert.deepEqual(adrLines('代價：\n第一點\n\n  第二點  '), [{ label: '代價', text: '' }, { label: null, text: '第一點' }, { label: null, text: '第二點' }],
    'a label alone on its line, blank lines skipped, spaces trimmed');
  assert.deepEqual(adrLines('這一句很長而且只是在句子中間剛好用了一個冒號的說明文字：後面\n每天 12:30 跑一次'), [
    { label: null, text: '這一句很長而且只是在句子中間剛好用了一個冒號的說明文字：後面' }, { label: null, text: '每天 12:30 跑一次' }],
    'a colon deep in a sentence, or in a time, is not a label');
  assert.deepEqual(adrLines('還沒驗證，結論：先不做\nNote, see below: x'), [{ label: null, text: '還沒驗證，結論：先不做' }, { label: null, text: 'Note, see below: x' }],
    'punctuation before the colon means a sentence, not a label');
});

test('ADR bullet lines: the bullet is dropped and marked, a lead word after it is still split off', () => {
  assert.deepEqual(adrLines('好處：\n・續跑不必另寫引擎。\n・凍結：舊流程一個字不改\n- Costs: slow\n-5% 不是項目'), [
    { label: '好處', text: '' }, { label: null, text: '續跑不必另寫引擎。', bullet: true }, { label: '凍結', text: '舊流程一個字不改', bullet: true },
    { label: 'Costs', text: 'slow', bullet: true }, { label: null, text: '-5% 不是項目' }]);
});

test('ADR parts: "好處：…。代價：…" in one paragraph is split before each category label; other paragraphs stay one piece', () => {
  assert.deepEqual(adrParts('好處：不開 port。代價：請求沒有前向保密。'), [{ label: '好處', text: '不開 port。' }, { label: '代價', text: '請求沒有前向保密。' }]);
  assert.deepEqual(adrParts('Gain: three imports. Cost: transit() only prints.'), [{ label: 'Gain', text: 'three imports.' }, { label: 'Cost', text: 'transit() only prints.' }]);
  assert.deepEqual(adrParts('對的部分：JSON 是資料。代價：要寫測試。'), [{ label: null, text: '對的部分：JSON 是資料。' }, { label: '代價', text: '要寫測試。' }],
    'the part before the first category label is kept as written');
  assert.equal(adrParts('第一版的代價：十一個 bug。'), null, 'a label word inside a sentence is not a label');
  assert.equal(adrParts('限制很多，所以先不做。'), null);
  assert.equal(adrParts(null), null);
  assert.deepEqual(adrParts('好處：a\n代價：b'), adrLines('好處：a\n代價：b'), 'with "\\n" it is adrLines');
});

test('ADR label kinds and the decision\'s lead sentence', () => {
  for (const l of ['好處', '優點', 'Upside', 'Gains', 'Gain', 'Benefits']) assert.equal(adrLabelKind(l), 'pro', l);
  for (const l of ['代價', '代價與已知限制', '壞處', '缺點', '限制', 'Downside', 'Costs', 'Cost', 'Costs and known limits', 'Limits', 'Cons']) assert.equal(adrLabelKind(l), 'con', l);
  for (const l of ['對的部分', '結果（從變體帳統計）', 'Right', 'Constraints', null]) assert.equal(adrLabelKind(l), null, String(l));
  assert.deepEqual(adrLead('採第三個做法。節點分五種。'), { lead: '採第三個做法。', rest: '節點分五種。' });
  assert.deepEqual(adrLead('Take the third. Features inherit one base class.'), { lead: 'Take the third.', rest: ' Features inherit one base class.' });
  assert.deepEqual(adrLead('0.5 起自己打 HTTP。舊 API 不改。'), { lead: '0.5 起自己打 HTTP。', rest: '舊 API 不改。' }, 'a decimal point is not a sentence end');
  assert.equal(adrLead('只有一句。'), null, 'one sentence: nothing to set apart');
  assert.equal(adrLead(`${'很長'.repeat(41)}。後面。`), null, 'a first sentence over 80 characters is not emphasised');
});
