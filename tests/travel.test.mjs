// 旅行地圖：core/travel.js 的整理與地球數學、tools/content.mjs 的檢查、tools/travel-geo.mjs 的轉換、真正的資料檔。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPlaces, countryStatus, groupPlaces, decodeGeo, countryCenter, inCountry, countryAt, viewMatrix, project, unproject, lonDelta, TRAVEL_FILE, GEO_FILE } from '../core/travel.js';
import { validateTravel, knownCountry, read } from '../tools/content.mjs';
import { simplify, build } from '../tools/travel-geo.mjs';

const pair = (zh, en = zh) => ({ zh, en });
const place = (id, patch = {}) => ({ id, country: 'JP', status: 'wish', title: pair(`地點 ${id}`, `Place ${id}`), story: null, ...patch });
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('places: bad entries are skipped, defaults filled, order kept', () => {
  const places = buildPlaces({ places: [
    place('a', { city: pair('京都', 'Kyoto'), lat: 35, lon: 135.7, story: { zh: '只有中文', en: null }, from: '2025-04', sample: true }),
    place('a'), place('b', { status: 'maybe' }), place('c', { country: 'jp' }), place('d', { title: { zh: '只有中文', en: '' } }),
    place('e', { status: 'visited', country: 'PT', lat: 200, lon: 0 }), 'junk'] });
  assert.deepEqual(places.map(p => p.id), ['a', 'e']);
  const [a, e] = places;
  assert.deepEqual(a.story, { zh: '只有中文', en: '只有中文', enMissing: true });
  assert.equal(a.period('en'), 'Apr 2025');
  assert.equal(a.sample, true);
  assert.deepEqual(a.refs, { projects: [], posts: [] });
  assert.equal(e.lat, null, 'coordinates out of range are dropped');
  assert.equal(e.period('zh'), null);
  assert.deepEqual(buildPlaces(null), []);
});

test('wish → visited is one value, and a country with any visited place is visited', () => {
  const raw = { places: [place('a'), place('b', { country: 'IS' })] };
  assert.deepEqual([...countryStatus(buildPlaces(raw))], [['JP', 'wish'], ['IS', 'wish']]);
  raw.places[0].status = 'visited';
  const places = buildPlaces(raw);
  assert.deepEqual([...countryStatus(places)], [['JP', 'visited'], ['IS', 'wish']]);
  assert.deepEqual(groupPlaces(places).map(g => [g.status, g.places.map(p => p.id)]), [['visited', ['a']], ['wish', ['b']]]);
  assert.deepEqual(validateTravel(raw, read('projects')).errors, []);
});

test('the globe: the centre faces the viewer, the far side is behind, a point round-trips', () => {
  const m = viewMatrix(25, 121.5);
  const c = project(m, 25, 121.5);
  close(c.x, 0); close(c.y, 0); close(c.z, 1);
  assert.ok(project(m, -25, -58.5).z < -0.99, 'the antipode is behind');
  const north = project(m, 40, 121.5), east = project(m, 25, 140);
  assert.ok(north.y > 0 && Math.abs(north.x) < 1e-9, 'north is up');
  assert.ok(east.x > 0, 'east is right');
  const p = project(m, 35, 135.7), back = unproject(m, p.x, p.y);
  close(back.lat, 35, 1e-6); close(back.lon, 135.7, 1e-6);
  assert.equal(unproject(m, 0.9, 0.9), null, 'outside the disc');
  assert.equal(lonDelta(170, -170), 20);
  assert.equal(lonDelta(-170, 170), -20);
});

test('shapes: decode, hit test (holes and the 180° line), centre', () => {
  // a square 0..10 with a hole 4..6; units of 1/10 degree, first point absolute, then deltas
  const ring = pts => pts.flatMap(([x, y], i) => i ? [(x - pts[i - 1][0]) * 10, (y - pts[i - 1][1]) * 10] : [x * 10, y * 10]);
  const geo = { scale: 10, countries: [
    { id: 'AA', rings: [ring([[0, 0], [10, 0], [10, 10], [0, 10]]), ring([[4, 4], [6, 4], [6, 6], [4, 6]])] },
    { id: 'RU', rings: [ring([[170, 60], [-170, 60], [-170, 70], [170, 70]])] }] };
  const [aa, ru] = decodeGeo(geo);
  assert.ok(inCountry(aa, 2, 2));
  assert.ok(!inCountry(aa, 5, 5), 'inside the hole');
  assert.ok(!inCountry(aa, 20, 20));
  assert.deepEqual([...ru.rings[0]].filter((_, i) => i % 2 === 0), [170, 190, 190, 170], 'unwrapped across 180°');
  assert.ok(inCountry(ru, 65, 175) && inCountry(ru, 65, -175), 'both sides of the 180° line');
  assert.equal(countryAt([aa, ru], 65, -175), 'RU');
  assert.equal(countryAt([aa, ru], 2, 2, new Set(['RU'])), null);
  const mid = countryCenter(ru);
  close(mid.lat, 65, 1e-4); close(Math.abs(mid.lon), 180, 1e-4);
  assert.deepEqual(decodeGeo(null), []);
});

