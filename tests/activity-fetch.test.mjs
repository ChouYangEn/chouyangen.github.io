// tools/activity.mjs：用假的 fetch（不連網路）測允許清單、private 略過、翻頁、日曆、token 什麼時候帶、寫檔。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { collect, refresh, parseProfileCalendar, nextLink, API, MAX_COMMIT_PAGES } from '../tools/activity.mjs';
import { validateActivity } from '../tools/content.mjs';
import { OWNER } from './fixtures/activity.mjs';

const TODAY = '2026-12-05';
const site = (activity) => ({ github: `https://github.com/${OWNER}`, activity, pages: [] });
const projects = (...names) => ({ projects: names.map(n => ({ repo: `https://github.com/${OWNER}/${n}` })) });
const commit = when => ({ sha: 'x', commit: { message: 'secret plans', author: { name: 'n', email: 'me@example.com', date: when } } });
const profileHtml = days => '<table>' + days.map(([date, n], i) =>
  `<td tabindex="0" data-ix="${i}" data-date="${date}" id="day-${i}" data-level="1" class="ContributionCalendar-day"></td>` +
  `<tool-tip id="t${i}" for="day-${i}" class="sr-only">${n ? `${n.toLocaleString('en')} contribution${n === 1 ? '' : 's'}` : 'No contributions'} on Some day.</tool-tip>`).join('') + '</table>';

/** 假的 GitHub：routes 是 { 'GET /repos/a/b': 回應 }；回應可以是物件、{ status, body, headers }、或函式。記下每一次呼叫。 */
function fakeGitHub(routes) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ url, method, headers: init.headers ?? {}, body: init.body });
    const path = url.startsWith(API) ? url.slice(API.length) : url;
    const key = Object.keys(routes).find(k => { const [m, p] = k.split(' '); return m === method && (path === p || path.startsWith(p + '?') || path.startsWith(p + '&')); });
    let reply = key ? routes[key] : { status: 404, body: { message: 'Not Found' } };
    if (typeof reply === 'function') reply = reply(url, init);
    if (!reply || !('status' in reply)) reply = { status: 200, body: reply };
    const headers = new Headers(reply.headers ?? {});
    return { ok: reply.status < 300, status: reply.status, headers,
      json: async () => reply.body, text: async () => typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body) };
  };
  return { fetch, calls };
}

const publicRepo = (stars = 1) => ({ private: false, visibility: 'public', stargazers_count: stars, pushed_at: '2026-12-04T20:00:00Z', archived: false });

