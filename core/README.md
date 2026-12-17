# 內容與畫面分開

- `data/site.json`：個人介紹、選單、經歷、介面文字（中英）
- `data/lab-projects.json`：作品清單
- `data/activity.json`：GitHub 上的公開活動（機器產生，見「最近在做什麼」）
- `data/posts.json`＋`posts/<id>.<lang>.md`：文章的清單與正文；`data/log.json`：手寫的日誌（見「主題、文章、日誌」）
- `core/site.js`：讀內容、雙語、經歷、Gallery、開啟作品、預覽短片、捲動位置（沒有樣式）
- `core/gallery.js`、`core/journey.js`、`core/preview.js`、`core/activity.js`、`core/posts.js`、`core/columns.js`、`core/log.js`、`core/topics.js`、`core/markdown.js`（程式碼上色在 `core/highlight.js`：TypeScript/JavaScript、Java、C#、C/C++、Python、Rust，其他語言不上色）、`core/games.js`、`core/travel.js`、`core/dev-mode.js`、`core/lightbox.js`（文章圖片燈箱：換張、按鍵、滑動、兩種尺寸，以及連續縮放與拖曳的計算——以一點為中心縮放、邊界夾取、雙指捏合、滾輪倍數、拖曳門檻、點兩下、手勢分流；畫面在 `layout/lightbox.js`）：上面用到的純邏輯（不碰畫面，`node --test` 測得到）
- 根目錄的 `*.html`＋`layout/`：網站唯一的版面（2026-12-07 定案），只有畫面，內容一律從 core 拿；八種主題見下面「版面與主題」

```js
import { loadSite, createGallery, linkAttrs, el, animate, reducedMotion } from '../core/site.js';   // 從 layout/ 裡

const site = await loadSite();            // name github photo intro about tracks journey journeyGroups pages projects featured categories
site.onLang(() => { /* render，用 site.t(...) 取文字 */ });
site.toggleLang();                        // 留在同一頁；也支援 ?lang=en

const gallery = createGallery(site, ({ items, counts, topics, shown, total, state, tags }) => { /* render */ });
gallery.set({ q: 'python', category: 'tool', tag: '', sort: 'name', topic: 'ai' });  // 給要改的欄位就好；全部都記在網址上
gallery.reset();

el('a', linkAttrs(site, project), site.t(project.title));
el('a', linkAttrs(site, project.repo), site.t('source'));   // 也可以給網址字串
```

- HTML 裡可以寫 `<span data-t="featured"></span>`，換語言時自動更新。
- `photo` 是 `null` 代表待補，畫面要顯示 `site.t('photo')`。
- `cover` 是 `null` 時由版型自己畫一張。
- 作品的 `url`、`cover`、`preview.src`、`preview.poster` 已經轉成完整網址，不用自己補路徑。

## 兩種身分：開發者 developer／一般瀏覽者 visitor（`core/dev-mode.js`）

- 同一個旗標（localStorage `dev-mode`）決定身分；`getViewer()` 回傳 `'developer'` 或 `'visitor'`，`isDevMode()` 照舊可用。
- 怎麼進出（最可靠）：網址加 `?dev=1` 進入、`?dev=0` 離開，任何頁面都行（例 `index.html?dev=1&lang=en`）；`core/dev-mode.js` 載入時（`expireIfStale` 之前）處理，再用 `history.replaceState` 把 `dev` 拿掉，其他參數和 hash 保留（`devParam(search)`／`withoutDevParam(href)`）。
- 隱藏手勢：頁首日夜開關 10 秒內點（或觸控點）14 下＝來回 7 次，滑鼠不離開按鈕，再做一次就關（`layout/chapters.js` 的 `wireDevGesture`）。依點擊位置計數，因為主題切換動畫（view transition）期間點擊會落在 `<html>` 上。程式裡則用 `setDevMode(on)`／`toggleDevMode()`。
- 提示：開發者身分時每頁左下角都有「開發者模式／離開」小條（`mountChrome` 裡的 `mountDevBanner`），「離開」就是 `setDevMode(false)`。
- 生命週期：換頁、開新分頁都保持；關掉所有分頁再開網站就回 visitor。做法是心跳：開發者模式下每頁每 3 秒（和 pagehide、切回前景時）寫 `dev-mode-seen`，載入時最後心跳超過 30 分鐘就關旗標（`heartbeat(now)`／`expireIfStale(now)`）。
- 切換時 window 發 `viewer-change`（detail 是新身分），別的分頁也會跟著發；`onViewerChange(fn)` 訂閱，回傳取消函式。
- 只給開發者看的區塊一律這樣寫，切換時自動重畫、不用重載：`viewerRender(v => { node.hidden = v !== 'developer'; })`。
- 文章在 `loadSite` 時就依身分濾好（`core/posts.js` 的 `postsFor(posts, viewer)`：visitor 只有 `isPublicPost` 的，也就是不是 sample、**而且 `reviewed` 是 `true`**——沒寫或 `false` 都算未審、只有 developer 看得到（跟系列相反：系列沒寫就算已審，見「專欄」；兩個預設在 `core/posts.js` 的 `REVIEWED_DEFAULT`）；developer 全部），`site.posts`、`site.postsBy()`、專欄、主題與每一個文章數字都從這裡來。`site.viewer` 是載入時的身分，`site.isPublicPost(post)` 判斷一篇 visitor 看不看得到。
- 身分一變（這一頁、別的分頁、上一頁從快取回來時已經換了）每一頁都整頁重新載入，所以畫面只要照 `site.viewer` 畫一次。`?dev=` 在任何人訂閱前就處理完、網址也清掉，重載後身分和 `site.viewer` 相同，不會一直重載。
- 開發者看得到差別：visitor 看不到的文章在卡片上有「未審／Not reviewed」徽章（`layout/chapters.js` 的 `devBadge`，文字是 `copy.devOnly`；範例文章用自己的「範例」徽章）；`reviewed: "final"`（待終審，`post.review === 'final'`）的改標強調色框的「待終審／Final check」（`copy.devFinal`，class `dev-final`），文章頁頂端的提醒換成 `copy.devHiddenNoteFinal`，左下開發者標籤的「待審 N 篇」後面加「（其中待終審 M）」，文章數字旁有「開發者：全部 N／公開 M」（`devCounts`，visitor 是 null、不畫）。

## 版面與主題（2026-12-07 定案）

網站只有一種版面（原本的第 14 款「Atlas」）。頁面是根目錄的 `index.html`（首頁）、`gallery.html`（作品）、`writing.html`、`column.html`（專欄）、`log.html`、`journey.html`（關於）、`focus.html`、`topic.html`、`post.html`、`project.html`、`travel.html`、`page.html`；它們的程式和樣式在 `layout/`：

- `layout/boot.js`：放在每一頁的 `<head>`，畫面出來前先跑（一般 script，不是 module），決定主題（`<html data-skin>`）與白天／晚上（`data-theme`）。
- `layout/chapters.js`、`layout/chapters.css`：各頁共用的畫面（場景、磁貼、電梯、頁尾、主題清單）；`chapters.css` 本身就是 atlas 主題。2026-12-14 起 `chapters.js` 拆出三個葉模組（純搬移）：共用文案在 `layout/chapters/copy.js`、已讀紀錄／系列顏色／圖示等標記在 `layout/chapters/marks.js`、文章列表元件（`postCard`、`devBadge`、`logRow`、`chipRow`…）在 `layout/chapters/posts.js`；三個都從 `layout/chapters.js` 轉出，各頁仍只從 `layout/chapters.js` import（下面寫「`layout/chapters.js` 的 X」時，X 可能實際住在這三個檔）。
- `layout/themes.css`：其他七種主題。主題只換色票、字體、邊角和場景圖層，結構、資料、動態都不變。
- 每一頁一支 `layout/<頁>.js`；關於頁與旅行地圖另有 `about.css`、`travel.css`。

主題用網址的 `?theme=<代號>` 選，選了記到這次瀏覽結束（sessionStorage），每一頁頁尾的「主題」都列出八種、可以直接換。白天／晚上另外記，一直記著（localStorage）。

| 代號 | 名稱 | 原本 | 沒選過日夜時 |
|---|---|---|---|
| `gallery` | 畫廊白 Gallery White | 13G | 白天；**網站的預設主題** |
| `mint` | 薄荷 Studio Mint | 13D | 晚上 |
| `starmap` | 星空 Starmap | 13E | 晚上 |
| `dusk` | 黃昏到黎明 Dusk to Dawn | 13F | 晚上 |
| `atlas` | 地圖 Atlas | 14A | 晚上（`chapters.css` 的基本樣子） |
| `graphite` | 石墨 Graphite | 14B | 晚上 |
| `blueprint` | 藍圖薄荷 Blueprint Mint | 14C | 晚上 |
| `observatory` | 觀測站 Observatory | 14E | 晚上 |

- 沒有 `?theme=`、或代號不認得時用 `gallery`（擁有者 2026-12-07 定的預設）。預設主題不寫進連結；選了別的主題，站內連結會帶上 `?theme=`，分享出去也是同一個主題。
- 加或改一個主題要三處一致：`layout/boot.js` 的 `THEMES`、`layout/chapters.js` 的 `THEMES`（中英名稱與頁尾的順序）、`layout/themes.css` 開頭的表和那一段 CSS；`tests/themes.test.mjs` 會檢查。旅行地圖的第二個顏色在 `layout/travel.css`。
- 主題的選擇器一律掛在 `:root[data-skin="<代號>"]` 底下；改頁首的 logo 外框時寫 `.site-header .logo`，不要只寫 `.logo`（頁尾名片裡的名字也是 `.logo`）。
- `index_style.html` 是八種主題的一覽（不給搜尋引擎收錄），`preview.cmd` 會打開它。
- 首頁的關卡編號：每一關的標籤（STAGE n）、場景裡的數字和側邊電梯都用同一份順序（`layout/home.js` 的 `plan`，沒有內容的關卡會跳過、號碼往前補）；其他頁的場景不顯示編號。
- 以前的 01–13 款與 14D 已經刪除，git 歷史裡有。

## 經歷（journey）

`data/site.json` 裡有兩個欄位：

```jsonc
"tracks": [                                   // 分類，網站照這個順序分組
  { "id": "education", "label": { "zh": "學歷", "en": "Education" } },
  { "id": "experience", "label": { "zh": "經歷", "en": "Experience" } },
  { "id": "competition", "label": { "zh": "比賽", "en": "Competitions" } }
],
"journey": [
  {
    "id": "education-1",                      // 小寫英文、數字和 -，不能重複
    "track": "education",                     // 要是 tracks 裡的 id
    "title": { "zh": "…", "en": "…" },        // 一定要填
    "org": { "zh": "…", "en": "…" },          // 學校／公司／主辦單位，可以是 null
    "from": "2019-09",                        // "YYYY" 或 "YYYY-MM"，不知道就 null
    "to": "now",                              // 同上，或 "now"（至今）；只有一個時間（例如比賽）就只填 from
    "summary": { "zh": "…", "en": "…" },      // 可以是 null
    "details": [{ "zh": "…", "en": "…" }],    // 一條一件事，可以是空的
    "link": "https://…",                      // 可以是 null
    "images": [                               // 選填：照片、證書；不要就不寫
      { "src": "assets/journey/award.jpg",    // 網站裡的相對路徑或 https://；只收圖片（.png .jpg .jpeg .webp .gif .avif，不收 svg）
        "alt": { "zh": "…", "en": "…" },     // 一定要有：看不到圖的人聽到的說明
        "caption": { "zh": "…", "en": "…" } } // 圖說，可以是 null
    ],
    "placeholder": false                      // true：還沒有真的資料，畫面要標成待補
  }
]
```

```js
site.tracks                // [{ id, label }]，照 tracks 的順序
site.journey               // 全部經歷，已排好：照 tracks 的順序，同一類裡新的在前（看結束時間，沒有就看開始時間），沒有時間的放最後
site.journeyGroups         // [{ track, entries }]：已分好組，沒有內容的分類也在（entries 是空的）
site.period(entry)         // 目前語言的時間文字：「2019 – 2023」「2021 年 9 月 – 至今」「Sep 2021 – Present」；沒有時間回傳 null
entry.images               // [{ slug, src（完整網址）, alt, caption }]；沒有圖片是空的清單。slug 是「經歷 id-img-第幾張」
```

- 圖片建議放 `assets/journey/`。不要放假的或示意的照片：沒有就不寫 `images`。
- 網站的關於頁把它們畫成小縮圖，按下去用作品檢視窗（`previewMedia`／`openProject` 那一個）打開大圖。別的版型想用，可以照樣把一張圖包成
  `{ slug, title: alt, url: src, cover: src, preview: null, open: 'embed', external: false }` 交給 `previewMedia`。

- `org`、`summary`、`link`、`period(entry)` 是 `null`，或 `placeholder` 是 `true`，代表待補，畫面要顯示 `site.t('todo')` 之類的待補樣子。
- 中英文要兩個都填，或兩個都空著（`null`）；開始時間不能晚於結束時間。`node tools/check-site.mjs` 和 studio 存檔時會檢查。
- 舊的格式（`kind`、`period`、`text`）不再支援，檢查會說明要改成上面的格式。

## 最近在做什麼（activity）

三個來源，只有一個是手寫的：

| 檔案 | 誰寫 | 內容 |
|---|---|---|
| `data/activity.json` | 機器：`tools/activity.mjs`（每天由 GitHub Actions 跑，或 studio 的「重新抓一次」） | GitHub 上的公開活動：每天的數量、最新項目、各 repo 的星星／最新版本／最後更新、貢獻日曆 |
| `data/site.json` 的 `activity` | 擁有者（studio 的「最近動態」分頁） | 「正在做」、每週一句話、藏起來／釘選的項目、要列哪些 repo |
| `data/lab-projects.json` 的 `repo` | 擁有者 | 允許清單的來源 |

