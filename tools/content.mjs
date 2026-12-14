// 設定檔的讀寫、驗證與匯入規則。import-app、check-site、studio 共用這一份。
// 函式的 root 是網站資料夾，預設是目前的資料夾。
import { readFileSync, writeFileSync, existsSync, renameSync, rmSync, statSync, readdirSync } from 'node:fs';
import { join, resolve, dirname, sep } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { DATE, NOW, inOrder } from '../core/journey.js';
import { SCHEMA, DAY, REPO, ITEM_ID, MAX_ITEMS, MAX_FOCUS, weekRange, repoOf } from '../core/activity.js';
import { KINDS, STATUSES, LANGS, ADR_KEYS } from '../core/posts.js';
import { SHOW } from '../core/topics.js';
import { parseMarkdown, quotedText, headings, textLength, safeHref, safeSrc } from '../core/markdown.js';
import { STATUSES as TRAVEL_STATUSES, COUNTRY } from '../core/travel.js';
import { SERIES_STATUSES } from '../core/columns.js';
import { RATING_MAX } from '../core/gallery.js';

export const FILES = { site: 'data/site.json', projects: 'data/lab-projects.json', activity: 'data/activity.json', posts: 'data/posts.json', log: 'data/log.json', columns: 'data/columns.json' };
/** 文章正文放這裡：posts/<id>.<lang>.md，不寫檔頭。 */
export const POSTS_DIR = 'posts';
/** 精選筆記裡引文（> 開頭）合計超過這麼多字就提醒（中文一字算一，英文一個字算一）。 */
export const QUOTE_LIMIT = 150;
export const SLUG = /^[a-z0-9][a-z0-9-]*$/;
export const BLOCK_TYPES = ['text', 'projects', 'links', 'image', 'embed'];
export const TYPES = ['hosted', 'external', 'repo', 'game'];
export const OPEN = ['page', 'embed'];
/** 封面、照片能上傳的圖片（不收 svg，因為裡面可以放程式）。 */
export const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'];
/** 預覽短片能用的影片。 */
export const VIDEO_EXT = ['.mp4', '.webm'];
/** GitHub 單一檔案的上限。 */
export const MAX_FILE = 100 * 1024 * 1024;

export const read = (name, root = '.') => JSON.parse(readFileSync(join(root, FILES[name]), 'utf8'));

const inline = v => v === null || typeof v !== 'object' ? JSON.stringify(v)
  : Array.isArray(v) ? `[${v.map(inline).join(', ')}]`
  : Object.keys(v).length ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}';
/** 放得進一行（120 字內）的就寫成一行，其他兩格縮排。 */
function pretty(v, pad = '', key = '') {
  const flat = inline(v);
  if (v === null || typeof v !== 'object' || pad && (pad + key + flat).length <= 120) return key + flat;
  const inner = pad + '  ', isList = Array.isArray(v);
  const items = (isList ? v.map(x => ['', x]) : Object.entries(v).map(([k, x]) => [JSON.stringify(k) + ': ', x]))
    .map(([k, x]) => inner + pretty(x, inner, k));
  return key + (items.length ? `${isList ? '[' : '{'}\n${items.join(',\n')}\n${pad}${isList ? ']' : '}'}` : flat);
}

/** 作品一個一行，其他短的放一行，git diff 才看得清楚。 */
export function format(name, data) {
  if (name !== 'projects') return pretty(data) + '\n';
  const lines = data.projects.map(p => '    ' + JSON.stringify(p)).join(',\n');
  return `{\n  "categories": ${JSON.stringify(data.categories, null, 2).replace(/\n/g, '\n  ')},\n  "projects": [\n${lines}\n  ]\n}\n`;
}

/** 先寫暫存檔再改名，寫到一半當掉也不會留下半個檔案。 */
export function writeAtomic(file, content) {
  const temp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    writeFileSync(temp, content);
    renameSync(temp, file);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
}

/** 寫設定檔；原本是 CRLF 換行就照樣用 CRLF。 */
export function write(name, data, root = '.') {
  const file = join(root, FILES[name]);
  let text = format(name, data);
  if (existsSync(file) && readFileSync(file, 'utf8').includes('\r\n')) text = text.replace(/\n/g, '\r\n');
  writeAtomic(file, text);
}

