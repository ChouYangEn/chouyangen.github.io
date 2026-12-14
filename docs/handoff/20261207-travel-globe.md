# 第 14 款「關於」這一側：旅行地圖（可以轉的 3D 地球）

## [狀態]

> **2026-12-14 註：已完成並合併，僅留作紀錄。** `be41f40`（2026-12-07）合併 `feat/s14-travel-globe` 進 main：`travel.html`、`layout/travel.js`、`core/travel.js`、`data/travel.json`、`assets/geo/`；格式在 `core/README.md`「旅行地圖」。資料仍是 4 筆示意（`sample: true`），真實清單要擁有者提供（`HumanTestList.md`）。
已做，待驗收。基底：最新 `main`。分支：`feat/s14-travel-globe`。

## [前情提要]
- 網站是擁有者的個人作品集，第 14 款（`lab/f-atlas/`）是新架構的沙盒。
- 擁有者想在「關於我」這一側放一顆可以轉的地球當自己的旅行地圖：先標**想去**的國家／地方，之後去過了再改成**去過**，每個地方有故事、心得等等。是關於擁有者本人，不是給訪客玩的遊戲。
- 擁有者在別人的網站看過類似的東西；**不要去看、不要抄任何別的網站**，自己設計。
- 我們**不知道**擁有者真正想去或去過哪裡：不准編造任何旅行事實。先放 3–4 筆標成「示意」的範例，故事寫「待補」，等擁有者換掉。
- 另一條線正在改第 14 款的關於頁（`feat/s14-about-cards`），所以**不要改關於頁**；入口放在頁尾。

## [任務]
1. **資料**：`data/travel.json`（獨立的檔，理由：跟文章、日誌一樣是自成一組的內容，只有這一頁要；不動 `site.json`，其他版型不會多抓）。每個地點：`id`、`country`（ISO 兩個字母）、選填 `city`＋`lat`/`lon`、`status`（`"wish"`｜`"visited"`）、中英 `title`、`story`、`reflection`、選填 `from`/`to`、`photos`、`refs`（作品、文章）、`sample`。想去改去過只改 `status` 一個值。在 `tools/content.mjs` 驗證（`validateTravel`），`tools/check-site.mjs` 檢查，寫進 `core/README.md`，加測試。
2. **內容**：四筆示意（`sample: true`，畫面標「示意／Sample」），故事「待補」；`HumanTestList.md` 加一條請擁有者提供真的清單。
3. **頁面**：`travel.html`＋`travel.js`＋`travel.css`，沿用 f-atlas 的外觀與五種外觀（A–E）的色票，不改任何主題。地球用 WebGL2、不用外部套件：拖曳轉動有慣性、滾輪／雙指／按鈕縮放、國界、想去與去過兩種顏色（另加空心／斜線，不只靠顏色）與圖例、城市圖釘；點地點會飛過去並在側邊卡片打開故事（中英）。下面有文字清單（也是沒有 WebGL2 時的退路）。尊重「減少動態效果」；分頁藏起來或地球捲出畫面時不畫。手機 390px 可用；日夜都看得清楚。
4. **國界資料**：Natural Earth（公有領域）1:50m，經 npm 套件 `world-atlas`（ISC）取得；用 `tools/travel-geo.mjs` 簡化成 `assets/geo/countries.json`（< 150 KB），出處與授權寫在 `assets/geo/README.md` 和頁面清單下方。頁面執行時不連任何外部網址（也不載入 Google Fonts）。
5. **入口**：一個連結就好。放在所有 f-atlas 頁共用的頁尾「關於」欄（`chapters.js` 的 `footerTiles`），不加新的上方選單分頁，不碰關於頁。

**不要做**：不改其他款；不改第 14 款的配色主題；不改關於頁（`journey.html`／`journey.js`）；不編造旅行事實；不看、不抄別人的網站。

## [安裝流程與環境確認]
1. `git fetch origin main && git checkout -B feat/s14-travel-globe origin/main`。
2. Node 22 以上（`node -v`）。不用 npm 套件、沒有 build（只有重做國界檔時要 `npm pack world-atlas` 一次）。
3. git 身分用 GitHub noreply：`git config user.name ChouYangEn0401`、`git config user.email 207549986+ChouYangEn0401@users.noreply.github.com`。
4. 開工前先記基準：`node --test "tests/*.test.mjs"`（`studio.test` 偶爾不穩，重跑再判）與 `node tools/check-site.mjs`。
5. 本機預覽：`node tools/serve.mjs 0`，用無頭瀏覽器截圖（WebGL 用 `--use-gl=angle --use-angle=swiftshader`）；做完關掉。
6. 小步 commit，訊息結尾空一行加 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。**不要合併 main、不要 force push、不開 PR**；推自己的分支即可。
- 分支：`feat/s14-travel-globe`。

## [驗證清單集]
- [ ] `data/travel.json` 只有四筆 `sample: true`、故事都是「待補」；沒有任何編造的旅行事實。
- [ ] 把一筆的 `status` 從 `"wish"` 改成 `"visited"`，重新整理後顏色、圖釘、清單分組都跟著變（只改一個值）。
- [ ] 地球在 1440 與 390、中英、日夜都畫得出來；兩種顏色＋圖例清楚，想去是空心圖釘／斜線國家、去過是實心／填滿。
- [ ] 拖曳有慣性、滾輪與 + − 縮放、方向鍵可轉；點冰島（只標國家）與京都圖釘都會飛過去並打開卡片；Esc 或 × 關掉；`?place=<id>` 直接打開那一筆。
- [ ] 清單列出全部地點，按一下效果跟點地球一樣；沒有 WebGL2 時只剩清單並說明原因。
- [ ] 減少動態效果時不自轉、沒有慣性、飛行改成直接跳過去；分頁藏起來或地球捲出畫面時不再畫。
- [ ] A–E 五種外觀的配色沒有改；旅行頁在五種外觀都看得清楚。
- [ ] 頁面載入時沒有任何外部網址的請求；`assets/geo/countries.json` < 150 KB，出處與授權在 `assets/geo/README.md`。
- [ ] 頁尾「關於」欄多一個「旅行地圖」，關於頁（`journey.html`／`journey.js`）沒有改。
- [ ] `node --test "tests/*.test.mjs"` 全過（fail 0），沒有比基準多壞。
- [ ] `node tools/check-site.mjs` 印出 `ok:`。
- [ ] 第 09–13 款首頁與作品頁載入無 console error、導覽連結不壞。
- [ ] `git diff origin/main...HEAD` 與所有 commit 訊息搜 `C:\\Users|C:/Users|@gmail|token|password` 無結果；作者都是 noreply。
- [ ] 沒有留下 TODO、半成品、除錯程式；未驗證的人工檢查已寫進 `HumanTestList.md`。
- [ ] 驗證者逐項列出結果；任何一項沒過，不准合併。

## [交回]
回報：分支名、commit 清單、測試前後數字、check-site 結果、國界資料來源與檔案大小、截圖（1440／390、中英、日夜，地球＋打開的卡片＋清單）、驗證清單逐項結果、待擁有者決定的事（一件一題、附選項與建議）。由擁有者那邊的主 session 驗收後用 `git merge --no-ff` 合併。
