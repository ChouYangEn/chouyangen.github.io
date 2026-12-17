// tools/content.mjs 的一部分（純搬移，邏輯沒改）：文章（data/posts.json、posts/*.md）、專欄（data/columns.json）與日誌（data/log.json）的檢查。
// 對外請一律從 tools/content.mjs import；這個檔的切法見 docs/handoff/20261214-architecture-refactor.md。
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { KINDS, STATUSES, LANGS, ADR_KEYS } from '../../core/posts.js';
import { parseMarkdown, quotedText, headings, textLength, safeHref, safeSrc } from '../../core/markdown.js';
import { SERIES_STATUSES } from '../../core/columns.js';
import { POSTS_DIR, QUOTE_LIMIT, SLUG } from './files.mjs';
import { both, isRemote, isObject, list, pairOk, zhOr, isDay, zhFirst, topicIdsOf, localChecker, inlineNodes } from './shared.mjs';
import { reserved } from './apps.mjs';

/**
 * data/posts.json 與 posts/ 裡的正文。回傳 { errors, warnings }：errors 要修好才能發布，warnings 是提醒（例如精選筆記的引文太長）。
 * site／data 是 site.json 與 lab-projects.json（主題、作品代號要對得上）。格式說明在 core/README.md。
 */
export function validatePosts(raw, site, data, root = '.') {
  const errors = [], warnings = [];
  if (!isObject(raw) || !Array.isArray(raw.posts)) return { errors: ['格式壞了：要是 { "posts": [ … ] }'], warnings };
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const warn = (ok, message) => { if (!ok) warnings.push(message); };
  const local = localChecker(root, errors);
  const topics = topicIdsOf(site);
  const projects = new Set(list(data?.projects).filter(isObject).map(p => p.slug));
  const ids = new Set(raw.posts.filter(isObject).map(p => p.id));
  const seen = new Set(), hashes = new Set();
  for (const [i, p] of raw.posts.entries()) {
    if (!isObject(p)) { errors.push(`第 ${i + 1} 篇文章：格式壞了`); continue; }
    const at = `文章「${zhOr(p.title, p.id ?? `第 ${i + 1} 篇`)}」`;
    bad(typeof p.id === 'string' && SLUG.test(p.id) && !reserved(p.id) && p.id.length <= 80 && !seen.has(p.id), `${at}：代號要是獨一無二的小寫英文、數字和 -（它也是正文的檔名）`);
    seen.add(p.id);
    bad(typeof p.hash === 'string' && /^[0-9a-f]{7}$/.test(p.hash) && !hashes.has(p.hash), `${at}：hash 要是獨一無二的 7 碼小寫 16 進位（固定不改，用來指定改哪一篇）`);
    hashes.add(p.hash);
    bad(KINDS.includes(p.kind), `${at}：類型要是 article（原創）、tutorial（教學）、note（精選筆記）或 research（研究專欄）`);
    if (p.status === 'draft') errors.push(`${at}：草稿不要放進 posts.json（這個檔案是公開的）。還沒寫好就先改成 planned（只顯示標題），寫好再改成 published`);
    else bad(STATUSES.includes(p.status), `${at}：狀態要是 published（公開）或 planned（規劃中，只顯示標題）`);
    bad(zhFirst(p.title), `${at}：標題要有中文（英文可以是 null）`);
    bad(zhFirst(p.summary, true), `${at}：摘要要有中文（英文可以是 null），或整個是 null`);
    const published = p.status === 'published';
    if (published) bad(isDay(p.date), `${at}：已發表的文章要有日期，像 2026-12-06`);
    else bad(p.date == null || isDay(p.date), `${at}：日期要像 2026-12-06，或是 null`);
    bad(p.updated == null || isDay(p.updated), `${at}：更新日期要像 2026-12-06，或是 null`);
    if (isDay(p.date) && isDay(p.updated)) bad(p.date <= p.updated, `${at}：更新日期 ${p.updated} 早於發表日期 ${p.date}`);
    if (p.topics !== undefined && !Array.isArray(p.topics)) errors.push(`${at}：主題要是一個清單`);
    else for (const id of list(p.topics)) bad(topics.has(id), `${at}：主題「${id}」不在網站的 topics 裡`);
    bad(p.tags === undefined || Array.isArray(p.tags) && p.tags.every(t => typeof t === 'string' && t.trim()), `${at}：標籤格式不對`);
    const langs = p.langs ?? [];
    if (!Array.isArray(langs) || !langs.every(l => LANGS.includes(l)) || new Set(langs).size !== langs.length) errors.push(`${at}：langs 只能列 "zh"、"en"，不能重複`);
    else if (published) {
      bad(langs.length > 0, `${at}：已發表的文章要至少有一個語言的正文（langs）`);
      for (const lang of langs) body(p, lang, at);
    }
    if (p.refs != null) {
      if (!isObject(p.refs)) errors.push(`${at}：相關（refs）要像 { "projects": [], "posts": [] }`);
      else {
        for (const s of list(p.refs.projects)) bad(projects.has(s), `${at}：相關作品「${s}」不存在`);
        for (const id of list(p.refs.posts)) bad(ids.has(id) && id !== p.id, `${at}：相關文章「${id}」不存在`);
      }
    }
    // order 可以不寫（集數以 columns.json 的 episodes 為準）；有寫就要是 1 以上的整數，且要等於它在 episodes 的位置（validateColumns）
    if (p.series != null) bad(isObject(p.series) && SLUG.test(p.series.id ?? '') && (p.series.order === undefined || Number.isSafeInteger(p.series.order) && p.series.order >= 1), `${at}：系列要像 { "id": "agent-path" }（order 可省略；有寫要是 1 以上的整數）`);
    if (p.tested != null) bad(isObject(p.tested) && (p.tested.env == null || typeof p.tested.env === 'string') && (p.tested.on == null || isDay(p.tested.on)), `${at}：適用環境要像 { "env": "Node 24", "on": "2026-12-01" }`);
    bad(p.sample === undefined || typeof p.sample === 'boolean', `${at}：sample（範例）只能是 true 或 false`);
    bad(p.reviewed === undefined || typeof p.reviewed === 'boolean' || p.reviewed === 'final',
      `${at}：reviewed 只能是 true（已審，公開）、"final"（待終審，訪客仍看不到）或 false／不寫（未審）`);
    if (p.kind === 'note') validateSource(p.source, at, errors);
    else bad(p.source == null, `${at}：只有精選筆記（note）才有來源（source）`);
    if (p.kind === 'research') { if (p.adr != null) validateAdr(p.adr, at, errors, local); }
    else bad(p.adr == null, `${at}：只有研究專欄（research）才有 ADR 摘要（adr）`);
  }
  for (const t of list(site?.topics)) {
    if (isObject(t)) for (const id of list(t.path)) bad(ids.has(id), `主題「${zhOr(t.label, t.id)}」的學習路線：找不到文章「${id}」`);
  }
  const dir = join(root, POSTS_DIR);
  if (existsSync(dir)) {
    for (const f of readdirSync(dir)) {
      if (f.startsWith('.')) continue;
      const m = f.match(/^([a-z0-9][a-z0-9-]*)\.(zh|en)\.md$/);
      if (!m) { warnings.push(`${POSTS_DIR}/${f}：檔名要像 <代號>.zh.md 或 <代號>.en.md，網站不會讀它`); continue; }
      const post = raw.posts.find(p => isObject(p) && p.id === m[1]);
      warn(post?.status === 'published' && list(post.langs).includes(m[2]), `${POSTS_DIR}/${f}：posts.json 裡這篇沒有公開這個語言（status、langs），網站不會顯示它`);
    }
  }
  return { errors, warnings };

  function body(p, lang, at) {
    const rel = `${POSTS_DIR}/${p.id}.${lang}.md`;
    const file = join(root, rel);
    if (!existsSync(file)) return errors.push(`${at}：找不到正文 ${rel}`);
    const text = readFileSync(file, 'utf8');
    if (/^﻿?---\s*$/.test(text.split(/\r?\n/, 1)[0])) errors.push(`${at}：${rel} 不要寫檔頭（--- 開頭的那一段）；標題、日期都寫在 posts.json`);
    const blocks = parseMarkdown(text);
    for (const node of inlineNodes(blocks)) {
      if (node.type === 'image') {
        const src = safeSrc(node.url);
        if (!src) errors.push(`${at}：${rel} 的圖片網址「${node.url.slice(0, 100)}」不能用（只收 https:// 或網站裡的相對路徑）`);
        else if (!isRemote(src)) local(src, `${at}：${rel} 的圖片`);
      }
      if (node.type === 'link') {
        const other = node.url.match(/^post:(.*)$/);
        if (other) bad(ids.has(other[1]), `${at}：${rel} 連到的文章「${other[1]}」不存在`);
        else if (!safeHref(node.url)) warnings.push(`${at}：${rel} 的連結「${node.url.slice(0, 80)}」不能用，網站上只會留文字`);
        else if (!/^(https?:|mailto:|#)/i.test(node.url.trim())) local(node.url.trim(), `${at}：${rel} 的連結`);
      }
    }
    if (p.kind === 'note') {
      const n = textLength(quotedText(blocks));
      warn(n <= QUOTE_LIMIT, `${at}：${rel} 的引文合計約 ${n} 字，超過 ${QUOTE_LIMIT}；請少引一點、多用自己的話（規則見 core/README.md「精選筆記」）`);
      warn(headings(blocks).some(h => /我的看法|my take/i.test(h)), `${at}：${rel} 沒有「我的看法」（My take）段落；只有摘要、沒有自己看法的筆記不要發`);
    }
  }
}

/**
 * 專欄（data/columns.json）：系列的代號、文字、狀態，單集都要是 posts.json 裡的文章，而且那篇的 series 指回這個系列；
 * 集數以 episodes 的位置為準，文章的 series.order 可以不寫，有寫就要等於它的位置（從 1 算）。
 * 反過來，寫了 series 的文章一定要列在那個系列的 episodes 裡；series 只用在專欄，指到不存在的系列也擋。posts 是 posts.json 的原始內容。回傳錯誤清單。說明在 core/README.md「專欄」。
 */
export function validateColumns(raw, posts) {
  const errors = [];
  if (!isObject(raw) || !Array.isArray(raw.series)) return ['格式壞了：要是 { "series": [ … ] }'];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const byId = new Map(list(posts?.posts).filter(isObject).map(p => [p.id, p]));
  const seen = new Set(), listed = new Map();
  for (const [i, s] of raw.series.entries()) {
    if (!isObject(s)) { errors.push(`第 ${i + 1} 個系列：格式壞了`); continue; }
    const at = `系列「${zhOr(s.title, s.id ?? `第 ${i + 1} 個`)}」`;
    bad(typeof s.id === 'string' && SLUG.test(s.id) && !seen.has(s.id), `${at}：代號要是獨一無二的小寫英文、數字和 -（它也是專欄頁的錨點 column.html#<代號>）`);
    seen.add(s.id);
    bad(both(s.title), `${at}：標題要中英文都填`);
    bad(s.dek == null || both(s.dek), `${at}：副標（dek）要中英文都填，或是 null`);
    bad(s.intro == null || both(s.intro), `${at}：介紹（intro）要中英文都填，或是 null`);
    bad(SERIES_STATUSES.includes(s.status), `${at}：狀態要是 ongoing（連載中）或 done（完結）`);
    // 預設值（不寫＝已審）只在 core/posts.js 的 REVIEWED_DEFAULT；這裡只擋不是布林值的
    bad(s.reviewed === undefined || typeof s.reviewed === 'boolean', `${at}：reviewed 只能是 true 或 false（false＝還沒審，一般訪客看不到整個系列；不寫就是已審）`);
    bad(s.place === undefined || s.place === 'column' || s.place === 'writing', `${at}：place 只能是 column（專欄：某個專案的詳細解說，預設）或 writing（寫作：教學、反思，在寫作頁以系列呈現）`);
    const unknown = Object.keys(s).filter(k => !['id', 'title', 'dek', 'intro', 'status', 'reviewed', 'place', 'episodes', 'standIn'].includes(k));
    bad(!unknown.length, `${at}：不認得的欄位 ${unknown.join('、')}`);
    if (!Array.isArray(s.episodes) || !s.episodes.length) { errors.push(`${at}：單集（episodes）要是一個不空的文章代號清單`); continue; }
    for (const [j, id] of s.episodes.entries()) {
      const n = `${at}第 ${j + 1} 集「${id}」`;
      if (listed.has(id)) { errors.push(`${n}：已經列在系列「${listed.get(id)}」裡，一篇只能在一個系列`); continue; }
      listed.set(id, s.id);
      const p = byId.get(id);
      if (!p) { errors.push(`${n}：posts.json 裡沒有這篇文章`); continue; }
      // 集數的來源是 episodes 的位置；文章的 series.order 可以不寫，有寫就一定要對得上（舊資料兩邊都寫，不能 drift）
      bad(isObject(p.series) && p.series.id === s.id && (p.series.order === undefined || p.series.order === j + 1), `${n}：這篇文章的 series 要寫 { "id": "${s.id}", "order": ${j + 1} }，或省略 order 寫成 { "id": "${s.id}" }（集數以 episodes 的位置為準）`);
    }
  }
  for (const p of byId.values()) {
    if (!isObject(p.series)) continue;
    if (!seen.has(p.series.id)) errors.push(`文章「${zhOr(p.title, p.id)}」：series 只用在專欄，data/columns.json 沒有系列「${p.series.id}」（主題的學習路線寫在 site.json 的 topics[].path）`);
    else bad(listed.get(p.id) === p.series.id, `文章「${zhOr(p.title, p.id)}」：series 指到系列「${p.series.id}」，但那個系列的 episodes 沒有列它`);
  }
  return errors;
}

/** 精選筆記的來源卡：原文標題、作者、網址（https）、讀的日期一定要有。 */
function validateSource(s, at, errors) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (!isObject(s)) return errors.push(`${at}：精選筆記一定要有來源（source）：原文標題、作者、網址、讀的日期`);
  const text = v => typeof v === 'string' && v.trim() !== '';
  bad(text(s.title), `${at}：來源要寫原文標題（source.title）`);
  bad(text(s.author), `${at}：來源要寫作者或組織（source.author）`);
  bad(isRemote(s.url), `${at}：來源網址（source.url）要是 https:// 開頭`);
  bad(isDay(s.accessed), `${at}：來源要寫讀的日期（source.accessed），像 2026-12-06`);
  bad(s.site == null || typeof s.site === 'string', `${at}：出處（source.site）要是文字或 null`);
  bad(s.published == null || isDay(s.published), `${at}：原文日期（source.published）要像 2026-11-20，或是 null`);
  bad(s.license == null || text(s.license), `${at}：授權（source.license）要是文字（例如 "CC BY 4.0"）或 null`);
}

/**
 * 研究專欄的 ADR 摘要（adr）：背景、選項、決定、後果一定要有，證據可以不寫。文字一律中英都填。
 * 不認得的欄位會擋下（免得打錯字沒人發現）。格式說明在 core/README.md「研究專欄」。
 */
function validateAdr(a, at, errors, local) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (!isObject(a)) return errors.push(`${at}：ADR 摘要（adr）的格式壞了，要嘛整個拿掉，要嘛照 core/README.md「研究專欄」的格式填`);
  const where = `${at}的 ADR 摘要`;
  for (const k of Object.keys(a)) bad(ADR_KEYS.includes(k), `${where}：不認得的欄位「${k}」`);
  bad(both(a.context), `${where}：背景（context）的中文和英文都要填`);
  bad(both(a.decision), `${where}：決定（decision）的中文和英文都要填`);
  bad(both(a.consequences), `${where}：後果（consequences）的中文和英文都要填`);
  if (!Array.isArray(a.options) || a.options.length < 2) errors.push(`${where}：選項（options）要是一個清單，至少兩個（比較過才算決定）`);
  else for (const [i, o] of a.options.entries()) {
    const n = `第 ${i + 1} 個選項`;
    if (!isObject(o)) { errors.push(`${where}：${n}格式壞了`); continue; }
    bad(both(o.name), `${where}：${n}的名稱（name）要中英文`);
    bad(pairOk(o.tradeoff), `${where}：${n}的取捨（tradeoff）要中英文都填，或是 null`);
  }
  if (a.evidence !== undefined) {
    if (!Array.isArray(a.evidence)) errors.push(`${where}：證據（evidence）要是一個清單`);
    else for (const [i, x] of a.evidence.entries()) {
      const n = `第 ${i + 1} 個證據`;
      if (!isObject(x)) { errors.push(`${where}：${n}格式壞了`); continue; }
      bad(both(x.label), `${where}：${n}的文字（label）要中英文`);
      if (x.url != null) local(x.url, `${where}：${n}的連結`);
    }
  }
}

