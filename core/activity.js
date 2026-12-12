// 「最近在做什麼」的純邏輯：日期（台灣時間）、允許清單、把 data/activity.json 整理成版型要的樣子。
// 不碰畫面，node --test 測得到；core/site.js、tools/activity.mjs、tools/content.mjs、studio 共用。說明見 core/README.md。

/** 「一天」「一週」照這個時區切。 */
export const TZ = 'Asia/Taipei';
export const SCHEMA = 'activity/1';
/** 資料幾天內算新的；超過 STALE_DAYS 天就當作沒有資料。 */
export const FRESH_DAYS = 3;
export const STALE_DAYS = 30;
/** 涵蓋的日子：今天往前 WINDOW_DAYS 天（13 週）。 */
export const WINDOW_DAYS = 91;
export const MAX_ITEMS = 30;
/** 首頁「最近在忙」最多幾件（site.json 的 activity.focus）。 */
export const MAX_FOCUS = 4;

export const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const WEEK = /^(\d{4})-W(\d{2})$/;
/** 帳號/名稱，例如 someone/my-repo。 */
export const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
/** 自動項目的 id：release:<帳號/名稱>:<tag>、commits:<帳號/名稱>:<日期>。 */
export const ITEM_ID = /^(release|commits):[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}:[^\s]{1,120}$/;

const DAY_MS = 86400000;
const lower = s => s.toLowerCase();
const unique = list => { const seen = new Set(); return list.filter(x => !seen.has(lower(x)) && seen.add(lower(x))); };
const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const both = v => isObject(v) && typeof v.zh === 'string' && typeof v.en === 'string' && v.zh.trim() !== '' && v.en.trim() !== '';
const isDay = v => typeof v === 'string' && DAY.test(v) && iso(utc(v)) === v;
const count = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;

/* ---------- 日期 ---------- */

const utc = day => new Date(`${day}T00:00:00Z`);
const iso = date => date.toISOString().slice(0, 10);

/** 某個時間點在台灣是哪一天：'YYYY-MM-DD'。 */
export function dayIn(when, tz = TZ) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(when)).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export const addDays = (day, n) => iso(new Date(utc(day).getTime() + n * DAY_MS));
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / DAY_MS);

