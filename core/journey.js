// 經歷（journey）的純邏輯：排序、顯示時間。不碰 DOM，Node 也能測；tools/content.mjs 的檢查也用這裡的格式。

/** 日期只收「年」或「年-月」：2020、2020-05。 */
export const DATE = /^\d{4}(-(0[1-9]|1[0-2]))?$/;
/** 結束時間另外可以是 "now"（到現在）。 */
export const NOW = 'now';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WORDS = { now: { zh: '至今', en: 'Present' } };

/** 比較用的字串：只有年的開始時間算 1 月、結束時間算 12 月；now 最大；沒有給是 null。 */
export function dateKey(value, end = false) {
  if (value === NOW) return '9999-99';
  if (typeof value !== 'string' || !DATE.test(value)) return null;
  return value.length === 4 ? `${value}-${end ? '12' : '01'}` : value;
}

/** 開始在結束之後就是 false；其中一個沒給就不比。 */
export function inOrder(entry) {
  const from = dateKey(entry?.from), to = dateKey(entry?.to, true);
  return !from || !to || from <= to;
}

/**
 * 排好的經歷：先照 tracks 的順序，同一條裡新的在前（看結束時間，沒有就看開始時間），
 * 沒有時間的放最後；其他一樣時照原本的順序。不認得的 track 放在全部後面。不會改到原本的陣列。
 */
export function sortJourney(tracks = [], journey = []) {
  const order = new Map(tracks.map((t, i) => [t.id, i]));
  const rank = e => order.has(e.track) ? order.get(e.track) : tracks.length;
  const latest = e => dateKey(e.to, true) ?? dateKey(e.from);
  const desc = (a, b) => a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? 1 : -1;
  return journey.map((e, i) => [e, i])
    .sort(([a, i], [b, j]) => rank(a) - rank(b) || desc(latest(a), latest(b)) || desc(dateKey(a.from), dateKey(b.from)) || i - j)
    .map(([e]) => e);
}

function dateText(value, lang) {
  if (value === NOW) return WORDS.now[lang] ?? WORDS.now.en;
  const [year, month] = value.split('-');
  if (!month) return year;
  return lang === 'zh' ? `${year} 年 ${Number(month)} 月` : `${MONTHS[Number(month) - 1]} ${year}`;
}

/**
 * 給人看的時間：「2019 – 2023」「2021 年 9 月 – 至今」「May 2022」。
 * 只有一個時間就只寫那一個；兩個都沒有（或格式不對）回傳 null，畫面自己顯示「待補」。
 */
export function period(entry, lang = 'zh') {
  const ok = v => v === NOW || (typeof v === 'string' && DATE.test(v));
  const from = ok(entry?.from) && entry.from !== NOW ? entry.from : null;
  const to = ok(entry?.to) ? entry.to : null;
  if (!from && !to) return null;
  if (!from || !to || from === to) return dateText(from ?? to, lang);
  return `${dateText(from, lang)} – ${dateText(to, lang)}`;
}

/** 依 tracks 分組：[{ track, entries }]，entries 已排好；沒有任何一筆的 track 也會出現（entries 是空的）。 */
export function groupJourney(tracks = [], journey = []) {
  const sorted = sortJourney(tracks, journey);
  const groups = tracks.map(track => ({ track, entries: sorted.filter(e => e.track === track.id) }));
  const known = new Set(tracks.map(t => t.id));
  const rest = sorted.filter(e => !known.has(e.track));
  if (rest.length) groups.push({ track: { id: '', label: { zh: '其他', en: 'Other' } }, entries: rest });
  return groups;
}

const pair = v => v && typeof v === 'object' && typeof v.zh === 'string' && typeof v.en === 'string' && v.zh.trim() && v.en.trim() ? { zh: v.zh, en: v.en } : null;

/**
 * 一筆經歷的圖片（照片、證書），選填：images: [{ src, alt {zh,en}, caption {zh,en}|null }]。
 * 回傳整理好的清單 [{ slug, src, alt, caption }]，slug 是「經歷 id-img-第幾張」，給檢視窗用；沒有 src 的略過。
 * src 照原樣（網站裡的相對路徑或 https://），轉成完整網址是 core/site.js 的事；格式的檢查在 tools/content.mjs。
 */
export function journeyImages(entry) {
  const list = Array.isArray(entry?.images) ? entry.images : [];
  return list.flatMap((img, i) => img && typeof img === 'object' && typeof img.src === 'string' && img.src.trim()
    ? [{ slug: `${entry.id}-img-${i + 1}`, src: img.src.trim(), alt: pair(img.alt), caption: pair(img.caption) }] : []);
}
