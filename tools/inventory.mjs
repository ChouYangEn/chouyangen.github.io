// 文章盤點（唯讀）：讀 data/posts.json、data/columns.json、posts/*.md，輸出每篇的字數、圖數、語言、審核狀態與彙總。
// 不寫入任何內容檔；只在給了 --out 時寫那一個輸出檔。
//
// 用法：
//   node tools/inventory.mjs                     盤點 JSON 印到 stdout
//   node tools/inventory.mjs --out <path>        盤點 JSON 寫到 <path>
//   node tools/inventory.mjs --review-list       把 ReviewList.md 的格式印到 stdout（不覆寫 ReviewList.md）
//   node tools/inventory.mjs --list final        列出某一種審核狀態的文章（final＝待終審、unreviewed＝未審、reviewed＝已審、all＝全部），
//                                                每行一篇、欄位用 Tab 隔開：hash、代號、標題、正文檔路徑（逗號隔開，相對於網站資料夾）。規劃中沒有正文的不列。
//   node tools/inventory.mjs --root <dir>        換一個網站資料夾（預設是目前的資料夾）
//
// JSON 的形狀沿用「官網文章盤點（審稿用）」artifact 的 <script id="data">（secs／singles／top／noen／noimg／long／stats，
// 每篇的欄位 id、hash、title、date、updated、status、kind、langs、zc、ec、imgs、adr、hasen、sumlen、order、series、url），
// 另外加上 reviewed、sample、place（系列）與 summary（彙總）。欄位說明見 docs/handoff/20261214-architecture-refactor.md。
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isReviewed, reviewState, REVIEW_STATES, REVIEW_LABELS, episodeOrder } from '../core/posts.js';
import { textLength } from '../core/markdown.js';

export const SITE_URL = 'https://chouyangen.github.io/';
/** summary（中文）超過這麼多字列進 long。 */
export const SUMMARY_LIMIT = 120;

const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const readJson = (root, rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const readBody = (root, id, lang) => {
  const file = join(root, 'posts', `${id}.${lang}.md`);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
};
/** 算字數前拿掉圖片整段與連結網址（[文字](網址) 只留文字），免得檔名、網址被算成字。 */
export const prose = text => (text ?? '').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
/** Markdown 圖片 ![alt](src) 的個數。 */
export const imageCount = text => (text?.match(/!\[[^\]]*\]\([^)]*\)/g) ?? []).length;

/**
 * 一篇的盤點列。字數用網站自己的規則（core/markdown.js textLength：中日韓字一字算一，英文一個詞算一；圖片與連結網址不算），
 * zc 是 <id>.zh.md、ec 是 <id>.en.md；只算 langs 有列、檔案也在的語言。imgs 是兩個語言的圖片合計。
 */
export function postRow(p, { root = '.', where = new Map(), siteUrl = SITE_URL } = {}) {
  const langs = Array.isArray(p.langs) ? p.langs.filter(l => l === 'zh' || l === 'en') : [];
  const published = p.status === 'published';
  const zh = published && langs.includes('zh') ? readBody(root, p.id, 'zh') : null;
  const en = published && langs.includes('en') ? readBody(root, p.id, 'en') : null;
  const at = where.get(p.id);
  const seriesId = typeof p.series?.id === 'string' ? p.series.id : null;
  // 集數以 columns.json 的 episodes 為準（任務 A）；文章自己寫了 order 就照寫的（寫錯 check-site 會擋）
  const order = seriesId ? (Number.isSafeInteger(p.series.order) ? p.series.order : at?.id === seriesId ? at.order : null) : null;
  const summary = typeof p.summary?.zh === 'string' ? p.summary.zh : '';
  return {
    id: p.id, hash: p.hash ?? null, title: p.title?.zh ?? p.title?.en ?? p.id,
    date: p.date ?? '', updated: p.updated ?? '', status: p.status ?? null, kind: p.kind ?? null,
    langs: published ? langs.join('/') : '',
    zc: zh ? textLength(prose(zh)) : 0, ec: en ? textLength(prose(en)) : 0, imgs: imageCount(zh) + imageCount(en),
    adr: isObject(p.adr), hasen: Boolean(en), sumlen: [...summary].length,
    order, series: seriesId,
    reviewed: isReviewed(p, 'post'), review: reviewState(p), sample: p.sample === true,
    path: ['zh', 'en'].filter(l => langs.includes(l) && existsSync(join(root, 'posts', `${p.id}.${l}.md`))).map(l => `posts/${p.id}.${l}.md`),
    url: p.hash ? `${siteUrl}post.html?id=${p.hash}` : `${siteUrl}post.html?id=${encodeURIComponent(p.id)}`,
  };
}

