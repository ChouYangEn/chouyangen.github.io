// 靜態檢查：設定檔格式、本地檔案存在、頁面內的相對連結、apps/ 沒有平台執行環境。用法：node tools/check-site.mjs
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { read, validate } from './content.mjs';

const errors = [];
const root = resolve('.');
const data = read('projects');
errors.push(...validate(read('site'), data));
const walk = d => existsSync(d) ? readdirSync(d).flatMap(f => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
}) : [];
const pages = [...walk('apps'), ...walk('lab')].filter(f => f.endsWith('.html'));
for (const f of pages) {
  const html = readFileSync(f, 'utf8');
  // apps/ 是原樣放進來的作品，只擋分享平台外加的執行環境；自己寫的頁面不連過去。
  const leftovers = f.startsWith('apps') ? /<!-- frame-runtime -->/ : /claude\.ai|claudeusercontent|frame-runtime/;
  if (leftovers.test(html)) errors.push(`${f}: platform leftovers`);
  const markup = html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/g, m => m.slice(0, m.indexOf('>') + 1));
  for (const [, url] of markup.matchAll(/\s(?:src|href|poster)="([^"]*)"/g)) {
    if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(url)) continue;
    const path = decodeURIComponent(url.replace(/[?#].*$/, ''));
    let target = path.startsWith('/') ? join(root, path) : resolve(dirname(f), path);
    if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
    if (!existsSync(target)) errors.push(`${f}: broken link ${url}`);
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`ok: ${data.projects.length} projects, ${pages.length} pages`);
