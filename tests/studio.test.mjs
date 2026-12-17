// studio 的伺服器：在暫存資料夾裡的一份網站副本上跑，埠自動選。
import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { startStudio } from '../tools/studio.mjs';
import { read, format, validateActivity } from '../tools/content.mjs';
import { allowList } from '../core/activity.js';

const root = mkdtempSync(join(tmpdir(), 'studio-test-'));
const outside = mkdtempSync(join(tmpdir(), 'studio-outside-'));
const put = (path, text = 'x') => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
mkdirSync(join(root, 'data'));
for (const f of ['site.json', 'lab-projects.json']) copyFileSync(join('data', f), join(root, 'data', f));
// 設定檔用到的本地檔案，放一個假的就好。
const sitePhoto = JSON.parse(readFileSync(join('data', 'site.json'), 'utf8')).photo;
if (sitePhoto) put(sitePhoto);
for (const p of read('projects').projects) {
  const own = [p.url, p.cover, p.preview?.src, p.preview?.poster, typeof p.icon === 'string' ? p.icon : null,
    ...(p.members ?? []).flatMap(m => [m.url, m.image, typeof m.icon === 'string' ? m.icon : null])];
  for (const url of own) if (url && !/^https:/.test(url)) put(url.endsWith('/') ? url + 'index.html' : url, '<!doctype html><title>t</title>');
}
// 小遊戲區指到的檔案也放假的。
for (const g of read('site').play ?? []) if (g.url && !/^https:/.test(g.url)) put(g.url.endsWith('/') ? g.url + 'index.html' : g.url, '<!doctype html><title>g</title>');
// every game folder has a README (tools/content.mjs validateGames)
for (const p of read('projects').projects) if (['play', 'sim'].includes(p.category) && p.url?.endsWith('/')) put(p.url + 'README.md', '# g\n');
put('index.html', '<!doctype html>home');
put('gallery.html', '<!doctype html>works');
// the site's other pages that data/site.json shows (a shown page has to exist in the root)
const shownPages = [...new Set(['page.html', ...read('site').pages.filter(p => p.show).map(p => p.file.split('?')[0])])];   // page.html is the custom-page template
for (const f of shownPages) if (!['index.html', 'gallery.html'].includes(f)) put(f, '<!doctype html><title>p</title>');
put('_inbox/note.txt', 'private');
put('PRIVATE.txt', 'private');
put('.hidden/secret.txt', 'private');

// 「重新抓一次」用的假 GitHub：每個 repo 都公開、一個 commit；個人頁日曆抓不到。記下每次呼叫。
const githubCalls = [];
async function fakeGitHub(url, init = {}) {
  githubCalls.push({ url, headers: init.headers ?? {} });
  const path = new URL(url).pathname;
  const reply = (status, body) => ({ ok: status < 300, status, headers: new Headers(), json: async () => body, text: async () => '' });
  if (!url.startsWith('https://api.github.com/')) return reply(404, {});
  if (path.endsWith('/releases')) return reply(200, []);
  if (path.endsWith('/commits')) return reply(200, [{ commit: { author: { date: new Date().toISOString() } } }]);
  return reply(200, { private: false, visibility: 'public', stargazers_count: 1, pushed_at: new Date().toISOString(), archived: false });
}
const studio = await startStudio({ root, port: 0, maxVideo: 1024 * 1024, fetch: fakeGitHub });   // 影片上限縮到 1 MB，測得到「太大」
const port = studio.studio.address().port;
const previewPort = studio.preview.address().port;
test.after(async () => {
  await studio.close();
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

function call(path, { method = 'GET', headers = {}, body, to = port } = {}) {
  return new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port: to, path, method, headers: { host: `127.0.0.1:${to}`, ...headers } }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* 不是 JSON */ }
        done({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', fail);
    req.end(body);
  });
}
const origin = `http://127.0.0.1:${port}`;
const auth = (extra = {}) => ({ origin, 'x-studio-token': studio.token, ...extra });
const state = async () => (await call('/api/state', { headers: { 'x-studio-token': studio.token } })).json;
const save = (site, projects, versions) => call('/api/save', { method: 'POST', headers: auth({ 'content-type': 'application/json' }),
  body: JSON.stringify({ site, projects, versions }) });