test('only allow-listed public repos appear; private, missing and unknown repos leave no name', async () => {
  const gh = fakeGitHub({
    [`GET /repos/${OWNER}/alpha`]: publicRepo(5),
    [`GET /repos/${OWNER}/alpha/releases`]: [
      { tag_name: 'v2.0.0-rc', prerelease: true, draft: false, published_at: '2026-12-04T01:00:00Z' },
      { tag_name: 'v1.1.0', prerelease: false, draft: false, published_at: '2026-12-01T17:00:00Z' },   // 台灣是 12/02
      { tag_name: 'draft', draft: true, published_at: null },
      { tag_name: 'v0.1.0', prerelease: false, draft: false, published_at: '2026-01-01T00:00:00Z' },
    ],
    [`GET /repos/${OWNER}/alpha/commits`]: [commit('2026-12-04T16:30:00Z'), commit('2026-12-04T15:00:00Z'), commit('2026-12-03T01:00:00Z'),
      { ...commit('2026-12-04T01:00:00Z'), author: { login: 'github-actions[bot]', type: 'Bot' } }],
    [`GET /repos/${OWNER}/hidden`]: { ...publicRepo(), private: true, visibility: 'private' },
    [`GET /repos/${OWNER}/hidden/releases`]: [{ tag_name: 'v9', published_at: '2026-12-04T00:00:00Z' }],
    [`GET /repos/${OWNER}/empty`]: publicRepo(0),
    [`GET /repos/${OWNER}/empty/releases`]: [],
    [`GET /repos/${OWNER}/empty/commits`]: { status: 409, body: { message: 'Git Repository is empty.' } },
    [`GET /repos/${OWNER}/unlisted`]: publicRepo(),
    'GET https://github.com/users/someone/contributions': { status: 200, body: profileHtml([['2026-12-04', 3], ['2026-12-03', 0], ['2026-01-01', 7]]) },
  });
  const { activity, stats } = await collect({ site: site(), data: projects('alpha', 'hidden', 'gone', 'empty'), fetch: gh.fetch, today: TODAY });
  const text = JSON.stringify(activity);
  for (const word of ['hidden', 'gone', 'unlisted', 'secret plans', 'example.com', 'v9', 'v2.0.0-rc', '"draft"']) assert.ok(!text.includes(word), word);
  assert.ok(!gh.calls.some(c => c.url.includes('unlisted')), 'repos outside the allow-list are never fetched');
  assert.deepEqual(stats, { repos: 4, fetched: 2, failed: 2, extra: 0, calendar: 'profile', requests: gh.calls.length });
  assert.equal(activity.errors, 2);
  assert.deepEqual(Object.keys(activity.repos), [`${OWNER}/alpha`, `${OWNER}/empty`]);
  assert.deepEqual(activity.repos[`${OWNER}/alpha`], { url: `https://github.com/${OWNER}/alpha`, stars: 5, pushedAt: '2026-12-05', archived: false,
    release: { tag: 'v1.1.0', url: `https://github.com/${OWNER}/alpha/releases/tag/v1.1.0`, date: '2026-12-02' } });
  assert.deepEqual(activity.days, [
    { date: '2026-12-02', commits: 0, releases: 1, repos: [`${OWNER}/alpha`] },
    { date: '2026-12-03', commits: 1, releases: 0, repos: [`${OWNER}/alpha`] },
    { date: '2026-12-04', commits: 1, releases: 0, repos: [`${OWNER}/alpha`] },
    { date: '2026-12-05', commits: 1, releases: 0, repos: [`${OWNER}/alpha`] },
  ], 'days are cut in Taipei time');
  assert.deepEqual(activity.items.map(i => i.id), [`commits:${OWNER}/alpha:2026-12-05`, `commits:${OWNER}/alpha:2026-12-04`, `commits:${OWNER}/alpha:2026-12-03`, `release:${OWNER}/alpha:v1.1.0`]);
  assert.deepEqual(activity.calendar, { from: 'profile', private: null, days: [{ date: '2026-12-04', count: 3 }] }, 'calendar keeps only the window');
  assert.deepEqual(activity.totals, { commits30: 3, releases90: 1, activeRepos30: 1, repos: 2, partial: false });
  assert.deepEqual(activity.window, { from: '2026-09-06', to: TODAY });
  assert.deepEqual(validateActivity(activity, [`${OWNER}/alpha`, `${OWNER}/empty`]), []);
  const commitsCall = gh.calls.find(c => c.url.includes('/commits?'));
  assert.match(commitsCall.url, /since=2026-09-05T16%3A00%3A00\.000Z/);
  assert.doesNotMatch(commitsCall.url, /author=/, 'bots are dropped instead of filtering by author');
});

test('commits are paged by the Link header, up to a limit, and then marked partial', async () => {
  let served = 0;
  const page = n => ({ status: 200, body: Array.from({ length: 100 }, () => commit('2026-12-01T03:00:00Z')),
    headers: { link: `<${API}/repos/${OWNER}/busy/commits?page=${n + 1}>; rel="next", <https://evil.example/x>; rel="last"` } });
  const gh = fakeGitHub({
    [`GET /repos/${OWNER}/busy`]: publicRepo(),
    [`GET /repos/${OWNER}/busy/releases`]: [],
    [`GET /repos/${OWNER}/busy/commits`]: () => page(++served),
  });
  const { activity } = await collect({ site: { activity: null, pages: [] }, data: projects('busy'), fetch: gh.fetch, today: TODAY });
  assert.equal(served, MAX_COMMIT_PAGES);
  assert.equal(activity.totals.commits30, MAX_COMMIT_PAGES * 100);
  assert.equal(activity.totals.partial, true);
  assert.ok(!gh.calls.some(c => c.url.includes('evil.example')));
  assert.equal(activity.calendar, null);

  assert.equal(nextLink(`<${API}/x?page=2>; rel="next"`), `${API}/x?page=2`);
  assert.equal(nextLink('<https://evil.example/x>; rel="next"'), null);
  assert.equal(nextLink(null), null);
});

