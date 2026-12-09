# Chou YangEn — Personal Portfolio

A responsive, static personal portfolio for GitHub Pages. Built with plain HTML, CSS and JavaScript. No npm, build step or framework required.

## 網站的樣子：一種版面、八種主題

- 頁面是根目錄的 `*.html`（首頁 `index.html`、作品 `gallery.html`、寫作、專欄 `column.html`、日誌、關於 `journey.html`，加上主題頁、文章頁、作品頁、旅行地圖），程式和樣式在 `layout/`，資料與共用邏輯在 `data/`、`core/`。
- 主題用網址的 `?theme=<代號>` 選，每一頁最下面也能換：`gallery` 畫廊白（預設，2026-12-07 定）、`mint` 薄荷、`starmap` 星空、`dusk` 黃昏到黎明、`atlas` 地圖、`graphite` 石墨、`blueprint` 藍圖薄荷、`observatory` 觀測站。每個主題都有白天和晚上。
- 細節（加主題要改哪裡、日夜怎麼記）在 `core/README.md` 的「版面與主題」。
- 寫文章、研究、專欄系列（`data/posts.json`、`posts/`、`data/columns.json`）的步驟：`docs/column-authoring.md`。
- 文章有沒有被你親自審過：`ReviewList.md`（進版控、不在網頁上顯示；新增文章記得補一行）。
- 作品的展示卡（首頁精選那兩種）與標誌（icon）的規格：`docs/design/showcase-card-template.md`。`index_style.html` 是八種主題的一覽。
- 作品頁（`gallery.html`）怎麼排：搜尋、類別／主題／標籤篩選、卡片上的截圖與連結、遊戲不另開一區，寫在 `core/README.md` 的「作品頁的排列」。
- 小遊戲在 `games/<代號>/`、可以玩的筆記與模擬在 `playground/<代號>/`；`games/index.html` 是遊戲總覽（從資料列出全部，含介紹頁與外部遊戲）。
  加一個遊戲照 `core/README.md` 的「加一個遊戲」清單做；作品頁的預設排序把遊戲穿插在作品之間，規則也寫在那裡。
  有分數的遊戲有一個只存在玩家自己裝置的計分板（今日／歷來前 10 名、部分遊戲有每日關卡），沒有後端、不連網；說明在 `core/README.md` 的「計分板」。
  玩家可以留名字（只存在自己的瀏覽器）；遊戲旁邊有一塊小計分板，遊戲介紹頁和首頁「作品」最後一格顯示這個瀏覽器自己的紀錄。看不到別人的紀錄，因為沒有後端。

## 用 studio 改網站內容

studio 是只在自己電腦上跑的編輯小工具：在瀏覽器裡填表單，存檔後自己用 git 推上去，GitHub Pages 就會更新。需要 Node.js 24。

1. 雙擊 `studio.cmd`（或在這個資料夾執行 `node tools/studio.mjs`），瀏覽器會打開 `http://127.0.0.1:8010/`。
2. 在上面的分頁改內容：
   - **作品**：標題、簡介、分類、標籤、封面、連結；從清單移除只會拿掉設定，`apps/` 裡的檔案不會刪。
   - **匯入作品**：把 `.html` 檔或整個資料夾拖進去，原封不動放進 `apps/<代號>/`。
   - **網站文字**：自我介紹、照片、選單上的頁面名稱。
   - **經歷**：學歷、經歷、比賽等分類（可以改名、新增、調順序），每一筆的標題、單位、時間（可選「至今」）、簡介、細節、連結；還沒有真的資料的可以勾「待補」。
   - **頁面與板塊**：新增頁面，加入文字、作品、連結、圖片、嵌入頁面等板塊。
3. 按下方的「存檔」。有沒填好的地方會列在存檔按鈕旁邊，修好才會寫進檔案；上一版設定留在 `.studio-backup/`（不進版控）。
4. 到「檢查與發布」看預覽，照著上面的指令 `git add`、`git commit`、`git push`。studio 不會自己 commit 或 push。

改的是 `data/site.json` 和 `data/lab-projects.json`（網站讀的內容）。

不用 studio 也可以：`node tools/import-app.mjs <html 或資料夾> <代號>` 匯入作品、`node tools/check-site.mjs` 檢查設定、`node --test "tests/*.test.mjs"` 跑測試。

## 最近在做什麼（GitHub 活動）

首頁的「最近」那一段讀 `data/activity.json`：GitHub 上公開 repo 的 commit、發布、星星，加上個人頁的貢獻日曆。

- **自動更新**：`.github/workflows/activity.yml` 每天跑一次（也可以在 Actions 分頁按「Run workflow」），檔案有變才由 github-actions[bot] commit，接著請 Pages 重建。
- **排程被停用時**：公開 repo 60 天沒有活動，GitHub 會自動停用排程。網站不會壞（資料超過 30 天就退回作品的加入日期）。要重新打開：Actions 分頁 → 左邊「Refresh activity」→「Enable workflow」，或 `gh workflow enable activity.yml`。
- **手動抓一次**：studio 的「最近動態」分頁按「重新抓一次」，或 `node tools/activity.mjs --local`（不帶任何 token，只連到 GitHub，未登入每小時 60 次）。
- **私人 repo**：只會算進貢獻日曆的「次數」，而且要你到 GitHub 個人頁設定打開「Private contributions」；名稱、訊息一律不會出現。
- 「正在做」、每週一句話、要藏起來或釘選的項目、要列哪些 repo，都在 studio 的「最近動態」分頁改。格式說明在 `core/README.md`。

## Preview locally

Because the pages load JSON with `fetch()`, do not open them directly as `file://`. Start the loopback preview server in this folder:

```powershell
node tools/serve.mjs 8000
```

Then visit http://127.0.0.1:8000.

## Publish to GitHub Pages

1. Create a **public** repository named `chouyangen.github.io`.
2. Upload the contents of this folder to the repository root (not the enclosing ZIP folder).
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/(root)`, then Save.
5. Wait for the Pages deployment to finish. The site will be at `https://chouyangen.github.io/`.

After that, every `git push` to `main` updates the site within a minute or two.

## Notes

- All asset paths are relative, so this works at the root of `chouyangen.github.io`.
- Files and folders starting with `_` are not published by GitHub Pages unless the repository has a `.nojekyll` file; studio warns when an import contains them.
- GitHub refuses files over 100 MB.

## 在自己的電腦上看網站

雙擊 `preview.cmd`，會打開八種主題的一覽（`index_style.html`），點一個就用那個主題看網站（網站本身是 `index.html`）；關掉黑色視窗就停止。不要直接雙擊 HTML 檔，瀏覽器會擋掉讀取內容的程式，只看得到空殼。