/** 跟瀏覽器送的一樣：4 位元組的清單長度、清單 JSON、依序接上每個檔案。 */
function pack(files) {
  const head = Buffer.from(JSON.stringify({ files: files.map(([path, text]) => ({ path, size: Buffer.byteLength(text) })) }));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(head.length);
  return Buffer.concat([length, head, ...files.map(([, text]) => Buffer.from(text))]);
}
const importApp = (slug, files, extra = '') => call(`/api/import?slug=${encodeURIComponent(slug)}${extra}`, { method: 'POST', headers: auth(), body: pack(files) });

test('the page carries the token; the copy of the site is valid', async () => {
  const page = await call('/');
  assert.equal(page.status, 200);
  assert.ok(page.text.includes(studio.token));
  assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(page.headers['x-frame-options'], 'DENY');
  assert.deepEqual((await state()).errors, []);
});

test('requests with another Host are refused on both ports', async () => {
  for (const host of ['evil.example:' + port, `127.0.0.1:${port + 1}`, '127.0.0.1', 'localhost', `127.0.0.1.evil.example:${port}`]) {
    assert.equal((await call('/', { headers: { host } })).status, 421, host);
  }
  assert.equal((await call('/api/state', { headers: { host: 'rebind.example', 'x-studio-token': studio.token } })).status, 421);
  assert.equal((await call('/apps/synox/', { to: previewPort, headers: { host: 'evil.example' } })).status, 421);
  assert.equal((await call('/', { headers: { host: `localhost:${port}` } })).status, 200);
});

test('apps, the site pages and data are not served on the studio port, only on the preview port', async () => {
  for (const path of ['/apps/synox/', '/apps/synox/index.html', '/gallery.html', '/data/site.json', '/tools/studio.mjs', '/core/README.md', '/..%2f..%2fdata/site.json']) {
    const res = await call(path);
    assert.equal(res.status, 404, path);
    assert.ok(!res.text.includes(studio.token));
  }
  for (const path of ['/core/site.js', '/core/gallery.js', '/core/journey.js', '/core/preview.js']) assert.equal((await call(path)).status, 200, path);
  // 畫面 import core/site.js，它再 import 的檔案也要拿得到，不然整個 studio 打不開
  const imports = [...readFileSync('core/site.js', 'utf8').matchAll(/^import .* from '\.\/([a-z-]+\.js)';/gm)].map(m => m[1]);
  assert.ok(imports.length >= 8);
  for (const file of imports) assert.equal((await call(`/core/${file}`)).status, 200, file);
  assert.equal((await call('/apps/synox/', { to: previewPort })).status, 200);
  assert.equal((await call('/gallery.html', { to: previewPort })).status, 200);
  assert.ok(!(await call('/', { to: previewPort })).text.includes(studio.token));
});

test('the preview port hides private and hidden files', async () => {
  for (const path of ['/_inbox/note.txt', '/PRIVATE.txt', '/.hidden/secret.txt', '/%2e%2e/PRIVATE.txt', '/%2e%2e/%2e%2e/_inbox/note.txt', '/data/../../x']) {
    assert.equal((await call(path, { to: previewPort })).status, 404, path);
  }
  // a climb out of the root is folded back into it: at most the site's own home page, never a file outside
  const up = await call('/%2e%2e/', { to: previewPort });
  assert.ok(up.status === 404 || up.text === '<!doctype html>home', `/%2e%2e/ gave ${up.status}`);
  assert.equal((await call('/data/site.json', { to: previewPort })).status, 200);
  assert.equal((await call('/data/site.json', { to: previewPort, method: 'POST' })).status, 405);
});

