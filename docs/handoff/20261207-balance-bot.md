# 互動筆記：自己站好的兩輪平衡小機器人（PID 與 LQR，附推導）

## [狀態]

> **2026-12-14 註：已完成並合併，僅留作紀錄。** `d28f907`（2026-12-07）合併 `feat/lab-balance-bot` 進 main，成品 `playground/balance-bot/`（`model.js` 有 `tests/balance-bot.test.mjs`）；2026-12-12 歸入作品分類「模擬器」（`sim`，`1eb6fb9`）。手感與推導的人工檢查仍在 `HumanTestList.md`。
已做完，待擁有者驗收。基底：最新 `main`。分支：`feat/lab-balance-bot`。

## [前情提要]
- 擁有者的原話：「做一個會自己平衡的機器人，把控制公式也推出來，應該很好玩。」
- 定位：**我感興趣、邊玩邊學的筆記**（Things I'm curious about）。擁有者是機械系畢業、不是控制專家：頁面與作品清單不寫「我擅長…」，不誇大；推導開頭寫明是自己從頭推的筆記、歡迎指正，結尾列出模擬沒做的簡化。
- 品質與慣例照 `games/tiny-drive/`、`playground/crazy-game/`：純 Canvas 2D、無外部套件與素材、60fps、分頁隱藏時暫停、`prefers-reduced-motion`、390px 觸控、日夜、中英。

## [任務]
1. 新資料夾 `playground/balance-bot/`：`index.html`（模擬＋推導）、`model.js`（純數學，給 `node --test`）、`README.md`（是什麼、操作、做法、簡化、參考書目）。
2. 模擬：台車倒單擺模型（輪子＋底座＝台車、身體＝均勻桿），拉格朗日運動方程式，RK4、1 kHz；馬達力有上限；控制器 200 Hz、零階保持；可調感測雜訊與延遲。
3. 互動：拖曳或點身體推它、點地面或方向鍵設定目標、關掉控制器讓它倒下、「扶起來」溫和復原；滑桿調身體質量、長度、馬達上限、雜訊、延遲。
4. 控制器切換：PID（Kp Ki Kd，可選外圈位置控制＝串級）與 LQR（Q 對角線、R；在 JS 裡把模型離散化後反覆套用離散 Riccati 方程式）；即時顯示增益；複數平面上的閉迴路特徵值（不穩定變紅）。
5. 即時曲線：θ(t)、x(t)、u(t)，最近 10 秒，自己畫的 canvas。
6. 推導（中英）：受力圖 → 拉格朗日 → 線性化 → 狀態空間 A、B（含目前參數的數字）→ 開迴路特徵值在右半平面 → PID 直覺 → LQR 成本、Riccati、K → 可控性；原生 MathML，不用 KaTeX／MathJax。
7. 登錄：`data/lab-projects.json`（category `play`、type `hosted`、open `embed`、標題寫「學習筆記」）、`data/site.json` 的 `play`（icon `bot`）、`layout/gallery.js` 的 `playArt` 加一張小 SVG。改動都只加不改。
8. 測試：`tests/balance-bot.test.mjs`（開迴路不穩定、可控、LQR 讓 A−BK 穩定、Riccati 殘差、PID 預設穩定、非線性模型接得住 10°）。

**不要做**：不改其他作品與遊戲；不用外部函式庫或素材；不開對外連線；不把作品說成專業能力。

## [安裝流程與環境確認]
1. `git clone https://github.com/ChouYangEn/chouyangen.github.io.git && cd chouyangen.github.io`，`git checkout feat/lab-balance-bot`。
2. Node 22 以上（`node -v`）。不用 npm 套件、沒有 build。
3. git 身分用 GitHub noreply：`git config user.name ChouYangEn0401`、`git config user.email 207549986+ChouYangEn0401@users.noreply.github.com`。
4. 基準：`node --test "tests/*.test.mjs"`（`studio.test` 偶爾不穩，重跑再判）、`node tools/check-site.mjs`。
5. 本機預覽：`node tools/serve.mjs 0`，開 `playground/balance-bot/`（要經過 server，`model.js` 是 ES module，`file://` 會被擋）；做完關掉。
6. commit 結尾空一行加 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。**不要合併 main、不要 force push**。

## [驗證清單集]
- [ ] 無頭瀏覽器：LQR 與 PID 都能站穩、被推後恢復、走到 +1 m 的目標；拖曳身體會推動；關掉控制器會倒；「扶起來」後恢復並重新開啟控制器；Kp 調太小時特徵值圖變紅。
- [ ] `Performance.getMetrics`：平均影格約 16.7ms、JS heap 數 MB；分頁隱藏時模擬時間不前進。
- [ ] 390px 觸控可推、可設目標；推導的式子在 390px 不超出版面；無 console error。
- [ ] 外觀至少改過兩輪（附前後截圖）；日夜、中英都看過。
- [ ] 作品集與第 14 款小遊戲區都出現；用語是「學習筆記」，沒有「擅長」之類的說法。
- [ ] `node --test "tests/*.test.mjs"` 全過（fail 0），沒有比基準多壞。
- [ ] `node tools/check-site.mjs` 印出 `ok:`。
- [ ] 第 09–13 款首頁與作品頁載入無 console error；用 `?view=balance-bot` 能在作品檢視窗打開。
- [ ] `git diff origin/main...HEAD` 與所有 commit 訊息搜 `C:\\Users|C:/Users|@gmail|token|password` 無結果；作者都是 noreply。
- [ ] 沒有留下 TODO、半成品、除錯程式；未驗證的人工檢查已寫進 `HumanTestList.md`。
- [ ] 推導內容請懂控制的人看過一次（見 HumanTestList）。

## [交回]
回報：分支名、commit 清單、測試前後數字、截圖（1440／390、中英、日夜）、驗證清單逐項結果、待擁有者決定的事（一件一題、附選項與建議）。由擁有者那邊的主 session 驗收後用 `git merge --no-ff` 合併。
