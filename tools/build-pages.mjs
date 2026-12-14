// 根目錄頁面的單一來源：tools/pages/page.template.html（共用的樣板）＋ tools/pages/pages.json（每頁的標題、說明、
// 進入點、modulepreload、預先抓的資料檔、字型、css）→ 根目錄的 *.html。產出必須與 git 裡的頁面逐位元相同。
//
// 用法：
//   node tools/build-pages.mjs            依樣板重寫根目錄的頁面（只寫內容有變的）
//   node tools/build-pages.mjs --check    只比對：樣板產出與實際頁面不一致就印出哪一頁、哪一行，結束代碼 1（check-site 也會跑）
//
// 不在清單裡的根目錄 .html（目前是 index_style.html：自成一頁的主題選單，不用版型）不歸這裡管。
// 新增一頁：在 pages.json 加一筆（file、title、description；entry 預設 layout/<檔名>.js），跑一次本工具。
// 新增一個每頁都要預先抓的資料檔：改 pages.json 的 defaults.data（個別頁有自己的 data 清單的也要加）。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = join(dirname(fileURLToPath(import.meta.url)), 'pages');
export const TEMPLATE = join(HERE, 'page.template.html');
export const MANIFEST = join(HERE, 'pages.json');
export const FONTS = join(HERE, 'fonts.html');
/** 不用網路字型的頁面放這一行（旅行地圖：整頁不對外連線）。 */
export const NO_FONTS = '<!-- No web fonts on this page: it makes no requests outside the site (the map shapes are local too), so the system fonts stand in. -->';

// Windows 的 checkout（core.autocrlf）會是 CRLF：比對時當成 LF
const readText = file => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const trimEnd = s => s.replace(/\n$/, '');

/** 讀樣板與清單：{ template, fonts, pages: [每頁補好預設值] }。 */
export function loadPages({ template = TEMPLATE, manifest = MANIFEST, fonts = FONTS } = {}) {
  const raw = JSON.parse(readText(manifest));
  const d = raw.defaults ?? {};
  const pages = raw.pages.map(p => {
    const entry = p.entry ?? `layout/${p.file.replace(/\.html$/, '')}.js`;
    return { file: p.file, title: p.title, description: p.description, entry,
      modulepreload: (p.modulepreload ?? d.modulepreload ?? ['{{entry}}']).map(m => m === '{{entry}}' ? entry : m),
      data: p.data ?? d.data ?? [], fonts: p.fonts ?? d.fonts ?? 'web', css: p.css ?? d.css ?? [] };
  });
  return { template: readText(template), fonts: trimEnd(readText(fonts)), pages };
}

const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const text = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** 一頁的完整 HTML。 */
export function renderPage(page, { template, fonts }) {
  const fill = {
    description: attr(page.description), title: text(page.title), entry: attr(page.entry),
    modulepreload: page.modulepreload.map(m => `<link rel="modulepreload" href="${attr(m)}">`).join('\n'),
    preload: page.data.map(f => `<link rel="preload" as="fetch" crossorigin href="${attr(f)}">`).join('\n'),
    fonts: page.fonts === 'none' ? NO_FONTS : fonts,
    css: page.css.map(c => `<link rel="stylesheet" href="${attr(c)}">`).join('\n'),
  };
  return template.replace(/\{\{(\w+)\}\}/g, (m, key) => {
    if (!(key in fill)) throw new Error(`樣板裡不認得的 {{${key}}}`);
    return fill[key];
  });
}

/** 比對樣板產出與 root 裡的頁面；回傳錯誤清單（空的＝一致）。每頁只報第一個不同的行。 */
export function checkPages(root = '.', opts = {}) {
  const loaded = loadPages(opts);
  const errors = [];
  for (const page of loaded.pages) {
    const file = join(root, page.file);
    if (!existsSync(file)) { errors.push(`${page.file}: 在 tools/pages/pages.json 裡，但根目錄沒有這個檔；跑 node tools/build-pages.mjs`); continue; }
    const want = renderPage(page, loaded), have = readText(file);
    if (want === have) continue;
    const w = want.split('\n'), h = have.split('\n');
    const i = w.findIndex((line, k) => line !== h[k]);
    const at = i < 0 ? h.length : i;
    errors.push(`${page.file}: 跟樣板（tools/pages/）不一致，第 ${at + 1} 行：樣板「${(w[at] ?? '（檔尾）').slice(0, 120)}」，檔案「${(h[at] ?? '（檔尾）').slice(0, 120)}」。` +
      '改頁面要改 tools/pages/pages.json 或 page.template.html，再跑 node tools/build-pages.mjs');
  }
  return errors;
}

/** 依樣板寫出頁面；回傳實際改寫的檔名。 */
export function buildPages(root = '.', opts = {}) {
  const loaded = loadPages(opts);
  const written = [];
  for (const page of loaded.pages) {
    const file = join(root, page.file), html = renderPage(page, loaded);
    if (existsSync(file) && readText(file) === html) continue;
    writeFileSync(file, html);
    written.push(page.file);
  }
  return written;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv.includes('--check')) {
    const errors = checkPages();
    if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
    console.log(`ok: ${loadPages().pages.length} pages match tools/pages/`);
  } else {
    const written = buildPages();
    console.log(written.length ? `wrote ${written.join(', ')}` : 'ok: nothing to write');
  }
}
