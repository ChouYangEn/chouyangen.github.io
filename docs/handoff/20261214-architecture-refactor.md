# 交接：架構更新（2026-12-14）

> **2026-12-14 註：已合併。** 連同 `claude/doc-align-20261214`（782e110）一起併進文章分支 `claude/laughing-heisenberg-hmihyr`（merge commit `2940d4a`、`cd66b15`，無衝突）。合併後 `node tools/check-site.mjs` → `ok: 31 projects, 32 pages, 86 posts`、`node --test "tests/*.test.mjs"` → 241 pass／0 fail、`node tools/build-pages.mjs --check` → 12 pages match。文末「需要同步更新的既有文件」1–7 已照單改（`core/README.md`、`docs/column-authoring.md`、`README.md`、`VerifyList.json`）；第 8 點（ReviewList.md 缺三個系列）由文章分支的改版補齊，並用 `node tools/inventory.mjs --review-list` 逐區塊對過（86 篇、14 個系列一致）。

分支：`claude/architecture-refactor-20261214`（從 `main` 的 `0436791` 開出）。沒有開 PR、沒有 merge。
**沒有動任何內容檔**：`data/*.json`、`posts/`、`assets/`、`ReviewList.md`、`HumanTestList.md`、`VerifyList.json`、`README.md`、
`core/README.md`、`docs/column-authoring.md`、`apps/`、`games/`、`playground/` 都是原樣（`git diff main --stat` 可確認）。
沒有新增依賴、沒有建置步驟、沒有改 `.github/workflows`。

## 一覽

| 任務 | 狀態 | commit |
| --- | --- | --- |
| A 系列順序單一來源 | 完成 | `b1cce85` |
| B 統一 `reviewed` 判定 | 完成 | `9645ee0` |
| C 盤點工具 `tools/inventory.mjs` | 完成 | `b2d9b4c` |
| D 頁面樣板單一來源 `tools/build-pages.mjs` | 完成 | `1e43a55` |
| E 拆模組 | `tools/content.mjs` 完成；`layout/chapters.js` 拆出三個葉模組；`chapters.css` 只寫建議 | `02db72a`、`2f2aa65` |
| F 字型按需載入 | 沒做，只寫建議（見文末） | — |

## A. 系列順序：`columns.json` 的 `episodes` 是唯一來源

**做了什麼**
- `core/posts.js` 新增 `episodeOrder(columnsRaw)`（Map：文章代號 → `{ id: 系列, order: 從 1 算的位置 }`）與
  `withSeriesOrder(posts, columnsRaw)`（文章沒寫 `series.order` 時用 episodes 位置補上；有寫照原樣）。放在 `core/posts.js`
  而不是 `core/columns.js`，是因為每頁都會載入 `posts.js`，`core/site.js` 用它不必多抓一個模組；`core/columns.js` 也轉出這兩個名字。
- `core/site.js`：`posts = postsFor(withSeriesOrder(buildPosts(...), columnsRaw)…)`。
- `tools/content.mjs`（現在在 `tools/content/posts.mjs`）：
  - `validatePosts`：`series` 可以只寫 `{ "id": "…" }`；寫了 `order` 就要是 1 以上的整數。
  - `validateColumns`：`order` 可省略；有寫就必須等於它在 episodes 的位置（錯了照樣擋）。錯誤訊息保留舊格式（舊測試的字串仍吻合），
    並加上「或省略 order 寫成 { "id": "…" }」。
- `tools/studio.mjs` 的審核清單：沒寫 order 時從 columns.json 算出來顯示。
- 畫面端本來就不讀 `series.order`（集數一直是 `episodeOf` 依 episodes 算的），所以這個改動對畫面零影響。

**測試**：新增 `tests/series-order.test.mjs`（省略 order、有寫且對、有寫但錯／非正整數、不在 episodes 的文章不補、真資料兩邊一致）。

## B. `reviewed` 的判定收斂到一處

- `core/posts.js` 新增 `REVIEWED_DEFAULT = { post: false, series: true }`（凍結）與 `isReviewed(raw, 'post'|'series')`，旁邊有註解說明
  為什麼兩個預設不同。`buildPosts`（文章）、`buildColumns`（系列，`core/columns.js`）、`tools/studio.mjs` 的審核清單都改呼叫它。
  不是布林值的 `reviewed`（例如 `"yes"`）一律當沒寫、用預設值——與舊行為完全相同（舊：文章 `=== true`、系列 `!== false`）。
