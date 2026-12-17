// 所有版型共用的 API：載入內容、雙語、經歷、最近動態、主題、文章、日誌、Gallery 狀態、開啟作品、預覽短片、捲動位置。只給資料和行為，不帶任何樣式。說明見 core/README.md。
import { defaults, readState, writeState, query, tagsOf, readView, withView, scrollKey } from './gallery.js';
import { sortJourney, groupJourney, period, journeyImages } from './journey.js';
import { clipRange, pastEnd, decide, frugal } from './preview.js';
import { buildActivity } from './activity.js';
import { buildPosts, filterPosts, bodyFile, yearsOf, postsFor, isPublicPost, postAccess, withSeriesOrder } from './posts.js';
import { pendingSeriesIds, standInsFor } from './columns.js';
import { getViewer, onViewerChange } from './dev-mode.js';
import { buildLog, buildCategories } from './log.js';
import { buildTopics } from './topics.js';
import { parseMarkdown, renderMarkdown } from './markdown.js';
import { gamesOf, playTarget } from './games.js';

const ROOT = new URL('../', import.meta.url);
const LANG_KEY = 'site-lang';
const NOTE_ID = 'site-new-tab-note';
const isExternal = url => /^https?:/i.test(url);
/** 新加的介面文字；data/site.json 的 ui 有寫就用那邊的。 */
const UI_DEFAULTS = {
  newTab: { zh: '（在新分頁開啟）', en: '(opens in a new tab)' },
  previewHover: { zh: '{title}：預覽影片，按一下打開作品', en: '{title}: preview clip, click to open' },
  previewTap: { zh: '{title}：按一下播放預覽影片，再按一下打開作品', en: '{title}: click to play a preview clip, click again to open' },
  previewOpen: { zh: '{title}：打開作品', en: '{title}: open' },
};

/** 建立元素。文字一律當純文字，不會被當成 HTML。on* 是事件，null／false 的屬性略過。 */
export function el(tag, attrs = {}, ...children) {
  const svg = ['svg', 'g', 'path', 'line', 'circle', 'rect', 'text', 'polyline', 'polygon', 'ellipse', 'defs'].includes(tag);
  const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(c => c != null && c !== false));
  return node;
}

function initialLang() {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'zh' || asked === 'en') return asked;
  try { const saved = localStorage.getItem(LANG_KEY); if (saved === 'zh' || saved === 'en') return saved; } catch { /* 不能存就算了 */ }
  return 'zh';
}

/** 這個版型看得到的頁：show 是 true，而且沒寫 needs，或 needs 在版型的 supports 裡（沒有那一頁的版型就不會畫出壞連結）。 */
export const pageListed = (page, supports = []) => Boolean(page?.show) && (!page.needs || new Set(supports).has(page.needs));

