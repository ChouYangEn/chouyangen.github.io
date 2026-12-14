// tools/content.mjs 的一部分（純搬移，邏輯沒改）：旅行地圖（data/travel.json）的檢查。
// 對外請一律從 tools/content.mjs import；這個檔的切法見 docs/handoff/20261214-architecture-refactor.md。
import { inOrder } from '../../core/journey.js';
import { STATUSES as TRAVEL_STATUSES, COUNTRY } from '../../core/travel.js';
import { SLUG } from './files.mjs';
import { both, isObject, list, isDate, zhOr, zhFirst, localChecker } from './shared.mjs';
import { validateJourneyImages } from './site.mjs';

export const TRAVEL_KEYS = ['id', 'country', 'city', 'lat', 'lon', 'status', 'title', 'story', 'reflection', 'from', 'to', 'photos', 'refs', 'sample'];
/** 兩個字母的代碼是不是真的國家或地區（用 Node 與瀏覽器內建的國名表；不認得的回傳 false）。 */
export function knownCountry(code) {
  if (typeof code !== 'string' || !COUNTRY.test(code)) return false;
  try { const name = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }).of(code); return Boolean(name) && name !== 'Unknown Region'; } catch { return false; }
}

/**
 * data/travel.json：想去與去過的地方。data 是作品（refs.projects 要對得上），posts 是 data/posts.json（沒有就不檢查文章代號），
 * geoIds 是國家形狀檔裡有的國家代碼（沒有形狀的國家只會畫圖釘，所以是提醒不是錯誤；不給就不檢查）。回傳 { errors, warnings }。
 */
export function validateTravel(raw, data, posts = null, root = '.', geoIds = null) {
  if (!isObject(raw) || !Array.isArray(raw.places)) return { errors: ['格式壞了：要是 { "places": [ … ] }'], warnings: [] };
  const errors = [], warnings = [];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const local = localChecker(root, errors);
  const projects = new Set(list(data?.projects).filter(isObject).map(p => p.slug));
  const postIds = isObject(posts) ? new Set(list(posts.posts).filter(isObject).map(p => p.id)) : null;
  const num = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
  const ids = new Set();
  for (const [i, p] of raw.places.entries()) {
    if (!isObject(p)) { errors.push(`旅行地點第 ${i + 1} 個：格式壞了`); continue; }
    const at = `旅行地點「${zhOr(p.title, p.id ?? `第 ${i + 1} 個`)}」`;
    bad(SLUG.test(p.id ?? '') && !ids.has(p.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    ids.add(p.id);
    const country = knownCountry(p.country);
    bad(country, `${at}：國家要是 ISO 3166-1 的兩個大寫字母（例如 JP、TW），「${String(p.country ?? '')}」不認得`);
    if (country && geoIds && !geoIds.has(p.country)) warnings.push(`${at}：地圖上沒有 ${p.country} 的形狀（太小的國家），只會畫圖釘${p.lat == null ? '；請加上 lat、lon' : ''}`);
    bad(TRAVEL_STATUSES.includes(p.status), `${at}：status 只能是 ${TRAVEL_STATUSES.map(s => `"${s}"`).join(' 或 ')}（想去、去過）`);
    bad(both(p.title), `${at}：中文和英文標題都要填`);
    bad(p.city == null || both(p.city), `${at}：城市要中英文都填，或整個拿掉`);
    const hasLat = p.lat != null, hasLon = p.lon != null;
    if (hasLat || hasLon) bad(num(p.lat, 90) && num(p.lon, 180), `${at}：座標要是數字，緯度（lat）在 -90～90、經度（lon）在 -180～180`);
    if (p.city != null) bad(hasLat && hasLon, `${at}：有城市就要有座標（lat、lon），圖釘才知道插在哪`);
    bad(zhFirst(p.story, true), `${at}：故事（story）要有中文（英文可以是 null），或整個是 null`);
    bad(zhFirst(p.reflection, true), `${at}：心得（reflection）要有中文（英文可以是 null），或整個是 null`);
    bad(p.from == null || isDate(p.from), `${at}：開始時間要像 2024 或 2024-05，不知道就空著`);
    bad(p.to == null || isDate(p.to), `${at}：結束時間要像 2024 或 2024-05，不知道就空著`);
    if (isDate(p.from) && isDate(p.to)) bad(inOrder(p), `${at}：開始時間 ${p.from} 晚於結束時間 ${p.to}`);
    if (p.photos !== undefined) validateJourneyImages(p.photos, at, errors, local);
    if (p.refs != null) {
      if (!isObject(p.refs)) errors.push(`${at}：相關（refs）要像 { "projects": [], "posts": [] }`);
      else {
        for (const s of list(p.refs.projects)) bad(projects.has(s), `${at}：相關作品「${s}」不存在`);
        if (postIds) for (const id of list(p.refs.posts)) bad(postIds.has(id), `${at}：相關文章「${id}」不存在`);
      }
    }
    bad(p.sample === undefined || typeof p.sample === 'boolean', `${at}：sample（示意）只能是 true 或 false`);
    for (const key of Object.keys(p)) bad(TRAVEL_KEYS.includes(key), `${at}：不認得的欄位「${key}」`);
  }
  return { errors, warnings };
}
