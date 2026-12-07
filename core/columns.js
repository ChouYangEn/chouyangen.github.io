// 專欄（data/columns.json）的純邏輯：把系列和 data/posts.json 的文章接起來、算一篇在系列裡的位置。不碰畫面，node --test 測得到。說明見 core/README.md「專欄」。
import { bilingual } from './posts.js';

export const COLUMNS_FILE = 'data/columns.json';
export const SERIES_STATUSES = ['ongoing', 'done'];

const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/**
 * data/columns.json ＋ 已整理好的文章（core/posts.js buildPosts）→ 網站上看得到的系列：
 * [{ id, title, dek, intro, status, episodes: [post…] }]。單集照 episodes 的順序；找不到的（草稿、打錯）跳過。
 * 標題沒有中文、或一集都沒有的系列不顯示。
 */
export function buildColumns(raw, posts) {
  const list = isObject(raw) && Array.isArray(raw.series) ? raw.series : [];
  const byId = new Map((posts ?? []).map(p => [p.id, p]));
  return list.filter(s => isObject(s) && typeof s.id === 'string').map(s => ({
    id: s.id, title: bilingual(s.title), dek: bilingual(s.dek), intro: bilingual(s.intro),
    status: SERIES_STATUSES.includes(s.status) ? s.status : 'ongoing',
    episodes: (Array.isArray(s.episodes) ? s.episodes : []).map(id => byId.get(id)).filter(Boolean),
  })).filter(s => s.title && s.episodes.length);
}

/** 一篇文章在哪個系列、第幾集：{ series, n（從 1 算）, total, prev, next }（前後集可能是規劃中的）；不在任何系列回傳 null。 */
export function episodeOf(columns, post) {
  for (const series of columns ?? []) {
    const i = series.episodes.findIndex(p => p.id === post?.id);
    if (i >= 0) return { series, n: i + 1, total: series.episodes.length, prev: series.episodes[i - 1] ?? null, next: series.episodes[i + 1] ?? null };
  }
  return null;
}

/** 第幾集的標號：Ep.01。 */
export const epLabel = n => `Ep.${String(n).padStart(2, '0')}`;

/** 讀 data/columns.json 接上 site.posts（loadSite({ posts: true })）；檔案不在或壞了就是空的清單。 */
export async function loadColumns(site) {
  try {
    const response = await fetch(new URL(`../${COLUMNS_FILE}`, import.meta.url));
    return response.ok ? buildColumns(await response.json(), site.posts) : [];
  } catch { return []; }
}
