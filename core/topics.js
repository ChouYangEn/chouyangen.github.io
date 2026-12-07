// 主題（data/site.json 的 topics）的純邏輯：每個主題有哪些作品、文章、日誌，要不要公開。不碰畫面，node --test 測得到。說明見 core/README.md。
import { bilingual } from './posts.js';

export const SHOW = [true, false, 'auto'];
const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/**
 * topics：site.json 的 topics；projects／posts：已整理好的清單（posts 來自 buildPosts）；entries：日誌項目（buildLog().entries，topics 或 category 指到就算）。
 * 回傳照原本順序的主題：
 *   { id, label, intro, line, show, draft（介紹還是草稿）, projects, posts（已發表）, planned（規劃中）, path（學習路線，照順序的文章）, entries（日誌，新到舊）,
 *     latest（最新一條日誌或 null）, count（作品＋已發表文章＋日誌，不算範例）, public }
 * public：show 是 true 就公開、false 就不公開；'auto'（預設）是 count 大於 0 才公開。範例（sample）不算數，免得空主題被範例撐起來。
 */
export function buildTopics(topics, { projects = [], posts = [], entries = [] } = {}) {
  const list = Array.isArray(topics) ? topics : [];
  return list.filter(t => isObject(t) && typeof t.id === 'string' && bilingual(t.label)).map(t => {
    const has = x => Array.isArray(x.topics) && x.topics.includes(t.id);
    const mine = posts.filter(has);
    const published = mine.filter(p => !p.planned);
    const logs = entries.filter(e => has(e) || e.category === t.id);   // 日誌的分類（category）也算是這個主題
    const real = [...projects.filter(has), ...published.filter(p => !p.sample), ...logs.filter(e => !e.sample)];
    const show = SHOW.includes(t.show) ? t.show : 'auto';
    const byId = new Map(posts.map(p => [p.id, p]));
    return {
      id: t.id, label: bilingual(t.label), intro: bilingual(t.intro), line: bilingual(t.line), show, draft: t.draft === true,
      projects: projects.filter(has), posts: published, planned: mine.filter(p => p.planned),
      path: (Array.isArray(t.path) ? t.path : []).map(id => byId.get(id)).filter(Boolean),
      entries: logs, latest: logs[0] ?? null,
      count: real.length,
      public: show === true || (show === 'auto' && real.length > 0),
    };
  });
}
