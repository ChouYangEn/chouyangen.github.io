// Gallery 與網址參數的純邏輯：不碰 DOM，Node 也能測。
const text = v => [v.zh, v.en];

/** topic 是主題代號（data/site.json 的 topics[].id），'' 是不限主題；跟分類一樣是一個篩選面向。 */
export const defaults = { q: '', category: 'all', tag: '', sort: 'newest', topic: '' };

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

/** 搜尋看的文字：標題、簡介、一句閒聊（blurb）、標籤，合集（members）再加上每個成員的標題與標籤，所以搜工具名稱找得到它所在的合集。 */
const haystackOf = p => [...text(p.title), ...text(p.summary), ...(p.blurb ? text(p.blurb) : []), ...p.tags,
  ...(Array.isArray(p.members) ? p.members.flatMap(m => [...(m.title ? text(m.title) : []), ...(Array.isArray(m.tags) ? m.tags : [])]) : [])]
  .filter(v => typeof v === 'string').join(' ').toLowerCase();
const inTopic = (p, topic) => !topic || (Array.isArray(p.topics) && p.topics.includes(topic));

/**
 * 回傳 { items, counts, topics, shown, total }。分類與主題是兩個面向，各自的數字都「不看自己、但跟著其他條件」：
 *   counts：每個分類有幾件（all 是合計），跟著搜尋、標籤、主題；topics：每個主題有幾件，跟著搜尋、標籤、分類。
 * 所以畫面上每顆篩選鈕的數字，就是按下去會看到的件數。
 */
export function query(projects, state, lang = 'zh') {
  const words = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const topic = state.topic ?? defaults.topic;
  const matched = projects.filter(p => {
    const haystack = haystackOf(p);
    return words.every(w => haystack.includes(w)) && (!state.tag || p.tags.includes(state.tag));
  });
  const inCategory = p => state.category === 'all' || p.category === state.category;
  const counts = { all: 0 };
  for (const p of matched) if (inTopic(p, topic)) { counts.all++; counts[p.category] = (counts[p.category] ?? 0) + 1; }
  const topics = {};
  for (const p of matched) if (inCategory(p)) for (const id of Array.isArray(p.topics) ? p.topics : []) topics[id] = (topics[id] ?? 0) + 1;
  const items = matched.filter(p => inCategory(p) && inTopic(p, topic));
  const byName = (a, b) => a.title[lang].localeCompare(b.title[lang], lang === 'zh' ? 'zh-Hant' : 'en');
  if (state.sort === 'name') items.sort(byName);
  else {
    // newest: the owner's own projects by their real date (newest first; undated ones after them, by name). Play items take no part in
    // the date order: they are spread among the others in the order they sit in data/lab-projects.json (see interleave below).
    const real = items.filter(p => !isPlay(p)).sort((a, b) => (b.added ?? '').localeCompare(a.added ?? '') || byName(a, b));
    items.splice(0, items.length, ...interleave([...real, ...items.filter(isPlay)]));
  }
  return { items, counts, topics, shown: items.length, total: projects.length };
}

// ---- play items in the default order ----

/** Games and playgrounds (category play). They are listed without a date (the date lives in each game's own README). */
// playable things: the small games and the simulators (both open in the play hub and sit as small tiles on Works)
export const isPlay = p => ['play', 'sim'].includes(p?.category);
/** In the default order, one play item comes after every PLAY_EVERY of the owner's own projects. */
export const PLAY_EVERY = 2;
/**
 * Spread the play items among the owner's own projects (everything that is not play). The list always starts with an own project; then
 * one play item after every `every` own projects. When there are too many play items for that spacing, the gap closes to one own project
 * as late as possible, so two play items never sit side by side while own projects remain; only play items beyond the number of own
 * projects close the list together. Each group keeps the order it has in `items`, so the result is the same every time.
 * With every = 2 (R = own project, P = play item):
 *   R1..R6 + P1 P2       → R1 R2 P1 R3 R4 P2 R5 R6
 *   R1..R5 + P1..P4      → R1 R2 P1 R3 P2 R4 P3 R5 P4      (after R3 there are 2 own projects left for 3 play items: the gap closes)
 *   R1 R2 + P1..P4       → R1 P1 R2 P2 P3 P4
 */
