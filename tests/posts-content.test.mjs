// 主題、文章、日誌的檢查（tools/content.mjs）。在暫存資料夾裡放假的正文檔。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { read, format, validate, validatePosts, validateLog, QUOTE_LIMIT, FILES } from '../tools/content.mjs';

const fresh = () => [read('site'), read('projects')];
const withTopics = site => ({ ...site, topics: [
  { id: 'ai', label: { zh: 'AI', en: 'AI' }, intro: { zh: '介紹', en: null }, line: null, path: ['a'], show: 'auto' },
  { id: 'code', label: { zh: '程式', en: 'Code' }, show: true }], logCategories: ['ai', 'code'] });
const root = mkdtempSync(join(tmpdir(), 'posts-check-'));
const put = (rel, text) => { mkdirSync(join(root, rel, '..'), { recursive: true }); writeFileSync(join(root, rel), text); };
test.after(() => rmSync(root, { recursive: true, force: true }));

const post = (id, extra = {}) => ({ id, hash: [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16).padStart(7, '0').slice(-7), kind: 'article', status: 'published', title: { zh: `文章 ${id}`, en: null }, summary: null,
  date: '2026-12-01', topics: ['ai'], tags: [], langs: ['zh'], refs: { projects: [], posts: [] }, ...extra });

test('topics, pages[].needs and project topics are checked', () => {
  const [site, data] = fresh();
  const s = withTopics(site);
  s.pages = [...s.pages.filter(p => p.id !== 'writing'), { id: 'writing', file: 'writing.html', label: { zh: '寫作', en: 'Writing' }, show: true, needs: 'writing' }];
  data.projects[0].topics = ['ai'];
  assert.deepEqual(validate(s, data), []);
  s.topics.push({ id: 'ai', label: { zh: '重複', en: '' }, show: 'sometimes', intro: { zh: '', en: 'only English' } });
  s.pages = s.pages.filter(p => p.id !== 'log');
  s.pages.push({ id: 'log', file: 'log.html', label: { zh: '日誌', en: 'Log' }, show: true, needs: 'Not A Name' });
  data.projects[1].topics = ['nope'];
  const errors = validate(s, data).join('\n');
  for (const part of ['代號要是獨一無二', '中文和英文名稱都要填', 'show 只能是', '介紹要有中文', 'needs 要是', '主題「nope」不在網站的 topics 裡']) assert.match(errors, new RegExp(part));
});

test('identity, capabilities and the play slots are optional but checked', () => {
  const [site, data] = fresh();
  const s = { ...site, identity: { text: { zh: '一句', en: 'A line' }, draft: true },
    capabilities: [{ id: 'eng', label: { zh: '工程', en: 'Engineering' }, text: null, placeholder: true }],
    // the real games keep their slots (every play project needs one); a placeholder slot needs no project
    play: [...site.play, { id: 'game-1', label: { zh: '小遊戲 1（待補）', en: 'Game 1 (to be added)' }, text: null, url: null, placeholder: true }] };
  assert.deepEqual(validate(s, data), []);
  s.identity.text.en = '';
  s.capabilities.push({ id: 'eng', label: { zh: 'x', en: 'x' } });
  s.play.at(-1).url = 'javascript:alert(1)';
  assert.equal(validate(s, data).length, 3);
});

test('posts: a good set passes, with body files and a note source', () => {
  const [site, data] = fresh();
  put('posts/a.zh.md', '## 一\n\n內文 [另一篇](post:n) ![圖](assets/x.png)\n');
  put('assets/x.png', 'png');
  put('posts/n.zh.md', '## 重點\n\n自己的話\n\n> 短短一句引文\n\n## 我的看法\n\n…\n');
  const raw = { posts: [post('a'), post('n', { kind: 'note', source: { title: 'Original', author: 'Someone', site: null, url: 'https://example.com/x', published: null, accessed: '2026-12-06', license: null } }),
    post('later', { status: 'planned', date: null, langs: [] })] };
  const result = validatePosts(raw, withTopics(site), data, root);
  assert.deepEqual(result, { errors: [], warnings: [] });
});

