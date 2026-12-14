// tools/content.mjs 的一部分（純搬移，邏輯沒改）：data/site.json 與 data/lab-projects.json 的檢查（validate 與它的各段：經歷、最近動態設定、主題、遊戲、即將推出、關於、作品欄位、深潛…）。
// 對外請一律從 tools/content.mjs import；這個檔的切法見 docs/handoff/20261214-architecture-refactor.md。
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { NOW, inOrder } from '../../core/journey.js';
import { REPO, ITEM_ID, MAX_FOCUS, weekRange, repoOf } from '../../core/activity.js';
import { SHOW } from '../../core/topics.js';
import { RATING_MAX } from '../../core/gallery.js';
import { SLUG, BLOCK_TYPES, TYPES, OPEN, IMAGE_EXT, VIDEO_EXT, read, format } from './files.mjs';
import { both, isRemote, fileOf, safeUrl, isObject, list, extOf, seconds, pairOk, isDate, zhOr, isDay, lowerSet, zhFirst, topicIdsOf } from './shared.mjs';
import { reserved } from './apps.mjs';

/**
 * 回傳錯誤清單（中文，給人看）；空的就是沒問題。
 * 資料形狀不對也不會丟例外，只會多幾條錯誤。
 */
export function validate(site, data, root = '.') {
  if (!isObject(site) || !isObject(data) || !isObject(data.categories) || !Array.isArray(data.projects) || !Array.isArray(site.pages)) {
    return ['設定檔的格式壞了，請用上一版的備份還原。'];
  }
  const errors = [];
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const local = (url, at) => {
    if (!safeUrl(url)) return errors.push(`${at}：網址「${url ?? ''}」不能用，要是 https:// 開頭或網站裡的相對路徑`);
    if (isRemote(url)) return;
    const file = join(root, fileOf(url));
    bad(existsSync(fileOf(url).endsWith('/') ? join(file, 'index.html') : file), `${at}：找不到檔案 ${url}`);
  };
  const zh = v => typeof v?.zh === 'string' && v.zh.trim() ? v.zh : null;
  const name = p => `「${zh(p.title) ?? p.slug ?? '沒有代號'}」`;

  for (const [id, label] of Object.entries(data.categories)) {
    bad(SLUG.test(id) && id !== 'all', `分類「${id}」：代號只能用小寫英文、數字和 -`);
    bad(both(label), `分類「${id}」：中文和英文名稱都要填`);
  }
  const slugs = new Set();
  const topicIds = topicIdsOf(site);
  for (const p of data.projects) {
    if (!isObject(p)) { errors.push('作品清單裡有一筆格式壞了'); continue; }
    const at = `作品${name(p)}`;
    bad(SLUG.test(p.slug ?? '') && !reserved(p.slug), `${at}：代號只能用小寫英文、數字和 -`);
    bad(!slugs.has(p.slug), `${at}：代號「${p.slug}」重複了`);
    slugs.add(p.slug);
    bad(both(p.title), `${at}：中文和英文標題都要填`);
    bad(both(p.summary), `${at}：中文和英文簡介都要填`);
    bad(Object.hasOwn(data.categories, p.category ?? ''), `${at}：要選一個分類`);
    if (p.topics !== undefined) {
      if (!Array.isArray(p.topics)) errors.push(`${at}：主題要是一個清單`);
      else for (const id of p.topics) bad(topicIds.has(id), `${at}：主題「${id}」不在網站的 topics 裡`);
    }
    bad(Array.isArray(p.tags) && p.tags.every(t => typeof t === 'string' && t.trim()), `${at}：標籤格式不對`);
    bad(TYPES.includes(p.type), `${at}：要選作品類型`);
    bad(OPEN.includes(p.open), `${at}：要選打開方式`);
    local(p.url, `${at}的連結`);
    if (p.cover) local(p.cover, `${at}的封面`);
    if (p.preview != null) validatePreview(p.preview, at, errors, local);
    if (p.repo) bad(isRemote(p.repo), `${at}：原始碼網址要是 https:// 開頭`);
    if (p.added) bad(/^\d{4}-\d{2}-\d{2}$/.test(p.added), `${at}：加入日期要像 2026-12-03`);
    // games and playgrounds take no part in the date order (core/gallery.js interleave); their date is in the game's own README
    if (['play', 'sim'].includes(p.category)) bad(!p.added, `${at}：小遊戲（分類 play）不寫加入日期，日期寫在遊戲資料夾的 README（Made: YYYY-MM-DD）`);
    if (p.deep != null) validateDeep(p.deep, at, errors, local);
    if (p.blurb != null) validateBlurb(p.blurb, at, errors);
    if (p.positioning != null) validateLine(p.positioning, at, errors, '定位（positioning）', POSITIONING_LIMIT);
    if (p.coverTodo != null) {
      bad(typeof p.coverTodo === 'boolean', `${at}：截圖待補（coverTodo）要寫 true 或 false，不要就整個拿掉`);
      bad(!(p.coverTodo === true && p.cover), `${at}：已經有截圖（cover）了，把 coverTodo 拿掉`);
    }
    if (p.icon != null) validateIcon(p.icon, at, errors, local);
    if (p.showcase != null) bad(SHOWCASES.includes(p.showcase), `${at}：showcase 只能是 ${SHOWCASES.join(' 或 ')}`);
    if (p.members != null) validateMembers(p.members, at, errors, local);
    if (p.memberNoun != null) bad(both(p.memberNoun), `${at}：成員的稱呼（memberNoun）中文和英文都要填，例如 { "zh": "模組", "en": "modules" }；不改稱呼就整個拿掉（預設是 工具／tools）`);
    validateRating(p.rating, at, errors);
  }

  bad(both(site.intro), '網站文字：自我介紹的中文和英文都要填');
  bad(both(site.about), '網站文字：關於我的中文和英文都要填');
  if (site.github) bad(isRemote(site.github), '網站文字：GitHub 網址要是 https:// 開頭');
  if (site.photo) local(site.photo, '照片');
  validateJourney(site, errors, local);
  validateActivitySettings(site, data, errors);
  validateTopics(site, errors);
  validateExtras(site, errors, local);
  validateGames(site, data, errors, root);
  validateUpcoming(site, data, errors, root);
  validateAbout(site, data, errors);

  const pages = new Set();
  const supports = layoutSupports(root);   // the pages the site's layout has (layout/chapters.js SUPPORTS); null when there is no layout to read
  for (const page of site.pages) {
    if (!isObject(page)) { errors.push('頁面清單裡有一筆格式壞了'); continue; }
    const at = `頁面「${zh(page.label) ?? page.id}」`;
    bad(SLUG.test(page.id ?? '') && !pages.has(page.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    pages.add(page.id);
    bad(both(page.label), `${at}：中文和英文名稱都要填`);
    bad(typeof page.file === 'string' && /^[a-z0-9-]+\.html(\?id=[a-z0-9-]+)?$/.test(page.file), `${at}：檔名格式不對`);
    if (page.needs !== undefined) bad(typeof page.needs === 'string' && SLUG.test(page.needs), `${at}：needs 要是一個小寫英文的名字，例如 writing`);
    if (page.needs !== undefined && supports && typeof page.needs === 'string') bad(supports.includes(page.needs), `${at}：網站的版面沒有「${page.needs}」這種頁（認得的：${supports.join('、')}），這一頁不會出現`);
    // a page that is shown has to be one of the site's pages: the HTML files in the root (page.html?id=… is the custom-page template)
    if (page.show === true && typeof page.file === 'string' && /^[a-z0-9-]+\.html(\?id=[a-z0-9-]+)?$/.test(page.file) && existsSync(join(root, 'index.html'))) {
      const file = page.file.split('?')[0];
      bad(existsSync(join(root, file)), `${at}：網站裡沒有 ${file} 這一頁（頁面是根目錄的 .html；不想顯示就取消「顯示」）`);
    }
    for (const [i, b] of list(page.blocks).entries()) {
      const where = `${at}第 ${i + 1} 個板塊`;
      if (!isObject(b)) { errors.push(`${where}：格式壞了`); continue; }
      bad(BLOCK_TYPES.includes(b.type), `${where}：不認得的種類 ${b.type}`);
      if (b.title) bad(both(b.title), `${where}：標題要中英文都填，或兩個都空著`);
      if (b.type === 'text') bad(both(b.text), `${where}：中文和英文內容都要填`);
      if (b.type === 'projects') {
        for (const s of list(b.slugs)) bad(slugs.has(s), `${where}：找不到作品「${s}」`);
        bad(list(b.slugs).length || Object.hasOwn(data.categories, b.category ?? ''), `${where}：要挑幾件作品，或選一個分類`);
      }
      if (b.type === 'links') {
        bad(list(b.items).length && b.items.every(l => both(l?.label)), `${where}：每個連結的中文和英文文字都要填`);
        for (const l of list(b.items)) local(l?.url, where);
      }
      if (b.type === 'image' || b.type === 'embed') local(b.url, where);
      if (b.type === 'image') bad(both(b.alt), `${where}：圖片說明的中文和英文都要填`);
    }
  }
  return errors;
}

/** The page kinds the site's layout has (`export const SUPPORTS = [...]` in layout/chapters.js), read as text; null when there is no layout. */
export function layoutSupports(root = '.') {
  const file = join(root, 'layout', 'chapters.js');
  if (!existsSync(file)) return null;
  const list = readFileSync(file, 'utf8').match(/export const SUPPORTS = \[([^\]]*)\]/)?.[1];
  return list == null ? null : [...list.matchAll(/'([a-z0-9-]+)'/g)].map(m => m[1]);
}

/** 作品的預覽短片：{ src, poster, start, end }，不要就整個拿掉（或 null）。格式說明在 core/README.md。 */
function validatePreview(v, at, errors, local) {
  if (!isObject(v)) return errors.push(`${at}：預覽影片的格式壞了，要嘛整個拿掉，要嘛照 { src, poster, start, end } 填`);
  const where = `${at}的預覽影片`;
  if (typeof v.src !== 'string' || !v.src) errors.push(`${where}：要選一支影片`);
  else if (!safeUrl(v.src)) errors.push(`${where}：網址「${v.src}」不能用，要是 https:// 開頭或網站裡的相對路徑`);
  else if (!VIDEO_EXT.includes(extOf(v.src))) errors.push(`${where}：只能用 .mp4 或 .webm 影片`);
  else local(v.src, where);
  if (v.poster != null) {
    if (typeof v.poster !== 'string' || ![...IMAGE_EXT, '.svg'].includes(extOf(v.poster))) errors.push(`${where}的靜態圖：要是一張圖片（${IMAGE_EXT.join(' ')}）`);
    else local(v.poster, `${where}的靜態圖`);
  }
  const start = v.start ?? 0;
  if (!seconds(start) || start < 0) errors.push(`${where}：開始秒數要是 0 或更大的數字`);
  if (v.end != null) {
    if (!seconds(v.end)) errors.push(`${where}：結束秒數要是數字；要播到影片結尾就空著`);
    else if (seconds(start) && v.end <= start) errors.push(`${where}：結束秒數（${v.end}）要比開始秒數（${start}）大`);
  }
}

/** 經歷：tracks（分類）加 journey（一筆一筆）。格式說明在 core/README.md。 */
function validateJourney(site, errors, local) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const journey = site.journey ?? [];
  if (!Array.isArray(journey)) return errors.push('經歷：journey 要是一個清單');
  if (journey.some(j => isObject(j) && !('track' in j) && ('kind' in j || 'period' in j || 'text' in j))) {
    return errors.push('經歷：這是舊的格式（kind、period、text），請改成新的格式：先在 tracks 列出分類，' +
      '每一筆寫 id、track、title、org、from、to、summary、details、link、placeholder（說明在 core/README.md）');
  }
  if (site.tracks !== undefined && !Array.isArray(site.tracks)) return errors.push('經歷：tracks 要是一個清單');
  const tracks = new Set();
  for (const [i, t] of list(site.tracks).entries()) {
    if (!isObject(t)) { errors.push(`經歷分類第 ${i + 1} 個：格式壞了`); continue; }
    const at = `經歷分類「${zhOr(t.label, t.id ?? `第 ${i + 1} 個`)}」`;
    bad(SLUG.test(t.id ?? '') && !tracks.has(t.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    tracks.add(t.id);
    bad(both(t.label), `${at}：中文和英文名稱都要填`);
  }
  if (journey.length) bad(tracks.size > 0, '經歷：還沒有分類，請先在 tracks 加至少一個（例如學歷）');
  const ids = new Set();
  for (const [i, j] of journey.entries()) {
    if (!isObject(j)) { errors.push(`經歷第 ${i + 1} 筆：格式壞了`); continue; }
    const at = `經歷「${zhOr(j.title, j.id ?? `第 ${i + 1} 筆`)}」`;
    bad(SLUG.test(j.id ?? '') && !ids.has(j.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    ids.add(j.id);
    if (tracks.size) bad(tracks.has(j.track), `${at}：分類「${j.track ?? ''}」不在 tracks 裡`);
    bad(both(j.title), `${at}：中文和英文標題都要填`);
    bad(pairOk(j.org), `${at}：單位要中英文都填，或兩個都空著`);
    bad(pairOk(j.summary), `${at}：簡介要中英文都填，或兩個都空著`);
    bad(j.from == null || isDate(j.from), `${at}：開始時間要像 2020 或 2020-09，不知道就空著`);
    bad(j.to == null || j.to === NOW || isDate(j.to), `${at}：結束時間要像 2020 或 2020-09，或選「至今」；不知道就空著`);
    if (isDate(j.from) && (j.to === NOW || isDate(j.to))) bad(inOrder(j), `${at}：開始時間 ${j.from} 晚於結束時間 ${j.to}`);
    if (j.details !== undefined && !Array.isArray(j.details)) errors.push(`${at}：細節要是一個清單`);
    else for (const [k, d] of list(j.details).entries()) bad(both(d), `${at}的第 ${k + 1} 條細節：中文和英文都要填`);
    if (j.link != null) local(j.link, `${at}的連結`);
    if (j.images !== undefined) validateJourneyImages(j.images, at, errors, local);
    bad(j.placeholder === undefined || typeof j.placeholder === 'boolean', `${at}：「待補」只能是 true 或 false`);
  }
}

/** 經歷的圖片（照片、證書）：images: [{ src, alt {zh,en}, caption {zh,en}|null }]，可以不寫。只收圖片（不收 svg），檔案要找得到。 */
export function validateJourneyImages(images, at, errors, local) {
  if (!Array.isArray(images)) return errors.push(`${at}：圖片（images）要是一個清單，不要就整個拿掉`);
  for (const [k, img] of images.entries()) {
    const where = `${at}的第 ${k + 1} 張圖片`;
    if (!isObject(img)) { errors.push(`${where}：格式壞了，要像 { "src": "assets/journey/…jpg", "alt": { "zh": "…", "en": "…" } }`); continue; }
    if (typeof img.src !== 'string' || !img.src.trim()) errors.push(`${where}：要有圖片網址（src）`);
    else if (!IMAGE_EXT.includes(extOf(img.src))) errors.push(`${where}：只能用圖片（${IMAGE_EXT.join(' ')}）`);
    else local(img.src, where);
    bad(both(img.alt), `${where}：圖片說明（alt）的中文和英文都要填，看不到圖的人才知道是什麼`);
    bad(pairOk(img.caption), `${where}：圖說（caption）要中英文都填，或整個空著`);
    for (const key of Object.keys(img)) bad(['src', 'alt', 'caption'].includes(key), `${where}：不認得的欄位「${key}」`);
  }
  function bad(ok, message) { if (!ok) errors.push(message); }
}

/**
 * data/site.json 的 activity（「最近在做什麼」的手寫設定，可以整個不寫）。格式說明在 core/README.md。
 * repos／exclude 會公開在 site.json 裡，所以 exclude 只能是作品清單裡已經有的 repo。
 */
function validateActivitySettings(site, data, errors) {
  const a = site.activity;
  if (a == null) return;
  if (!isObject(a)) return errors.push('最近動態：activity 的格式壞了，要嘛整個拿掉，要嘛照 core/README.md 的格式填');
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const strings = (v, name) => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || !v.every(x => typeof x === 'string')) { errors.push(`最近動態：${name}要是一個文字清單`); return []; }
    return v;
  };
  const projectRepos = lowerSet(data.projects.map(p => repoOf(p?.repo)).filter(Boolean));
  const extra = strings(a.repos, '額外的 repo ');
  for (const r of extra) {
    bad(REPO.test(r), `最近動態：額外的 repo「${r}」要寫成「帳號/名稱」，例如 someone/my-repo`);
    bad(!projectRepos.has(r.toLowerCase()), `最近動態：「${r}」已經是作品的原始碼，不用再寫一次`);
  }
  bad(lowerSet(extra).size === extra.length, '最近動態：額外的 repo 有重複');
  for (const r of strings(a.exclude, '不列的 repo ')) {
    bad(projectRepos.has(r.toLowerCase()), `最近動態：不列的「${r}」不在作品的原始碼裡（只能從作品裡挑）`);
  }
  if (a.now != null) {
    const n = a.now;
    if (!isObject(n)) errors.push('最近動態：「正在做」的格式壞了');
    else {
      bad(both(n.text), '最近動態：「正在做」的中文和英文都要填');
      bad(n.since == null || isDay(n.since), '最近動態：「正在做」的開始日要像 2026-12-01');
      bad(n.until == null || isDay(n.until), '最近動態：「正在做」的到期日要像 2026-12-21，不會過期就空著');
      if (isDay(n.since) && isDay(n.until)) bad(n.since <= n.until, `最近動態：「正在做」的到期日 ${n.until} 早於開始日 ${n.since}`);
    }
  }
  if (a.weeks !== undefined && !Array.isArray(a.weeks)) errors.push('最近動態：每週一句話要是一個清單');
  const weeks = new Set();
  for (const [i, w] of list(a.weeks).entries()) {
    const at = `最近動態：每週一句話第 ${i + 1} 筆`;
    if (!isObject(w)) { errors.push(`${at}：格式壞了`); continue; }
    bad(weekRange(w.week) !== null, `${at}：週要像 2026-W49`);
    bad(!weeks.has(w.week), `${at}：${w.week} 寫了兩次`);
    weeks.add(w.week);
    bad(both(w.text), `${at}：中文和英文都要填`);
  }
  const slugs = new Set(data.projects.map(p => p?.slug));
  const focus = strings(a.focus, '最近在忙');
  for (const slug of focus) bad(slugs.has(slug), `最近動態：最近在忙的「${slug.slice(0, 80)}」不是作品的代號`);
  bad(new Set(focus).size === focus.length, '最近動態：最近在忙有重複的作品');
  bad(focus.length <= MAX_FOCUS, `最近動態：最近在忙最多 ${MAX_FOCUS} 件（現在 ${focus.length} 件）`);
  for (const key of ['hide', 'pin']) {
    for (const id of strings(a[key], key === 'hide' ? '藏起來的項目' : '釘選的項目')) {
      bad(ITEM_ID.test(id), `最近動態：${key === 'hide' ? '藏起來' : '釘選'}的項目「${id.slice(0, 80)}」格式不對`);
    }
  }
}

/* ---------- 主題、文章、日誌（新的網站結構；格式說明在 core/README.md） ---------- */

/** site.json 的 topics：AI、交易、程式這種「領域」。作品、文章、日誌用 topics: [id] 指過來。 */
function validateTopics(site, errors) {
  if (site.topics === undefined) return;
  if (!Array.isArray(site.topics)) return errors.push('主題：topics 要是一個清單');
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const ids = new Set();
  for (const [i, t] of site.topics.entries()) {
    if (!isObject(t)) { errors.push(`主題第 ${i + 1} 個：格式壞了`); continue; }
    const at = `主題「${zhOr(t.label, t.id ?? `第 ${i + 1} 個`)}」`;
    bad(SLUG.test(t.id ?? '') && !ids.has(t.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    ids.add(t.id);
    bad(both(t.label), `${at}：中文和英文名稱都要填`);
    bad(zhFirst(t.intro, true), `${at}：介紹要有中文（英文可以是 null），或整個是 null`);
    bad(zhFirst(t.line, true), `${at}：首頁那一句要有中文（英文可以是 null），或整個是 null`);
    if (t.path !== undefined) bad(Array.isArray(t.path) && t.path.every(id => typeof id === 'string' && SLUG.test(id)), `${at}：學習路線（path）要是文章代號的清單`);
    bad(t.show === undefined || SHOW.includes(t.show), `${at}：show 只能是 true、false 或 "auto"（有內容才公開）`);
    bad(t.draft === undefined || typeof t.draft === 'boolean', `${at}：draft（文字還是草稿）只能是 true 或 false`);
  }
  // 日誌的分類：照順序的主題代號，名稱用主題的；日誌用 category: "<代號>" 指過來
  if (site.logCategories !== undefined) {
    if (!Array.isArray(site.logCategories)) return errors.push('日誌分類：logCategories 要是主題代號的清單');
    const seen = new Set();
    for (const id of site.logCategories) {
      bad(typeof id === 'string' && ids.has(id), `日誌分類「${String(id)}」：要是 topics 裡有的主題代號`);
      bad(!seen.has(id), `日誌分類「${String(id)}」：重複了`);
      seen.add(id);
    }
  }
}

/** site.json 裡給新版型用的選填欄位：identity（主線一句）、capabilities（能力）、play（小遊戲區的位置）。 */
function validateExtras(site, errors, local) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (site.identity != null) {
    const v = site.identity;
    if (!isObject(v)) errors.push('主線一句（identity）：格式壞了，要像 { "text": { "zh": "…", "en": "…" }, "draft": true }');
    else {
      bad(both(v.text), '主線一句（identity）：中文和英文都要填');
      bad(v.draft === undefined || typeof v.draft === 'boolean', '主線一句（identity）：draft 只能是 true 或 false');
    }
  }
  for (const [key, name] of [['capabilities', '能力'], ['play', '小遊戲區']]) {
    const items = site[key];
    if (items === undefined) continue;
    if (!Array.isArray(items)) { errors.push(`${name}（${key}）：要是一個清單`); continue; }
    const ids = new Set();
    for (const [i, c] of items.entries()) {
      if (!isObject(c)) { errors.push(`${name}第 ${i + 1} 個：格式壞了`); continue; }
      const at = `${name}「${zhOr(c.label, c.id ?? `第 ${i + 1} 個`)}」`;
      bad(SLUG.test(c.id ?? '') && !ids.has(c.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
      ids.add(c.id);
      bad(both(c.label), `${at}：中文和英文名稱都要填`);
      bad(zhFirst(c.text, true), `${at}：說明要有中文（英文可以是 null），或整個是 null`);
      if (c.url != null) local(c.url, `${at}的連結`);
      bad(c.placeholder === undefined || typeof c.placeholder === 'boolean', `${at}：「待補」只能是 true 或 false`);
      bad(c.icon === undefined || typeof c.icon === 'string' && SLUG.test(c.icon), `${at}：icon 要是一個小寫英文的名字（例如 drone），不要就不寫`);
      if (key === 'play' && c.controls != null) bad(both(c.controls), `${at}：操作提示（controls）要中英文都填，不要就不寫`);
    }
  }
}

/**
 * 每個遊戲（data/lab-projects.json 裡分類 play 的作品）這幾樣要對得上（見 core/README.md「加一個遊戲」）：自己的資料夾（url）、
 * 資料夾裡的 README.md、作品清單的一筆、site.json play 的一格（id＝作品代號、url 一樣、不是待補、有 icon 和 controls）。
 * 外部遊戲（url 是別的網站）沒有資料夾和 README，網址只能是 https://。
 * 反過來，play 裡不是待補的格子也要在作品清單裡有一筆。沒有 play 分類或 site.play 時不檢查。
 */
function validateGames(site, data, errors, root) {
  if (!Array.isArray(site.play) || !Object.hasOwn(data.categories, 'play')) return;
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const games = data.projects.filter(p => isObject(p) && ['play', 'sim'].includes(p.category));   // small games and simulators both live in the play hub
  for (const p of games) {
    const at = `遊戲「${zhOr(p.title, p.slug)}」`;
    const slot = site.play.find(s => isObject(s) && s.id === p.slug);
    if (!slot) { errors.push(`${at}：site.json 的 play 也要有一格，id 寫 ${p.slug}`); continue; }
    bad(slot.url === p.url, `${at}：site.json play 那一格的 url 要跟作品清單一樣（${p.url}）`);
    bad(slot.placeholder !== true, `${at}：site.json play 那一格不能是待補`);
    bad(typeof slot.icon === 'string' && slot.icon !== '', `${at}：site.json play 那一格要有 icon（遊戲總覽和作品頁的小圖）`);
    bad(both(slot.controls), `${at}：site.json play 那一格要有操作提示 controls（中英文）`);
    bad(slot.titleCard === undefined || typeof slot.titleCard === 'boolean', `${at}：titleCard 只能是 true 或 false（遊戲自己有標題卡＝true），不要就不寫`);
    if (typeof p.url !== 'string') continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(p.url) || p.url.startsWith('//')) {
      // an external game (another site): https only; it opens after a leave-the-site confirm on the hub
      bad(isRemote(p.url) && /^https:\/\/[^/?#\s]+/i.test(p.url), `${at}：外部遊戲的網址只能是 https:// 開頭的完整網址`);
    } else if (safeUrl(p.url)) {
      bad(p.url.endsWith('/'), `${at}：網址要是遊戲自己的資料夾，像 games/${p.slug}/`);
      if (p.url.endsWith('/')) bad(existsSync(join(root, fileOf(p.url), 'README.md')), `${at}：資料夾 ${p.url} 裡要有 README.md（玩法、操作和日期）`);
    }
  }
  for (const s of site.play) {
    if (!isObject(s) || s.placeholder || !s.url) continue;
    bad(games.some(p => p.slug === s.id), `小遊戲區「${zhOr(s.label, s.id)}」：作品清單裡也要有一筆分類 play 或 sim、代號 ${s.id} 的作品`);
  }
}

/** 即將推出的遊戲（site.json 的 upcoming）與還在做的作品（upcomingWorks）可以有的欄位。格式在 core/README.md「即將推出的遊戲」。 */
export const UPCOMING_KEYS = ['id', 'title', 'pitch', 'genre', 'status', 'target', 'reveal', 'cover', 'coverTodo'];

/**
 * 即將推出的遊戲：還沒做好、不能玩，只有名字、一句話、類型和狀態。預設畫成鎖住的封面（程式產生的圖樣），
 * reveal: true 而且 cover 是網站裡的圖，才顯示封面圖。代號不能跟作品清單重複（做好、上架後就從這裡搬到作品清單）。
 */
function validateUpcoming(site, data, errors, root) {
  const slugs = new Set(data.projects.filter(isObject).map(p => p.slug)), seen = new Set();
  // the upcoming games (games hub and Works) and the works still being made (Works only) share one format and one set of ids
  for (const [key, label] of [['upcoming', '即將推出'], ['upcomingWorks', '還在做的作品']]) {
    if (site[key] === undefined) continue;
    if (!Array.isArray(site[key])) { errors.push(`site.json 的 ${key} 要是一個清單`); continue; }
    upcomingList(site[key], label, { slugs, seen, errors, root });
  }
}
function upcomingList(list, label, { slugs, seen, errors, root }) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  for (const [i, u] of list.entries()) {
    if (!isObject(u)) { errors.push(`${label}第 ${i + 1} 個：格式不對`); continue; }
    const at = `${label}「${zhOr(u.title, u.id ?? `第 ${i + 1} 個`)}」`;
    for (const k of Object.keys(u)) bad(UPCOMING_KEYS.includes(k), `${at}：不認得的欄位「${k}」`);
    bad(typeof u.id === 'string' && SLUG.test(u.id), `${at}：id 要是小寫英文、數字和 -`);
    bad(!seen.has(u.id), `${at}：id 重複了`); seen.add(u.id);
    bad(!slugs.has(u.id), `${at}：作品清單已經有 ${u.id}；上架後請從這個清單拿掉`);
    bad(both(u.title), `${at}：名稱 title 的中文和英文都要填`);
    bad(both(u.pitch), `${at}：一句話 pitch 的中文和英文都要填`);
    bad(u.genre == null || both(u.genre), `${at}：類型 genre 要中英文都填，不要就寫 null`);
    bad(['in-development', 'coming-soon'].includes(u.status), `${at}：status 只能是 "in-development"（開發中）或 "coming-soon"（即將推出）`);
    bad(u.target == null || (typeof u.target === 'string' && u.target.trim() !== ''), `${at}：target（預計時間，例如 "2027"）是一段字，不要就寫 null`);
    bad(typeof u.reveal === 'boolean', `${at}：reveal 要寫 true 或 false（預設 false：不給看畫面）`);
    if (u.cover != null) {
      const ok = typeof u.cover === 'string' && safeUrl(u.cover) && !isRemote(u.cover) && IMAGE_EXT.some(x => u.cover.toLowerCase().endsWith(x));
      bad(ok, `${at}：cover 要是網站裡的圖片（${IMAGE_EXT.join('、')}），不要就寫 null`);
      if (ok) bad(existsSync(join(root, fileOf(u.cover))), `${at}：找不到封面 ${u.cover}`);
    }
    bad(u.reveal !== true || typeof u.cover === 'string', `${at}：reveal 是 true 時要給 cover`);
    bad(u.coverTodo == null || typeof u.coverTodo === 'boolean', `${at}：截圖待補（coverTodo）要寫 true 或 false，不要就整個拿掉`);
  }
}

/** 能力卡的技術標籤狀態：known＝作品裡找得到證據，learning＝學習中。語言表的熟悉程度：null＝待補。 */
export const SKILL_STATUS = ['known', 'learning'];
export const ROW_KINDS = ['language', 'framework', 'tool'];
export const ROW_LEVELS = ['fluent', 'working', 'basic', 'learning'];
/** 雷達圖最多幾層：疊在同一張圖上，顏色只有三個同時通過色盲與對比檢查（layout/about.css 的 --radar-1..3）。軸太多在手機上擠不下。 */
export const RADAR_MAX_LAYERS = 3;
export const RADAR_MAX_AXES = 10;

/**
 * 關於頁的能力卡（capabilities 的選填欄位 how、examples、skills、todo、deep、rows）與雷達圖（radar：一張圖疊幾層，每個分數都寫依據）。
 * 格式說明在 core/README.md「關於頁：能力卡與雷達圖」。基本欄位（id、label、text、url、placeholder）由 validateExtras 檢查。
 */
function validateAbout(site, data, errors) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  const slugs = new Set(data.projects.filter(isObject).map(p => p.slug));
  const refs = (v, at) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return errors.push(`${at}：projects 要是作品代號的清單`);
    for (const s of v) bad(slugs.has(s), `${at}：找不到作品「${s}」`);
  };
  const texts = (v, at) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return errors.push(`${at}要是一個清單`);
    for (const x of v) bad(both(x), `${at}每一條的中文和英文都要填`);
  };
  for (const [i, c] of (Array.isArray(site.capabilities) ? site.capabilities : []).entries()) {
    if (!isObject(c)) continue;
    const at = `能力「${zhOr(c.label, c.id ?? `第 ${i + 1} 個`)}」`;
    texts(c.how, `${at}：做法（how）`);
    texts(c.todo, `${at}：待補（todo）`);
    if (c.examples !== undefined) {
      if (!Array.isArray(c.examples)) errors.push(`${at}：例子（examples）要是一個清單`);
      else for (const [j, x] of c.examples.entries()) {
        if (!isObject(x)) { errors.push(`${at}：第 ${j + 1} 個例子格式壞了`); continue; }
        bad(both(x.text), `${at}：第 ${j + 1} 個例子的中文和英文都要填`);
        refs(x.projects, `${at}第 ${j + 1} 個例子`);
      }
    }
    if (c.skills !== undefined) {
      if (!Array.isArray(c.skills)) errors.push(`${at}：技術標籤（skills）要是一個清單`);
      else {
        const ids = new Set();
        for (const [j, s] of c.skills.entries()) {
          if (!isObject(s)) { errors.push(`${at}：第 ${j + 1} 個技術標籤格式壞了`); continue; }
          const where = `${at}的技術標籤「${zhOr(s.label, s.id ?? `第 ${j + 1} 個`)}」`;
          bad(SLUG.test(s.id ?? '') && !ids.has(s.id), `${where}：代號要是獨一無二的小寫英文、數字和 -`);
          ids.add(s.id);
          bad(both(s.label), `${where}：中文和英文名稱都要填`);
          bad(SKILL_STATUS.includes(s.status), `${where}：status 只能是 "known"（作品裡找得到）或 "learning"（學習中）`);
          refs(s.projects, where);
        }
      }
    }
    if (c.deep !== undefined) refs(c.deep, `${at}的深潛連結（deep）`);
    if (c.rows !== undefined) {
      if (!Array.isArray(c.rows)) errors.push(`${at}：表格（rows）要是一個清單`);
      else for (const [j, r] of c.rows.entries()) {
        if (!isObject(r)) { errors.push(`${at}：表格第 ${j + 1} 列格式壞了`); continue; }
        const where = `${at}表格「${typeof r.name === 'string' && r.name.trim() ? r.name : `第 ${j + 1} 列`}」`;
        bad(typeof r.name === 'string' && r.name.trim() !== '', `${where}：名稱（name）要填`);
        bad(ROW_KINDS.includes(r.kind), `${where}：kind 只能是 ${ROW_KINDS.map(k => `"${k}"`).join('、')}`);
        bad(r.level === null || r.level === undefined || ROW_LEVELS.includes(r.level), `${where}：level 只能是 null（待補）或 ${ROW_LEVELS.map(k => `"${k}"`).join('、')}`);
        refs(r.projects, where);
        if (r.note != null) bad(both(r.note), `${where}：備註（note）的中文和英文都要填`);
      }
    }
  }
  if (site.radar === undefined) return;
  const r = site.radar;
  if (!isObject(r)) return errors.push('雷達圖（radar）：格式壞了，照 core/README.md 的格式填');
  const max = typeof r.max === 'number' && Number.isFinite(r.max) && r.max > 0 ? r.max : null;
  bad(max !== null, '雷達圖（radar）：max 要是大於 0 的數字');
  bad(r.draft === undefined || typeof r.draft === 'boolean', '雷達圖（radar）：draft（初稿）只能是 true 或 false');
  if (r.note !== undefined) bad(both(r.note), '雷達圖（radar）：說明（note）的中文和英文都要填');
  else bad(r.draft !== true, '雷達圖（radar）：draft 是 true 時要寫說明（note），畫面上會顯示，例如「依專案與紀錄推估的初稿」');
  bad(r.asOf === undefined || (typeof r.asOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.asOf)), '雷達圖（radar）：asOf（依據的資料日期）要像 "2026-12-07"');
  bad(r.charts === undefined, '雷達圖（radar）：舊格式的 charts 已經換成 layers（一張圖疊幾層），照 core/README.md 改');
  const axes = Array.isArray(r.axes) ? r.axes : [];
  bad(axes.length >= 3 && axes.length <= RADAR_MAX_AXES, `雷達圖（radar）：軸（axes）要有 3 到 ${RADAR_MAX_AXES} 個`);
  const axisIds = new Set();
  for (const [i, a] of axes.entries()) {
    const at = `雷達圖第 ${i + 1} 個軸`;
    if (!isObject(a)) { errors.push(`${at}：格式壞了`); continue; }
    bad(SLUG.test(a.id ?? '') && !axisIds.has(a.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    axisIds.add(a.id);
    bad(both(a.label), `${at}：中文和英文名稱都要填`);
    if (a.short !== undefined) bad(both(a.short), `${at}：圖上的短名稱（short）中文和英文都要填，或整個拿掉`);
  }
  if (!Array.isArray(r.layers) || !r.layers.length) return errors.push('雷達圖（radar）：layers 要是至少一層的清單');
  bad(r.layers.length <= RADAR_MAX_LAYERS, `雷達圖（radar）：最多 ${RADAR_MAX_LAYERS} 層（顏色只有 ${RADAR_MAX_LAYERS} 個通過檢查）`);
  const layerIds = new Set();
  for (const [i, l] of r.layers.entries()) {
    if (!isObject(l)) { errors.push(`雷達圖第 ${i + 1} 層：格式壞了`); continue; }
    const at = `雷達圖「${zhOr(l.label, l.id ?? `第 ${i + 1} 層`)}」`;
    bad(SLUG.test(l.id ?? '') && !layerIds.has(l.id), `${at}：代號要是獨一無二的小寫英文、數字和 -`);
    layerIds.add(l.id);
    bad(both(l.label), `${at}：中文和英文名稱都要填`);
    if (l.hint !== undefined) bad(both(l.hint), `${at}：這層怎麼估（hint）的中文和英文都要填`);
    bad(l.inferred === undefined || typeof l.inferred === 'boolean', `${at}：inferred（推測）只能是 true 或 false`);
    if (!isObject(l.scores)) { errors.push(`${at}：scores 要像 { "軸代號": { "value": 3, "basis": { "zh", "en" } } }`); continue; }
    for (const id of axisIds) {
      const s = l.scores[id];
      if (!isObject(s)) { errors.push(`${at}：軸「${id}」沒有分數（要寫 value 和依據 basis）`); continue; }
      bad(typeof s.value === 'number' && Number.isFinite(s.value) && s.value >= 0 && (max === null || s.value <= max), `${at}：軸「${id}」的值要是 0 到 ${max ?? 'max'} 的數字`);
      bad(both(s.basis), `${at}：軸「${id}」要寫依據（basis，中英文），指出是哪些作品或紀錄`);
      refs(s.projects, `${at}軸「${id}」的依據`);
    }
    for (const id of Object.keys(l.scores)) bad(axisIds.has(id), `${at}：scores 裡的「${id}」不是任何一個軸`);
  }
}

/** 作品卡上的一句閒聊（blurb）超過這麼多字就擋下：它只能是一行。中文一字算一，英文算字元。 */
export const BLURB_LIMIT = { zh: 40, en: 90 };
/** 作品的一句閒聊（blurb）：可以不寫或 null；寫了就中英文都要有，而且是一行。 */
function validateBlurb(b, at, errors) { validateLine(b, at, errors, '一句閒聊（blurb）', BLURB_LIMIT); }
/** 作品的定位（positioning）：它是什麼東西（輸入法產品、agent loop 產品、SDK…），卡片上名稱上面那一行。中英都要、一行。 */
export const POSITIONING_LIMIT = { zh: 30, en: 72 };
/** 一行的中英文字（blurb、positioning）：中英文都要有、不換行、不超過 limit。 */
function validateLine(b, at, errors, name, limit) {
  if (!both(b)) return errors.push(`${at}：${name}要中英文都填，或整個拿掉（null）`);
  const short = name.replace(/（.*/, '');
  for (const lang of ['zh', 'en']) {
    const text = b[lang].trim();
    if (/[\r\n]/.test(text)) errors.push(`${at}：${short}（${lang}）只能有一行`);
    if ([...text].length > limit[lang]) errors.push(`${at}：${short}（${lang}）太長了，最多 ${limit[lang]} 個字`);
  }
}

/** 首頁精選的兩種卡（docs/design/showcase-card-template.md）。 */
export const SHOWCASES = ['intro', 'bleed'];
const COLOR = /^#[0-9a-fA-F]{6}$/;
/** 作品自己的標誌（icon）：logo 檔（.svg／.png／.webp，放網站裡）或 { glyph, fg?, bg? }。不能拿截圖（封面）當標誌。 */
export function validateIcon(icon, at, errors, local) {
  if (typeof icon === 'string') {
    if (!/\.(svg|png|webp)$/i.test(icon)) return errors.push(`${at}：標誌（icon）檔要是 .svg、.png 或 .webp`);
    if (/^assets\/covers\//.test(icon) || /\/media\//.test(icon)) errors.push(`${at}：標誌（icon）不能用截圖或封面，要用作品自己的 logo`);
    return local(icon, `${at}的標誌`);
  }
  if (!icon || typeof icon !== 'object' || Array.isArray(icon)) return errors.push(`${at}：標誌（icon）要是檔案路徑或 { glyph, fg, bg }`);
  for (const k of Object.keys(icon)) if (!['glyph', 'fg', 'bg'].includes(k)) errors.push(`${at}：標誌（icon）不認得「${k}」`);
  if (typeof icon.glyph !== 'string' || !icon.glyph.trim() || [...icon.glyph.trim()].length > 2) errors.push(`${at}：標誌的 glyph 要是一到兩個字`);
  for (const k of ['fg', 'bg']) if (icon[k] != null && !COLOR.test(icon[k])) errors.push(`${at}：標誌的 ${k} 要像 #2255D6`);
}
/** 站長推薦（rating）：可以不寫或 null（卡片上就沒有推薦標籤）；寫了要是 1 到 RATING_MAX 的整數。作品和合集成員都可以寫。 */
export function validateRating(rating, at, errors) {
  if (rating != null && !(Number.isInteger(rating) && rating >= 1 && rating <= RATING_MAX)) errors.push(`${at}：推薦（rating）要是 1 到 ${RATING_MAX} 的整數，或整個拿掉`);
}
/** 合集（例如 PersonalToolZoo）裡的每一件：代號、中英標題與簡介、連結；icon、image（真的介面截圖）、version、tags、download（發佈頁，https://）、rating（站長推薦 1–5）可選。 */
export function validateMembers(members, at, errors, local) {
  if (!Array.isArray(members)) return errors.push(`${at}：members 要是一個清單`);
  const ids = new Set();
  for (const m of members) {
    const mat = `${at}的「${m?.slug ?? '?'}」`;
    if (!m || typeof m !== 'object') { errors.push(`${at}：members 裡有一筆格式壞了`); continue; }
    if (!SLUG.test(m.slug ?? '') || ids.has(m.slug)) errors.push(`${mat}：代號要是唯一的小寫英文、數字和 -`);
    ids.add(m.slug);
    if (!both(m.title)) errors.push(`${mat}：中文和英文標題都要填`);
    if (!both(m.summary)) errors.push(`${mat}：中文和英文簡介都要填`);
    local(m.url, `${mat}的連結`);
    if (m.image != null) local(m.image, `${mat}的截圖`);
    if (m.download != null && !isRemote(m.download)) errors.push(`${mat}：下載連結（download）要是 https:// 開頭的網址`);
    if (m.icon != null) validateIcon(m.icon, mat, errors, local);
    if (m.tags != null && !(Array.isArray(m.tags) && m.tags.every(x => typeof x === 'string' && x.trim()))) errors.push(`${mat}：標籤格式不對`);
    if (m.version != null && typeof m.version !== 'string') errors.push(`${mat}：version 要是文字`);
    validateRating(m.rating, mat, errors);
  }
}

/** 深潛分頁（deep）的欄位；每個都可以不寫，缺的畫面寫「待補」。不認得的欄位會擋下，免得打錯字沒人發現。 */
export const DEEP_KEYS = ['role', 'problem', 'constraints', 'pipeline', 'architecture', 'hardest', 'decisions', 'results', 'conventions', 'change', 'evidence'];

/**
 * 作品的深潛分頁（給資深工程師看的那一層）。格式說明在 core/README.md「作品的深潛分頁」。
 * 文字一律中英都填（這一層是公開的、雙語的）；evidence 的 url 可以是 null（私有的東西只寫名字）。
 */
function validateDeep(d, at, errors, local) {
  const bad = (ok, message) => { if (!ok) errors.push(message); };
  if (!isObject(d)) return errors.push(`${at}：深潛（deep）的格式壞了，要嘛整個拿掉，要嘛照 core/README.md 的格式填`);
  const where = `${at}的深潛`;
  for (const k of Object.keys(d)) bad(DEEP_KEYS.includes(k), `${where}：不認得的欄位「${k}」`);
  const text = (v, name) => { if (v !== undefined) bad(both(v), `${where}：${name}的中文和英文都要填`); };
  const texts = (v, name) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return errors.push(`${where}：${name}要是一個清單`);
    for (const x of v) bad(both(x), `${where}：${name}每一條的中文和英文都要填`);
  };
  text(d.role, '角色（role）'); text(d.problem, '問題（problem）'); text(d.hardest, '最難的地方（hardest）'); text(d.change, '現在會改的（change）');
  texts(d.constraints, '限制（constraints）'); texts(d.architecture, '架構說明（architecture）'); texts(d.conventions, '規範（conventions）');
  if (d.pipeline !== undefined) bad(typeof d.pipeline === 'string' && d.pipeline.trim() !== '', `${where}：一行架構（pipeline）要是文字`);
  if (d.decisions !== undefined) {
    if (!Array.isArray(d.decisions)) errors.push(`${where}：決策（decisions）要是一個清單`);
    else for (const [i, x] of d.decisions.entries()) {
      const n = `第 ${i + 1} 個決策`;
      if (!isObject(x)) { errors.push(`${where}：${n}格式壞了`); continue; }
      bad(both(x.topic) && both(x.choice) && both(x.why), `${where}：${n}的題目（topic）、選了什麼（choice）、為什麼（why）都要中英文`);
      bad(pairOk(x.cost), `${where}：${n}的代價（cost）要中英文都填，或是 null`);
    }
  }
  if (d.results !== undefined) {
    if (!Array.isArray(d.results)) errors.push(`${where}：結果（results）要是一個清單`);
    else for (const [i, x] of d.results.entries()) {
      const n = `第 ${i + 1} 個結果`;
      if (!isObject(x)) { errors.push(`${where}：${n}格式壞了`); continue; }
      bad(typeof x.value === 'string' && x.value.trim() !== '', `${where}：${n}要有數字或一句話（value）`);
      bad(both(x.label), `${where}：${n}的說明（label）要中英文`);
      bad(pairOk(x.note), `${where}：${n}的附註（note）要中英文都填，或是 null`);
    }
  }
  if (d.evidence !== undefined) {
    if (!Array.isArray(d.evidence)) errors.push(`${where}：證據（evidence）要是一個清單`);
    else for (const [i, x] of d.evidence.entries()) {
      const n = `第 ${i + 1} 個證據`;
      if (!isObject(x)) { errors.push(`${where}：${n}格式壞了`); continue; }
      bad(both(x.label), `${where}：${n}的文字（label）要中英文`);
      if (x.url != null) local(x.url, `${where}：${n}的連結`);
    }
  }
}
