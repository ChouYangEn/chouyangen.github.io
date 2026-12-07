// 旅行地圖（data/travel.json＋assets/geo/countries.json）的純邏輯：整理地點、解開國家形狀、地球的旋轉與投影、點到哪一國。
// 不碰畫面，node --test 測得到。目前只有 style 14 的 lab/f-atlas/travel.html 用；其他版型不會抓這兩個檔。說明見 core/README.md。
import { DATE, period } from './journey.js';
import { bilingual } from './posts.js';

/** wish＝想去，visited＝去過。從想去改成去過只要改 status 這一個值。 */
export const STATUSES = ['wish', 'visited'];
/** ISO 3166-1 兩個字母的國家代碼（大寫）。 */
export const COUNTRY = /^[A-Z]{2}$/;
export const TRAVEL_FILE = 'data/travel.json';
export const GEO_FILE = 'assets/geo/countries.json';

const ROOT = new URL('../', import.meta.url);
const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x) : [];
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const pair = v => isObject(v) && typeof v.zh === 'string' && v.zh.trim() && typeof v.en === 'string' && v.en.trim() ? { zh: v.zh, en: v.en } : null;
const date = v => typeof v === 'string' && DATE.test(v) ? v : null;

/** 有沒有座標（緯度 -90～90、經度 -180～180）。 */
export const hasPoint = p => isNum(p?.lat) && isNum(p?.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

/**
 * data/travel.json → 整理好的地點（格式不對的略過，不會丟錯）。
 * 每個地點：{ id, country, city {zh,en}|null, lat, lon（沒有是 null）, status, title {zh,en}, story, reflection（{zh,en}，英文缺時借中文並標 enMissing；沒有是 null）,
 *   from, to, period(lang), photos [{ slug, src, alt, caption }]（src 是網站裡的路徑，畫面再轉完整網址）, refs { projects, posts }, sample, order }
 * 順序照檔案。
 */
export function buildPlaces(raw) {
  const list = isObject(raw) && Array.isArray(raw.places) ? raw.places : [];
  const seen = new Set();
  return list.flatMap((p, order) => {
    if (!isObject(p) || typeof p.id !== 'string' || !p.id || seen.has(p.id)) return [];
    if (!COUNTRY.test(p.country ?? '') || !STATUSES.includes(p.status)) return [];
    const title = pair(p.title);
    if (!title) return [];
    seen.add(p.id);
    const point = hasPoint(p);
    const entry = {
      id: p.id, country: p.country, city: pair(p.city), lat: point ? p.lat : null, lon: point ? p.lon : null, status: p.status, title,
      story: bilingual(p.story), reflection: bilingual(p.reflection), from: date(p.from), to: date(p.to),
      photos: (Array.isArray(p.photos) ? p.photos : []).filter(img => isObject(img) && typeof img.src === 'string' && img.src && pair(img.alt))
        .map((img, k) => ({ slug: `${p.id}-img-${k + 1}`, src: img.src, alt: pair(img.alt), caption: pair(img.caption) })),
      refs: { projects: strings(p.refs?.projects), posts: strings(p.refs?.posts) },
      sample: p.sample === true, order,
    };
    entry.period = lang => period(entry, lang);
    return [entry];
  });
}

/** 每個國家畫成哪一種：有一個地點去過就是 visited，否則 wish。Map<代碼, status> */
export function countryStatus(places) {
  const out = new Map();
  for (const p of places) if (p.status === 'visited' || !out.has(p.country)) out.set(p.country, p.status);
  return out;
}

/** 依狀態分組（去過在前），各組照檔案順序：[{ status, places }]，沒有地點的狀態也在。 */
export function groupPlaces(places) {
  return ['visited', 'wish'].map(status => ({ status, places: places.filter(p => p.status === status) }));
}

/* ---------- 國家形狀 ---------- */

/**
 * assets/geo/countries.json（tools/travel-geo.mjs 做的）→ [{ id, rings: [Float32Array [lon, lat, lon, lat, …]], box: [w, s, e, n] }]。
 * 每個環第一點是絕對值、之後是差分，單位 1/scale 度。跨過 180° 經線的環會「攤平」：經度可以超過 180（或小於 -180），
 * 畫的時候要在 ±360° 再畫一份（box 會告訴你要不要）。
 */
export function decodeGeo(geo) {
  if (!isObject(geo) || !Array.isArray(geo.countries) || !isNum(geo.scale) || geo.scale <= 0) return [];
  return geo.countries.filter(c => isObject(c) && Array.isArray(c.rings)).map(c => {
    let w = 180, s = 90, e = -180, n = -90;
    const rings = c.rings.filter(r => Array.isArray(r) && r.length >= 6 && r.length % 2 === 0).map(r => {
      const out = new Float32Array(r.length);
      let x = 0, y = 0, off = 0;
      for (let i = 0; i < r.length; i += 2) {
        x += r[i]; y += r[i + 1];
        // a ring that crosses the 180° line (Russia's far east) is unwrapped: it keeps going past 180 instead of jumping to -180
        if (i && Math.abs(x / geo.scale + off - out[i - 2]) > 180) off += x / geo.scale + off < out[i - 2] ? 360 : -360;
        const lon = x / geo.scale + off, lat = y / geo.scale;
        out[i] = lon; out[i + 1] = lat;
        if (lon < w) w = lon; if (lon > e) e = lon; if (lat < s) s = lat; if (lat > n) n = lat;
      }
      return out;
    });
    return { id: typeof c.id === 'string' ? c.id : null, rings, box: [w, s, e, n] };
  });
}

/** 環的面積（平方度，正負看方向）。 */
const ringArea = r => { let a = 0; for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n; a += r[i] * r[j + 1] - r[j] * r[i + 1]; } return a / 2; };

