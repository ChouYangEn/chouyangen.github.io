import test from 'node:test';
import assert from 'node:assert/strict';
import { sortJourney, groupJourney, period, inOrder, dateKey } from '../core/journey.js';
import { read, validate } from '../tools/content.mjs';

const tracks = [{ id: 'education', label: { zh: '學歷', en: 'Education' } }, { id: 'competition', label: { zh: '比賽', en: 'Competitions' } }];
const entry = (id, track, from = null, to = null) => ({ id, track, from, to });
const fresh = () => [read('site'), read('projects')];
const pair = (zh, en = zh) => ({ zh, en });
const full = patch => ({ id: 'school-a', track: 'education', title: pair('某學校', 'A School'), org: null, from: '2018-09', to: '2022-06',
  summary: null, details: [pair('一', 'one')], link: null, placeholder: false, ...patch });

test('journey sorts by track order, then newest first, undated last, stable otherwise', () => {
  const list = [
    entry('c-old', 'competition', '2019'), entry('e-undated', 'education'), entry('e-old', 'education', '2014', '2018'),
    entry('e-now', 'education', '2022-09', 'now'), entry('e-mid', 'education', '2018-09', '2022-06'), entry('x', 'unknown', '2030'),
    entry('e-undated-2', 'education'), entry('c-new', 'competition', null, '2023-05'),
  ];
  assert.deepEqual(sortJourney(tracks, list).map(e => e.id),
    ['e-now', 'e-mid', 'e-old', 'e-undated', 'e-undated-2', 'c-new', 'c-old', 'x']);
  assert.equal(list[0].id, 'c-old', 'the original list is not changed');
});
test('groups keep every track, even empty ones, and put unknown tracks last', () => {
  const groups = groupJourney([...tracks, { id: 'experience', label: pair('經歷', 'Experience') }], [entry('a', 'competition'), entry('b', 'nope')]);
  assert.deepEqual(groups.map(g => [g.track.id, g.entries.map(e => e.id)]), [['education', []], ['competition', ['a']], ['experience', []], ['', ['b']]]);
});
test('period reads well in both languages and is null without dates', () => {
  assert.equal(period(entry('a', 'education', '2019', '2023'), 'zh'), '2019 – 2023');
  assert.equal(period(entry('a', 'education', '2021-09', 'now'), 'zh'), '2021 年 9 月 – 至今');
  assert.equal(period(entry('a', 'education', '2021-09', 'now'), 'en'), 'Sep 2021 – Present');
  assert.equal(period(entry('a', 'education', '2022-05'), 'en'), 'May 2022');
  assert.equal(period(entry('a', 'education', null, '2020'), 'en'), '2020');
  assert.equal(period(entry('a', 'education', '2020', '2020'), 'en'), '2020');
  assert.equal(period(entry('a', 'education'), 'zh'), null);
  assert.equal(period(entry('a', 'education', 'soon', 'later'), 'zh'), null);
});
test('date order compares years as whole years', () => {
  assert.ok(inOrder({ from: '2020', to: '2020-03' }));
  assert.ok(inOrder({ from: '2020-03', to: '2020' }));
  assert.ok(!inOrder({ from: '2021', to: '2020-12' }));
  assert.ok(inOrder({ from: '2021', to: 'now' }));
  assert.equal(dateKey('2020-13'), null);
});