test('check: a good file passes; mistakes are named', () => {
  const data = read('projects');
  const ok = { places: [place('a', { city: pair('京都', 'Kyoto'), lat: 35, lon: 135.7, from: '2024', to: '2025-01', refs: { projects: [data.projects[0].slug], posts: [] }, sample: true })] };
  assert.deepEqual(validateTravel(ok, data), { errors: [], warnings: [] });
  const bad = { places: [
    place('a', { country: 'XX', status: 'been', city: pair('某地', 'Somewhere') }),
    place('a', { title: pair('只有中文', ''), lat: 95, lon: 0, from: '2025-05', to: '2024', refs: { projects: ['nope'] }, sample: 'yes', note: 'typo' }),
    place('c', { photos: [{ src: 'assets/none.svg', alt: pair('x') }] })] };
  const errors = validateTravel(bad, data).errors.join('\n');
  for (const part of ['不認得', 'status 只能是', '有城市就要有座標', '代號要是獨一無二', '中文和英文標題都要填', '座標要是數字', '晚於結束時間', '相關作品「nope」不存在', 'sample（示意）', '不認得的欄位「note」', '只能用圖片'])
    assert.match(errors, new RegExp(part.replace(/[()（）]/g, '.')));
  assert.equal(validateTravel({ nope: [] }, data).errors.length, 1);
  const warn = validateTravel({ places: [place('v', { country: 'VA' })] }, data, null, '.', new Set(['JP'])).warnings;
  assert.match(warn.join(''), /沒有 VA 的形狀/);
  assert.ok(knownCountry('TW') && knownCountry('PT') && !knownCountry('XX') && !knownCountry('tw') && !knownCountry(null));
});

test('the real files: data/travel.json passes and is all samples for now; the shapes file is small and usable', () => {
  const raw = JSON.parse(readFileSync(TRAVEL_FILE, 'utf8'));
  const geo = JSON.parse(readFileSync(GEO_FILE, 'utf8'));
  const ids = new Set(geo.countries.map(c => c.id).filter(Boolean));
  assert.deepEqual(validateTravel(raw, read('projects'), read('posts'), '.', ids).errors, []);
  assert.ok(raw.places.every(p => p.sample === true && p.story?.zh === '待補'), 'no invented travel facts: every seeded place is a sample whose story is 待補');
  assert.ok(readFileSync(GEO_FILE).length < 150 * 1024, 'under 150 KB');
  for (const code of ['TW', 'JP', 'SG', 'HK', 'PT', 'IS', 'NZ', 'US', 'RU']) assert.ok(ids.has(code), code);
  const countries = decodeGeo(geo);
  assert.equal(countryAt(countries, 25.03, 121.56), 'TW');
  assert.equal(countryAt(countries, 39.5, -8.0), 'PT');
  assert.equal(countryAt(countries, 64.0, -19.0), 'IS');
  assert.equal(countryAt(countries, 0, -150), null, 'the Pacific is water');
});

test('the converter: simplify keeps the ends and drops near-straight points; build reads TopoJSON', () => {
  assert.deepEqual(simplify([[0, 0], [1, 0.01], [2, 0], [3, 5], [4, 0]], 0.1), [[0, 0], [2, 0], [3, 5], [4, 0]]);
  const topo = { type: 'Topology', transform: { scale: [1, 1], translate: [0, 0] },
    arcs: [[[0, 0], [10, 0], [0, 10], [-10, 0], [0, -10]], [[121, 22], [1, 0], [0, 3], [-1, 0], [0, -3]]],
    objects: { countries: { type: 'GeometryCollection', geometries: [
      { type: 'Polygon', arcs: [[0]], id: '392', properties: { name: 'Japan' } },
      { type: 'Polygon', arcs: [[1]], id: '840', properties: { name: 'United States of America' } },
      { type: 'Polygon', arcs: [[1]], id: '000', properties: { name: 'Siachen Glacier' } }] } } };
  const out = build(topo, { tolerance: 0.01, minArea: 0 });
  assert.deepEqual(out.countries.map(c => c.id), ['JP', 'US', null]);
  assert.equal(out.countries[0].rings[0][0], 0);
  assert.deepEqual(decodeGeo(out)[1].box, [121, 22, 122, 25]);
});