test('posts: drafts, missing bodies, front matter, bad refs and a note without a source are errors', () => {
  const [site, data] = fresh();
  put('posts/fm.zh.md', '---\ntitle: x\n---\n內文\n');
  const raw = { posts: [
    post('d', { status: 'draft' }), post('gone'), post('fm'), post('fm', { status: 'planned' }),
    post('r', { status: 'planned', refs: { projects: ['nope'], posts: ['nope'] }, topics: ['nope'] }),
    post('n2', { kind: 'note', status: 'planned', source: { title: '', author: 'x', url: 'http://x', accessed: 'yesterday' } }),
    post('s', { status: 'planned', source: { title: 'x' } }), post('nodate', { date: null, langs: [] }), { id: 'Bad Id', kind: 'x', status: 'x', title: null }] };
  const { errors } = validatePosts(raw, withTopics(site), data, root);
  const all = errors.join('\n');
  for (const part of ['草稿不要放進 posts.json', '找不到正文 posts/gone.zh.md', '不要寫檔頭', '代號要是獨一無二', '相關作品「nope」不存在', '相關文章「nope」不存在',
    '主題「nope」不在網站的 topics 裡', '來源要寫原文標題', '來源網址（source.url）要是 https://', '讀的日期', '只有精選筆記（note）才有來源',
    '已發表的文章要有日期', '至少有一個語言', '類型要是', '狀態要是', '標題要有中文']) assert.match(all, new RegExp(part.replace(/[()]/g, '\\$&')), part);
});

test('posts: a topic path must point at posts; stray files and long quotes are warnings', () => {
  const [site, data] = fresh();
  const s = withTopics(site);
  s.topics[0].path = ['missing-post'];
  put('posts/long.zh.md', `## 重點\n\n> ${'字'.repeat(QUOTE_LIMIT + 1)}\n`);
  put('posts/orphan.en.md', 'x');
  put('posts/readme.txt', 'x');
  const raw = { posts: [post('long', { kind: 'note', source: { title: 't', author: 'a', url: 'https://example.com', accessed: '2026-12-06' } })] };
  const { errors, warnings } = validatePosts(raw, s, data, root);
  assert.match(errors.join('\n'), /學習路線：找不到文章「missing-post」/);
  const w = warnings.join('\n');
  assert.match(w, /引文合計約 151 字/);
  assert.match(w, /沒有「我的看法」/);
  assert.match(w, /posts\/orphan\.en\.md/);
  assert.match(w, /posts\/readme\.txt/);
  assert.deepEqual(validatePosts(null, s, data, root).errors.length, 1);
});

const bi = (zh, en = `${zh} (en)`) => ({ zh, en });
const adr = (extra = {}) => ({ context: bi('背景'), options: [{ name: bi('甲'), tradeoff: bi('代價') }, { name: bi('乙'), tradeoff: null }],
  decision: bi('選乙'), consequences: bi('後果'), evidence: [{ label: bi('出處'), url: 'https://example.com' }, { label: bi('私有'), url: null }], ...extra });

test('research posts: a full ADR passes; missing fields, one option, a bad kind or an ADR on another kind are errors', () => {
  const [site, data] = fresh();
  const slug = data.projects[0].slug;
  const own = mkdtempSync(join(tmpdir(), 'research-check-'));
  mkdirSync(join(own, 'posts'));
  writeFileSync(join(own, 'posts', 'a.zh.md'), '## 問題\n\n內文\n');
  const ok = { posts: [post('a', { kind: 'research', adr: adr(), refs: { projects: [slug], posts: [] } }),
    post('res-no-adr', { kind: 'research', status: 'planned', date: null, langs: [] })] };
  assert.deepEqual(validatePosts(ok, withTopics(site), data, own), { errors: [], warnings: [] }, 'adr is optional; a full one passes');
  const lines = { posts: [post('a', { kind: 'research', refs: { projects: [slug], posts: [] },
    adr: adr({ consequences: { zh: '好處：甲\n代價與已知限制：乙；丙', en: 'Benefits: a\nCosts and known limits: b; c' } }) })] };
  assert.deepEqual(validatePosts(lines, withTopics(site), data, own), { errors: [], warnings: [] }, 'consequences may be split into lines with \\n');
  assert.equal(JSON.parse(format('posts', lines)).posts[0].adr.consequences.zh, '好處：甲\n代價與已知限制：乙；丙', 'the canonical format keeps the line break');
  rmSync(own, { recursive: true, force: true });
  const planned = extra => post(`x${Math.random().toString(36).slice(2, 8)}`, { status: 'planned', date: null, langs: [], ...extra });
  const raw = { posts: [
    planned({ kind: 'research', adr: adr({ context: undefined, decision: { zh: '只有中文', en: '' } }) }),
    planned({ kind: 'research', adr: adr({ consequences: null, options: [{ name: bi('只有一個') }] }) }),
    planned({ kind: 'research', adr: adr({ options: [{ name: bi('甲'), tradeoff: { zh: '只有中文', en: null } }, 'x'], evidence: [{ label: { zh: '缺英文' }, url: 'javascript:alert(1)' }], why: bi('多的欄位') }) }),
    planned({ kind: 'research', adr: 'not an object' }),
    planned({ kind: 'Research' }),
    planned({ kind: 'article', adr: adr() })] };
  const all = validatePosts(raw, withTopics(site), data, root).errors.join('\n');
  for (const part of ['背景（context）的中文和英文都要填', '決定（decision）的中文和英文都要填', '後果（consequences）的中文和英文都要填',
    '選項（options）要是一個清單，至少兩個', '第 1 個選項的取捨', '第 2 個選項格式壞了', '第 1 個證據的文字', '第 1 個證據的連結', '不認得的欄位「why」',
    'ADR 摘要（adr）的格式壞了', '類型要是 article（原創）、tutorial（教學）、note（精選筆記）或 research（研究專欄）', '只有研究專欄（research）才有 ADR 摘要'])
    assert.ok(all.includes(part), part);
});

