// tools/content.mjs 的一部分（純搬移，邏輯沒改）：匯入作品（apps/）用的：hostable、newEntry、檔名與路徑安全、頁面裡的壞連結。
// 對外請一律從 tools/content.mjs import；這個檔的切法見 docs/handoff/20261214-architecture-refactor.md。
import { existsSync, statSync } from 'node:fs';
import { join, resolve, dirname, sep } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { fileOf } from './shared.mjs';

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
