// 靜態檢查：設定檔格式、最近動態的資料（data/activity.json，有才檢查）、文章、專欄與日誌（data/posts.json、posts/、data/columns.json、data/log.json，有才檢查）、
// 本地檔案存在、頁面內的相對連結、apps/ 沒有平台執行環境。用法：node tools/check-site.mjs
// 錯誤要修好（結束代碼 1）；提醒（例如精選筆記的引文太長）只印出來，不擋。
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { read, validate, validateActivity, validatePosts, validateLog, validateColumns, brokenLinks, FILES } from './content.mjs';
import { allowList } from '../core/activity.js';
import { validateTravel } from './content.mjs';
import { TRAVEL_FILE, GEO_FILE } from '../core/travel.js';
import { checkPages } from './build-pages.mjs';

const errors = [];
const warnings = [];
const data = read('projects');
const site = read('site');
errors.push(...validate(site, data));
if (existsSync(FILES.activity)) {
  let raw = null;
  try { raw = read('activity'); } catch { errors.push(`${FILES.activity}: 格式壞了，重新跑一次 node tools/activity.mjs --local`); }
  if (raw) errors.push(...validateActivity(raw, allowList(site.activity, data.projects).repos).map(e => `${FILES.activity}: ${e}`));
}
let posts = null;
if (existsSync(FILES.posts)) {
  try { posts = read('posts'); } catch { errors.push(`${FILES.posts}: 格式壞了（不是正確的 JSON）`); }
  if (posts) {
    const result = validatePosts(posts, site, data);
    errors.push(...result.errors.map(e => `${FILES.posts}: ${e}`));
    warnings.push(...result.warnings.map(e => `${FILES.posts}: ${e}`));
    // 沒有 .nojekyll 時 GitHub Pages 會先跑 Jekyll，posts/*.md 上線後的樣子就不一定跟本機預覽一樣
    if (Array.isArray(posts.posts) && posts.posts.some(p => p?.status === 'published') && !existsSync('.nojekyll')) {
      errors.push('.nojekyll: 有已發表的文章，根目錄要有 .nojekyll（空檔案），上線的正文才會跟本機一樣');
    }
  }
}
if (existsSync(FILES.columns)) {
  let raw = null;
  try { raw = read('columns'); } catch { errors.push(`${FILES.columns}: 格式壞了（不是正確的 JSON）`); }
  if (raw) errors.push(...validateColumns(raw, posts).map(e => `${FILES.columns}: ${e}`));
}
if (existsSync(FILES.log)) {
  let raw = null;
  try { raw = read('log'); } catch { errors.push(`${FILES.log}: 格式壞了（不是正確的 JSON）`); }
  if (raw) errors.push(...validateLog(raw, site, data, posts).map(e => `${FILES.log}: ${e}`));
}
// 旅行地圖（travel.html）：data/travel.json，有才檢查；國家形狀檔要在，沒有形狀的國家只提醒
if (existsSync(TRAVEL_FILE)) {
  let raw = null, geo = null;
  try { raw = JSON.parse(readFileSync(TRAVEL_FILE, 'utf8')); } catch { errors.push(`${TRAVEL_FILE}: 格式壞了（不是正確的 JSON）`); }
  try { geo = JSON.parse(readFileSync(GEO_FILE, 'utf8')); } catch { errors.push(`${GEO_FILE}: 找不到或格式壞了，用 node tools/travel-geo.mjs 重做`); }
  if (raw) {
    const result = validateTravel(raw, data, posts, '.', geo ? new Set(geo.countries?.map(c => c.id).filter(Boolean)) : null);
    errors.push(...result.errors.map(e => `${TRAVEL_FILE}: ${e}`));
    warnings.push(...result.warnings.map(e => `${TRAVEL_FILE}: ${e}`));
  }
}
const walk = d => existsSync(d) ? readdirSync(d).flatMap(f => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
}) : [];
// the site's own pages sit in the root (their code in layout/), plus the games hub (games/index.html, <base href="../">) and the games
// and playgrounds themselves (games/<name>/, playground/<name>/: their links, e.g. games/shared/promo.js, must resolve); apps/ are hosted projects
const pages = [...readdirSync('.').filter(f => f.endsWith('.html') && statSync(f).isFile()),
  ...walk('games').filter(f => f.endsWith('.html')), ...walk('playground').filter(f => f.endsWith('.html')), ...walk('apps').filter(f => f.endsWith('.html'))];
for (const f of pages) {
  const html = readFileSync(f, 'utf8');
  // apps/ 是原樣放進來的作品，只擋分享平台外加的執行環境；自己寫的頁面不連過去。
  const leftovers = f.startsWith('apps') ? /<!-- frame-runtime -->/ : /claude\.ai|claudeusercontent|frame-runtime/;
  if (leftovers.test(html)) errors.push(`${f}: platform leftovers`);
  for (const url of brokenLinks(html, f)) errors.push(`${f}: broken link ${url}`);
}
// 根目錄的版型頁面要跟 tools/pages/ 的樣板一致（改頁面改樣板，再跑 node tools/build-pages.mjs）
errors.push(...checkPages());
if (warnings.length) console.warn(warnings.map(w => `提醒 ${w}`).join('\n'));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const n = Array.isArray(posts?.posts) ? posts.posts.length : null;
console.log(`ok: ${data.projects.length} projects, ${pages.length} pages${n != null ? `, ${n} posts` : ''}`);