test('state and actions need the token and the studio Origin', async () => {
  assert.equal((await call('/api/state')).status, 403);
  assert.equal((await call('/api/state', { headers: { 'x-studio-token': 'nope' } })).status, 403);
  assert.equal((await call('/api/state', { headers: { 'x-studio-token': studio.token, 'sec-fetch-site': 'same-site' } })).status, 403);
  const s = await state();
  const body = JSON.stringify({ site: s.site, projects: s.projects, versions: s.versions });
  const cases = [
    {},                                                            // 沒有 Origin、沒有通行碼
    { origin },                                                    // 沒有通行碼
    { origin, 'x-studio-token': 'a'.repeat(48) },                  // 通行碼錯
    { 'x-studio-token': studio.token },                            // 沒有 Origin
    { origin: `http://127.0.0.1:${previewPort}`, 'x-studio-token': studio.token },   // 預覽頁送來的
    { origin: 'http://evil.example', 'x-studio-token': studio.token },
  ];
  for (const headers of cases) {
    for (const action of ['/api/save', '/api/import?slug=x', '/api/upload?name=a.png', '/api/upload-video?name=a.mp4&slug=synox', '/api/refresh-activity']) {
      assert.equal((await call(action, { method: 'POST', headers, body })).status, 403, `${action} ${JSON.stringify(headers)}`);
    }
  }
  assert.equal((await call('/api/state', { method: 'POST', headers: auth() })).status, 404);
  assert.equal((await call('/api/write?path=x', { method: 'POST', headers: auth() })).status, 404);
  assert.ok(!existsSync(join(root, 'apps', 'x')));
  assert.ok(!existsSync(join(root, 'assets', 'previews')) && !existsSync(join(root, 'apps', 'synox', 'media', 'a.mp4')));
  assert.ok(!existsSync(join(root, 'data', 'activity.json')) && githubCalls.length === 0, 'refused refreshes never reach GitHub');
});

test('refresh-activity fetches without a token, writes data/activity.json and lists it as changed', async () => {
  assert.equal((await state()).activity, null);
  assert.equal((await call('/api/refresh-activity', { headers: { 'x-studio-token': studio.token } })).status, 404, 'GET is not an action');
  const res = await call('/api/refresh-activity', { method: 'POST', headers: auth() });
  assert.equal(res.status, 200);
  assert.equal(res.json.written, true);
  assert.ok(res.json.changed.includes('data/activity.json'));
  assert.ok(githubCalls.length > 0 && githubCalls.every(c => !c.headers.Authorization), 'never sends a token');
  const file = JSON.parse(readFileSync(join(root, 'data', 'activity.json'), 'utf8'));
  assert.equal(file.source, 'local');
  assert.deepEqual(res.json.activity, file);
  assert.deepEqual(validateActivity(file, allowList(read('site').activity, read('projects').projects).repos), []);
  assert.deepEqual((await state()).activity, file);
});

test('save writes the change, keeps a backup and unknown fields', async () => {
  const before = readFileSync(join(root, 'data/site.json'), 'utf8');
  const s = await state();
  s.site.intro.zh = '新的介紹 <b>不是 HTML</b>';
  s.site.custom = { kept: true };
  s.projects.projects[0].extra = 1;
  const res = await save(s.site, s.projects, s.versions);
  assert.equal(res.status, 200, res.text);
  const after = JSON.parse(readFileSync(join(root, 'data/site.json'), 'utf8'));
  assert.equal(after.intro.zh, '新的介紹 <b>不是 HTML</b>');
  assert.deepEqual(after.custom, { kept: true });
  assert.equal(read('projects', root).projects[0].extra, 1);
  const backups = readdirSync(join(root, '.studio-backup'));
  assert.ok(backups.some(f => f.startsWith('site-') && readFileSync(join(root, '.studio-backup', f), 'utf8') === before));
  assert.ok(res.json.changed.includes('data/site.json'));
  assert.notEqual(res.json.versions.site, s.versions.site);
  assert.ok(!readdirSync(join(root, 'data')).some(f => f.endsWith('.tmp')));
});

test('a file changed on disk since loading is not overwritten', async () => {
  const s = await state();
  const file = join(root, 'data/lab-projects.json');
  const edited = readFileSync(file, 'utf8').replace('"Play"', '"Fun"');
  writeFileSync(file, edited);
  s.projects.projects[1].focus = false;
  const res = await save(s.site, s.projects, s.versions);
  assert.equal(res.status, 409);
  assert.match(res.json.error, /被別的程式改過/);
  assert.equal(readFileSync(file, 'utf8'), edited);
});

test('invalid data is refused with readable errors and nothing is written', async () => {
  const s = await state();
  const site = readFileSync(join(root, 'data/site.json'), 'utf8');
  s.projects.projects[0].title.en = '';
  s.site.pages.push({ id: 'Bad Id', file: 'page.html?id=bad', label: { zh: '壞', en: 'Bad' }, show: true });
  s.site.intro.en = 'changed';
  const res = await save(s.site, s.projects, s.versions);
  assert.equal(res.status, 422);
  assert.equal(res.json.errors.length, 2);
  assert.match(res.json.errors[0], /^作品「SYNOX」：中文和英文標題都要填/);
  assert.equal(readFileSync(join(root, 'data/site.json'), 'utf8'), site);
  assert.equal((await call('/api/save', { method: 'POST', headers: auth(), body: 'not json' })).status, 400);
});