export function interleave(items, every = PLAY_EVERY) {
  const real = items.filter(p => !isPlay(p)), play = items.filter(isPlay), out = [];
  let since = 0;
  real.forEach((p, i) => {
    out.push(p);
    since++;
    const left = real.length - i - 1;   // own projects still to come
    if (play.length && (since >= every || left < play.length)) { out.push(play.shift()); since = 0; }
  });
  return [...out, ...play];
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

/** 搜尋、分類、標籤、主題都沒有用的時候才是 true（排序不算篩選）。 */
export const unfiltered = state => !String(state.q ?? '').trim() && (state.category ?? defaults.category) === defaults.category && !state.tag && !state.topic;

/**
 * 分成兩組並保留原本的順序：hard＝focus 的作品（別人卡住的問題），free＝其他（想做就做）。
 * interleaved: true（排序是「最新」時）會在 free 裡重新穿插一次小遊戲：focus 的作品拿走以後，間隔才會照 interleave 的規則。
 */
export function moods(items, { interleaved = false } = {}) {
  const hard = [], free = [];
  for (const p of items) (p.focus ? hard : free).push(p);
  return { hard, free: interleaved ? interleave(free) : free };
}

/**
 * 把卡片排進 cols 欄的格子，不留空格。回傳 [{ item, span }]，照放進格子的順序。
 *   span(item)：卡片本來佔幾欄（寬卡 2；超過 cols 就當 cols）；play(item)：是不是小遊戲（預設 isPlay）。
 * 照原本的順序一張一張放；下一張塞不進這一排剩下的空位時，往後找第一張塞得進的先放（優先找不會讓兩個小遊戲並排、
 * 拿走後也不會讓前後兩個小遊戲接在一起的），找不到才換排。最後，沒排滿的那一排（通常是最後一排）把多出來的欄平均分給那排的卡片撐滿，
 * 跟「別人卡住的問題」落單的半張卡佔滿整排是同一個道理。
 */
export function pack(items, cols, { span = () => 1, play = isPlay } = {}) {
  cols = Math.max(1, Math.floor(cols) || 1);
  const width = p => Math.min(cols, Math.max(1, Math.floor(span(p)) || 1));
  const rest = [...items], rows = [];
  let row = [], used = 0;
  const close = () => { if (row.length) rows.push(row); row = []; used = 0; };
  while (rest.length) {
    const room = cols - used;
    let pick = 0;
    if (width(rest[0]) > room) {
      const prev = row.at(-1)?.item;
      const fits = rest.map((p, k) => k).filter(k => width(rest[k]) <= room);
      const besideOk = k => !(prev && play(prev) && play(rest[k]));
      const gapOk = k => !(k > 0 && k + 1 < rest.length && play(rest[k - 1]) && play(rest[k + 1]));
      pick = fits.find(k => besideOk(k) && gapOk(k)) ?? fits.find(besideOk) ?? fits[0] ?? -1;
      if (pick < 0) { close(); continue; }   // nothing fits: this row stays short (it is stretched below)
    }
    const [item] = rest.splice(pick, 1);
    row.push({ item, span: width(item) });
    used += width(item);
    if (used >= cols) close();
  }
  close();
  for (const r of rows) {
    let extra = cols - r.reduce((n, x) => n + x.span, 0);
    // the narrowest tile grows first; ties go to the earlier one, so the result is the same every time
    while (extra-- > 0) r.reduce((a, b) => (b.span < a.span ? b : a)).span++;
  }
  return rows.flat();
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

// ---- the owner's rating ----

/** 作品或合集成員的「站長推薦」最高幾顆星：`rating` 是 1–5 的整數，我自己覺得它多好、多有用。 */
export const RATING_MAX = 5;
/** 一件作品（或合集成員）的推薦星數；沒寫、或不是 1–RATING_MAX 的整數就是 null（卡片上不畫，不會補一個數字）。 */
export function ratingOf(item) {
  const n = item?.rating;
  return Number.isInteger(n) && n >= 1 && n <= RATING_MAX ? n : null;
}
