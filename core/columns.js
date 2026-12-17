// 專欄（data/columns.json）的純邏輯：把系列和 data/posts.json 的文章接起來、算一篇在系列裡的位置。不碰畫面，node --test 測得到。說明見 core/README.md「專欄」。
import { bilingual, isPublicPost, isReviewed } from './posts.js';
export { episodeOrder, withSeriesOrder } from './posts.js';

export const COLUMNS_FILE = 'data/columns.json';
export const SERIES_STATUSES = ['ongoing', 'done'];

const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/**
 * data/columns.json ＋ 已整理好的文章（core/posts.js buildPosts）→ 網站上看得到的系列：
 * [{ id, title, dek, intro, status, reviewed, episodes: [post…] }]。單集照 episodes 的順序；找不到的（草稿、打錯）跳過。
 * 標題沒有中文、或一集都沒有的系列不顯示。reviewed：系列層的選填欄位，只有寫 false 才是「還沒審」，沒寫就是已審（預設值只在 core/posts.js 的 REVIEWED_DEFAULT）。
 */
export function buildColumns(raw, posts) {
  const list = isObject(raw) && Array.isArray(raw.series) ? raw.series : [];
  const byId = new Map((posts ?? []).map(p => [p.id, p]));
  return list.filter(s => isObject(s) && typeof s.id === 'string').map(s => ({
    id: s.id, title: bilingual(s.title), dek: bilingual(s.dek), intro: bilingual(s.intro),
    status: SERIES_STATUSES.includes(s.status) ? s.status : 'ongoing', reviewed: isReviewed(s, 'series'),   // 沒寫＝已審（core/posts.js REVIEWED_DEFAULT）
    place: s.place === 'writing' ? 'writing' : 'column',   // column＝某個專案的詳細解說（column.html）；writing＝教學、反思的系列（writing.html）
    episodes: (Array.isArray(s.episodes) ? s.episodes : []).map(id => byId.get(id)).filter(Boolean),
  })).filter(s => s.title && s.episodes.length);
}

/** 這個系列放在專欄頁（column.html）嗎；place: writing 的系列在寫作頁以系列呈現。 */
export const isColumnSeries = series => series.place !== 'writing';
/** 系列的去處：專欄頁展開它，或寫作頁「依系列」的那一段。 */
export const seriesHref = series => isColumnSeries(series) ? `column.html?open=${encodeURIComponent(series.id)}#${encodeURIComponent(series.id)}` : `writing.html?sort=series#series-${encodeURIComponent(series.id)}`;
/** 一般訪客看不看得到這個系列：系列審過（buildColumns 已用 isReviewed 算好 reviewed），而且至少有一集是公開的（core/posts.js isPublicPost）。 */
export const isPublicSeries = series => series.reviewed !== false && series.episodes.some(isPublicPost);

/** 依身分過濾系列（跟 postsFor 同一套規則）：developer 全部照舊；visitor 只留公開的系列，單集也只留公開的。 */
export const columnsFor = (columns, viewer) => viewer === 'developer' ? columns
  : columns.filter(isPublicSeries).map(s => ({ ...s, episodes: s.episodes.filter(isPublicPost) }));

/**
 * 「存在、但 visitor 還看不到」的專欄系列代號（2026-12-15）：專欄頁（column.html）上沒有這個系列，但它不是打錯字——作者還在審。
 * raw 是 data/columns.json，posts 是**沒有依身分過濾**的整份文章（core/site.js 過濾前留的）。只算放在專欄頁的系列（place 不是 writing）；
 * 條件：系列至少有一集是已經寫出來的真文章（不是範例、不是規劃中），而且 visitor 看不到它（isPublicSeries 不成立：系列本身標未審，或沒有任何公開集數）。
 * 一集都沒有、或只有範例／規劃中的系列算不存在。developer 看得到全部，所以永遠是空的。回傳代號清單，**不回傳標題或集數**。
 */
export function pendingSeriesIds(raw, posts, viewer) {
  if (viewer === 'developer') return [];
  return buildColumns(raw, posts).filter(s => isColumnSeries(s) && !isPublicSeries(s) && s.episodes.some(p => !p.sample && !p.planned)).map(s => s.id);
}

/**
 * 專欄頁網址裡的兩份系列清單（都是逗號分隔的代號）：
 * - ?open=a,b：「只看這幾個系列」的連結（專注模式）。給文章頁的系列列、專案頁、履歷等外部連結用，頁面自己不會寫它。
 * - ?expand=a,b：一般目錄（全部系列）裡讀者點開了哪幾個；頁面點開、收起時寫回去，重整或分享還是同樣的目錄、同樣幾個打開。
 */
export const FOCUS_PARAM = 'open';
export const EXPAND_PARAM = 'expand';

