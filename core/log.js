// 日誌的純邏輯：把手寫紀錄（data/log.json）、GitHub 自動項目（site.activity.items）和每週一句話合成一條時間線，按 ISO 週分組。
// 不碰畫面，node --test 測得到。說明見 core/README.md。
import { isoWeek, weekRange, daysBetween, DAY } from './activity.js';
import { bilingual } from './posts.js';

const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x) : [];
const isDay = v => typeof v === 'string' && DAY.test(v);

/** 手寫紀錄 → 整理好的項目（日期格式不對、沒有中文的略過）。 */
export function ownerEntries(raw) {
  const list = isObject(raw) && Array.isArray(raw.entries) ? raw.entries : [];
  return list.flatMap((e, order) => {
    const text = isObject(e) && isDay(e.date) ? bilingual(e.text) : null;
    if (!text) return [];
    return [{ date: e.date, source: 'owner', text, topics: strings(e.topics), category: typeof e.category === 'string' && e.category ? e.category : null,
      refs: { projects: strings(e.refs?.projects), posts: strings(e.refs?.posts) }, url: null, pin: e.pin === true, sample: e.sample === true, approx: e.approx === true, order }];
  });
}

/** 同一天：手寫的在自動的前面；手寫的照檔案順序。 */
const byDate = (a, b) => b.date.localeCompare(a.date) || (a.source === b.source ? (a.order ?? 0) - (b.order ?? 0) : a.source === 'owner' ? -1 : 1);

/**
 * 合成時間線。
 * - raw：data/log.json；activity：site.activity（要它的 items、today、week()）；weeks：site.json 的 activity.weeks（手寫的每週一句話）。
 * - topicsOf(project)：GitHub 項目屬於哪些主題（看作品的 topics）。
 * - categories：日誌的分類（site.json 的 logCategories，主題代號的清單）。手寫的照自己的 category（不在清單裡就當沒分類）；
 *   GitHub 項目用作品的主題裡第一個是分類的。
 * 回傳 { entries, weeks, latest(n) }：
 *   entries：全部項目，新到舊；{ date, source: 'owner'|'github', text {zh,en}, topics, category（分類代號或 null）, refs, url, pin, sample, project? }
 *   weeks：[{ week, from, to, note {zh,en}|null, numbers { commits, releases }|null, entries }]，新的週在前；只有有東西的週。
 *   latest(n)：首頁用的最新 n 條：手寫的優先（釘選的最前面），不夠再補自動項目。
 */
export function buildLog({ raw = null, activity = null, weeks: notes = [], topicsOf = () => [], categories = [] } = {}) {
  const known = new Set(strings(categories));
  const owner = ownerEntries(raw).map(e => ({ ...e, category: known.has(e.category) ? e.category : null }));
  const github = (activity?.items ?? []).map((i, order) => ({ date: i.date, source: 'github', text: i.text, topics: i.project ? topicsOf(i.project) : [],
    category: (i.project ? topicsOf(i.project) : []).find(id => known.has(id)) ?? null,
    refs: { projects: i.project ? [i.project.slug] : [], posts: [] }, url: i.url ?? null, pin: false, sample: false, approx: false, project: i.project ?? null, order,
    type: i.type ?? null, count: i.count ?? null, name: i.name ?? null, repo: i.repo ?? null }));
  const entries = [...owner, ...github].sort(byDate);

  const today = activity?.today ?? null;
  const thisWeek = today ? isoWeek(today) : null;
  const groups = new Map();
  const group = week => {
    if (!groups.has(week)) {
      const range = weekRange(week);
      if (!range) return null;
      groups.set(week, { week, ...range, note: null, numbers: null, entries: [] });
    }
    return groups.get(week);
  };
  for (const e of entries) group(isoWeek(e.date))?.entries.push(e);
  for (const w of Array.isArray(notes) ? notes : []) {
    const text = isObject(w) ? bilingual(w.text) : null;
    const g = text && group(w.week);
    if (g) g.note = text;
  }
  if (activity && thisWeek) {
    for (const g of groups.values()) {
      const n = Math.round(daysBetween(g.from, weekRange(thisWeek).from) / 7);
      const sum = n >= 0 ? activity.week(n) : null;
      if (sum?.auto) g.numbers = { commits: sum.commits, releases: sum.releases };
    }
  }
  const sorted = [...groups.values()].sort((a, b) => b.from.localeCompare(a.from));
  return {
    entries, weeks: sorted,
    latest(n = 3) {
      const mine = owner.slice().sort((a, b) => (b.pin - a.pin) || byDate(a, b));
      return [...mine, ...github].slice(0, n);
    },
  };
}

/**
 * 日誌的分類（site.json 的 logCategories：照順序的主題代號）→ [{ id, label {zh,en}, n }]。名稱用那個主題的 label，
 * 所以分類跟主題是同一組字；找不到主題的代號略過，重複的只留第一個。n 是 entries 裡這個分類有幾條（範例也算，因為畫面上看得到）。
 */
