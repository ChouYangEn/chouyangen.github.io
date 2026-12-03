// Gallery 的純邏輯：不碰 DOM，Node 也能測。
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
