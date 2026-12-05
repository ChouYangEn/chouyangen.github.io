// 抓 GitHub 上公開的活動，寫成 data/activity.json（「最近在做什麼」用）。只對外連到 GitHub，不開任何埠，不裝套件。
// 用法：node tools/activity.mjs [--local] [--out <檔案>]
//   --local：一律不帶 token（就算環境變數裡有也不帶），未登入每小時 60 次，一次大約用 30～50 次（所以一小時大約只能抓一次）。
//   只有在 GitHub Actions 裡（GITHUB_ACTIONS=true）而且沒加 --local 時，才讀 GITHUB_TOKEN。
// 範圍：允許清單裡的公開 repo（commit 只看預設分支、不算機器人）（作品的 repo − activity.exclude ＋ activity.repos），抓的當下不是公開的就整個略過、不寫名字。
// 不寫 commit 訊息、作者、時間（只有日期）、下載次數。紀錄只印數量。結束碼一律是 0；沒寫檔時會印原因，原本的檔案留著。
import { join, resolve } from 'node:path';
import { read, write, writeAtomic, format, validateActivity, FILES } from './content.mjs';
import { SCHEMA, WINDOW_DAYS, MAX_ITEMS, dayIn, addDays, allowList, loginOf } from '../core/activity.js';

export const API = 'https://api.github.com';
const PROFILE = 'https://github.com';
/** 每個 repo 的 commit 最多翻幾頁（一頁 100 個）；超過就在 totals.partial 標「至少」。 */
export const MAX_COMMIT_PAGES = 10;
const MAX_RELEASE_PAGES = 3;

class RateLimited extends Error {}
class Skip extends Error {}

/** Link 標頭裡的下一頁；只跟 api.github.com 的網址。 */
export const nextLink = header => {
  const m = typeof header === 'string' && header.match(/<([^>]+)>;\s*rel="next"/);
  return m && m[1].startsWith(`${API}/`) ? m[1] : null;
};