export function buildCategories(ids, topics = [], entries = []) {
  const byId = new Map((Array.isArray(topics) ? topics : []).filter(t => isObject(t) && typeof t.id === 'string').map(t => [t.id, t]));
  const seen = new Set();
  return strings(ids).filter(id => byId.has(id) && !seen.has(id) && seen.add(id)).flatMap(id => {
    const label = bilingual(byId.get(id).label);
    return label ? [{ id, label, n: entries.filter(e => e.category === id).length }] : [];
  });
}

/** 日誌頁一頁幾條。 */
export const PAGE_SIZE = 12;

/**
 * 把（已篩選好的）週分頁：一頁最多 size 條日誌，週的順序不變。一週跨兩頁時，後面那頁的那一週 continued 是 true、不再重複每週一句。
 * 只有每週一句、沒有日誌的週算一條，免得那一句不見。page 從 1 開始，不是數字或超出範圍就拉回最近的一頁。
 * 回傳 { page, pages, total（日誌條數，不算只有一句的週）, weeks: [{ ...week, entries（這一頁的）, continued }] }。
 */
export function pageWeeks(weeks = [], page = 1, size = PAGE_SIZE) {
  const per = Number.isSafeInteger(size) && size > 0 ? size : PAGE_SIZE;
  const rows = (Array.isArray(weeks) ? weeks : []).flatMap(w => {
    const list = Array.isArray(w?.entries) ? w.entries : [];
    return list.length ? list.map((e, i) => ({ w, e, i })) : [{ w, e: null, i: 0 }];
  });
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const n = Number.parseInt(page, 10);
  const at = Math.min(pages, Math.max(1, Number.isFinite(n) ? n : 1));
  const out = [];
  for (const { w, e, i } of rows.slice((at - 1) * per, at * per)) {
    let g = out[out.length - 1];
    if (g?.week !== w.week) out.push(g = { ...w, entries: [], continued: i > 0, note: i > 0 ? null : w.note });
    if (e) g.entries.push(e);
  }
  return { page: at, pages, total: rows.filter(r => r.e).length, weeks: out };
}

/**
 * 日誌頁的摺疊：把（已篩選好的）週改成「年 → 月」兩層，新的在前。項目照自己的日期歸月（一週跨兩個月會拆開）；
 * 每週一句放在那一週最後一天的那個月。GitHub 的 commit 項目在一個月裡每個 repo 併成一條（「本月 N 個 commit」，連到那個 repo 的 commits），
 * release 照留；手寫的排在自動的前面，免得被自動項目淹掉。回傳 [{ year, n, months: [{ month: 'YYYY-MM', n, notes: [{zh,en}], entries }] }]，n 是日誌條數。
 */
export function foldMonths(weeks = []) {
  const months = new Map();
  const month = key => months.get(key) ?? months.set(key, { month: key, n: 0, notes: [], entries: [] }).get(key);
  for (const w of Array.isArray(weeks) ? weeks : []) {
    if (w?.note && isDay(w.to)) month(w.to.slice(0, 7)).notes.push(w.note);
    for (const e of Array.isArray(w?.entries) ? w.entries : []) if (isDay(e?.date)) month(e.date.slice(0, 7)).entries.push(e);
  }
  const years = new Map();
  for (const m of [...months.values()].sort((a, b) => b.month.localeCompare(a.month))) {
    m.entries = collapseCommits(m.entries, m.month).sort(ownerFirst);
    m.n = m.entries.length;
    const y = m.month.slice(0, 4);
    const g = years.get(y) ?? years.set(y, { year: y, n: 0, months: [] }).get(y);
    g.months.push(m);
    g.n += m.n;
  }
  return [...years.values()];
}

const ownerFirst = (a, b) => (a.source === b.source ? 0 : a.source === 'owner' ? -1 : 1) || byDate(a, b);

/** 一個月裡同一個 repo 的 commit 項目併成一條；只有一條的照原樣。 */
export function collapseCommits(entries = [], month = '') {
  const byRepo = new Map(), out = [];
  for (const e of entries) {
    if (e.source === 'github' && e.type === 'commits' && e.repo) (byRepo.get(e.repo) ?? byRepo.set(e.repo, []).get(e.repo)).push(e);
    else out.push(e);
  }
  for (const [repo, list] of byRepo) {
    if (list.length === 1) { out.push(list[0]); continue; }
    const latest = list.slice().sort(byDate)[0];
    const n = list.reduce((s, e) => s + (Number(e.count) || 0), 0);
    const name = latest.name ?? { zh: repo.split('/')[1], en: repo.split('/')[1] };
    out.push({ ...latest, count: n, days: list.length, collapsed: true,
      text: { zh: `${name.zh} · 本月 ${n} 個 commit（${list.length} 天）`, en: `${name.en} · ${n} commit${n === 1 ? '' : 's'} this month (${list.length} days)` },
      url: `https://github.com/${repo}/commits` });
  }
  return out;
}