async function getJson(path) {
  const response = await fetch(new URL(path, ROOT));
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

/**
 * 載入全站內容。失敗時在 <main> 放一行提示，並把錯誤丟出來。
 * activity: true 時多讀 data/activity.json（可以失敗：沒有檔案、格式不對、太舊都退回作品的加入日期），給 site.activity 與 project.live。
 * 沒給時不多抓任何檔案，site.activity 一樣在（status 是 'missing'）。
 * posts: true 時多讀 data/posts.json（site.posts、site.post()、site.postsBy()、site.postBody()）；log: true 時多讀 data/log.json
 * 與 data/activity.json（site.log）。兩個都可以失敗：檔案不在就是空的清單。沒給時不多抓檔案：site.posts 是空的，site.log 也是空的時間線。
 * supports：這個版型有哪些頁（例如 ['writing', 'log']）。pages 裡寫了 needs 的頁，只有 needs 在 supports 裡才會出現在 site.pages，
 * 所以沒有那一頁的版型不會畫出壞掉的連結。沒寫 needs 的頁照舊。
 */
/** A project's own mark: a logo file (made into a full URL) or a { glyph, fg, bg } spec, as written; anything else → null (the initial is drawn). */
const iconOf = icon => typeof icon === 'string' && icon ? new URL(icon, ROOT).href
  : icon && typeof icon === 'object' && typeof icon.glyph === 'string' ? icon : null;
export async function loadSite({ activity: withActivity = false, posts: withPosts = false, log: withLog = false, supports = [] } = {}) {
  let info, data, activityRaw = null, postsRaw = null, logRaw = null, columnsRaw = null;
  try {
    [info, data, activityRaw, postsRaw, logRaw, columnsRaw] = await Promise.all([getJson('data/site.json'), getJson('data/lab-projects.json'),
      withActivity || withLog ? getJson('data/activity.json').catch(() => null) : null,
      withPosts ? getJson('data/posts.json').catch(() => null) : null,
      withLog ? getJson('data/log.json').catch(() => null) : null,
      withPosts ? getJson('data/columns.json').catch(() => null) : null]);
  } catch (error) {
    document.querySelector('main')?.append(el('p', { class: 'load-error', role: 'alert' }, '內容沒有載入成功，請重新整理。 The content did not load. Please refresh.'));
    throw error;
  }
  const projects = data.projects.map(p => ({
    ...p,
    url: new URL(p.url, ROOT).href,
    cover: p.cover && new URL(p.cover, ROOT).href,
    preview: p.preview?.src ? { start: 0, end: null, ...p.preview, src: new URL(p.preview.src, ROOT).href,
      poster: p.preview.poster ? new URL(p.preview.poster, ROOT).href : null } : null,
    external: isExternal(p.url),
    icon: iconOf(p.icon),
    // a collection (e.g. PersonalToolZoo) lists its pieces in members; each becomes a small project-like object the cards can draw
    // what a collection calls its members (memberNoun: { zh, en }); 工具 / tools unless the collection says otherwise
    memberNoun: p.memberNoun ?? { zh: '工具', en: 'tools' },
    members: Array.isArray(p.members) ? p.members.map(m => ({ type: 'repo', open: 'page', tags: [], category: p.category, ...m,
      url: new URL(m.url, ROOT).href, external: isExternal(m.url), icon: iconOf(m.icon), cover: m.image ? new URL(m.image, ROOT).href : null, preview: null })) : [],
  }));
  const activity = buildActivity(activityRaw, info.activity, projects, { today: new Date() });
  for (const p of projects) p.live = activity.liveFor(p);   // { stars, pushedAt, archived, url, release, updated } 或 null
  const listeners = new Set();
  info.ui = { ...UI_DEFAULTS, ...info.ui };
  const tracks = info.tracks ?? [];
  const can = new Set(Array.isArray(supports) ? supports : []);
  const listed = p => pageListed(p, can);
  // sample: true（範例文章）與 reviewed: false（AI 寫好、站長還沒審過）一般訪客都看不到；developer 才看得到全部（core/posts.js postsFor）。
  // 從這裡濾掉就好：site.posts／site.post()／site.postsBy() 和用它們的 columns、topics、每一個數字都跟著濾。
  // 身分（core/dev-mode.js 的 getViewer）只在載入時看一次（site.viewer），所有資料都依它算好；身分一變（這一頁、別的分頁、
  // 上一頁從快取回來時已經換了）就整頁重新載入，每一頁都一樣。?dev=1／?dev=0 在 dev-mode.js 載入時就處理完、網址也清掉了，
  // 那時還沒人訂閱，所以不會重載；重載後身分跟 site.viewer 一樣，也不會再重載。
  const viewer = getViewer();
  // 一篇系列文是「專欄」還是「寫作」，看它的系列在 data/columns.json 的 place（core/posts.js isColumnPost／isWritingPost）
  const writingSeries = new Set((columnsRaw?.series ?? []).filter(s => s?.place === 'writing').map(s => s.id));
  // series.order 沒寫的文章由 columns.json 的 episodes 位置補上（core/posts.js withSeriesOrder：系列順序只有 episodes 一個來源）
  // 過濾前的整份清單只留在這裡（不掛在 site 上）：給「這篇存在、只是還沒審」的判斷用，見 postAccess／pendingSeriesIds；畫面拿不到標題
  const everyPost = withSeriesOrder(buildPosts(postsRaw), columnsRaw).map(p => p.series ? { ...p, inColumn: !writingSeries.has(p.series.id) } : p);
  const posts = postsFor(everyPost, viewer);
  onViewerChange(v => { if (v !== viewer) location.reload(); });
  addEventListener('pageshow', e => { if (e.persisted && getViewer() !== viewer) location.reload(); });
  const log = buildLog({ raw: logRaw, activity: withLog ? activity : null, weeks: info.activity?.weeks,
    topicsOf: p => Array.isArray(p.topics) ? p.topics : [], categories: info.logCategories });
  const topics = buildTopics(info.topics, { projects, posts, entries: log.entries });
  // 經歷的圖片（照片、證書）：網址轉成完整的；沒有圖片的經歷 images 是空的清單
  const journeyRaw = (Array.isArray(info.journey) ? info.journey : []).map(j => ({ ...j, images: journeyImages(j).map(img => ({ ...img, src: new URL(img.src, ROOT).href })) }));
  const site = {
    ...info,
    tracks,
    /** 排好的經歷：照 tracks 的順序，同一條裡新的在前，沒有時間的放最後。 */
    journey: sortJourney(tracks, journeyRaw),
    /** 依 tracks 分組：[{ track, entries }]，沒有內容的 track 也在（entries 是空的）。 */
    journeyGroups: groupJourney(tracks, journeyRaw),
    /** 一筆經歷的時間，用目前的語言：「2019 – 2023」「2021 年 9 月 – 至今」；沒有時間回傳 null。 */
    period: entry => period(entry, site.lang),
    /** 最近在做什麼（GitHub 活動＋手寫的「正在做」與每週一句話）。說明見 core/README.md。 */
    activity,
    photo: info.photo && new URL(info.photo, ROOT).href,
    projects,
    featured: projects.filter(p => p.focus),
    categories: Object.entries(data.categories).map(([id, label]) => ({ id, label })),
    pages: info.pages.filter(listed),
    /** 依 id 找頁面；自訂頁用 page.html?id=xxx，沒給 id 就看網址。找不到、沒公開、或這個版型沒有那一頁（needs）回傳 undefined。 */
    page: (id = new URLSearchParams(location.search).get('id')) => info.pages.find(p => p.id === id && listed(p)),
    /** 版型宣告有的頁（loadSite 的 supports）。 */
    supports: can,
    /** 主題：每個主題的作品、文章、日誌與要不要公開（public）。說明見 core/README.md。 */
    topics,
    topic: id => topics.find(t => t.id === id),
    /** 日誌的分類：[{ id, label, n }]，照 site.json 的 logCategories 的順序；名稱就是那個主題的名稱。說明見 core/README.md。 */
    logCategories: buildCategories(info.logCategories, info.topics, log.entries),
    /** 載入時的身分：'developer' 或 'visitor'（core/dev-mode.js）；身分一變整頁重載，所以整頁都用這一個。 */
    viewer,
    /** 這篇一般瀏覽者看不看得到（core/posts.js isPublicPost）；false 的只會出現在 developer 的畫面。 */
    isPublicPost,
    /** 文章（published 與 planned，已排好，已依身分濾好）；loadSite({ posts: true }) 才有。 */
    posts,
    post: key => posts.find(p => p.id === key || (p.hash && p.hash === key)),   // 代號或 7 碼 hash 都找得到同一篇
    /** 一個 key（代號或 7 碼 hash）在這個身分下是哪一種：{ status: 'open'|'pending'|'missing', place }（core/posts.js postAccess）；不回傳標題。 */
    postAccess: key => postAccess(everyPost, key, viewer),
    /** 存在、但這個身分還看不到（審核中）的專欄系列代號（core/columns.js pendingSeriesIds）；developer 是空的。 */
    pendingSeries: pendingSeriesIds(columnsRaw, everyPost, viewer),
    /** 審核中系列的替代系列 { 審核中代號: 已公開代號 }（data/columns.json standIn；core/columns.js standInsFor）。 */
    standIns: standInsFor(columnsRaw, pendingSeriesIds(columnsRaw, everyPost, viewer)),
    /** 篩選文章：{ topic, kind, status, year, sample }。 */
    postsBy: query => filterPosts(posts, query),
    postYears: () => yearsOf(posts),
    /**
     * 讀一篇文章的正文並轉成元素：{ status: 'ok'|'missing'|'planned', lang, fallback, nodes }。
     * 目前語言沒有正文就用另一個語言（fallback: true，畫面要標出來）；檔案不在是 'missing'，畫面寫「內容還沒放上來」。
     * postUrl(id) 是版型的文章網址，正文裡寫 [文字](post:<id>) 就會連過去。
     */
    async postBody(post, { postUrl = null } = {}) {
      const pick = bodyFile(post, site.lang);
      if (!pick) return { status: 'planned', lang: site.lang, fallback: false, nodes: [] };
      const missing = { status: 'missing', lang: pick.lang, fallback: pick.fallback, nodes: [] };
      let text;
      try {
        const response = await fetch(new URL(pick.file, ROOT));
        if (!response.ok) return missing;
        text = await response.text();
      } catch { return missing; }
      const nodes = renderMarkdown(parseMarkdown(text), { h: el, post: postUrl,
        link: url => url.startsWith('#') ? { href: url } : linkAttrs(site, url), image: url => new URL(url, ROOT).href });
      return { status: 'ok', lang: pick.lang, fallback: pick.fallback, nodes };
    },
    /** 日誌：{ entries, weeks, latest(n) }；loadSite({ log: true }) 才有手寫紀錄與 GitHub 項目。說明見 core/README.md。 */
    log,
    lang: initialLang(),
    /** 取目前語言的文字：t('search')、t('count', {shown, total})，或直接給 {zh, en}。 */
    t(key, values = {}) {
      const entry = typeof key === 'string' ? info.ui[key] : key;
      return (entry?.[site.lang] ?? String(key)).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
    },
    setLang(lang) {
      site.lang = lang;
      try { localStorage.setItem(LANG_KEY, lang); } catch { /* 不能存就算了 */ }
      const url = new URL(location.href);
      if (url.searchParams.has('lang')) { url.searchParams.set('lang', lang); history.replaceState(history.state, '', url); }
      apply();
    },
    toggleLang() { site.setLang(site.lang === 'zh' ? 'en' : 'zh'); },
    /** 立刻執行一次，之後每次換語言再執行。畫面的 render 放這裡。 */
    onLang(fn) { listeners.add(fn); fn(site.lang); return () => listeners.delete(fn); },
  };
  function apply() {
    document.documentElement.lang = site.lang === 'zh' ? 'zh-Hant' : 'en';
    for (const node of document.querySelectorAll('[data-t]')) node.textContent = site.t(node.dataset.t);
    const note = document.getElementById(NOTE_ID);
    if (note) note.textContent = site.t('newTab');
    listeners.forEach(fn => fn(site.lang));
  }
  apply();
  watchView(site);
  keepScroll();
  import('./device-note.js').then(m => m.showDeviceNote(site.lang)).catch(() => {}); // 手機上提示電腦版有更多互動
  return site;
}

/**
 * Gallery 控制器：狀態在網址查詢字串（q、category、tag、sort、topic）。onChange 收到 {items, counts, topics, shown, total, state, tags}。
 * 網址裡的 topic 不是公開的主題時當成沒有（不公開的主題不會因為猜到代號就被篩出來）。
 */
export function createGallery(site, onChange) {
  let state = readState(location.search);
  if (state.topic && !site.topics.some(x => x.public && x.id === state.topic)) state.topic = defaults.topic;
  const tags = tagsOf(site.projects);
  const emit = () => onChange({ ...query(site.projects, state, site.lang), state: { ...state }, tags });
  const set = patch => {
    state = { ...state, ...patch };
    history.replaceState(history.state, '', location.pathname + writeState(state, location.search) + location.hash);
    emit();
  };
  site.onLang(emit);
  return { set, reset: () => set(defaults) };
}

/** 給螢幕閱讀器的「在新分頁開啟」：整頁只放一個（hidden），外部連結用 aria-describedby 指過來。 */
function newTabNote(site) {
  if (!document.getElementById(NOTE_ID)) document.body.append(el('span', { id: NOTE_ID, hidden: true }, site.t('newTab')));
  return NOTE_ID;
}
const externalAttrs = (site, href) => ({ href, target: '_blank', rel: 'noopener', 'data-external': true, 'aria-describedby': newTabNote(site) });

/**
 * 連結要用的屬性：el('a', linkAttrs(site, project), ...children)。也可以給網址字串：linkAttrs(site, project.repo)。
 * - 外部網址（https://…，例如 GitHub）：新分頁打開，加 data-external（版型用它畫 ↗），
 *   並用 aria-describedby 讓螢幕閱讀器念出「在新分頁開啟」。不會動到 children，版型照原本的方式放文字。
 * - 網站裡的作品：在頁內的作品檢視窗打開（openProject）；按 Ctrl／Shift／中鍵照一般連結。
 * - 網站裡的其他網址字串：一般連結。
 * - 遊戲（分類 play）：沒有自己標題卡的、和外部遊戲，先到遊戲總覽的介紹頁（games/?game=<代號>，core/games.js 的 playTarget）；
 *   外部遊戲在那裡按「開始玩」會先問一次才離開網站。介紹頁自己的「開始玩」給 { intro: false }，直接打開。
 */
export function linkAttrs(site, target, { intro = true } = {}) {
  if (typeof target === 'string') return isExternal(target) ? externalAttrs(site, target) : { href: new URL(target, ROOT).href };
  const project = target;
  if (intro && ['play', 'sim'].includes(project?.category)) {
    const where = playTarget(gamesOf(site.play, site.projects).find(g => g.id === project.slug));
    if (where.intro) return { href: new URL(where.href, ROOT).href };
  }
  if (project.external) return externalAttrs(site, project.url);
  return {
    href: project.url,
    onclick(event) {
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openProject(site, project);
    },
  };
}

let viewer = null;   // 開著的檢視窗 { dialog, slug }

/**
 * 作品檢視窗：網站裡的作品都用它，不管 open 是什麼。沒有樣式，各版型自己畫：
 * .app-dialog（也有 .app-viewer）、.app-dialog-bar、.app-dialog-title、.app-dialog-full、.app-dialog-close、.app-dialog-frame。
 * open 是 "page" 時，「整頁開啟」是預設動作（有 data-default，打開時焦點在它上面）；否則是「關閉」。
 * 打開時網址加 ?view=<slug>（瀏覽器多一筆紀錄，按上一頁就關掉）；關掉時拿掉。Esc 關閉，焦點回到原本按的那個元素。
 * history: false 是網址已經有 ?view= 時用的（分享的連結、按下一頁）。
 */
export function openProject(site, project, { history: push = true } = {}) {
  if (viewer?.slug === project.slug) return viewer.dialog;
  if (viewer) { const old = viewer; viewer = null; old.dialog.close(); }
  const opener = document.activeElement;
  const title = site.t(project.title);
  const fullFirst = project.open === 'page';
  const full = el('a', { class: 'app-dialog-full', href: project.url, 'data-default': fullFirst }, site.t('openFull'));
  const close = el('button', { type: 'button', class: 'app-dialog-close', 'data-default': !fullFirst, onclick: () => dialog.close() }, site.t('close'));
  const dialog = el('dialog', { class: 'app-dialog app-viewer', 'aria-label': title, 'data-slug': project.slug },
    el('div', { class: 'app-dialog-bar' }, el('strong', { class: 'app-dialog-title' }, title), full, close),
    el('iframe', { class: 'app-dialog-frame', src: project.url, title, allow: 'fullscreen' }));
  const current = { dialog, slug: project.slug };
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (viewer !== current) return;   // 被另一個檢視窗換掉了，網址由新的那個管
    viewer = null;
    const strip = () => history.replaceState(history.state, '', location.pathname + withView(location.search, null) + location.hash);
    if (readView(location.search) === project.slug) {
      if (history.state?.view === project.slug) {
        history.back();   // 是自己加的那筆紀錄：退回去
        // 作品在框裡換過頁時，退的可能是框裡的那一頁；網址還有 view 就直接拿掉。
        setTimeout(() => { if (!viewer && readView(location.search) === project.slug) strip(); }, 400);
      } else strip();
    }
    if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
  });
  document.body.append(dialog);
  viewer = current;
  dialog.showModal();
  (fullFirst ? full : close).focus({ preventScroll: true });
  if (push && readView(location.search) !== project.slug) {
    const state = history.state && typeof history.state === 'object' ? history.state : {};
    history.pushState({ ...state, view: project.slug }, '', location.pathname + withView(location.search, project.slug) + location.hash);
  }
  return dialog;
}