```jsonc
// data/site.json（整個 activity 可以不寫）
"activity": {
  "repos": [],                       // 額外要列的公開 repo，寫成 "帳號/名稱"。注意：site.json 是公開的，名字會被看到
  "exclude": [],                     // 作品裡有、但不要列的 repo（只能是作品的 repo）
  "now": { "text": { "zh": "…", "en": "…" }, "since": "2026-12-01", "until": "2026-12-21" },   // until 過了就不顯示；null＝不會過期
  "weeks": [{ "week": "2026-W49", "text": { "zh": "…", "en": "…" } }],                          // ISO 週，週一開始
  "hide": ["commits:帳號/名稱:2026-12-03"],   // 自動項目的 id
  "pin": ["release:帳號/名稱:v0.3.1"],
  "focus": ["karastrum", "musheefact", "bookmark-tagger"]   // 首頁「最近在忙」：作品代號，照這個順序，最多 4 件；不寫或空的就沒有那一格
}
```

```js
const site = await loadSite({ activity: true });   // 要用的版型才加；沒加時不多抓檔案，site.activity 的 status 是 'missing'

site.activity.status        // 'fresh'（3 天內）、'stale'（4～30 天）、'missing'（沒檔案、格式不對、超過 30 天）
site.activity.updated       // 資料日期 'YYYY-MM-DD' 或 null，畫「資料日期 …」用
site.activity.heat          // { source, private, days, end }：熱圖用
                            //   source 'calendar'＝GitHub 貢獻日曆；private true＝含私人 repo 的次數（只有數字）、false＝只有公開的、null＝不知道（讀的是公開個人頁）
                            //   source 'repos'＝網站列出的公開 repo 的 commit＋release；'added'＝退回作品的加入日期（跟以前一樣）
                            //   days：Map<'YYYY-MM-DD', 次數>；end：窗口結束的日子（fresh 是今天、stale 是資料日期、added 是 null＝最後一個有資料的日子）
site.activity.items         // 最新項目（新的在前，釘選的最前面，藏起來的拿掉）：{ id, type: 'release'|'commits', repo, date, url, project, name {zh,en}, text {zh,en}, tag | count }
site.activity.week(0)       // 這週（n＝幾週前）：{ week, from, to, commits, releases, contributions, private, repos [{zh,en}], note {zh,en}|null, auto: true }
                            //   資料沒涵蓋那一週時只回手寫的 { week, from, to, note, auto: false }；連手寫都沒有就是 null。不會憑空說「這週 0 個 commit」
site.activity.now           // 有效的「正在做」{ text, since, until } 或 null
site.activity.focus         // 「最近在忙」[{ project, latest }]：照 activity.focus 的順序；latest 是那件作品 repo 最新的一筆項目（同一天發布排在 commit 前），沒資料是 null
site.activity.totals        // [{ key, n, label {zh,en}, hint {zh,en} }]：近 30 天 commit、近 90 天發布、近 30 天有動的專案、公開的程式庫；missing 時是空的
project.live                // { stars, pushedAt, archived, url, release: { tag, url, date } | null, updated } 或 null
```

- **最近在忙**（2026-12-12）：`activity.focus` 是擁有者自己挑的「現在花最多時間的作品」，跟作品的 `focus: true`（主要作品、「別人卡住的問題」）是兩回事，不要混用。
  首頁「最近」那一關多一格「最近在忙／Focused on lately」（寬兩格）：每件一行，標誌、名稱、簡介第一句（一行，放不下用 …），右邊是最新那筆的日期（是發布就多一行版本），
  滑鼠停著看得到整句（「最近一次 · KaraStrum 發布 v0.3.0 · 2026-12-11」）；整行點下去跟作品卡一樣（`linkAttrs`）。有這一格時，四欄寬的畫面上「GitHub 上的動態」佔兩排，
  右邊上面是這一格、下面是「在這裡就能打開」和數字，格子沒有洞；兩欄以下照順序往下排。「在這裡就能打開」不再重複列這幾件。
  `check-site` 擋不認得的代號、重複和超過 4 件；studio「最近動態」分頁的「最近在忙」用勾選的。
- 「一天」「一週」用台灣時間（Asia/Taipei）切。貢獻日曆的日子是 GitHub 自己切的（【推測】UTC），所以跟 repo 的日子可能差一天。
- 版型只讀 `site.activity` 與 `project.live`，**不要在瀏覽器裡呼叫 GitHub API**（未登入每個 IP 每小時只有 60 次）。
- status 是 'missing' 時照以前的方式畫（作品數、加入日期），'stale' 時要寫出資料日期、不要說「這週」。

### 隱私

- 只抓允許清單：作品的 `repo`（`https://github.com/<帳號>/<名稱>`）－ `exclude` ＋ `repos`。不是「抓全部再過濾」。
- 抓的當下不是公開的、或抓不到的 repo 整個略過，名字不寫進任何地方（`errors` 只有數量）。core 讀檔時再用允許清單過濾一次；`check-site` 也會擋掉清單外的名字和多出來的欄位。
- 不寫 commit 訊息、作者、分支、時間（只有日期）、下載次數。commit 只看預設分支，機器人的不算。
- 熱圖的私人貢獻**只有每天的次數**，而且只有在擁有者到 GitHub 個人頁設定打開「Private contributions」時才會算進去；畫面照 `heat.private` 寫清楚。
- `--local`（studio 的「重新抓一次」也是）一律不帶 token；只有 GitHub Actions 裡才用 `GITHUB_TOKEN`。紀錄只印數量。

## 會長大的設計：作品的固定位置

有些版型把作品放在固定的「位置」上（星座裡的一顆星、地景裡的一塊地）。新作品進來時，舊作品不能跟著搬家，所以大家照同一條規則放：

- **一件作品的位置 = 它在 `data/lab-projects.json` 裡「同類別」作品中的序號**（第幾件）。studio 與 `tools/import-app.mjs` 都把新作品加在清單最後，所以序號只會往後長，不會變。
- 版型為每個類別準備一份**排好順序的位置清單**（例如 `FIGURES[類別].order`），同類別第 n 件作品拿第 n 個位置；還沒輪到的位置可以畫成空的（暗星、空地）。
- 位置用完時**照樣要畫**：多出來的作品放到一個合理的溢出位置（例如繞在圖形外圍），並 `console.info` 一次讓人注意到；要不要重畫圖形由擁有者決定。
- 位置清單和這條規則寫在模組最上面的註解裡（以前的星圖版型就是這樣做的；那款已刪除，git 歷史裡有），改圖形的人才知道哪些位置已經有作品、不能動。

## 作品的標誌、展示卡與合集（2026-12-07）

- **標誌 `icon`**：作品自己的 logo 檔（`assets/icons/*.svg`）或 `{ "glyph": "順", "fg": "#2255D6", "bg": "#FFFFFF" }`；不寫就畫標題第一個字配固定顏色。所有小方塊（作品牆、首頁、窺看卡、作品頁、日誌）都由 `iconBox` 畫，**不再拿封面截圖縮小**。
- **作品卡只有一種**（2026-12-08）：`layout/chapters.js` 的 `workCard(site, p)`（小卡）與 `workCardWide(site, p, { wide })`（寬卡）是全站唯一的作品卡；作品頁、首頁精選（前兩件 `focus` 用寬卡、四件最新用小卡）、主題頁、自訂區塊都畫同一張，只差尺寸，不再各頁各寫一份。規格、欄位與要／不要寫在 [`docs/design/showcase-card-template.md`](../docs/design/showcase-card-template.md)。滿版卡 `showcaseBleed` 只剩合集作品頁裡有真截圖的成員在用；介紹卡 intro 已拿掉。
- **截圖 `cover`**：真的介面截圖。作品牆的卡片有 `cover` 就把它放在卡片最上面（滿版、不淡化；寬卡裁成上緣的一條），標誌照樣在下面；沒有就只有標誌，不另外畫圖。遊戲的 `cover` 是遊戲畫面截圖 `assets/games/<代號>.webp`，遊戲總覽的卡片用同一張。
- **合集 `members`**：一件作品底下的多個小作品（例如 PersonalToolZoo 的工具）。作品牆只佔一張寬卡（列出成員的標誌），點進作品頁看全部：有真截圖的用滿版卡，其餘用小卡；每個成員連到自己的原始碼資料夾；有 `download` 的成員，作品頁另有一排「下載」按鈕連到它的 GitHub 發佈頁。加一個工具＝在 `members` 加一筆，格式見樣板文件。
- **成員稱呼 `memberNoun`**（可選）：合集的成員數量旁邊那個名詞，預設「工具／tools」；寫 `"memberNoun": { "zh": "模組", "en": "modules" }` 就變成「看裡面的 13 個模組」（ISDPythonFrameworkSDK 用這個）。中英都要填；作品牆的卡、作品頁標題和無障礙標籤都跟著改。
- **名稱**（2026-12-07 擁有者）：`title` 寫作品**真的名字**（repo 或產品名）。中文的描述名可以用，但一定把真名放在括號裡，例如「字串比對工具箱（MegaStringComparingToolKit）」；英文直接寫真名。卡片上名稱不帶括號，括號裡的真名改顯示在類別那行（「函式庫 · MegaStringComparingToolKit」）；只有出現在英文標題裡的才算真名。 例外：`isd-framework-sdk` 的中文名「ISD Python 開發框架」不附括號，是擁有者核可的例外（2026-12-08）。
- **不放在作品裡的專案**（2026-12-08 擁有者，已說過兩次）：設計模式宮殿（DesignPatternPalace，repo `ChouYangEn/DesignPatternPalace`）**不要**放進 `data/lab-projects.json`，也不要出現在 `data/site.json` 的技能／主題清單、`posts.json` 的 `refs.projects`、`data/activity.json` 裡。專欄（設計模式系列）仍可在文字裡把它當「我的筆記」來引用，但不再連到作品頁；是否把筆記原始碼連結也拿掉，由擁有者決定。
- **LLM 三件組**（2026-12-08 擁有者）：三個專案各管一件事：`ntu-easy-llm`（API 金鑰，正更名為 isd_easy_llm_apikey）、`ai-cli-wrappers`（訂閱登入，isd_easy_llm_subscription，由 ClaudeLogin、ChatGPTLogin、GithubCopilotLogin 三個套件併成）、`llm-gateway`（本地模型，LocalLLMOutsiderProvider）。三張卡的 slug 不改，都帶 `LLM` 標籤；訂閱卡是三個成員的合集（`focus` 維持 `false`），三個成員連到新 repo 在標籤 `v0.6.0` 的模組檔（`claude.py`、`codex.py`、`copilot.py`），`download` 指向 v0.6.0 的 GitHub 發佈頁（發佈頁由擁有者建立；沒上 PyPI，不寫 `pip install` 套件名）；舊 repo 只留在 `deep.evidence` 當「合併前」。
- **定位 `positioning`**（選填）：它**是什麼東西**、站在哪一層，例如「輸入法（IME）產品」「Agent loop 產品」「SDK／函式組」。`{ "zh", "en" }` 一行（中文 30 字、英文 72 字內），
  畫在作品頁卡片的名稱上面（`.positioning`）、作品頁開頭與預覽卡。主要作品都要寫；「為什麼難」交給 `deep.hardest` 的第一句（卡片上的「難在哪」）。
- **截圖待補 `coverTodo`**（選填）：`true` 表示真截圖還沒拍。卡片與作品頁用字寫「截圖待補」，不畫假圖；有了 `cover` 就把它拿掉（`check-site` 會擋兩個同時有）。
- **主要作品裡的合集**：`focus: true` 又有 `members` 的作品（SYNOX_Libs）在「別人卡住的問題」那一組佔滿一整排：定位、簡介、難在哪，加上每個成員的標誌與短名，按鈕到它自己的作品頁（列出全部成員）。
  SYNOX_Libs 的成員照 `SYNOX_Libs/packs/*/pack.json` 列：只列公開的（`"publish": false` 的不列），版本、穩定度（`tags`）照 pack.json，連到 `packs/<名字>` 資料夾。工具庫加了新工具就照樣加一筆。
- **ISDPythonFrameworkSDK 也是合集**（2026-12-08）：`isd-framework-sdk` 的成員是 `src/isd_py_framework_sdk/` 底下的子套件，一個模組一筆，描述照該模組的 README 與程式寫，連到 `tree/master/src/isd_py_framework_sdk/<模組>`；模組沒有各自的版本，所以不寫 `version`。不寫教授姓名、信箱與內部專案名。
- **站長推薦 `rating`**（2026-12-07）：作品或合集成員都可以寫 `"rating"`，只有兩級：`1`（建議先看）、`0.5`（也值得看）。意思是**我自己推薦**，是個人推薦，不是別人的評分、也不是下載數。
  畫面上是全站同一個標記：一塊扁平的小方塊加一顆星，形狀跟作品標誌同一套。`1` 是填主題重點色的方塊＋實心星，`0.5` 是描邊方塊＋描邊星（全對比，不是變淡）；滑鼠停著或螢幕閱讀器會說「站長推薦：建議先看這一個」或「站長推薦：也值得一看」。
  2026-12-16 從五顆星改成兩級：只標好的，不會出現低分。同一天把樣子從金色膠囊「推薦 ★」與立體徽章換成這個扁平標記。
  出現在：作品卡（小卡、寬卡：半壓在卡片右邊框上，作品頁 `gallery.html`、首頁、主題頁都是）、滑過跳出的預覽卡（圖片下緣）、作品頁開頭（標誌那一行最後）、合集作品頁的成員卡（滿版卡在右上角、小卡在標誌那一行的右端）。細節與尺寸見 `docs/design/showcase-card-template.md`。
  **沒寫就不畫**，不補數字；`check-site` 擋掉 `1`、`0.5` 以外的值（`null` 等於沒寫）。程式：`core/gallery.js` 的 `ratingOf`、`RATINGS`，`layout/chapters/pick.js` 的 `pickMark`（畫標記），`layout/chapters.js` 的 `ratingMark`、`ratingNote`、`markRow`、`withRating`（整張卡是一個連結時，把推薦加進連結的 `aria-label`）；樣式是 `layout/chapters.css` 的 `.pick`。