test('topics, page needs and project topics survive a save; a topic nobody defined is refused', async () => {
  const s = await state();
  assert.ok(s.site.topics.length >= 3 && s.site.pages.some(p => p.needs === 'writing'));
  s.site.topics.push({ id: 'music', label: { zh: '音樂', en: 'Music' }, intro: null, line: { zh: '只有中文', en: '' }, path: [], show: false, draft: true });
  s.projects.projects.at(-1).topics = ['music'];
  const res = await save(s.site, s.projects, s.versions);
  assert.equal(res.status, 200, res.text);
  const site = read('site', root), projects = read('projects', root);
  assert.deepEqual(site.topics.at(-1), { id: 'music', label: { zh: '音樂', en: 'Music' }, intro: null, line: { zh: '只有中文', en: '' }, path: [], show: false, draft: true });
  assert.deepEqual(site.topics.slice(0, -1), s.site.topics.slice(0, -1));
  assert.deepEqual(site.pages, s.site.pages);
  assert.deepEqual(site.identity, s.site.identity);
  assert.deepEqual(projects.projects.at(-1).topics, ['music']);
  assert.deepEqual(site.logCategories, s.site.logCategories, 'the log categories survive a save');
  const again = await state();
  again.projects.projects[0].topics = ['nobody'];
  const refused = await save(again.site, again.projects, again.versions);
  assert.equal(refused.status, 422);
  assert.match(refused.json.errors.join('\n'), /主題「nobody」不在網站的 topics 裡/);
});

test('importing one page places it verbatim and suggests an entry', async () => {
  const html = '<!DOCTYPE html>\n<title>My Demo</title>\n<img src="pic.png"><script src="https://cdn.example/x.js"></script>\n';
  const res = await importApp('my-demo', [['index.html', html]]);
  assert.equal(res.status, 200, res.text);
  assert.equal(readFileSync(join(root, 'apps/my-demo/index.html'), 'utf8'), html);
  assert.equal(res.json.entry.title.zh, 'My Demo');
  assert.equal(res.json.entry.url, 'apps/my-demo/');
  assert.equal(res.json.warnings.length, 1);
  assert.match(res.json.warnings[0], /pic\.png/);
  assert.equal(read('projects', root).projects.some(p => p.slug === 'my-demo'), false, 'the config waits for save');
});

test('importing a folder, and again only after confirming', async () => {
  const files = [['index.html', '<!doctype html><link href="css/a.css">'], ['css/a.css', 'body{}'], ['img/deep/b.png', 'png']];
  assert.equal((await importApp('folder-app', files)).status, 200);
  assert.equal(readFileSync(join(root, 'apps/folder-app/img/deep/b.png'), 'utf8'), 'png');
  const again = await importApp('folder-app', [['index.html', '<!doctype html>v2']]);
  assert.equal(again.status, 409);
  assert.equal(again.json.exists, true);
  assert.equal((await importApp('folder-app', [['index.html', '<!doctype html>v2']], '&replace=1')).status, 200);
  assert.equal(readFileSync(join(root, 'apps/folder-app/index.html'), 'utf8'), '<!doctype html>v2');
  assert.ok(existsSync(join(root, 'apps/folder-app/css/a.css')), 'files not in the new upload stay');
  const existing = await importApp('synox', [['index.html', '<!doctype html>new']], '&replace=1');
  assert.equal(existing.json.entry, null, 'an existing entry is kept');
  assert.ok(!existsSync(join(root, '.studio-backup')) || !readdirSync(join(root, '.studio-backup')).some(f => f.startsWith('incoming-')));
});

test('import refuses paths outside apps/<slug>/ and bad slugs', async () => {
  const bad = ['../evil.html', 'a/../../evil.html', '../../../evil.html', '/evil.html', 'C:/evil.html', 'c:evil.html', String.raw`..\evil.html`,
    '.git/config', 'sub/.htaccess', 'CON', 'aux.html', 'a//b', 'x.html.', outside.replace(/\\/g, '/') + '/evil.html'];
  for (const path of bad) {
    const res = await importApp('trav', [['index.html', 'ok'], [path, 'evil']]);
    assert.equal(res.status, 400, path);
  }
  for (const slug of ['../x', 'X', 'a/b', '..', 'con', '-a', 'a b', '']) {
    assert.equal((await importApp(slug, [['index.html', 'ok']])).status, 400, slug);
  }
  assert.equal((await importApp('no-index', [['page.html', 'ok']])).status, 400);
  const truncated = pack([['index.html', 'complete body']]).subarray(0, -3);
  assert.equal((await call('/api/import?slug=cut', { method: 'POST', headers: auth(), body: truncated })).status, 400);
  assert.ok(!existsSync(join(root, 'apps/trav')) || readdirSync(join(root, 'apps/trav')).length === 0);
  assert.ok(!existsSync(join(root, 'evil.html')) && !existsSync(join(root, 'apps/evil.html')) && readdirSync(outside).length === 0);
});

