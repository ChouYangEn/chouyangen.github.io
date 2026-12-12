// core/activity.js 的 buildActivity：版型拿到的 site.activity。全部用假資料。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActivity, currentNow, focusList, MAX_FOCUS } from '../core/activity.js';
import { OWNER, sampleActivity } from './fixtures/activity.mjs';

const projects = [
  { slug: 'alpha', title: { zh: '阿法', en: 'Alpha' }, repo: `https://github.com/${OWNER}/alpha`, added: '2026-11-20' },
  { slug: 'beta', title: { zh: '貝塔', en: 'Beta' }, repo: `https://github.com/${OWNER}/beta`, added: '2026-11-20' },
  { slug: 'local', title: { zh: '本地', en: 'Local' }, repo: null, added: '2026-12-02' },
];
const TODAY = '2026-12-05';

test('fresh data: heat from the calendar, items with names, totals with honest labels', () => {
  const a = buildActivity(sampleActivity(), {}, projects, { today: TODAY });
  assert.equal(a.status, 'fresh');
  assert.equal(a.updated, TODAY);
  assert.equal(a.heatSource, 'calendar');
  assert.equal(a.heat.private, null, 'the profile calendar cannot tell whether private counts are in it');
  assert.equal(a.heat.end, TODAY);
  assert.deepEqual([...a.days], [['2026-12-01', 4], ['2026-12-03', 2]]);
  assert.deepEqual(a.items.map(i => i.text.zh), ['阿法 · 1 個 commit', '貝塔 · 1 個 commit', '阿法 發布 v1.0.0', '阿法 · 3 個 commit']);
  assert.equal(a.items[3].text.en, 'Alpha · 3 commits');
  assert.equal(a.items[0].project.slug, 'alpha');
  assert.deepEqual(a.totals.map(t => [t.key, t.n]), [['commits30', 5], ['releases90', 1], ['activeRepos30', 2], ['repos', 2]]);
  assert.match(a.totals[0].hint.zh, /只算網站列出的公開 repo；資料日期 2026-12-05/);
  assert.deepEqual(a.liveFor(projects[0]).release, { tag: 'v1.0.0', url: `https://github.com/${OWNER}/alpha/releases/tag/v1.0.0`, date: '2026-12-01' });
  assert.equal(a.liveFor(projects[2]), null);
});

test('private calendar counts are labelled; without a calendar the heat map uses the public repos', () => {
  const raw = sampleActivity();
  raw.calendar.private = true;
  assert.equal(buildActivity(raw, {}, projects, { today: TODAY }).heat.private, true);
  raw.calendar = null;
  const a = buildActivity(raw, {}, projects, { today: TODAY });
  assert.equal(a.heatSource, 'repos');
  assert.deepEqual([...a.days], [['2026-12-01', 4], ['2026-12-03', 2]]);
});

test('a repo outside the allow-list never shows, even if the file names it', () => {
  const raw = sampleActivity([`${OWNER}/alpha`, `${OWNER}/secret`]);
  const a = buildActivity(raw, {}, projects, { today: TODAY });
  assert.ok(!JSON.stringify(a.items).includes('secret'));
  assert.equal(a.liveFor({ repo: `https://github.com/${OWNER}/secret` }), null);
  assert.ok(!JSON.stringify(a.week(0)).includes('secret'));
  const excluded = buildActivity(sampleActivity(), { exclude: [`${OWNER}/beta`] }, projects, { today: TODAY });
  assert.ok(excluded.items.every(i => i.repo !== `${OWNER}/beta`));
});

test('hide drops items and pin puts them first', () => {
  const a = buildActivity(sampleActivity(), { hide: [`commits:${OWNER}/beta:2026-12-03`], pin: [`release:${OWNER}/alpha:v1.0.0`] }, projects, { today: TODAY });
  assert.deepEqual(a.items.map(i => i.id), [`release:${OWNER}/alpha:v1.0.0`, `commits:${OWNER}/alpha:2026-12-03`, `commits:${OWNER}/alpha:2026-12-01`]);
});