- 公開與否仍是兩個函式：`isPublicPost`（`core/posts.js`）與 `isPublicSeries`（`core/columns.js`），它們讀的是已用 `isReviewed` 算好的布林。
- 之後若要改預設，只改 `REVIEWED_DEFAULT`，並同步改 `tests/review.test.mjs`。
- **測試**：新增 `tests/review.test.mjs`，鎖住：預設值、各種 raw 值的結果、訪客只看到 `reviewed: true` 且非 sample 的文章、
  系列只有 `reviewed: false` 才藏、真資料下訪客清單＝原始資料中 `reviewed === true && !sample` 的文章。
- 驗證：改動前後訪客可見文章數都是 **5 / 63**。

## C. 盤點工具 `tools/inventory.mjs`

```
node tools/inventory.mjs                 # JSON 到 stdout
node tools/inventory.mjs --out <path>    # 寫到 <path>（拒絕 data/、posts/、assets/ 與 ReviewList.md 等內容檔）
node tools/inventory.mjs --review-list   # 把 ReviewList.md 的格式印到 stdout（不覆寫檔案）
node tools/inventory.mjs --root <dir>    # 換網站資料夾
```

- **欄位沿用 artifact**（https://claude.ai/artifact/2k3p5PudvGgGBGNW99PukB 的 `<script id="data">`，已讀到）：
  頂層 `secs`、`singles`、`top`、`noen`、`noimg`、`long`、`stats`；每篇 `id, hash, title, date, updated, status, kind, langs("zh/en"),
  zc（中文字數）, ec（英文詞數）, imgs, adr, hasen, sumlen, order, series, url`。
  **另外加**：每篇 `reviewed`、`sample`；每個系列 `place`、`reviewed`；`stats.reviewed`、`stats.public`；
  `summary.busiestDate`（同日發佈最多的日期與篇數）、`summary.summaryLimit`（120）。輸出沒有時間戳，同輸入同輸出。
- `stats` 對真資料的結果與 artifact 一致（series 13、total 63、pub 55、plan 8、both 53、noimg 34；noen 10 篇、long 15 篇）。
- **字數算法與 artifact 不同**：artifact 的 zc/ec 算法不明，我用網站自己的 `core/markdown.js textLength`
  （中日韓字一字算一、英文一詞算一），並先拿掉圖片與連結網址。數字會比 artifact 的小一些（例如 `col-dp-1-workflow` zc：artifact 3162、本工具約 2.9k）。
  `imgs` 與 artifact 相同：zh＋en 兩個正文的圖片合計。
- `--review-list` 只產生能從資料算出的部分；`ReviewList.md` 裡手寫的「等候專案」段落與每行後面的「審過 2026-12-12」等備註資料裡沒有，
  產生版不會有。要把 ReviewList.md 改成產生檔，得先把這些資訊搬進資料（例如 posts.json 加 `reviewedOn`、columns.json 加備註），這是內容決策，我沒做。
- **測試**：`tests/inventory.test.mjs`（欄位形狀、字數／圖數、彙總、ReviewList 格式、CLI 唯讀：跑完後暫存網站的檔案逐一比對不變、`--out` 拒絕內容路徑）。

## D. 根目錄頁面的單一來源

- 新增 `tools/pages/page.template.html`（共用樣板）、`tools/pages/fonts.html`（11 個 Google Fonts 家族那三行）、
  `tools/pages/pages.json`（每頁 title、description、entry、modulepreload、預先抓的資料檔 `data`、`fonts: web|none`、css），
  以及 `tools/build-pages.mjs`。
- 驗證「逐位元相同」：把 12 個頁面整個刪掉再 `node tools/build-pages.mjs`，`git diff --exit-code` 為空（D 的 commit 時）。
- `--check` 模式：樣板產出與實際頁面不一致就列出哪一頁、第幾行並結束代碼 1；`tools/check-site.mjs` 也會跑同一個檢查（`checkPages`）。
  CRLF（Windows checkout）不算差異。故意改 `post.html` 的 title 時 check-site 會印出錯誤並結束代碼 1（試過）。