test('uploads take real images only, with safe names', async () => {
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(20)]);
  const up = name => call(`/api/upload?name=${encodeURIComponent(name)}`, { method: 'POST', headers: auth(), body: png });
  const first = await up('我的 Photo!.PNG');
  assert.equal(first.status, 200, first.text);
  assert.equal(first.json.path, 'assets/uploads/photo.png');
  assert.equal((await up('photo.png')).json.path, 'assets/uploads/photo-2.png');
  assert.equal((await up('../../evil.png')).json.path, 'assets/uploads/evil.png');
  assert.equal((await up('x.svg')).status, 415);
  assert.equal((await up('x.html')).status, 415);
  const fake = await call('/api/upload?name=x.png', { method: 'POST', headers: auth(), body: '<script>alert(1)</script>' });
  assert.equal(fake.status, 415);
  const huge = await call('/api/upload?name=x.png', { method: 'POST', headers: auth(), body: Buffer.concat([png, Buffer.alloc(20 * 1024 * 1024)]) });
  assert.equal(huge.status, 413);
  const s = await state();
  assert.ok(s.images.includes('assets/uploads/photo.png'));
  assert.deepEqual(s.sitePages, [...new Set(['index.html', 'gallery.html', ...shownPages])].sort());
});

test('preview videos: mp4 or webm only, placed by project, then saved as the preview', async () => {
  const mp4 = Buffer.concat([Buffer.from('00000020', 'hex'), Buffer.from('ftypisom'), Buffer.alloc(40)]);
  const webm = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(40)]);
  const up = (name, slug, body = mp4, headers = {}) =>
    call(`/api/upload-video?name=${encodeURIComponent(name)}&slug=${encodeURIComponent(slug)}`, { method: 'POST', headers: auth(headers), body });
  // 放在網站裡的作品（有 apps/<slug>/）放進它的 media/；其他放 assets/previews/。
  const hosted = await up('My Clip!.MP4', 'synox');
  assert.equal(hosted.status, 200, hosted.text);
  assert.equal(hosted.json.path, 'apps/synox/media/my-clip.mp4');
  assert.deepEqual(readFileSync(join(root, 'apps/synox/media/my-clip.mp4')), mp4);
  assert.equal((await up('my-clip.mp4', 'synox')).json.path, 'apps/synox/media/my-clip-2.mp4');
  assert.equal((await up('demo.webm', 'tool-zoo', webm)).json.path, 'assets/previews/demo.webm');
  assert.equal((await up('../../../evil.mp4', 'tool-zoo')).json.path, 'assets/previews/evil.mp4');
  // 擋：副檔名、內容不像影片、壞的代號、太大。
  for (const name of ['clip.mov', 'clip.html', 'clip.svg', 'clip']) assert.equal((await up(name, 'synox')).status, 415, name);
  assert.equal((await up('fake.mp4', 'synox', '<script>alert(1)</script>')).status, 415);
  assert.equal((await up('fake.webm', 'synox', mp4)).status, 415, 'an mp4 renamed to webm');
  assert.equal((await up('empty.mp4', 'synox', Buffer.alloc(0))).status, 400);
  for (const slug of ['../x', 'X', '', 'con', 'a/b']) assert.equal((await up('a.mp4', slug)).status, 400, slug);
  const huge = Buffer.concat([mp4, Buffer.alloc(1024 * 1024)]);
  assert.equal((await up('huge.mp4', 'synox', huge)).status, 413);
  assert.equal((await up('huge.mp4', 'synox', huge, { 'transfer-encoding': 'chunked' })).status, 413, 'no length given: counted while receiving');
  for (const dir of ['apps/synox/media', 'assets/previews']) {
    assert.ok(!readdirSync(join(root, dir)).some(f => f.startsWith('.') || /^(fake|empty|huge|clip)\./.test(f)), `${dir}: nothing left behind`);
  }
  assert.ok(!existsSync(join(root, 'x')) && !existsSync(join(root, 'evil.mp4')) && readdirSync(outside).length === 0);

  // 上傳的影片出現在清單上，存成作品的預覽；壞的範圍不存。
  const s = await state();
  assert.ok(s.videos.includes('apps/synox/media/my-clip.mp4') && s.videos.includes('assets/previews/demo.webm'));
  const zoo = s.projects.projects.find(p => p.slug === 'tool-zoo');
  zoo.preview = { src: 'assets/previews/demo.webm', poster: null, start: 5, end: 2 };
  const refused = await save(s.site, s.projects, s.versions);
  assert.equal(refused.status, 422);
  assert.deepEqual(refused.json.errors, ['作品「個人工具動物園（PersonalToolZoo）」的預覽影片：結束秒數（2）要比開始秒數（5）大']);
  zoo.preview.end = 9.5;
  const saved = await save(s.site, s.projects, s.versions);
  assert.equal(saved.status, 200, saved.text);
  assert.deepEqual(read('projects', root).projects.find(p => p.slug === 'tool-zoo').preview,
    { src: 'assets/previews/demo.webm', poster: null, start: 5, end: 9.5 });
  assert.equal((await call(`/assets/previews/demo.webm`, { to: previewPort, headers: { range: 'bytes=0-3' } })).status, 206);
  assert.match((await call('/')).headers['content-security-policy'], new RegExp(`media-src http://127\.0\.0\.1:${previewPort} `));
});