/** 一個國家的「中心」：最大那一塊陸地的面積重心（飛過去時對準這裡）。沒有形狀回傳 null。 */
export function countryCenter(country) {
  if (!country?.rings?.length) return null;
  let best = null, bestArea = 0;
  for (const r of country.rings) { const a = Math.abs(ringArea(r)); if (a > bestArea) { bestArea = a; best = r; } }
  if (!best) return null;
  let cx = 0, cy = 0, a2 = 0;
  for (let i = 0, n = best.length; i < n; i += 2) {
    const j = (i + 2) % n, cross = best[i] * best[j + 1] - best[j] * best[i + 1];
    a2 += cross; cx += (best[i] + best[j]) * cross; cy += (best[i + 1] + best[j + 1]) * cross;
  }
  const wrap = lon => ((lon + 540) % 360) - 180;
  if (!a2) return { lat: best[1], lon: wrap(best[0]) };
  return { lat: cy / (3 * a2), lon: wrap(cx / (3 * a2)) };
}

/** 點（經緯度）在不在這個國家裡（所有環一起用奇偶規則，湖、飛地都對）。 */
export function inCountry(country, lat, lon) {
  const [w, s, e, n] = country.box;
  if (lat < s || lat > n) return false;
  if (lon < w || lon > e) {   // the unwrapped part past ±180°
    if (lon + 360 >= w && lon + 360 <= e) lon += 360;
    else if (lon - 360 >= w && lon - 360 <= e) lon -= 360;
    else return false;
  }
  let inside = false;
  for (const r of country.rings) {
    for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) {
      const xi = r[i], yi = r[i + 1], xk = r[k], yk = r[k + 1];
      if ((yi > lat) !== (yk > lat) && lon < (xk - xi) * (lat - yi) / (yk - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** 經緯度落在哪一國（只找 ids 裡的國家，沒有給就全部找）；都不是回傳 null。 */
export function countryAt(countries, lat, lon, ids = null) {
  for (const c of countries) if (c.id && (!ids || ids.has(c.id)) && inCountry(c, lat, lon)) return c.id;
  return null;
}

/* ---------- 地球：正射投影 ---------- */
// 世界座標：x 向東（經度 90°）、y 向北極、z 向經度 0°。看的方向由中心點 (lat0, lon0) 決定：
// 世界 → 畫面 F = Rx(lat0) · Ry(-lon0)；畫面的 x 向右、y 向上、z 朝向看的人（z < 0 是背面）。畫面 → 世界是 F 的轉置。
const RAD = Math.PI / 180;

/** 經緯度（度）→ 單位球上的點 [x, y, z]。 */
export const toVector = (lat, lon) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
/** 單位球上的點 → { lat, lon }（度）。 */
export const toLatLon = ([x, y, z]) => ({ lat: Math.asin(Math.max(-1, Math.min(1, y))) / RAD, lon: Math.atan2(x, z) / RAD });

/** 世界 → 畫面的 3×3 矩陣（列優先，長度 9）。 */
export function viewMatrix(lat0, lon0) {
  const a = -lon0 * RAD, b = lat0 * RAD;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  // Ry(a): [ca 0 sa; 0 1 0; -sa 0 ca]，Rx(b): [1 0 0; 0 cb -sb; 0 sb cb]，F = Rx·Ry
  return [ca, 0, sa, sb * sa, cb, -sb * ca, -cb * sa, sb, cb * ca];
}
/** 矩陣乘向量。 */
export const apply = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
/** 轉置（旋轉矩陣的反矩陣）。 */
export const transpose = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

/** 經緯度在畫面上的位置：{ x, y（向上為正，單位是地球半徑）, z（< 0 是背面）}。 */
export function project(m, lat, lon) { const [x, y, z] = apply(m, toVector(lat, lon)); return { x, y, z }; }

/** 畫面上的一點（單位是地球半徑，y 向上）→ 經緯度；在地球外面回傳 null。 */
export function unproject(m, x, y) {
  const d = x * x + y * y;
  if (d > 1) return null;
  return toLatLon(apply(transpose(m), [x, y, Math.sqrt(1 - d)]));
}

/** 經度差換成 -180～180，飛過去時走近的那一邊。 */
export const lonDelta = (from, to) => ((to - from) % 360 + 540) % 360 - 180;

/* ---------- 讀檔（瀏覽器） ---------- */

/** 抓 data/travel.json 和國家形狀。任一個抓不到時 status 是 'missing'，地點是空的（形狀抓不到時 countries 是空的，畫面改用清單）。 */
export async function loadTravel() {
  const get = async path => { try { const r = await fetch(new URL(path, ROOT)); return r.ok ? await r.json() : null; } catch { return null; } };
  const [raw, geo] = await Promise.all([get(TRAVEL_FILE), get(GEO_FILE)]);
  const places = buildPlaces(raw).map(p => ({ ...p, photos: p.photos.map(img => ({ ...img, src: new URL(img.src, ROOT).href })) }));
  for (const p of places) p.period = lang => period(p, lang);
  return { status: raw ? 'ok' : 'missing', places, countries: decodeGeo(geo), source: typeof geo?.source === 'string' ? geo.source : null };
}