test('focus: the owner\'s picks in their order with the newest line of each; unknown slugs dropped; no data, no date', () => {
  const a = buildActivity(sampleActivity(), { focus: ['beta', 'nope', 'local', 'alpha', 'beta'] }, projects, { today: TODAY });
  assert.deepEqual(a.focus.map(f => [f.project.slug, f.latest?.id ?? null]),
    [['beta', `commits:${OWNER}/beta:2026-12-03`], ['local', null], ['alpha', `commits:${OWNER}/alpha:2026-12-03`]]);
  // a release on the same day as commits is the line shown
  const day = [{ id: 'c', type: 'commits', date: '2026-12-03', project: projects[0] }, { id: 'r', type: 'release', date: '2026-12-03', project: projects[0] }];
  assert.equal(focusList(['alpha'], projects, day)[0].latest.id, 'r');
  // without activity data the picks are still there, with no invented date
  assert.deepEqual(buildActivity(null, { focus: ['alpha'] }, projects, { today: TODAY }).focus.map(f => [f.project.slug, f.latest]), [['alpha', null]]);
  assert.deepEqual(buildActivity(sampleActivity(), {}, projects, { today: TODAY }).focus, []);
  const many = Array.from({ length: MAX_FOCUS + 2 }, (_, i) => ({ slug: `p${i}`, title: { zh: 'x', en: 'x' } }));
  assert.equal(focusList(many.map(p => p.slug), many).length, MAX_FOCUS);
});

test('this week: numbers when fresh, only the written note when stale, nothing invented when missing', () => {
  const settings = { weeks: [{ week: '2026-W49', text: { zh: '寫測試', en: 'Writing tests' } }] };
  const week = buildActivity(sampleActivity(), settings, projects, { today: TODAY }).week(0);
  assert.deepEqual({ ...week, repos: week.repos.map(r => r.en) }, { week: '2026-W49', from: '2026-11-30', to: '2026-12-06', commits: 5, releases: 1, contributions: 6,
    private: null, repos: ['Alpha', 'Beta'], note: { zh: '寫測試', en: 'Writing tests' }, auto: true });

  const stale = buildActivity(sampleActivity(), settings, projects, { today: '2026-12-12' });
  assert.equal(stale.status, 'stale');
  assert.equal(stale.heat.end, TODAY, 'a stale heat map ends on the data date, not today');
  assert.deepEqual(stale.week(0), null, 'no numbers and no note for a week the data does not cover');
  assert.equal(stale.week(1).auto, false, 'week 49 ends after the data date, so only the note');
  assert.equal(buildActivity(sampleActivity(), {}, projects, { today: '2026-12-08' }).week(0), null);

  const missing = buildActivity(null, settings, projects, { today: TODAY });
  assert.equal(missing.status, 'missing');
  assert.deepEqual(missing.week(0), { week: '2026-W49', from: '2026-11-30', to: '2026-12-06', note: { zh: '寫測試', en: 'Writing tests' }, auto: false });
  assert.equal(buildActivity(null, {}, projects, { today: TODAY }).week(0), null);
});

test('missing, broken or old data falls back to the project added dates', () => {
  for (const raw of [null, { schema: 'activity/0' }, 'nonsense', sampleActivity(undefined, '2026-10-01')]) {
    const a = buildActivity(raw, undefined, projects, { today: TODAY });
    assert.equal(a.status, 'missing');
    assert.equal(a.heatSource, 'added');
    assert.equal(a.heat.end, null);
    assert.deepEqual([...a.days], [['2026-11-20', 2], ['2026-12-02', 1]]);
    assert.deepEqual(a.items, []);
    assert.deepEqual(a.totals, []);
    assert.equal(a.liveFor(projects[0]), null);
  }
  assert.equal(buildActivity(sampleActivity(undefined, '2026-11-05'), {}, projects, { today: TODAY }).status, 'stale', '30 days is still stale');
});

test('the now status shows only between since and until', () => {
  const now = { text: { zh: '在做', en: 'Doing' }, since: '2026-12-01', until: '2026-12-21' };
  assert.deepEqual(currentNow(now, TODAY), now);
  assert.equal(currentNow(now, '2026-12-22'), null, 'expired');
  assert.equal(currentNow(now, '2026-11-30'), null, 'not yet');
  assert.deepEqual(currentNow({ text: now.text }, TODAY), { text: now.text, since: null, until: null });
  assert.equal(currentNow({ text: { zh: '只有中文', en: '' } }, TODAY), null);
  assert.equal(buildActivity(null, { now }, projects, { today: '2026-12-22' }).now, null);
});

test('the home page draws 最近在忙 from site.activity.focus, with no work named in the layout', async () => {
  const { readFileSync } = await import('node:fs');
  const home = readFileSync(new URL('../layout/home.js', import.meta.url), 'utf8');
  assert.match(home, /act\.focus\.map\(focusRow\)/);
  assert.match(home, /focusTile && logTile\) logTile\.classList\.add\('r2'\)/, 'the log tile takes two rows beside it, so the grid has no hole');
  for (const slug of ['karastrum', 'musheefact', 'bookmark-tagger']) assert.ok(!home.includes(slug), `${slug} is data, not layout`);
});