/** data/log.json：手寫的日誌。一條一句，中文一定要有、英文可以是 null；category（選填）要是 site.json 的 logCategories 之一。posts 是 data/posts.json（文章代號要對得上），沒有就不檢查。 */
export function validateLog(raw, site, data, posts = null) {
  if (!isObject(raw) || !Array.isArray(raw.entries)) return ['格式壞了：要是 { "entries": [ … ] }'];
  const errors = [];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const topics = topicIdsOf(site);
  const projects = new Set(list(data?.projects).filter(isObject).map(p => p.slug));
  const categories = new Set(list(site?.logCategories).filter(id => typeof id === 'string'));
  const postIds = isObject(posts) ? new Set(list(posts.posts).filter(isObject).map(p => p.id)) : null;
  for (const [i, e] of raw.entries.entries()) {
    if (!isObject(e)) { errors.push(`日誌第 ${i + 1} 條：格式壞了`); continue; }
    const at = `日誌第 ${i + 1} 條（${typeof e.date === 'string' ? e.date.slice(0, 10) : '沒有日期'}）`;
    bad(isDay(e.date), `${at}：日期要像 2026-12-06`);
    bad(zhFirst(e.text), `${at}：要有中文（英文可以是 null）`);
    if (e.topics !== undefined && !Array.isArray(e.topics)) errors.push(`${at}：主題要是一個清單`);
    else for (const id of list(e.topics)) bad(topics.has(id), `${at}：主題「${id}」不在網站的 topics 裡`);
    if (e.category != null) bad(typeof e.category === 'string' && categories.has(e.category), `${at}：分類「${String(e.category)}」不在 site.json 的 logCategories 裡（${[...categories].join('、') || '還沒有分類'}）`);
    if (e.refs != null) {
      if (!isObject(e.refs)) errors.push(`${at}：相關（refs）要像 { "projects": [], "posts": [] }`);
      else {
        for (const s of list(e.refs.projects)) bad(projects.has(s), `${at}：相關作品「${s}」不存在`);
        if (postIds) for (const id of list(e.refs.posts)) bad(postIds.has(id), `${at}：相關文章「${id}」不存在`);
      }
    }
    bad(e.pin === undefined || typeof e.pin === 'boolean', `${at}：釘選（pin）只能是 true 或 false`);
    bad(e.sample === undefined || typeof e.sample === 'boolean', `${at}：sample（範例）只能是 true 或 false`);
    bad(e.approx === undefined || typeof e.approx === 'boolean', `${at}：approx（日期是大約）只能是 true 或 false`);
  }
  return errors;
}
