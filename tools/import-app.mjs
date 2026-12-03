// 把公開分享的 HTML 頁面整理成可自架的 apps/<slug>/index.html。只當文字處理，不執行頁面。
// 用法：node tools/import-app.mjs <raw.html> <slug> [links.json]
//   links.json：{"舊網址": "新網址"}，用來替換頁面裡不想保留的連結。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const [raw, slug, linksFile] = process.argv.slice(2);
if (!raw || !/^[a-z0-9-]+$/.test(slug ?? '')) {
  console.error('usage: node tools/import-app.mjs <raw.html> <slug> [links.json]');
  process.exit(2);
}
let html = readFileSync(raw, 'utf8').replace(/\r\n/g, '\n');

// 1. 第一行是分享平台注入的執行環境；結尾另有一組它補的 </body></html>。
if (html.startsWith('<!doctype html><html><head><!-- frame-runtime -->')) {
  html = html.slice(html.indexOf('\n') + 1).replace(/\s*<\/body><\/html>\s*$/, '\n');
}
// 2. 平台用的 meta、HTML 註解、提到個人的程式註解。
html = html
  .replace(/^<meta name="(?:artifact-[a-z]+|claude:[a-z-]+)"[^>]*>\n/gm, '')
  .replace(/<!--[\s\S]*?-->\n?/g, '')
  .replace(/[ \t]*\/\/[^\n]*(?:擁有者|使用者說)[^\n]*/g, '')
  .replace(/\/\*(?:(?!\*\/)[\s\S])*?(?:擁有者|使用者說|\(user\b|user:)(?:(?!\*\/)[\s\S])*?\*\//g, '');
// 3. 連結替換。
const links = linksFile ? JSON.parse(readFileSync(linksFile, 'utf8')) : {};
for (const [from, to] of Object.entries(links)) html = html.split(from).join(to);
// 4. 沒有自己骨架的頁面補上骨架與平台原本給的基本樣式。
if (!/^\s*<!doctype/i.test(html)) {
  const cut = html.lastIndexOf('</style>') + '</style>'.length;
  html = '<!doctype html>\n<html lang="zh-Hant">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' +
    '<style>body{margin:0}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style>\n' +
    html.slice(0, cut) + '\n</head>\n<body>' + html.slice(cut) + '</body>\n</html>\n';
}
mkdirSync(`apps/${slug}`, { recursive: true });
writeFileSync(`apps/${slug}/index.html`, html);
console.log(`apps/${slug}/index.html`, html.length);
