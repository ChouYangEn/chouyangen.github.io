// studio：在瀏覽器裡改網站內容的本機小工具。用法：node tools/studio.mjs [port]（預設 8010），或雙擊 studio.cmd。
// 只綁 127.0.0.1。會改檔的只有這幾個動作：save、import、upload、upload-video、refresh-activity、review。不會 commit、不會 push。
// review 只改 data/posts.json 裡一篇文章的 reviewed（三態：已審＝true、待終審＝"final"、未審＝拿掉這個欄位），其他內容照原樣寫回。
// refresh-activity 只對外連到 GitHub（不帶任何 token），把結果寫進 data/activity.json；不開新的埠。
// 預覽（網站各頁和 apps/）開在另一個埠，匯入的頁面讀不到這裡的通行碼。
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, readdirSync, statSync, renameSync, rmSync, realpathSync, createWriteStream, copyFileSync } from 'node:fs';
import { join, resolve, extname, dirname, sep } from 'node:path';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { episodeOrder, isReviewed, reviewState, reviewValue, REVIEW_STATES, REVIEW_LABELS } from '../core/posts.js';
import { FILES, SLUG, IMAGE_EXT, VIDEO_EXT, MAX_FILE, reserved, format, write, writeAtomic, validate, hostableBytes, newEntry, inside, brokenLinks } from './content.mjs';
import { staticHandler, hostAllowed, TYPES } from './serve.mjs';
import { refresh as refreshActivity } from './activity.mjs';

const UI = join(import.meta.dirname, 'studio');
const CORE = join(import.meta.dirname, '..', 'core');
const ASSETS = { '/': join(UI, 'index.html'), '/app.js': join(UI, 'app.js'), '/style.css': join(UI, 'style.css'),
  '/core/site.js': join(CORE, 'site.js'), '/core/gallery.js': join(CORE, 'gallery.js'), '/core/journey.js': join(CORE, 'journey.js'),
  '/core/preview.js': join(CORE, 'preview.js'), '/core/activity.js': join(CORE, 'activity.js'),
  // core/site.js 也 import 這幾個（markdown.js 再 import highlight.js）；studio 的畫面 import site.js 時要拿得到，不然整個畫面打不開
  '/core/posts.js': join(CORE, 'posts.js'), '/core/columns.js': join(CORE, 'columns.js'), '/core/log.js': join(CORE, 'log.js'), '/core/topics.js': join(CORE, 'topics.js'),
  '/core/markdown.js': join(CORE, 'markdown.js'), '/core/highlight.js': join(CORE, 'highlight.js'), '/core/games.js': join(CORE, 'games.js'), '/core/dev-mode.js': join(CORE, 'dev-mode.js') };
const MAX_JSON = 5 * 1024 * 1024;
const MAX_IMAGE = 20 * 1024 * 1024;
const MAX_IMPORT = 1024 * 1024 * 1024;   // GitHub Pages 整個網站的建議上限
const MAX_FILES = 5000;
const KEEP_BACKUPS = 30;

class Refusal extends Error {
  constructor(status, message, extra = {}) { super(message); Object.assign(this, { status, extra }); }
}

const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 16);
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const walk = (dir, depth = 6) => !existsSync(dir) || depth < 0 ? [] : readdirSync(dir, { withFileTypes: true }).flatMap(d =>
  d.name.startsWith('.') ? [] : d.isDirectory() ? walk(join(dir, d.name), depth - 1).map(f => `${d.name}/${f}`) : [d.name]);

/** 圖片的開頭幾個位元組要像圖片，副檔名對了但內容不是圖片的不收。 */
function looksLikeImage(bytes) {
  const hex = bytes.subarray(0, 12).toString('hex');
  const ascii = bytes.subarray(0, 12).toString('latin1');
  return hex.startsWith('89504e47') || hex.startsWith('ffd8ff') || ascii.startsWith('GIF8') ||
    ascii.startsWith('RIFF') && ascii.slice(8) === 'WEBP' || ascii.slice(4, 8) === 'ftyp' && /avi[fs]/.test(ascii.slice(8));
}