## 作品怎麼打開

`linkAttrs(site, project)` 會依作品決定，版型不用自己判斷：

| 作品 | 點下去 |
|---|---|
| 外部網址（GitHub、別的網站） | 新分頁打開 |
| 放在網站裡的作品（`apps/…`、小遊戲） | 在頁內的作品檢視窗打開；按 Ctrl／Shift／中鍵照一般連結 |

外部連結會多兩個屬性，**不會改到連結裡的文字或子元素**，版型照原本的方式把文字當 children 傳進 `el()` 就好：

- `data-external`：給版型畫一個小小的 ↗，例如 `a[data-external]::after { content: " ↗"; font-size: .8em; }`。
- `aria-describedby="site-new-tab-note"`：螢幕閱讀器會在連結名稱後面念「在新分頁開啟」。那段文字是 core 放在 `<body>` 最後的一個 `hidden` 元素，換語言時自動更新；版型不要刪掉它（只換 `<main>` 的內容沒關係）。

要自己做連結文字的版型，也可以不用 `aria-describedby`，改在 children 裡放 `site.t('newTab')`（用你自己的「只給螢幕閱讀器看」的 class）。

### 作品檢視窗（openProject）

網站裡的作品一律用這個大視窗打開（不管 `open` 是什麼）。`open: "page"` 現在的意思是：檢視窗上方的預設動作是「整頁開啟」（那個連結有 `data-default`，打開時焦點在它上面）；`open: "embed"` 時預設動作是「關閉」。

```html
<dialog class="app-dialog app-viewer" aria-label="作品名" data-slug="synox">
  <div class="app-dialog-bar">
    <strong class="app-dialog-title">作品名</strong>
    <a class="app-dialog-full" href="…" data-default>整頁開啟</a>      <!-- 同一個分頁 -->
    <button class="app-dialog-close" type="button">關閉</button>
  </div>
  <iframe class="app-dialog-frame" src="…" title="作品名" allow="fullscreen"></iframe>
</dialog>
```

- 沒有樣式，各版型自己畫；建議接近整個畫面，例如 `width: calc(100vw - 2rem); height: calc(100dvh - 2rem)`。`[data-default]` 可以畫成主要按鈕。
- 打開時網址加上 `?view=<slug>`（其他參數像篩選、`lang` 都留著），瀏覽器多一筆紀錄：按上一頁就關掉，按下一頁又打開。
- 有 `?view=<slug>` 的網址直接打開（分享出去的連結）會在載入後自動開檢視窗；關掉時把參數拿掉。
- Esc 或「關閉」都會關掉，焦點回到原本按的那個元素。
- 要自己打開：`openProject(site, project)`。

## 作品預覽短片（previewMedia）

主要作品頁（Focus）上，滑鼠停在作品上就在原地播一小段靜音短片，播完回到靜態圖；點一下打開作品檢視窗。

資料：`data/lab-projects.json` 的作品可以多一個 `preview`（沒有就不寫，或寫 `null`）。studio 的作品表單裡有「預覽影片」可以上傳、選範圍、試播。

```jsonc
"preview": {
  "src": "apps/synox/media/synox-intro.mp4",           // .mp4 或 .webm；網站裡的相對路徑或 https:// 網址
  "poster": "apps/synox/media/synox-intro-poster.jpg", // 沒在播時的靜態圖，可以是 null（就用作品的封面）
  "start": 26,                                          // 從第幾秒開始（0 以上）
  "end": 37                                             // 播到第幾秒；null 就播到影片結尾（要比 start 大）
}
```

```js
import { previewMedia } from '../../core/site.js';

// 放在原本放封面 <img> 的位置；cover 可以給網址或版型自己畫的元素（沒有封面時畫的那張）
frame.append(previewMedia(site, project, { cover: project.cover ? undefined : drawnArt(project) }));
```

回傳一個 `<a>`（整個是一個可以按的東西，螢幕閱讀器念「SYNOX：預覽影片，按一下打開作品」）：

```html
<a class="preview has-preview" href="…" aria-label="SYNOX：預覽影片，按一下打開作品" data-slug="synox">
  <img class="preview-still" src="…" alt="">            <!-- 或版型給的元素，或空的 <span class="preview-still"> -->
  <video class="preview-video" muted playsinline preload="none" aria-hidden="true" tabindex="-1"></video>
  <span class="preview-badge" aria-hidden="true">▶</span>
</a>
```

| 時機 | 會怎樣 |
|---|---|
| 滑鼠或觸控筆停在上面（約 0.15 秒），或用鍵盤 Tab 過來 | 從 `start` 播；到 `end`（或影片結尾）就停，回到靜態圖 |
| 滑鼠移開、焦點離開、捲出畫面、切到別的分頁、別的預覽開始播 | 停下，回到靜態圖（整頁同時只播一個） |
| 正在播時點一下或按 Enter；作品沒有預覽 | 打開作品（`openProject`；外部網址照連結在新分頁開） |
| 手機（觸控） | 第一下播，播的時候再點一下打開 |
| 系統「減少動態效果」、省流量模式或網路很慢 | 不自動播、不預先載入；點一下才播，再點一下打開。這時多一個 `.needs-click` |
| Ctrl／Shift／中鍵 | 照一般連結 |

- 影片在第一次想看（停在上面、Tab 過來、點一下）時才開始下載，之前一個位元組都不抓。沒在播時不做任何事。
- 靜態圖的順序：`preview.poster` → `cover` → 作品的封面。
- 影片打不開時就只是一張圖，點了照樣打開作品。

class（沒有樣式，各版型自己畫）：

| class | 是什麼 |
|---|---|
| `.preview` | 外層的 `<a>`；`.has-preview` 代表有短片 |
| `.preview-still` | 靜態圖 |
| `.preview-video` | 短片，**疊在靜態圖上**；平常要藏起來（透明），`.is-playing` 時才顯示 |
| `.preview-badge` | 小小的 ▶，告訴手機和 `.needs-click` 的人「點了會播」 |
| `.is-loading` | 想播、影片還在載入（可以讓光暈呼吸一下） |
| `.is-playing` | 真的在播了 |
| `.needs-click` | 不會自動播，要點一下（減少動態、省流量） |

建議的基本樣子（光暈的顏色、形狀照各版型改）：

```css
.preview { position: relative; display: block; border-radius: 12px; overflow: hidden; isolation: isolate;
  box-shadow: 0 0 0 1px #fff2, 0 0 24px -6px var(--glow, #7fd3ff88); transition: box-shadow .3s; }
.preview.has-preview:hover, .preview:focus-visible { box-shadow: 0 0 0 1px #fff5, 0 0 42px -4px var(--glow, #7fd3ffcc); }
.preview:focus-visible { outline: 2px solid var(--glow, #7fd3ff); outline-offset: 3px; }
.preview-still, .preview-video { display: block; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; }
.preview-video { position: absolute; inset: 0; height: 100%; opacity: 0; transition: opacity .45s; pointer-events: none; }
.preview.is-playing .preview-video { opacity: 1; }
.preview-badge { position: absolute; right: .6rem; bottom: .6rem; display: none; place-items: center; width: 2rem; height: 2rem;
  border-radius: 50%; background: #000a; color: #fff; font-size: .8rem; }
@media (hover: none) { .preview.has-preview .preview-badge { display: grid; } }
.preview.needs-click .preview-badge { display: grid; }
.preview.is-playing .preview-badge { display: none; }
@media (prefers-reduced-motion: reduce) { .preview, .preview-video { transition: none; } }
```

## 捲動位置

按上一頁回到某一頁時，core 會捲回離開時的位置（即使內容是讀完資料才畫的）。版型**什麼都不用叫**：只要照平常在 `await loadSite()` 之後馬上畫第一次畫面就好。

- 位置在離開頁面時存進 `sessionStorage`，鍵是路徑加查詢字串（不含 `view`），所以 Gallery 不同的篩選各自記得。
- 只有「上一頁／下一頁」和重新整理會捲回去；點連結進來的從最上面開始。
- 版面還不夠高（圖片還在載入）時會多等幾格，最多約 2 秒；使用者自己先捲了就不再動。
- Gallery 的篩選本來就在網址裡（`?q=…&category=…`），回來時照樣還原。

## 自訂頁與板塊

`data/site.json` 的每一頁都可以有 `blocks`。新的一頁用 `"file": "page.html?id=<id>"`，各版型都有 `page.html`。

```js
const page = site.page();                 // page.html 用網址的 id；其他頁用 site.page('home')
main.append(...renderBlocks(site, page, project => card(project)));   // 放在 onLang 裡重畫
```

| type | 欄位（title 都可省略） |
|---|---|
| `text` | `text {zh,en}`，空一行就是新段落 |
| `projects` | `slugs [..]` 或 `category` |
| `links` | `items [{label {zh,en}, url}]`（外部網址一樣有 `data-external`） |
| `image` | `url`、`alt {zh,en}` |
| `embed` | `url` |

內容平常用 studio 改（雙擊 `studio.cmd`，說明在根目錄的 README；經歷在「經歷」分頁）。命令列也可以：`node tools/import-app.mjs <html 或資料夾> <代號>`，再改 `data/lab-projects.json` 那一筆。

## 主題、文章、日誌（新的網站結構）

網站的版面（`layout/`）都用到。原則跟上面一樣：只加不改、缺了一律有樣子、core 給資料不給樣式。

### 只在有那一頁的版型出現：`pages[].needs` 與 `loadSite({ supports })`

```jsonc
{ "id": "writing", "file": "writing.html", "label": { "zh": "寫作", "en": "Writing" }, "show": true, "needs": "writing" }
```

```js
const site = await loadSite({ posts: true, log: true, supports: ['writing', 'column', 'log', 'topic', 'post'] });
```

- 寫了 `needs` 的頁，只有版型的 `supports` 有那個名字才會出現在 `site.pages`（和 `site.page(id)`）；沒有那一頁的版型就不會畫出壞連結。沒寫 `needs` 的頁照舊。
- `node tools/check-site.mjs` 和 studio 存檔會檢查：顯示中（`show: true`）的頁要在根目錄有那個 `.html`；`needs` 要是網站版面認得的（`layout/chapters.js` 的 `SUPPORTS`，現在是 writing、column、log、topic、post），不然那一頁永遠不會出現。

### 主題（`data/site.json` 的 `topics`）

```jsonc
"topics": [
  { "id": "ai",                                   // 小寫英文、數字和 -；作品、文章、日誌用 topics: ["ai"] 指過來
    "label": { "zh": "AI 研究", "en": "AI research" },   // 兩個都要填
    "line":  { "zh": "…", "en": null },           // 首頁磁貼那一句；中文要有，英文可以是 null（英文頁顯示中文）；整個可以是 null
    "intro": { "zh": "…", "en": null },           // 主題頁開場，同上
    "path": ["agent-architecture", "mcp-basics"], // 學習路線：文章 id，照順序
    "show": "auto",                               // "auto"（有內容才公開）| true | false
    "draft": true }                               // 文字還是草稿，畫面標「草稿」
]
```

作品（`data/lab-projects.json`）可以多一個 `"topics": ["ai"]`。`category` 是作品是什麼、`tags` 是技術、`topics` 是屬於哪個領域。

```js
site.topics        // [{ id, label, line, intro, show, draft, projects, posts（已發表）, planned, path（文章，照順序）, entries（日誌）, latest, count, public }]
site.topic('ai')
```

- 日誌的 `category`（見下面「日誌」）指到某個主題，也算那個主題的日誌。
- `public`：`show` 是 `"auto"` 時，作品＋已發表文章＋日誌（含 GitHub 自動項目）合計大於 0 才是 `true`。範例（`sample: true`）不算，免得空主題被範例撐起來。
- 要算得準，版型要 `loadSite({ posts: true, log: true })`；沒載時只算作品。

### 文章（`data/posts.json`＋`posts/<id>.<lang>.md`）

```jsonc
{ "posts": [
  { "id": "mcp-basics",                 // 小寫英文、數字和 -；也是正文檔名 posts/mcp-basics.zh.md
    "kind": "tutorial",                 // article（原創）| tutorial（教學）| note（精選筆記）| research（研究專欄，見下面）
    "status": "published",              // published | planned（只顯示標題，淡色、不能點）。草稿不要放進這個檔：它是公開的，check-site 會擋
    "reviewed": true,                   // 三態（core/posts.js reviewState）：true＝已審，公開；"final"＝待終審（初審過、等最後確認），沒寫或 false＝未審——後兩者一般訪客都看不到、只有開發者模式看得到（core/posts.js isPublicPost）。
                                        //   studio「文章審核」分頁的三選一「未審／待終審／已審」會寫進這一行（放在 status 後面）：已審 `true`、待終審 `"final"`、未審就拿掉；`node tools/inventory.mjs --list final` 列出待終審的；給人的紀錄在 ReviewList.md。check-site 不檢查這個欄位
    "title": { "zh": "…", "en": null }, // 中文一定要有，英文可以是 null
    "summary": { "zh": "…", "en": null },        // 一句，可以是 null
    "date": "2026-12-06",               // 已發表的一定要有；planned 可以是 null
    "updated": null,
    "topics": ["ai"], "tags": ["MCP"],
    "langs": ["zh"],                    // 有哪幾個語言的正文檔；已發表的至少一個
    "refs": { "projects": ["synox"], "posts": [] },
    "series": { "id": "ai-harness" },                  // 選填：只給專欄系列的單集；order 可省略，集數以 columns.json 的 episodes 為準，有寫就要對得上（見「專欄」）
    "tested": { "env": "Node 24", "on": "2026-12-01" },  // 選填：教學的適用環境、最後驗證日
    "source": null,                     // 只有 note 才有，見下面
    "sample": false }                   // 範例：畫面標「範例」，不算進主題與文章數
] }
```

