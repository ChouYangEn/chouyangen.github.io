// 設定檔的讀寫、驗證與匯入規則。import-app、check-site、studio 共用這一份。
// 函式的 root 是網站資料夾，預設是目前的資料夾。
import { readFileSync, writeFileSync, existsSync, renameSync, rmSync, statSync } from 'node:fs';
import { join, resolve, dirname, sep } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { randomBytes } from 'node:crypto';

export const FILES = { site: 'data/site.json', projects: 'data/lab-projects.json' };
export const SLUG = /^[a-z0-9][a-z0-9-]*$/;
export const BLOCK_TYPES = ['text', 'projects', 'links', 'image', 'embed'];
export const TYPES = ['hosted', 'external', 'repo', 'game'];
export const OPEN = ['page', 'embed'];
/** 封面、照片能上傳的圖片（不收 svg，因為裡面可以放程式）。 */
export const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'];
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
    if (p.repo) bad(isRemote(p.repo), `${at}：原始碼網址要是 https:// 開頭`);
    if (p.added) bad(/^\d{4}-\d{2}-\d{2}$/.test(p.added), `${at}：加入日期要像 2026-12-03`);
  }

  bad(both(site.intro), '網站文字：自我介紹的中文和英文都要填');
  bad(both(site.about), '網站文字：關於我的中文和英文都要填');
  if (site.github) bad(isRemote(site.github), '網站文字：GitHub 網址要是 https:// 開頭');
  if (site.photo) local(site.photo, '照片');
  for (const [i, j] of list(site.journey).entries()) {
    const at = `經歷第 ${i + 1} 筆`;
    if (!isObject(j)) { errors.push(`${at}：格式壞了`); continue; }
    bad(both(j.title), `${at}：中文和英文標題都要填`);
    bad(j.period == null || both(j.period), `${at}：時間要中英文都填，或兩個都空著`);
    bad(j.text == null || both(j.text), `${at}：內容要中英文都填，或兩個都空著`);
  }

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
