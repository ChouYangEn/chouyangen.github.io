// 測試用的假資料（帳號、repo 都是假的）。
export const OWNER = 'someone';

/** 一份格式正確的 activity.json（假資料）。 */
export function sampleActivity(repos = [`${OWNER}/alpha`, `${OWNER}/beta`], generated = '2026-12-05') {
  const [a, b] = repos;
  return {
    schema: 'activity/1', generated, source: 'local', window: { from: '2026-09-06', to: generated },
    calendar: { from: 'profile', private: null, days: [{ date: '2026-12-01', count: 4 }, { date: '2026-12-03', count: 2 }] },
    days: [{ date: '2026-12-01', commits: 3, releases: 1, repos: [a] }, { date: '2026-12-03', commits: 2, releases: 0, repos: [a, b] }],
    items: [
      { id: `commits:${a}:2026-12-03`, type: 'commits', repo: a, count: 1, url: `https://github.com/${a}/commits`, date: '2026-12-03' },
      { id: `commits:${b}:2026-12-03`, type: 'commits', repo: b, count: 1, url: `https://github.com/${b}/commits`, date: '2026-12-03' },
      { id: `release:${a}:v1.0.0`, type: 'release', repo: a, tag: 'v1.0.0', url: `https://github.com/${a}/releases/tag/v1.0.0`, date: '2026-12-01' },
      { id: `commits:${a}:2026-12-01`, type: 'commits', repo: a, count: 3, url: `https://github.com/${a}/commits`, date: '2026-12-01' },
    ],
    repos: {
      [a]: { url: `https://github.com/${a}`, stars: 12, pushedAt: '2026-12-03', archived: false, release: { tag: 'v1.0.0', url: `https://github.com/${a}/releases/tag/v1.0.0`, date: '2026-12-01' } },
      [b]: { url: `https://github.com/${b}`, stars: 0, pushedAt: '2026-12-03', archived: false, release: null },
    },
    totals: { commits30: 5, releases90: 1, activeRepos30: 2, repos: 2, partial: false },
    errors: 0,
  };
}
