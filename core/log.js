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
    return [{ date: e.date, source: 'owner', text, topics: strings(e.topics),
      refs: { projects: strings(e.refs?.projects), posts: strings(e.refs?.posts) }, url: null, pin: e.pin === true, sample: e.sample === true, order }];
  });
}

/** 同一天：手寫的在自動的前面；手寫的照檔案順序。 */
const byDate = (a, b) => b.date.localeCompare(a.date) || (a.source === b.source ? (a.order ?? 0) - (b.order ?? 0) : a.source === 'owner' ? -1 : 1);

/**
 * 合成時間線。
 * - raw：data/log.json；activity：site.activity（要它的 items、today、week()）；weeks：site.json 的 activity.weeks（手寫的每週一句話）。
 * - topicsOf(project)：GitHub 項目屬於哪些主題（看作品的 topics）。
 * 回傳 { entries, weeks, latest(n) }：
 *   entries：全部項目，新到舊；{ date, source: 'owner'|'github', text {zh,en}, topics, refs, url, pin, sample, project? }
 *   weeks：[{ week, from, to, note {zh,en}|null, numbers { commits, releases }|null, entries }]，新的週在前；只有有東西的週。
 *   latest(n)：首頁用的最新 n 條：手寫的優先（釘選的最前面），不夠再補自動項目。
 */
export function buildLog({ raw = null, activity = null, weeks: notes = [], topicsOf = () => [] } = {}) {
  const owner = ownerEntries(raw);
  const github = (activity?.items ?? []).map((i, order) => ({ date: i.date, source: 'github', text: i.text, topics: i.project ? topicsOf(i.project) : [],
    refs: { projects: i.project ? [i.project.slug] : [], posts: [] }, url: i.url ?? null, pin: false, sample: false, project: i.project ?? null, order }));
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