/** 盤點整個網站。回傳一個可以 JSON.stringify 的物件；同樣的輸入一定得到同樣的輸出（沒有時間戳）。 */
export function inventory({ root = '.', siteUrl = SITE_URL } = {}) {
  const postsRaw = readJson(root, 'data/posts.json');
  const columnsRaw = existsSync(join(root, 'data/columns.json')) ? readJson(root, 'data/columns.json') : { series: [] };
  const where = episodeOrder(columnsRaw);
  const raw = (Array.isArray(postsRaw?.posts) ? postsRaw.posts : []).filter(p => isObject(p) && typeof p.id === 'string');
  const rows = new Map(raw.map(p => [p.id, postRow(p, { root, where, siteUrl })]));
  const inSeries = new Set();
  const secs = (Array.isArray(columnsRaw?.series) ? columnsRaw.series : []).filter(s => isObject(s) && typeof s.id === 'string').map(s => {
    const eps = (Array.isArray(s.episodes) ? s.episodes : []).filter(id => rows.has(id) && !inSeries.has(id));
    eps.forEach(id => inSeries.add(id));
    return {
      id: s.id, title: s.title?.zh ?? s.id, status: s.status ?? null, place: s.place === 'writing' ? 'writing' : 'column',
      reviewed: isReviewed(s, 'series'), intro: s.intro?.zh ?? '',
      url: s.place === 'writing' ? `${siteUrl}writing.html?sort=series#series-${s.id}` : `${siteUrl}column.html#${s.id}`,
      eps: eps.map(id => rows.get(id)),
      // 列在 episodes、但 posts.json 找不到的代號（check-site 會擋；盤點照實列出）
      extra: (Array.isArray(s.episodes) ? s.episodes : []).filter(id => !rows.has(id)),
    };
  });
  const all = [...rows.values()];
  const singles = all.filter(r => !inSeries.has(r.id));
  const published = all.filter(r => r.status === 'published');
  const byDay = new Map();
  for (const r of published) if (r.date) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r.id]);
  // 同一天發佈兩篇以上的日期，照日期排；busiest 是篇數最多的那天（同數取較早的）
  const top = [...byDay].filter(([, ids]) => ids.length > 1).sort(([a], [b]) => a.localeCompare(b));
  const busiest = [...byDay].sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b))[0] ?? null;
  const noen = all.filter(r => !r.hasen).map(r => r.id);
  const noimg = all.filter(r => r.imgs === 0).map(r => r.id);
  const long = all.filter(r => r.sumlen > SUMMARY_LIMIT).map(r => [r.id, r.sumlen]);
  return {
    secs, singles, top, noen, noimg, long,
    stats: { series: secs.length, total: all.length, pub: published.length, plan: all.filter(r => r.status === 'planned').length,
      both: all.filter(r => r.zc > 0 && r.hasen).length, noimg: noimg.length,
      reviewed: all.filter(r => r.reviewed).length, public: all.filter(r => r.reviewed && !r.sample).length },
    summary: { busiestDate: busiest ? { date: busiest[0], count: busiest[1].length } : null, summaryLimit: SUMMARY_LIMIT },
  };
}

const line = r => `\`${r.hash}\` · ${r.title} · \`${r.id}\``;
const MARK = { unreviewed: ' ', final: '~', reviewed: 'x' };
const check = r => `- [${MARK[r.review]}] ${line(r)}`;

/**
 * 依盤點產生 ReviewList.md 的格式（[x]＝reviewed: true 已審、[~]＝"final" 待終審、[ ]＝沒寫 未審）。只產生能從資料算出的部分：
 * 開頭說明、單篇、每個系列（照 columns.json 的順序）、規劃中。手寫的段落（例如「等候專案」、每篇後面的「審過 日期」備註）
 * 資料裡沒有，不會出現；要改成產生檔前先把那些資訊搬進資料（見交接筆記）。
 */