/** 網址的 ?view= 跟檢視窗同步：載入時打開、上一頁／下一頁時開或關。整頁只裝一次。 */
let watching = false;
function watchView(site) {
  if (watching) return;
  watching = true;
  const sync = () => {
    const slug = readView(location.search);
    if (viewer && viewer.slug !== slug) viewer.dialog.close();
    if (!slug || viewer) return;
    const project = site.projects.find(p => p.slug === slug && !p.external);
    if (project) openProject(site, project, { history: false });
    else history.replaceState(history.state, '', location.pathname + withView(location.search, null) + location.hash);
  };
  addEventListener('popstate', sync);
  if (new URLSearchParams(location.search).has('view')) setTimeout(sync, 0);   // 等版型第一次畫完
}

const HOVER_DELAY = 150;   // 滑鼠停這麼久（毫秒）才算想看，只是經過不載入影片
let playingPreview = null; // 整頁同時只播一個
let watchingHidden = false;
const plainClick = e => !(e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);

/**
 * 作品的預覽：一個連結（<a class="preview">），裡面是靜態圖，作品有 preview 時再加一支靜音短片。沒有樣式，說明見 core/README.md。
 * cover：版型平常放的靜態圖，網址或版型自己畫的元素都可以；沒給就用作品的封面。作品的 preview 有 poster 時優先用 poster（跟短片接得上）。
 * - 滑鼠停在上面或用鍵盤移過來：從 start 播到 end（或影片結尾），播完、移開都回到靜態圖。
 * - 觸控：第一下播，播的時候再點一下打開作品。減少動態、省流量或網路很慢時也一樣：不自動播、不預先載入，點了才播。
 * - 播放中點一下、按 Enter，或作品沒有預覽：打開作品（openProject；外部網址照連結在新分頁開）。
 * - 影片第一次想看時才載入；整頁同時只播一個；分頁藏起來或捲出畫面就停。
 * class：.preview、.preview-still、.preview-video、.preview-badge；狀態 .has-preview、.is-loading、.is-playing、.needs-click。
 */
