import test from 'node:test';
import assert from 'node:assert/strict';
import { read, format, validate, hostable, newEntry } from '../tools/content.mjs';

const fresh = () => [read('site'), read('projects')];

test('current config is valid and formatting keeps the data', () => {
  const [site, data] = fresh();
  assert.deepEqual(validate(site, data), []);
  assert.deepEqual(JSON.parse(format('projects', data)), data);
});
test('custom page blocks are validated', () => {
  const [site, data] = fresh();
  const page = { id: 'talks', file: 'page.html?id=talks', label: { zh: '分享', en: 'Talks' }, show: true, blocks: [
    { type: 'text', text: { zh: '一', en: 'one' } }, { type: 'projects', slugs: ['synox'] },
    { type: 'links', items: [{ label: { zh: '站', en: 'Site' }, url: 'https://example.com' }] }, { type: 'embed', url: 'apps/guitar/' }] };
  site.pages.push(page);
  assert.deepEqual(validate(site, data), []);
  page.blocks.push({ type: 'projects', slugs: ['nope'] }, { type: 'embed', url: 'javascript:alert(1)' }, { type: 'image', url: '../x.png', alt: { zh: 'a', en: 'a' } });
  assert.equal(validate(site, data).length, 3);
});
test('activity.focus names works by slug: unknown, repeated or too many are errors', () => {
  const [site, data] = fresh();
  const slugs = data.projects.map(p => p.slug);
  site.activity = { ...site.activity, focus: slugs.slice(0, 3) };
  assert.deepEqual(validate(site, data), []);
  site.activity.focus = [slugs[0], 'no-such-work', slugs[0]];
  const errors = validate(site, data);
  assert.equal(errors.length, 2);
  assert.ok(errors.some(e => e.includes('no-such-work')) && errors.some(e => e.includes('重複')));
  site.activity.focus = slugs.slice(0, 5);
  assert.match(validate(site, data).join('\n'), /最多 4 件/);
  site.activity.focus = 'karastrum';
  assert.match(validate(site, data).join('\n'), /最近在忙要是一個文字清單/);
});
test('pages are kept verbatim apart from the platform wrapper', () => {
  const page = '<!DOCTYPE html>\n<html><body>hi</body></html>\n';
  assert.equal(hostable(page), page);
  assert.equal(hostable('<!doctype html><html><head><!-- frame-runtime --><script>x</script>\n' + page + '\n</body></html>'), page);
  assert.ok(hostable('<title>t</title>').endsWith('<title>t</title>'));
});
test('importing again keeps the existing entry', () => {
  const [, data] = fresh();
  assert.equal(newEntry(data, 'synox', '<title>x</title>'), null);
  assert.equal(newEntry(data, 'new-one', '<title>Hello</title>').title.zh, 'Hello');
});

import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { write, inside, brokenLinks, hostableBytes, reserved } from '../tools/content.mjs';

