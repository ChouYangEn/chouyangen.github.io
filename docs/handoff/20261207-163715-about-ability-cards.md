# 第 14 款「關於」：能力卡＋雷達圖（自我介紹口吻）

## [狀態]

> **2026-12-14 註：已完成，僅留作紀錄。** 六張能力卡（`data/site.json` 的 `capabilities`，含 `how`／`examples`／`skills`／`todo`）、`layout/about-cards.js` 與 `tests/about-content.test.mjs` 在 `86153df`（2026-12-08）進 main；三層雷達圖在 `a0db69d`（2026-12-07）；格式寫在 `core/README.md`「關於頁：能力卡與雷達圖」。數字與口吻的人工確認仍在 `HumanTestList.md`（雷達圖仍 `draft: true`）。
待做。基底：最新 `main`。另有本機任務已處理：移除「做過的東西」區塊、找到我只顯示有網址的管道、經歷可附圖片的機制（若已合併就沿用，不要重做）。

## [前情提要]
- 網站是擁有者的個人作品集，第 14 款是新架構的沙盒，內容在這裡定案後才同步到其他款。
- 擁有者回饋：現在「能做的事」太像履歷、像「請錄取我」。要改成**能力卡**，口吻是自我介紹（「我喜歡／我會這樣做」），不是自我推銷；卡片要取捨、每張講得具體，「信念 → 做法 → 例子」，不用浮誇形容詞。
- 現有素材：`data/site.json` 的 `capabilities`、`data/lab-projects.json` 各專案的 `deep` 欄位（深潛分頁）。**只用 repo 裡已有的事實，不准編造**；缺的寫「待補」。

## [任務]
1. 六張能力卡（中英雙語，資料放 `data/site.json`，欄位寫進 `core/README.md`，在 `tools/content.mjs` 驗證並加測試）：
   1. **AI agents**：點出 (1) 會調度多個 agent 協作（各自 worktree、驗收門檻後合併）、(2) 自己建過 agent loop、(3) 業界看重的技術清單，例如 tool use／function calling、MCP、RAG、評測（evals）、guardrails 與人工確認、可觀測性、成本與延遲控制、多 agent 編排、prompt／context 管理。每個技術是一個小標籤，分兩種狀態：`known`（repo 專案裡找得到證據的）與 `learning`（找不到證據的，用不同顏色並有圖例「學習中」）。擁有者之後會告訴你哪些已會，改狀態即可，所以資料要好改。
   2. **團隊合作**：擁有者在新創團隊與目前的實驗室都擔任過帶隊角色（team lead／PL）。寫法要讓 HR 看到「好合作、會對齊、讓別人好上手」，不要寫成強勢或「刺頭」：強調先對齊目標與邊界、寫清楚交接與規範、讓決定可回顧、聽取回饋。具體職稱年份與人數寫「待補」。
   3. **ADR 與架構**：先留白，只放一句說明與「看專案深潛」的連結，標「待補」。
   4. **量化與交易**：沿用現有描述（目標是便宜地否決站不住的想法、事先立案、樣本外…），作品待補。
   5. **遊戲開發**：用 repo 裡的小遊戲（`games/*`、`playground/crazy-game/`）當例子：純 WebGL2／Canvas、無外部套件、60fps、低記憶體。
   6. **語言與工具**：一張大表格（語言／框架／工具 × 熟悉程度），先依 repo 專案的 tech 標籤整理，程度不確定就寫「待補」。
2. **雷達圖**：兩張（或一張雙層）—「能力取向」與「興趣取向」，軸例如：架構、AI agents、前端／遊戲、資料與量化、帶隊與規範、自動化。數值放 `data/site.json`，**預設全部標為待擁有者填寫的佔位值並在圖上註明「示意」**。用自己寫的 SVG（不要外部套件），要有文字替代（表格或 aria），手機可讀，深淺色都清楚。
3. 「關於」頁面重排：開頭一段自我介紹 → 能力卡 → 雷達圖 → 語言表 → 經歷學歷比賽（在最後）。

**不要做**：不改其他款的版型；不改第 14 款的配色主題（另一條線在做外觀）；不編造數字、職稱、公司或學校名稱；不加入任何私人資訊。

## [安裝流程與環境確認]
1. `git clone https://github.com/ChouYangEn/chouyangen.github.io.git && cd chouyangen.github.io`（分支 `main`，取最新）。
2. 需要 Node 24（`node -v`）。不用 npm 套件、沒有 build。
3. git 身分用 GitHub noreply：`git config user.name ChouYangEn0401`、`git config user.email 207549986+ChouYangEn0401@users.noreply.github.com`。
4. 開工前先記基準：`node --test "tests/*.test.mjs"`（記下 pass/fail；`studio.test` 偶爾不穩，重跑再判）與 `node tools/check-site.mjs`。
5. 本機預覽：`node tools/serve.mjs 0`（只綁 127.0.0.1，印出網址），用無頭瀏覽器截圖檢查；做完關掉。
6. 開自己的分支（名字見各單），小步 commit，訊息寫做了什麼、為什麼，結尾空一行加 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。**不要合併 main、不要 force push**；推自己的分支即可。
7. 先讀 `core/README.md`、`data/*.json`、根目錄的頁面與 `layout/`（原第 14 款；2026-12-07 起是網站唯一的版面）。
- 分支：`feat/s14-about-cards`。

## [驗證清單集]
- [ ] 六張卡都在、中英都有、口吻是自我介紹（抽三句念出來，沒有「我能為貴公司…」這類句子）。
- [ ] AI 卡有多 agent 協作、agent loop、技術標籤；`known`／`learning` 兩種顏色與圖例都出現；把一個標籤改狀態只需改一個 JSON 值。
- [ ] 團隊卡沒有強勢字眼，職稱年份人數是「待補」。
- [ ] 雷達圖在 1440 與 390 都完整、有「示意」字樣、有文字替代；深淺色對比清楚。
- [ ] 所有能力描述在 repo 裡找得到依據（列出每張卡引用的專案或檔案）。
- [ ] `node --test "tests/*.test.mjs"` 全過（fail 0），沒有比基準多壞。
- [ ] `node tools/check-site.mjs` 印出 `ok:`。
- [ ] 第 09–13 款首頁與作品頁載入無 console error、導覽連結不壞。
- [ ] `git diff origin/main...HEAD` 與所有 commit 訊息搜 `C:\\Users|C:/Users|@gmail|token|password` 無結果；作者都是 noreply。
- [ ] 沒有留下 TODO、半成品、除錯程式；未驗證的人工檢查已寫進 `HumanTestList.md`。
- [ ] 驗證者逐項列出結果；任何一項沒過，不准合併。

## [交回]
回報：分支名、commit 清單、測試前後數字、截圖（1440／390、中英）、驗證清單逐項結果、待擁有者決定的事（一件一題、附選項與建議）。由擁有者那邊的主 session 驗收後用 `git merge --no-ff` 合併。
