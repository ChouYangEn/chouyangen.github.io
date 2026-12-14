// tools/content.mjs 的一部分（純搬移，邏輯沒改）：data/activity.json（機器產生的最近動態）的檢查。
// 對外請一律從 tools/content.mjs import；這個檔的切法見 docs/handoff/20261214-architecture-refactor.md。
import { SCHEMA, ITEM_ID, MAX_ITEMS } from '../../core/activity.js';
import { isObject, isDay, lowerSet } from './shared.mjs';

/**
 * data/activity.json（機器產生）的檢查：格式對、只有允許清單裡的 repo、沒有多出來的欄位（例如 commit 訊息）。
 * allowed 是允許清單（帳號/名稱）。回傳錯誤清單。
 */
export function validateActivity(raw, allowed) {
  const errors = [];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (!isObject(raw)) return ['格式壞了'];
  const ok = lowerSet(allowed);
  const known = (v, keys, at) => { for (const k of Object.keys(v)) bad(keys.includes(k), `${at}：不認得的欄位「${k}」`); };
  const int = v => Number.isSafeInteger(v) && v >= 0;
  const repoOk = (r, at) => bad(typeof r === 'string' && ok.has(r.toLowerCase()), `${at}：repo「${String(r).slice(0, 100)}」不在允許清單裡`);
  const ghUrl = (u, r, at) => bad(typeof u === 'string' && typeof r === 'string' && u.toLowerCase().startsWith(`https://github.com/${r.toLowerCase()}`), `${at}：網址要是這個 repo 在 GitHub 上的網址`);
  known(raw, ['schema', 'generated', 'source', 'window', 'calendar', 'days', 'items', 'repos', 'totals', 'errors'], '最上層');
  bad(raw.schema === SCHEMA, `schema 要是 ${SCHEMA}`);
  bad(isDay(raw.generated), 'generated 要是日期（YYYY-MM-DD）');
  bad(['actions', 'local'].includes(raw.source), 'source 要是 actions 或 local');
  if (!isObject(raw.window) || !isDay(raw.window.from) || !isDay(raw.window.to) || raw.window.from > raw.window.to) errors.push('window 要是 { from, to } 兩個日期');
  else known(raw.window, ['from', 'to'], 'window');
  if (raw.calendar !== null) {
    const c = raw.calendar;
    if (!isObject(c)) errors.push('calendar 要是 null 或 { from, private, days }');
    else {
      known(c, ['from', 'private', 'days'], 'calendar');
      bad(['graphql', 'profile'].includes(c.from), 'calendar.from 要是 graphql 或 profile');
      bad(c.private === null || typeof c.private === 'boolean', 'calendar.private 要是 true、false 或 null');
      if (!Array.isArray(c.days)) errors.push('calendar.days 要是清單');
      else for (const d of c.days) {
        if (!isObject(d)) { errors.push('calendar.days 有一筆格式壞了'); continue; }
        known(d, ['date', 'count'], 'calendar.days');
        bad(isDay(d.date) && int(d.count) && d.count > 0, 'calendar.days 每筆要是 { date, count }，count 大於 0');
      }
    }
  }
  if (!Array.isArray(raw.days)) errors.push('days 要是清單');
  else for (const d of raw.days) {
    if (!isObject(d)) { errors.push('days 有一筆格式壞了'); continue; }
    known(d, ['date', 'commits', 'releases', 'repos'], 'days');
    bad(isDay(d.date) && int(d.commits) && int(d.releases), 'days 每筆要有 date、commits、releases');
    if (!Array.isArray(d.repos)) errors.push('days.repos 要是清單');
    else d.repos.forEach(r => repoOk(r, `days ${d.date}`));
  }
  if (!Array.isArray(raw.items)) errors.push('items 要是清單');
  else {
    bad(raw.items.length <= MAX_ITEMS, `items 最多 ${MAX_ITEMS} 筆`);
    for (const i of raw.items) {
      if (!isObject(i)) { errors.push('items 有一筆格式壞了'); continue; }
      const at = `items ${String(i.id).slice(0, 120)}`;
      known(i, i.type === 'release' ? ['id', 'type', 'repo', 'tag', 'url', 'date'] : ['id', 'type', 'repo', 'count', 'url', 'date'], at);
      bad(typeof i.id === 'string' && ITEM_ID.test(i.id) && i.id.startsWith(`${i.type}:${i.repo}:`), `${at}：id 格式不對`);
      bad(['release', 'commits'].includes(i.type), `${at}：type 要是 release 或 commits`);
      repoOk(i.repo, at);
      ghUrl(i.url, i.repo, at);
      bad(isDay(i.date), `${at}：date 要是日期`);
      if (i.type === 'release') bad(typeof i.tag === 'string' && i.tag.length > 0 && i.tag.length <= 100, `${at}：tag 不對`);
      if (i.type === 'commits') bad(int(i.count) && i.count > 0, `${at}：count 要大於 0`);
    }
  }
  if (!isObject(raw.repos)) errors.push('repos 要是 { "帳號/名稱": {…} }');
  else for (const [r, v] of Object.entries(raw.repos)) {
    const at = `repos ${r.slice(0, 100)}`;
    repoOk(r, at);
    if (!isObject(v)) { errors.push(`${at}：格式壞了`); continue; }
    known(v, ['url', 'stars', 'pushedAt', 'archived', 'release'], at);
    ghUrl(v.url, r, at);
    bad(int(v.stars), `${at}：stars 要是數字`);
    bad(v.pushedAt === null || isDay(v.pushedAt), `${at}：pushedAt 要是日期或 null`);
    bad(typeof v.archived === 'boolean', `${at}：archived 要是 true 或 false`);
    if (v.release !== null) {
      if (!isObject(v.release)) errors.push(`${at}：release 要是 null 或 { tag, url, date }`);
      else {
        known(v.release, ['tag', 'url', 'date'], `${at} release`);
        bad(typeof v.release.tag === 'string' && v.release.tag.length > 0 && v.release.tag.length <= 100 && isDay(v.release.date), `${at}：release 要有 tag 與 date`);
        ghUrl(v.release.url, r, `${at} release`);
      }
    }
  }
  if (!isObject(raw.totals)) errors.push('totals 格式壞了');
  else {
    known(raw.totals, ['commits30', 'releases90', 'activeRepos30', 'repos', 'partial'], 'totals');
    bad(['commits30', 'releases90', 'activeRepos30', 'repos'].every(k => int(raw.totals[k])) && typeof raw.totals.partial === 'boolean', 'totals 的數字不對');
  }
  bad(int(raw.errors), 'errors 要是數字');
  return errors;
}