const both = v => Boolean(v && typeof v.zh === 'string' && typeof v.en === 'string' && v.zh.trim() && v.en.trim());
const isRemote = url => typeof url === 'string' && /^https:\/\//i.test(url);
const fileOf = url => { try { return decodeURIComponent(url.replace(/[?#].*$/, '')); } catch { return null; } };
const safeUrl = url => typeof url === 'string' && url !== '' && (isRemote(url) ||
  !/^([a-z][a-z0-9+.-]*:|\/|\\)/i.test(url) && fileOf(url) !== null && !fileOf(url).split(/[\\/]/).includes('..'));
const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const list = v => Array.isArray(v) ? v : [];

/**
 * 回傳錯誤清單（中文，給人看）；空的就是沒問題。
 * 資料形狀不對也不會丟例外，只會多幾條錯誤。
 */
export function validate(site, data, root = '.') {
  if (!isObject(site) || !isObject(data) || !isObject(data.categories) || !Array.isArray(data.projects) || !Array.isArray(site.pages)) {
    return ['設定檔的格式壞了，請用上一版的備份還原。'];
  }
  const errors = [];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const local = (url, at) => {
    if (!safeUrl(url)) return errors.push(`${at}：網址「${url ?? ''}」不能用，要是 https:// 開頭或網站裡的相對路徑`);
    if (isRemote(url)) return;
    const file = join(root, fileOf(url));
    bad(existsSync(fileOf(url).endsWith('/') ? join(file, 'index.html') : file), `${at}：找不到檔案 ${url}`);
  };
  const zh = v => typeof v?.zh === 'string' && v.zh.trim() ? v.zh : null;
  const name = p => `「${zh(p.title) ?? p.slug ?? '沒有代號'}」`;

  for (const [id, label] of Object.entries(data.categories)) {
    bad(SLUG.test(id) && id !== 'all', `分類「${id}」：代號只能用小寫英文、數字和 -`);
    bad(both(label), `分類「${id}」：中文和英文名稱都要填`);
  }
  const slugs = new Set();
  const topicIds = topicIdsOf(site);
  for (const p of data.projects) {
    if (!isObject(p)) { errors.push('作品清單裡有一筆格式壞了'); continue; }
    const at = `作品${name(p)}`;
    bad(SLUG.test(p.slug ?? '') && !reserved(p.slug), `${at}：代號只能用小寫英文、數字和 -`);
    bad(!slugs.has(p.slug), `${at}：代號「${p.slug}」重複了`);
    slugs.add(p.slug);
    bad(both(p.title), `${at}：中文和英文標題都要填`);
    bad(both(p.summary), `${at}：中文和英文簡介都要填`);
    bad(Object.hasOwn(data.categories, p.category ?? ''), `${at}：要選一個分類`);
    if (p.topics !== undefined) {
      if (!Array.isArray(p.topics)) errors.push(`${at}：主題要是一個清單`);
      else for (const id of p.topics) bad(topicIds.has(id), `${at}：主題「${id}」不在網站的 topics 裡`);
    }
    bad(Array.isArray(p.tags) && p.tags.every(t => typeof t === 'string' && t.trim()), `${at}：標籤格式不對`);
    bad(TYPES.includes(p.type), `${at}：要選作品類型`);
    bad(OPEN.includes(p.open), `${at}：要選打開方式`);
    local(p.url, `${at}的連結`);
    if (p.cover) local(p.cover, `${at}的封面`);
    if (p.preview != null) validatePreview(p.preview, at, errors, local);
    if (p.repo) bad(isRemote(p.repo), `${at}：原始碼網址要是 https:// 開頭`);
    if (p.added) bad(/^\d{4}-\d{2}-\d{2}$/.test(p.added), `${at}：加入日期要像 2026-12-03`);
    // games and playgrounds take no part in the date order (core/gallery.js interleave); their date is in the game's own README
    if (['play', 'sim'].includes(p.category)) bad(!p.added, `${at}：小遊戲（分類 play）不寫加入日期，日期寫在遊戲資料夾的 README（Made: YYYY-MM-DD）`);
    if (p.deep != null) validateDeep(p.deep, at, errors, local);
    if (p.blurb != null) validateBlurb(p.blurb, at, errors);
    if (p.positioning != null) validateLine(p.positioning, at, errors, '定位（positioning）', POSITIONING_LIMIT);
    if (p.coverTodo != null) {
      bad(typeof p.coverTodo === 'boolean', `${at}：截圖待補（coverTodo）要寫 true 或 false，不要就整個拿掉`);
      bad(!(p.coverTodo === true && p.cover), `${at}：已經有截圖（cover）了，把 coverTodo 拿掉`);
    }
    if (p.icon != null) validateIcon(p.icon, at, errors, local);
    if (p.showcase != null) bad(SHOWCASES.includes(p.showcase), `${at}：showcase 只能是 ${SHOWCASES.join(' 或 ')}`);
    if (p.members != null) validateMembers(p.members, at, errors, local);
    if (p.memberNoun != null) bad(both(p.memberNoun), `${at}：成員的稱呼（memberNoun）中文和英文都要填，例如 { "zh": "模組", "en": "modules" }；不改稱呼就整個拿掉（預設是 工具／tools）`);
    validateRating(p.rating, at, errors);
  }

  bad(both(site.intro), '網站文字：自我介紹的中文和英文都要填');
  bad(both(site.about), '網站文字：關於我的中文和英文都要填');
  if (site.github) bad(isRemote(site.github), '網站文字：GitHub 網址要是 https:// 開頭');
  if (site.photo) local(site.photo, '照片');
  validateJourney(site, errors, local);
  validateActivitySettings(site, data, errors);
  validateTopics(site, errors);
  validateExtras(site, errors, local);
  validateGames(site, data, errors, root);
  validateUpcoming(site, data, errors, root);
  validateAbout(site, data, errors);

  const pages = new Set();
  const supports = layoutSupports(root);   // the pages the site's layout has (layout/chapters.js SUPPORTS); null when there is no layout to read
  for (const page of site.pages) {
    if (!isObject(page)) { errors.push('頁面清單裡有一筆格式壞了'); continue; }
    const at = `頁面「${zh(page.label) ?? page.id}」`;
    bad(SLUG.test(page.id ?? '') && !pages.has(page.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    pages.add(page.id);
    bad(both(page.label), `${at}：中文和英文名稱都要填`);
    bad(typeof page.file === 'string' && /^[a-z0-9-]+\.html(\?id=[a-z0-9-]+)?$/.test(page.file), `${at}：檔名格式不對`);
    if (page.needs !== undefined) bad(typeof page.needs === 'string' && SLUG.test(page.needs), `${at}：needs 要是一個小寫英文的名字，例如 writing`);
    if (page.needs !== undefined && supports && typeof page.needs === 'string') bad(supports.includes(page.needs), `${at}：網站的版面沒有「${page.needs}」這種頁（認得的：${supports.join('、')}），這一頁不會出現`);
    // a page that is shown has to be one of the site's pages: the HTML files in the root (page.html?id=… is the custom-page template)
    if (page.show === true && typeof page.file === 'string' && /^[a-z0-9-]+\.html(\?id=[a-z0-9-]+)?$/.test(page.file) && existsSync(join(root, 'index.html'))) {
      const file = page.file.split('?')[0];
      bad(existsSync(join(root, file)), `${at}：網站裡沒有 ${file} 這一頁（頁面是根目錄的 .html；不想顯示就取消「顯示」）`);
    }
    for (const [i, b] of list(page.blocks).entries()) {
      const where = `${at}第 ${i + 1} 個板塊`;
      if (!isObject(b)) { errors.push(`${where}：格式壞了`); continue; }
      bad(BLOCK_TYPES.includes(b.type), `${where}：不認得的種類 ${b.type}`);
      if (b.title) bad(both(b.title), `${where}：標題要中英文都填，或兩個都空著`);
      if (b.type === 'text') bad(both(b.text), `${where}：中文和英文內容都要填`);
      if (b.type === 'projects') {
        for (const s of list(b.slugs)) bad(slugs.has(s), `${where}：找不到作品「${s}」`);
        bad(list(b.slugs).length || Object.hasOwn(data.categories, b.category ?? ''), `${where}：要挑幾件作品，或選一個分類`);
      }
      if (b.type === 'links') {
        bad(list(b.items).length && b.items.every(l => both(l?.label)), `${where}：每個連結的中文和英文文字都要填`);
        for (const l of list(b.items)) local(l?.url, where);
      }
      if (b.type === 'image' || b.type === 'embed') local(b.url, where);
      if (b.type === 'image') bad(both(b.alt), `${where}：圖片說明的中文和英文都要填`);
    }
  }
  return errors;
}

/** The page kinds the site's layout has (`export const SUPPORTS = [...]` in layout/chapters.js), read as text; null when there is no layout. */
export function layoutSupports(root = '.') {
  const file = join(root, 'layout', 'chapters.js');
  if (!existsSync(file)) return null;
  const list = readFileSync(file, 'utf8').match(/export const SUPPORTS = \[([^\]]*)\]/)?.[1];
  return list == null ? null : [...list.matchAll(/'([a-z0-9-]+)'/g)].map(m => m[1]);
}

const extOf = url => (fileOf(url) ?? '').match(/.[a-z0-9]+$/i)?.[0].toLowerCase() ?? '';
const seconds = v => typeof v === 'number' && Number.isFinite(v);

/** 作品的預覽短片：{ src, poster, start, end }，不要就整個拿掉（或 null）。格式說明在 core/README.md。 */
function validatePreview(v, at, errors, local) {
  if (!isObject(v)) return errors.push(`${at}：預覽影片的格式壞了，要嘛整個拿掉，要嘛照 { src, poster, start, end } 填`);
  const where = `${at}的預覽影片`;
  if (typeof v.src !== 'string' || !v.src) errors.push(`${where}：要選一支影片`);
  else if (!safeUrl(v.src)) errors.push(`${where}：網址「${v.src}」不能用，要是 https:// 開頭或網站裡的相對路徑`);
  else if (!VIDEO_EXT.includes(extOf(v.src))) errors.push(`${where}：只能用 .mp4 或 .webm 影片`);
  else local(v.src, where);
  if (v.poster != null) {
    if (typeof v.poster !== 'string' || ![...IMAGE_EXT, '.svg'].includes(extOf(v.poster))) errors.push(`${where}的靜態圖：要是一張圖片（${IMAGE_EXT.join(' ')}）`);
    else local(v.poster, `${where}的靜態圖`);
  }
  const start = v.start ?? 0;
  if (!seconds(start) || start < 0) errors.push(`${where}：開始秒數要是 0 或更大的數字`);
  if (v.end != null) {
    if (!seconds(v.end)) errors.push(`${where}：結束秒數要是數字；要播到影片結尾就空著`);
    else if (seconds(start) && v.end <= start) errors.push(`${where}：結束秒數（${v.end}）要比開始秒數（${start}）大`);
  }
}

/** 中英兩格：null（或兩格都空）算沒填；一格有、一格沒有就是 false。 */
const pairOk = v => v == null || both(v) ||
  isObject(v) && typeof v.zh === 'string' && typeof v.en === 'string' && !v.zh.trim() && !v.en.trim();
const isDate = v => typeof v === 'string' && DATE.test(v);
const zhOr = (v, fallback) => typeof v?.zh === 'string' && v.zh.trim() ? v.zh : fallback;

/** 經歷：tracks（分類）加 journey（一筆一筆）。格式說明在 core/README.md。 */
function validateJourney(site, errors, local) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const journey = site.journey ?? [];
  if (!Array.isArray(journey)) return errors.push('經歷：journey 要是一個清單');
  if (journey.some(j => isObject(j) && !('track' in j) && ('kind' in j || 'period' in j || 'text' in j))) {
    return errors.push('經歷：這是舊的格式（kind、period、text），請改成新的格式：先在 tracks 列出分類，' +
      '每一筆寫 id、track、title、org、from、to、summary、details、link、placeholder（說明在 core/README.md）');
  }
  if (site.tracks !== undefined && !Array.isArray(site.tracks)) return errors.push('經歷：tracks 要是一個清單');
  const tracks = new Set();
  for (const [i, t] of list(site.tracks).entries()) {
    if (!isObject(t)) { errors.push(`經歷分類第 ${i + 1} 個：格式壞了`); continue; }
    const at = `經歷分類「${zhOr(t.label, t.id ?? `第 ${i + 1} 個`)}」`;
    bad(SLUG.test(t.id ?? '') && !tracks.has(t.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    tracks.add(t.id);
    bad(both(t.label), `${at}：中文和英文名稱都要填`);
  }
  if (journey.length) bad(tracks.size > 0, '經歷：還沒有分類，請先在 tracks 加至少一個（例如學歷）');
  const ids = new Set();
  for (const [i, j] of journey.entries()) {
    if (!isObject(j)) { errors.push(`經歷第 ${i + 1} 筆：格式壞了`); continue; }
    const at = `經歷「${zhOr(j.title, j.id ?? `第 ${i + 1} 筆`)}」`;
    bad(SLUG.test(j.id ?? '') && !ids.has(j.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    ids.add(j.id);
    if (tracks.size) bad(tracks.has(j.track), `${at}：分類「${j.track ?? ''}」不在 tracks 裡`);
    bad(both(j.title), `${at}：中文和英文標題都要填`);
    bad(pairOk(j.org), `${at}：單位要中英文都填，或兩個都空著`);
    bad(pairOk(j.summary), `${at}：簡介要中英文都填，或兩個都空著`);
    bad(j.from == null || isDate(j.from), `${at}：開始時間要像 2020 或 2020-09，不知道就空著`);
    bad(j.to == null || j.to === NOW || isDate(j.to), `${at}：結束時間要像 2020 或 2020-09，或選「至今」；不知道就空著`);
    if (isDate(j.from) && (j.to === NOW || isDate(j.to))) bad(inOrder(j), `${at}：開始時間 ${j.from} 晚於結束時間 ${j.to}`);
    if (j.details !== undefined && !Array.isArray(j.details)) errors.push(`${at}：細節要是一個清單`);
    else for (const [k, d] of list(j.details).entries()) bad(both(d), `${at}的第 ${k + 1} 條細節：中文和英文都要填`);
    if (j.link != null) local(j.link, `${at}的連結`);
    if (j.images !== undefined) validateJourneyImages(j.images, at, errors, local);
    bad(j.placeholder === undefined || typeof j.placeholder === 'boolean', `${at}：「待補」只能是 true 或 false`);
  }
}

/** 經歷的圖片（照片、證書）：images: [{ src, alt {zh,en}, caption {zh,en}|null }]，可以不寫。只收圖片（不收 svg），檔案要找得到。 */
function validateJourneyImages(images, at, errors, local) {
  if (!Array.isArray(images)) return errors.push(`${at}：圖片（images）要是一個清單，不要就整個拿掉`);
  for (const [k, img] of images.entries()) {
    const where = `${at}的第 ${k + 1} 張圖片`;
    if (!isObject(img)) { errors.push(`${where}：格式壞了，要像 { "src": "assets/journey/…jpg", "alt": { "zh": "…", "en": "…" } }`); continue; }
    if (typeof img.src !== 'string' || !img.src.trim()) errors.push(`${where}：要有圖片網址（src）`);
    else if (!IMAGE_EXT.includes(extOf(img.src))) errors.push(`${where}：只能用圖片（${IMAGE_EXT.join(' ')}）`);
    else local(img.src, where);
    bad(both(img.alt), `${where}：圖片說明（alt）的中文和英文都要填，看不到圖的人才知道是什麼`);
    bad(pairOk(img.caption), `${where}：圖說（caption）要中英文都填，或整個空著`);
    for (const key of Object.keys(img)) bad(['src', 'alt', 'caption'].includes(key), `${where}：不認得的欄位「${key}」`);
  }
  function bad(ok, message) { if (!ok) errors.push(message); }
}

const isDay = v => typeof v === 'string' && DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
const lowerSet = list => new Set(list.map(s => s.toLowerCase()));

/**
 * data/site.json 的 activity（「最近在做什麼」的手寫設定，可以整個不寫）。格式說明在 core/README.md。
 * repos／exclude 會公開在 site.json 裡，所以 exclude 只能是作品清單裡已經有的 repo。
 */
function validateActivitySettings(site, data, errors) {
  const a = site.activity;
  if (a == null) return;
  if (!isObject(a)) return errors.push('最近動態：activity 的格式壞了，要嘛整個拿掉，要嘛照 core/README.md 的格式填');
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const strings = (v, name) => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || !v.every(x => typeof x === 'string')) { errors.push(`最近動態：${name}要是一個文字清單`); return []; }
    return v;
  };
  const projectRepos = lowerSet(data.projects.map(p => repoOf(p?.repo)).filter(Boolean));
  const extra = strings(a.repos, '額外的 repo ');
  for (const r of extra) {
    bad(REPO.test(r), `最近動態：額外的 repo「${r}」要寫成「帳號/名稱」，例如 someone/my-repo`);
    bad(!projectRepos.has(r.toLowerCase()), `最近動態：「${r}」已經是作品的原始碼，不用再寫一次`);
  }
  bad(lowerSet(extra).size === extra.length, '最近動態：額外的 repo 有重複');
  for (const r of strings(a.exclude, '不列的 repo ')) {
    bad(projectRepos.has(r.toLowerCase()), `最近動態：不列的「${r}」不在作品的原始碼裡（只能從作品裡挑）`);
  }
  if (a.now != null) {
    const n = a.now;
    if (!isObject(n)) errors.push('最近動態：「正在做」的格式壞了');
    else {
      bad(both(n.text), '最近動態：「正在做」的中文和英文都要填');
      bad(n.since == null || isDay(n.since), '最近動態：「正在做」的開始日要像 2026-12-01');
      bad(n.until == null || isDay(n.until), '最近動態：「正在做」的到期日要像 2026-12-21，不會過期就空著');
      if (isDay(n.since) && isDay(n.until)) bad(n.since <= n.until, `最近動態：「正在做」的到期日 ${n.until} 早於開始日 ${n.since}`);
    }
  }
  if (a.weeks !== undefined && !Array.isArray(a.weeks)) errors.push('最近動態：每週一句話要是一個清單');
  const weeks = new Set();
  for (const [i, w] of list(a.weeks).entries()) {
    const at = `最近動態：每週一句話第 ${i + 1} 筆`;
    if (!isObject(w)) { errors.push(`${at}：格式壞了`); continue; }
    bad(weekRange(w.week) !== null, `${at}：週要像 2026-W49`);
    bad(!weeks.has(w.week), `${at}：${w.week} 寫了兩次`);
    weeks.add(w.week);
    bad(both(w.text), `${at}：中文和英文都要填`);
  }
  const slugs = new Set(data.projects.map(p => p?.slug));
  const focus = strings(a.focus, '最近在忙');
  for (const slug of focus) bad(slugs.has(slug), `最近動態：最近在忙的「${slug.slice(0, 80)}」不是作品的代號`);
  bad(new Set(focus).size === focus.length, '最近動態：最近在忙有重複的作品');
  bad(focus.length <= MAX_FOCUS, `最近動態：最近在忙最多 ${MAX_FOCUS} 件（現在 ${focus.length} 件）`);
  for (const key of ['hide', 'pin']) {
    for (const id of strings(a[key], key === 'hide' ? '藏起來的項目' : '釘選的項目')) {
      bad(ITEM_ID.test(id), `最近動態：${key === 'hide' ? '藏起來' : '釘選'}的項目「${id.slice(0, 80)}」格式不對`);
    }
  }
}

/* ---------- 主題、文章、日誌（新的網站結構；格式說明在 core/README.md） ---------- */

/** 中文一定要有、英文可以是 null 的兩格（文章標題、日誌、主題介紹）。optional 是 true 時整個 null 也可以。 */
const zhFirst = (v, optional = false) => v == null ? optional
  : isObject(v) && typeof v.zh === 'string' && v.zh.trim() !== '' && (v.en == null || typeof v.en === 'string');
const topicIdsOf = site => new Set(list(site?.topics).filter(t => isObject(t) && typeof t.id === 'string').map(t => t.id));
/** 網站裡的相對路徑要找得到檔案（資料夾就找 index.html）；https:// 不檢查。 */
const localChecker = (root, errors) => (url, at) => {
  if (!safeUrl(url)) return errors.push(`${at}：網址「${String(url ?? '').slice(0, 100)}」不能用，要是 https:// 開頭或網站裡的相對路徑`);
  if (isRemote(url)) return;
  const file = join(root, fileOf(url));
  if (!existsSync(fileOf(url).endsWith('/') ? join(file, 'index.html') : file)) errors.push(`${at}：找不到檔案 ${url}`);
};

/** site.json 的 topics：AI、交易、程式這種「領域」。作品、文章、日誌用 topics: [id] 指過來。 */
function validateTopics(site, errors) {
  if (site.topics === undefined) return;
  if (!Array.isArray(site.topics)) return errors.push('主題：topics 要是一個清單');
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const ids = new Set();
  for (const [i, t] of site.topics.entries()) {
    if (!isObject(t)) { errors.push(`主題第 ${i + 1} 個：格式壞了`); continue; }
    const at = `主題「${zhOr(t.label, t.id ?? `第 ${i + 1} 個`)}」`;
    bad(SLUG.test(t.id ?? '') && !ids.has(t.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    ids.add(t.id);
    bad(both(t.label), `${at}：中文和英文名稱都要填`);
    bad(zhFirst(t.intro, true), `${at}：介紹要有中文（英文可以是 null），或整個是 null`);
    bad(zhFirst(t.line, true), `${at}：首頁那一句要有中文（英文可以是 null），或整個是 null`);
    if (t.path !== undefined) bad(Array.isArray(t.path) && t.path.every(id => typeof id === 'string' && SLUG.test(id)), `${at}：學習路線（path）要是文章代號的清單`);
    bad(t.show === undefined || SHOW.includes(t.show), `${at}：show 只能是 true、false 或 "auto"（有內容才公開）`);
    bad(t.draft === undefined || typeof t.draft === 'boolean', `${at}：draft（文字還是草稿）只能是 true 或 false`);
  }
  // 日誌的分類：照順序的主題代號，名稱用主題的；日誌用 category: "<代號>" 指過來
  if (site.logCategories !== undefined) {
    if (!Array.isArray(site.logCategories)) return errors.push('日誌分類：logCategories 要是主題代號的清單');
    const seen = new Set();
    for (const id of site.logCategories) {
      bad(typeof id === 'string' && ids.has(id), `日誌分類「${String(id)}」：要是 topics 裡有的主題代號`);
      bad(!seen.has(id), `日誌分類「${String(id)}」：重複了`);
      seen.add(id);
    }
  }
}

/** site.json 裡給新版型用的選填欄位：identity（主線一句）、capabilities（能力）、play（小遊戲區的位置）。 */
function validateExtras(site, errors, local) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (site.identity != null) {
    const v = site.identity;
    if (!isObject(v)) errors.push('主線一句（identity）：格式壞了，要像 { "text": { "zh": "…", "en": "…" }, "draft": true }');
    else {
      bad(both(v.text), '主線一句（identity）：中文和英文都要填');
      bad(v.draft === undefined || typeof v.draft === 'boolean', '主線一句（identity）：draft 只能是 true 或 false');
    }
  }
  for (const [key, name] of [['capabilities', '能力'], ['play', '小遊戲區']]) {
    const items = site[key];
    if (items === undefined) continue;
    if (!Array.isArray(items)) { errors.push(`${name}（${key}）：要是一個清單`); continue; }
    const ids = new Set();
    for (const [i, c] of items.entries()) {
      if (!isObject(c)) { errors.push(`${name}第 ${i + 1} 個：格式壞了`); continue; }
      const at = `${name}「${zhOr(c.label, c.id ?? `第 ${i + 1} 個`)}」`;
      bad(SLUG.test(c.id ?? '') && !ids.has(c.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
      ids.add(c.id);
      bad(both(c.label), `${at}：中文和英文名稱都要填`);
      bad(zhFirst(c.text, true), `${at}：說明要有中文（英文可以是 null），或整個是 null`);
      if (c.url != null) local(c.url, `${at}的連結`);
      bad(c.placeholder === undefined || typeof c.placeholder === 'boolean', `${at}：「待補」只能是 true 或 false`);
      bad(c.icon === undefined || typeof c.icon === 'string' && SLUG.test(c.icon), `${at}：icon 要是一個小寫英文的名字（例如 drone），不要就不寫`);
      if (key === 'play' && c.controls != null) bad(both(c.controls), `${at}：操作提示（controls）要中英文都填，不要就不寫`);
    }
  }
}

/**
 * 每個遊戲（data/lab-projects.json 裡分類 play 的作品）這幾樣要對得上（見 core/README.md「加一個遊戲」）：自己的資料夾（url）、
 * 資料夾裡的 README.md、作品清單的一筆、site.json play 的一格（id＝作品代號、url 一樣、不是待補、有 icon 和 controls）。
 * 外部遊戲（url 是別的網站）沒有資料夾和 README，網址只能是 https://。
 * 反過來，play 裡不是待補的格子也要在作品清單裡有一筆。沒有 play 分類或 site.play 時不檢查。
 */
function validateGames(site, data, errors, root) {
  if (!Array.isArray(site.play) || !Object.hasOwn(data.categories, 'play')) return;
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const games = data.projects.filter(p => isObject(p) && ['play', 'sim'].includes(p.category));   // small games and simulators both live in the play hub
  for (const p of games) {
    const at = `遊戲「${zhOr(p.title, p.slug)}」`;
    const slot = site.play.find(s => isObject(s) && s.id === p.slug);
    if (!slot) { errors.push(`${at}：site.json 的 play 也要有一格，id 寫 ${p.slug}`); continue; }
    bad(slot.url === p.url, `${at}：site.json play 那一格的 url 要跟作品清單一樣（${p.url}）`);
    bad(slot.placeholder !== true, `${at}：site.json play 那一格不能是待補`);
    bad(typeof slot.icon === 'string' && slot.icon !== '', `${at}：site.json play 那一格要有 icon（遊戲總覽和作品頁的小圖）`);
    bad(both(slot.controls), `${at}：site.json play 那一格要有操作提示 controls（中英文）`);
    bad(slot.titleCard === undefined || typeof slot.titleCard === 'boolean', `${at}：titleCard 只能是 true 或 false（遊戲自己有標題卡＝true），不要就不寫`);
    if (typeof p.url !== 'string') continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(p.url) || p.url.startsWith('//')) {
      // an external game (another site): https only; it opens after a leave-the-site confirm on the hub
      bad(isRemote(p.url) && /^https:\/\/[^/?#\s]+/i.test(p.url), `${at}：外部遊戲的網址只能是 https:// 開頭的完整網址`);
    } else if (safeUrl(p.url)) {
      bad(p.url.endsWith('/'), `${at}：網址要是遊戲自己的資料夾，像 games/${p.slug}/`);
      if (p.url.endsWith('/')) bad(existsSync(join(root, fileOf(p.url), 'README.md')), `${at}：資料夾 ${p.url} 裡要有 README.md（玩法、操作和日期）`);
    }
  }
  for (const s of site.play) {
    if (!isObject(s) || s.placeholder || !s.url) continue;
    bad(games.some(p => p.slug === s.id), `小遊戲區「${zhOr(s.label, s.id)}」：作品清單裡也要有一筆分類 play 或 sim、代號 ${s.id} 的作品`);
  }
}

/** 即將推出的遊戲（site.json 的 upcoming）與還在做的作品（upcomingWorks）可以有的欄位。格式在 core/README.md「即將推出的遊戲」。 */
export const UPCOMING_KEYS = ['id', 'title', 'pitch', 'genre', 'status', 'target', 'reveal', 'cover', 'coverTodo'];

/**
 * 即將推出的遊戲：還沒做好、不能玩，只有名字、一句話、類型和狀態。預設畫成鎖住的封面（程式產生的圖樣），
 * reveal: true 而且 cover 是網站裡的圖，才顯示封面圖。代號不能跟作品清單重複（做好、上架後就從這裡搬到作品清單）。
 */
function validateUpcoming(site, data, errors, root) {
  const slugs = new Set(data.projects.filter(isObject).map(p => p.slug)), seen = new Set();
  // the upcoming games (games hub and Works) and the works still being made (Works only) share one format and one set of ids
  for (const [key, label] of [['upcoming', '即將推出'], ['upcomingWorks', '還在做的作品']]) {
    if (site[key] === undefined) continue;
    if (!Array.isArray(site[key])) { errors.push(`site.json 的 ${key} 要是一個清單`); continue; }
    upcomingList(site[key], label, { slugs, seen, errors, root });
  }
}
function upcomingList(list, label, { slugs, seen, errors, root }) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  for (const [i, u] of list.entries()) {
    if (!isObject(u)) { errors.push(`${label}第 ${i + 1} 個：格式不對`); continue; }
    const at = `${label}「${zhOr(u.title, u.id ?? `第 ${i + 1} 個`)}」`;
    for (const k of Object.keys(u)) bad(UPCOMING_KEYS.includes(k), `${at}：不認得的欄位「${k}」`);
    bad(typeof u.id === 'string' && SLUG.test(u.id), `${at}：id 要是小寫英文、數字和 -`);
    bad(!seen.has(u.id), `${at}：id 重複了`); seen.add(u.id);
    bad(!slugs.has(u.id), `${at}：作品清單已經有 ${u.id}；上架後請從這個清單拿掉`);
    bad(both(u.title), `${at}：名稱 title 的中文和英文都要填`);
    bad(both(u.pitch), `${at}：一句話 pitch 的中文和英文都要填`);
    bad(u.genre == null || both(u.genre), `${at}：類型 genre 要中英文都填，不要就寫 null`);
    bad(['in-development', 'coming-soon'].includes(u.status), `${at}：status 只能是 "in-development"（開發中）或 "coming-soon"（即將推出）`);
    bad(u.target == null || (typeof u.target === 'string' && u.target.trim() !== ''), `${at}：target（預計時間，例如 "2027"）是一段字，不要就寫 null`);
    bad(typeof u.reveal === 'boolean', `${at}：reveal 要寫 true 或 false（預設 false：不給看畫面）`);
    if (u.cover != null) {
      const ok = typeof u.cover === 'string' && safeUrl(u.cover) && !isRemote(u.cover) && IMAGE_EXT.some(x => u.cover.toLowerCase().endsWith(x));
      bad(ok, `${at}：cover 要是網站裡的圖片（${IMAGE_EXT.join('、')}），不要就寫 null`);
      if (ok) bad(existsSync(join(root, fileOf(u.cover))), `${at}：找不到封面 ${u.cover}`);
    }
    bad(u.reveal !== true || typeof u.cover === 'string', `${at}：reveal 是 true 時要給 cover`);
    bad(u.coverTodo == null || typeof u.coverTodo === 'boolean', `${at}：截圖待補（coverTodo）要寫 true 或 false，不要就整個拿掉`);
  }
}

/** 能力卡的技術標籤狀態：known＝作品裡找得到證據，learning＝學習中。語言表的熟悉程度：null＝待補。 */
export const SKILL_STATUS = ['known', 'learning'];
export const ROW_KINDS = ['language', 'framework', 'tool'];
export const ROW_LEVELS = ['fluent', 'working', 'basic', 'learning'];
/** 雷達圖最多幾層：疊在同一張圖上，顏色只有三個同時通過色盲與對比檢查（layout/about.css 的 --radar-1..3）。軸太多在手機上擠不下。 */
export const RADAR_MAX_LAYERS = 3;
export const RADAR_MAX_AXES = 10;

/**
 * 關於頁的能力卡（capabilities 的選填欄位 how、examples、skills、todo、deep、rows）與雷達圖（radar：一張圖疊幾層，每個分數都寫依據）。
 * 格式說明在 core/README.md「關於頁：能力卡與雷達圖」。基本欄位（id、label、text、url、placeholder）由 validateExtras 檢查。
 */
function validateAbout(site, data, errors) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const slugs = new Set(data.projects.filter(isObject).map(p => p.slug));
  const refs = (v, at) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return errors.push(`${at}：projects 要是作品代號的清單`);
    for (const s of v) bad(slugs.has(s), `${at}：找不到作品「${s}」`);
  };
  const texts = (v, at) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return errors.push(`${at}要是一個清單`);
    for (const x of v) bad(both(x), `${at}每一條的中文和英文都要填`);
  };
  for (const [i, c] of (Array.isArray(site.capabilities) ? site.capabilities : []).entries()) {
    if (!isObject(c)) continue;
    const at = `能力「${zhOr(c.label, c.id ?? `第 ${i + 1} 個`)}」`;
    texts(c.how, `${at}：做法（how）`);
    texts(c.todo, `${at}：待補（todo）`);
    if (c.examples !== undefined) {
      if (!Array.isArray(c.examples)) errors.push(`${at}：例子（examples）要是一個清單`);
      else for (const [j, x] of c.examples.entries()) {
        if (!isObject(x)) { errors.push(`${at}：第 ${j + 1} 個例子格式壞了`); continue; }
        bad(both(x.text), `${at}：第 ${j + 1} 個例子的中文和英文都要填`);
        refs(x.projects, `${at}第 ${j + 1} 個例子`);
      }
    }
    if (c.skills !== undefined) {
      if (!Array.isArray(c.skills)) errors.push(`${at}：技術標籤（skills）要是一個清單`);
      else {
        const ids = new Set();
        for (const [j, s] of c.skills.entries()) {
          if (!isObject(s)) { errors.push(`${at}：第 ${j + 1} 個技術標籤格式壞了`); continue; }
          const where = `${at}的技術標籤「${zhOr(s.label, s.id ?? `第 ${j + 1} 個`)}」`;
          bad(SLUG.test(s.id ?? '') && !ids.has(s.id), `${where}：代號要是獨一無二的小寫英文、數字和 -`);
          ids.add(s.id);
          bad(both(s.label), `${where}：中文和英文名稱都要填`);
          bad(SKILL_STATUS.includes(s.status), `${where}：status 只能是 "known"（作品裡找得到）或 "learning"（學習中）`);
          refs(s.projects, where);
        }
      }
    }
    if (c.deep !== undefined) refs(c.deep, `${at}的深潛連結（deep）`);
    if (c.rows !== undefined) {
      if (!Array.isArray(c.rows)) errors.push(`${at}：表格（rows）要是一個清單`);
      else for (const [j, r] of c.rows.entries()) {
        if (!isObject(r)) { errors.push(`${at}：表格第 ${j + 1} 列格式壞了`); continue; }
        const where = `${at}表格「${typeof r.name === 'string' && r.name.trim() ? r.name : `第 ${j + 1} 列`}」`;
        bad(typeof r.name === 'string' && r.name.trim() !== '', `${where}：名稱（name）要填`);
        bad(ROW_KINDS.includes(r.kind), `${where}：kind 只能是 ${ROW_KINDS.map(k => `"${k}"`).join('、')}`);
        bad(r.level === null || r.level === undefined || ROW_LEVELS.includes(r.level), `${where}：level 只能是 null（待補）或 ${ROW_LEVELS.map(k => `"${k}"`).join('、')}`);
        refs(r.projects, where);
        if (r.note != null) bad(both(r.note), `${where}：備註（note）的中文和英文都要填`);
      }
    }
  }
  if (site.radar === undefined) return;
  const r = site.radar;
  if (!isObject(r)) return errors.push('雷達圖（radar）：格式壞了，照 core/README.md 的格式填');
  const max = typeof r.max === 'number' && Number.isFinite(r.max) && r.max > 0 ? r.max : null;
  bad(max !== null, '雷達圖（radar）：max 要是大於 0 的數字');
  bad(r.draft === undefined || typeof r.draft === 'boolean', '雷達圖（radar）：draft（初稿）只能是 true 或 false');
  if (r.note !== undefined) bad(both(r.note), '雷達圖（radar）：說明（note）的中文和英文都要填');
  else bad(r.draft !== true, '雷達圖（radar）：draft 是 true 時要寫說明（note），畫面上會顯示，例如「依專案與紀錄推估的初稿」');
  bad(r.asOf === undefined || (typeof r.asOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.asOf)), '雷達圖（radar）：asOf（依據的資料日期）要像 "2026-12-07"');
  bad(r.charts === undefined, '雷達圖（radar）：舊格式的 charts 已經換成 layers（一張圖疊幾層），照 core/README.md 改');
  const axes = Array.isArray(r.axes) ? r.axes : [];
  bad(axes.length >= 3 && axes.length <= RADAR_MAX_AXES, `雷達圖（radar）：軸（axes）要有 3 到 ${RADAR_MAX_AXES} 個`);
  const axisIds = new Set();
  for (const [i, a] of axes.entries()) {
    const at = `雷達圖第 ${i + 1} 個軸`;
    if (!isObject(a)) { errors.push(`${at}：格式壞了`); continue; }
    bad(SLUG.test(a.id ?? '') && !axisIds.has(a.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    axisIds.add(a.id);
    bad(both(a.label), `${at}：中文和英文名稱都要填`);
    if (a.short !== undefined) bad(both(a.short), `${at}：圖上的短名稱（short）中文和英文都要填，或整個拿掉`);
  }
  if (!Array.isArray(r.layers) || !r.layers.length) return errors.push('雷達圖（radar）：layers 要是至少一層的清單');
  bad(r.layers.length <= RADAR_MAX_LAYERS, `雷達圖（radar）：最多 ${RADAR_MAX_LAYERS} 層（顏色只有 ${RADAR_MAX_LAYERS} 個通過檢查）`);
  const layerIds = new Set();
  for (const [i, l] of r.layers.entries()) {
    if (!isObject(l)) { errors.push(`雷達圖第 ${i + 1} 層：格式壞了`); continue; }
    const at = `雷達圖「${zhOr(l.label, l.id ?? `第 ${i + 1} 層`)}」`;
    bad(SLUG.test(l.id ?? '') && !layerIds.has(l.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    layerIds.add(l.id);
    bad(both(l.label), `${at}：中文和英文名稱都要填`);
    if (l.hint !== undefined) bad(both(l.hint), `${at}：這層怎麼估（hint）的中文和英文都要填`);
    bad(l.inferred === undefined || typeof l.inferred === 'boolean', `${at}：inferred（推測）只能是 true 或 false`);
    if (!isObject(l.scores)) { errors.push(`${at}：scores 要像 { "軸代號": { "value": 3, "basis": { "zh", "en" } } }`); continue; }
    for (const id of axisIds) {
      const s = l.scores[id];
      if (!isObject(s)) { errors.push(`${at}：軸「${id}」沒有分數（要寫 value 和依據 basis）`); continue; }
      bad(typeof s.value === 'number' && Number.isFinite(s.value) && s.value >= 0 && (max === null || s.value <= max), `${at}：軸「${id}」的值要是 0 到 ${max ?? 'max'} 的數字`);
      bad(both(s.basis), `${at}：軸「${id}」要寫依據（basis，中英文），指出是哪些作品或紀錄`);
      refs(s.projects, `${at}軸「${id}」的依據`);
    }
    for (const id of Object.keys(l.scores)) bad(axisIds.has(id), `${at}：scores 裡的「${id}」不是任何一個軸`);
  }
}

/** 作品卡上的一句閒聊（blurb）超過這麼多字就擋下：它只能是一行。中文一字算一，英文算字元。 */
export const BLURB_LIMIT = { zh: 40, en: 90 };
/** 作品的一句閒聊（blurb）：可以不寫或 null；寫了就中英文都要有，而且是一行。 */
function validateBlurb(b, at, errors) { validateLine(b, at, errors, '一句閒聊（blurb）', BLURB_LIMIT); }
/** 作品的定位（positioning）：它是什麼東西（輸入法產品、agent loop 產品、SDK…），卡片上名稱上面那一行。中英都要、一行。 */
export const POSITIONING_LIMIT = { zh: 30, en: 72 };
/** 一行的中英文字（blurb、positioning）：中英文都要有、不換行、不超過 limit。 */
function validateLine(b, at, errors, name, limit) {
  if (!both(b)) return errors.push(`${at}：${name}要中英文都填，或整個拿掉（null）`);
  const short = name.replace(/（.*/, '');
  for (const lang of ['zh', 'en']) {
    const text = b[lang].trim();
    if (/[\r\n]/.test(text)) errors.push(`${at}：${short}（${lang}）只能有一行`);
    if ([...text].length > limit[lang]) errors.push(`${at}：${short}（${lang}）太長了，最多 ${limit[lang]} 個字`);
  }
}

/** 首頁精選的兩種卡（docs/design/showcase-card-template.md）。 */
export const SHOWCASES = ['intro', 'bleed'];
const COLOR = /^#[0-9a-fA-F]{6}$/;
/** 作品自己的標誌（icon）：logo 檔（.svg／.png／.webp，放網站裡）或 { glyph, fg?, bg? }。不能拿截圖（封面）當標誌。 */
export function validateIcon(icon, at, errors, local) {
  if (typeof icon === 'string') {
    if (!/\.(svg|png|webp)$/i.test(icon)) return errors.push(`${at}：標誌（icon）檔要是 .svg、.png 或 .webp`);
    if (/^assets\/covers\//.test(icon) || /\/media\//.test(icon)) errors.push(`${at}：標誌（icon）不能用截圖或封面，要用作品自己的 logo`);
    return local(icon, `${at}的標誌`);
  }
  if (!icon || typeof icon !== 'object' || Array.isArray(icon)) return errors.push(`${at}：標誌（icon）要是檔案路徑或 { glyph, fg, bg }`);
  for (const k of Object.keys(icon)) if (!['glyph', 'fg', 'bg'].includes(k)) errors.push(`${at}：標誌（icon）不認得「${k}」`);
  if (typeof icon.glyph !== 'string' || !icon.glyph.trim() || [...icon.glyph.trim()].length > 2) errors.push(`${at}：標誌的 glyph 要是一到兩個字`);
  for (const k of ['fg', 'bg']) if (icon[k] != null && !COLOR.test(icon[k])) errors.push(`${at}：標誌的 ${k} 要像 #2255D6`);
}
/** 站長推薦（rating）：可以不寫或 null（卡片上就沒有推薦標籤）；寫了要是 1 到 RATING_MAX 的整數。作品和合集成員都可以寫。 */
export function validateRating(rating, at, errors) {
  if (rating != null && !(Number.isInteger(rating) && rating >= 1 && rating <= RATING_MAX)) errors.push(`${at}：推薦（rating）要是 1 到 ${RATING_MAX} 的整數，或整個拿掉`);
}
/** 合集（例如 PersonalToolZoo）裡的每一件：代號、中英標題與簡介、連結；icon、image（真的介面截圖）、version、tags、download（發佈頁，https://）、rating（站長推薦 1–5）可選。 */
export function validateMembers(members, at, errors, local) {
  if (!Array.isArray(members)) return errors.push(`${at}：members 要是一個清單`);
  const ids = new Set();
  for (const m of members) {
    const mat = `${at}的「${m?.slug ?? '?'}」`;
    if (!m || typeof m !== 'object') { errors.push(`${at}：members 裡有一筆格式壞了`); continue; }
    if (!SLUG.test(m.slug ?? '') || ids.has(m.slug)) errors.push(`${mat}：代號要是唯一的小寫英文、數字和 -`);
    ids.add(m.slug);
    if (!both(m.title)) errors.push(`${mat}：中文和英文標題都要填`);
    if (!both(m.summary)) errors.push(`${mat}：中文和英文簡介都要填`);
    local(m.url, `${mat}的連結`);
    if (m.image != null) local(m.image, `${mat}的截圖`);
    if (m.download != null && !isRemote(m.download)) errors.push(`${mat}：下載連結（download）要是 https:// 開頭的網址`);
    if (m.icon != null) validateIcon(m.icon, mat, errors, local);
    if (m.tags != null && !(Array.isArray(m.tags) && m.tags.every(x => typeof x === 'string' && x.trim()))) errors.push(`${mat}：標籤格式不對`);
    if (m.version != null && typeof m.version !== 'string') errors.push(`${mat}：version 要是文字`);
    validateRating(m.rating, mat, errors);
  }
}

/** 深潛分頁（deep）的欄位；每個都可以不寫，缺的畫面寫「待補」。不認得的欄位會擋下，免得打錯字沒人發現。 */
export const DEEP_KEYS = ['role', 'problem', 'constraints', 'pipeline', 'architecture', 'hardest', 'decisions', 'results', 'conventions', 'change', 'evidence'];

/**
 * 作品的深潛分頁（給資深工程師看的那一層）。格式說明在 core/README.md「作品的深潛分頁」。
 * 文字一律中英都填（這一層是公開的、雙語的）；evidence 的 url 可以是 null（私有的東西只寫名字）。
 */
function validateDeep(d, at, errors, local) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (!isObject(d)) return errors.push(`${at}：深潛（deep）的格式壞了，要嘛整個拿掉，要嘛照 core/README.md 的格式填`);
  const where = `${at}的深潛`;
  for (const k of Object.keys(d)) bad(DEEP_KEYS.includes(k), `${where}：不認得的欄位「${k}」`);
  const text = (v, name) => { if (v !== undefined) bad(both(v), `${where}：${name}的中文和英文都要填`); };
  const texts = (v, name) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return errors.push(`${where}：${name}要是一個清單`);
    for (const x of v) bad(both(x), `${where}：${name}每一條的中文和英文都要填`);
  };
  text(d.role, '角色（role）'); text(d.problem, '問題（problem）'); text(d.hardest, '最難的地方（hardest）'); text(d.change, '現在會改的（change）');
  texts(d.constraints, '限制（constraints）'); texts(d.architecture, '架構說明（architecture）'); texts(d.conventions, '規範（conventions）');
  if (d.pipeline !== undefined) bad(typeof d.pipeline === 'string' && d.pipeline.trim() !== '', `${where}：一行架構（pipeline）要是文字`);
  if (d.decisions !== undefined) {
    if (!Array.isArray(d.decisions)) errors.push(`${where}：決策（decisions）要是一個清單`);
    else for (const [i, x] of d.decisions.entries()) {
      const n = `第 ${i + 1} 個決策`;
      if (!isObject(x)) { errors.push(`${where}：${n}格式壞了`); continue; }
      bad(both(x.topic) && both(x.choice) && both(x.why), `${where}：${n}的題目（topic）、選了什麼（choice）、為什麼（why）都要中英文`);
      bad(pairOk(x.cost), `${where}：${n}的代價（cost）要中英文都填，或是 null`);
    }
  }
  if (d.results !== undefined) {
    if (!Array.isArray(d.results)) errors.push(`${where}：結果（results）要是一個清單`);
    else for (const [i, x] of d.results.entries()) {
      const n = `第 ${i + 1} 個結果`;
      if (!isObject(x)) { errors.push(`${where}：${n}格式壞了`); continue; }
      bad(typeof x.value === 'string' && x.value.trim() !== '', `${where}：${n}要有數字或一句話（value）`);
      bad(both(x.label), `${where}：${n}的說明（label）要中英文`);
      bad(pairOk(x.note), `${where}：${n}的附註（note）要中英文都填，或是 null`);
    }
  }
  if (d.evidence !== undefined) {
    if (!Array.isArray(d.evidence)) errors.push(`${where}：證據（evidence）要是一個清單`);
    else for (const [i, x] of d.evidence.entries()) {
      const n = `第 ${i + 1} 個證據`;
      if (!isObject(x)) { errors.push(`${where}：${n}格式壞了`); continue; }
      bad(both(x.label), `${where}：${n}的文字（label）要中英文`);
      if (x.url != null) local(x.url, `${where}：${n}的連結`);
    }
  }
}

const walkInline = nodes => nodes.flatMap(n => [n, ...walkInline(n.children ?? [])]);
/** 正文裡所有的行內節點（連結、圖片……）。 */
const inlineNodes = blocks => blocks.flatMap(b =>
  b.type === 'quote' ? inlineNodes(b.children) : b.type === 'list' ? b.items.flatMap(inlineNodes)
  : b.type === 'table' ? [b.head, ...b.rows].flat().flatMap(walkInline) : walkInline(b.children ?? []));

/**
 * data/posts.json 與 posts/ 裡的正文。回傳 { errors, warnings }：errors 要修好才能發布，warnings 是提醒（例如精選筆記的引文太長）。
 * site／data 是 site.json 與 lab-projects.json（主題、作品代號要對得上）。格式說明在 core/README.md。
 */
export function validatePosts(raw, site, data, root = '.') {
  const errors = [], warnings = [];
  if (!isObject(raw) || !Array.isArray(raw.posts)) return { errors: ['格式壞了：要是 { "posts": [ … ] }'], warnings };
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const warn = (ok, message) => { if (!ok) warnings.push(message); };
  const local = localChecker(root, errors);
  const topics = topicIdsOf(site);
  const projects = new Set(list(data?.projects).filter(isObject).map(p => p.slug));
  const ids = new Set(raw.posts.filter(isObject).map(p => p.id));
  const seen = new Set(), hashes = new Set();
  for (const [i, p] of raw.posts.entries()) {
    if (!isObject(p)) { errors.push(`第 ${i + 1} 篇文章：格式壞了`); continue; }
    const at = `文章「${zhOr(p.title, p.id ?? `第 ${i + 1} 篇`)}」`;
    bad(typeof p.id === 'string' && SLUG.test(p.id) && !reserved(p.id) && p.id.length <= 80 && !seen.has(p.id), `${at}：代號要是獨一無二的小寫英文、數字和 -（它也是正文的檔名）`);
    seen.add(p.id);
    bad(typeof p.hash === 'string' && /^[0-9a-f]{7}$/.test(p.hash) && !hashes.has(p.hash), `${at}：hash 要是獨一無二的 7 碼小寫 16 進位（固定不改，用來指定改哪一篇）`);
    hashes.add(p.hash);
    bad(KINDS.includes(p.kind), `${at}：類型要是 article（原創）、tutorial（教學）、note（精選筆記）或 research（研究專欄）`);
    if (p.status === 'draft') errors.push(`${at}：草稿不要放進 posts.json（這個檔案是公開的）。還沒寫好就先改成 planned（只顯示標題），寫好再改成 published`);
    else bad(STATUSES.includes(p.status), `${at}：狀態要是 published（公開）或 planned（規劃中，只顯示標題）`);
    bad(zhFirst(p.title), `${at}：標題要有中文（英文可以是 null）`);
    bad(zhFirst(p.summary, true), `${at}：摘要要有中文（英文可以是 null），或整個是 null`);
    const published = p.status === 'published';
    if (published) bad(isDay(p.date), `${at}：已發表的文章要有日期，像 2026-12-06`);
    else bad(p.date == null || isDay(p.date), `${at}：日期要像 2026-12-06，或是 null`);
    bad(p.updated == null || isDay(p.updated), `${at}：更新日期要像 2026-12-06，或是 null`);
    if (isDay(p.date) && isDay(p.updated)) bad(p.date <= p.updated, `${at}：更新日期 ${p.updated} 早於發表日期 ${p.date}`);
    if (p.topics !== undefined && !Array.isArray(p.topics)) errors.push(`${at}：主題要是一個清單`);
    else for (const id of list(p.topics)) bad(topics.has(id), `${at}：主題「${id}」不在網站的 topics 裡`);
    bad(p.tags === undefined || Array.isArray(p.tags) && p.tags.every(t => typeof t === 'string' && t.trim()), `${at}：標籤格式不對`);
    const langs = p.langs ?? [];
    if (!Array.isArray(langs) || !langs.every(l => LANGS.includes(l)) || new Set(langs).size !== langs.length) errors.push(`${at}：langs 只能列 "zh"、"en"，不能重複`);
    else if (published) {
      bad(langs.length > 0, `${at}：已發表的文章要至少有一個語言的正文（langs）`);
      for (const lang of langs) body(p, lang, at);
    }
    if (p.refs != null) {
      if (!isObject(p.refs)) errors.push(`${at}：相關（refs）要像 { "projects": [], "posts": [] }`);
      else {
        for (const s of list(p.refs.projects)) bad(projects.has(s), `${at}：相關作品「${s}」不存在`);
        for (const id of list(p.refs.posts)) bad(ids.has(id) && id !== p.id, `${at}：相關文章「${id}」不存在`);
      }
    }
    // order 可以不寫（集數以 columns.json 的 episodes 為準）；有寫就要是 1 以上的整數，且要等於它在 episodes 的位置（validateColumns）
    if (p.series != null) bad(isObject(p.series) && SLUG.test(p.series.id ?? '') && (p.series.order === undefined || Number.isSafeInteger(p.series.order) && p.series.order >= 1), `${at}：系列要像 { "id": "agent-path" }（order 可省略；有寫要是 1 以上的整數）`);
    if (p.tested != null) bad(isObject(p.tested) && (p.tested.env == null || typeof p.tested.env === 'string') && (p.tested.on == null || isDay(p.tested.on)), `${at}：適用環境要像 { "env": "Node 24", "on": "2026-12-01" }`);
    bad(p.sample === undefined || typeof p.sample === 'boolean', `${at}：sample（範例）只能是 true 或 false`);
    if (p.kind === 'note') validateSource(p.source, at, errors);
    else bad(p.source == null, `${at}：只有精選筆記（note）才有來源（source）`);
    if (p.kind === 'research') { if (p.adr != null) validateAdr(p.adr, at, errors, local); }
    else bad(p.adr == null, `${at}：只有研究專欄（research）才有 ADR 摘要（adr）`);
  }
  for (const t of list(site?.topics)) {
    if (isObject(t)) for (const id of list(t.path)) bad(ids.has(id), `主題「${zhOr(t.label, t.id)}」的學習路線：找不到文章「${id}」`);
  }
  const dir = join(root, POSTS_DIR);
  if (existsSync(dir)) {
    for (const f of readdirSync(dir)) {
      if (f.startsWith('.')) continue;
      const m = f.match(/^([a-z0-9][a-z0-9-]*)\.(zh|en)\.md$/);
      if (!m) { warnings.push(`${POSTS_DIR}/${f}：檔名要像 <代號>.zh.md 或 <代號>.en.md，網站不會讀它`); continue; }
      const post = raw.posts.find(p => isObject(p) && p.id === m[1]);
      warn(post?.status === 'published' && list(post.langs).includes(m[2]), `${POSTS_DIR}/${f}：posts.json 裡這篇沒有公開這個語言（status、langs），網站不會顯示它`);
    }
  }
  return { errors, warnings };

  function body(p, lang, at) {
    const rel = `${POSTS_DIR}/${p.id}.${lang}.md`;
    const file = join(root, rel);
    if (!existsSync(file)) return errors.push(`${at}：找不到正文 ${rel}`);
    const text = readFileSync(file, 'utf8');
    if (/^﻿?---\s*$/.test(text.split(/\r?\n/, 1)[0])) errors.push(`${at}：${rel} 不要寫檔頭（--- 開頭的那一段）；標題、日期都寫在 posts.json`);
    const blocks = parseMarkdown(text);
    for (const node of inlineNodes(blocks)) {
      if (node.type === 'image') {
        const src = safeSrc(node.url);
        if (!src) errors.push(`${at}：${rel} 的圖片網址「${node.url.slice(0, 100)}」不能用（只收 https:// 或網站裡的相對路徑）`);
        else if (!isRemote(src)) local(src, `${at}：${rel} 的圖片`);
      }
      if (node.type === 'link') {
        const other = node.url.match(/^post:(.*)$/);
        if (other) bad(ids.has(other[1]), `${at}：${rel} 連到的文章「${other[1]}」不存在`);
        else if (!safeHref(node.url)) warnings.push(`${at}：${rel} 的連結「${node.url.slice(0, 80)}」不能用，網站上只會留文字`);
        else if (!/^(https?:|mailto:|#)/i.test(node.url.trim())) local(node.url.trim(), `${at}：${rel} 的連結`);
      }
    }
    if (p.kind === 'note') {
      const n = textLength(quotedText(blocks));
      warn(n <= QUOTE_LIMIT, `${at}：${rel} 的引文合計約 ${n} 字，超過 ${QUOTE_LIMIT}；請少引一點、多用自己的話（規則見 core/README.md「精選筆記」）`);
      warn(headings(blocks).some(h => /我的看法|my take/i.test(h)), `${at}：${rel} 沒有「我的看法」（My take）段落；只有摘要、沒有自己看法的筆記不要發`);
    }
  }
}

/**
 * 專欄（data/columns.json）：系列的代號、文字、狀態，單集都要是 posts.json 裡的文章，而且那篇的 series 指回這個系列；
 * 集數以 episodes 的位置為準，文章的 series.order 可以不寫，有寫就要等於它的位置（從 1 算）。
 * 反過來，寫了 series 的文章一定要列在那個系列的 episodes 裡；series 只用在專欄，指到不存在的系列也擋。posts 是 posts.json 的原始內容。回傳錯誤清單。說明在 core/README.md「專欄」。
 */
export function validateColumns(raw, posts) {
  const errors = [];
  if (!isObject(raw) || !Array.isArray(raw.series)) return ['格式壞了：要是 { "series": [ … ] }'];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const byId = new Map(list(posts?.posts).filter(isObject).map(p => [p.id, p]));
  const seen = new Set(), listed = new Map();
  for (const [i, s] of raw.series.entries()) {
    if (!isObject(s)) { errors.push(`第 ${i + 1} 個系列：格式壞了`); continue; }
    const at = `系列「${zhOr(s.title, s.id ?? `第 ${i + 1} 個`)}」`;
    bad(typeof s.id === 'string' && SLUG.test(s.id) && !seen.has(s.id), `${at}：代號要是獨一無二的小寫英文、數字和 -（它也是專欄頁的錨點 column.html#<代號>）`);
    seen.add(s.id);
    bad(both(s.title), `${at}：標題要中英文都填`);
    bad(s.dek == null || both(s.dek), `${at}：副標（dek）要中英文都填，或是 null`);
    bad(s.intro == null || both(s.intro), `${at}：介紹（intro）要中英文都填，或是 null`);
    bad(SERIES_STATUSES.includes(s.status), `${at}：狀態要是 ongoing（連載中）或 done（完結）`);
    // 預設值（不寫＝已審）只在 core/posts.js 的 REVIEWED_DEFAULT；這裡只擋不是布林值的
    bad(s.reviewed === undefined || typeof s.reviewed === 'boolean', `${at}：reviewed 只能是 true 或 false（false＝還沒審，一般訪客看不到整個系列；不寫就是已審）`);
    bad(s.place === undefined || s.place === 'column' || s.place === 'writing', `${at}：place 只能是 column（專欄：某個專案的詳細解說，預設）或 writing（寫作：教學、反思，在寫作頁以系列呈現）`);
    const unknown = Object.keys(s).filter(k => !['id', 'title', 'dek', 'intro', 'status', 'reviewed', 'place', 'episodes'].includes(k));
    bad(!unknown.length, `${at}：不認得的欄位 ${unknown.join('、')}`);
    if (!Array.isArray(s.episodes) || !s.episodes.length) { errors.push(`${at}：單集（episodes）要是一個不空的文章代號清單`); continue; }
    for (const [j, id] of s.episodes.entries()) {
      const n = `${at}第 ${j + 1} 集「${id}」`;
      if (listed.has(id)) { errors.push(`${n}：已經列在系列「${listed.get(id)}」裡，一篇只能在一個系列`); continue; }
      listed.set(id, s.id);
      const p = byId.get(id);
      if (!p) { errors.push(`${n}：posts.json 裡沒有這篇文章`); continue; }
      // 集數的來源是 episodes 的位置；文章的 series.order 可以不寫，有寫就一定要對得上（舊資料兩邊都寫，不能 drift）
      bad(isObject(p.series) && p.series.id === s.id && (p.series.order === undefined || p.series.order === j + 1), `${n}：這篇文章的 series 要寫 { "id": "${s.id}", "order": ${j + 1} }，或省略 order 寫成 { "id": "${s.id}" }（集數以 episodes 的位置為準）`);
    }
  }
  for (const p of byId.values()) {
    if (!isObject(p.series)) continue;
    if (!seen.has(p.series.id)) errors.push(`文章「${zhOr(p.title, p.id)}」：series 只用在專欄，data/columns.json 沒有系列「${p.series.id}」（主題的學習路線寫在 site.json 的 topics[].path）`);
    else bad(listed.get(p.id) === p.series.id, `文章「${zhOr(p.title, p.id)}」：series 指到系列「${p.series.id}」，但那個系列的 episodes 沒有列它`);
  }
  return errors;
}

/** 精選筆記的來源卡：原文標題、作者、網址（https）、讀的日期一定要有。 */
function validateSource(s, at, errors) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (!isObject(s)) return errors.push(`${at}：精選筆記一定要有來源（source）：原文標題、作者、網址、讀的日期`);
  const text = v => typeof v === 'string' && v.trim() !== '';
  bad(text(s.title), `${at}：來源要寫原文標題（source.title）`);
  bad(text(s.author), `${at}：來源要寫作者或組織（source.author）`);
  bad(isRemote(s.url), `${at}：來源網址（source.url）要是 https:// 開頭`);
  bad(isDay(s.accessed), `${at}：來源要寫讀的日期（source.accessed），像 2026-12-06`);
  bad(s.site == null || typeof s.site === 'string', `${at}：出處（source.site）要是文字或 null`);
  bad(s.published == null || isDay(s.published), `${at}：原文日期（source.published）要像 2026-11-20，或是 null`);
  bad(s.license == null || text(s.license), `${at}：授權（source.license）要是文字（例如 "CC BY 4.0"）或 null`);
}

/**
 * 研究專欄的 ADR 摘要（adr）：背景、選項、決定、後果一定要有，證據可以不寫。文字一律中英都填。
 * 不認得的欄位會擋下（免得打錯字沒人發現）。格式說明在 core/README.md「研究專欄」。
 */
function validateAdr(a, at, errors, local) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (!isObject(a)) return errors.push(`${at}：ADR 摘要（adr）的格式壞了，要嘛整個拿掉，要嘛照 core/README.md「研究專欄」的格式填`);
  const where = `${at}的 ADR 摘要`;
  for (const k of Object.keys(a)) bad(ADR_KEYS.includes(k), `${where}：不認得的欄位「${k}」`);
  bad(both(a.context), `${where}：背景（context）的中文和英文都要填`);
  bad(both(a.decision), `${where}：決定（decision）的中文和英文都要填`);
  bad(both(a.consequences), `${where}：後果（consequences）的中文和英文都要填`);
  if (!Array.isArray(a.options) || a.options.length < 2) errors.push(`${where}：選項（options）要是一個清單，至少兩個（比較過才算決定）`);
  else for (const [i, o] of a.options.entries()) {
    const n = `第 ${i + 1} 個選項`;
    if (!isObject(o)) { errors.push(`${where}：${n}格式壞了`); continue; }
    bad(both(o.name), `${where}：${n}的名稱（name）要中英文`);
    bad(pairOk(o.tradeoff), `${where}：${n}的取捨（tradeoff）要中英文都填，或是 null`);
  }
  if (a.evidence !== undefined) {
    if (!Array.isArray(a.evidence)) errors.push(`${where}：證據（evidence）要是一個清單`);
    else for (const [i, x] of a.evidence.entries()) {
      const n = `第 ${i + 1} 個證據`;
      if (!isObject(x)) { errors.push(`${where}：${n}格式壞了`); continue; }
      bad(both(x.label), `${where}：${n}的文字（label）要中英文`);
      if (x.url != null) local(x.url, `${where}：${n}的連結`);
    }
  }
}

/** data/log.json：手寫的日誌。一條一句，中文一定要有、英文可以是 null；category（選填）要是 site.json 的 logCategories 之一。posts 是 data/posts.json（文章代號要對得上），沒有就不檢查。 */
export function validateLog(raw, site, data, posts = null) {
  if (!isObject(raw) || !Array.isArray(raw.entries)) return ['格式壞了：要是 { "entries": [ … ] }'];
  const errors = [];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const topics = topicIdsOf(site);
  const projects = new Set(list(data?.projects).filter(isObject).map(p => p.slug));
  const categories = new Set(list(site?.logCategories).filter(id => typeof id === 'string'));
  const postIds = isObject(posts) ? new Set(list(posts.posts).filter(isObject).map(p => p.id)) : null;
  for (const [i, e] of raw.entries.entries()) {
    if (!isObject(e)) { errors.push(`日誌第 ${i + 1} 條：格式壞了`); continue; }
    const at = `日誌第 ${i + 1} 條（${typeof e.date === 'string' ? e.date.slice(0, 10) : '沒有日期'}）`;
    bad(isDay(e.date), `${at}：日期要像 2026-12-06`);
    bad(zhFirst(e.text), `${at}：要有中文（英文可以是 null）`);
    if (e.topics !== undefined && !Array.isArray(e.topics)) errors.push(`${at}：主題要是一個清單`);
    else for (const id of list(e.topics)) bad(topics.has(id), `${at}：主題「${id}」不在網站的 topics 裡`);
    if (e.category != null) bad(typeof e.category === 'string' && categories.has(e.category), `${at}：分類「${String(e.category)}」不在 site.json 的 logCategories 裡（${[...categories].join('、') || '還沒有分類'}）`);
    if (e.refs != null) {
      if (!isObject(e.refs)) errors.push(`${at}：相關（refs）要像 { "projects": [], "posts": [] }`);
      else {
        for (const s of list(e.refs.projects)) bad(projects.has(s), `${at}：相關作品「${s}」不存在`);
        if (postIds) for (const id of list(e.refs.posts)) bad(postIds.has(id), `${at}：相關文章「${id}」不存在`);
      }
    }
    bad(e.pin === undefined || typeof e.pin === 'boolean', `${at}：釘選（pin）只能是 true 或 false`);
    bad(e.sample === undefined || typeof e.sample === 'boolean', `${at}：sample（範例）只能是 true 或 false`);
    bad(e.approx === undefined || typeof e.approx === 'boolean', `${at}：approx（日期是大約）只能是 true 或 false`);
  }
  return errors;
}

/**
 * data/activity.json（機器產生）的檢查：格式對、只有允許清單裡的 repo、沒有多出來的欄位（例如 commit 訊息）。
 * allowed 是允許清單（帳號/名稱）。回傳錯誤清單。
 */
export function validateActivity(raw, allowed) {
  const errors = [];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (!isObject(raw)) return ['格式壞了'];
  const ok = lowerSet(allowed);
  const known = (v, keys, at) => { for (const k of Object.keys(v)) bad(keys.includes(k), `${at}：不認得的欄位「${k}」`); };
  const int = v => Number.isSafeInteger(v) && v >= 0;
  const repoOk = (r, at) => bad(typeof r === 'string' && ok.has(r.toLowerCase()), `${at}：repo「${String(r).slice(0, 100)}」不在允許清單裡`);
  const ghUrl = (u, r, at) => bad(typeof u === 'string' && typeof r === 'string' && u.toLowerCase().startsWith(`https://github.com/${r.toLowerCase()}`), `${at}：網址要是這個 repo 在 GitHub 上的網址`);
  known(raw, ['schema', 'generated', 'source', 'window', 'calendar', 'days', 'items', 'repos', 'totals', 'errors'], '最上層');
  bad(raw.schema === SCHEMA, `schema 要是 ${SCHEMA}`);
  bad(isDay(raw.generated), 'generated 要是日期（YYYY-MM-DD）');
  bad(['actions', 'local'].includes(raw.source), 'source 要是 actions 或 local');
  if (!isObject(raw.window) || !isDay(raw.window.from) || !isDay(raw.window.to) || raw.window.from > raw.window.to) errors.push('window 要是 { from, to } 兩個日期');
  else known(raw.window, ['from', 'to'], 'window');
  if (raw.calendar !== null) {
    const c = raw.calendar;
    if (!isObject(c)) errors.push('calendar 要是 null 或 { from, private, days }');
    else {
      known(c, ['from', 'private', 'days'], 'calendar');
      bad(['graphql', 'profile'].includes(c.from), 'calendar.from 要是 graphql 或 profile');
      bad(c.private === null || typeof c.private === 'boolean', 'calendar.private 要是 true、false 或 null');
      if (!Array.isArray(c.days)) errors.push('calendar.days 要是清單');
      else for (const d of c.days) {
        if (!isObject(d)) { errors.push('calendar.days 有一筆格式壞了'); continue; }
        known(d, ['date', 'count'], 'calendar.days');
        bad(isDay(d.date) && int(d.count) && d.count > 0, 'calendar.days 每筆要是 { date, count }，count 大於 0');
      }
    }
  }
  if (!Array.isArray(raw.days)) errors.push('days 要是清單');
  else for (const d of raw.days) {
    if (!isObject(d)) { errors.push('days 有一筆格式壞了'); continue; }
    known(d, ['date', 'commits', 'releases', 'repos'], 'days');
    bad(isDay(d.date) && int(d.commits) && int(d.releases), 'days 每筆要有 date、commits、releases');
    if (!Array.isArray(d.repos)) errors.push('days.repos 要是清單');
    else d.repos.forEach(r => repoOk(r, `days ${d.date}`));
  }
  if (!Array.isArray(raw.items)) errors.push('items 要是清單');
  else {
    bad(raw.items.length <= MAX_ITEMS, `items 最多 ${MAX_ITEMS} 筆`);
    for (const i of raw.items) {
      if (!isObject(i)) { errors.push('items 有一筆格式壞了'); continue; }
      const at = `items ${String(i.id).slice(0, 120)}`;
      known(i, i.type === 'release' ? ['id', 'type', 'repo', 'tag', 'url', 'date'] : ['id', 'type', 'repo', 'count', 'url', 'date'], at);
      bad(typeof i.id === 'string' && ITEM_ID.test(i.id) && i.id.startsWith(`${i.type}:${i.repo}:`), `${at}：id 格式不對`);
      bad(['release', 'commits'].includes(i.type), `${at}：type 要是 release 或 commits`);
      repoOk(i.repo, at);
      ghUrl(i.url, i.repo, at);
      bad(isDay(i.date), `${at}：date 要是日期`);
      if (i.type === 'release') bad(typeof i.tag === 'string' && i.tag.length > 0 && i.tag.length <= 100, `${at}：tag 不對`);
      if (i.type === 'commits') bad(int(i.count) && i.count > 0, `${at}：count 要大於 0`);
    }
  }
  if (!isObject(raw.repos)) errors.push('repos 要是 { "帳號/名稱": {…} }');
  else for (const [r, v] of Object.entries(raw.repos)) {
    const at = `repos ${r.slice(0, 100)}`;
    repoOk(r, at);
    if (!isObject(v)) { errors.push(`${at}：格式壞了`); continue; }
    known(v, ['url', 'stars', 'pushedAt', 'archived', 'release'], at);
    ghUrl(v.url, r, at);
    bad(int(v.stars), `${at}：stars 要是數字`);
    bad(v.pushedAt === null || isDay(v.pushedAt), `${at}：pushedAt 要是日期或 null`);
    bad(typeof v.archived === 'boolean', `${at}：archived 要是 true 或 false`);
    if (v.release !== null) {
      if (!isObject(v.release)) errors.push(`${at}：release 要是 null 或 { tag, url, date }`);
      else {
        known(v.release, ['tag', 'url', 'date'], `${at} release`);
        bad(typeof v.release.tag === 'string' && v.release.tag.length > 0 && v.release.tag.length <= 100 && isDay(v.release.date), `${at}：release 要有 tag 與 date`);
        ghUrl(v.release.url, r, `${at} release`);
      }
    }
  }
  if (!isObject(raw.totals)) errors.push('totals 格式壞了');
  else {
    known(raw.totals, ['commits30', 'releases90', 'activeRepos30', 'repos', 'partial'], 'totals');
    bad(['commits30', 'releases90', 'activeRepos30', 'repos'].every(k => int(raw.totals[k])) && typeof raw.totals.partial === 'boolean', 'totals 的數字不對');
  }
  bad(int(raw.errors), 'errors 要是數字');
  return errors;
}

/** 內容保持原樣；只去掉分享平台外加的執行環境，缺 doctype 時在最前面補開頭。 */
export function hostable(html) {
  if (/^<!doctype html><html><head><!-- frame-runtime -->/.test(html)) {
    html = html.slice(html.indexOf('\n') + 1).replace(/\s*<\/body><\/html>\s*$/, '\n');
  }
  if (/^\s*<!doctype/i.test(html)) return html;
  return '<!doctype html>\n<html lang="zh-Hant">\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' +
    '<style>body{margin:0}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style>\n' + html;
}

/** 同 hostable，但吃檔案的位元組：不是 UTF-8 的檔案也一個位元組都不會變。回傳 {bytes, html, utf8}。 */
export function hostableBytes(bytes) {
  const utf8 = isUtf8(bytes);
  const html = bytes.toString(utf8 ? 'utf8' : 'latin1');
  const out = hostable(html);
  return { bytes: out === html ? bytes : Buffer.from(out, utf8 ? 'utf8' : 'latin1'), html: out, utf8 };
}

/** 匯入後的預設設定；已經有同一個 slug 就回傳 null，不覆蓋你改過的內容。 */
export function newEntry(data, slug, html) {
  if (data.projects.some(p => p.slug === slug)) return null;
  const title = html.match(/<title>([^<]*)/i)?.[1].trim() || slug;
  const text = () => ({ zh: title, en: title });
  return { slug, title: text(), summary: text(), category: Object.keys(data.categories)[0], tags: [], cover: null, type: 'hosted',
    open: 'page', url: `apps/${slug}/`, repo: null, added: new Date().toISOString().slice(0, 10), focus: false };
}

/** Windows 不能用的檔名（CON、NUL、COM1…，加不加副檔名都一樣）。 */
export const reserved = part => /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\.|$)/i.test(part);

/**
 * 把使用者給的相對路徑（用 / 分隔）放進 base 底下；不安全就回傳 null。
 * 擋：..、絕對路徑、磁碟代號、反斜線、. 開頭的檔名、Windows 保留名稱與不允許的字元。
 */
export function inside(base, rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 400) return null;
  const parts = rel.split('/');
  const ok = parts.every(p => p && p.length <= 200 && !p.startsWith('.') && !/[\\:*?"<>|\x00-\x1f]/.test(p) &&
    !/[. ]$/.test(p) && !reserved(p));
  if (!ok) return null;
  const root = resolve(base);
  const target = resolve(root, ...parts);
  return target.startsWith(root + sep) ? target : null;
}

/** 頁面標記裡指向本地、卻找不到的 src／href／poster。file 是頁面的位置，root 是網站資料夾（/ 開頭的連結從這裡算）。 */
export function brokenLinks(html, file, root = '.') {
  let markup = html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, m => m.slice(0, m.indexOf('>') + 1)).replace(/<!--[\s\S]*?-->/g, '');
  // a relative <base href> (games/index.html uses "../") moves where the page's relative addresses start
  let dir = dirname(file);
  const base = markup.match(/<base\b[^>]*\shref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/i);
  if (base) {
    const href = (base[1] ?? base[2]).trim();
    if (href && !/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(href)) dir = resolve(dir, href);
    markup = markup.replace(base[0], '');
  }
  const broken = [];
  for (const [, a, b] of markup.matchAll(/\s(?:src|href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const url = (a ?? b).trim();
    if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(url)) continue;
    const path = fileOf(url);
    if (path === null) { broken.push(url); continue; }
    let target = path.startsWith('/') ? join(root, path) : resolve(dir, path);
    if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
    if (!existsSync(target)) broken.push(url);
  }
  return [...new Set(broken)];
}

/* ---------- 旅行地圖（data/travel.json；格式說明在 core/README.md） ---------- */

export const TRAVEL_KEYS = ['id', 'country', 'city', 'lat', 'lon', 'status', 'title', 'story', 'reflection', 'from', 'to', 'photos', 'refs', 'sample'];
/** 兩個字母的代碼是不是真的國家或地區（用 Node 與瀏覽器內建的國名表；不認得的回傳 false）。 */
export function knownCountry(code) {
  if (typeof code !== 'string' || !COUNTRY.test(code)) return false;
  try { const name = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }).of(code); return Boolean(name) && name !== 'Unknown Region'; } catch { return false; }
}

/**
 * data/travel.json：想去與去過的地方。data 是作品（refs.projects 要對得上），posts 是 data/posts.json（沒有就不檢查文章代號），
 * geoIds 是國家形狀檔裡有的國家代碼（沒有形狀的國家只會畫圖釘，所以是提醒不是錯誤；不給就不檢查）。回傳 { errors, warnings }。
 */
export function validateTravel(raw, data, posts = null, root = '.', geoIds = null) {
  if (!isObject(raw) || !Array.isArray(raw.places)) return { errors: ['格式壞了：要是 { "places": [ … ] }'], warnings: [] };
  const errors = [], warnings = [];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const local = localChecker(root, errors);
  const projects = new Set(list(data?.projects).filter(isObject).map(p => p.slug));
  const postIds = isObject(posts) ? new Set(list(posts.posts).filter(isObject).map(p => p.id)) : null;
  const num = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
  const ids = new Set();
  for (const [i, p] of raw.places.entries()) {
    if (!isObject(p)) { errors.push(`旅行地點第 ${i + 1} 個：格式壞了`); continue; }
    const at = `旅行地點「${zhOr(p.title, p.id ?? `第 ${i + 1} 個`)}」`;
    bad(SLUG.test(p.id ?? '') && !ids.has(p.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    ids.add(p.id);
    const country = knownCountry(p.country);
    bad(country, `${at}：國家要是 ISO 3166-1 的兩個大寫字母（例如 JP、TW），「${String(p.country ?? '')}」不認得`);
    if (country && geoIds && !geoIds.has(p.country)) warnings.push(`${at}：地圖上沒有 ${p.country} 的形狀（太小的國家），只會畫圖釘${p.lat == null ? '；請加上 lat、lon' : ''}`);
    bad(TRAVEL_STATUSES.includes(p.status), `${at}：status 只能是 ${TRAVEL_STATUSES.map(s => `"${s}"`).join(' 或 ')}（想去、去過）`);
    bad(both(p.title), `${at}：中文和英文標題都要填`);
    bad(p.city == null || both(p.city), `${at}：城市要中英文都填，或整個拿掉`);
    const hasLat = p.lat != null, hasLon = p.lon != null;
    if (hasLat || hasLon) bad(num(p.lat, 90) && num(p.lon, 180), `${at}：座標要是數字，緯度（lat）在 -90～90、經度（lon）在 -180～180`);
    if (p.city != null) bad(hasLat && hasLon, `${at}：有城市就要有座標（lat、lon），圖釘才知道插在哪`);
    bad(zhFirst(p.story, true), `${at}：故事（story）要有中文（英文可以是 null），或整個是 null`);
    bad(zhFirst(p.reflection, true), `${at}：心得（reflection）要有中文（英文可以是 null），或整個是 null`);
    bad(p.from == null || isDate(p.from), `${at}：開始時間要像 2024 或 2024-05，不知道就空著`);
    bad(p.to == null || isDate(p.to), `${at}：結束時間要像 2024 或 2024-05，不知道就空著`);
    if (isDate(p.from) && isDate(p.to)) bad(inOrder(p), `${at}：開始時間 ${p.from} 晚於結束時間 ${p.to}`);
    if (p.photos !== undefined) validateJourneyImages(p.photos, at, errors, local);
    if (p.refs != null) {
      if (!isObject(p.refs)) errors.push(`${at}：相關（refs）要像 { "projects": [], "posts": [] }`);
      else {
        for (const s of list(p.refs.projects)) bad(projects.has(s), `${at}：相關作品「${s}」不存在`);
        if (postIds) for (const id of list(p.refs.posts)) bad(postIds.has(id), `${at}：相關文章「${id}」不存在`);
      }
    }
    bad(p.sample === undefined || typeof p.sample === 'boolean', `${at}：sample（示意）只能是 true 或 false`);
    for (const key of Object.keys(p)) bad(TRAVEL_KEYS.includes(key), `${at}：不認得的欄位「${key}」`);
  }
  return { errors, warnings };
}