test('site formatting reproduces the current file, so a save without edits changes nothing', () => {
  for (const [name, file] of [['site', 'data/site.json'], ['projects', 'data/lab-projects.json']]) {
    assert.equal(format(name, read(name)), readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
  }
});
test('errors are readable Chinese and name the project', () => {
  const [site, data] = fresh();
  data.projects[0].summary.en = ' ';
  site.journey[0].org = { zh: '某單位', en: '' };
  site.pages.push({ id: 'x', file: '../evil.html', label: { zh: '新頁', en: 'New' }, show: true });
  const errors = validate(site, data);
  assert.equal(errors.length, 3);
  assert.match(errors[0], /^作品「SYNOX」：中文和英文簡介都要填/);
  assert.match(errors.join('\n'), /經歷「學歷 1（待補）」：單位要中英文都填/);
  assert.match(errors.join('\n'), /頁面「新頁」：檔名格式不對/);
});
test('malformed data gives errors instead of throwing', () => {
  assert.equal(validate({}, {}).length, 1);
  const [site, data] = fresh();
  data.projects.push(null, { slug: 'con', url: '%E0%A4%A' });
  site.pages[0].blocks = [null, { type: 'links', items: [null] }];
  assert.ok(validate(site, data).length > 5);
});
test('validate and write work on another root', () => {
  const root = mkdtempSync(join(tmpdir(), 'content-'));
  try {
    mkdirSync(join(root, 'data'));
    writeFileSync(join(root, 'data/site.json'), '{\r\n}\r\n');
    write('site', read('site'), root);
    assert.match(readFileSync(join(root, 'data/site.json'), 'utf8'), /\r\n  "name"/, 'keeps CRLF');
    const [site, data] = fresh();
    assert.ok(validate(site, data, root).some(e => e.includes('找不到檔案 apps/synox/')));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test('paths stay inside their folder', () => {
  const base = resolve('apps/demo');
  assert.equal(inside(base, 'img/a.png'), join(base, 'img', 'a.png'));
  for (const bad of ['../x', 'a/../../x', '/etc/passwd', 'C:/x', 'c:x', String.raw`a\..\x`, '.git/config', 'a/.env', 'CON', 'nul.txt', 'com1.js',
    'a//b', 'a/', 'x.', 'x ', 'a:b', '']) assert.equal(inside(base, bad), null, bad);
  assert.ok(inside(base, 'a/b/c.js').startsWith(base + sep));
  assert.ok(reserved('aux') && !reserved('auxiliary'));
});
test('missing local resources in markup are found, scripts and remote links ignored', () => {
  const html = `<link href="style.css"><img src='pic.png'><a href="https://x.y">x</a><a href="#top"></a>
    <script>const s = "<img src=\\"no.png\\">";</script><!-- <img src="old.png"> --><img src="index.html">`;
  assert.deepEqual(brokenLinks(html, 'apps/guitar/index.html'), ['style.css', 'pic.png']);
});
test('a deep dive is validated field by field, unknown keys refused, missing fields allowed', () => {
  const [site, data] = fresh();
  const p = data.projects[0];
  p.deep = { role: { zh: '做', en: 'built' }, pipeline: 'a → b', constraints: [{ zh: '一', en: 'one' }],
    decisions: [{ topic: { zh: 't', en: 't' }, choice: { zh: 'c', en: 'c' }, why: { zh: 'w', en: 'w' }, cost: null }],
    results: [{ value: '3', label: { zh: '件', en: 'items' }, note: null }],
    evidence: [{ label: { zh: '原始碼', en: 'Source' }, url: 'https://example.com' }, { label: { zh: '私有', en: 'Private' }, url: null }] };
  assert.deepEqual(validate(site, data), []);
  p.deep = { problem: { zh: '只有中文', en: '' }, typo: 1, decisions: [{ topic: { zh: 't', en: 't' } }], results: [{ value: '', label: { zh: 'a', en: 'a' } }],
    evidence: [{ label: { zh: 'x', en: 'x' }, url: '../x.html' }], constraints: 'no' };
  const errors = validate(site, data);
  assert.equal(errors.length, 6);
  assert.match(errors.join('\n'), /不認得的欄位「typo」/);
  p.deep = 'nope';
  assert.equal(validate(site, data).length, 1);
});
test('a project may carry a one-line blurb: both languages, one line, short', () => {
  const [site, data] = fresh();
  const p = data.projects[0];
  p.blurb = null;
  assert.deepEqual(validate(site, data), [], 'null is the same as not writing it');
  p.blurb = { zh: '週末順手做的。', en: 'Made on a weekend.' };
  assert.deepEqual(validate(site, data), []);
  p.blurb = { zh: '只有中文', en: '' };
  assert.match(validate(site, data).join('\n'), /一句閒聊（blurb）要中英文都填/);
  p.blurb = { zh: '一\n二', en: 'x'.repeat(91) };
  const errors = validate(site, data);
  assert.equal(errors.length, 2);
  assert.match(errors.join('\n'), /只能有一行/);
  assert.match(errors.join('\n'), /太長了，最多 90 個字/);
  p.blurb = 'text';
  assert.equal(validate(site, data).length, 1);
});
test('play slots may carry an icon name', () => {
  const [site, data] = fresh();
  site.play[0].icon = 'Not Valid';
  assert.equal(validate(site, data).length, 1);
});
test('each game has a folder with a README, a project entry and a play slot with icon and controls', () => {
  const fail = change => { const [site, data] = fresh(); change(site, data); return validate(site, data).join('\n'); };
  const game = (data, slug = 'sky-hop') => data.projects.find(p => p.slug === slug);
  assert.match(fail((s, d) => { game(d).added = '2026-12-07'; }), /小遊戲（分類 play）不寫加入日期/);
  assert.match(fail(s => { s.play = s.play.filter(x => x.id !== 'sky-hop'); }), /天空跳躍」：site\.json 的 play 也要有一格/);
  assert.match(fail(s => { s.play.push({ id: 'lonely', label: { zh: '孤單', en: 'Lonely' }, text: null, url: 'games/sky-hop/', placeholder: false, icon: 'drone',
    controls: { zh: '方向鍵', en: 'Arrows' } }); }), /孤單」：作品清單裡也要有一筆/);
  assert.match(fail(s => { s.play[0].url = 'games/tiny-drive/'; }), /url 要跟作品清單一樣/);
  assert.match(fail(s => { delete s.play[0].icon; }), /要有 icon/);
  assert.match(fail(s => { delete s.play[0].controls; }), /要有操作提示 controls/);
  assert.match(fail(s => { s.play[0].controls.en = ''; }), /操作提示（controls）要中英文都填/);
  // a game whose folder has no README (apps/guitar/ has none)
  assert.match(fail((s, d) => { game(d).url = 'apps/guitar/'; s.play[0].url = 'apps/guitar/'; }), /apps\/guitar\/ 裡要有 README\.md/);
  assert.match(fail(s => { s.play[0].titleCard = 'yes'; }), /titleCard 只能是 true 或 false/);
  assert.match(fail(s => { s.play[0].url = 'games/sky-hop/index.html'; }), /url 要跟作品清單一樣/);
  assert.match(fail((s, d) => { game(d).url = 'games/sky-hop/index.html'; s.play[0].url = 'games/sky-hop/index.html'; }), /網址要是遊戲自己的資料夾/);
  // external games: https only, no folder or README needed
  const external = url => (s, d) => { game(d).url = url; s.play[0].url = url; };
  assert.equal(fail(external('https://games.example/sky-hop/')), '');
  assert.match(fail(external('http://games.example/sky-hop/')), /外部遊戲的網址只能是 https:\/\//);
  assert.match(fail(external('javascript:alert(1)')), /外部遊戲的網址只能是 https:\/\//);
  // a placeholder slot needs no project
  assert.equal(fail(s => { s.play.push({ id: 'soon', label: { zh: '之後', en: 'Later' }, text: null, url: null, placeholder: true }); }), '');
});
test('non UTF-8 pages keep every byte', () => {
  const big5 = Buffer.from([0x3c, 0x21, 0x64, 0x6f, 0x63, 0x74, 0x79, 0x70, 0x65, 0x3e, 0xa4, 0xa4, 0xa4, 0xe5]);
  assert.equal(hostableBytes(big5).bytes, big5);
  const { bytes, utf8 } = hostableBytes(Buffer.concat([Buffer.from('<p>'), big5.subarray(10)]));
  assert.equal(utf8, false);
  assert.deepEqual(bytes.subarray(-7), Buffer.from([0x3c, 0x70, 0x3e, 0xa4, 0xa4, 0xa4, 0xe5]));
});
test('a shown page has to exist in the root, and needs has to be a page kind the layout has', () => {
  const [site, data] = fresh();
  site.pages.push({ id: 'gone', file: 'gone.html', label: { zh: '不見', en: 'Gone' }, show: true });
  site.pages.push({ id: 'hidden', file: 'hidden.html', label: { zh: '藏', en: 'Hidden' }, show: false });
  site.pages.push({ id: 'odd', file: 'page.html?id=odd', label: { zh: '怪', en: 'Odd' }, show: true, needs: 'forum' });
  const errors = validate(site, data);
  assert.equal(errors.length, 2, errors.join('\n'));
  assert.match(errors.join('\n'), /頁面「不見」：網站裡沒有 gone\.html 這一頁/);
  assert.match(errors.join('\n'), /頁面「怪」：網站的版面沒有「forum」這種頁（認得的：writing、column、log、topic、post）/);
});
test('project icons are the project\'s own mark, never a screenshot; collections list valid members', () => {
  const [site, data] = fresh();
  const synox = data.projects.find(p => p.slug === 'synox');
  const zoo = data.projects.find(p => p.slug === 'tool-zoo');
  assert.ok(zoo.members.length >= 5, 'PersonalToolZoo lists its tools');
  for (const m of zoo.members) assert.ok(m.icon, `${m.slug} has its own mark`);
  const libs = data.projects.find(p => p.slug === 'synox-libs');
  assert.ok(libs.icon && typeof libs.icon === 'object', 'SYNOX Libs has its own glyph, not the SYNOX logo and not the fallback letter');
  assert.notEqual(JSON.stringify(libs.icon), JSON.stringify(synox.icon));
  for (const m of zoo.members) assert.match(m.download, /^https:\/\/github\.com\/ChouYangEn\/PersonalToolZoo\/releases\/tag\//, `${m.slug} links its GitHub release`);
  synox.icon = 'apps/synox/media/synox-intro-poster.jpg';                     // a screenshot, not a logo
  data.projects.find(p => p.slug === 'shunda').icon = { glyph: '順順順', fg: 'blue' };
  synox.showcase = 'huge';
  zoo.members.push({ slug: 'git-helper-pro', title: { zh: 'x' }, summary: { zh: 'x', en: 'x' }, url: 'javascript:1', download: 'javascript:2' });
  const errors = validate(site, data);
  for (const bit of ['.svg、.png 或 .webp', 'glyph 要是一到兩個字', 'fg 要像', 'showcase 只能是', '代號要是唯一', '中文和英文標題都要填', '的連結', '下載連結（download）']) {
    assert.ok(errors.some(e => e.includes(bit)), `missing error: ${bit}\n${errors.join('\n')}`);
  }
});
test('projects and collection members may carry the owner\'s rating: one star, half a star, or nothing', () => {
  const [site, data] = fresh();
  const zoo = data.projects.find(p => p.slug === 'tool-zoo');
  const rated = Object.fromEntries(zoo.members.filter(m => m.rating != null).map(m => [m.slug, m.rating]));
  assert.deepEqual(rated, { 'git-helper-pro': 1, 'video-downloader': 0.5, 'video-notes': 0.5 }, 'only the tools the owner rated carry a rating');
  const works = Object.fromEntries(data.projects.filter(p => p.rating != null).map(p => [p.slug, p.rating]));
  assert.deepEqual(works, { synox: 1, shunda: 1, 'synox-libs': 1, 'tool-zoo': 1, 'egg-kitchen': 1, 'infinity-treeview': 0.5, 'string-toolkit': 0.5 }, 'and only these works');
  data.projects[0].rating = 0.5;
  zoo.members[0].rating = null;
  assert.deepEqual(validate(site, data), [], 'a project may be rated; null is the same as not writing it');
  data.projects[0].rating = 5;
  zoo.members[0].rating = 3.5;
  zoo.members[1].rating = '1';
  const errors = validate(site, data);
  assert.equal(errors.length, 3, errors.join('\n'));
  assert.ok(errors.every(e => e.includes('推薦（rating）只能是 1（一顆星）或 0.5（半顆星）')), errors.join('\n'));
});
test('the LLM trio: three cards tagged LLM, the pack is a collection of three members, no PyPI install claims yet', () => {
  const [, data] = fresh();
  const P = slug => data.projects.find(p => p.slug === slug);
  for (const slug of ['ntu-easy-llm', 'ai-cli-wrappers', 'llm-gateway']) {
    assert.ok(P(slug).tags.includes('LLM'), `${slug} carries the LLM tag`);
    assert.ok(P(slug).positioning?.zh && P(slug).positioning?.en, `${slug} says what it is`);
  }
  const pack = P('ai-cli-wrappers');
  assert.equal(pack.members.length, 3);
  assert.equal(pack.focus, false);
  const modules = { claude: 'claude', codex: 'codex', copilot: 'copilot' };
  for (const m of pack.members) {
    assert.equal(m.url, `https://github.com/ChouYangEn/isd_easy_llm_subscription/blob/v0.6.0/src/isd_easy_llm_subscription/${modules[m.slug]}.py`, `${m.slug} links its module in the merged repo at the tag`);
    assert.equal(m.download, 'https://github.com/ChouYangEn/isd_easy_llm_subscription/releases/tag/v0.6.0', `${m.slug} downloads from the v0.6.0 release`);
    assert.equal(m.version, '0.6.0');
  }
  assert.ok(!/正在併|搬遷中/.test(JSON.stringify(pack)) && !/being merged|\(moving\)/.test(JSON.stringify(pack)), 'the merge is done: no "being merged" / "moving" wording left');
  assert.match(pack.summary.zh, /合併成一個套件（v0\.6\.0）/);
  assert.ok(pack.deep.evidence.some(e => e.url === 'https://github.com/ChouYangEn/isd_easy_llm_subscription'), 'evidence links the merged repo');
  assert.equal(P('ntu-easy-llm').repo, 'https://github.com/ChouYangEn/ntu_easy_llm', 'the repo is not renamed yet');
  const all = readdirSync(new URL('../data/', import.meta.url)).filter(f => f.endsWith('.json')).map(f => readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8')).join('\n');
  assert.ok(!/pypi\.org\/project\/(isd|ntu)[-_]easy|pip install (isd|ntu)[-_]easy/i.test(all), 'no PyPI install claim until the packages are published (an unrelated tksheet link in posts.json is fine)');
});
test('a project may say what it is (positioning) and that its screenshots are still to come (coverTodo); works in progress share the upcoming format', () => {
  const [site, data] = fresh();
  const P = slug => data.projects.find(p => p.slug === slug);
  for (const slug of ['synox', 'shunda', 'string-toolkit', 'synox-libs']) assert.ok(P(slug).positioning?.zh && P(slug).positioning?.en, `${slug} says what it is`);
  assert.equal(P('ai-cli-wrappers').focus, false, 'ClaudeLogin is a small tool, not featured');
  assert.ok(P('karastrum').cover && P('karastrum').coverTodo === undefined, 'KaraStrum has a real screenshot now, so no coverTodo');
  assert.deepEqual(site.upcomingWorks, [], 'MuSheefacT moved from the works in progress to the works list');
  assert.ok(P('musheefact') && !site.upcoming.some(u => u.id === 'musheefact'));
  const wip = { id: 'score-desk', title: { zh: '樂譜工作台', en: 'Score desk' }, pitch: { zh: '一句話', en: 'One line' },
    genre: { zh: '音樂工具', en: 'Music tool' }, status: 'in-development', target: null, reveal: false, cover: null, coverTodo: true };
  const libs = P('synox-libs');
  assert.ok(libs.focus && libs.members.length >= 20, 'SYNOX_Libs is featured and lists its packs');
  for (const m of libs.members) assert.match(m.url, /^https:\/\/github\.com\/ChouYangEn\/SYNOX_Libs\/tree\/main\/packs\/[a-z0-9-]+$/, `${m.slug} links its pack folder`);
  const sdk = P('isd-framework-sdk');
  assert.ok(sdk.positioning && sdk.members.length >= 10, 'ISDPythonFrameworkSDK is a collection of its modules');
  for (const m of sdk.members) assert.match(m.url, /^https:\/\/github\.com\/ChouYangEn\/ISDPythonFrameworkSDK\/tree\/master\/src\/isd_py_framework_sdk\/[a-z_]+$/, `${m.slug} links its module folder`);
  P('synox').positioning = { zh: '一'.repeat(31), en: 'x' };
  P('shunda').positioning = { zh: '甲\n乙', en: 'x' };
  P('guitar').positioning = { zh: '甲' };
  P('karastrum').coverTodo = 'yes';
  P('string-toolkit').coverTodo = true; P('string-toolkit').cover = 'assets/covers/shunda-decode.png';
  site.upcomingWorks = [wip, { ...wip }, { ...wip, id: 'ninja' }];
  const errors = validate(site, data);
  for (const bit of ['定位（zh）太長了', '定位（zh）只能有一行', '定位（positioning）要中英文都填', '截圖待補（coverTodo）要寫 true 或 false', '已經有截圖（cover）了', '還在做的作品「樂譜工作台」：id 重複了']) {
    assert.ok(errors.some(e => e.includes(bit)), `missing error: ${bit}\n${errors.join('\n')}`);
  }
  assert.equal(errors.filter(e => e.includes('id 重複了')).length, 2, 'ids are unique across the upcoming games and the works in progress');
});

test('memberNoun: only the SDK collection says modules; the field needs zh and en, and the layouts read it with 工具/tools as default', () => {
  const [site, data] = fresh();
  const P = slug => data.projects.find(p => p.slug === slug);
  assert.deepEqual(P('isd-framework-sdk').memberNoun, { zh: '模組', en: 'modules' });
  for (const slug of ['tool-zoo', 'synox-libs']) assert.equal(P(slug).memberNoun, undefined, `${slug} keeps the default noun`);
  assert.deepEqual(validate(site, data).filter(e => e.includes('memberNoun')), []);
  P('tool-zoo').memberNoun = { zh: '模組' };
  assert.ok(validate(site, data).some(e => e.includes('memberNoun')), 'a half-filled memberNoun is refused');
  const root = resolve(import.meta.dirname, '..');
  const siteJs = readFileSync(join(root, 'core/site.js'), 'utf8');
  assert.match(siteJs, /memberNoun: p\.memberNoun \?\? \{ zh: '工具', en: 'tools' \}/);
  for (const f of ['layout/chapters.js', 'layout/gallery.js', 'layout/project.js']) {
    const src = readFileSync(join(root, f), 'utf8');
    assert.ok(!/個工具|\{n\} tools/.test(src), `${f} has no hard-coded member noun`);
  }
  for (const f of ['layout/chapters.js', 'layout/project.js']) assert.match(readFileSync(join(root, f), 'utf8'), /noun: t\(p\.memberNoun\)/, `${f}: the works card reads memberNoun`);
});
test('a zh card shows the real name it hides in parentheses on its kicker line; en cards and notes such as （學習筆記） get nothing', () => {
  const [, data] = fresh();
  const src = readFileSync(resolve(import.meta.dirname, '../layout/chapters.js'), 'utf8');
  const fn = src.match(/export const hiddenName = (\(site, p\) => \{[\s\S]*?\n\};)/);
  assert.ok(fn, 'chapters.js has hiddenName');
  const hiddenName = new Function(`return ${fn[1]}`)();
  const at = lang => ({ t: v => v[lang] ?? v.zh });
  const named = data.projects.filter(p => hiddenName(at('zh'), p)).map(p => [p.slug, hiddenName(at('zh'), p)]);
  const by = Object.fromEntries(named);
  assert.equal(by.karastrum, 'KaraStrum');
  assert.equal(by.musheefact, 'MuSheefacT');
  assert.ok(named.length >= 10, `about ten cards show a hidden name (${named.length})`);
  for (const slug of ['balance-bot', 'ntu-easy-llm']) assert.equal(hiddenName(at('zh'), data.projects.find(p => p.slug === slug)), null, `${slug}: the parenthesis is a note, not a name`);
  assert.deepEqual(data.projects.filter(p => hiddenName(at('en'), p)).map(p => p.slug), [], 'en cards are unchanged');
  assert.equal((src.match(/class: 'kind' \}, kindLine\(site, p, /g) ?? []).length, 2, 'both works cards (small and wide) use the kicker line');
});