- 正文是 Markdown，**不寫檔頭**（標題、日期都在 posts.json）。根目錄有 `.nojekyll`，GitHub Pages 會照原樣放上去。
- 支援：`##` 標題（`#` 也畫成 `<h2>`，頁面的 `<h1>` 是文章標題）、段落、清單（可以有層次）、`>` 引文、``` 程式碼區塊、`---`、表格、`` `行內碼` ``、粗體、斜體、刪除線、連結、圖片。原始 HTML 照字面顯示。
- 連結只收 `https:`、`http:`、`mailto:`、`#錨點`、網站裡的相對路徑（從網站根目錄算，例如 `apps/guitar/`）；連到另一篇寫 `[文字](post:<id>)`。圖片只收 `https:` 與相對路徑，建議放 `assets/posts/<id>/`。專欄的結構圖、流程圖放 `assets/columns/<系列 id>/*.svg`：深色線條、透明背景、要有 `<title>`、不帶腳本或外部資源（`tests/column-diagrams.test.mjs` 守著）；暗色主題下 `layout/chapters.css` 會把它反相（`invert(1) hue-rotate(180deg)`），所以不要自己畫底色。一般文章裡同樣畫法（深色線條、透明背景）的 SVG 檔名用 `ink-` 開頭（`assets/posts/<id>/ink-*.svg`），就會套上同一條反相規則與同一個測試；不是 `ink-` 開頭的照原樣顯示，要自己帶淺色底卡。
- `node tools/check-site.mjs` 會檢查：正文檔在、沒有檔頭、圖片和相對連結找得到、`post:` 指得到、主題與作品代號對得上、學習路線的文章存在。

```js
site.posts                           // published＋planned（已發表的新到舊，再來規劃中照檔案順序）
site.post(id)
site.postsBy({ topic, kind, status, year, sample, project })   // project：作品代號，只留 refs.projects 有它的
site.postYears()
await site.postBody(post, { postUrl: id => `post.html?id=${id}` })
                                     // { status: 'ok'|'missing'|'planned', lang, fallback, nodes }：nodes 是已建好的元素（用 el()，沒有 innerHTML）
                                     // 目前語言沒有正文就用另一個（fallback: true，畫面要寫「這篇目前只有中文」）
```

`title`、`summary` 的英文是 null 時，core 會用中文補上並加 `enMissing: true`，`site.t(post.title)` 照常可用。

#### 精選筆記（`kind: "note"`）

```jsonc
"source": { "title": "原文標題", "author": "作者或組織", "site": "出處", "url": "https://…",
            "published": "2026-11-20", "accessed": "2026-12-06", "license": null }
```

- `title`、`author`、`url`（https）、`accessed` 一定要有，沒有就擋。
- 規則【推測：依台灣著作權法第 52、64 條的一般理解整理，沒有核對條文，不是法律意見】：重點用自己的話寫，不整段翻譯；引文每則一兩句、全篇合計約 150 字內（check-site 超過會提醒）；一定要有「我的看法」（My take）段落（沒有會提醒）；不複製原文的圖表與大段程式碼；標題用自己的（例如「讀後筆記：…」）；付費內容只寫看法與連結。
- 有 `contact.email` 時，網站的筆記頁尾會多一句「作者若希望撤下或修改，請來信」。

#### 研究專欄（`kind: "research"`）

針對一個主題的深入理解，寫到決策紀錄（ADR）的程度。它是文章的一種類型，但**不在寫作頁**（2026-12-11 起，`layout/writing.js`）：研究要排進專欄系列（`column.html`，見「專欄」）才會出現在網站上。`core/posts.js` 的 `isWritingPost` 把 `kind: "research"` 而且沒有 `series` 的文章排除在寫作頁外，所以一篇不屬於任何系列的研究目前哪一頁都不列（`site.posts` 與文章數字裡還是有它；現在的資料沒有這種文章）。寫作頁的類型鈕只有原創／教學／精選筆記，沒有「研究」。作者流程：`docs/column-authoring.md`。

#### 寫作頁的排列（2026-12-08 改版）

寫作頁只列「文章」：不屬於專欄系列的文章（`core/posts.js` 的 `isWritingPost`，2026-12-11／12 起）——專欄系列的單集與研究文在 `column.html`，不在這裡重複；`place: "writing"` 的系列（教學、反思）單集算文章，在這裡出現。一篇文章在這一頁只出現一次。從上到下：開頭一張卡（頁名、一句話）→ 一排「類型」鈕（全部／原創／教學／精選筆記，各帶篇數，狀態在網址 `?kind=`；沒有「研究」）→ 一排「排序」鈕（主題／時間／系列，`?sort=`）→ 預設**一個主題一區**（公開主題，篇數多的在前；主題頁連過來的 `?topic=` 排第一；主題下一行是 `topics[].line`）→ 規劃中的標題（淡、不能點）。
每篇是一張簡單的卡（`layout/chapters.js` 的 `postCard`）：類型的小圖示（研究＝燒瓶、原創＝筆、教學＝書、精選筆記＝書籤）和名稱、標題、一句簡介、所屬系列與集數（`core/columns.js` 的 `episodeOf`）、日期；一排三張。
有多個主題的文章只放在第一個公開主題底下；沒有公開主題的放「其他」。以前的年份選單與主題篩選已拿掉（主題分區取代了它）。

```jsonc
"kind": "research",
"refs": { "projects": ["synox"], "posts": [] },   // 關聯的作品：那件作品的詳情說明頁（給工程師看）會列出這篇
"adr": {                                          // 選填；有寫就整張檢查，文字一律中英都填
  "context": { "zh": "…", "en": "…" },            // 背景：為什麼要做決定
  "options": [                                    // 比較過的選項，至少兩個
    { "name": { "zh": "…", "en": "…" }, "tradeoff": { "zh": "…", "en": "…" } }   // tradeoff 可以是 null
  ],
  "decision": { "zh": "…", "en": "…" },           // 決定
  "consequences": { "zh": "…", "en": "…" },       // 後果：好處、代價、之後要做的；可以用 \n 分行，例 "好處：…\n代價與已知限制：…"
  "evidence": [ { "label": { "zh": "…", "en": "…" }, "url": "https://…" } ]      // 選填；url 可以是 null（私有的只寫名字）
}
```

- 卡片上的文字（背景、選項的取捨、決定、後果）可以在字串裡用 `\n` 分行（2026-12-15）：一行畫成一段，行首的短標籤（中文到全形「：」最多 16 字，英文到「: 」最多 40 字、標籤裡不能有句讀）畫成粗體、自己一行，內容在下一行，例如 `"好處：…\n代價與已知限制：…"`、`"Benefits: …\nCosts and known limits: …"`。沒有 `\n` 的照原樣整段顯示。判斷在 `core/posts.js` 的 `adrLines`，畫面在 `layout/chapters/posts.js` 的 `adrCard`；`check-site` 本來就不擋 `\n`。
- 2026-12-16 起：標籤畫成行內小標籤（好處類淡綠、代價類淡橘、其他中性，`adrLabelKind`），後面的字一路排到右邊界；「・」「- 」開頭的行是條列（`bullet: true`，開頭詞照樣拆出但不畫成標籤）。沒有 `\n`、但段落裡寫了「好處：…。代價：…」的，畫面用 `adrParts` 在每個分類標籤前切開，資料不用改。決定欄不再整段粗體，只強調第一句（`adrLead`）或第一行。全站檢查：`node tools/adr-labels.mjs`。
- 文章正文裡的圖片點了會在燈箱裡放大（`layout/lightbox.js`，邏輯在 `core/lightbox.js`）：`[![說明](圖.svg)](圖.svg)` 這種連到圖本身的寫法與沒有連結的圖都會接上，連到別的頁面的圖片連結維持原本的連結；說明文字（alt）就是燈箱下方的圖說，所以 alt 要寫成一句完整的說明。
- 燈箱裡的操作（2026-12-15 第二版）：滾輪（觸控板雙指捏合也是）以游標為中心連續縮放，範圍從「適應視窗」到適應視窗的 8 倍或原圖像素的 4 倍（取大的）；放大後按住拖曳移動，圖的邊不會被拖離框的邊；點一下（或點兩下，只算一次）在「適應視窗」與「放大到點的那一點」之間切換；手機上兩指捏合縮放、放大後單指拖曳，只有在適應視窗時單指左右滑才換張；鍵盤 + ／ = 放大、－ 縮小、0 回適應視窗，放大時方向鍵改成移動，適應視窗時 ← → 照舊換張；換張一律回到適應視窗。工具列的百分比（適應視窗＝100%）按一下回適應視窗，窄螢幕上它和「放大」輪流出現。移動到超過 5 像素就算拖曳，放開時不會被當成點圖或點背景。手勢中用 transform 移動，停下來才把寬高設成新的倍率，所以向量圖放大後仍然清楚。
- 有 `adr` 時，文章頁在正文前畫一張「決策摘要（ADR）」卡；正文負責推理過程，建議段落：問題、比較過的選項、決定與理由、後果、還沒驗證的（哪些量過、哪些是推測）。
- 背景、選項（至少兩個）、決定、後果缺一個，或文字少了一種語言，`check-site` 會擋；不認得的欄位也會擋。只有 `research` 能寫 `adr`。
- core 的 `post.adr` 是 `{ context, options: [{ name, tradeoff }], decision, consequences, evidence: [{ label, url }] }` 或 `null`；不完整的不畫半張卡。
- 數字一定帶脈絡；沒量過的寫明是推測。不要寫沒做過的經歷。
- 第一篇真的研究是 `local-llm-behind-a-tunnel`（關聯 `llm-gateway` 與 `synox`）；格式範例 `sample-append-only-migrations` 已拿掉，要看寫法就看這一篇。

### 日誌（`data/log.json`）

```jsonc
{ "entries": [
  { "date": "2026-12-06",                        // 一天可以多條
    "text": { "zh": "…", "en": null },           // 一句，動詞開頭的完成事項；中文一定要有，英文可以是 null
    "topics": ["ai"],
    "category": "ai",                             // 分類：site.json 的 logCategories 之一；可以是 null 或不寫（只在「全部」裡出現）
    "refs": { "projects": ["synox"], "posts": ["mcp-basics"] },
    "pin": false,                                // 首頁優先顯示
    "sample": false,                             // 範例
    "approx": false }                            // 日期只確定到月份（寫成該月 1 號）：畫面顯示「~YYYY-MM」
] }
```

這個檔是公開的，寫進去的都會被看到。為什麼不寫進 `activity.json`：那個檔每天被機器整份重寫。每週一句、「正在做」照舊寫在 `site.json` 的 `activity`。

```js
site.log.entries     // 手寫＋GitHub 自動項目，新到舊（同一天手寫的在前）：{ date, source: 'owner'|'github', text, topics, category, refs, url, pin, sample, project? }
site.log.weeks       // 按 ISO 週分組，新的週在前：[{ week, from, to, note（每週一句）, numbers（{ commits, releases }，資料涵蓋那週才有）, entries }]
foldMonths(weeks)    // 日誌頁用（core/log.js）：週 → [{ year, n, months: [{ month, n, notes, entries }] }]，新的在前；日誌頁只開最新的年與月，其餘摺起來，最後一行寫「2025 年 4 月以前沒有紀錄」；同一個月同一個 repo 的 commit 併成一條（`collapseCommits`），手寫的排在自動的前面
site.log.latest(3)   // 首頁用：手寫的優先（釘選的最前面），不夠再補 GitHub 項目
```

GitHub 項目屬於哪個主題，看它的作品的 `topics`；分類是作品的 `topics` 裡第一個在 `logCategories` 裡的。

#### 日誌的分類（`data/site.json` 的 `logCategories`）

```jsonc
"logCategories": ["ai", "games", "code", "platforms", "automation", "trading"]   // 主題代號，照這個順序畫成篩選鈕
```

| 代號 | 中文 | English |
|---|---|---|
| `ai` | AI研究 | AI research |
| `games` | 遊戲開發 | Game dev |
| `code` | 程式與工具 | Code & tools |
| `platforms` | 架構平台SDK | Platforms & SDKs |
| `automation` | 自動化 | Automation |

- 分類**就是主題**：名稱用 `topics` 裡那個主題的 `label`，所以兩邊是同一組字，改名只要改主題。每個代號都要在 `topics` 裡、不能重複（`node tools/check-site.mjs` 會檢查）。
- 一條日誌只有一個分類（`category`），但可以有好幾個 `topics`。
- 分類跟主題一樣是 `show: "auto"`：沒有真的內容時，主題頁與首頁的主題磁貼不會出現；日誌頁的篩選鈕一律五個都在（沒有內容的寫 0）。