export function previewMedia(site, project, { cover } = {}) {
  const clip = project.preview;
  const title = site.t(project.title);
  const autoplay = () => !reducedMotion() && !frugal(navigator.connection);
  const label = () => site.t(!clip ? 'previewOpen' : autoplay() ? 'previewHover' : 'previewTap', { title });
  const image = clip?.poster ?? (typeof cover === 'string' ? cover : project.cover);
  const still = cover instanceof Node && !clip?.poster ? cover : image ? el('img', { src: image, alt: '', loading: 'lazy', decoding: 'async' }) : el('span');
  still.classList.add('preview-still');
  const attrs = project.external ? externalAttrs(site, project.url) : { href: project.url };
  const root = el('a', { ...attrs, class: 'preview', 'aria-label': label(), 'data-slug': project.slug }, still);
  if (!clip) {
    root.addEventListener('click', e => { if (!plainClick(e) || project.external) return; e.preventDefault(); openProject(site, project); });
    return root;
  }

  const video = el('video', { class: 'preview-video', muted: true, playsinline: true, preload: 'none', 'aria-hidden': 'true', tabindex: '-1',
    disablepictureinpicture: true, disableremoteplayback: true });
  video.muted = true;
  root.append(video, el('span', { class: 'preview-badge', 'aria-hidden': 'true' }, '▶'));
  root.classList.add('has-preview');
  let state = 'still', range = clipRange(clip), broken = false, hoverTimer = 0, lastPointer = null, skipFocus = false, seen = null;
  const ctx = input => ({ state, hasPreview: !broken, autoplay: autoplay(), input });
  const refresh = () => { root.classList.toggle('needs-click', !autoplay()); root.setAttribute('aria-label', label()); };
  const setState = next => {
    state = next;
    root.classList.toggle('is-loading', next === 'loading');
    root.classList.toggle('is-playing', next === 'playing');
  };
  const self = { stop };
  refresh();

  function begin() {   // 知道影片長度之後：跳到 start 再播
    if (state === 'still') return;
    range = clipRange(clip, video.duration);
    if (Math.abs(video.currentTime - range.start) > 0.05) video.currentTime = range.start;
    video.play().catch(() => { if (state !== 'still' && video.paused) stop(); });
  }
  function play() {
    if (playingPreview && playingPreview !== self) playingPreview.stop();   // decide('other')
    playingPreview = self;
    setState('loading');
    if (!video.getAttribute('src')) { video.preload = 'auto'; video.src = clip.src; }
    if (video.readyState >= 1) begin(); else video.addEventListener('loadedmetadata', begin, { once: true });
    seen ??= typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) act(decide('away', ctx())); }) : null;
    seen?.observe(root);
  }
  function stop() {
    clearTimeout(hoverTimer);
    if (playingPreview === self) playingPreview = null;
    seen?.disconnect();
    if (state === 'still') return;
    setState('still');
    video.pause();
  }
  function act(action) {
    if (action === 'play') play();
    else if (action === 'stop') stop();
    else if (action === 'open') { stop(); skipFocus = true; if (!project.external) openProject(site, project); }
  }

  video.addEventListener('playing', () => { if (state !== 'still') setState('playing'); });
  video.addEventListener('timeupdate', () => { if (state === 'playing' && pastEnd(video.currentTime, range)) act(decide('end', ctx())); });
  video.addEventListener('ended', () => act(decide('end', ctx())));
  video.addEventListener('error', () => { broken = true; stop(); });   // 影片壞了就只當一張圖，點了照樣打開作品

  const hovering = e => e.pointerType === 'mouse' || e.pointerType === 'pen';
  root.addEventListener('pointerdown', e => { lastPointer = { type: e.pointerType, at: e.timeStamp }; });
  root.addEventListener('pointerenter', e => {
    if (!hovering(e)) return;
    skipFocus = false;
    refresh();
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => act(decide('enter', ctx(e.pointerType))), HOVER_DELAY);
  });
  root.addEventListener('pointerleave', e => { if (hovering(e)) { clearTimeout(hoverTimer); act(decide('leave', ctx())); } });
  root.addEventListener('focus', () => {
    refresh();
    if (skipFocus) { skipFocus = false; return; }   // 檢視窗關掉後焦點回來，不要又自己播
    if (root.matches(':focus-visible')) act(decide('focus', ctx('keyboard')));
  });
  root.addEventListener('blur', () => act(decide('blur', ctx())));
  root.addEventListener('click', e => {
    if (!plainClick(e)) return;   // Ctrl／Shift／中鍵：照一般連結
    const recent = lastPointer && e.timeStamp - lastPointer.at < 1500 ? lastPointer.type : null;
    const action = decide('activate', ctx(e.pointerType || recent || (e.detail === 0 ? 'keyboard' : 'mouse')));
    if (action === 'open' && project.external) { stop(); return; }   // 讓連結自己在新分頁打開
    e.preventDefault();
    act(action);
  });
  if (!watchingHidden) {
    watchingHidden = true;
    document.addEventListener('visibilitychange', () => { if (document.hidden) playingPreview?.stop(); });
  }
  return root;
}

