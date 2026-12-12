// The site's layout — shared view code for every page (Home · Works · Writing · Log · About, plus topic, post, project and travel pages).
// The pages are the HTML files in the site root; their code and styles live here in layout/. Content and behaviour come from core/site.js;
// this file only draws. Each stage is a scene of our own carrying a bento grid of tiles; an elevator on the side marks the stage you are on.
// Eight themes (THEMES below, themes.css); day or night per theme, and a toggle opens a circle of the other one from where you clicked.
import { el, linkAttrs, renderBlocks, reducedMotion } from '../core/site.js';
import { gamesOf, playTarget, introHref } from '../core/games.js';
import { ratingOf, RATING_MAX, firstSentence } from '../core/gallery.js';
import { epLabel } from '../core/columns.js';
import { toggleDevMode, setDevMode, viewerRender } from '../core/dev-mode.js';
export { el, linkAttrs, reducedMotion };

const THEME_KEY = 'chapters-theme';   // day/night, a visitor preference remembered across visits (the key keeps its old name so earlier choices stay)

/* ---------- visited posts: which ones this browser has opened (layout/post.js records; the Writing cards below read it back). Front-end only,
   one browser's own localStorage, never sent anywhere. A read that fails (storage blocked) is treated as "nothing visited yet". The column page
   (layout/column.js) reads the same list for its episodes' "Read" mark and each series' progress. ---------- */
