// 文章（data/posts.json）的純邏輯：整理清單、篩選、挑正文檔。不碰畫面，node --test 測得到。說明見 core/README.md。
export const KINDS = ['article', 'tutorial', 'note'];
export const STATUSES = ['published', 'planned', 'draft'];
export const LANGS = ['zh', 'en'];

const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x) : [];
const filled = s => typeof s === 'string' && s.trim() !== '';

/**
 * 中英兩格，英文可以是 null：英文沒寫就用中文，並在 missing 記下哪一格是借中文的（畫面可以標「中文」）。
 * 兩格都沒有就回傳 null。
 */
export function bilingual(v) {
  if (!isObject(v) || !filled(v.zh)) return null;
  return filled(v.en) ? { zh: v.zh, en: v.en } : { zh: v.zh, en: v.zh, enMissing: true };
}

/**
 * data/posts.json → 網站上看得到的文章（published 與 planned；draft 一律拿掉）。
 * 排序：已發表的新到舊，接著規劃中的（照檔案裡的順序）。每篇補好預設值，畫面不用再判斷 undefined。
 */
export function buildPosts(raw) {
  const list = isObject(raw) && Array.isArray(raw.posts) ? raw.posts : [];
  const posts = [];
  list.forEach((p, order) => {
    if (!isObject(p) || typeof p.id !== 'string' || !KINDS.includes(p.kind) || !['published', 'planned'].includes(p.status)) return;
    const title = bilingual(p.title);
    if (!title) return;
    const published = p.status === 'published';
    posts.push({
      id: p.id, kind: p.kind, status: p.status, planned: !published, order,
      title, summary: bilingual(p.summary),
      date: typeof p.date === 'string' ? p.date : null, updated: typeof p.updated === 'string' ? p.updated : null,
      topics: strings(p.topics), tags: strings(p.tags),
      langs: published ? strings(p.langs).filter(l => LANGS.includes(l)) : [],
      refs: { projects: strings(p.refs?.projects), posts: strings(p.refs?.posts) },
      series: isObject(p.series) && typeof p.series.id === 'string' ? { id: p.series.id, order: Number(p.series.order) || 0 } : null,
      tested: isObject(p.tested) ? { env: typeof p.tested.env === 'string' ? p.tested.env : null, on: typeof p.tested.on === 'string' ? p.tested.on : null } : null,
      source: p.kind === 'note' && isObject(p.source) ? { ...p.source } : null,
      sample: p.sample === true,
    });
  });
  return posts.sort((a, b) => a.planned !== b.planned ? (a.planned ? 1 : -1)
    : a.planned ? a.order - b.order : (b.date ?? '').localeCompare(a.date ?? '') || a.order - b.order);
}

/** 篩選：{ topic, kind, status: 'published'|'planned', year, sample: false（拿掉範例）}；沒給的條件不篩。 */
export function filterPosts(posts, { topic, kind, status, year, sample } = {}) {
  return posts.filter(p => (!topic || p.topics.includes(topic)) && (!kind || p.kind === kind) && (!status || p.status === status) &&
    (!year || (p.date ?? '').startsWith(String(year))) && (sample === undefined || p.sample === sample));
}

/**
 * 要讀哪一個正文檔：目前語言有就用，沒有就退到另一個（fallback: true）。規劃中、或一個語言都沒有就回傳 null。
 * 檔名一律是 posts/<id>.<lang>.md（不寫檔頭）。
 */
export function bodyFile(post, lang) {
  if (!post || post.planned || !post.langs.length) return null;
  const use = post.langs.includes(lang) ? lang : post.langs.includes('zh') ? 'zh' : post.langs[0];
  return { file: `posts/${post.id}.${use}.md`, lang: use, fallback: use !== lang };
}

/** 有文章的年份，新到舊。 */
export const yearsOf = posts => [...new Set(posts.filter(p => p.date).map(p => p.date.slice(0, 4)))].sort().reverse();