/** ISO 週：'2026-W49'（週一開始）。 */
export function isoWeek(day) {
  const d = utc(day);
  const dow = (d.getUTCDay() + 6) % 7;                       // 週一 = 0
  const thursday = new Date(d.getTime() + (3 - dow) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((thursday - jan4) / DAY_MS - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}
/** 一個 ISO 週的週一與週日；格式不對或沒有這一週回傳 null。 */
export function weekRange(week) {
  const m = typeof week === 'string' && week.match(WEEK);
  if (!m) return null;
  const jan4 = Date.UTC(Number(m[1]), 0, 4);
  const monday = new Date(jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY_MS + (Number(m[2]) - 1) * 7 * DAY_MS);
  const from = iso(monday);
  return isoWeek(from) === week ? { from, to: addDays(from, 6) } : null;
}

/* ---------- 允許清單 ---------- */

/** https://github.com/<帳號>/<名稱> → '帳號/名稱'；不是這種網址回傳 null。 */
export function repoOf(url) {
  const m = typeof url === 'string' && url.match(/^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/i);
  return m ? `${m[1]}/${m[2]}` : null;
}
/** https://github.com/<帳號> → 帳號。 */
export const loginOf = url => (typeof url === 'string' && url.match(/^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/?$/i)?.[1]) || null;

/**
 * 允許清單＝作品的 repo（只認 https://github.com/<帳號>/<名稱>）－ activity.exclude ＋ activity.repos。
 * 回傳 { repos（全部）, fromProjects（作品裡的）, extra（額外寫的） }，名稱照原本的大小寫，比對不分大小寫。
 */
export function allowList(settings, projects = []) {
  const s = isObject(settings) ? settings : {};
  const exclude = new Set((Array.isArray(s.exclude) ? s.exclude : []).filter(r => typeof r === 'string').map(lower));
  const fromProjects = unique(projects.map(p => repoOf(p?.repo)).filter(Boolean));
  const extra = unique((Array.isArray(s.repos) ? s.repos : []).filter(r => typeof r === 'string' && REPO.test(r)));
  return { repos: unique([...fromProjects.filter(r => !exclude.has(lower(r))), ...extra]), fromProjects, extra };
}

/* ---------- 版型要的樣子 ---------- */

const TOTALS = {
  commits30: { label: { zh: '近 30 天 commit', en: 'commits, last 30 days' }, hint: { zh: '只算網站列出的公開 repo', en: 'Public repositories listed on this site only' } },
  releases90: { label: { zh: '近 90 天發布', en: 'releases, last 90 days' }, hint: { zh: 'GitHub release，不含草稿與預先發行', en: 'GitHub releases, without drafts and pre-releases' } },
  activeRepos30: { label: { zh: '近 30 天有動的專案', en: 'projects active, last 30 days' }, hint: { zh: '有 commit 或 release 的 repo 數', en: 'Repositories with a commit or a release' } },
  repos: { label: { zh: '公開的程式庫', en: 'public repositories' }, hint: { zh: '網站列出的 repo 數', en: 'Repositories listed on this site' } },
};

/** 一個 repo 的顯示名稱：對得到作品就用作品標題，否則用 repo 名。 */
const nameOf = (repo, project) => project?.title && both(project.title) ? project.title : { zh: repo.split('/')[1], en: repo.split('/')[1] };
const itemText = (item, name) => item.type === 'release'
  ? { zh: `${name.zh} 發布 ${item.tag}`, en: `${name.en} released ${item.tag}` }
  : { zh: `${name.zh} · ${item.count} 個 commit`, en: `${name.en} · ${item.count} commit${item.count === 1 ? '' : 's'}` };

/** 手寫的「正在做」：文字中英都有、今天在 since～until 之間才算；否則 null。 */
export function currentNow(now, today) {
  if (!isObject(now) || !both(now.text)) return null;
  if (now.since != null && (!isDay(now.since) || now.since > today)) return null;
  if (now.until != null && (!isDay(now.until) || now.until < today)) return null;
  return { text: now.text, since: now.since ?? null, until: now.until ?? null };
}

/**
 * 手寫的「最近在忙」（site.json 的 activity.focus：作品代號，照擁有者排的順序）→ [{ project, latest }]。
 * 不認得的代號、重複的略過（check-site 會擋）；最多 MAX_FOCUS 件。latest 是那件作品 repo 最新的一筆自動項目
 * （同一天發布排在 commit 前面），沒有資料就是 null：不會編出日期。
 */
export function focusList(focus, projects = [], items = []) {
  const bySlug = new Map(projects.filter(p => typeof p?.slug === 'string').map(p => [p.slug, p]));
  const slugs = [...new Set((Array.isArray(focus) ? focus : []).filter(s => typeof s === 'string' && bySlug.has(s)))].slice(0, MAX_FOCUS);
  return slugs.map(slug => {
    const project = bySlug.get(slug);
    const mine = items.filter(i => i.project === project)
      .sort((a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.type === 'release' ? 0 : 1) - (b.type === 'release' ? 0 : 1));
    return { project, latest: mine[0] ?? null };
  });
}

/**
 * 把 data/activity.json（raw，可以是 null）、site.json 的 activity 設定、作品清單整理成版型要的東西。
 * 只留允許清單裡的 repo（就算檔案裡多寫了別的也不會出現）。今天用台灣時間算。
 */
export function buildActivity(raw, settings, projects = [], { today = new Date() } = {}) {
  const s = isObject(settings) ? settings : {};
  const todayDay = typeof today === 'string' ? today : dayIn(today);
  const allow = allowList(s, projects);
  const allowed = new Set(allow.repos.map(lower));
  const ok = r => typeof r === 'string' && allowed.has(lower(r));
  const projectOf = new Map();
  for (const p of projects) { const r = repoOf(p?.repo); if (r && !projectOf.has(lower(r))) projectOf.set(lower(r), p); }

  const valid = isObject(raw) && raw.schema === SCHEMA && isDay(raw.generated);
  const age = valid ? daysBetween(raw.generated, todayDay) : Infinity;
  const status = !valid || age > STALE_DAYS || age < -1 ? 'missing' : age <= FRESH_DAYS ? 'fresh' : 'stale';
  const data = status === 'missing' ? {} : raw;
  const updated = status === 'missing' ? null : raw.generated;

  // 每天的數量（只有公開 repo 的 commit＋release），與那天有動的 repo
  const repoDays = new Map();
  for (const d of Array.isArray(data.days) ? data.days : []) {
    if (!isObject(d) || !isDay(d.date)) continue;
    repoDays.set(d.date, { commits: count(d.commits), releases: count(d.releases), repos: (Array.isArray(d.repos) ? d.repos : []).filter(ok) });
  }
  const calendar = isObject(data.calendar) && Array.isArray(data.calendar.days) ? data.calendar : null;
  const calendarDays = new Map(calendar ? calendar.days.filter(d => isObject(d) && isDay(d.date) && count(d.count) > 0).map(d => [d.date, d.count]) : []);

  // 熱圖：貢獻日曆 → 公開 repo → 作品加入日期
  let heat;
  if (calendar) heat = { source: 'calendar', private: typeof calendar.private === 'boolean' ? calendar.private : null, days: calendarDays };
  else if (status !== 'missing' && Array.isArray(data.days)) heat = { source: 'repos', private: false, days: new Map([...repoDays].map(([d, v]) => [d, v.commits + v.releases]).filter(([, n]) => n > 0)) };
  else {
    const added = new Map();
    for (const p of projects) if (isDay(p?.added)) added.set(p.added, (added.get(p.added) ?? 0) + 1);
    heat = { source: 'added', private: false, days: added };
  }
  heat.end = heat.source === 'added' ? null : status === 'fresh' ? todayDay : updated;

  // 最新項目：去掉藏起來的，釘選的放最前面
  const hide = new Set(Array.isArray(s.hide) ? s.hide : []);
  const pin = Array.isArray(s.pin) ? s.pin : [];
  const items = (Array.isArray(data.items) ? data.items : [])
    .filter(i => isObject(i) && ['release', 'commits'].includes(i.type) && ok(i.repo) && isDay(i.date) && typeof i.id === 'string' && !hide.has(i.id))
    .map(i => {
      const project = projectOf.get(lower(i.repo)) ?? null;
      const name = nameOf(i.repo, project);
      const item = { id: i.id, type: i.type, repo: i.repo, date: i.date, url: typeof i.url === 'string' && i.url.startsWith('https://github.com/') ? i.url : null,
        project, name, ...(i.type === 'release' ? { tag: String(i.tag ?? '') } : { count: count(i.count) }) };
      return { ...item, text: itemText(item, name) };
    })
    .sort((a, b) => {
      const pa = pin.indexOf(a.id), pb = pin.indexOf(b.id);
      if (pa !== pb) return pa === -1 ? 1 : pb === -1 ? -1 : pa - pb;
      return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
    });

  const live = new Map();
  for (const [repo, v] of Object.entries(isObject(data.repos) ? data.repos : {})) {
    if (!ok(repo) || !isObject(v)) continue;
    const release = isObject(v.release) && typeof v.release.tag === 'string' ? { tag: v.release.tag, url: v.release.url ?? null, date: isDay(v.release.date) ? v.release.date : null } : null;
    live.set(lower(repo), { repo, url: v.url ?? `https://github.com/${repo}`, stars: count(v.stars), pushedAt: isDay(v.pushedAt) ? v.pushedAt : null, archived: v.archived === true, release, updated });
  }

  const t = isObject(data.totals) ? data.totals : null;
  const totals = status === 'missing' || !t ? [] : Object.entries(TOTALS).map(([key, { label, hint }]) => ({
    key, n: count(t[key]),
    label: key === 'commits30' && t.partial ? { zh: `${label.zh}（至少）`, en: `${label.en} (at least)` } : label,
    hint: { zh: `${hint.zh}；資料日期 ${updated}`, en: `${hint.en}; data as of ${updated}` },
  }));

  const weeks = Array.isArray(s.weeks) ? s.weeks : [];
  return {
    status, updated, items, totals, heat,
    /** 每天的數量（熱圖用的那一份）：Map<'YYYY-MM-DD', number>。 */
    days: heat.days,
    heatSource: heat.source,
    now: currentNow(s.now, todayDay),
    /** 首頁「最近在忙」：[{ project, latest }]，見 focusList。 */
    focus: focusList(s.focus, projects, items),
    today: todayDay,
    /**
     * 第 n 週前（0＝這週）的摘要。自動的數字只在資料涵蓋那一週時才給（auto: true）；
     * 否則只回手寫的那句（auto: false），連手寫都沒有就回 null。
     */
    week(n = 0) {
      const week = isoWeek(addDays(todayDay, -7 * n));
      const { from, to } = weekRange(week);
      const note = weeks.find(w => isObject(w) && w.week === week && both(w.text))?.text ?? null;
      // 資料要在那一週開始之後才產生；還沒過完的週，只有資料是新的（fresh）時才算
      const covered = status !== 'missing' && updated >= from && (to <= updated || status === 'fresh');
      if (!covered) return note ? { week, from, to, note, auto: false } : null;
      let commits = 0, releases = 0, contributions = calendar ? 0 : null;
      const repos = new Set();
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const v = repoDays.get(d);
        if (v) { commits += v.commits; releases += v.releases; v.repos.forEach(r => repos.add(r)); }
        if (calendar) contributions += calendarDays.get(d) ?? 0;
      }
      return { week, from, to, commits, releases, contributions, private: heat.source === 'calendar' ? heat.private : false,
        repos: [...repos].map(r => nameOf(r, projectOf.get(lower(r)))), note, auto: true };
    },
    /** 一件作品的即時數字（星星、最新版本、最後更新）；沒有資料回傳 null。 */
    liveFor(project) { const r = repoOf(project?.repo); return r && live.get(lower(r)) || null; },
  };
}