test('review (legacy boolean body): checking a post writes "reviewed": true after status, unchecking removes it, nothing else changes', async () => {
  const file = join(root, 'data', 'posts.json');
  const post = (id, hash, extra = {}) => ({ id, hash, kind: 'article', status: 'published', ...extra,
    title: { zh: `標題 ${id}`, en: null }, summary: null, date: '2026-12-01', langs: ['zh'] });
  const original = format('posts', { posts: [post('a', 'aaaaaaa'), post('b', 'bbbbbbb', { reviewed: false }), post('c', 'ccccccc', { reviewed: true })] });
  writeFileSync(file, original);
  const listed = (await state()).posts;
  assert.deepEqual(listed.map(p => [p.id, p.reviewed, p.title]), [['a', false, '標題 a'], ['b', false, '標題 b'], ['c', true, '標題 c']]);
  const review = (id, reviewed, headers = auth()) => call('/api/review', { method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ id, reviewed }) });

  // 跟其他會改檔的動作一樣要通行碼和 studio 的 Origin。
  assert.equal((await review('a', true, { 'x-studio-token': studio.token })).status, 403);
  assert.equal((await review('a', true, { origin })).status, 403);
  assert.equal(readFileSync(file, 'utf8'), original);

  const on = await review('a', true);
  assert.equal(on.status, 200, on.text);
  assert.equal(on.json.posts.find(p => p.id === 'a').reviewed, true);
  assert.ok(on.json.changed.includes('data/posts.json'));
  const a = read('posts', root).posts[0];
  assert.deepEqual(Object.keys(a).slice(0, 5), ['id', 'hash', 'kind', 'status', 'reviewed'], 'reviewed sits right after status');
  assert.equal(a.reviewed, true);
  const text = readFileSync(file, 'utf8');
  assert.equal(text, format('posts', read('posts', root)), 'written in the project format');
  assert.equal(text.replace('\n      "reviewed": true,', ''), original, 'only one line added');
  assert.ok(readdirSync(join(root, '.studio-backup')).some(f => f.startsWith('posts-')), 'a backup was kept');

  // false 也算未審：勾了變 true；取消就拿掉欄位。
  assert.equal((await review('b', true)).status, 200);
  assert.equal(read('posts', root).posts[1].reviewed, true);
  for (const id of ['a', 'b', 'c']) assert.equal((await review(id, false)).status, 200, id);
  assert.ok(read('posts', root).posts.every(p => !Object.hasOwn(p, 'reviewed')), 'unchecking removes the field');
  assert.ok(!readFileSync(file, 'utf8').includes('reviewed'));

  // 壞的要求不改檔。
  const before = readFileSync(file, 'utf8');
  assert.equal((await review('nope', true)).status, 404);
  assert.equal((await review('a', 'yes')).status, 400);
  assert.equal((await call('/api/review', { method: 'POST', headers: auth(), body: 'not json' })).status, 400);
  assert.equal(readFileSync(file, 'utf8'), before);
  rmSync(file);
  assert.equal((await state()).posts, null);
});

