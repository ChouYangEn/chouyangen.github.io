// 把一個 HTML 作品（檔案，或含 index.html 的資料夾）放進 apps/<slug>/，並在設定檔補一筆。內容保持原樣。
// 用法：node tools/import-app.mjs <page.html | folder> <slug>
// 只做兩種轉換：去掉分享平台外加的執行環境；沒有 doctype 的頁面在最前面補一段開頭。
import { readFileSync, writeFileSync, mkdirSync, cpSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CONFIG = 'data/lab-projects.json';
const [source, slug] = process.argv.slice(2);
if (!source || !/^[a-z0-9-]+$/.test(slug ?? '')) {
  console.error('usage: node tools/import-app.mjs <page.html | folder> <slug>');
  process.exit(2);
}
const dest = join('apps', slug);
const isFolder = statSync(source).isDirectory();
let html = readFileSync(isFolder ? join(source, 'index.html') : source, 'utf8');

if (/^<!doctype html><html><head><!-- frame-runtime -->/.test(html)) {
  html = html.slice(html.indexOf('\n') + 1).replace(/\s*<\/body><\/html>\s*$/, '\n');
}
if (!/^\s*<!doctype/i.test(html)) {
  html = '<!doctype html>\n<html lang="zh-Hant">\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' +
    '<style>body{margin:0}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style>\n' + html;
}
mkdirSync(dest, { recursive: true });
if (isFolder) cpSync(source, dest, { recursive: true });
writeFileSync(join(dest, 'index.html'), html);
console.log(`${dest}/index.html written`);

const config = readFileSync(CONFIG, 'utf8');
if (!JSON.parse(config).projects.some(p => p.slug === slug)) {
  const title = html.match(/<title>([^<]*)/i)?.[1].trim() || slug;
  const both = { zh: title, en: title };
  const entry = { slug, title: both, summary: both, category: 'tool', tags: [], cover: null, type: 'hosted',
    open: 'page', url: `apps/${slug}/`, repo: null, added: new Date().toISOString().slice(0, 10), focus: false };
  // 接在最後一筆後面，不重排整份設定檔。
  const next = config.replace(/\}(\s*\]\s*\}\s*)$/, (_, end) => `},\n    ${JSON.stringify(entry)}${end}`);
  JSON.parse(next);
  writeFileSync(CONFIG, next);
  console.log(`${CONFIG}: added "${slug}", edit its title, summary and category`);
}