/** 影片的開頭要像 mp4（第 4–8 個位元組是 ftyp）或 webm（EBML 開頭）。 */
const looksLikeVideo = (bytes, ext) => ext === '.webm' ? bytes.subarray(0, 4).toString('hex') === '1a45dfa3'
  : bytes.subarray(4, 8).toString('latin1') === 'ftyp';

const tooBig = limit => new Refusal(413, `檔案太大了，上限是 ${Math.round(limit / 1024 / 1024)} MB。`);

/** 把一個要求的內容讀成 Buffer，超過 limit 就拒絕（照樣讀完，瀏覽器才收得到回覆）。 */
function body(req, limit) {
  if (Number(req.headers['content-length']) > limit) return Promise.reject(tooBig(limit));
  return new Promise((done, fail) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => { size += chunk.length; if (size <= limit) chunks.push(chunk); });
    req.on('end', () => size > limit ? fail(tooBig(limit)) : done(Buffer.concat(chunks)));
    req.on('error', fail);
  });
}

/** 把要求的內容直接寫進 file（大檔不放記憶體）。超過 limit 就拒絕，但照樣讀完，瀏覽器才收得到回覆。回傳 {size, head}。 */
function receive(req, file, limit) {
  return new Promise((done, fail) => {
    const out = createWriteStream(file);
    let size = 0, head = Buffer.alloc(0);
    out.on('error', fail);
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) return;
      if (head.length < 16) head = Buffer.concat([head, chunk.subarray(0, 16)]);
      if (!out.write(chunk)) { req.pause(); out.once('drain', () => req.resume()); }
    });
    req.on('end', () => { out.once('close', () => size > limit ? fail(tooBig(limit)) : done({ size, head })); out.end(); });
    req.on('error', error => { out.destroy(); fail(error); });
  });
}

/** 依序從要求裡拿 n 個位元組交給 sink；sink 做完才讀下一段。 */
function reader(req) {
  let left = Buffer.alloc(0), ended = false, wake = () => {};
  req.on('data', chunk => { left = chunk; req.pause(); wake(); });
  req.on('end', () => { ended = true; wake(); });
  req.on('error', () => { ended = true; wake(); });
  req.pause();
  const more = async () => { if (!ended) await new Promise(done => { wake = done; req.resume(); }); };
  return {
    async take(n, sink) {
      while (n > 0) {
        if (!left.length) await more();
        if (!left.length) throw new Refusal(400, '上傳的內容不完整，請再試一次。');
        const part = left.subarray(0, n);
        left = left.subarray(part.length);
        n -= part.length;
        await sink(part);
      }
    },
    async rest() { if (!left.length) await more(); return left.length > 0; },
  };
}

/**
 * 開 studio。root 是網站資料夾；port 給 0 會自動選空的埠；maxVideo 是預覽影片的上限（測試用，平常是 100 MB）；
 * fetch 是「重新抓一次」對外連線用的（測試換成假的）。回傳 {studio, preview, token, url, previewUrl, close}。
 */