```js
site.logCategories   // [{ id, label, n }]：照 logCategories 的順序；n 是這個分類有幾條（範例也算）

import { pageWeeks, PAGE_SIZE } from '../../core/log.js';
pageWeeks(weeks, page, size = PAGE_SIZE)   // 把（篩選過的）site.log.weeks 分頁，一頁最多 size 條（預設 12）
                     // → { page, pages, total, weeks: [{ ...week, entries（這一頁的）, continued }] }
                     // 一週跨兩頁時後面那頁 continued 是 true、不重複每週一句；page 超出範圍會拉回最近的一頁
```

網站的日誌頁把頁數與分類放在網址（`log.html?cat=games&page=2`），換頁會多一筆瀏覽紀錄，上一頁／下一頁可以來回；舊的 `?topic=<id>` 連結照樣能用。

### 其他選填欄位（`data/site.json`）

| 欄位 | 格式 | 用在 |
|---|---|---|
| `identity` | `{ "text": { "zh", "en" }, "draft": true }` | 首頁的主線一句；`draft` 時標「草稿」 |
| `capabilities` | `[{ "id", "label": { "zh", "en" }, "text": { "zh", "en" } 或 null, "placeholder": true }]`，選填欄位見下面「關於頁：能力卡與雷達圖」 | 關於頁的能力卡；`placeholder` 或沒有 `text` 時畫成待補 |
| `radar` | 見下面「關於頁：能力卡與雷達圖」 | 關於頁的雷達圖 |
| `play` | `[{ "id", "label", "text", "url": null, "placeholder": true, "icon": "drone" }]` | 遊戲總覽（`games/`）的每一格：名稱、介紹、操作、標題卡；`url` 是 null 或 `placeholder` 時不算一個遊戲；`icon` 是 `layout/play-art.js` 畫的小圖（總覽卡片的徽章、介紹頁的圖；不認得的畫成一般方塊）。作品頁不讀這一欄：遊戲在作品頁就是分類 `play` 的作品卡 |
| `contact` | `{ "email": "…" 或 null, "links": [{ "label": { "zh", "en" }, "url": "https://…" 或 null }] }` | 聯絡方式。網站的關於頁「找到我」只畫有真的網址的（`https://`、`mailto:`）；`url` 是 null 或空的就當成留著的空位，畫面上什麼都不出現（不寫「待補」） |

studio 的「主題」分頁可以改 `topics` 和作品的主題；文章與日誌目前直接改 JSON 和 `.md`，再跑 `node tools/check-site.mjs`。

### 關於頁：能力卡與雷達圖

口吻是自我介紹，不是自我推銷：每張卡寫「信念（`text`）→ 做法（`how`）→ 例子（`examples`）」，不用浮誇形容詞。
**只寫 repo 裡找得到的事實**；職稱、年份、人數、作品這類還沒有的，寫進 `todo`，畫面標「待補」。網站的關於頁（`journey.html`）會畫這些欄位，其他版型照舊只讀 `label`、`text`。
關於頁的畫法（2026-12-08 改版，照「少字、點開看細節」）：開頭卡只留一句定位和 `intro`；「我怎麼做事」那區先一張卡放 `about` 那三句，底下每張能力卡只先顯示信念（`text`）和詳情說明連結，
做法（`how`）、例子（`examples`）、技術（`skills`）、待補都收在「做法與例子」裡點開（`<details>`）。語言與工具（`rows`）先畫成一排排標籤（語言／框架／工具各一排，每個帶用到的件數），
完整表格（熟悉程度、用在哪些作品）收在「看用在哪些作品」裡。

```jsonc
"capabilities": [
  { "id": "ai-agents",                              // 小寫英文、數字和 -，不能重複
    "label": { "zh": "AI agents", "en": "AI agents" },
    "text": { "zh": "…", "en": "…" },               // 信念：一兩句「我習慣／我喜歡…」
    "how": [{ "zh": "…", "en": "…" }],              // 做法：一條一件事
    "examples": [{ "text": { "zh": "…", "en": "…" }, "projects": ["synox"] }],   // 例子；projects 要是作品代號，畫面連到作品頁
    "skills": [                                     // 技術小標籤（選填）
      { "id": "mcp", "label": { "zh": "MCP", "en": "MCP" },
        "status": "known",                          // "known"：作品裡找得到證據（projects 寫是哪幾件）｜"learning"：學習中，畫成另一個顏色＋虛線，有圖例
        "projects": ["synox"] }],
    "todo": [{ "zh": "職稱、年份、人數待補。", "en": "…" }],   // 還沒有的事實，畫成待補
    "deep": ["synox"],                              // 「看專案詳情說明」連結（project.html?id=<slug>#deep）
    "rows": [                                       // 有 rows 的卡畫成一張大表格（語言與工具），放在雷達圖後面
      { "name": "Python", "kind": "language",       // kind："language" | "framework" | "tool"
        "level": null,                              // null＝待補；或 "fluent"（熟練）| "working"（常用）| "basic"（用過）| "learning"（學習中）
        "projects": ["synox"],                      // 用在哪些作品
        "note": { "zh": "…", "en": "…" } }],        // 選填
    "url": null,
    "placeholder": false }                          // true：整張卡還在寫，畫成虛線待補
],
"radar": {                                          // 一張雷達圖，最多疊 3 層
  "max": 5,                                         // 每個軸的最大值
  "draft": true,                                    // true：標題旁標「初稿」，並把 note 顯示出來；擁有者確認數字後改成 false
  "note": { "zh": "依專案與紀錄推估的初稿，持續更新", "en": "Draft estimated from projects and records" },   // draft 是 true 時必填
  "asOf": "2026-12-07",                            // 選填：依據是數哪一天的資料（例如 activity.json 的 generated），畫面上寫「資料截至 …」
  "axes": [                                         // 3 到 10 個軸（網站用 6 到 8 個，手機上才排得下）
    { "id": "architecture",
      "label": { "zh": "系統架構與平台 SDK", "en": "…" },   // 完整名稱：說明面板和表格用
      "short": { "zh": "架構與 SDK", "en": "Architecture" } }],   // 選填：圖上的短名稱，沒寫就用 label
  "layers": [                                       // 依序是第 1、2、3 層，顏色、線型、點的形狀跟著順序（實線圓點、虛線方塊、點線菱形）
    { "id": "ability", "label": { "zh": "能力", "en": "Ability" },
      "hint": { "zh": "做得多好：…", "en": "…" },    // 選填：這層怎麼估，顯示在「看全部的數字與依據」裡
      "inferred": false,                            // true：這層是推測，名稱後面自動加「（推測）」
      "scores": {                                   // 每個軸都要有
        "architecture": {
          "value": 4,                               // 0 到 max
          "basis": { "zh": "…", "en": "…" },        // 依據：一句話，指出是哪些作品、數字或紀錄（必填，不寫就擋）
          "projects": ["synox", "synox-libs"] } } } // 選填：依據的作品代號，畫面連到作品頁
  ]
}
```

- 標籤要改狀態，只改那一個 `status`；熟悉程度只改那一列的 `level`。
- 雷達圖改分數：改那一格的 `value`，**同時改 `basis`**，讓依據跟分數對得上。依據只寫 repo 裡找得到的事：作品代號、詳情說明的成果數字、
  `data/activity.json` 的天數、卡片上寫的話；推測就放在 `inferred: true` 的那層，或在句子裡寫明。依據裡引用的幾個數字
  （詳情說明有幾篇寫了規範、AI 卡標籤數、「好玩的」件數）由 `tests/about-content.test.mjs` 對照資料，資料變了測試會提醒改句子。
  `data/activity.json` 每天由排程更新，所以活動天數是 `asOf` 那天的快照：只有 activity.json 的 `generated` 等於 `asOf` 時才對照（不同天就略過並說明）；
  重新數天數時一起改 `asOf`。
- 擁有者看過、確認數字後，把 `draft` 改成 `false`（`note` 可以留著或拿掉），「初稿」標記和說明就不再顯示。
- 三層的顏色寫在 `layout/about.css` 的 `--radar-1..3`，每個主題都一樣、日夜各一組，用 dataviz 的配色檢查器驗過（任兩層色盲可分、對每個主題的方塊底色 ≥ 3:1）；
  要換顏色請重跑檢查。文字一律用主題的字色，不用圖層色。
- 網站的畫法：軸名稱是按鈕（指向、點、Tab、方向鍵），旁邊的面板顯示三層的分數、依據和作品連結；圖例按鈕可以隱藏或顯示一層；
  圖下面的表格有全部的數字與依據（給讀螢幕的人與列印）。
- `node tools/check-site.mjs` 會檢查：中英文都有、作品代號對得上、狀態與程度只用上面的值、雷達圖最多 3 層、每層每個軸都有 0 到 max 的值和依據、
  `draft` 時有 `note`；舊格式（`charts` 與 `values`）會被擋下並提示改成 `layers`。

### 作品的詳情說明頁（`data/lab-projects.json` 的 `deep`）

前台的卡片給所有人看：一句話、標籤、打開。`deep` 是給資深工程師看的那一層（網站的 `project.html?id=<slug>` 會畫），
寫法是「信念或決策 → 機制 → 可驗證的例子」，不寫形容詞；每個欄位都可以不寫，缺的畫面寫「待補」，不要自己編。
數字一定帶脈絡；量過才寫，沒量過就在 `label` 說明是怎麼來的。私有的東西只寫名字（`url: null`），不揭露程式與客戶。

```jsonc
"deep": {
  "role": { "zh": "…", "en": "…" },                 // built／led 分開寫：自己做了什麼、帶了什麼；AI 協作實作要寫明
  "problem": { "zh": "…", "en": "…" },              // 原本的痛點、為什麼既有做法不夠（2–4 句）
  "constraints": [{ "zh": "…", "en": "…" }],        // 硬限制：硬體、延遲、預算、既有系統、時程；哪些是自己選的
  "pipeline": "a → b → c",                          // 一行架構，不翻譯
  "architecture": [{ "zh": "…", "en": "…" }],       // 每個邊界為何這樣切，一條一件事
  "hardest": { "zh": "…", "en": "…" },              // 最難的一件事、試過什麼失敗、最後怎麼解
  "decisions": [{ "topic": { "zh", "en" }, "choice": { "zh", "en" }, "why": { "zh", "en" }, "cost": { "zh", "en" } 或 null }],  // ADR 式
  "results": [{ "value": "25 → 1", "label": { "zh", "en" }, "note": { "zh", "en" } 或 null }],  // 數字＋脈絡；note 寫出處或但書
  "conventions": [{ "zh": "…", "en": "…" }],        // 替團隊定下的規範、工具、流程
  "change": { "zh": "…", "en": "…" },               // 現在回頭會改什麼
  "evidence": [{ "label": { "zh", "en" }, "url": "https://…" 或 null }]  // 可查的連結；私有的 url 是 null
}
```

- 不認得的欄位會被 `node tools/check-site.mjs` 擋下（通常是打錯字）。`evidence` 的相對路徑要找得到檔案。
- studio 存檔會原樣保留這個欄位。
- 版型只讀 `project.deep`，缺哪一欄就畫 `site.t('todo')`。

### 作品頁的兩種心情（網站的 `gallery.html`）

沒有搜尋、分類、標籤、主題篩選時，作品頁分成兩組；一有篩選就回到一般的格子（照原本的排序）。整頁怎麼排見下面「作品頁的排列」。

| 組 | 放什麼 | 卡片上 |
|---|---|---|
| 別人卡住的問題 | `focus: true` 的作品 | 寬卡：狀態、定位（`positioning`，沒寫就用分類）、名稱、簡介兩行、「難在哪」（`deep.hardest` 的第一句，原文不改，最多顯示兩行；沒有就用 `deep.problem` 的第一句，都沒有就不畫）、一顆主要按鈕與「詳情說明 →」。兩張一排（合集也是）；落單的最後一張佔滿一排 |
| 想做就做 | 其他所有作品（小工具、吉他、遊戲、實驗） | 小卡：狀態、分類、名稱、簡介兩行；合集是寬卡，多「N 個工具」與前五個成員的標誌。`blurb`、定位、標籤、版本與日期在預覽卡 |

- 「狀態」只用現有資料，二到四個字：已封存（`project.live.archived`）、可以玩（`type: game`）、有發布（`project.live.release`，合集不算）、外部、本站。
  不會編出別的狀態。`techTags` 還在 `core/gallery.js`，卡片目前不用。
- 開頭那一句預設寫在版型裡（草稿）；擁有者要改，在 `data/site.json` 的 `ui` 加 `"worksIntro": { "zh": "…", "en": "…" }` 就會用那一句。

作品可以多一個選填的 `blurb`（一句閒聊，例如為什麼做）：

```jsonc
"blurb": { "zh": "…", "en": "…" }   // 不寫或 null 都可以；寫了就中英文都要有、只能一行（中文 40 字、英文 90 字內）
```

- `node tools/check-site.mjs` 和 studio 存檔時會檢查；studio 的作品表單有「一句閒聊」。沒有就空著，不要為了填滿而編。
- 純邏輯在 `core/gallery.js`：`query(projects, state, lang)`、`unfiltered(state)`、`moods(items, { interleaved })`、`interleave(items)`、`pack(items, cols, { span, play })`、`firstSentence(text)`、`techTags(project, n)`。

### 作品頁的排列（2026-12-07 檢討後定）

原則：**一件作品在這一頁只出現一次**，同一個數字、同一個連結也只放一個地方。從上到下：

