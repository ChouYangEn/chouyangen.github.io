// 把一個 HTML 作品（檔案，或含 index.html 的資料夾）放進 apps/<slug>/，並在設定檔補一筆。規則在 content.mjs。
// 用法：node tools/import-app.mjs <page.html | folder> <slug>
import { readFileSync, writeFileSync, mkdirSync, cpSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SLUG, reserved, read, write, hostableBytes, newEntry, brokenLinks } from './content.mjs';

const [source, slug] = process.argv.slice(2);
if (!source || !SLUG.test(slug ?? '') || reserved(slug)) {
  console.error('usage: node tools/import-app.mjs <page.html | folder> <slug>');
  process.exit(2);
}
const dest = join('apps', slug);
const isFolder = statSync(source).isDirectory();
const { bytes, html } = hostableBytes(readFileSync(isFolder ? join(source, 'index.html') : source));
mkdirSync(dest, { recursive: true });
if (isFolder) cpSync(source, dest, { recursive: true });
writeFileSync(join(dest, 'index.html'), bytes);
console.log(`${dest}: written`);
for (const url of brokenLinks(html, join(dest, 'index.html'))) console.warn(`warning: ${url} is not in the folder`);

const data = read('projects');
const entry = newEntry(data, slug, html);
if (entry) {
  data.projects.push(entry);
  write('projects', data);
  console.log(`config: added "${slug}", edit its title, summary and category`);
}