export async function startStudio({ root = '.', port = 8010, previewPort, maxVideo = MAX_FILE, fetch = globalThis.fetch } = {}) {
  root = realpathSync.native(resolve(root));
  const token = randomBytes(24).toString('hex');
  const backups = join(root, '.studio-backup');
  const changed = new Set();
  let busy = false;

  const preview = createServer(staticHandler(root));
  await listen(preview, previewPort ?? (port ? port + 1 : 0), true);
  const previewUrl = `http://127.0.0.1:${preview.address().port}`;

  const disk = name => {
    const file = join(root, FILES[name]);
    const text = readFileSync(file, 'utf8');
    try { return { text, data: JSON.parse(text), version: hash(text) }; } catch { throw new Refusal(500, `${FILES[name]} 的格式壞了，打不開。可以從 .studio-backup 資料夾拿上一版回來。`); }
  };

  function state() {
    const site = disk('site'), projects = disk('projects');
    const images = [...walk(join(root, 'apps')).map(f => `apps/${f}`), ...walk(join(root, 'assets', 'uploads')).map(f => `assets/uploads/${f}`)]
      .filter(f => [...IMAGE_EXT, '.svg'].includes(extname(f).toLowerCase())).slice(0, 2000);
    const videos = [...walk(join(root, 'apps')).map(f => `apps/${f}`), ...walk(join(root, 'assets', 'previews')).map(f => `assets/previews/${f}`)]
      .filter(f => VIDEO_EXT.includes(extname(f).toLowerCase())).slice(0, 500);
    // the site's pages: the HTML files in the root (one layout; their code is in layout/)
    const sitePages = existsSync(join(root, 'index.html')) ? readdirSync(root, { withFileTypes: true })
      .filter(d => d.isFile() && d.name.endsWith('.html')).map(d => d.name).sort() : [];
    const apps = existsSync(join(root, 'apps')) ? readdirSync(join(root, 'apps')).filter(f => SLUG.test(f)) : [];
    return { site: site.data, projects: projects.data, versions: { site: site.version, projects: projects.version }, activity: localActivity(),
      errors: validate(site.data, projects.data, root), apps, images, videos, sitePages, preview: previewUrl, changed: [...changed], posts: postList(),
      nojekyll: existsSync(join(root, '.nojekyll')) };
  }

  /** 「文章審核」用的清單：data/posts.json 每篇一列，照檔案裡的順序；沒有這個檔或壞了就是 null。 */
  function postList() {
    let raw;
    try { raw = JSON.parse(readFileSync(join(root, FILES.posts), 'utf8')); } catch { return null; }
    // series.order 可以不寫：集數以 data/columns.json 的 episodes 為準（core/posts.js episodeOrder）
    let where = new Map();
    try { where = episodeOrder(JSON.parse(readFileSync(join(root, FILES.columns), 'utf8'))); } catch { /* 沒有專欄檔：只用文章自己寫的 order */ }
    const orderOf = p => p.series.order ?? (where.get(p.id)?.id === p.series.id ? where.get(p.id).order : null);
    return (Array.isArray(raw?.posts) ? raw.posts : []).filter(p => p && typeof p === 'object').map(p => ({
      id: p.id, hash: p.hash ?? null, kind: p.kind ?? null, status: p.status ?? null, date: p.date ?? null,
      title: p.title?.zh || p.title?.en || p.id, series: typeof p.series?.id === 'string' ? { id: p.series.id, order: orderOf(p) } : null,
      sample: p.sample === true, reviewed: isReviewed(p, 'post'), review: reviewState(p),
      langs: Array.isArray(p.langs) ? p.langs.filter(l => l === 'zh' || l === 'en') : [] }));
  }

  /**
   * 文章審核：把一篇文章設成三態之一（core/posts.js reviewState）——已審（"reviewed": true）、待終審（"reviewed": "final"），
   * 兩者都放在 status 後面；未審就拿掉 reviewed。送來的是 { id, state: 'unreviewed'|'final'|'reviewed' }；
   * 舊的 { id, reviewed: true|false } 照樣收（true＝已審、false＝未審）。
   * 每次都從硬碟重讀 posts.json、只動這一個欄位，所以別的程式同時改了其他文章也不會被蓋掉。
   */
  async function review(req) {
    let sent;
    try { sent = JSON.parse((await body(req, 4096)).toString('utf8')); } catch (e) { throw e instanceof Refusal ? e : new Refusal(400, '送來的資料看不懂。'); }
    const state = REVIEW_STATES.includes(sent?.state) ? sent.state : typeof sent?.reviewed === 'boolean' && sent.state === undefined ? (sent.reviewed ? 'reviewed' : 'unreviewed') : null;
    if (typeof sent?.id !== 'string' || !state) throw new Refusal(400, `送來的資料看不懂（審核狀態只能是 ${REVIEW_STATES.map(s => `${s}＝${REVIEW_LABELS[s]}`).join('、')}）。`);
    if (!existsSync(join(root, FILES.posts))) throw new Refusal(404, `找不到 ${FILES.posts}。`);
    const current = disk('posts');
    const posts = Array.isArray(current.data?.posts) ? current.data.posts : [];
    const i = posts.findIndex(p => p?.id === sent.id);
    if (i < 0) throw new Refusal(404, `${FILES.posts} 裡沒有「${sent.id}」這篇文章，可能被改名或刪掉了。請重新整理頁面。`);
    const post = posts[i], before = format('posts', current.data);
    const value = reviewValue(state);
    if (value !== undefined) {
      if (Object.hasOwn(post, 'reviewed')) post.reviewed = value;
      else {
        const entries = Object.entries(post);
        const at = entries.findIndex(([k]) => k === 'status');
        entries.splice(at < 0 ? entries.length : at + 1, 0, ['reviewed', value]);
        posts[i] = Object.fromEntries(entries);
      }
    } else delete post.reviewed;
    if (format('posts', current.data) !== before) {
      backup('posts', current.text);
      write('posts', current.data, root);
      changed.add(FILES.posts);
    }
    return { posts: postList(), changed: [...changed] };
  }

  /** 本機的 data/activity.json（給「最近動態」分頁列自動項目）；沒有或壞了就是 null。 */
  function localActivity() {
    try { return JSON.parse(readFileSync(join(root, FILES.activity), 'utf8')); } catch { return null; }
  }

  /** 重新抓一次 GitHub 的公開活動：用已經存檔的設定，一律不帶 token，只對外連線。 */
  async function refreshActivityAction(req) {
    await body(req, 1024);
    const result = await refreshActivity({ root, local: true, fetch });
    if (result.written) changed.add(FILES.activity);
    return { written: result.written, message: result.message, activity: localActivity(), changed: [...changed] };
  }

  function backup(name, text) {
    mkdirSync(backups, { recursive: true });
    const base = FILES[name].split('/').pop().replace('.json', '');
    writeAtomic(join(backups, `${base}-${stamp()}-${randomBytes(2).toString('hex')}.json`), text);
    const old = readdirSync(backups).filter(f => f.startsWith(base + '-') && f.endsWith('.json')).sort();
    for (const f of old.slice(0, -KEEP_BACKUPS)) rmSync(join(backups, f), { force: true });
  }

  async function save(req) {
    let sent;
    try { sent = JSON.parse((await body(req, MAX_JSON)).toString('utf8')); } catch (e) { throw e instanceof Refusal ? e : new Refusal(400, '送來的資料看不懂。'); }
    if (!sent || typeof sent !== 'object' || !sent.versions) throw new Refusal(400, '送來的資料看不懂。');
    const current = { site: disk('site'), projects: disk('projects') };
    for (const name of ['site', 'projects']) {
      if (sent?.versions?.[name] !== current[name].version) {
        throw new Refusal(409, `${FILES[name]} 在你打開 studio 之後被別的程式改過了。為了不蓋掉那些修改，這次沒有存。請先把要改的內容記下來，重新整理頁面再改一次。`);
      }
    }
    const errors = validate(sent.site, sent.projects, root);
    if (errors.length) throw new Refusal(422, '還有地方要修正，這次沒有存。', { errors });
    for (const name of ['site', 'projects']) {
      if (format(name, sent[name]) === format(name, current[name].data)) continue;
      backup(name, current[name].text);
      write(name, sent[name], root);
      changed.add(FILES[name]);
    }
    return state();
  }

  async function upload(req, url) {
    const original = url.searchParams.get('name') ?? '';
    const ext = extname(original).toLowerCase();
    if (!IMAGE_EXT.includes(ext)) throw new Refusal(415, `只收這些圖片：${IMAGE_EXT.join(' ')}`);
    const bytes = await body(req, MAX_IMAGE);
    if (!looksLikeImage(bytes)) throw new Refusal(415, '這個檔案看起來不是圖片。');
    const dir = join(root, 'assets', 'uploads');
    mkdirSync(dir, { recursive: true });
    const stem = original.slice(0, -ext.length).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'image';
    let name = `${stem}${ext}`;
    for (let i = 2; existsSync(join(dir, name)) || reserved(name); i++) name = `${stem}-${i}${ext}`;
    writeAtomic(inside(dir, name), bytes);
    changed.add(`assets/uploads/${name}`);
    return { path: `assets/uploads/${name}` };
  }

  /**
   * 預覽短片：mp4／webm，100 MB 以內。放在網站裡的作品（已經有 apps/<slug>/）放 apps/<slug>/media/，其他放 assets/previews/。
   * 先寫成同一個資料夾裡的隱藏暫存檔，收齊、檢查過開頭才改名。
   */
  async function uploadVideo(req, url) {
    const original = url.searchParams.get('name') ?? '';
    const slug = url.searchParams.get('slug') ?? '';
    const ext = extname(original).toLowerCase();
    if (!VIDEO_EXT.includes(ext)) throw new Refusal(415, `只收這些影片：${VIDEO_EXT.join(' ')}`);
    if (!SLUG.test(slug) || reserved(slug) || slug.length > 60) throw new Refusal(400, '作品代號只能用小寫英文、數字和 -。');
    if (Number(req.headers['content-length']) > maxVideo) throw tooBig(maxVideo);
    const app = join(root, 'apps', slug);
    const hosted = existsSync(app) && statSync(app).isDirectory();
    if (hosted && realpathSync.native(app) !== app) throw new Refusal(400, `apps/${slug} 指到別的地方去了，不能放。`);
    const folder = hosted ? `apps/${slug}/media` : 'assets/previews';
    const dir = join(root, ...folder.split('/'));
    mkdirSync(dir, { recursive: true });
    if (realpathSync.native(dir) !== dir) throw new Refusal(400, `${folder} 指到別的地方去了，不能放。`);
    const stem = original.slice(0, -ext.length).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'preview';
    let name = `${stem}${ext}`;
    for (let i = 2; existsSync(join(dir, name)) || reserved(name); i++) name = `${stem}-${i}${ext}`;
    const temp = join(dir, `.upload-${randomBytes(6).toString('hex')}.part`);
    try {
      const { size, head } = await receive(req, temp, maxVideo);
      if (!size) throw new Refusal(400, '檔案是空的。');
      if (!looksLikeVideo(head, ext)) throw new Refusal(415, `這個檔案看起來不是 ${ext.slice(1)} 影片。`);
      renameSync(temp, inside(dir, name));
    } finally {
      rmSync(temp, { force: true });
    }
    changed.add(`${folder}/${name}`);
    return { path: `${folder}/${name}` };
  }

  async function importApp(req, url) {
    const slug = url.searchParams.get('slug') ?? '';
    if (!SLUG.test(slug) || reserved(slug) || slug.length > 60) throw new Refusal(400, '代號只能用小寫英文、數字和 -，而且要用英文或數字開頭。');
    const appDir = join(root, 'apps', slug);
    if (Number(req.headers['content-length']) > MAX_IMPORT + 2 * 1024 * 1024) throw tooBig(MAX_IMPORT);
    if (existsSync(appDir) && url.searchParams.get('replace') !== '1') throw new Refusal(409, `apps/${slug} 已經有東西了。`, { exists: true });
    const input = reader(req);
    let head;
    await input.take(4, b => { head = b; });
    const headLength = head.readUInt32LE(0);
    if (headLength > 1024 * 1024) throw new Refusal(400, '檔案清單太長了。');
    const headBytes = [];
    await input.take(headLength, b => { headBytes.push(b); });
    let files;
    try { files = JSON.parse(Buffer.concat(headBytes).toString('utf8')).files; } catch { throw new Refusal(400, '檔案清單看不懂。'); }
    if (!Array.isArray(files) || !files.length || files.length > MAX_FILES) throw new Refusal(400, `一次最多 ${MAX_FILES} 個檔案。`);
    const seen = new Set();
    let total = 0;
    for (const f of files) {
      if (!inside(appDir, f?.path)) throw new Refusal(400, `這個檔名不能用：${String(f?.path).slice(0, 100)}`);
      if (!Number.isSafeInteger(f.size) || f.size < 0 || f.size > MAX_FILE) throw new Refusal(413, `${f.path} 超過 100 MB，GitHub 放不下。`);
      if (seen.has(f.path.toLowerCase())) throw new Refusal(400, `有兩個檔案同名：${f.path}`);
      seen.add(f.path.toLowerCase());
      total += f.size;
    }
    if (total > MAX_IMPORT) throw new Refusal(413, '全部加起來超過 1 GB，GitHub Pages 放不下。');
    if (!files.some(f => f.path === 'index.html')) throw new Refusal(400, '最外層要有一個 index.html。');

    // 先收進暫存資料夾，全部收齊才搬進 apps/<slug>/。
    const stage = join(backups, `incoming-${randomBytes(6).toString('hex')}`);
    let out; // 目前正在寫的檔案；中途出錯時要等它關好，才能刪掉暫存資料夾
    try {
      for (const f of files) {
        const target = join(stage, ...f.path.split('/'));
        mkdirSync(dirname(target), { recursive: true });
        const file = out = createWriteStream(target);
        let failure;
        file.on('error', e => { failure ??= e; });
        const done = new Promise(r => file.once('close', r));
        await input.take(f.size, async part => {
          if (failure) throw failure;
          if (!file.write(part)) await Promise.race([new Promise(r => file.once('drain', r)), done]);
        });
        file.end();
        await done;
        if (failure) throw failure;
      }
      if (await input.rest()) throw new Refusal(400, '上傳的內容比清單多，請再試一次。');
      const index = join(stage, 'index.html');
      const page = hostableBytes(readFileSync(index));
      writeAtomic(index, page.bytes);

      mkdirSync(appDir, { recursive: true });
      const appReal = realpathSync.native(appDir);
      if (appReal !== join(root, 'apps', slug)) throw new Refusal(400, `apps/${slug} 指到別的地方去了，不能放。`);
      for (const f of files) {
        const target = inside(appDir, f.path);
        mkdirSync(dirname(target), { recursive: true });
        if (!(realpathSync.native(dirname(target)) + sep).startsWith(appReal + sep)) throw new Refusal(400, `這個檔名不能用：${f.path}`);
        if (existsSync(target) && statSync(target).isDirectory()) throw new Refusal(409, `${f.path} 在原本的資料夾裡是一個資料夾，換不掉。`);
        try { renameSync(join(stage, ...f.path.split('/')), target); } catch { copyFileSync(join(stage, ...f.path.split('/')), target); }
      }
      changed.add(`apps/${slug}`);

      const warnings = [];
      if (!page.utf8) warnings.push('index.html 不是 UTF-8 編碼，中文可能會變亂碼（檔案照原樣放好了）。');
      for (const f of files.filter(f => /\.html?$/i.test(f.path))) {
        const html = f.path === 'index.html' ? page.html : readFileSync(inside(appDir, f.path), 'utf8');
        for (const link of brokenLinks(html, inside(appDir, f.path), root)) warnings.push(`${f.path} 用到 ${link}，但資料夾裡沒有這個檔案。`);
      }
      if (!existsSync(join(root, '.nojekyll')) && files.some(f => f.path.split('/').some(p => p.startsWith('_')))) {
        warnings.push('有 _ 開頭的檔案或資料夾；GitHub Pages 預設不會公開它們。');
      }
      return { slug, files: files.length, entry: newEntry(disk('projects').data, slug, page.html), warnings };
    } finally {
      // createWriteStream 是非同步才開檔的；沒收尾就刪資料夾，它之後開檔會噴 ENOENT。
      if (out && !out.closed) { const closed = new Promise(r => out.once('close', r)); out.destroy(); await closed; }
      rmSync(stage, { recursive: true, force: true });
    }
  }

  const actions = { '/api/save': save, '/api/import': importApp, '/api/upload': upload, '/api/upload-video': uploadVideo,
    '/api/refresh-activity': refreshActivityAction, '/api/review': review };
  const previewOrigins = `${previewUrl} ${previewUrl.replace('127.0.0.1', 'localhost')}`;
  const security = {
    'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; ` +
      `img-src 'self' blob: data: ${previewOrigins}; media-src ${previewOrigins}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cache-Control': 'no-store',
  };

  const studio = createServer(async (req, res) => {
    const send = (status, value, type = 'application/json; charset=utf-8') => {
      const data = Buffer.isBuffer(value) ? value : Buffer.from(typeof value === 'string' ? value : JSON.stringify(value));
      if (!res.headersSent) res.writeHead(status, { ...security, 'Content-Type': type, 'Content-Length': data.length });
      res.end(data);
    };
    // 沒讀完的內容丟掉，回覆才送得出去。
    const refuse = (status, message, extra) => { req.removeAllListeners('data'); req.resume(); send(status, { error: message, ...extra }); };
    if (!hostAllowed(req)) return refuse(421, '不認得的網址。');
    const url = new URL(req.url, 'http://localhost');
    const tokenOk = () => {
      const given = Buffer.from(String(req.headers['x-studio-token'] ?? ''));
      return given.length === token.length && timingSafeEqual(given, Buffer.from(token));
    };
    const site = req.headers['sec-fetch-site'];
    try {
      if (req.method === 'GET' && Object.hasOwn(ASSETS, url.pathname)) {
        let file = readFileSync(ASSETS[url.pathname]);
        if (url.pathname === '/') file = Buffer.from(file.toString('utf8').replace('__TOKEN__', token).replace('__PREVIEW__', previewUrl));
        return send(200, file, TYPES[extname(ASSETS[url.pathname])]);
      }
      if (req.method === 'GET' && url.pathname === '/api/state') {
        if (!tokenOk() || site && site !== 'same-origin') return refuse(403, '通行碼不對，請重新整理頁面。');
        return send(200, state());
      }
      if (req.method === 'POST' && Object.hasOwn(actions, url.pathname)) {
        if (req.headers.origin !== `http://${req.headers.host}` || site && site !== 'same-origin') return refuse(403, '只能從 studio 頁面送出。');
        if (!tokenOk()) return refuse(403, '通行碼不對，請重新整理頁面。');
        if (busy) return refuse(409, '上一個動作還沒做完，等一下再試。');
        busy = true;
        try { return send(200, await actions[url.pathname](req, url)); } finally { busy = false; }
      }
      return refuse(404, '沒有這個頁面。');
    } catch (error) {
      if (error instanceof Refusal) return refuse(error.status, error.message, error.extra);
      console.error(error);
      return refuse(500, `出了點問題：${error.code ?? error.message}`);
    }
  });
  try {
    await listen(studio, port);
  } catch (error) {
    preview.close();
    throw error;
  }
  const url = `http://127.0.0.1:${studio.address().port}/`;
  const close = () => Promise.all([studio, preview].map(s => new Promise(done => { s.closeAllConnections(); s.close(done); })));
  return { studio, preview, token, url, previewUrl, close };
}

/** 只綁 127.0.0.1。fallback 為 true 時，埠被占用就改用自動選的空埠。 */
async function listen(server, port, fallback = false) {
  try {
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
  } catch (error) {
    if (!fallback || error.code !== 'EADDRINUSE' || !port) throw error;
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  }
}

if (import.meta.main) {
  const port = Number(process.argv[2] ?? 8010);
  try {
    const { url, previewUrl } = await startStudio({ root: join(import.meta.dirname, '..'), port });
    console.log(`studio 開好了：${url}`);
    console.log(`預覽：${previewUrl}/`);
    console.log('改完記得在頁面上按「存檔」。關掉這個視窗（或按 Ctrl+C）就會停止。');
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    console.error(`埠 ${port} 已經有程式在用，可能 studio 已經開著了：直接打開 http://127.0.0.1:${port}/`);
    console.error(`要換一個埠：node tools/studio.mjs ${port + 10}`);
    process.exit(1);
  }
}