1. **開頭一張卡**：頁名、一句話，右邊是搜尋框（手機在下面）。搜尋看標題、簡介、一句閒聊、標籤，合集還看成員的名稱與標籤（搜「Git Helper」找得到工具動物園）。
2. **篩選**：一排「類別」鈕（每顆帶件數，選中的反白），最後一顆是「更多篩選」，按了才展開「主題」那排和「標籤」「排序」兩個選單
   （裡面有條件開著時自動展開，鈕上寫開了幾個）。每顆鈕上的數字就是按下去會看到的件數
   （類別的數字跟著搜尋、標籤、主題；主題的數字跟著搜尋、標籤、類別；`query()` 的 `counts`、`topics`），按下去會是 0 的鈕變淡、不能按，不是藏起來。
   以前另有一張「各分類件數」的卡，數字跟這排一樣，已拿掉。
3. **件數**一行；有篩選時旁邊才出現「清除條件」。右邊一句「停在卡片上可以多看一點」，觸控裝置不顯示。
4. **作品卡**：沒篩選時是兩種心情，有篩選時是一般格子。每張卡是一整塊圖：有 `cover` 用真的截圖當背景，沒有就用標誌生成封面；
   上面只放標誌、狀態、類別、名稱、一句簡介；中文卡的類別那行接著括號裡的真名（「小工具 · KaraStrum」，`hiddenName`，2026-12-09），搜尋命中真名時卡上看得到（樣子與規則見 `docs/design/showcase-card-template.md`「作品卡」）。卡片本體是 `layout/chapters.js` 的
   `workCard`／`workCardWide`，首頁精選、主題頁用的是同一張（2026-12-08 統一）。
5. 頁尾。

- **遊戲不另開一區**：以前頁尾還有一塊「小遊戲區」，把分類 `play` 的作品用大卡再列一次，已拿掉。遊戲就是 `play` 的作品卡；
  要看每個遊戲的玩法、操作、最佳紀錄去遊戲總覽 `games/`，連結只有兩處：按了「好玩的」之後格子上面的一行，和「想做就做」標題旁邊。
  舊網址 `gallery.html#play` 會轉到 `gallery.html?category=play`。
- **連結放哪裡**：整張卡點下去是作品的主要去處（`linkAttrs`：網站裡的作品在檢視窗打開、外部 repo 開新分頁、遊戲開始玩或先到介紹頁、合集到自己的作品頁），
  卡片右上的狀態膠囊（可以玩／有發布／本站／外部／已封存）只寫資料裡有的事。其餘連結都在預覽卡（滑鼠在卡片上停 0.35 秒才出現、移開 0.12 秒後收起，鍵盤聚焦立刻出現；手機點一下從下面滑出來）：原始碼、詳情說明（作品頁 `project.html?id=…#deep`）、
  遊戲的「怎麼玩」（遊戲總覽的介紹頁；只有點下去直接開始玩的遊戲才需要）。下載連結在合集的作品頁。預覽卡最下面一行是版本、最後更新月份、加入日期。「別人卡住的問題」是寬卡，沒有預覽卡：整張卡點下去是主要去處，面板裡另有「詳情說明 →」。
- 篩選全部記在網址（`?category=&topic=&tag=&q=&sort=`），所以每一種看法都能直接分享；`topic` 不是公開主題時當成沒有。
- 加新作品不用改這一頁：加資料就會出現在對的分類、主題和數字裡；有截圖就寫 `cover`。
- **格子不留空格**（2026-12-08）：「想做就做」為了讓卡片不跑到標題上面，格子是一排一排照順序放（`grid-auto-flow: row`），
  寬卡（合集）剛好排到一排只剩一格時會換排，留下一個洞。所以畫完卡片後照現在的欄數重排一次（`pack(items, cols, { span, play })`）：
  寬卡塞不進時，先把後面第一張塞得進的窄卡拉上來補（優先挑不會讓兩個小遊戲並排的），寬卡放下一排；沒排滿的最後一排把多的欄平均分給那排的卡片撐滿
  （撐寬的卡加 `stretch`，樣子跟寬卡一樣）。欄數是 4／2／2（手機也是兩欄，寬卡佔一整排）；視窗跨過 900px、600px 時再排一次。有篩選時的一般格子也一樣。

### 預設排序「最新」：小遊戲穿插在作品之間（2026-12-07 定）

很多小遊戲是同一天做的；照日期排會全部擠在最上面，看起來很趕。所以小遊戲（分類 `play`）**不參加日期排序，也不寫日期**：

1. 自己的作品（不是 `play` 的）照真的 `added` 由新到舊；沒有日期的排在後面，照名稱。
2. 小遊戲照它們在 `data/lab-projects.json` 裡的順序，**每 2 件作品後面插 1 個**（`PLAY_EVERY = 2`）。清單一定從作品開始。
3. 小遊戲多到排不下時，間隔才縮成 1，而且盡量晚縮：作品還沒排完以前，兩個小遊戲不會連在一起；比作品還多出來的小遊戲才一起放在最後。

例（R＝作品，P＝小遊戲）：`R1…R6 + P1 P2` → `R1 R2 P1 R3 R4 P2 R5 R6`；`R1…R5 + P1…P4` → `R1 R2 P1 R3 P2 R4 P3 R5 P4`。

- 「想做就做」那一組拿掉 focus 的作品後再穿插一次（`moods(items, { interleaved: true })`），一般格子與主題篩選也一樣。
- 使用者自己選「名稱」排序時就是單純的名稱順序，不穿插。
- 小遊戲的卡片、預覽卡、作品頁都不顯示日期；真的日期只寫在遊戲資料夾的 `README.md`（`Made: YYYY-MM-DD`）。`check-site` 會擋寫了 `added` 的小遊戲。

## 專欄（`column.html`＋`data/columns.json`）

導覽「專欄」（`site.json` 的 `pages` 裡 `id: "column"`、`needs: "column"`，名稱照 `label` 改）放**系列**：一組照時間讀的深入文章。單集就是 `data/posts.json` 的一般文章（通常是 `kind: "research"`，可以有 `adr`；`article`、`note` 也可以），不另開內容系統。**專欄＝某個專案的詳細解說**（2026-12-12 起）：教學、反思類的系列寫 `place: "writing"`，單集改在寫作頁以系列呈現、算成「文章」，專欄頁不列（`core/columns.js` 的 `isColumnSeries`、`core/posts.js` 的 `isColumnPost`／`isWritingPost`）。專欄頁上面是「全部系列」的卡片（照 `columns.json` 的順序，每張有篇數、狀態、「已讀 X／Y」）；預設不展開任何系列，點一張卡才在下面展開那個系列的單集，可以同時開好幾個，再點一次收起。展開的系列記在網址 `column.html?expand=a,b`（重整、分享都一樣，還是目錄）；`#<id>` 錨點也會打開那個系列。**專注模式**（2026-12-14 起）：連結帶 `?open=a,b`（文章頁的系列列、專案頁的系列卡都用 `seriesHref`，履歷等外部連結也是）就只畫那幾個系列、全部展開，上面一個「← 全部系列」回目錄（保留 lang、theme），不出現頁首介紹和系列卡片；`open=` 裡沒有一個是這位讀者看得到的系列（打錯、訪客看不到未審的）就退回目錄，多一行「找不到或還沒公開」。哪一種畫面只在載入時決定（`columnView`），目錄裡點開系列只寫 `expand=`、不寫 `open=`，所以重整不會突然變成專注模式。讀過的單集標「✓ 已讀」，跟寫作頁卡片用同一份紀錄（`layout/chapters.js` 的 `readVisited`，文章頁 `markVisited` 記）。

```jsonc
{ "series": [
  { "id": "ai-harness",                          // 小寫英文、數字和 -；也是錨點 column.html#ai-harness
    "title": { "zh": "…", "en": "…" },           // 中英都要
    "dek":   { "zh": "…", "en": "…" },           // 副標，可以是 null
    "intro": { "zh": "…", "en": "…" },           // 一段介紹，可以是 null
    "status": "ongoing",                         // ongoing（連載中）| done（完結）
    "place": "column",                           // 選填：column（預設）＝專欄頁；writing＝教學、反思類，單集放寫作頁以系列呈現、算成文章（core/columns.js isColumnSeries）
    "reviewed": false,                           // 選填：false＝還沒審，一般訪客看不到整個系列（developer 看得到、標「未審」）；不寫就是已審——注意跟文章相反，文章要寫 reviewed: true 才公開
    "episodes": ["col-ai-1-sdk", "col-ai-2-login"] }   // 文章代號，照順序
] }
```

- 每一集的文章要寫 `"series": { "id": "<系列代號>" }`；`order` 可省略（集數＝在 `episodes` 的位置，從 1 算；載入時由 `core/posts.js` 的 `episodeOrder`／`withSeriesOrder` 補上，`core/columns.js` 也轉出這兩個名字），寫了就必須等於那個位置——插一集只要改 `episodes`，有寫 `order` 的舊文章要一起改或把 `order` 拿掉。反過來，`series.id` 是某個系列的文章一定要列在它的 `episodes`。一篇只能在一個系列。`check-site` 都會擋（`validateColumns`；規則在 `tools/content/posts.mjs`——`tools/content.mjs` 2026-12-14 起只轉出，規則按職責分在 `tools/content/*.mjs`，對外名字與 import 路徑不變）。`series` 只用在專欄：指到 `columns.json` 沒有的系列也擋（主題的學習路線是 `site.json` 的 `topics[].path`，不用 `series`）。
- 寫一集／開新系列的步驟：`docs/column-authoring.md`。
- 規劃中的單集在專欄頁淡色、不能點；寫好正文把 `status` 改成 `published`、填 `date`、`langs` 就會變成連結。
- 文章頁：屬於某個系列的文章，標題卡最上面一行是系列橫幅（「系列」、系列名連回系列頁、「第 N 篇，共 M 篇」；只有一篇的系列寫「目前只有這一篇」，有規劃中的會註明幾篇），正文後面是上一篇／下一篇（最後一篇的「下一篇」位置改成「看全部 M 篇」），導覽亮「專欄」。`episodeOf` 多回傳 `planned`（系列裡規劃中的篇數）。
- 專欄系列的單集**不在寫作頁**（2026-12-11 起，`core/posts.js` 的 `isWritingPost`）；只有 `place: "writing"` 的系列單集在寫作頁、以系列呈現。
- 審核：單集跟著 `postsFor`（visitor 只看得到 `reviewed: true` 而且不是 sample 的文章；沒寫 `reviewed` 的單集 visitor 看不到）；系列標 `reviewed: false`、或過濾後一集公開的都沒有，visitor 整個系列不顯示，developer 顯示並加「未審」徽章。兩層的預設相反——文章沒寫＝未審（`core/posts.js` 的 `isPublicPost`）、系列沒寫＝已審（`core/columns.js` 的 `isPublicSeries`）；兩個預設值只寫在 `core/posts.js` 的 `REVIEWED_DEFAULT`（`isReviewed(raw, 'post'|'series')` 是唯一判定處，不是布林的 `reviewed` 一律當沒寫），要改預設只改那裡並同步 `tests/review.test.mjs`。專欄頁的系列數、篇數、已刊出、已讀進度都用過濾後的清單算；developer 另外看到「開發者：全部 N／公開 M」。
- core：`core/columns.js` 的 `buildColumns(raw, site.posts)` → `[{ id, title, dek, intro, status, reviewed, episodes: [post…] }]`、`columnsFor(columns, viewer)`、`isPublicSeries(series)`、`isColumnSeries(series)`（`place` 不是 writing）、`seriesHref(series)`、`epLabel(n)`、`readOpen(search)`／`withOpen(search, ids)`（專注模式的 `?open=`）、`readIds(search, key)`／`withIds(search, key, ids)`、`withExpand(search, ids)`（目錄的 `?expand=`，同時拿掉 `open`）、`allSeriesHref(search)`（回目錄的連結）、`columnView(search, hash, ids, pendingIds = [])` → `{ mode: 'focus'|'menu'|'pending', open, scrollTo, missing }`（`pending` 多一個 `pending: [代號…]`；見下一條）、`pendingSeriesIds(raw, posts, viewer)`、`readProgress(series, visited)`、`episodeOf(columns, post)` → `{ series, n, total, prev, next }`、`loadColumns(site)`（讀檔並依 `site.viewer` 過濾，失敗就是空的）。
- **審核中的提示**（2026-12-15）：作者在履歷與文章裡常連到還沒審的文章或系列，訪客點進去不再看到「沒有這篇文章」，而是一張「作者還在趕工審核中」的卡片（`layout/pending.js`：一隻戴安全帽的小貓坐在書桌前審稿，inline SVG、跟著八種主題與日夜換色、動畫只在沒要求減少動態時才跑）。判斷在 core、是純函式：
  - 文章頁：`site.postAccess(key)`（`core/posts.js` 的 `postAccess(posts, key, viewer)`，`posts` 是**過濾前**整份、只留在 `core/site.js` 裡不掛上去）→ `{ status: 'open'|'pending'|'missing', place }`。`open`＝這個身分看得到（公開，或 developer），照舊畫整篇；`pending`＝存在但 visitor 看不到，而且不是範例、不是規劃中（`isPendingPost`：`reviewed` 不是 true），`place` 是 `'column'`（專欄系列的單集）或 `'writing'`，只給「回到專欄／回到寫作」的按鈕用；`missing`＝沒有這個 key、或是範例／規劃中的 → 照舊「沒有這篇文章」。代號與 7 碼 hash 都認。developer 永遠不是 `pending`。
  - 專欄頁：`site.pendingSeries`（`pendingSeriesIds(raw, posts, viewer)`）是「存在、只是 visitor 還看不到」的**專欄**系列代號（`place: writing` 的不算；系列標 `reviewed: false`、或沒有任何公開集數，而且至少有一集是真文章，不是範例、不是規劃中）。`columnView(search, hash, ids, site.pendingSeries)`：沒有可以專注的系列、但 `?open=`（或 `#錨點`）指到其中一個 → `mode: 'pending'`；有可看的就照舊 focus（審核中的那個安靜地略過）；真的找不到 → 照舊退回目錄加「找不到」那行。沒給第四個參數＝跟以前完全一樣。
  - **隱私邊界**：答案只有狀態與 `place`／代號，**不帶標題、摘要、系列名、集數**；`layout/pending.js` 只收 `what: 'post'|'series'` 與回去的連結，拿不到文章或系列物件（`tests/pending.test.mjs` 鎖住）。頁面 `<title>` 與 meta description 也只用提示文案。`data/posts.json` 本來就是公開的靜態檔，這個提示的目標是友善、不誤導，不是保護內容。
  - 文案在 `layout/chapters/copy.js` 的 `pending*`（中英）；樣式在 `layout/column.css` 的 `.pending`／`.pending-art`。