function client({ token, fetch }) {
  let requests = 0;
  const headers = (accept, auth) => ({ Accept: accept, 'User-Agent': 'portfolio-activity', ...(auth && token && { Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' }) });
  async function call(url, { accept = 'application/vnd.github+json', auth = true, method = 'GET', body } = {}) {
    requests++;
    const res = await fetch(url, { method, body, headers: { ...headers(accept, auth), ...(body && { 'Content-Type': 'application/json' }) } });
    if ((res.status === 403 || res.status === 429) && (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after'))) throw new RateLimited();
    return res;
  }
  async function json(url, options) {
    const res = await call(url.startsWith('https://') ? url : API + url, options);
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    return { body: await res.json(), next: nextLink(res.headers.get('link')) };
  }
  /** 照 Link 標頭一路翻頁，最多 max 頁；stop(這一頁) 為真就不再翻。 */
  async function paged(path, max, stop = () => false) {
    const all = [];
    let url = API + path, pages = 0;
    while (url) {
      if (pages === max) return { all, truncated: true };
      const { body, next } = await json(url);
      pages++;
      if (!Array.isArray(body)) throw new Error('not a list');
      all.push(...body);
      if (stop(body)) break;
      url = next;
    }
    return { all, truncated: false };
  }
  return { call, json, paged, get requests() { return requests; } };
}

/** 一個 repo：基本資料、最新版本、窗口內的 release、每天的 commit 數。不是公開的丟 Skip。 */
async function repoActivity(c, repo, { from, today }) {
  const { body: info } = await c.json(`/repos/${repo}`);
  if (info?.private !== false || (info.visibility && info.visibility !== 'public')) throw new Skip();
  const url = `https://github.com/${repo}`;
  const rel = await c.paged(`/repos/${repo}/releases?per_page=100`, MAX_RELEASE_PAGES,
    page => page.some(r => typeof r?.published_at === 'string' && dayIn(r.published_at) < from));
  const releases = rel.all
    .filter(r => r && !r.draft && !r.prerelease && typeof r.tag_name === 'string' && r.tag_name && r.tag_name.length <= 100 && typeof r.published_at === 'string')
    .map(r => ({ tag: r.tag_name, url: `${url}/releases/tag/${encodeURIComponent(r.tag_name)}`, date: dayIn(r.published_at) }));
  const since = new Date(`${from}T00:00:00+08:00`).toISOString();
  let commits;
  try {
    commits = await c.paged(`/repos/${repo}/commits?since=${encodeURIComponent(since)}&per_page=100`, MAX_COMMIT_PAGES);
  } catch (error) {
    if (error.status !== 409) throw error;   // 409：空的 repo，當作沒有 commit
    commits = { all: [], truncated: false };
  }
  const perDay = new Map();
  for (const item of commits.all) {
    if (isBot(item)) continue;
    const when = item?.commit?.author?.date ?? item?.commit?.committer?.date;
    if (typeof when !== 'string') continue;
    const day = dayIn(when);
    if (day >= from && day <= today) perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  return {
    repo, perDay, truncated: commits.truncated,
    releases: releases.filter(r => r.date >= from && r.date <= today),
    info: { url, stars: Number.isSafeInteger(info.stargazers_count) ? info.stargazers_count : 0,
      pushedAt: typeof info.pushed_at === 'string' ? dayIn(info.pushed_at) : null, archived: info.archived === true, release: releases[0] ?? null },
  };
}

/** 機器人的 commit（例如 github-actions[bot]）不算。不用 author 過濾：commit 的身分不一定對得到個人頁的帳號。 */
const isBot = item => item?.author?.type === 'Bot' || /[bot]$/i.test(item?.author?.login ?? '') || /[bot]$/i.test(item?.commit?.author?.name ?? '');

const GRAPHQL = `query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) { contributionsCollection(from: $from, to: $to) {
    restrictedContributionsCount
    contributionCalendar { weeks { contributionDays { date contributionCount } } } } } }`;

/** 個人頁的貢獻日曆（HTML）：每一格的 id → 日期，tool-tip 的 for → 次數。找不到格子就丟錯（頁面格式變了）。 */
export function parseProfileCalendar(html) {
  const dates = new Map();
  for (const [tag] of html.matchAll(/<td\b[^>]*>/g)) {
    const date = tag.match(/\bdata-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    if (date && id) dates.set(id, date);
  }
  if (!dates.size) throw new Error('no calendar cells');
  const days = new Map();
  for (const [, id, text] of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const n = Number(text.match(/^\s*([\d,]+) contributions? on/)?.[1].replace(/,/g, ''));
    if (dates.has(id) && n > 0) days.set(dates.get(id), n);
  }
  return days;
}

/**
 * 貢獻日曆（含私人 repo 的次數，前提是擁有者在 GitHub 個人頁設定裡打開「Private contributions」；只有數字，沒有名稱）。
 * 有 token 先試 GraphQL（看得到 restrictedContributionsCount，才知道有沒有算進私人次數）；不行就讀公開的個人頁日曆（不知道有沒有含私人次數）。
 */
async function contributionCalendar(c, { login, token, from, today }) {
  if (!login) return null;
  const keep = days => [...days].filter(([d, n]) => d >= from && d <= today && n > 0).sort(([a], [b]) => a < b ? -1 : 1).map(([date, count]) => ({ date, count }));
  if (token) {
    try {
      const variables = { login, from: new Date(`${from}T00:00:00+08:00`).toISOString(), to: new Date(`${today}T23:59:59+08:00`).toISOString() };
      const { body } = await c.json(`${API}/graphql`, { method: 'POST', body: JSON.stringify({ query: GRAPHQL, variables }) });
      const collection = body?.data?.user?.contributionsCollection;
      const weeks = collection?.contributionCalendar?.weeks;
      if (!Array.isArray(weeks) || body.errors) throw new Error('no calendar');
      const days = new Map(weeks.flatMap(w => w.contributionDays ?? []).map(d => [d.date, d.contributionCount]));
      return { from: 'graphql', private: Number(collection.restrictedContributionsCount) > 0, days: keep(days) };
    } catch (error) {
      if (error instanceof RateLimited) throw error;
    }
  }
  try {
    const res = await c.call(`${PROFILE}/users/${encodeURIComponent(login)}/contributions`, { accept: 'text/html', auth: false });
    if (!res.ok) return null;
    return { from: 'profile', private: null, days: keep(parseProfileCalendar(await res.text())) };
  } catch (error) {
    if (error instanceof RateLimited) throw error;
    return null;
  }
}

/**
 * 抓一次，回傳 { activity, stats }。activity 是要寫進 data/activity.json 的內容；什麼都沒抓到時是 null。
 * site、data 是 site.json 與 lab-projects.json 的內容；token 為 null 時不帶任何身分。
 */
export async function collect({ site, data, token = null, fetch = globalThis.fetch, today = new Date(), source = 'local' }) {
  const c = client({ token, fetch });
  const end = typeof today === 'string' ? today : dayIn(today);
  const from = addDays(end, -(WINDOW_DAYS - 1));
  const allow = allowList(site.activity, data.projects);
  const login = loginOf(site.github);
  const results = [];
  let failed = 0;
  for (const repo of allow.repos) {
    try { results.push(await repoActivity(c, repo, { from, today: end })); } catch (error) {
      if (error instanceof RateLimited) throw error;
      failed++;
    }
  }
  const calendar = await contributionCalendar(c, { login, token, from, today: end });
  const stats = { repos: allow.repos.length, fetched: results.length, failed, extra: allow.extra.length, calendar: calendar?.from ?? null, requests: c.requests };
  if (!results.length && !calendar) return { activity: null, stats };

  const byDay = new Map();
  const day = d => byDay.get(d) ?? byDay.set(d, { date: d, commits: 0, releases: 0, repos: new Set() }).get(d);
  const items = [];
  for (const r of results) {
    for (const [d, n] of r.perDay) {
      Object.assign(day(d), { commits: day(d).commits + n }).repos.add(r.repo);
      items.push({ id: `commits:${r.repo}:${d}`, type: 'commits', repo: r.repo, count: n, url: `https://github.com/${r.repo}/commits`, date: d });
    }
    for (const rel of r.releases) {
      Object.assign(day(rel.date), { releases: day(rel.date).releases + 1 }).repos.add(r.repo);
      items.push({ id: `release:${r.repo}:${rel.tag}`, type: 'release', repo: r.repo, tag: rel.tag, url: rel.url, date: rel.date });
    }
  }
  const within = (d, n) => d >= addDays(end, -(n - 1));
  const days = [...byDay.values()].sort((a, b) => a.date < b.date ? -1 : 1).map(d => ({ ...d, repos: [...d.repos].sort() }));
  items.sort((a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.type !== b.type ? (a.type === 'release' ? -1 : 1) : a.repo.localeCompare(b.repo));
  const activity = {
    schema: SCHEMA, generated: end, source, window: { from, to: end }, calendar,
    days, items: items.slice(0, MAX_ITEMS),
    repos: Object.fromEntries(results.map(r => [r.repo, r.info])),
    totals: {
      commits30: days.filter(d => within(d.date, 30)).reduce((n, d) => n + d.commits, 0),
      releases90: days.filter(d => within(d.date, 90)).reduce((n, d) => n + d.releases, 0),
      activeRepos30: new Set(days.filter(d => within(d.date, 30)).flatMap(d => d.repos)).size,
      repos: results.length,
      partial: results.some(r => r.truncated),
    },
    errors: failed,
  };
  return { activity, stats };
}

/**
 * 抓一次並寫檔（先寫暫存檔再改名）。local 為 true 時一律不帶 token；否則只有在 GitHub Actions 裡才讀 GITHUB_TOKEN。
 * 回傳 { written, file, message, stats }；message 只有數量，可以直接印出來。
 */
export async function refresh({ root = '.', local = true, out, fetch = globalThis.fetch, today = new Date(), env = process.env } = {}) {
  const inActions = env.GITHUB_ACTIONS === 'true';
  const token = !local && inActions ? env.GITHUB_TOKEN || null : null;
  const file = out ? resolve(out) : join(root, FILES.activity);
  const site = read('site', root), data = read('projects', root);
  let result;
  try {
    result = await collect({ site, data, token, fetch, today, source: !local && inActions ? 'actions' : 'local' });
  } catch (error) {
    if (error instanceof RateLimited) return { written: false, file, message: 'GitHub 的次數用完了，這次沒有更新（原本的檔案留著）。未登入每小時 60 次，晚一點再試。', stats: null };
    throw error;
  }
  const { activity, stats } = result;
  const counts = `${stats.fetched}/${stats.repos} 個 repo，失敗 ${stats.failed} 個，日曆：${stats.calendar ?? '沒有'}，額外的 repo ${stats.extra} 個，呼叫 ${stats.requests} 次`;
  if (!activity) return { written: false, file, message: `什麼都沒抓到，這次沒有更新（原本的檔案留著）。${counts}`, stats };
  const errors = validateActivity(activity, allowList(site.activity, data.projects).repos);
  if (errors.length) return { written: false, file, message: `產生的資料沒通過檢查（${errors.length} 個問題），這次沒有更新。${counts}`, stats };
  if (out) writeAtomic(file, format('activity', activity));
  else write('activity', activity, root);
  return { written: true, file, message: `更新好了：${counts}`, stats };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--out');
  try {
    const { message } = await refresh({ root: join(import.meta.dirname, '..'), local: args.includes('--local'), out: at >= 0 ? args[at + 1] : undefined });
    console.log(`activity: ${message}`);
  } catch {
    console.log('activity: 出了點問題，這次沒有更新（原本的檔案留著）。');   // 不印錯誤內容：紀錄是公開的
  }
  process.exitCode = 0;
}