test('with a token, the calendar comes from GraphQL and says whether private counts are in it', async () => {
  for (const [restricted, expected] of [[4, true], [0, false]]) {
    const gh = fakeGitHub({
      'POST /graphql': { data: { user: { contributionsCollection: { restrictedContributionsCount: restricted, contributionCalendar: { weeks: [
        { contributionDays: [{ date: '2026-11-30', contributionCount: 2 }, { date: '2026-12-01', contributionCount: 0 }] },
        { contributionDays: [{ date: '2026-12-04', contributionCount: 6 }] }] } } } } },
    });
    const { activity } = await collect({ site: site(), data: projects(), token: 'test-token', fetch: gh.fetch, today: TODAY, source: 'actions' });
    assert.deepEqual(activity.calendar, { from: 'graphql', private: expected, days: [{ date: '2026-11-30', count: 2 }, { date: '2026-12-04', count: 6 }] });
    const call = gh.calls.find(c => c.method === 'POST');
    assert.equal(call.headers.Authorization, 'Bearer test-token');
    assert.equal(JSON.parse(call.body).variables.login, OWNER);
  }
  // GraphQL refuses: fall back to the profile calendar, which never gets the token
  const gh = fakeGitHub({
    'POST /graphql': { status: 401, body: { message: 'Bad credentials' } },
    'GET https://github.com/users/someone/contributions': { status: 200, body: profileHtml([['2026-12-04', 1234]]) },
  });
  const { activity } = await collect({ site: site(), data: projects(), token: 'test-token', fetch: gh.fetch, today: TODAY });
  assert.deepEqual(activity.calendar, { from: 'profile', private: null, days: [{ date: '2026-12-04', count: 1234 }] });
  assert.equal(gh.calls.find(c => c.url.startsWith('https://github.com/')).headers.Authorization, undefined);
});

test('the profile calendar parser reads cells and tooltips, and refuses a page without cells', () => {
  const days = parseProfileCalendar(profileHtml([['2026-12-01', 1], ['2026-12-02', 0], ['2026-12-03', 12]]));
  assert.deepEqual([...days], [['2026-12-01', 1], ['2026-12-03', 12]]);
  assert.throws(() => parseProfileCalendar('<html>changed</html>'));
});

function siteCopy() {
  const root = mkdtempSync(join(tmpdir(), 'activity-'));
  mkdirSync(join(root, 'data'));
  writeFileSync(join(root, 'data/site.json'), JSON.stringify(site({ repos: [] })));
  writeFileSync(join(root, 'data/lab-projects.json'), JSON.stringify({ categories: {}, ...projects('alpha') }));
  return root;
}
const alphaOnly = () => fakeGitHub({
  [`GET /repos/${OWNER}/alpha`]: publicRepo(),
  [`GET /repos/${OWNER}/alpha/releases`]: [],
  [`GET /repos/${OWNER}/alpha/commits`]: [commit('2026-12-04T03:00:00Z')],
});

test('refresh never sends a token locally, and only reads GITHUB_TOKEN inside Actions', async () => {
  const root = siteCopy();
  try {
    for (const [local, env, sent, source] of [
      [true, { GITHUB_ACTIONS: 'true', GITHUB_TOKEN: 'ci-token' }, false, 'local'],
      [false, { GITHUB_TOKEN: 'personal-token' }, false, 'local'],
      [false, { GITHUB_ACTIONS: 'true', GITHUB_TOKEN: 'ci-token' }, true, 'actions'],
    ]) {
      const gh = alphaOnly();
      const result = await refresh({ root, local, env, fetch: gh.fetch, today: TODAY });
      assert.equal(result.written, true);
      assert.equal(gh.calls.some(c => c.headers.Authorization), sent, JSON.stringify(env));
      const file = JSON.parse(readFileSync(join(root, 'data/activity.json'), 'utf8'));
      assert.equal(file.source, source);
      assert.doesNotMatch(result.message, /alpha|token/i, 'the log has counts only');
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('refresh keeps the old file when nothing was fetched or the rate limit is hit', async () => {
  const root = siteCopy();
  try {
    writeFileSync(join(root, 'data/activity.json'), 'old');
    const down = fakeGitHub({});
    let result = await refresh({ root, fetch: down.fetch, today: TODAY });
    assert.equal(result.written, false);
    assert.match(result.message, /什麼都沒抓到/);
    const limited = fakeGitHub({ [`GET /repos/${OWNER}/alpha`]: { status: 403, body: {}, headers: { 'x-ratelimit-remaining': '0' } } });
    result = await refresh({ root, fetch: limited.fetch, today: TODAY });
    assert.equal(result.written, false);
    assert.match(result.message, /次數用完了/);
    assert.equal(readFileSync(join(root, 'data/activity.json'), 'utf8'), 'old');
    const out = join(root, 'trial.json');
    result = await refresh({ root, out, fetch: alphaOnly().fetch, today: TODAY });
    assert.ok(result.written && existsSync(out));
    assert.equal(readFileSync(join(root, 'data/activity.json'), 'utf8'), 'old', '--out leaves data/activity.json alone');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