test('review: three explicit states (unreviewed / final / reviewed) can be switched in any direction and never collapse into each other', async () => {
  const file = join(root, 'data', 'posts.json');
  const post = (id, hash, extra = {}) => ({ id, hash, kind: 'article', status: 'published', ...extra,
    title: { zh: `標題 ${id}`, en: null }, summary: null, date: '2026-12-01', langs: ['zh', 'en'] });
  const original = format('posts', { posts: [post('a', 'aaaaaaa'), post('b', 'bbbbbbb', { reviewed: 'final' }), post('c', 'ccccccc', { reviewed: true }),
    { ...post('d', 'ddddddd', { status: 'planned' }), langs: [] }] });
  writeFileSync(file, original);
  const listed = (await state()).posts;
  assert.deepEqual(listed.map(p => [p.id, p.review, p.reviewed, p.langs]), [['a', 'unreviewed', false, ['zh', 'en']], ['b', 'final', false, ['zh', 'en']],
    ['c', 'reviewed', true, ['zh', 'en']], ['d', 'unreviewed', false, []]], '待終審對訪客仍是沒審（reviewed false），但自己的狀態是 final');
  const set = (id, st, headers = auth()) => call('/api/review', { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ id, state: st }) });
  const value = id => read('posts', root).posts.find(p => p.id === id).reviewed;

  assert.equal((await set('a', 'final', { 'x-studio-token': studio.token })).status, 403);
  assert.equal(readFileSync(file, 'utf8'), original);

  // 未審 → 待終審：寫 "final"、放在 status 後面；其他欄位原樣
  const toFinal = await set('a', 'final');
  assert.equal(toFinal.status, 200, toFinal.text);
  assert.deepEqual(toFinal.json.posts.map(p => p.review), ['final', 'final', 'reviewed', 'unreviewed']);
  assert.deepEqual(Object.keys(read('posts', root).posts[0]).slice(0, 5), ['id', 'hash', 'kind', 'status', 'reviewed']);
  assert.equal(value('a'), 'final');
  assert.equal(readFileSync(file, 'utf8').replace('\n      "reviewed": "final",', ''), original, 'only the one line (a) was added');

  // 待終審 → 已審 → 待終審（從已審退一步回待終審，不會變成未審）→ 未審（欄位拿掉）
  assert.equal((await set('a', 'reviewed')).status, 200);
  assert.equal(value('a'), true);
  assert.equal((await set('a', 'final')).status, 200);
  assert.equal(value('a'), 'final');
  assert.equal((await set('c', 'final')).status, 200);
  assert.equal(value('c'), 'final', '已審可以直接退回待終審');
  assert.equal((await set('b', 'unreviewed')).status, 200);
  assert.ok(!Object.hasOwn(read('posts', root).posts[1], 'reviewed'));
  assert.equal((await set('b', 'unreviewed')).status, 200, 'setting the same state twice is harmless');
  assert.equal(readFileSync(file, 'utf8'), format('posts', read('posts', root)), 'always written in the project format');
  // 設成跟現在一樣的狀態不改檔、不留備份以外的痕跡
  const same = readFileSync(file, 'utf8');
  assert.equal((await set('a', 'final')).status, 200);
  assert.equal(readFileSync(file, 'utf8'), same);

  // 壞的要求：不認得的狀態、舊布林跟新欄位混用、缺 id——都不改檔
  assert.equal((await set('a', 'Final')).status, 400);
  assert.equal((await set('a', 'yes')).status, 400);
  assert.equal((await set('a', undefined)).status, 400);
  assert.equal((await set('nope', 'final')).status, 404);
  assert.equal(readFileSync(file, 'utf8'), same);
  rmSync(file);
});

test('review tab (the studio page): every post has a three-way choice, the filter can show only 待終審', async () => {
  const app = (await call('/app.js')).text;
  assert.match(app, /REVIEW_STATES\.map\(state => el\('label'/, 'one radio per state');
  for (const f of ["'all'", "'hidden'", "REVIEW_STATES.map(s => [s, REVIEW_LABELS[s]])"]) assert.ok(app.includes(f), f);
  assert.ok(app.includes('node tools/inventory.mjs --list final'), 'the CLI route is mentioned');
});