export function reviewList(inv) {
  const planned = r => r.status === 'planned';
  const out = ['# 人工審核清單（給人，不顯示在網頁上）', '',
    '逐篇確認：內容正確、是你的口吻、是你的理解。**`[x]` = 你親自讀過並認可（已審）**；`[~]` = 初審過、還在做最後確認（待終審）；`[ ]` = 還沒審（可能是 AI 寫的初稿）。',
    '找文章用 hash（文章頁資訊列的 `#abc1234`，或 `data/posts.json` 的 `hash`）。改了內容要重審就取消打勾。',
    '這份清單由 `node tools/inventory.mjs --review-list` 從 data/posts.json、data/columns.json 產生；`[x]`＝`"reviewed": true`、`[~]`＝`"reviewed": "final"`。', '',
    '規劃中（planned）的文章只有標題、沒有正文，不用審，列在最後。', '', '## 單篇', '',
    ...inv.singles.filter(r => !planned(r)).map(check)];
  for (const s of inv.secs) {
    const eps = s.eps.filter(r => !planned(r));
    if (!eps.length) continue;
    out.push('', `## 專欄：${s.title}（\`${s.id}\`）`, '', ...eps.map(check));
  }
  const later = [...inv.singles, ...inv.secs.flatMap(s => s.eps)].filter(planned);
  if (later.length) out.push('', '## 規劃中（不用審）', '', ...later.map(r => `- ${line(r)}`));
  return out.join('\n') + '\n';
}

/**
 * 依審核狀態列文章（--list）：每篇一行、Tab 隔開 hash、代號、標題、正文檔路徑（逗號隔開）。
 * state 是 REVIEW_STATES 其中之一或 'all'；規劃中（沒有正文）不列。順序照盤點：先單篇、再依專欄系列的順序。
 */
export function listPosts(inv, state) {
  if (state !== 'all' && !REVIEW_STATES.includes(state)) throw new Error(`--list 只收 ${[...REVIEW_STATES, 'all'].join('、')}（${REVIEW_STATES.map(s => `${s}＝${REVIEW_LABELS[s]}`).join('、')}），不是「${state}」。`);
  return [...inv.singles, ...inv.secs.flatMap(s => s.eps)]
    .filter(r => r.status !== 'planned' && (state === 'all' || r.review === state))
    .map(r => [r.hash ?? '-', r.id, r.title, r.path.join(',') || '-'].join('\t'));
}

/** --out 不能指到內容檔（這個工具是唯讀的）：data/、posts/、assets/ 底下，或站長手寫的清單。 */
export function protectedOut(out, root = '.') {
  const rel = resolve(out).slice(resolve(root).length + 1).split(/[\\/]/);
  if (!resolve(out).startsWith(resolve(root))) return false;
  return ['data', 'posts', 'assets'].includes(rel[0]) || (rel.length === 1 && ['ReviewList.md', 'HumanTestList.md', 'VerifyList.json', 'README.md'].includes(rel[0]));
}

function main(argv) {
  const arg = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const root = resolve(arg('--root') ?? '.');
  const inv = inventory({ root });
  if (argv.includes('--list')) {
    const state = arg('--list');
    try {
      const rows = listPosts(inv, state ?? '');
      if (rows.length) process.stdout.write(rows.join('\n') + '\n');
      console.error(`${state}：${rows.length} 篇（欄位：hash、代號、標題、正文檔）`);
    } catch (e) { console.error(e.message); process.exitCode = 1; }
    return;
  }
  if (argv.includes('--review-list')) return process.stdout.write(reviewList(inv));
  const json = JSON.stringify(inv, null, 2) + '\n';
  const out = arg('--out');
  if (out && protectedOut(out, root)) { console.error(`不寫 ${out}：那是內容檔，盤點工具只讀不寫。換一個路徑（例如暫存資料夾）。`); process.exitCode = 1; return; }
  if (out) { writeFileSync(out, json); console.error(`寫到 ${out}：${inv.stats.total} 篇、${inv.stats.series} 個系列`); }
  else process.stdout.write(json);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));