/** 查詢字串裡某一份系列清單（照寫的順序、去重複、去空白；不認得的代號由呼叫的人自己濾掉）。 */
export const readIds = (search, key) => [...new Set((new URLSearchParams(search).get(key) ?? '').split(',').map(x => x.trim()).filter(Boolean))];
/** 專注模式要看的系列：網址的 ?open=a,b。 */
export const readOpen = search => readIds(search, FOCUS_PARAM);
/** 把一份系列清單寫回查詢字串（保留其他參數，例如 lang、theme）；清單是空的就拿掉那個參數。回傳不含「?」的字串。 */
export function withIds(search, key, ids) {
  const q = new URLSearchParams(search);
  if (ids.length) q.set(key, ids.join(',')); else q.delete(key);
  return q.toString().replace(/%2C/gi, ',');
}
export const withOpen = (search, ids) => withIds(search, FOCUS_PARAM, ids);
/** 一般目錄的網址：拿掉 open，展開的系列寫進 expand（空的就拿掉）。 */
export const withExpand = (search, ids) => withIds(withIds(search, FOCUS_PARAM, []), EXPAND_PARAM, ids);
/** 「← 全部系列」的連結：同一頁、不帶 open 也不帶 expand，其他參數（lang、theme）照留。 */
export function allSeriesHref(search, file = 'column.html') {
  const q = withExpand(search, []);
  return q ? `${file}?${q}` : file;
}

/**
 * 專欄頁這一次載入是哪一種畫面（只在載入時決定一次，之後點開、收起都不會換）：
 * - focus：網址的 ?open= 至少有一個代號是 ids（這位讀者看得到的系列）裡的 → 只畫那幾個系列，全部展開。
 * - pending：沒有可以 focus 的，但 ?open=（或 #錨點）指到的系列存在、只是還沒審（pendingIds，見 pendingSeriesIds）→ 畫「這個系列還在審核中」。
 *   回傳多一個 pending（那些代號，照寫的順序）；不帶標題。pendingIds 沒給就沒有這一種（舊呼叫照舊）。
 * - menu：其他情況 → 全部系列的目錄，展開的是 ?expand= 裡認得的。missing：?open= 有寫、但一個都對不到（找不到），畫面要講一聲。
 * 兩種都認 #<id> 錨點：那個系列加進要看的清單、並捲過去（scrollTo）。
 */
/**
 * 審核中的系列可以在 data/columns.json 寫 standIn：另一個系列的代號。visitor 點到審核中的系列時，改看這個已公開的相關系列（頁首加一句說明），
 * 而不是「審核中」頁；例如履歷上留著的連結。回傳 { 審核中代號: 替代代號 }，只收 standIn 指到存在系列的；developer 是空的。
 */
export function standInsFor(raw, pendingIds) {
  const waiting = new Set(pendingIds ?? []);
  const out = {};
  for (const s of raw?.series ?? []) if (waiting.has(s?.id) && typeof s.standIn === 'string' && s.standIn) out[s.id] = s.standIn;
  return out;
}

export function columnView(search, hash, ids, pendingIds = [], standIns = {}) {
  const known = new Set(ids);
  let anchor = '';
  try { anchor = decodeURIComponent(String(hash ?? '').replace(/^#/, '')); } catch { /* 壞掉的錨點就當沒有 */ }
  const scrollTo = known.has(anchor) ? anchor : null;
  const withAnchor = list => scrollTo && !list.includes(scrollTo) ? [...list, scrollTo] : list;
  const asked = readOpen(search);
  const focus = asked.filter(id => known.has(id));
  if (focus.length) return { mode: 'focus', open: withAnchor(focus), scrollTo, missing: false };
  const waiting = new Set(pendingIds);
  const pending = [...new Set([...asked, anchor])].filter(id => id && waiting.has(id) && !known.has(id));
  const stand = [...new Set(pending.map(id => standIns[id]).filter(id => known.has(id)))];
  if (pending.length && stand.length === pending.length) return { mode: 'focus', open: stand, scrollTo: null, missing: false, standingIn: pending };
  if (pending.length) return { mode: 'pending', open: [], scrollTo: null, missing: false, pending };
  return { mode: 'menu', open: withAnchor(readIds(search, EXPAND_PARAM).filter(id => known.has(id))), scrollTo, missing: asked.length > 0 };
}

/** 一個系列讀了幾集：{ read, total }，只算已刊出（不是規劃中）的單集；visited 是讀過的文章代號（layout/chapters.js 的已讀紀錄）。 */
export function readProgress(series, visited) {
  const out = series.episodes.filter(p => !p.planned);
  const seen = new Set(visited ?? []);
  return { read: out.filter(p => seen.has(p.id)).length, total: out.length };
}

/** 一篇文章在哪個系列、第幾集：{ series, n（從 1 算）, total, planned（這個系列還在規劃中的集數）, prev, next }（前後集可能是規劃中的）；不在任何系列回傳 null。 */
export function episodeOf(columns, post) {
  for (const series of columns ?? []) {
    const i = series.episodes.findIndex(p => p.id === post?.id);
    if (i >= 0) return { series, n: i + 1, total: series.episodes.length, planned: series.episodes.filter(p => p.planned).length, prev: series.episodes[i - 1] ?? null, next: series.episodes[i + 1] ?? null };
  }
  return null;
}

/** 第幾集的標號：Ep.01。 */
export const epLabel = n => `Ep.${String(n).padStart(2, '0')}`;

/** 讀 data/columns.json 接上 site.posts（loadSite({ posts: true })），再依 site.viewer 過濾（columnsFor）；檔案不在或壞了就是空的清單。 */
export async function loadColumns(site) {
  try {
    const response = await fetch(new URL(`../${COLUMNS_FILE}`, import.meta.url));
    return response.ok ? columnsFor(buildColumns(await response.json(), site.posts), site.viewer) : [];
  } catch { return []; }
}
