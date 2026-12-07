// Gallery 與網址參數的純邏輯：不碰 DOM，Node 也能測。
const text = v => [v.zh, v.en];

export const defaults = { q: '', category: 'all', tag: '', sort: 'newest' };

export function readState(search) {
  const params = new URLSearchParams(search);
  const state = { ...defaults };
  for (const key of Object.keys(defaults)) if (params.has(key)) state[key] = params.get(key);
  if (!['newest', 'name'].includes(state.sort)) state.sort = defaults.sort;
  return state;
}

/** 把狀態寫回查詢字串，保留其他參數（例如 lang）。 */
export function writeState(state, search = '') {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(defaults)) {
    if (state[key] === value) params.delete(key); else params.set(key, state[key]);
  }
  return params.size ? `?${params}` : '';
}

export function query(projects, state, lang = 'zh') {
  const words = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matched = projects.filter(p => {
    const haystack = [...text(p.title), ...text(p.summary), ...p.tags].join(' ').toLowerCase();
    return words.every(w => haystack.includes(w)) && (!state.tag || p.tags.includes(state.tag));
  });
  const counts = { all: matched.length };
  for (const p of matched) counts[p.category] = (counts[p.category] ?? 0) + 1;
  const items = matched.filter(p => state.category === 'all' || p.category === state.category);
  const byName = (a, b) => a.title[lang].localeCompare(b.title[lang], lang === 'zh' ? 'zh-Hant' : 'en');
  items.sort(state.sort === 'name' ? byName : (a, b) => (b.added ?? '').localeCompare(a.added ?? '') || byName(a, b));
  return { items, counts, shown: items.length, total: projects.length };
}

export function tagsOf(projects) {
  const counts = new Map();
  for (const tag of projects.flatMap(p => p.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

// ---- 作品檢視窗的網址參數（?view=<slug>），也保留其他參數 ----

export const VIEW = 'view';

/** 網址裡要打開的作品代號；沒有或格式不對回傳 null。 */
export function readView(search) {
  const slug = new URLSearchParams(search).get(VIEW);
  return slug && /^[a-z0-9][a-z0-9-]*$/.test(slug) ? slug : null;
}

/** 加上（slug）或拿掉（null）view 參數，其他參數照原本的順序留著。回傳 '?…' 或 ''。 */
export function withView(search, slug) {
  const params = new URLSearchParams(search);
  if (slug) params.set(VIEW, slug); else params.delete(VIEW);
  return params.size ? `?${params}` : '';
}

/** 捲動位置的存放鍵：路徑加查詢字串，但不含 view（檢視窗開著或關著都回到同一個位置）。 */
export function scrollKey(pathname, search) {
  return `scroll:${pathname}${withView(search, null)}`;
}

// ---- 作品頁的兩種心情（網站的作品頁 gallery.html 用） ----

/** 搜尋、分類、標籤都沒有用的時候才是 true（排序不算篩選；版型自己的篩選，例如主題，另外判斷）。 */
export const unfiltered = state => !String(state.q ?? '').trim() && (state.category ?? defaults.category) === defaults.category && !state.tag;

/** 分成兩組並保留原本的順序：hard＝focus 的作品（別人卡住的問題），free＝其他（想做就做）。 */
export function moods(items) {
  const hard = [], free = [];
  for (const p of items) (p.focus ? hard : free).push(p);
  return { hard, free };
}

/**
 * 一段文字的第一句：中文到「。！？」（含後面的右引號），英文到句點、問號、驚嘆號後面接空白再接大寫或數字。
 * 找不到句尾就回傳整段；不是字串回傳 ''。用來從 deep.hardest 拿出「難在哪」的一行，不改寫原文。
 */
export function firstSentence(text) {
  if (typeof text !== 'string') return '';
  const s = text.trim();
  const m = s.match(/^[\s\S]+?(?:[。！？][」』）"”]*|[.!?]["”’)]*(?=\s+["“(]?[A-Z0-9]))/);
  return m ? m[0] : s;
}

/** 卡片「技術」那一段：標籤去掉跟類型或分類代號一樣的（例如小遊戲的 game），最多 n 個，照原本的順序。 */
export function techTags(project, n = 2) {
  const same = new Set([project.type, project.category].filter(Boolean).map(x => String(x).toLowerCase()));
  return (Array.isArray(project.tags) ? project.tags : []).filter(t => !same.has(String(t).toLowerCase())).slice(0, n);
}