## 遊戲與遊戲總覽（`games/index.html`）

- **遊戲總覽** `games/index.html`：從資料列出每一個遊戲和可以玩的筆記／模擬（`data/site.json` 的 `play` 接上 `data/lab-projects.json` 裡分類 `play` 的作品，`core/games.js` 的 `gamesOf`），
  每張卡片有遊戲畫面截圖（作品的 `cover`，還沒有截圖時用畫出來的預覽圖）、一句簡介、開始玩與介紹連結；用網站的版面和主題（`layout/games.js`、`layout/games.css`）。頁面在下一層資料夾，用 `<base href="../">`，所以裡面的相對網址都從網站根目錄算。
- **介紹頁** `games/?game=<代號>`：標題、預覽圖、簡介、怎麼玩、「開始玩」。遊戲自己有標題卡（有標題、操作、開始鈕）的，在 `play` 那一格寫 `"titleCard": true`，從作品頁和總覽按下去就直接開遊戲（標題卡就是介紹）；其他遊戲先到介紹頁。這條規則在 `core/games.js` 的 `playTarget`，`linkAttrs` 照它走，所以網站每個地方連到遊戲都一樣。
- **外部遊戲**（放在別的網站，例如遊戲平台）：作品清單和 `play` 的 `url` 寫完整的 `https://` 網址（只接受 https）。一律先到介紹頁；按「開始玩」會先跳出確認視窗「你即將前往外部網站：<網域>。要繼續嗎？」，按「繼續前往」才在新分頁打開（`noopener,noreferrer`），Esc 或「留在這裡」取消。外部遊戲沒有資料夾和 README。
- **每個遊戲裡的小選單** `games/shared/promo.js`：沒有外部程式庫、不用 innerHTML、不連網。角落一顆圓鈕（放在遊戲自己的按鈕旁邊，位置用 script 的 `data-corner="tl|tr|bl|br"`、`data-x`、`data-y` 調），打開只有一個「更多小遊戲」連結，到遊戲總覽 `games/`（刻意不連到首頁／履歷頁；遊戲裡其他「回到網站」連結也都到總覽）；
  遊戲的暫停卡、結算卡加 `data-promo`，同一個連結會加在卡片最下面，卡片出現時角落的鈕會藏起來。打開選單時送一個 blur 事件，失去焦點就會暫停的遊戲會自己暫停。選單裡的按鍵、滑鼠、觸控不會傳到遊戲。
  在網站上（或本機預覽）連結是網站裡的相對網址、開在最上層視窗；放到別的網站（例如遊戲平台）時自動改成 `https://chouyangen.github.io/games/`、開新分頁。
  其他共用層可以用 `addMenuItem({ label, onSelect })` 在這個選單加一顆按鈕（計分板加了「計分板」）。
- **「用瀏覽器開」提醒** `games/shared/inapp.js`（每個遊戲和 playground 透過 promo.js 載入；遊戲總覽 `games/index.html` 自己載）：在 LINE、Messenger、Facebook、Instagram、Threads、Telegram、微信、KakaoTalk、TikTok
  和沒具名的 Android WebView 裡打開時，上方出現一張卡：拖搖桿可能把整個頁面拉下來甚至關掉，請改用瀏覽器。電腦和一般瀏覽器（Safari、Chrome、Samsung、Firefox）不會出現；按「知道了」記在 `games.inapp.dismissed`，30 天內不再出現。
  出口依 App 不同：LINE 加 `?openExternalBrowser=1`（LINE 自己開預設瀏覽器）、KakaoTalk 用 `kakaotalk://web/openExternal`、其他 Android 用 `intent://…;package=com.android.chrome` 開 Chrome、
  其他 iOS 試 `x-safari-https://`（App 可能擋，所以同時列出「⋯ → 在瀏覽器開啟」），一律有「複製連結」。偵測只看 user agent 加 Telegram 的 `window.TelegramWebviewProxy`；
  已知限制：iOS 的 Telegram 預設用 Safari 的視窗開（就是 Safari，不需要提醒也偵測不到）；假裝成一般瀏覽器的 App 認不出來。遊戲在總覽的小視窗裡時交給總覽那層顯示，不會出現兩張。
  判斷都是純函式，`tests/inapp.test.mjs` 用各 App 的 UA 格式測。

### 計分板（`games/shared/scores.js`、`games/shared/scoreboard.js`）

有分數的小遊戲（現在是天空跳躍、小小開車、小紙船、點心小火車、接住小星星、芽芽小隊、城堡大作戰、蛋蛋小廚房、逃出蟻穴、城堡王國）都有一個**存在這台裝置**的計分板，紀錄永遠先存在這裡。
線上排行榜的程式已經寫好（下面「線上榜」），但**預設關著**：`games/shared/leaderboard-config.js` 沒填之前不連網、不載任何外部程式，跟以前一樣只有這台裝置。結算卡另有「分享成績」（下面「分享」）。

- **存什麼**：每個遊戲一個 localStorage 鍵 `gamescores.v1.<代號>`：「歷來」前 10 名、「今日」前 10 名、最近 5 局（`{ v: 1, u: 單位, all: [...], day: { key: 'YYYY-MM-DD', list: [...] }, recent: [...] }`），每筆是分數、時間戳、UTC 日期，可選的用時（同分比快）、連擊、是不是每日關卡、玩家名字 `n`。`all[0]` 就是個人最佳。
  沒有「本週」榜：只有「今日」（UTC）和「歷來」。`recent` 是後來加的，舊的紀錄沒有它，`recentOf()` 就從前 10 名裡有日期的那幾筆補。
  分數 0 不算一局。存的內容壞掉（不是 JSON、欄位怪、太大）一筆一筆丟掉，整個讀不懂就當成空的；瀏覽器不讓存時照樣顯示這局的名次，卡片上寫「這局沒有存下來」。
- **日期以 UTC 計**：「今日」和每日關卡都用 UTC 的日期，所以台灣是早上 8 點換日；同一天全世界拿到同一關。
- **每日關卡**：`dailySeed(代號, 日期)` 用代號＋UTC 日期算出同一個數字，`mulberry32(seed)` 是跟 `Math.random` 一樣用法的固定亂數。只有關卡亂數能便宜地換掉、又不會弄出 bug 的遊戲才有：
  點心小火車（野餐墊上的擺設與點心出現的位置）、接住小星星（哪種星星、從哪裡、什麼時候掉，金星星的時間；星星落下後怎麼躲、怎麼打瞌睡照舊隨機），還有天空跳躍的天空巡邏、城堡大作戰、蛋蛋小廚房、小小開車的公路挑戰（世界種子與開局三個任務；車庫的油箱與工具箱照樣有效）。其他的只記分數。
  點心出現的位置還會避開車頭，所以玩法不同時後面的點心會不一樣；星星的間隔也會跟著螢幕寬度變：「同一關」是同一張地圖、同一串出場順序，不是一模一樣的一局。
- **畫面**：結算卡上加一行「今日第 n 名 · 歷來第 m 名」和「計分板」鈕（在「更多小遊戲」上面），有每日關卡的遊戲在標題卡和結算卡多一個「每日關卡」開關。角落的「⋯」選單也有「計分板」。
  計分板是一個 `<dialog>`：「今日／歷來」兩個分頁（方向鍵可切）、個人最佳、剛玩的那局標「這一局」、「目前只存在這台裝置 · 日期以 UTC 計」，和要按兩次的「清除我的紀錄」（連遊戲自己舊的最佳一起清掉）。Esc、×、點外面關掉，焦點回到原來的按鈕。裡面的按鍵與觸控不會傳到遊戲。
- **玩家名字**：計分板裡（或結算卡、小計分板上的「留下名字／改名字」）可以打一個名字，存在 `gamescores.name`，之後每一局都記上（`record({ ..., name })`）。
  `cleanName` 會拿掉控制字元、零寬與雙向覆寫字元、合併空白，最多 20 個字；畫面一律用 `textContent`。每一局記的是當時的名字，所以同一台電腦兩個人玩會各自留名。
  已經有名字時，計分板會問要不要把「這台裝置上沒有名字的紀錄」也記上這個名字（`claimRuns`，已經有名字的不動）。**別人裝置上的紀錄看不到也改不了**：沒有後端。
- **遊戲旁邊的小計分板**（`.gs-mini`）：玩家、個人最佳、今日最佳、上一局，加「看全部」「留下名字」。寬螢幕放在角落（script 的 `data-board="tl|tr|bl|br"`，預設 `bl`；`data-board-x`、`data-board-y` 往內推，避開遊戲自己的按鈕）：
  接住小星星放左上（`tl`、往下 44，下面是小麻糬走的草地），芽芽小隊放右下、往上 72（左下是路線規劃，下面是會變長的隊員列），蛋蛋小廚房放左上、往右 300 往下 40（左邊整條是食譜），城堡王國放右上、往下 140（左上是目標卡、左下是小地圖、下面是指令面板；觸控裝置一律收成小膠囊，目標卡讓到它下面）。手機上一律收成左上角下方的「最佳 …」小膠囊（點一下展開），暫停卡、結算卡出現時讓開。收起／展開記在 `gamescores.mini`。
  `data-board-pill="<media query>"`：除了窄螢幕，這些情況也收成小膠囊（遊戲自己的按鈕需要那塊地方）。天空跳躍、小小開車、城堡大作戰、逃出蟻穴是 `(pointer: coarse)`（觸控的搖桿和方向鍵在左下），城堡再加 `(max-height: 480px)`，蛋蛋小廚房再加 `(max-width: 1000px), (max-height: 620px)`（食譜收起來的時候）。
- **遊戲總覽**的卡片顯示「你的最佳」（`readBest`，只讀；還沒玩過就不顯示）；介紹頁在說明旁邊多一塊「你在這台裝置的紀錄」：玩家、最佳、今日最佳、歷來前 3（`layout/games.js` 的 `boardTile`）。
  有好幾種模式的遊戲（天空跳躍）每個玩過的模式各一段，標上模式名稱（`GAMES` 那行的 `mode: { zh, en }`）；首頁的「你的遊戲紀錄」也一樣寫成「天空跳躍 · 天空巡邏」，連到同一個遊戲（`gameOf`）。
- **首頁「你的遊戲紀錄」**（`layout/play-activity.js`，放在「作品」那一段最後一格）：這個瀏覽器最近玩的 4 局（遊戲、名字、分數、多久以前）和每個遊戲的最佳（`activity()`），寫明「只存在這個瀏覽器」。
  還沒玩過時是一句邀請和「挑一個小遊戲」。在作品檢視窗裡玩完，瀏覽器會送 `storage` 事件，這一格自己更新。
- **遊戲裡怎麼接**（遊戲自己的程式先跑，所以一律經過全域、而且用 `?.`：計分板的檔案載不到時遊戲照常）：

```js
const round = window.GameScores?.round();        // 每一局開始時：{ daily, seed, random }；每日關卡開著時 random 是今天的固定亂數，否則是 Math.random
window.GameScores?.record({ score, time, combo, daily: round?.daily });   // 每一局結束時一次；時間賽的 score 是秒數
```

```html
<script type="module" src="../shared/scoreboard.js" data-game="<代號>" data-legacy="<舊的最佳鍵>"></script>   <!-- 放在 promo.js 後面 -->
```

  `data-lang="doc"`：遊戲自己有中英切換（跟著 `<html lang>`）；`data-legacy`：遊戲以前自己存的最佳（數字或 `{ s, t }`），第一次會搬進計分板。結算卡加 `data-scores`；有每日關卡的在標題卡放一個 `<div data-daily></div>`。
- **一個遊戲有好幾種模式**（像天空跳躍的「圈圈競速」和「天空巡邏」）：每個模式一個計分板。`GAMES` 多加一行 `'<代號>-<模式>': { …, of: '<代號>' }`（`of` 指回遊戲本身；遊戲本身那行就是第一個模式），遊戲在換模式時呼叫 `window.GameScores?.mode?.('<代號>-<模式>', '模式名稱')`，之後的 `round`／`record`／面板／小計分板都用那個模式的板子（標題後面加模式名稱）。這幾行都要寫 `mode: { zh, en }`，總覽和首頁才分得出是哪個模式。`modesOf(代號)` 列出一個遊戲的所有板子。
- **換了計分單位**（小小開車從最佳時間改成分數、芽芽小隊從種子改成分數）：`GAMES` 那行加 `was: '<舊單位>'`。存檔會記下單位 `u`；沒有 `u` 的舊存檔當成 `was` 的單位，單位跟現在不同的板子讀成空的（舊的時間不會被當成分數排名），下一局存檔時蓋掉。
- **分享**（`games/shared/share.js`）：計分板在每張結算卡（`data-scores`）放一顆黃色的「分享成績」（玩完一局才出現），各遊戲不用改。按下去是一個面板：
  canvas 畫的 1080×1350 成績卡（遊戲名中英、模式、分數、「新紀錄！」、今日／歷來名次並註明「這台裝置」、線上名次、玩家名字或線上暱稱、遊戲網址、UTC 日期），
  手機的「分享…」用 `navigator.share` 直接帶圖片（`canShare({ files })` 不行時只分享文字和連結），另有 LINE、X、Facebook、Threads、Telegram 的分享連結、「複製文字和連結」、「儲存圖片」。
  分享網址是遊戲公開頁加 `?ref=share`（`GAME_INFO` 的路徑；`tests/online-share.test.mjs` 檢查名稱和路徑跟 `data/lab-projects.json` 一致），不帶任何玩家資料；網站沒有統計工具，所以 `ref` 目前只是記號。