- `index_style.html` 不歸它管（獨立的主題選單頁，沒有 boot.js）；測試會檢查「有 `layout/boot.js` 的根目錄頁＝清單裡的頁」。
- **測試**：`tests/build-pages.test.mjs`。

## E. 拆模組（純搬移）

### `tools/content.mjs` → `tools/content/*.mjs`
`files`（路徑、常數、read/format/write）、`shared`（共用小工具，不對外）、`site`（site.json／lab-projects.json 的 validate 與各段）、
`posts`（文章、專欄、日誌）、`activity`、`apps`（hostable、newEntry、路徑安全、壞連結）、`travel`。
`tools/content.mjs` 只剩轉出，**對外 42 個名字完全相同**（用新舊兩版 import 比對過）。切法是以錨點字串機械切開、自動產生 import；
除了 import 行與「被別的檔用到的私有函式加 `export`」之外沒有改任何一行（排序後逐行比對過，只差空行）。

### `layout/chapters.js` → 拆出三個葉模組
- `layout/chapters/copy.js`：`copy`（所有中英文案，約 170 行）。
- `layout/chapters/marks.js`：已讀紀錄（`readVisited`/`markVisited`）、系列顏色、`isTodo`/`latestFirst`/`categoryOf`/`extra`、`icons`、`drawnCover`、`iconColor`/`iconBox`。
- `layout/chapters/posts.js`：寫作／日誌／主題頁共用的 `badge` 到 `setQuery`（文章列、文章卡、ADR 卡、日誌列、篩選 chip…）。
- `layout/chapters.js`（1056 → 約 700 行）留下主題、頁首頁尾、開發者模式、場景、電梯、reveal、作品卡、peek；
  **對外 68 個 export 名字不變**，各頁的 import 不用改。葉模組不回頭 import `chapters.js`（沒有循環）。
  測試會以文字讀 `chapters.js` 的 `THEMES`、`SUPPORTS`、`hiddenName`、`workCard`，這些都還在 `chapters.js`。
- 為了不多一層載入瀑布，三個新模組加進了 12 個頁面的 `modulepreload`（改 `tools/pages/pages.json` 再 build；**這是本分支唯一改到頁面 HTML 的地方**，畫面不變）。
  `games/index.html` 也 modulepreload `chapters.js`，但 games/ 不能動，所以遊戲大廳會多一層子模組請求（只影響載入時間）；之後可在它的 head 補三行 modulepreload。

### `layout/chapters.css`：沒拆，只建議
`games/index.html`（禁止修改）也直接 link `layout/chapters.css`，把規則搬到別的檔就會讓遊戲大廳少規則；改用 `@import` 又會變成阻塞的瀑布。
建議等 games/ 可以改時，沿既有分段註解切成依序 link 的檔（順序不變就不影響 cascade）：
`base`（1–102：變數、type、pills、icon-box）、`chrome`（103–250：header、bento grid、場景、reveal、電梯）、`home`（251–381：首頁各 stage、preview）、
`works`（382–549：作品牆、作品卡、peek）、`pages`（550–674：journey、focus、custom、viewer、view transition、reduced motion）、
`writing`（675–結尾：標籤、文章列表、寫作頁、日誌、文章、研究、主題、about、遊戲圖）。切的時候把每段的 link 加進 `tools/pages/pages.json` 的 css 清單。

## F. 字型按需載入：沒做（建議）

每頁都載入 11 個家族，但每個主題只用其中 2–4 個（從 `layout/themes.css`／`chapters.css` 抓的，大致如下）：
atlas（`chapters.css` 基本）Manrope＋Noto Sans TC；gallery Archivo＋Noto Sans TC；mint Sora＋Noto Sans TC；graphite Space Grotesk＋IBM Plex Sans＋Noto Sans TC；
blueprint IBM Plex Sans/Mono＋Instrument Serif＋Noto Sans TC；dusk Fraunces＋Noto Serif TC＋Noto Sans TC；starmap Cormorant Garamond＋IBM Plex Mono＋Noto Serif TC；
observatory Manrope＋Instrument Serif＋IBM Plex Mono＋Noto Serif TC。
建議做法：`layout/boot.js` 在決定 `data-skin` 後依上表插入那個主題的 Google Fonts link（主題切換本來就是換網址重載，不需要動態換）；`tools/pages/fonts.html` 改成只留 preconnect。
要做之前先對 8 個主題 × 中英 × 日夜截圖比對（下面驗證用的腳本可直接延用），並確認 `games/index.html` 自己的字型不受影響。沒做的原因：優先序最後、
而且改字型載入時序有 FOUT 風險，需要人看過截圖再決定。

