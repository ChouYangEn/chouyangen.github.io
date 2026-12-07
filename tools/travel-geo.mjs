// 旅行地圖（style 14 的 lab/f-atlas/travel.html）用的國家形狀：把 Natural Earth 的 1:50m 國界（world-atlas 套件裡的 TopoJSON）
// 簡化、壓小，寫成 assets/geo/countries.json。只在要重做這個檔時跑一次，網站本身不需要它，也不連網。
//
//   npm pack world-atlas                       # 下載 world-atlas-<版本>.tgz（ISC 授權，資料來自 Natural Earth，公有領域）
//   tar xzf world-atlas-*.tgz                  # 解開後只用 package/countries-50m.json
//   node tools/travel-geo.mjs package/countries-50m.json [assets/geo/countries.json]
//
// 做法：
// 1. 解開 TopoJSON 的 arcs（量化座標，逐點差分）。每條 arc 是兩國共用的國界，所以先簡化 arc 再組回國家，相鄰兩國的邊界仍然對得上。
// 2. Douglas–Peucker 簡化，容許誤差 TOLERANCE 度；面積小於 MIN_AREA 的小島丟掉，但每個國家至少留最大的一塊（新加坡、香港這種小國才不會消失）。
// 3. 座標乘上 SCALE 取整數，每個環第一點寫絕對值、後面寫差分，省空間。
// 4. 國家代號從 ISO 3166-1 數字碼換成兩個字母的代碼（data/travel.json 用的就是這個）：先用名字對 Intl.DisplayNames 的英文國名，
//    對不上的寫在 MANUAL 裡。沒有代碼的地區（例如 Siachen Glacier）照樣畫成陸地，只是不能被標成想去／去過。
import { readFileSync } from 'node:fs';
import { writeAtomic } from './content.mjs';

export const TOLERANCE = 0.07;   // 度，約 7 公里
export const MIN_AREA = 0.03;    // 平方度
export const SCALE = 50;         // 1 單位 = 0.02 度

/** 名字對不上 Intl 英文國名的那些（Natural Earth 的縮寫名、或沒有自己代碼的地區併到所屬國家）。null＝沒有代碼。 */
const MANUAL = {
  'Vatican': 'VA', 'Marshall Is.': 'MH', 'N. Mariana Is.': 'MP', 'U.S. Virgin Is.': 'VI', 'United States of America': 'US',
  'S. Geo. and the Is.': 'GS', 'Br. Indian Ocean Ter.': 'IO', 'Saint Helena': 'SH', 'Pitcairn Is.': 'PN', 'Falkland Is.': 'FK',
  'Cayman Is.': 'KY', 'British Virgin Is.': 'VG', 'Turks and Caicos Is.': 'TC', 'Turkey': 'TR', 'Trinidad and Tobago': 'TT',
  'S. Sudan': 'SS', 'Somaliland': 'SO', 'Solomon Is.': 'SB', 'São Tomé and Principe': 'ST', 'St. Vin. and Gren.': 'VC',
  'Saint Lucia': 'LC', 'St. Kitts and Nevis': 'KN', 'Cook Is.': 'CK', 'W. Sahara': 'EH', 'Macedonia': 'MK', 'Palestine': 'PS',
  'St. Pierre and Miquelon': 'PM', 'Wallis and Futuna Is.': 'WF', 'St-Martin': 'MF', 'St-Barthélemy': 'BL', 'Fr. Polynesia': 'PF',
  'Fr. S. Antarctic Lands': 'TF', 'Åland': 'AX', 'Eq. Guinea': 'GQ', 'Dominican Rep.': 'DO', 'Faeroe Is.': 'FO', 'N. Cyprus': 'CY',
  "Côte d'Ivoire": 'CI', 'Dem. Rep. Congo': 'CD', 'Congo': 'CG', 'Macao': 'MO', 'Hong Kong': 'HK', 'Central African Rep.': 'CF',
  'Cabo Verde': 'CV', 'Myanmar': 'MM', 'Bosnia and Herz.': 'BA', 'Indian Ocean Ter.': null, 'Heard I. and McDonald Is.': 'HM',
  'Ashmore and Cartier Is.': 'AU', 'Antigua and Barb.': 'AG', 'Siachen Glacier': null,
};