- **線上榜**（2026-12-16 寫好，預設關）：後端 `cloud/leaderboard/`（Cloudflare Worker：`leaderboard.js` 邏輯、`worker.js` 入口、`schema.sql`、`wrangler.toml.example`），
  網頁這側 `games/shared/online.js` 和設定 `games/shared/leaderboard-config.js`（`endpoint`、`turnstileSiteKey` 兩個公開值；`origins` 只允許 `https://chouyangen.github.io`）。架設步驟、Google 方案比較、作弊擋不住什麼：`docs/guides/cloud-leaderboard-setup.md`。
  - 開著時：頁面載入、`round()`、每次送出後各拿一張開局權杖（`POST /v1/start`，伺服器 HMAC 簽、不寫資料庫）；`record()` 先存本機，再跑 Turnstile（綁權杖的 nonce、action `score`）並 `POST /v1/score`；結算卡多一行「線上今日第 n 名 · 暱稱」，
    計分板多「線上」分頁（`GET /v1/top`，每台裝置只取最好一筆，快取 60 秒，只用 textContent），可以關掉「把我的分數送到線上榜」（`gamescores.online`）。
    裝置用隨機 id（`gamescores.device`），伺服器只存它的 HMAC，所以同一台裝置暱稱固定；暱稱是伺服器從 32 個形容詞 × 32 種動物挑的，玩家打的名字不會上傳。網路出錯只顯示「這局沒有送到線上榜」，Worker 關閉寫入時顯示「線上榜暫停收分數」。
  - 伺服器端檢查（依序，出錯一律拒收）：Origin、總開關（`WRITES_ENABLED` 與 D1 的 `flags`）、權杖簽章／遊戲／4 小時期限、每個遊戲的最短一局 `minSec`、分數上限 `cap`（或時間賽的範圍、不能比經過時間長）、
    封鎖名單、每日總量、同一來源限流（key 是 HMAC(每日鹽, IP)，不存 IP）、Turnstile siteverify（hostname、action、cdata）、nonce 一次性 INSERT。Cron 每天刪 30 天前的紀錄。
  - 加一個有分數的遊戲時，`cloud/leaderboard/leaderboard.js` 的 `GAMES` 也要加一行（`tests/leaderboard-worker.test.mjs` 會擋兩邊不一致），`share.js` 的 `GAME_INFO` 也要加。
- **要看到別人的紀錄（共用排行榜）就一定要有伺服器**：就是上面的線上榜（Cloudflare Workers + D1 + Turnstile，暱稱由伺服器產生）；擁有者照教學開好帳號才會有。
  若改成讓玩家自己打名字上榜，要再加：名字的長度與字元規則、髒話／冒名過濾、檢舉與刪除、限流與每日總量。現在都沒有做。
- 測試：`tests/scores.test.mjs`（每日種子固定、前 10 名排序、壞資料、大小上限、名字清理、最近幾局、補名字、跨遊戲的活動、多久以前、每個模式一個板子、換了單位的舊紀錄不讀、名字與單位一起存、每個有分數的遊戲都接好、沒有 innerHTML 和網路）。

### 即將推出的遊戲（`data/site.json` 的 `upcoming`）

還沒做好、不能玩的遊戲，先讓訪客知道它要來了。作品頁（作品磚後面；沒有篩選或篩「玩」時才出現）和遊戲總覽（`games/`，最後一排）各有一區「即將推出」，
一款一張鎖住的卡：名稱、一句話、類型、狀態。**預設不給看畫面**：封面是程式依 `id` 畫的圖樣加鎖頭（`core/games.js` 的 `lockSvg`，
跟著主題換色），不是截圖；不連到任何頁、不能玩。畫在 `layout/upcoming.js`、`layout/upcoming.css`。

```jsonc
"upcoming": [
  { "id": "ninja",                                   // 小寫英文、數字和 -；不能跟作品清單的代號重複
    "title": { "zh": "忍者與怪物", "en": "Ninja & Monster" },
    "pitch": { "zh": "一句話", "en": "One line" },     // 中英都要
    "genre": { "zh": "動作", "en": "Action" },        // 或 null
    "status": "in-development",                       // "in-development"（開發中）| "coming-soon"（即將推出）
    "target": null,                                   // 預計時間，例如 "2027"；只寫確定的，不確定就 null
    "reveal": false,                                  // true 才顯示 cover；一款一款自己決定
    "cover": null }                                   // 網站裡的圖（png/jpg/webp…），例如 assets/games/upcoming/ninja.webp
]
```

- 要公開封面：把圖放進網站，`cover` 寫路徑、`reveal` 改 `true`。只寫 `cover` 不改 `reveal` 照樣是鎖住的。
- 選填 `"coverTodo": true`：截圖還沒拍；卡片下面多一句「截圖待補」（作品頁上的那一區才畫）。
- **還在做的作品**（`data/site.json` 的 `upcomingWorks`，2026-12-07）：不是遊戲、已經做出來但還沒整理成作品的東西（以前放過 MuSheefacT 樂譜工作台，2026-12-09 整理好搬進作品清單，代號 `musheefact`（原本 `musheetfact`，2026-12-09 照 repo 改名成 MuSheefacT）；現在清單是空的 `[]`，空的時候整區不畫）。格式跟 `upcoming` 一模一樣（`genre` 寫種類，例如「音樂工具」），
  代號跟 `upcoming`、作品清單都不能重複。只在作品頁、沒有篩選時出現，標題「還在做的作品」、角標「內容待補」，在即將推出的遊戲前面；遊戲總覽不畫。整理好了就搬到作品清單、從這裡拿掉。
- 上架了：照「加一個遊戲」加進作品清單，再從 `upcoming` 拿掉（代號重複 `node tools/check-site.mjs` 會擋）。

### 加一個遊戲（照這個清單；`node tools/check-site.mjs` 會檢查 1–4）

1. **資料夾**：`games/<代號>/`（遊戲）或 `playground/<代號>/`（可以玩的筆記、模擬），裡面有 `index.html`。
2. **README.md**：在那個資料夾裡，寫玩法、操作，第二行寫 `Made: YYYY-MM-DD`（真的日期只放這裡）。
3. **作品清單**：`data/lab-projects.json` 加一筆，`category: "play"`、`url` 是資料夾（`games/<代號>/`，結尾有 `/`）、**不寫 `added`**；遊戲 `type: "game"`，筆記與模擬用 `hosted`（總覽會分成兩組）。新的一筆加在最後，它在作品頁的穿插順序就是這個位置。
4. **遊戲總覽的一格**：`data/site.json` 的 `play` 加一格，`id` 跟作品代號一樣、`url` 一樣，有中英 `label`、`text`、`controls`（一行操作提示）和 `icon`；遊戲自己的標題卡有寫操作和開始鈕，就加 `"titleCard": true`。
5. **預覽圖與截圖**：`icon` 要在 `layout/play-art.js` 有一張畫（`tests/robot-arm.test.mjs` 會檢查每個 icon 都畫了）。
   再拍一張真的遊戲畫面存成 `assets/games/<代號>.webp`（1280×800、跑真的遊戲拍，規則見 `docs/design/showcase-card-template.md`），在作品那一筆寫 `"cover": "assets/games/<代號>.webp"`：
   遊戲總覽的卡片和作品頁的卡片都用這一張（`tests/games.test.mjs` 會檢查檔案與 `cover` 對得上）。還沒拍就先不寫 `cover`，總覽會先用畫的那張。
6. **小選單**：在遊戲的 `</body>` 前加 `<script type="module" src="../shared/promo.js" data-corner="tr"></script>`（`playground/` 底下用 `../../games/shared/promo.js`），把角落放在不擋遊戲按鈕的地方；暫停卡與結算卡加 `data-promo`。`tests/games.test.mjs` 會檢查每個遊戲都有載入。
7. **計分板**（有分數的遊戲；筆記與模擬不要）：`games/shared/scores.js` 的 `GAMES` 加一行（`order` 高分好或低分好、`unit` 分數／時間／種子、`daily` 有沒有每日關卡；改了已上線遊戲的 `unit` 時加 `was`）；promo.js 後面加 `scoreboard.js` 的 script（`data-game`），結算卡加 `data-scores`，每局結束呼叫 `window.GameScores?.record(...)`。要每日關卡時，每局開始呼叫 `window.GameScores?.round()`，把關卡用到的 `Math.random` 換成它的 `random`（只換關卡，不換特效和聲音），標題卡放 `<div data-daily></div>`。細節在上面「計分板」；`tests/scores.test.mjs` 會檢查。
8. 跑 `node --test "tests/*.test.mjs"` 和 `node tools/check-site.mjs`，再開 `games/` 看一次。

外部遊戲只要 3、4、5（`url` 寫 `https://…`），沒有 1、2、6、7。

## 旅行地圖（`data/travel.json`）

網站的 `travel.html` 用（入口在頁尾「關於」欄的「旅行地圖」）。是擁有者自己的旅行地圖：想去的地方、去過的地方，各有故事和心得；不是給訪客玩的遊戲。

為什麼是獨立的檔、不寫進 `site.json`：跟文章、日誌一樣是一整組自己的內容，只有這一頁要；其他版型不會多抓，也不會跟 `site.json` 的其他修改互相打架。

```jsonc
{ "places": [
  { "id": "kyoto-2025",                        // 小寫英文、數字和 -，不能重複；也是網址 travel.html?place=<id>
    "country": "JP",                           // ISO 3166-1 兩個大寫字母（TW、JP、PT…）；國名由瀏覽器依語言自己翻
    "city": { "zh": "京都", "en": "Kyoto" },   // 選填；有城市就一定要有 lat、lon
    "lat": 35.0116, "lon": 135.7681,           // 選填：圖釘插在這；沒有就只把整個國家塗色，飛過去時對準國家中間
    "status": "wish",                          // "wish"（想去）| "visited"（去過）。去過之後只要改這一個值
    "title": { "zh": "…", "en": "…" },         // 兩個都要填
    "story": { "zh": "…", "en": null },        // 故事：中文一定要有，英文可以是 null（英文頁顯示中文並標「只有中文」）；整個可以是 null（畫成待補）
    "reflection": { "zh": "…", "en": null },   // 心得，同上
    "from": "2025-04", "to": "2025-04",        // 選填："YYYY" 或 "YYYY-MM"（跟經歷一樣）
    "photos": [{ "src": "assets/travel/kyoto-1.jpg", "alt": { "zh": "…", "en": "…" }, "caption": null }],   // 選填，規則跟經歷的 images 一樣（不收 svg、alt 要填）
    "refs": { "projects": ["synox"], "posts": ["mcp-basics"] },   // 選填：相關作品與文章
    "sample": false }                          // 示意：畫面標「示意／Sample」，給擁有者換掉
] }
```

- 段落：`story`、`reflection` 裡空一行就是新的一段。文字只寫「待補」時畫成待補的樣子。
- 照片建議放 `assets/travel/`。不要放示意或別人的照片：沒有就不寫 `photos`。
- 不認得的欄位、不存在的國家代碼、座標超出範圍、作品或文章代號對不上，`node tools/check-site.mjs` 會擋；地圖上沒有形狀的小國（例如梵蒂岡、摩納哥）只提醒，照樣畫圖釘，記得給 `lat`、`lon`。

```js
import { loadTravel, groupPlaces, countryStatus } from '../../core/travel.js';
const travel = await loadTravel();   // { status: 'ok'|'missing', places, countries, source }
travel.places                        // 照檔案順序：{ id, country, city, lat, lon, status, title, story, reflection, from, to, period(lang), photos [{ slug, src（完整網址）, alt, caption }], refs, sample }
groupPlaces(travel.places)           // [{ status: 'visited', places }, { status: 'wish', places }]
countryStatus(travel.places)         // Map<國家代碼, 'visited'|'wish'>：一國有一處去過就算去過
```

`core/travel.js` 也有地球的數學（`viewMatrix`、`project`、`unproject`、`countryAt`、`countryCenter`），不碰畫面，`node --test` 測得到。

### 國界形狀（`assets/geo/countries.json`）

- 來源：[Natural Earth](https://www.naturalearthdata.com/) 1:50m 國界（公有領域），取自 npm 套件 `world-atlas` 2.0.2（ISC，© Michael Bostock）的 `countries-50m.json`。授權與出處寫在 `assets/geo/README.md`，頁面清單下方也有一行出處。
- 用 `node tools/travel-geo.mjs <countries-50m.json>` 重做（說明在檔案開頭）：Douglas–Peucker 簡化（約 7 公里）、丟掉很小的島（每國至少留一塊）、整數差分編碼，約 138 KB。
- 頁面執行時不連任何外部網址：形狀、資料都在網站裡，也不載入網路字型。
