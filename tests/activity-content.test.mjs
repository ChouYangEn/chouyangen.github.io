// 「最近在做什麼」的格式檢查：site.json 的 activity 設定、data/activity.json。
import test from 'node:test';
import assert from 'node:assert/strict';
import { read, validate, validateActivity, format } from '../tools/content.mjs';
import { allowList, isoWeek, weekRange, repoOf, loginOf, dayIn } from '../core/activity.js';
import { OWNER, sampleActivity } from './fixtures/activity.mjs';

const fresh = () => [read('site'), read('projects')];
test('dates are cut in Taipei time and weeks follow ISO', () => {
  assert.equal(dayIn('2026-12-04T15:59:00Z'), '2026-12-04');
  assert.equal(dayIn('2026-12-04T16:00:00Z'), '2026-12-05');
  assert.equal(isoWeek('2026-12-05'), '2026-W49');
  assert.equal(isoWeek('2027-01-01'), '2026-W53');
  assert.equal(isoWeek('2024-12-30'), '2025-W01');
  assert.deepEqual(weekRange('2026-W49'), { from: '2026-11-30', to: '2026-12-06' });
  assert.equal(weekRange('2025-W53'), null, '2025 has 52 weeks');
  assert.equal(weekRange('2026-49'), null);
});

test('the allow-list is the project repos, minus exclude, plus extra names', () => {
  assert.equal(repoOf('https://github.com/a-b/c.d_e'), 'a-b/c.d_e');
  assert.equal(repoOf('https://github.com/a/b.git'), 'a/b');
  assert.equal(repoOf('https://github.com/a'), null);
  assert.equal(repoOf('http://github.com/a/b'), null);
  assert.equal(repoOf('https://example.com/a/b'), null);
  assert.equal(loginOf('https://github.com/someone/'), 'someone');
  const projects = [{ repo: 'https://github.com/x/One' }, { repo: 'https://github.com/x/two' }, { repo: null }, { repo: 'https://github.com/x/one' }];
  assert.deepEqual(allowList(undefined, projects).repos, ['x/One', 'x/two']);
  const list = allowList({ exclude: ['x/one'], repos: ['y/extra', 'bad name'] }, projects);
  assert.deepEqual(list.repos, ['x/two', 'y/extra']);
  assert.deepEqual(list.extra, ['y/extra']);
});

test('the current site has valid activity settings, and a full example passes', () => {
  const [site, data] = fresh();
  assert.deepEqual(validate(site, data), []);
  const repo = repoOf(data.projects.find(p => repoOf(p.repo)).repo);
  site.activity = {
    repos: [`${OWNER}/extra-repo`], exclude: [repo],
    now: { text: { zh: '在做', en: 'Doing' }, since: '2026-12-01', until: '2026-12-21' },
    weeks: [{ week: '2026-W49', text: { zh: '這週', en: 'This week' } }],
    hide: [`commits:${repo}:2026-12-03`], pin: [`release:${repo}:v1.0.0`],
  };
  assert.deepEqual(validate(site, data), []);
  assert.deepEqual(JSON.parse(format('site', site)), site);
});

test('bad activity settings give readable errors', () => {
  const [site, data] = fresh();
  site.activity = {
    repos: ['not a repo', 'https://github.com/a/b'], exclude: ['someone/not-a-project'],
    now: { text: { zh: '只有中文', en: '' }, since: '2026-12-21', until: '2026-12-01' },
    weeks: [{ week: '2026-W60', text: { zh: 'a', en: 'a' } }, { week: '2026-W49', text: { zh: 'a', en: 'a' } }, { week: '2026-W49', text: { zh: 'b', en: '' } }],
    hide: ['release with spaces'], pin: 'nope',
  };
  const errors = validate(site, data).join('\n');
  for (const part of ['額外的 repo「not a repo」要寫成「帳號/名稱」', '額外的 repo「https://github.com/a/b」', '不列的「someone/not-a-project」不在作品的原始碼裡',
    '「正在做」的中文和英文都要填', '到期日 2026-12-01 早於開始日 2026-12-21', '第 1 筆：週要像 2026-W49', '2026-W49 寫了兩次', '第 3 筆：中文和英文都要填',
    '藏起來的項目「release with spaces」格式不對', '釘選的項目要是一個文字清單']) assert.ok(errors.includes(part), part);
  site.activity = 'x';
  assert.match(validate(site, data).join('\n'), /activity 的格式壞了/);
});

test('activity.json: a valid file passes, private or unknown names do not', () => {
  const allowed = [`${OWNER}/alpha`, `${OWNER}/beta`];
  assert.deepEqual(validateActivity(sampleActivity(), allowed), []);
  assert.deepEqual(validateActivity(sampleActivity(), allowed.map(r => r.toUpperCase())), [], 'names compare without case');

  const leak = sampleActivity();
  leak.items.push({ id: `commits:${OWNER}/secret:2026-12-04`, type: 'commits', repo: `${OWNER}/secret`, count: 1, url: `https://github.com/${OWNER}/secret/commits`, date: '2026-12-04' });
  leak.repos[`${OWNER}/secret`] = leak.repos[`${OWNER}/beta`];
  leak.days[0].repos.push(`${OWNER}/secret`);
  const errors = validateActivity(leak, allowed);
  assert.equal(errors.filter(e => e.includes(`repo「${OWNER}/secret」不在允許清單裡`)).length, 3);

  const chatty = sampleActivity();
  chatty.items[0].titles = ['a commit message'];
  chatty.items[0].author = 'someone@example.com';
  chatty.when = '03:12';
  assert.equal(validateActivity(chatty, allowed).filter(e => e.includes('不認得的欄位')).length, 3);

  const broken = sampleActivity();
  Object.assign(broken, { schema: 'activity/0', generated: '2026-13-01', source: 'cloud' });
  broken.items[2].url = 'https://evil.example/x';
  broken.calendar.days.push({ date: '2026-12-02', count: 0 });
  assert.equal(validateActivity(broken, allowed).length, 5);
  assert.deepEqual(validateActivity(null, allowed), ['格式壞了']);
});