function codeTable() {
  const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  const table = new Map();
  for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
    const code = String.fromCharCode(a, b), name = names.of(code);
    if (name && name !== 'Unknown Region' && !table.has(name.toLowerCase())) table.set(name.toLowerCase(), code);
  }
  return name => name in MANUAL ? MANUAL[name] : table.get(name.toLowerCase()) ?? null;
}

/** TopoJSON arcs → [[lon, lat], …]（解量化） */
function decodeArcs(topo) {
  const [sx, sy] = topo.transform?.scale ?? [1, 1], [tx, ty] = topo.transform?.translate ?? [0, 0];
  return topo.arcs.map(arc => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
}

/** Douglas–Peucker（不遞迴，長的 arc 也不會爆堆疊）。頭尾一定留。 */
export function simplify(points, tol) {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a], [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let far = -1, best = tol;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      const d = len ? Math.abs(dy * px - dx * py + bx * ay - by * ax) / len : Math.hypot(px - ax, py - ay);
      if (d > best) { best = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

const ringArea = ring => Math.abs(ring.reduce((s, [x, y], i) => { const [nx, ny] = ring[(i + 1) % ring.length]; return s + x * ny - nx * y; }, 0) / 2);

/** 用簡化過的 arcs 組回一個環（負的索引代表反著走，接點不重複）。 */
function ring(indexes, arcs) {
  const out = [];
  for (const i of indexes) {
    const arc = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
    out.push(...(out.length ? arc.slice(1) : arc));
  }
  return out;
}

/** 一個環 → [x0, y0, dx1, dy1, …]（整數，單位 1/SCALE 度），去掉取整後重複的點。 */
function pack(r) {
  const out = []; let px = null, py = null;
  for (const [lon, lat] of r) {
    const x = Math.round(lon * SCALE), y = Math.round(lat * SCALE);
    if (x === px && y === py) continue;
    if (px === null) out.push(x, y); else out.push(x - px, y - py);
    px = x; py = y;
  }
  return out.length >= 8 ? out : null;   // 少於四個點的環不成形
}

export function build(topo, { tolerance = TOLERANCE, minArea = MIN_AREA } = {}) {
  const arcs = decodeArcs(topo).map(a => simplify(a, tolerance));
  const codeOf = codeTable();
  const countries = [];
  for (const g of topo.objects.countries.geometries) {
    const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
    const shapes = polys.map(p => p.map(r => ring(r, arcs))).sort((a, b) => ringArea(b[0]) - ringArea(a[0]));
    const kept = shapes.filter((s, i) => i === 0 || ringArea(s[0]) >= minArea);
    const rings = kept.flatMap(s => s.filter((r, k) => k === 0 || ringArea(r) >= minArea)).map(pack).filter(Boolean);
    if (rings.length) countries.push({ id: codeOf(g.properties?.name ?? ''), rings });
  }
  return { v: 1, scale: SCALE, source: 'Natural Earth 1:50m admin 0 countries (public domain), via world-atlas 2.x (ISC); simplified by tools/travel-geo.mjs', countries };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [input, output = 'assets/geo/countries.json'] = process.argv.slice(2);
  if (!input) { console.error('用法：node tools/travel-geo.mjs <countries-50m.json> [輸出檔]'); process.exit(1); }
  const geo = build(JSON.parse(readFileSync(input, 'utf8')));
  const text = JSON.stringify(geo);
  writeAtomic(output, text + '\n');
  const missing = geo.countries.filter(c => !c.id).length;
  console.log(`ok: ${geo.countries.length} 個國家／地區（${missing} 個沒有代碼），${geo.countries.reduce((s, c) => s + c.rings.length, 0)} 個環，${(text.length / 1024).toFixed(1)} KB → ${output}`);
}