/**
 * 按上一頁（或重新整理）回來時，回到原本捲到的位置。內容是讀完資料才畫的，所以等版型畫完才捲；
 * 版面還不夠高就每一格再試（最多約 2 秒），使用者自己捲了就停。位置存在 sessionStorage，鍵是路徑加查詢字串（不含 view）。
 * 一般點連結進來的不會捲，從最上面開始。
 */
let keeping = false;
function keepScroll() {
  if (keeping || !('scrollRestoration' in history)) return;
  keeping = true;
  history.scrollRestoration = 'manual';
  const key = () => scrollKey(location.pathname, location.search);
  const save = () => { try { sessionStorage.setItem(key(), String(Math.round(scrollY))); } catch { /* 不能存就算了 */ } };
  addEventListener('pagehide', save);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  const type = performance.getEntriesByType?.('navigation')[0]?.type;
  if (type !== 'back_forward' && type !== 'reload') return;
  let target = 0;
  try { target = Number(sessionStorage.getItem(key())) || 0; } catch { /* 沒有就算了 */ }
  if (target <= 0) return;
  let stopped = false, last = null, frames = 0;
  const stop = () => { stopped = true; };
  for (const name of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(name, stop, { once: true, passive: true });
  const step = () => {
    if (stopped || (last !== null && Math.abs(scrollY - last) > 2)) return;   // 位置不是我們捲的：使用者在動
    const max = document.documentElement.scrollHeight - innerHeight;
    scrollTo({ top: Math.min(target, max), behavior: 'instant' });
    last = scrollY;
    if ((max >= target && document.readyState === 'complete') || ++frames > 120) return;
    requestAnimationFrame(step);
  };
  setTimeout(() => requestAnimationFrame(step), 0);   // loadSite 之後版型同步畫的內容先畫完
}

/**
 * 頁面上的自訂板塊（data/site.json 的 pages[].blocks），回傳元素陣列，沒有樣式。
 * class：.block .block-<type> .block-title .block-body。card(project) 由版型提供，回傳一張作品卡。
 */
export function renderBlocks(site, page, card) {
  const url = value => new URL(value, ROOT).href;
  const body = {
    text: b => site.t(b.text).split(/\n{2,}/).map(p => el('p', {}, p)),
    projects: b => site.projects.filter(p => b.slugs?.length ? b.slugs.includes(p.slug) : p.category === b.category).map(card),
    links: b => el('ul', {}, b.items.map(l => el('li', {}, el('a', linkAttrs(site, l.url), site.t(l.label))))),
    image: b => el('img', { src: url(b.url), alt: site.t(b.alt), loading: 'lazy' }),
    embed: b => el('iframe', { src: url(b.url), title: b.title ? site.t(b.title) : site.t(page.label), loading: 'lazy' }),
  };
  return (page?.blocks ?? []).filter(b => body[b.type]).map(b =>
    el('section', { class: `block block-${b.type}` },
      b.title && el('h2', { class: 'block-title' }, site.t(b.title)),
      el('div', { class: 'block-body' }, body[b.type](b))));
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 動畫迴圈：分頁隱藏時瀏覽器會自己停。回傳停止函式；減少動態時只畫一格。 */
export function animate(draw) {
  let id = 0, last = performance.now();
  const step = now => { draw(now, Math.min(now - last, 50)); last = now; if (!reducedMotion()) id = requestAnimationFrame(step); };
  id = requestAnimationFrame(step);
  return () => cancelAnimationFrame(id);
}