## 改了哪些檔

- 修改：`core/posts.js`、`core/columns.js`、`core/site.js`、`layout/chapters.js`、`tools/content.mjs`、`tools/studio.mjs`、`tools/check-site.mjs`、
  根目錄 12 個版型頁（只多了 3 行 modulepreload，由 build-pages 產生）。
- 新增：`tools/inventory.mjs`、`tools/build-pages.mjs`、`tools/pages/{page.template.html,fonts.html,pages.json}`、`tools/content/*.mjs`（7 個）、
  `layout/chapters/{copy,marks,posts}.js`、`tests/{series-order,review,inventory,build-pages}.test.mjs`、本文件。
- 沒動：所有內容檔、`index_style.html`、`games/`、`apps/`、`playground/`、`.github/`。

## 怎麼驗證的（實際跑過的）

每個任務 commit 前都跑過；最後一次（`2f2aa65` 之後）的結果：

- `node tools/check-site.mjs` → `ok: 31 projects, 32 pages, 63 posts`
- `node tools/build-pages.mjs --check` → `ok: 12 pages match tools/pages/`
- `node --test "tests/*.test.mjs"` → 241 tests，241 pass、0 fail（`main` 上是 222；新增 19 個）。studio.test 這次沒有不穩。
- 逐位元：D 的 commit 時把 12 頁刪掉重建，`git diff --exit-code` 為空。
- content.mjs 拆分：新舊兩版 `import()` 的 export 名稱集合相同（42 個）；去掉 import／export 字樣後排序逐行比對，只差空行。
  chapters.js 拆分：export 名稱集合相同（68 個，以文字解析比對）；同樣逐行比對內容沒有遺失或改動。
- **Playwright（瀏覽器實測）**：`main` 開一個 worktree 與本分支各起一台 `node tools/serve.mjs 0`，同一組網址各載入一次比對：
  根目錄 13 頁（含 `index_style.html`、`project.html?id=synox`、`post.html?id=91fbcc3`／`c73e351`、`topic.html?id=ai`、`page.html?id=notes`、
  `writing.html?sort=series`、`column.html?open=ai-harness`）× 中英 × 主題（首頁、專欄頁、一篇文章跑全部 8 個主題，其他頁跑 gallery／starmap／blueprint），
  加 4 頁開發者模式（`?dev=1`），共 130 組。結果：**0 個 console 錯誤；130 組的 `<main>` DOM 全部相同**（把網址裡的伺服器 origin 正規化之後；
  第一次沒正規化時 54 組只差在絕對網址的埠號）。截圖逐位元：122 組相同，8 組（首頁與作品牆）不同，
  但同一台 `main` 伺服器連續截兩次也不相同（影片預覽／延遲載入的圖），所以判定為頁面本來的不穩定、不是回歸。
  腳本沒有進 repo（在 session 的暫存資料夾）；要重做可依上面的描述寫，或請我補一份到 `tools/`。
- 沒跑：手機尺寸、Safari/Firefox、真的部署到 GitHub Pages。

## 寫文章的人之後的流程有什麼不同

1. **不必再寫 `series.order`**：專欄單集寫 `"series": { "id": "<系列 id>" }` 就好，集數由 `data/columns.json` 那個系列的 `episodes` 位置決定。
   在中間插一集只要改 `episodes` 陣列，不用再逐篇改後面每一集的 order。已經寫了 order 的舊文章不用改；但若保留 order，插集時仍要一起改（寫錯 check-site 會擋）。
   建議之後找個空檔把全部的 `order` 拿掉（純內容改動，我沒做）。
2. **盤點**：不用再手算字數／圖數，跑 `node tools/inventory.mjs --out /tmp/inv.json`。審稿清單可以 `node tools/inventory.mjs --review-list` 對照 ReviewList.md。
3. **改根目錄頁面的 head**（title、description、preload 的資料檔、css）：改 `tools/pages/pages.json` 或 `page.template.html`，再跑 `node tools/build-pages.mjs`；
   直接手改 html 會被 check-site 擋。新增一頁：pages.json 加一筆再 build。