test('log entries: Chinese required, English optional, references checked', () => {
  const [site, data] = fresh();
  const posts = { posts: [post('a')] };
  const raw = { entries: [
    { date: '2026-12-06', text: { zh: '寫完一篇', en: null }, topics: ['ai'], refs: { projects: ['synox'], posts: ['a'] }, pin: false, sample: true },
    { date: '2026-12-07', text: { zh: '只有中文' } }] };
  assert.deepEqual(validateLog(raw, withTopics(site), data, posts), []);
  raw.entries.push({ date: '12/06', text: { zh: '', en: 'x' }, topics: ['nope'], refs: { projects: ['nope'], posts: ['nope'] }, pin: 'yes', sample: 1, approx: 'x' }, null);
  assert.equal(validateLog(raw, withTopics(site), data, posts).length, 9);
  assert.equal(validateLog({}, site, data).length, 1);
});

test('the real data passes', () => {
  const [site, data] = fresh();
  const posts = read('posts');
  const result = validatePosts(posts, site, data);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(validateLog(read('log'), site, data, posts), []);
  // 存檔的格式跟現在的檔案一樣，之後用程式寫回去不會整份變動
  for (const name of ['posts', 'log']) assert.equal(format(name, read(name)), readFileSync(FILES[name], 'utf8').replace(/\r\n/g, '\n'), name);
  assert.ok(existsSync('.nojekyll'), 'posts/*.md must be served as they are on GitHub Pages');
});

test('log categories: the list must name topics once each, and an entry category must be on the list', () => {
  const [site, data] = fresh();
  assert.deepEqual(site.logCategories, ['ai', 'games', 'code', 'platforms', 'automation', 'trading'], 'the six categories, in this order');
  for (const id of site.logCategories) assert.ok(site.topics.some(t => t.id === id), `category ${id} is a topic`);
  const s = withTopics(site);
  const ok = { entries: [{ date: '2026-12-06', text: { zh: '一條', en: null }, category: 'ai' }, { date: '2026-12-06', text: { zh: '沒分類', en: null }, category: null }] };
  assert.deepEqual(validateLog(ok, s, data), []);
  const errors = validateLog({ entries: [{ date: '2026-12-06', text: { zh: '一條', en: null }, category: 'games' }, { date: '2026-12-06', text: { zh: '二', en: null }, category: 3 }] }, s, data);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /分類「games」不在 site.json 的 logCategories 裡（ai、code）/);
  const listErrors = validate({ ...s, logCategories: ['ai', 'ai', 'nope'] }, data).join('\n');
  assert.match(listErrors, /日誌分類「ai」：重複了/);
  assert.match(listErrors, /日誌分類「nope」：要是 topics 裡有的主題代號/);
  assert.match(validate({ ...s, logCategories: 'ai' }, data).join('\n'), /logCategories 要是主題代號的清單/);
});