test('the shipped journey is placeholders only: three per track, no invented facts', () => {
  const [site] = fresh();
  assert.deepEqual(site.tracks.map(t => t.id), ['education', 'experience', 'competition']);
  for (const t of site.tracks) assert.equal(site.journey.filter(j => j.track === t.id).length, 3);
  for (const j of site.journey) {
    assert.equal(j.placeholder, true, j.id);
    assert.match(j.title.zh, /（待補）$/);
    assert.match(j.title.en, /\(to be added\)$/);
    assert.deepEqual([j.org, j.from, j.to, j.summary, j.link, j.details], [null, null, null, null, null, []]);
  }
});
test('a filled-in entry passes', () => {
  const [site, data] = fresh();
  site.journey.push(full({ org: pair('某單位', 'Some Org'), summary: pair('摘要', 'Summary'), to: 'now', link: 'https://example.com' }));
  assert.deepEqual(validate(site, data), []);
});
test('journey mistakes give one readable message each', () => {
  const cases = [
    [full({ id: 'education-1' }), /經歷「某學校」：代號要是獨一無二/],
    [full({ track: 'hobby' }), /經歷「某學校」：分類「hobby」不在 tracks 裡/],
    [full({ title: pair('某學校', '') }), /經歷「某學校」：中文和英文標題都要填/],
    [full({ org: { zh: '單位', en: '' } }), /單位要中英文都填，或兩個都空著/],
    [full({ summary: { zh: '', en: 'Only English' } }), /簡介要中英文都填，或兩個都空著/],
    [full({ from: '2018/09' }), /開始時間要像 2020 或 2020-09/],
    [full({ from: 2018 }), /開始時間要像 2020 或 2020-09/],
    [full({ to: 'present' }), /結束時間要像 2020 或 2020-09，或選「至今」/],
    [full({ from: '2023', to: '2022-12' }), /開始時間 2023 晚於結束時間 2022-12/],
    [full({ details: [pair('一', '')] }), /第 1 條細節：中文和英文都要填/],
    [full({ link: 'javascript:alert(1)' }), /網址「javascript:alert\(1\)」不能用/],
    [full({ placeholder: 'yes' }), /「待補」只能是 true 或 false/],
  ];
  for (const [bad, pattern] of cases) {
    const [site, data] = fresh();
    site.journey.push(bad);
    const errors = validate(site, data);
    assert.equal(errors.length, 1, `${pattern}: ${errors.join(' / ')}`);
    assert.match(errors[0], pattern);
  }
  const [site, data] = fresh();
  site.journey.push(full({ org: pair('', ''), summary: null }));
  assert.deepEqual(validate(site, data), [], 'both halves empty is the same as not filled in');
});
test('tracks are checked, and the old journey format is refused with a pointer to the new one', () => {
  let [site, data] = fresh();
  site.tracks.push({ id: 'education', label: pair('又一個', '') });
  const errors = validate(site, data);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /經歷分類「又一個」：代號要是獨一無二/);
  [site, data] = fresh();
  site.journey = [{ kind: 'education', title: pair('學歷', 'Education'), period: null, text: null }];
  const old = validate(site, data);
  assert.equal(old.length, 1);
  assert.match(old[0], /舊的格式.*tracks.*core\/README\.md/);
  [site, data] = fresh();
  delete site.tracks;
  assert.match(validate(site, data).join('\n'), /還沒有分類/);
  [site, data] = fresh();
  site.journey = 'oops';
  assert.deepEqual(validate(site, data), ['經歷：journey 要是一個清單']);
});

test('journey images (photos, certificates) are optional; each needs a real image file and an alt text in both languages', async () => {
  const { journeyImages } = await import('../core/journey.js');
  assert.deepEqual(journeyImages(full()), [], 'no images: an empty list');
  const images = journeyImages(full({ images: [{ src: ' assets/x.png ', alt: pair('證書', 'Certificate'), caption: null }, { alt: pair('沒有網址') }, null] }));
  assert.deepEqual(images, [{ slug: 'school-a-img-1', src: 'assets/x.png', alt: { zh: '證書', en: 'Certificate' }, caption: null }], 'trimmed, numbered, broken ones dropped');

  const [site, data] = fresh();
  assert.ok(site.journey.every(j => j.images === undefined), 'the shipped data has no images (no invented photos)');
  const photo = data.projects.find(p => p.cover && !/^https:/.test(p.cover) && !p.cover.endsWith('.svg'))?.cover;
  assert.ok(photo, 'a real image file in the repo to point at');
  site.journey = [full({ images: [{ src: photo, alt: pair('照片', 'Photo'), caption: pair('說明', 'Caption') }] })];
  assert.deepEqual(validate(site, data), []);
  site.journey = [full({ images: [{ src: 'assets/missing.png', alt: pair('照片', 'Photo') }, { src: photo, alt: { zh: '只有中文', en: '' } },
    { src: 'assets/cert.svg', alt: pair('a') }, { src: photo, alt: pair('a'), caption: { zh: '一半', en: '' }, extra: 1 }, 'nope'] })];
  const errors = validate(site, data).join('\n');
  assert.match(errors, /第 1 張圖片：找不到檔案 assets\/missing\.png/);
  assert.match(errors, /第 2 張圖片：圖片說明（alt）的中文和英文都要填/);
  assert.match(errors, /第 3 張圖片：只能用圖片/);
  assert.match(errors, /第 4 張圖片：圖說（caption）要中英文都填/);
  assert.match(errors, /第 4 張圖片：不認得的欄位「extra」/);
  assert.match(errors, /第 5 張圖片：格式壞了/);
  site.journey = [full({ images: 'x.png' })];
  assert.match(validate(site, data).join('\n'), /圖片（images）要是一個清單/);
});