4. `reviewed` 的語意不變（文章要 `true` 才公開；系列只有 `false` 才藏）。

## 需要同步更新的既有文件（給 merge 的人照單改）

1. `core/README.md` 約 405 行（posts.json 欄位範例）：`"series": { "id": "ai-harness", "order": 2 }` 的註解改成
   「選填：只給專欄系列的單集；`order` 可省略，集數以 columns.json 的 episodes 為準，有寫就要對得上」，範例建議改成 `{ "id": "ai-harness" }`。
2. `core/README.md` 約 708 行（「專欄」）：「每一集的文章要寫 `"series": { "id": …, "order": … }`」改成
   「每一集的文章要寫 `"series": { "id": "<系列代號>" }`；`order` 可省略（集數＝在 episodes 的位置，從 1 算），寫了就必須等於那個位置」。
   並提到 `core/posts.js` 的 `episodeOrder`／`withSeriesOrder`。
3. `docs/column-authoring.md` 約 33 行：範例 `"series": { "id": "<系列 id>", "order": <n> }` 改成 `"series": { "id": "<系列 id>" }`，註解「order 可省略」。
   約 38 行：「插在中間要把後面每一集的 `series.order` 一起改」改成「插在中間只要改 episodes 的位置；有寫 order 的文章要一起改或乾脆拿掉 order」。
   約 63 行：check-site 會擋的項目加「根目錄頁面與 tools/pages/ 樣板不一致」，「order 錯」改成「寫了 order 但跟 episodes 對不上」。
4. `core/README.md` 約 40 行與約 713 行：寫「visitor 只有 `reviewed` 不是 false 的／看不到 `reviewed: false` 的文章」——**與程式不一致**（程式一直是
   文章要 `reviewed: true` 才公開，沒寫＝未審）。改成「文章要 `reviewed: true` 才公開，沒寫或 false 都只有開發者看得到；系列則相反，只有 `reviewed: false` 才藏。
   兩個預設都在 `core/posts.js` 的 `REVIEWED_DEFAULT`（`isReviewed`）」。
5. `core/README.md` 約 49 行（`layout/chapters.js`、`chapters.css` 的說明）：補一句「共用的文案在 `layout/chapters/copy.js`、標記與圖示在 `marks.js`、
   文章列表元件在 `posts.js`；各頁仍從 `layout/chapters.js` import」。提到 `copy`、`postCard`、`devBadge`、`iconBox`、`seriesColor` 位置的段落（約 42、190、207、447、661 行）
   檔名可改成實際位置，或維持「chapters.js（轉出）」的說法。
6. `core/README.md` 提到 `tools/content.mjs` 檢查的地方：補一句「規則分在 `tools/content/*.mjs`，對外仍從 `tools/content.mjs` import」。
7. `README.md`（給人的總覽）若有「新增頁面」的步驟：加上「根目錄頁的 head 由 `tools/pages/` 產生，改完跑 `node tools/build-pages.mjs`」，
   以及工具清單加 `tools/inventory.mjs`、`tools/build-pages.mjs`。
8. `ReviewList.md`：**目前與資料不一致**（不是本分支造成，只記錄）：`aca`、`scrap-map`、`smell-series` 三個系列沒有自己的段落；
   `smell-and-debt-tools` 列在「單篇」，但它在 `smell-series` 系列裡。用 `node tools/inventory.mjs --review-list` 可看到依資料排好的版本。

## 其他發現（沒處理）

- 每一頁的 `core/site.js` 都會抓 `data/columns.json`（`withPosts` 時），但只有 `column.html` preload 它；其他頁要的話在 `tools/pages/pages.json` 的 defaults.data 加一行再 build（會改變頁面 HTML，所以沒做）。
- `apps/synox/media/synox-intro.mp4`（約 12MB）在版控裡；依指示沒處理。若要瘦身需要另議（LFS 或外連），不要改寫歷史。
- `tools/content/site.mjs` 仍有約 600 行（site.json 的段落多）；之後可再把 about（能力卡、雷達）與作品欄位（blurb、icon、members、deep）各拆一檔。