const VISITED_KEY = 'visited-posts';
export const readVisited = () => { try { const v = JSON.parse(localStorage.getItem(VISITED_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
/** Called from a post page once it has a real post to show, so a card here knows it was opened. */
export function markVisited(id) {
  if (!id) return;
  try {
    const list = readVisited();
    if (!list.includes(id)) localStorage.setItem(VISITED_KEY, JSON.stringify([...list, id]));
  } catch { /* storage blocked: visited state just does not persist */ }
}
const isVisited = id => readVisited().includes(id);

/* ---------- a column series' colour, fixed per series id (layout/writing.js's series banner and sort-by-series). The palette is 8 mid-tone,
   fairly saturated colours spaced around the hue wheel so neighbours read as different at a glance but none clashes; all are dark enough for
   white text (same contrast band as ICON_COLORS above). The hash (not Math.random) means a series keeps the same colour on every visit and
   render, without storing anything. ---------- */
const SERIES_COLORS = ['#2563eb', '#0d9488', '#b45309', '#be123c', '#7c3aed', '#0e7490', '#4d7c0f', '#a21caf'];
export const seriesColor = id => SERIES_COLORS[[...String(id ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 11) % SERIES_COLORS.length];
/**
 * The site's themes (?theme=<id>; boot.js sets <html data-skin> before the page paints, remembered for the visit). atlas is the base look in
 * chapters.css, the rest are in themes.css. The first one is the default (gallery, chosen 2026-12-07) and is never written into links.
 * Keep the ids in step with boot.js and the table at the top of themes.css.
 */
export const THEMES = [
  { id: 'gallery', label: { zh: '畫廊白', en: 'Gallery White' } },
  { id: 'mint', label: { zh: '薄荷', en: 'Studio Mint' } },
  { id: 'starmap', label: { zh: '星空', en: 'Starmap' } },
  { id: 'dusk', label: { zh: '黃昏到黎明', en: 'Dusk to Dawn' } },
  { id: 'atlas', label: { zh: '地圖', en: 'Atlas' } },
  { id: 'graphite', label: { zh: '石墨', en: 'Graphite' } },
  { id: 'blueprint', label: { zh: '藍圖薄荷', en: 'Blueprint Mint' } },
  { id: 'observatory', label: { zh: '觀測站', en: 'Observatory' } }];
export const DEFAULT_THEME = THEMES[0].id;
/** The pages this design has; core only lists pages whose needs are in here (see core/README.md). */
export const SUPPORTS = ['writing', 'column', 'log', 'topic', 'post'];
/** What every page of this design loads: posts and the log too, so whether a topic is public (header, footer, About) is the same on every page. */
export const LOAD = { posts: true, log: true, supports: SUPPORTS };
/** Header order and the labels the layout uses for the shared pages (data/site.json keeps its own labels). */
const NAV = ['home', 'gallery', 'writing', 'column', 'log', 'journey'];
const THEME_COLOR = { dark: '#111214', light: '#efeeea' };
window.__motion = true;   // boot.js drops html.anim if this module never arrives

export const copy = {
  skip: { zh: '跳到主要內容', en: 'Skip to main content' },
  stages: { zh: '關卡', en: 'Stages' },
  stage: { zh: 'STAGE', en: 'STAGE' },
  toLight: { zh: '切成白天', en: 'Switch to day' }, toDark: { zh: '切成晚上', en: 'Switch to night' },
  look: { zh: '主題', en: 'Theme' }, lookPick: { zh: '換成「{name}」主題', en: 'Switch to the {name} theme' },
  // stage names (home order: start, topics, works, writing, lately, goal; a stage with nothing to show is left out)
  s1: { zh: '起點', en: 'Start' }, sTopics: { zh: '主題', en: 'Topics' }, s2: { zh: '作品', en: 'Works' }, sWriting: { zh: '寫作', en: 'Writing' },
  s3: { zh: '最近', en: 'Lately' }, s4: { zh: '經歷', en: 'Path' }, s5: { zh: '終點', en: 'Goal' },
  nav: { gallery: { zh: '作品', en: 'Works' }, journey: { zh: '關於', en: 'About' } },
  // labels that mark unfinished content
  draft: { zh: '草稿', en: 'Draft' }, sample: { zh: '範例', en: 'Sample' }, planned: { zh: '規劃中', en: 'Planned' },
  zhOnly: { zh: '中文', en: 'Chinese only' },
  // the owner's rating (data field `rating`, 1–5): the badge's word, and what the tooltip and screen readers say
  ratingWord: { zh: '推薦', en: 'Pick' },
  ratingSays: { zh: '站長推薦 {n}/{max}：我自己覺得它多好用', en: 'My pick, {n}/{max}: how good and useful I find it' },
  deepDive: { zh: '詳情說明', en: 'Details' }, featuredBadge: { zh: '代表作', en: 'Featured' }, privateBadge: { zh: '私有', en: 'Private' },
  kinds: { article: { zh: '原創', en: 'Article' }, tutorial: { zh: '教學', en: 'Tutorial' }, note: { zh: '精選筆記', en: 'Curated note' }, research: { zh: '研究', en: 'Research' } },
  // home: topics and writing stages
  topicsTitle: { zh: '同一套做法，用在這幾個地方', en: 'One way of working, a few places to use it' },
  topicN: { zh: '{n} 件', en: '{n} items' }, topicLatest: { zh: '最新', en: 'Latest' }, topicOpen: { zh: '看這個主題', en: 'Open the topic' },
  nothingYet: { zh: '還沒有內容', en: 'Nothing yet' },
  writingTitle: { zh: '寫下來的東西', en: 'Things written down' },
  allPosts: { zh: '全部 {n} 篇', en: 'All {n}' }, plannedTitle: { zh: '規劃中，還沒寫', en: 'Planned, not written yet' },
  firstPost: { zh: '第一篇在寫。', en: 'The first post is being written.' },
  madePosts: { zh: '寫的文章', en: 'Posts written' }, nArticles: { zh: '篇文章', en: 'articles' }, sArticles: { zh: '寫的文章', en: 'Articles' }, sColumns: { zh: '專欄', en: 'Columns' }, sComing: { zh: '即將發佈', en: 'Coming soon' }, nColumnPosts: { zh: '篇專欄', en: 'column episodes' }, postUnit: { zh: '篇', en: '' },
  openLog: { zh: '看日誌', en: 'Open the log' },
  // writing page: the posts in sections by topic, each post one small card (postCard)
  writingLead: { zh: '研究、原創、教學和精選筆記，一個主題一區。', en: 'Research, articles, tutorials and curated notes, one section per topic.' },
  otherPosts: { zh: '其他', en: 'Other' }, postsN: { zh: '{n} 篇', en: '{n} posts' },
  visitedBadge: { zh: '已讀', en: 'Read' },
  sortLabel: { zh: '排序', en: 'Sort' },
  sortByTopic: { zh: '依主題', en: 'By topic' }, sortByTime: { zh: '依時間', en: 'By time' }, sortBySeries: { zh: '依系列', en: 'By series' },
  seriesTagTitle: { zh: '屬於「{name}」系列', en: 'Part of the "{name}" series' },
  inSeries: { zh: '系列', en: 'Series' },
  // research column (kind: "research"): the pinned section on the writing page, the ADR card on a post, the list on a project's deep dive
  adrBadge: { zh: 'ADR', en: 'ADR' }, adrCard: { zh: '決策摘要（ADR）', en: 'Decision summary (ADR)' },
  adrContext: { zh: '背景', en: 'Context' }, adrOptions: { zh: '選項', en: 'Options' }, adrDecision: { zh: '決定', en: 'Decision' },
  adrConsequences: { zh: '後果', en: 'Consequences' }, adrEvidence: { zh: '證據', en: 'Evidence' },
  relatedResearch: { zh: '相關研究', en: 'Related research' }, relatedReading: { zh: '相關專欄與寫作', en: 'Related columns and writing' }, seriesEpisodesN: { zh: '{n} 篇', en: '{n} episodes' },
  // the column page (column.html, data/columns.json): series of research episodes in order, and the series bar on an episode's post page
  columnLead: { zh: '一個主題一個區塊：每個系列是一組照順序寫下來的深入文章，一篇接著一篇讀。', en: 'One block per theme: each series is a set of in-depth posts written in order, meant to be read one episode after another.' },
  allSeries: { zh: '全部系列', en: 'All series' }, pickSeries: { zh: '點一個系列，就在下面展開它的單集；可以同時打開好幾個，再點一次收起。', en: 'Click a series to open its episodes below; several can be open at once, and a second click closes it.' },
  seriesKicker: { zh: '系列', en: 'Series' }, seriesOngoing: { zh: '連載中', en: 'Ongoing' }, seriesDone: { zh: '完結', en: 'Complete' },
  episodesN: { zh: '{n} 篇', en: '{n} episodes' }, publishedOfN: { zh: '已刊出 {n} 篇', en: '{n} out' },
  readOfN: { zh: '已讀 {n}／{total}', en: 'Read {n} / {total}' }, seriesCountN: { zh: '{n} 個系列 · 已刊出 {eps} 篇', en: '{n} series · {eps} episodes out' },
  closeSeries: { zh: '收起這個系列', en: 'Close this series' },
  noSeries: { zh: '第一個系列正在寫。', en: 'The first series is being written.' },
  epOf: { zh: '第 {n} 篇，共 {m} 篇', en: 'Ep. {n} of {m}' }, prevEp: { zh: '上一篇', en: 'Previous' }, nextEp: { zh: '下一篇', en: 'Next' },
  kindLabel: { zh: '類型', en: 'Kind' }, topicLabel: { zh: '主題', en: 'Topic' }, yearLabel: { zh: '年份', en: 'Year' }, allYears: { zh: '全部年份', en: 'All years' },
  noPosts: { zh: '這個條件下還沒有文章。', en: 'No posts match yet.' },
  // the developer-mode banner (mountDevBanner)
  devBanner: { zh: '開發者模式', en: 'Developer mode' }, devToReview: { zh: '待審 {n} 篇', en: '{n} to review' },
  devHiddenNote: { zh: '一般瀏覽者看不到這{what}：還沒審。看完沒問題，到 studio 勾「已審」就會公開。', en: 'Visitors cannot see this {what}: not reviewed yet. Once it reads right, tick "Reviewed" in studio to publish it.' },
  devWhatPost: { zh: '篇', en: 'post' }, devLeave: { zh: '離開', en: 'Leave' },
  // what only the developer sees (devOnly, devCounts): a quiet badge on posts a visitor cannot see, and all-vs-public beside the counts
  devOnly: { zh: '未審', en: 'Not reviewed' }, devCounts: { zh: '開發者：全部 {all}／公開 {pub}', en: 'Developer: all {all} / public {pub}' },
  // post page
  onlyIn: { zh: '這篇目前只有{lang}。', en: 'This post is only in {lang} for now.' }, langName: { zh: { zh: '中文', en: 'Chinese' }, en: { zh: '英文', en: 'English' } },
  bodyMissing: { zh: '這篇的內容還沒放上來。', en: 'The text of this post is not up yet.' },
  plannedPost: { zh: '這篇還在規劃中，還沒寫。', en: 'This post is planned and not written yet.' },
  sourceCard: { zh: '來源', en: 'Source' }, srcTitle: { zh: '原文', en: 'Original' }, srcAuthor: { zh: '作者', en: 'Author' }, srcSite: { zh: '出處', en: 'Published in' },
  srcPublished: { zh: '原文日期', en: 'Original date' }, srcAccessed: { zh: '讀的日期', en: 'Read on' }, srcLicense: { zh: '授權', en: 'Licence' },
  readOriginal: { zh: '讀原文', en: 'Read the original' },
  noteRule: { zh: '這是讀後筆記：重點是自己的話，引文只有一兩句；完整內容請讀原文。', en: 'A reading note: the points are in my own words with a sentence or two quoted; read the original for the full text.' },
  takedown: { zh: '作者若希望撤下或修改，請來信：', en: 'If the author would like this taken down or changed, please write to ' },
  relatedWork: { zh: '相關作品', en: 'Related work' }, relatedPosts: { zh: '相關文章', en: 'Related posts' },
  testedEnv: { zh: '適用環境', en: 'Tested with' }, testedOn: { zh: '最後驗證', en: 'Last checked' }, updatedOn: { zh: '更新', en: 'Updated' },
  backWriting: { zh: '回到寫作', en: 'Back to writing' }, postNotFound: { zh: '沒有這篇文章。', en: 'There is no such post.' },
  // log page
  logLead: { zh: '做完的事，一條一句：手寫的紀錄和 GitHub 自動抓的動態，按年、月摺疊。', en: 'Things done, one line each: hand-written entries and GitHub activity, folded by year and month.' },
  weekRange: { zh: '{from} – {to}', en: '{from} – {to}' }, ownerSrc: { zh: '手寫', en: 'Note' }, ghSrc: { zh: 'GitHub', en: 'GitHub' },
  approxDate: { zh: '大約的日期（只確定月份）', en: 'Approximate date (month only)' }, logEmpty: { zh: '還沒有日誌。', en: 'No log entries yet.' }, logFallback: { zh: '還沒有日誌，先列出作品加入網站的日子。', en: 'No log yet; showing the days projects were added instead.' },
  // topic page
  topicNotReady: { zh: '這個主題還在準備。', en: 'This topic is still being prepared.' },
  topicNow: { zh: '現在', en: 'Now' }, topicWorks: { zh: '作品', en: 'Work' }, topicWriting: { zh: '寫作', en: 'Writing' },
  topicPath: { zh: '學習路線', en: 'Learning path' }, topicLog: { zh: '日誌', en: 'Log' }, introTodo: { zh: '介紹待補', en: 'Introduction to be added' },
  otherTopics: { zh: '其他主題', en: 'Other topics' },
  // about page (the ability cards, radar and tools table have their words in about-cards.js)
  backgroundTitle: { zh: '背景', en: 'Background' }, backgroundLead: { zh: '經歷、學歷與比賽，放在最後。', en: 'Experience, education and competitions, kept for the end.' },
  // the link to the games hub (works page, footer)
  allGames: { zh: '所有遊戲', en: 'All games' }, howToPlay: { zh: '怎麼玩', en: 'How to play' },
  topicAll: { zh: '全部主題', en: 'All topics' },
  // footer columns
  colWorks: { zh: '作品', en: 'Works' }, colWriting: { zh: '寫的東西', en: 'Writing' }, colAbout: { zh: '關於', en: 'About' }, featuredLink: { zh: '代表作', en: 'Featured' },
  // stage 1
  hi: { zh: '嗨，我是', en: 'Hi, I am' },
  latestAdded: { zh: '最近加入', en: 'Latest' },
  nowLabel: { zh: '正在做', en: 'Now' },
  contactMe: { zh: '聯絡我', en: 'Contact me' }, aboutMe: { zh: '關於我', en: 'About me' },
  madeThings: { zh: '做過的東西', en: 'Things made' }, piece: { zh: '件', en: '' },
  countNote: { zh: '產品、小工具、函式庫，和好玩的東西。', en: 'Products, tools, libraries, and things made for fun.' },
  photoTodo: { zh: '照片待補', en: 'Photo to be added' },
  photoCap: { zh: '完整的自我介紹', en: 'The longer introduction' },
  // stage 2
  pickTitle: { zh: '挑幾件做過的東西給你看看', en: 'A few things I have made' },
  allN: { zh: '全部 {n} 件', en: 'All {n}' },
  openIt: { zh: '打開', en: 'Open' }, play: { zh: '開始玩', en: 'Play' }, source: { zh: '原始碼', en: 'Source' },
  byCategory: { zh: '分類', en: 'By category' }, piecesN: { zh: '{n} 件', en: '{n}' },
  // stage 3
  latelyTitle: { zh: '最近在動的東西', en: 'What has moved lately' },
  logTitle: { zh: '加入紀錄', en: 'Additions' },
  logRange: { zh: '{from} 到 {to}，{weeks} 週', en: '{from} to {to}, {weeks} weeks' },
  logNote: { zh: '有新作品加入這個網站的日子（依作品的加入日期）。', en: 'Days a project was added to this site (by its added date).' },
  heatLabel: { zh: '最近 {weeks} 週有作品加入的日子', en: 'Days with a project added in the last {weeks} weeks' },
  // stage 3 with GitHub data (data/activity.json); the labels say exactly what is counted
  ghTitle: { zh: 'GitHub 上的動態', en: 'On GitHub' },
  ghHeatLabel: { zh: '最近 {weeks} 週在 GitHub 的每日活動', en: 'Daily GitHub activity in the last {weeks} weeks' },
  ghNotePrivate: { zh: '每天的 GitHub 貢獻，含私人 repo 的次數（只有數字）· 資料日期 {date}', en: 'Daily GitHub contributions, private ones as counts only · data as of {date}' },
  ghNotePublic: { zh: '每天的 GitHub 貢獻，只算公開的 · 資料日期 {date}', en: 'Daily public GitHub contributions · data as of {date}' },
  ghNoteProfile: { zh: '每天的 GitHub 貢獻（私人的算不算，依個人頁設定）· 資料日期 {date}', en: 'Daily GitHub contributions (private ones if the profile shares them) · data as of {date}' },
  ghNoteRepos: { zh: '列出的公開 repo 每天的 commit 與發布 · 資料日期 {date}', en: 'Commits and releases per day in the listed public repositories · data as of {date}' },
  thisWeek: { zh: '這週', en: 'This week' },
  weekNums: { zh: '{commits} 個 commit · {releases} 個發布', en: '{commits} commits · {releases} releases' },
  less: { zh: '少', en: 'Less' }, more: { zh: '多', en: 'More' },
  focusTitle: { zh: '最近在忙', en: 'Focused on lately' },
  focusNote: { zh: '現在花最多時間的幾件', en: 'Where most of my time goes right now' },
  focusLatest: { zh: '最近一次 · {text} · {date}', en: 'Latest · {text} · {date}' },
  hereTitle: { zh: '在這裡就能打開', en: 'Opens right here' },
  hereNote: { zh: '放在這個網站上的作品', en: 'Projects hosted on this site' },
  nProjects: { zh: '件作品', en: 'projects' }, nCategories: { zh: '類作品', en: 'kinds of work' }, nHosted: { zh: '件可在站內打開', en: 'open on this site' }, nClips: { zh: '件有預覽短片', en: 'with a clip' },
  // stage 4
  pathTitle: { zh: '走過的路，和常用的工具', en: 'The road so far, and the tools' },
  fullPath: { zh: '完整經歷', en: 'Full journey' },
  pathTile: { zh: '經歷', en: 'Experience' },
  todo: { zh: '待補', en: 'To be added' },
  todoN: { zh: '{n} 筆待補', en: '{n} to be added' },
  toolsTitle: { zh: '作品用到的東西', en: 'What the projects use' },
  toolsNote: { zh: '從作品的標籤整理出來；數字是用到的件數。', en: 'Gathered from the project tags; the number is how many projects use it.' },
  // stage 5
  goalTitle: { zh: '走到這裡了，一起做點什麼？', en: 'You made it. Shall we build something?' },
  goalText: { zh: '合作、工作機會、對作品的回饋或 bug，都歡迎到 GitHub 找我。', en: 'Collaboration, work, feedback on a project or a bug: find me on GitHub.' },
  onGitHub: { zh: '到 GitHub 找我', en: 'Find me on GitHub' },
  copyMail: { zh: '複製 Email', en: 'Copy email' }, copied: { zh: '已複製', en: 'Copied' },
  brandLine: { zh: '把複雜的想法，變成真正能運作的東西。', en: 'Turning complicated ideas into things that actually run.' },
  pages: { zh: '頁面', en: 'Pages' }, elsewhere: { zh: '其他地方', en: 'Elsewhere' }, thisSite: { zh: '這個網站', en: 'This site' },
  travelMap: { zh: '旅行地圖', en: 'Travel map' },
  colophon: { zh: '內容來自同一份資料；畫面與場景都是自己畫的。', en: 'Content from one shared data file; the scenes are hand-drawn.' },
  thanks: { zh: '謝謝你走完這一趟', en: 'Thanks for walking through' },
  backToStart: { zh: '回到第 1 關', en: 'Back to stage 1' },
  // journey (the expanded about page)
  meRole: { zh: '做系統、做 AI agent、做好玩的小東西', en: 'Systems, AI agents, and small things for fun' },
  here: { zh: '這裡是完整版', en: 'This is the long version' },
  findMe: { zh: '找到我', en: 'Find me' },
  skills: { zh: '會的東西', en: 'What I use' },
  made: { zh: '做的東西', en: 'Things made' },
  seeWall: { zh: '看作品牆', en: 'See the wall' },
  entryTodo: { zh: '這一筆還沒寫上去。', en: 'This entry is not written yet.' },
  link: { zh: '相關連結', en: 'Related link' },
  // gallery (the works wall)
  wallTitle: { zh: '做過的東西', en: 'Things made' },
  wallLead: { zh: '所有作品。停在卡片上會多看到一點；手機點一下。', en: 'Every project. Rest on a card to see more; tap on a phone.' },
  peekHint: { zh: '停在卡片上可以多看一點', en: 'Rest on a card to see more' },
  total: { zh: '全部', en: 'All' },
  searchPh: { zh: '搜尋', en: 'Search' },
  category: { zh: '類別', en: 'Category' },
  // focus
  focusLead: { zh: '一次讀一件作品。停在圖上會播一小段短片，點一下打開。', en: 'One project at a time. Rest on the picture to play a short clip, click to open.' },
  kind: { zh: '形式', en: 'Form' }, where: { zh: '在哪裡', en: 'Where' }, added: { zh: '加入日期', en: 'Added' }, tagsLabel: { zh: '標籤', en: 'Tags' },
  external: { zh: '外部連結', en: 'External' }, hosted: { zh: '在這個網站上', en: 'Hosted here' },
  types: { hosted: { zh: '網頁作品', en: 'Web app' }, repo: { zh: '程式庫', en: 'Repository' }, game: { zh: '小遊戲', en: 'Game' } },
  caseNotes: { zh: '案例筆記', en: 'Case notes' },
  problem: { zh: '問題', en: 'The problem' }, approach: { zh: '做法', en: 'The approach' }, result: { zh: '結果', en: 'What came of it' },
  // page
  notFound: { zh: '沒有這一頁。', en: 'There is no such page.' },
  backHome: { zh: '回到首頁', en: 'Back to the start' },
};

/* ---------- small helpers ---------- */
export const isTodo = entry => entry.placeholder || (!entry.summary && !entry.org && !entry.from && !entry.to);
export const latestFirst = (a, b) => (b.added ?? '') < (a.added ?? '') ? -1 : (b.added ?? '') > (a.added ?? '') ? 1 : 0;
export const categoryOf = (site, p) => { const c = site.categories.find(c => c.id === p.category); return c ? site.t(c.label) : p.category; };
/** Optional fields this design can read; all may be missing. Nothing is invented when they are. */
export const extra = site => ({
  now: site.now && typeof site.now === 'object' ? site.now : null,
  principles: Array.isArray(site.principles) ? site.principles.filter(p => p?.title || p?.text) : [],
  skills: Array.isArray(site.skills) ? site.skills.filter(s => s?.items?.length) : [],
  contact: site.contact && typeof site.contact === 'object' ? site.contact : null,
});
const svg = (viewBox, inner, attrs = {}) => { const s = el('svg', { viewBox, 'aria-hidden': 'true', focusable: 'false', ...attrs }); s.innerHTML = inner; return s; };
export const icons = {
  github: () => svg('0 0 24 24', '<path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/>'),
  arrow: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6"/>'),
  up: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M7 17L17 7M9 7h8v8"/>'),
  sun: () => svg('0 0 24 24', '<circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>'),
  moon: () => svg('0 0 24 24', '<path fill="currentColor" d="M14.5 2.5a9.5 9.5 0 1 0 7 15.5A8 8 0 0 1 14.5 2.5z"/>'),
  search: () => svg('0 0 24 24', '<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 16l5 5"/>'),
  // the kinds of post: research (a flask), article (a pen), tutorial (an open book), curated note (a bookmark)
  flask: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9 3h6M10 3v6.5L4.6 18.6A2 2 0 0 0 6.3 21.5h11.4a2 2 0 0 0 1.7-2.9L14 9.5V3M7 16h10"/>'),
  pen: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20zM14 7.5l2.5 2.5"/>'),
  book: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 6.5C10.5 5.2 8.6 4.5 6.5 4.5H3v14h3.5c2.1 0 4 .7 5.5 2 1.5-1.3 3.4-2 5.5-2H21v-14h-3.5c-2.1 0-4 .7-5.5 2zM12 6.5v14"/>'),
  // a thing still being made (upcoming.js): a small lock in its status pill
  lock: () => svg('0 0 24 24', '<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.4" fill="currentColor"/>'),
  bookmark: () => svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M6 3.5h12v17l-6-4-6 4z"/>'),
  grid: () => svg('0 0 24 24', '<rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor" opacity=".55"/><rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor" opacity=".3"/>'),
};

/* ---------- theme (night by default; the choice is remembered; a circle of the new theme opens from the click point) ---------- */
export function currentTheme() { return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'; }
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* not allowed to store: the choice lasts for this page only */ }
  syncThemeColor(theme);
  for (const fn of themeListeners) fn(theme);
}
/** The browser chrome follows the page background of the current skin and theme (falls back to the default look's colours). */
function syncThemeColor(theme = currentTheme()) {
  let bg = '';
  try { bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); } catch { /* fine: use the default */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', /^#[0-9a-f]{3,8}$/i.test(bg) ? bg : THEME_COLOR[theme]);
}
const themeListeners = new Set();
export const onTheme = fn => { themeListeners.add(fn); return () => themeListeners.delete(fn); };
/** Switch theme; x,y is where the click happened, so the new theme grows from there. Falls back to a plain switch. */
export function toggleTheme(x = innerWidth / 2, y = innerHeight / 2) {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  const root = document.documentElement;
  if (!document.startViewTransition || reducedMotion() || document.hidden) { applyTheme(next); return; }
  root.classList.add('vt-still');   // chapters.css: no page slide and no header morph during the circle
  const vt = document.startViewTransition(() => applyTheme(next));
  vt.ready.then(() => {
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 700, easing: 'cubic-bezier(.3, .8, .3, 1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => {});
  vt.finished.finally(() => root.classList.remove('vt-still'));
}
const clickPoint = (node, e) => e.clientX || e.clientY ? [e.clientX, e.clientY] : (b => [b.left + b.width / 2, b.top + b.height / 2])(node.getBoundingClientRect());
export const themeClick = node => e => toggleTheme(...clickPoint(node, e));

/* ---------- developer mode: a hidden gesture on the day/night switch (core/dev-mode.js holds the flag itself; ?dev=1 / ?dev=0 in the URL
   is the plain way in and out). Tap or click the switch 14 times (7 round trips) within DEV_GESTURE_WINDOW, the mouse never leaving it, and
   it toggles on (then the same gesture turns it off again). Quiet on purpose: a small flash on the button, nothing that explains itself.
   Counted by where the click lands, not by its target: during the 700 ms theme circle (a view transition) the browser hit-tests the whole
   page as <html>, so clicks then never reach the button and it gets mouseleave/blur; listening on the button itself could never get past 1. */
const DEV_GESTURE_WINDOW = 10000;   // ms: the whole run of clicks has to fit in this long
const DEV_GESTURE_CLICKS = 14;      // 7 round trips
function flashDevGesture(node) {
  if (reducedMotion() || typeof node.animate !== 'function') return;
  try { node.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9) saturate(1.3)' }, { filter: 'brightness(1)' }],
    { duration: 220, iterations: 2, easing: 'ease-in-out' }); } catch { /* no Web Animations: skip the flash, the flag is still set */ }
}
function wireDevGesture(themeBtn) {
  let count = 0, firstAt = 0;
  const reset = () => { count = 0; firstAt = 0; };
  const onButton = e => {
    if (!themeBtn.isConnected) return false;
    if (themeBtn.contains(e.target)) return true;
    const r = themeBtn.getBoundingClientRect();   // keyboard clicks have no point (0,0) and a target, handled above
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };
  // the mouse left the button (by position, so the transition's mouseleave does not count); touch has no hover, so taps elsewhere reset
  document.addEventListener('pointermove', e => { if (count && e.pointerType === 'mouse' && !onButton(e)) reset(); }, { passive: true });
  document.addEventListener('click', e => {
    if (!onButton(e)) { reset(); return; }
    const now = Date.now();
    if (!firstAt || now - firstAt > DEV_GESTURE_WINDOW) { firstAt = now; count = 0; }
    count += 1;
    if (count < DEV_GESTURE_CLICKS) return;
    reset();
    toggleDevMode();
    flashDevGesture(themeBtn);
  }, true);
}
/* the developer banner: a small fixed pill (bottom left) on every page while the viewer is a developer, so the mode is never a secret
   to the person in it; "Leave" turns the flag off. Fades in and out, instantly under reduced motion. */
function mountDevBanner(site) {
  const label = el('span', { class: 'dev-banner-k' });
  // how much is still waiting for review (published, not a sample, not reviewed): the developer's to-do, always in sight
  const toReview = site.viewer === 'developer' ? site.posts.filter(p => !p.planned && !p.sample && !site.isPublicPost(p)).length : 0;
  const todo = el('span', { class: 'dev-banner-todo', hidden: !toReview });
  const leave = el('button', { type: 'button', class: 'dev-banner-leave', onclick: () => setDevMode(false) });
  const banner = el('div', { class: 'dev-banner', role: 'status', hidden: true }, el('i', { 'aria-hidden': 'true' }), label, todo, leave);
  site.onLang(() => { label.textContent = site.t(copy.devBanner); todo.textContent = site.t(copy.devToReview, { n: toReview }); leave.textContent = site.t(copy.devLeave); });
  const fade = (from, to) => reducedMotion() || typeof banner.animate !== 'function' ? null
    : banner.animate([{ opacity: from, translate: `0 ${8 * (1 - from)}px` }, { opacity: to, translate: `0 ${8 * (1 - to)}px` }], { duration: 200, easing: 'ease-out' });
  let showing = false;
  viewerRender(v => {
    showing = v === 'developer';
    if (showing) { if (banner.hidden) { banner.hidden = false; fade(0, 1); } return; }
    if (banner.hidden) return;
    const out = fade(1, 0);
    if (out) out.onfinish = () => { banner.hidden = showing ? banner.hidden : true; };   // re-entered mid-fade: stay up
    else banner.hidden = true;
  });
  document.body.append(banner);
}

/* ---------- motion: html.anim is set by the inline head script; pause everything while the tab is hidden ---------- */
document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('paused', document.hidden));
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', e => { if (e.matches) document.documentElement.classList.remove('anim'); });

/* ---------- the site chrome: pill logo, pill nav, language and theme ---------- */
/** The header pages in this design's order: Home, Works, Writing, Column, Log, About; custom pages (page.html?id=) after them. Focus is reached from Works. */
export function navPages(site) {
  const listed = NAV.map(id => site.pages.find(p => p.id === id)).filter(Boolean);
  const custom = site.pages.filter(p => !NAV.includes(p.id) && p.id !== 'focus');
  return [...listed, ...custom].map(p => ({ ...p, label: copy.nav[p.id] ?? p.label }));
}
export function mountChrome(site, { pageId } = {}) {
  const t = (k, v) => site.t(k, v);
  const skip = el('a', { class: 'skip', href: '#main' }, t(copy.skip));
  const nav = el('nav', { class: 'navp', 'aria-label': 'Site' });
  // day/night: a switch (role switch, checked = night); the knob carries the icon of the side it is on
  const knob = el('span', { class: 'theme-knob', 'aria-hidden': 'true' });
  const themeBtn = el('button', { class: 'theme-toggle', type: 'button', role: 'switch' }, knob);
  themeBtn.addEventListener('click', themeClick(themeBtn));
  wireDevGesture(themeBtn);   // hidden: 14 fast clicks/taps (7 round trips) on the switch toggle dev mode (core/dev-mode.js)
  const langBtn = el('button', { class: 'lang-switch', type: 'button', onclick: () => site.toggleLang() });
  const header = el('header', { class: 'site-header' },
    el('div', { class: 'box header-inner' },
      el('a', { class: 'logo', href: 'index.html' }, site.name, el('span', { class: 'dot-mark' }, '.')),
      nav,
      el('div', { class: 'header-tools' }, langBtn, themeBtn)));
  const labelTheme = () => {
    const dark = currentTheme() === 'dark';
    knob.replaceChildren(dark ? icons.moon() : icons.sun());
    themeBtn.setAttribute('aria-checked', String(dark));
    themeBtn.setAttribute('aria-label', t(dark ? copy.toLight : copy.toDark));
    themeBtn.title = t(dark ? copy.toLight : copy.toDark);
  };
  site.onLang(() => {
    nav.replaceChildren(...navPages(site).map(p => el('a', { href: p.file, 'aria-current': p.id === pageId ? 'page' : null }, t(p.label))));
    keepTheme(header);
    langBtn.textContent = t('language');
    langBtn.setAttribute('lang', site.lang === 'zh' ? 'en' : 'zh-Hant');
    labelTheme();
    keepChrome(header, site.lang);
  });
  onTheme(() => { labelTheme(); keepChrome(header, site.lang); });
  syncThemeColor();
  // boot.js may have put last page's header up already (keepChrome): the real one takes its place, so nothing moves
  const early = document.querySelector('.site-header.is-kept');
  if (early) { early.replaceWith(header); document.body.prepend(skip); } else document.body.prepend(skip, header);
  mountDevBanner(site);
  homeReturn(site, pageId === 'home');
  return header;
}
/* ---------- the header between pages: the pages draw everything after their data loads, so a new page would start with no header and the
   page transition (chapters.css, @view-transition) would have nothing to carry over. The drawn header is kept in sessionStorage (with the
   language and day/night it was drawn for) and boot.js puts it back before the next page's first paint; mountChrome then swaps in the real one.
   Our own markup from the same origin, nothing from outside. ---------- */
const CHROME_KEY = 'site-chrome';
function keepChrome(header, lang) {
  store(s => s.setItem(CHROME_KEY, JSON.stringify({ lang, theme: currentTheme(), html: header.outerHTML })));
}

/* ---------- coming back home: the visitor left home from a block, then clicked the site's Home link (logo, nav, footer) on another page:
   home opens where they were reading, not at the top. Stored per language in sessionStorage as the stage they were in plus the offset
   inside it (so a different layout after a language or width change still lands in the right stage). Only after a Home-link click
   (a short-lived flag set on that click); fresh visits, typed URLs and other links start at the top, and back/forward is left to core.
   The jump is always instant, so reduced motion is respected. ---------- */
const RETURN_KEY = lang => `atlas-home-return:${lang}`;
const RETURN_ARM = 'atlas-home-return-armed';
const HOME_DIR = new URL('../', import.meta.url).pathname;   // the pages sit in the site root, this file in layout/
const isHomeLink = a => {
  if (!a || a.target && a.target !== '_self' || a.hasAttribute('download')) return false;
  try {
    const u = new URL(a.href, location.href);
    return u.origin === location.origin && (u.pathname === HOME_DIR || u.pathname === `${HOME_DIR}index.html`) && !u.hash;
  } catch { return false; }
};
const store = (fn, fallback = null) => { try { return fn(sessionStorage); } catch { return fallback; } };
function homeReturn(site, isHome) {
  if (!isHome) {
    document.addEventListener('click', e => {
      if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (isHomeLink(e.target.closest?.('a[href]'))) store(s => s.setItem(RETURN_ARM, String(Date.now())));
    });
    return;
  }
  const where = () => {
    const top = (document.querySelector('.site-header')?.offsetHeight ?? 0) + 8;
    const stages = [...document.querySelectorAll('.lv[id]')];
    const here = stages.filter(s => s.getBoundingClientRect().top <= top).pop() ?? stages[0];
    return { id: here?.id ?? null, off: here ? Math.round(scrollY - (here.getBoundingClientRect().top + scrollY)) : 0, y: Math.round(scrollY) };
  };
  const save = () => store(s => s.setItem(RETURN_KEY(site.lang), JSON.stringify(where())));
  addEventListener('pagehide', save);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });

  const armed = Number(store(s => { const v = s.getItem(RETURN_ARM); s.removeItem(RETURN_ARM); return v; }));
  const type = performance.getEntriesByType?.('navigation')[0]?.type ?? 'navigate';
  if (!armed || Date.now() - armed > 60000 || type !== 'navigate') return;
  const saved = store(s => JSON.parse(s.getItem(RETURN_KEY(site.lang)) ?? 'null'));
  if (!saved || typeof saved !== 'object' || !(saved.y > 0)) return;
  // the content is drawn after the data loads and images keep arriving: retry each frame (about 2 s at most) until the page is tall enough;
  // stop as soon as the visitor scrolls, taps or types
  let stopped = false, last = null, frames = 0;
  const stop = () => { stopped = true; };
  for (const name of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(name, stop, { once: true, passive: true });
  const step = () => {
    if (stopped || (last !== null && Math.abs(scrollY - last) > 2)) return;
    const anchor = saved.id && document.getElementById(saved.id);
    const target = anchor ? anchor.getBoundingClientRect().top + scrollY + (Number(saved.off) || 0) : saved.y;
    const max = document.documentElement.scrollHeight - innerHeight;
    scrollTo({ top: Math.max(0, Math.min(target, max)), behavior: 'instant' });
    last = scrollY;
    if ((anchor && max >= target && document.readyState === 'complete') || ++frames > 120) return;
    requestAnimationFrame(step);
  };
  setTimeout(() => requestAnimationFrame(step), 0);   // after home's first render, which runs right after loadSite
}

/* ---------- the scene behind a stage: all our own. A sky, a few abstract layers (.bg-1/.bg-2/.bg-3) and one orb;
   what they look like is decided per theme in chapters.css (atlas) and themes.css (gallery wall, mint blobs, a star chart, a dusk-to-dawn sky with
   blueprint rulers, a technical drawing, a blueprint sheet, an observatory). Cheap: gradients and transforms only, paused while hidden, still under reduced motion. ---------- */
/** n picks the scene (1–6). Only the home story numbers its stages; the other pages pass plain: true and borrow a scene without the stage numeral. */
export function stage(n, { id, tag = 'section', children = [], label, plain = false } = {}) {
  const sky = el('div', { class: 'lv-sky', 'aria-hidden': 'true' },
    el('div', { class: 'stars' }, el('i')),
    el('span', { class: 'orb' }), el('span', { class: 'bg bg-1' }), el('span', { class: 'bg bg-2' }), el('span', { class: 'bg bg-3' }));
  return el(tag, { class: `lv lv-${n}${plain ? ' lv-plain' : ''}`, id, 'aria-label': label }, sky, el('div', { class: 'lv-in' }, el('div', { class: 'box' }, ...children)));
}
/** The theme on this page (boot.js put it on <html data-skin>). */
export const skin = () => { const s = document.documentElement.dataset.skin; return THEMES.some(x => x.id === s) ? s : DEFAULT_THEME; };
/** The theme picker in the credits: one link per theme, by name, to this same page with ?theme=<id>; the current one marked.
    The links use the page's own path, so they also work on games/index.html, which sets <base href="../">. */
export function skinPicker(site) {
  const here = location.pathname;
  const q = new URLSearchParams(location.search);
  const current = skin();
  return el('span', { class: 'skin-pick', role: 'group', 'aria-label': site.t(copy.look) },
    el('span', { class: 'k' }, site.t(copy.look)),
    ...THEMES.map(x => {
      q.set('theme', x.id);
      return el('a', { href: here + '?' + q, 'data-skin': x.id, 'aria-current': x.id === current ? 'true' : null, title: site.t(copy.lookPick, { name: site.t(x.label) }) }, site.t(x.label));
    }));
}
/** Same-folder page links (and the games hub, games/) carry ?theme= so the pick survives the tabs, the language switch and sharing. */
export function keepTheme(root = document) {
  const s = skin();
  if (s === DEFAULT_THEME) return;
  for (const a of root.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href');
    if (!/^([a-z]+\.html|games\/(index\.html)?)(\?|#|$)/.test(href) || /[?&]theme=/.test(href)) continue;
    const [path, hash = ''] = href.split('#');
    a.setAttribute('href', path + (path.includes('?') ? '&' : '?') + 'theme=' + s + (hash ? '#' + hash : ''));
  }
}
/** The "STAGE n · name" tag that heads each stage. */
export const stageTag = (site, n, name) => el('span', { class: 'lv-tag' }, el('span', { class: 'mono' }, `${site.t(copy.stage)} ${n}`), el('b', {}, name));

/* ---------- the elevator: fixed on the side (a bar at the bottom up to 1280 px wide), marks the current stage. Its numbers, names and order are the
   home plan's, the same the stage tags print, and a stage counts as current once its tag has come up into the top 80% of the window, so the tag
   you can read and the lit number agree. The name shows on hover or focus only: a name flashing on every change sat over the tiles. ---------- */
let elevState = null;
export function mountElevator(site, stages) {
  elevState?.stop();
  document.querySelector('.elev')?.remove();
  if (!stages.length) return null;
  const items = stages.map(s => el('a', { class: 'elev-item', href: `#${s.id}`, 'data-name': s.name, 'aria-label': `${site.t(copy.stage)} ${s.n} · ${s.name}` },
    el('span', { class: 'n', 'aria-hidden': 'true' }, String(s.n).padStart(2, '0')), el('span', { class: 'name', 'aria-hidden': 'true' }, s.name)));
  const label = el('span', { class: 'elev-label', 'aria-hidden': 'true' });
  const nav = el('nav', { class: 'elev', 'aria-label': site.t(copy.stages) }, el('span', { class: 'elev-track' }, el('i')), label, ...items);
  document.body.append(nav);
  const sections = stages.map(s => document.getElementById(s.id));
  // each stage is marked by its tag ("STAGE n · name"); a stage without one falls back to its top edge
  const markers = sections.map(s => s?.querySelector('.lv-tag') ?? s);
  let current = -1, queued = false;
  const update = () => {
    const line = innerHeight * .8;
    let idx = 0;
    markers.forEach((m, i) => { if (m && m.getBoundingClientRect().top <= line) idx = i; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) idx = markers.length - 1;   // the very end is the last stage
    if (idx !== current) {
      current = idx;
      items.forEach((a, i) => { a.classList.toggle('on', i === idx); i === idx ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'); });
      nav.style.setProperty('--elev-p', String(idx / Math.max(1, items.length - 1)));
      label.textContent = stages[idx].name;
    }
    nav.classList.toggle('is-shown', scrollY > 160);
  };
  const onScroll = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; update(); }); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  update();
  elevState = { stop() { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); } };
  return nav;
}

/* ---------- reveal: tiles pop in reading order (top, then left), heat cells scale in, numbers count up ---------- */
let revealIO = null;
export function reveal(root = document) {
  keepTheme(root);
  const targets = [...root.querySelectorAll('.lv .t, .lv .lv-tag, .lv .stack > h2, .heat, [data-count]')].filter(x => !x.classList.contains('is-in') && !x.dataset.seen);
  if (!document.documentElement.classList.contains('anim')) { targets.forEach(x => { x.classList.add('is-in', 'is-done'); x.dataset.seen = '1'; }); return; }
  revealIO ??= new IntersectionObserver(entries => {
    const seen = entries.filter(e => e.isIntersecting).map(e => e.target)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    let i = 0;
    for (const x of seen) {
      revealIO.unobserve(x);
      x.dataset.seen = '1';
      if (x.dataset.count !== undefined) { countUp(x); continue; }
      if (x.classList.contains('t')) x.style.setProperty('--i', String(Math.min(i++, 8)));
      x.classList.add('is-in');
      x.addEventListener('animationend', e => { if (e.target === x) x.classList.add('is-done'); });
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: .01 });
  targets.forEach(x => revealIO.observe(x));
}

function countUp(node) {
  const target = Number(node.dataset.count);
  if (!Number.isFinite(target) || target <= 0) return;
  const t0 = performance.now(), dur = Math.min(1400, 500 + target * 6);
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    node.textContent = String(Math.round(target * (1 - (1 - k) ** 3)));
    if (k < 1 && !document.hidden) requestAnimationFrame(step); else node.textContent = String(target);
  };
  node.textContent = '0';
  requestAnimationFrame(step);
}

/* ---------- the heat map: one cell per day, 7 per column, from real dates only ---------- */
const dayMs = 86400000;
const iso = d => d.toISOString().slice(0, 10);
/**
 * dates: ['YYYY-MM-DD', …] (one per event) or a Map of 'YYYY-MM-DD' → count (site.activity.heat.days).
 * The window covers `weeks` weeks and ends on `end` when given (today for fresh GitHub data, so quiet weeks show),
 * otherwise on the latest date (so it is never empty). `label` replaces the default aria-label.
 */
export function heatMap(site, dates, { weeks = 8, end: endDay = null, label = null } = {}) {
  const counts = new Map();
  const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (dates instanceof Map) { for (const [d, n] of dates) if (isDay(d) && n > 0) counts.set(d, n); }
  else for (const d of dates) if (isDay(d)) counts.set(d, (counts.get(d) ?? 0) + 1);
  const latest = endDay && isDay(endDay) ? endDay : [...counts.keys()].sort().pop();
  if (!latest) return null;
  const end = new Date(latest + 'T00:00:00Z');
  const endDow = end.getUTCDay();
  const last = new Date(end.getTime() + (6 - endDow) * dayMs);           // pad to the end of that week
  const first = new Date(last.getTime() - (weeks * 7 - 1) * dayMs);
  const max = Math.max(...counts.values());
  const level = n => !n ? 0 : Math.max(1, Math.min(4, Math.ceil(n / max * 4)));
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = iso(new Date(first.getTime() + i * dayMs));
    const n = counts.get(d) ?? 0;
    const c = el('span', { class: `hc${n ? ` l${level(n)}` : ''}`, title: n ? `${d} · ${n}` : null });
    c.style.setProperty('--c', String(Math.floor(i / 7) * 3 + i % 7));
    cells.push(c);
  }
  const grid = el('div', { class: 'heat', role: 'img', 'aria-label': label ?? site.t(copy.heatLabel, { weeks }) }, ...cells);
  const total = [...counts].reduce((sum, [d, n]) => d >= iso(first) && d <= latest ? sum + n : sum, 0);
  return { grid, from: iso(first), to: latest, weeks, total };
}

/* ---------- drawn pictures for projects without a cover: a big initial on a soft tile with a cut shape ---------- */
export function drawnCover(site, project) {
  const title = site.t(project.title);
  const hash = [...project.slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7);
  const cx = 200 + (hash % 90), cy = 60 + (hash % 50), r = 70 + (hash % 40);
  return svg('0 0 320 200', `<rect class="paper" width="320" height="200"/><circle class="shape" cx="${cx}" cy="${cy}" r="${r}"/><rect class="shape-2" x="${(hash % 60) - 20}" y="110" width="${140 + hash % 60}" height="120" rx="24" transform="rotate(-8 100 170)"/>
    <text class="initial" x="26" y="166">${title.trim().charAt(0).toUpperCase()}</text>`, { class: 'drawn', role: 'img', 'aria-label': title });
}
/* ---------- a project's own mark (data field `icon`; see docs/design/showcase-card-template.md) ----------
   icon: "assets/icons/x.svg" (a logo file) | { glyph: "順", fg: "#2255D6", bg: "#FFFFFF" } (a styled character) | missing.
   Missing → the title's first character on a colour picked from the slug, so every project keeps the same colour.
   Never the screenshot: the cover is the picture of the UI, the icon is the project's face. */
const ICON_COLORS = ['#2563eb', '#0f766e', '#b45309', '#7c3aed', '#be123c', '#0369a1', '#4d7c0f', '#a21caf', '#c2410c', '#475569'];
export const iconColor = slug => ICON_COLORS[[...String(slug ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) % ICON_COLORS.length];
export function iconBox(site, project, size = '') {
  const ic = project.icon;
  const box = el('span', { class: `icon-box ${size}`.trim(), 'aria-hidden': 'true' });
  if (typeof ic === 'string' && ic) {
    box.classList.add('has-logo');
    box.append(el('img', { src: ic, alt: '', loading: 'lazy', decoding: 'async' }));
    return box;
  }
  const spec = ic && typeof ic === 'object' ? ic : {};
  box.classList.add('glyph');
  box.style.setProperty('--ib-bg', spec.bg ?? iconColor(project.slug));
  box.style.setProperty('--ib-fg', spec.fg ?? '#ffffff');
  box.textContent = spec.glyph ?? site.t(project.title).trim().charAt(0).toUpperCase();
  return box;
}
/**
 * The picture a works card is laid on (layout/gallery.js, layout/upcoming.js; docs/design/showcase-card-template.md): the real screenshot (cover) when
 * there is one. Without one a cover is generated from the project's own mark and never imitates a screenshot: its mark colour fading into near-black,
 * the mark itself huge and faint, a dot pattern. Decorative (aria-hidden): the card's name and label say what it is.
 */
const lightColor = c => { const m = /^#([0-9a-f]{6})$/i.exec(c ?? ''); if (!m) return false; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 200; };
export function cardCover(site, project, { cover = project.cover } = {}) {
  if (cover) return el('span', { class: 'item-bg', 'aria-hidden': 'true' }, el('img', { src: cover, alt: '', loading: 'lazy', decoding: 'async' }));
  const ic = project.icon, spec = ic && typeof ic === 'object' ? ic : {};
  const base = spec.bg && !lightColor(spec.bg) ? spec.bg : spec.fg && !lightColor(spec.fg) ? spec.fg : iconColor(project.slug);
  const bg = el('span', { class: 'item-bg gen', 'aria-hidden': 'true' });
  bg.style.setProperty('--c', base);
  bg.append(typeof ic === 'string' && ic ? el('img', { class: 'gen-mark', src: ic, alt: '', loading: 'lazy', decoding: 'async' })
    : el('span', { class: 'gen-mark' }, spec.glyph ?? site.t(project.title).trim().charAt(0).toUpperCase()));
  return bg;
}

/* ---------- the owner's rating (data field `rating`, 1–5; docs/design/showcase-card-template.md) ----------
   A small pill by the project's mark: the word "Pick" and a row of RATING_MAX stars, the first n lit. Stars, not hearts: a lit/unlit row
   reads as a score at a glance, hearts read as "liked". No rating → null, so nothing is drawn and no number is made up.
   On a card that is one big link the link's aria-label is what is read, so the cards add ratingNote() to it. */
export const ratingNote = (site, p) => ratingOf(p) ? site.t(copy.ratingSays, { n: ratingOf(p), max: RATING_MAX }) : '';
export function ratingBadge(site, p) {
  const n = ratingOf(p);
  if (!n) return null;
  return el('span', { class: 'rating', role: 'img', 'aria-label': ratingNote(site, p), title: ratingNote(site, p) },
    el('span', { class: 'rating-word', 'aria-hidden': 'true' }, site.t(copy.ratingWord)),
    el('span', { class: 'rating-stars', 'aria-hidden': 'true' }, '★'.repeat(n), n < RATING_MAX ? el('span', { class: 'off' }, '★'.repeat(RATING_MAX - n)) : null));
}
/** A link card's aria-label with the rating added when there is one. */
export const withRating = (site, p, label) => ratingOf(p) ? `${label}（${ratingNote(site, p)}）` : label;

/* ---------- the full-bleed showcase card (docs/design/showcase-card-template.md): a dark card, the screenshot fills it as background,
   title + summary + open overlaid. Used for a collection's members with a real screenshot on the project page. Everywhere a project is listed
   (Works, the home's picks, a topic, custom blocks) the works card below is the one card. ---------- */
const openLabelOf = (site, p) => p.type === 'game' ? site.t(copy.play) : site.t(copy.openIt);
export function showcaseBleed(site, p, { meta = null } = {}) {
  const t = (k, v) => site.t(k, v);
  return el('a', { class: 't c2 shot-tile showcase-bleed', ...linkAttrs(site, p), 'aria-label': withRating(site, p, `${openLabelOf(site, p)}：${t(p.title)}`) },
    p.cover ? el('img', { class: 'shot-img', src: p.cover, alt: '', loading: 'lazy', decoding: 'async' }) : el('span', { class: 'shot-img' }, drawnCover(site, p)),
    el('div', { class: 'col shot-text' },
      el('span', { class: 'shot-meta' }, el('span', { class: 'k' }, meta ?? categoryOf(site, p)), ratingBadge(site, p)),
      el('b', { class: 'name tt' }, t(p.title)),
      el('p', { class: 'p', style: 'font-size:14px' }, t(p.summary)),
      el('span', { class: 'pill pill-line pill-sm', style: 'margin-top:auto;align-self:flex-start' }, openLabelOf(site, p))));
}

/* ---------- the works-wall peek: a card beside the tile on hover (desktop), a sheet on touch ---------- */
let peekState = null;
export function mountPeek(site, tiles) {
  peekState?.stop();
  document.querySelector('.peek')?.remove(); document.querySelector('.peek-backdrop')?.remove();
  if (!tiles.length) return;
  const hoverable = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const peek = el('div', { class: 'peek', hidden: true, role: 'dialog' });
  const backdrop = el('div', { class: 'peek-backdrop', hidden: true });
  document.body.append(backdrop, peek);
  let active = null, openTimer = 0, closeTimer = 0, returnTo = null, openedAt = 0;
  // hover intent: the pointer has to rest on a tile for a moment before the card shows, so crossing the wall opens nothing; once a card is up,
  // moving to the next tile switches quickly. Leaving before the wait is over cancels it. Keyboard focus opens at once; touch is a tap (below).
  const REST = 350, SWITCH = 90, GRACE = 120;
  const position = tile => {
    const r = tile.getBoundingClientRect(), w = peek.offsetWidth, h = peek.offsetHeight, gap = 14, m = 12;
    let left, origin;
    if (innerWidth - r.right >= w + gap + m) { left = r.right + gap; origin = 'left'; }
    else if (r.left >= w + gap + m) { left = r.left - gap - w; origin = 'right'; }
    else { left = Math.min(Math.max(m, r.left + r.width / 2 - w / 2), innerWidth - w - m); origin = 'center'; }
    const top = Math.min(Math.max(m + 70, r.top + r.height / 2 - h / 2), innerHeight - h - m);
    peek.style.left = `${Math.round(left)}px`; peek.style.top = `${Math.round(top)}px`; peek.style.transformOrigin = `${origin} center`;
  };
  const open = (tile, sheet) => {
    clearTimeout(closeTimer);
    if (active === tile && !peek.hidden) return;
    active?.classList.remove('is-peeking');
    active = tile; tile.classList.add('is-peeking');
    peek.replaceChildren(tile.__peek());
    peek.classList.toggle('is-sheet', sheet);
    peek.setAttribute('aria-label', tile.dataset.peek ?? '');
    sheet ? peek.setAttribute('aria-modal', 'true') : peek.removeAttribute('aria-modal');
    peek.hidden = false; backdrop.hidden = !sheet; openedAt = performance.now();
    peek.classList.remove('is-in');
    if (sheet) { peek.style.left = peek.style.top = ''; document.documentElement.classList.add('peek-lock'); returnTo = tile; requestAnimationFrame(() => peek.querySelector('a, button')?.focus({ preventScroll: true })); }
    else position(tile);
    requestAnimationFrame(() => peek.classList.add('is-in'));
  };
  const close = () => {
    clearTimeout(openTimer);
    if (peek.hidden) return;
    peek.classList.remove('is-in'); active?.classList.remove('is-peeking');
    const sheet = peek.classList.contains('is-sheet');
    active = null; backdrop.hidden = true; document.documentElement.classList.remove('peek-lock');
    setTimeout(() => { if (!active) peek.hidden = true; }, 160);
    if (sheet) returnTo?.focus({ preventScroll: true });
  };
  const closeSoon = () => { clearTimeout(closeTimer); closeTimer = setTimeout(close, GRACE); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  // scrolling closes the card, except the scroll that focusing a tile below the fold causes itself
  const onScroll = () => { if (active && !peek.classList.contains('is-sheet') && performance.now() - openedAt > 400) close(); };
  peek.addEventListener('click', e => { if (e.target.closest('[data-peek-close]')) close(); });
  backdrop.addEventListener('click', close);
  addEventListener('keydown', onKey); addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', close);
  for (const tile of tiles) {
    if (hoverable) {
      tile.addEventListener('mouseenter', () => { clearTimeout(closeTimer); clearTimeout(openTimer); openTimer = setTimeout(() => open(tile, false), peek.hidden ? REST : SWITCH); });
      tile.addEventListener('mouseleave', () => { clearTimeout(openTimer); closeSoon(); });
      tile.addEventListener('focus', () => { if (tile.matches(':focus-visible')) { clearTimeout(openTimer); open(tile, false); } });
      tile.addEventListener('blur', e => { if (!peek.contains(e.relatedTarget)) closeSoon(); });
    } else {
      // capture: runs before the link's own handler, which then sees defaultPrevented and leaves the viewer closed
      tile.addEventListener('click', e => { if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(tile, true); }, { capture: true });
    }
  }
  peek.addEventListener('mouseenter', () => clearTimeout(closeTimer));
  peek.addEventListener('mouseleave', () => { if (!peek.classList.contains('is-sheet')) closeSoon(); });
  peek.addEventListener('focusout', e => { if (!peek.classList.contains('is-sheet') && !peek.contains(e.relatedTarget) && e.relatedTarget !== active) closeSoon(); });
  peekState = { stop() { removeEventListener('keydown', onKey); removeEventListener('scroll', onScroll); removeEventListener('resize', close); } };
}
/** A game's intro view on the games hub, when the game's own link does not already go there (core/games.js playTarget); otherwise null. */
function introOf(site, project) {
  if (!['play', 'sim'].includes(project.category)) return null;
  const game = gamesOf(site.play, site.projects).find(g => g.id === project.slug);
  return game && !playTarget(game).intro ? new URL(`../${introHref(game.id)}`, import.meta.url).href : null;
}
/** The content of a peek card for one project: the picture, the words, and every link the project has (open, source, deep dive, how to play). */
export function peekCard(site, project, notes = []) {
  const t = (k, v) => site.t(k, v), title = t(project.title);
  return el('div', { class: 'peek-inner' },
    el('button', { class: 'peek-close', type: 'button', 'data-peek-close': true, 'aria-label': t('close') }, '×'),
    el('div', { class: 'peek-shot' }, project.cover ? el('img', { src: project.cover, alt: '', loading: 'lazy', decoding: 'async' }) : cardCover(site, project)),
    el('div', { class: 'peek-body' },
      el('div', { class: 'peek-head' }, iconBox(site, project, 'sm'), el('div', {}, el('b', {}, title), el('span', { class: 'k' }, project.positioning ? t(project.positioning) : categoryOf(site, project))),
        el('span', { class: 'st' }, el('span', { class: `dot${project.external ? '' : ' live'}` }), project.external ? t(copy.external) : t(copy.hosted))),
      el('p', { class: 'p' }, t(project.summary)),
      el('div', { class: 'tags' }, project.tags.map(x => el('span', { class: 'tag' }, x))),
      el('div', { class: 'peek-actions' },
        el('a', { class: 'pill pill-dark pill-sm', ...linkAttrs(site, project) }, project.type === 'game' ? t(copy.play) : t(copy.openIt), project.external && el('span', { class: 'ext-mark' })),
        project.repo && project.repo !== project.url && el('a', { class: 'pill pill-line pill-sm', ...linkAttrs(site, project.repo) }, t(copy.source), el('span', { class: 'ext-mark' })),
        project.deep && el('a', { class: 'pill pill-soft pill-sm', href: `project.html?id=${project.slug}#deep` }, t(copy.deepDive)),
        // a game that opens straight into play (its own title card) still has an intro on the games hub: the controls and the visitor's best
        introOf(site, project) && el('a', { class: 'pill pill-soft pill-sm', href: introOf(site, project) }, t(copy.howToPlay))),
      // the facts a small card leaves out (the caller's notes: latest release, last update…), then the date it was added
      [...notes, project.added && `${t(copy.added)} · ${project.added}`].some(Boolean) && el('p', { class: 'peek-note' }, [...notes, project.added && `${t(copy.added)} · ${project.added}`].filter(Boolean).join(' · '))));
}

/* ---------- the works card (canonical; docs/design/showcase-card-template.md "作品卡"): one picture block for every project, the same card
   wherever a project is shown: the Works page (layout/gallery.js), the home's picks, a topic's work, custom blocks. The picture (the real
   screenshot, or a cover generated from the mark: cardCover) is the background; on it the mark, a status, the kind, the name and one line.
   workCard is the small card (a collection is wide, with its members' marks); workCardWide is the featured card (a project with focus: true)
   with the panel, "where it got hard" and one button. Both read data only; a page that wants the peek (the closer look on hover) calls mountPeek. */
/** The top of a card: the project's mark, and its rating pill beside it when it has one. */
export const markRow = (site, p, size = '') => ratingOf(p) ? el('span', { class: 'mark-row' }, iconBox(site, p, size), ratingBadge(site, p)) : iconBox(site, p, size);
const cardWords = {
  hardPart: { zh: '難在哪', en: 'Where it got hard' },
  latest: { zh: '最新 {tag}', en: 'latest {tag}' },
  updated: { zh: '{month} 更新', en: 'updated {month}' },
  archived: { zh: '已封存', en: 'Archived' },
  playable: { zh: '可以玩', en: 'Playable' },
  released: { zh: '有發布', en: 'Released' },
  onSite: { zh: '本站', en: 'On site' },
  offSite: { zh: '外部', en: 'External' },
  count: { zh: '{n} 個{noun}', en: '{n} {noun}' },
  seeMembers: { zh: '看裡面的 {n} 個{noun}', en: 'See the {n} {noun} inside' },
  shotTodo: { zh: '截圖待補', en: 'Screenshots to come' },
};
/**
 * The status on a card: a dot and two to four characters, from data that exists and nothing else. In this order: archived (project.live), a game
 * played here, a published release (project.live.release; a collection's newest tag is one member's, so not for collections), an external link,
 * otherwise a page on this site. The version and the dates are in the peek (cardFacts).
 */
export const statusOf = (site, p) => {
  if (p.live?.archived) return { kind: 'off', text: site.t(cardWords.archived) };
  if (p.type === 'game') return { kind: 'play', text: site.t(cardWords.playable) };
  if (p.live?.release?.tag && !p.members?.length) return { kind: 'rel', text: site.t(cardWords.released) };
  return p.external && !p.members?.length ? { kind: 'ext', text: site.t(cardWords.offSite) } : { kind: 'site', text: site.t(cardWords.onSite) };
};
const statusPill = (site, p) => { const s = statusOf(site, p); return el('span', { class: `st st-${s.kind}` }, el('span', { class: 'dot' }), s.text); };
/** What the small card leaves out, for the peek: the latest release, the month of the last update, screenshots still to be taken. */
export const cardFacts = (site, p) => [
  p.live?.release?.tag && !p.members?.length && site.t(cardWords.latest, { tag: p.live.release.tag }),
  typeof p.live?.pushedAt === 'string' && site.t(cardWords.updated, { month: p.live.pushedAt.slice(0, 7) }),
  p.coverTodo && !p.cover && site.t(cardWords.shotTodo)];
/** The name as a card shows it: without the real name in parentheses (the whole title is in the card's label, the peek and the project's page). */
export const shortName = (site, p) => { const title = site.t(p.title); return title.replace(/\s*[（(].*$/, '') || title; };
/**
 * The real name the short name leaves out, for the card's kicker line (「小工具 · KaraStrum」), so a search hit on it shows on the card. Only when
 * the parenthesis holds a name: its text is part of the English title. The English card already shows that name, so it gets nothing; neither do
 * notes such as （學習筆記） or （原 ntu_easy_llm）.
 */
export const hiddenName = (site, p) => {
  const title = site.t(p.title), en = p.title?.en, m = title.match(/[（(]\s*([^（()）]+?)\s*[)）]\s*$/);
  return m && typeof en === 'string' && title !== en && en.includes(m[1]) ? m[1] : null;
};
/** The kicker line on a card: what it is (category or positioning), then the hidden real name if there is one. */
const kindLine = (site, p, kind) => { const name = hiddenName(site, p); return name ? [kind, ' ', el('span', { class: 'kind-name' }, '· ', name)] : kind; };
/** A collection says how many it holds and shows the first few members' marks. */
const membersOf = (site, p) => el('span', { class: 'member-strip', 'aria-hidden': 'true' },
  el('span', { class: 'member-n' }, site.t(cardWords.count, { n: p.members.length, noun: site.t(p.memberNoun) })),
  p.members.slice(0, 5).map(m => iconBox(site, m, 'xs')),
  p.members.length > 5 && el('span', { class: 'member-more' }, `+${p.members.length - 5}`));
/** The small works card. One link covers it; a collection (members) opens its own page, where every member is shown. */
export function workCard(site, p) {
  const t = (k, v) => site.t(k, v), title = t(p.title);
  const open = p.type === 'game' ? t(copy.play) : t(copy.openIt);
  const many = p.members?.length ? p.members : null;
  const link = many ? { href: `project.html?id=${p.slug}` } : linkAttrs(site, p);
  const label = withRating(site, p, many ? `${t(cardWords.seeMembers, { n: many.length, noun: t(p.memberNoun) })}：${title}` : `${open}：${title}`);
  const a = el('a', { class: `t item${p.focus || many ? ' c2' : ''}${p.cover ? ' has-shot' : ''}${many ? ' collection' : ''}`, ...link, 'data-peek': title, 'aria-label': label },
    cardCover(site, p),
    el('span', { class: 'top' }, markRow(site, p), statusPill(site, p)),
    el('span', { class: 'item-body' },
      el('span', { class: 'kind' }, kindLine(site, p, categoryOf(site, p))),
      el('b', { class: 'name' }, shortName(site, p)),
      el('span', { class: 'desc' }, t(p.summary)),
      many && membersOf(site, p)));
  a.__peek = () => peekCard(site, p, cardFacts(site, p));
  a.__project = p;
  return a;
}
/**
 * The featured works card (a project with focus: true), wide: the picture, and on it a panel with what it is (positioning), the name, one line,
 * where it got hard (the first sentence of deep.hardest, as written) and one button. One link covers the whole card (.cover-link), the button
 * says where it goes; a collection (members) opens its own page. The deep dive is a quiet link beside the button. wide: the whole row.
 */
export function workCardWide(site, p, { wide = false } = {}) {
  const t = (k, v) => site.t(k, v), title = t(p.title), id = `hard-${p.slug}`;
  const pick = [p.deep?.hardest, p.deep?.problem].find(v => v && typeof v === 'object');
  const line = pick ? firstSentence(t(pick)) : '';
  const many = p.members?.length ? p.members : null;
  const href = `project.html?id=${p.slug}`;
  const link = many ? { href } : linkAttrs(site, p);
  const go = many ? t(cardWords.seeMembers, { n: many.length, noun: t(p.memberNoun) }) : p.type === 'game' ? t(copy.play) : t(copy.openIt);
  return el('article', { class: `t ${wide ? 'c4' : 'c2'} item hard${p.cover ? ' has-shot' : ''}${many ? ' collection' : ''}`, 'aria-labelledby': id },
    cardCover(site, p),
    el('a', { class: 'cover-link', ...link, 'aria-label': withRating(site, p, `${go}：${title}`) }),
    el('div', { class: 'top' }, markRow(site, p), statusPill(site, p)),
    el('div', { class: 'item-body' },
      el('span', { class: 'kind' }, kindLine(site, p, p.positioning ? t(p.positioning) : categoryOf(site, p))),
      el('h3', { class: 'name', id }, shortName(site, p)),
      el('p', { class: 'desc' }, t(p.summary)),
      line ? el('p', { class: 'hard-line' }, el('span', { class: 'hard-k' }, t(cardWords.hardPart)), el('span', { class: 'hard-t' }, line)) : null,
      many && membersOf(site, p),
      el('div', { class: 'actions' },
        el('span', { class: 'pill pill-sm card-go', 'aria-hidden': 'true' }, go, many ? ' →' : p.external && el('span', { class: 'ext-mark' })),
        p.deep && el('a', { class: 'quiet-link', href: `${href}#deep` }, t(copy.deepDive), ' →'))));
}
/** A page's custom blocks (data/site.json pages[].blocks); a projects block lists works cards. */
export const blocksFor = (site, page) => {
  const blocks = renderBlocks(site, page, p => workCard(site, p));
  return blocks.length ? blocks.map(b => el('div', { class: 't c4 grid-auto-tile' }, b)) : [];
};

/* ---------- the ending. Home gets the full stage 5: the tag, the contact card, the footer tiles and the credits.
   Every other page gets footerStage: the same footer tiles (brand with GitHub and email, the page links) and the credits, with no
   stage tag and no contact card, so a visitor always has a way to reach the owner without the story's ending being repeated. ---------- */
const ownerMail = site => { const x = extra(site); return typeof x.contact?.email === 'string' && x.contact.email.includes('@') ? x.contact.email : null; };
function footerTiles(site) {
  const t = (k, v) => site.t(k, v), mail = ownerMail(site);
  const page = id => site.pages.find(p => p.id === id);
  const link = (id, label) => page(id) && el('a', { href: page(id).file }, t(label ?? copy.nav[id] ?? page(id).label));
  const topics = site.topics.filter(x => x.public).map(x => el('a', { href: 'topic.html?id=' + x.id }, t(x.label)));
  return el('div', { class: 'grid grid-auto footer-grid' },
    el('div', { class: 't c2 footer-brand' },
      el('a', { class: 'logo', href: 'index.html' }, site.name, el('span', { class: 'dot-mark' }, '.')),
      el('p', { class: 'p' }, t(copy.brandLine)),
      el('div', { class: 'footer-social' },
        el('a', { ...linkAttrs(site, site.github), 'aria-label': 'GitHub' }, icons.github()),
        mail && el('a', { class: 'footer-mail mono', href: `mailto:${mail}` }, mail))),
    el('nav', { class: 't c2 footer-links', 'aria-label': t(copy.pages) },
      el('div', {}, el('span', { class: 'k' }, t(copy.colWorks)), link('gallery', copy.colWorks), link('focus', copy.featuredLink), el('a', { href: 'games/' }, t(copy.allGames))),
      el('div', {}, el('span', { class: 'k' }, t(copy.colWriting)), link('writing'), link('log'), ...topics),
      el('div', {}, el('span', { class: 'k' }, t(copy.colAbout)), link('journey'), el('a', { href: 'travel.html' }, t(copy.travelMap)), el('a', { ...linkAttrs(site, site.github) }, 'GitHub', el('span', { class: 'ext-mark' })))));
}
/** The light footer for every page but home. */
export function footerStage(site) {
  const t = (k, v) => site.t(k, v);
  const credits = el('div', { class: 'lv-credits' },
    el('span', {}, t(copy.colophon)),
    skinPicker(site),
    el('a', { href: 'index.html' }, t(copy.backHome), ' ↑'));
  return stage(6, { id: 'site-footer', tag: 'footer', plain: true, children: [footerTiles(site), credits] });
}
/** Home's last stage: the goal (contact card), then the footer. n is its number in the story (stages with nothing to show are left out). */
export function goalStage(site, n = 6) {
  const t = (k, v) => site.t(k, v);
  const x = extra(site), mail = ownerMail(site);
  const scene = el('div', { class: 'goal-mark hide-m', 'aria-hidden': 'true' }, el('span', { class: 'goal-ring' }), el('span', { class: 'goal-ring' }), el('span', { class: 'goal-ring' }));
  const contactTile = el('section', { class: 't contact', id: 'contact', 'aria-labelledby': 'contact-h' },
    el('div', { class: 'col' },
      el('h2', { class: 'h-sec contact-h', id: 'contact-h' }, t(copy.goalTitle)),
      el('p', { class: 'p' }, t(copy.goalText)),
      el('div', { class: 'row', style: 'flex-wrap:wrap;margin-top:6px' },
        el('a', { class: 'pill pill-dark pill-lg', ...linkAttrs(site, site.github) }, icons.github(), t(copy.onGitHub), el('span', { class: 'ext-mark' })),
        mail && el('a', { class: 'pill pill-soft pill-lg mono', href: `mailto:${mail}` }, mail),
        mail && el('button', { class: 'pill pill-line pill-lg', type: 'button', onclick(e) { navigator.clipboard?.writeText(mail).then(() => { e.currentTarget.textContent = t(copy.copied); }).catch(() => { location.href = `mailto:${mail}`; }); } }, t(copy.copyMail)),
        ...(Array.isArray(x.contact?.links) ? x.contact.links.filter(l => l?.url && l?.label).map(l => el('a', { class: 'pill pill-line pill-lg', ...linkAttrs(site, l.url) }, t(l.label), el('span', { class: 'ext-mark' }))) : []))),
    scene);
  const credits = el('div', { class: 'lv-credits' },
    el('span', {}, el('span', { class: 'mono' }, t(copy.thanks).toUpperCase()), ' · ', t(copy.colophon)),
    skinPicker(site),
    el('a', { href: '#lv-1' }, t(copy.backToStart), ' ↑'));
  return stage(n, { id: 'lv-goal', tag: 'footer', children: [
    el('div', { class: 'sec-h lv-sec goal-h' }, stageTag(site, n, t(copy.s5))),
    contactTile, footerTiles(site), credits] });
}

/* ---------- writing, log and topics: the pieces the new pages share ---------- */
/** A small label that marks unfinished content: draft, sample, planned, Chinese only. Always visible, never only a colour. */
export const badge = (site, key, cls = '') => el('span', { class: `badge${cls ? ` ${cls}` : ''}` }, site.t(copy[key]));
/** Mark a node as developer-only (hidden from visitors by CSS, see .dev-only in chapters.css). */
export const devOnly = node => { node.classList.add('dev-only'); return node; };
export const kindOf = (site, post) => site.t(copy.kinds[post.kind] ?? { zh: post.kind, en: post.kind });
export const topicName = (site, id) => { const x = site.topic(id); return x ? site.t(x.label) : id; };
export const postHref = post => `post.html?id=${post.hash ?? post.id}`;   // 網址用短 hash；舊的 ?id=<代號> 照樣開得起來
/** "Chinese only" when the English page is showing borrowed Chinese text. */
const zhOnly = (site, text) => site.lang === 'en' && text?.enMissing ? badge(site, 'zhOnly', 'soft') : null;
/** "Developer only" on a post a visitor cannot see (sample, reviewed: false); such posts only reach the developer's page (core/site.js), so a
    visitor never sees this badge. */
export const devBadge = (site, post) => post && !post.sample && !site.isPublicPost(post) ? badge(site, 'devOnly', 'soft dev-only') : null;   // samples carry their own badge
/** At the top of a page a visitor cannot see (developer only): a clear note that this is not public yet and how to publish it. */
export const devHiddenNotice = (site, what) => el('div', { class: 't c4 dev-hidden-note dev-only', role: 'note' }, site.t(copy.devHiddenNote, { what: site.t(what) }));
/** Beside a count of posts, for the developer only: "Developer: all N / public M" (null for a visitor, whose list is already the public one). */
export const devCounts = (site, posts) => site.viewer === 'developer' ? site.t(copy.devCounts, { all: posts.length, pub: posts.filter(site.isPublicPost).length }) : null;

/** One post in a list: title, a line of summary, kind · topics · date. Planned posts are faded and are not links. */
export function postRow(site, post, { topics = true, summary = true } = {}) {
  const t = k => site.t(k);
  const meta = [kindOf(site, post), topics && post.topics.length ? post.topics.map(id => topicName(site, id)).join(site.lang === 'zh' ? '、' : ', ') : null, post.date].filter(Boolean).join(' · ');
  const parts = [
    el('span', { class: 'post-title' }, t(post.title), zhOnly(site, post.title)),
    summary && post.summary && el('span', { class: 'p post-sum' }, t(post.summary)),
    el('span', { class: 'post-meta' }, el('span', { class: 'k' }, meta), post.sample && badge(site, 'sample'), devBadge(site, post), post.planned && badge(site, 'planned', 'soft'))];
  return post.planned ? el('div', { class: 'post-row is-planned' }, ...parts) : el('a', { class: 'post-row', href: postHref(post) }, ...parts);
}

/** The icon of a kind of post (icons above); an unknown kind gets the pen. */
const KIND_ICON = { research: 'flask', article: 'pen', tutorial: 'book', note: 'bookmark' };
export const kindIcon = kind => (icons[KIND_ICON[kind]] ?? icons.pen)();
/**
 * One post as a simple card (the Writing page): the kind's icon and name, the title, one line of summary, then the series and episode when the post
 * is in one (core/columns.js episodeOf) and the date. A planned post is faded and is not a link.
 */
export function postCard(site, post, episode = null) {
  const t = k => site.t(k);
  const visited = !post.planned && isVisited(post.id);
  // the series banner: same fixed colour (seriesColor) for every post of the same series, so a glance at the grid groups them even unsorted
  const seriesTag = episode && el('span', { class: 'series-tag', style: `--sc:${seriesColor(episode.series.id)}`, title: site.t(copy.seriesTagTitle, { name: t(episode.series.title) }) }, t(episode.series.title));
  const parts = [
    el('span', { class: 'post-card-head', 'data-visited-label': visited ? t(copy.visitedBadge) : null },
      el('span', { class: `icon-box sm kind-${post.kind}`, 'aria-hidden': 'true' }, kindIcon(post.kind)),
      el('span', { class: 'k' }, kindOf(site, post)), post.sample && badge(site, 'sample'), devBadge(site, post), post.planned && badge(site, 'planned', 'soft')),
    seriesTag,
    el('span', { class: 'post-title' }, t(post.title), zhOnly(site, post.title)),
    post.summary && el('span', { class: 'p post-sum' }, t(post.summary)),
    el('span', { class: 'post-meta post-foot' },
      episode && el('span', { class: 'k post-ep' }, `${t(episode.series.title)} · ${epLabel(episode.n)}`),
      post.date && el('span', { class: 'k' }, post.date))];
  return post.planned ? el('div', { class: 't post-card is-planned' }, ...parts)
    : el('a', { class: `t post-card${visited ? ' is-visited' : ''}`, href: postHref(post) }, ...parts);
}

/** A research post as a larger card: kind, ADR and sample labels, the title, the summary, the decision in one line, topics and date. */
export function researchCard(site, post) {
  const t = k => site.t(k);
  const meta = [post.topics.map(id => topicName(site, id)).join(site.lang === 'zh' ? '、' : ', '), post.date].filter(Boolean).join(' · ');
  return el('a', { class: 'research-card', href: postHref(post) },
    el('span', { class: 'post-meta' }, el('span', { class: 'k' }, kindOf(site, post)), post.adr && badge(site, 'adrBadge', 'dashed'), post.sample && badge(site, 'sample'), devBadge(site, post)),
    el('span', { class: 'post-title' }, t(post.title), zhOnly(site, post.title)),
    post.summary && el('span', { class: 'p post-sum' }, t(post.summary)),
    post.adr && el('span', { class: 'p research-decision' }, el('b', {}, t(copy.adrDecision), site.lang === 'zh' ? '：' : ': '), t(post.adr.decision)),
    meta && el('span', { class: 'k' }, meta));
}

/** The ADR summary card shown before a research post's text: context, options with their trade-offs, decision, consequences, evidence. */
export function adrCard(site, adr) {
  const t = k => site.t(k);
  const row = (key, body) => [el('dt', {}, t(copy[key])), el('dd', {}, body)];
  return el('section', { class: 't c4 adr-card', 'aria-labelledby': 'adr-h' },
    el('b', { class: 'tt', id: 'adr-h' }, t(copy.adrCard)),
    el('dl', {},
      row('adrContext', t(adr.context)),
      row('adrOptions', el('ol', { class: 'adr-options' }, adr.options.map(o => el('li', {}, el('b', {}, t(o.name)), o.tradeoff && el('span', { class: 'p' }, t(o.tradeoff)))))),
      row('adrDecision', el('span', { class: 'adr-decision' }, t(adr.decision))),
      row('adrConsequences', t(adr.consequences)),
      adr.evidence.length ? row('adrEvidence', el('ul', { class: 'adr-evidence' }, adr.evidence.map(x => el('li', {},
        x.url ? el('a', linkAttrs(site, x.url), t(x.label), /^https?:/.test(x.url) && el('span', { class: 'ext-mark' })) : t(x.label))))) : null));
}

/** One log line: a mark (the project's icon, ✎ for a hand-written note, G for GitHub), the sentence, its links and labels, the date. */
export function logRow(site, entry, { date = true } = {}) {
  const t = k => site.t(k);
  const links = [
    ...entry.refs.posts.map(id => site.post(id)).filter(p => p && !p.planned).map(p => el('a', { href: postHref(p) }, t(p.title))),
    ...entry.refs.projects.map(s => site.projects.find(p => p.slug === s)).filter(p => p && p !== entry.project).map(p => el('a', linkAttrs(site, p), t(p.title)))];
  const mark = entry.project ? iconBox(site, entry.project, 'xs')
    : el('span', { class: 'icon-box xs', 'aria-hidden': 'true', title: t(entry.source === 'github' ? copy.ghSrc : copy.ownerSrc) }, entry.source === 'github' ? 'G' : '✎');
  const extra = [entry.sample && badge(site, 'sample'), zhOnly(site, entry.text), ...links].filter(Boolean);
  return el('div', { class: `li log-row src-${entry.source}` }, mark,
    el('span', { class: 'grow' },
      el('span', { class: 'entry' }, entry.url ? el('a', linkAttrs(site, entry.url), t(entry.text)) : t(entry.text)),
      extra.length ? el('span', { class: 'log-extra' }, ...extra) : null),
    date && el('span', { class: 'k mono', title: entry.approx ? site.t(copy.approxDate) : null }, entry.approx ? `~${entry.date.slice(0, 7)}` : entry.date));
}

/** The intro tile at the top of the new pages: a small label, the page title, a lead line, and the developer's all-vs-public note (devCounts). */
export const introTile = (site, { label, title, lead, id = 'page-h', cls = 'c4', devNote = null }) => el('section', { class: `t ${cls} intro-tile`, 'aria-labelledby': id },
  label && el('span', { class: 'k' }, label), el('h1', { class: 'h-page', id }, title), lead && el('p', { class: 'lead' }, lead),
  devNote && el('p', { class: 'k dev-counts' }, devNote));
/** A row of filter chips; value is the current id ('' is "all"). */
export function chipRow(site, { label, items, value, onPick }) {
  return el('div', { class: 'chips', role: 'group', 'aria-label': label }, items.map(x =>
    el('button', { class: 'chip', type: 'button', 'aria-pressed': String(value === x.id), onclick: () => onPick(x.id) }, x.label, x.n != null && el('span', { class: 'n' }, String(x.n)))));
}
/** Read and write one filter in the URL query, keeping the other parameters (lang, theme). */
export const queryParam = name => new URLSearchParams(location.search).get(name) ?? '';
export function setQuery(patch) {
  const url = new URL(location.href);
  for (const [k, v] of Object.entries(patch)) v ? url.searchParams.set(k, v) : url.searchParams.delete(k);
  history.replaceState(history.state, '', url);
}
