// 靜態檢查：設定檔格式、本地檔案存在、頁面內的相對連結、apps/ 沒有平台執行環境。用法：node tools/check-site.mjs
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { read, validate, brokenLinks } from './content.mjs';

const errors = [];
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
  for (const url of brokenLinks(html, f)) errors.push(`${f}: broken link ${url}`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`ok: ${data.projects.length} projects, ${pages.length} pages`);
