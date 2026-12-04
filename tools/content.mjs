// 設定檔的讀寫、驗證與匯入規則。import-app、check-site、studio 共用這一份。
// 函式的 root 是網站資料夾，預設是目前的資料夾。
import { readFileSync, writeFileSync, existsSync, renameSync, rmSync, statSync } from 'node:fs';
import { join, resolve, dirname, sep } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { DATE, NOW, inOrder } from '../core/journey.js';

export const FILES = { site: 'data/site.json', projects: 'data/lab-projects.json' };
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
  for (const p of data.projects) {
    if (!isObject(p)) { errors.push('作品清單裡有一筆格式壞了'); continue; }
    const at = `作品${name(p)}`;
    bad(SLUG.test(p.slug ?? '') && !reserved(p.slug), `${at}：代號只能用小寫英文、數字和 -`);
    bad(!slugs.has(p.slug), `${at}：代號「${p.slug}」重複了`);
    slugs.add(p.slug);
    bad(both(p.title), `${at}：中文和英文標題都要填`);
    bad(both(p.summary), `${at}：中文和英文簡介都要填`);
    bad(Object.hasOwn(data.categories, p.category ?? ''), `${at}：要選一個分類`);
    bad(Array.isArray(p.tags) && p.tags.every(t => typeof t === 'string' && t.trim()), `${at}：標籤格式不對`);
    bad(TYPES.includes(p.type), `${at}：要選作品類型`);
    bad(OPEN.includes(p.open), `${at}：要選打開方式`);
    local(p.url, `${at}的連結`);
    if (p.cover) local(p.cover, `${at}的封面`);
    if (p.preview != null) validatePreview(p.preview, at, errors, local);
    if (p.repo) bad(isRemote(p.repo), `${at}：原始碼網址要是 https:// 開頭`);
    if (p.added) bad(/^\d{4}-\d{2}-\d{2}$/.test(p.added), `${at}：加入日期要像 2026-12-03`);
  }

  bad(both(site.intro), '網站文字：自我介紹的中文和英文都要填');
  bad(both(site.about), '網站文字：關於我的中文和英文都要填');
  if (site.github) bad(isRemote(site.github), '網站文字：GitHub 網址要是 https:// 開頭');
  if (site.photo) local(site.photo, '照片');
  validateJourney(site, errors, local);

  const pages = new Set();
  for (const page of site.pages) {
    if (!isObject(page)) { errors.push('頁面清單裡有一筆格式壞了'); continue; }
    const at = `頁面「${zh(page.label) ?? page.id}」`;
    bad(SLUG.test(page.id ?? '') && !pages.has(page.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    pages.add(page.id);
    bad(both(page.label), `${at}：中文和英文名稱都要填`);
    bad(typeof page.file === 'string' && /^[a-z0-9-]+\.html(\?id=[a-z0-9-]+)?$/.test(page.file), `${at}：檔名格式不對`);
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
    bad(j.placeholder === undefined || typeof j.placeholder === 'boolean', `${at}：「待補」只能是 true 或 false`);
  }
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
  const markup = html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, m => m.slice(0, m.indexOf('>') + 1)).replace(/<!--[\s\S]*?-->/g, '');
  const broken = [];
  for (const [, a, b] of markup.matchAll(/\s(?:src|href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const url = (a ?? b).trim();
    if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(url)) continue;
    const path = fileOf(url);
    if (path === null) { broken.push(url); continue; }
    let target = path.startsWith('/') ? join(root, path) : resolve(dirname(file), path);
    if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
    if (!existsSync(target)) broken.push(url);
  }
  return [...new Set(broken)];
}
