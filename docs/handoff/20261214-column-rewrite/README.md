# 交接：2026-12-14 專欄大改版與第二輪改稿（session 中斷時從這裡接）

［狀態］進行中。寫於 2026-12-14（UTC 約 09:00）。本檔是給「接手的 Claude session」看的，不是網站內容。

## 0. 一句話

作者（求職中，目標：架構師／AI 自動化工程師）要在送履歷前把個人網站的專欄寫完、改好。第一輪（新增 23 篇、改 43 篇）已合進 main（`6a9d46f`）。**第二輪「清晰、少字、去 AI 味」改稿正在進行**，由 6 個 subagent 直接改 `posts/*.md`，尚未 commit。

## 1. 現在在跑什麼（接手時先看工作樹）

分支 `claude/laughing-heisenberg-hmihyr`。`git status` 看到的未提交 `posts/*.md` 修改＝第二輪改稿的半成品或成品。各 writer 負責：

| 代號 | 篇 | 片段檔 |
|---|---|---|
| R-ER1 | col-er-1,4,5,2,6,7,3,8 | frag2/R-ER1.json |
| R-LM | col-lm-1,2,3,4,6；col-er-9,10,11 | frag2/R-LM.json |
| R-DP | col-dp-1,2,3,4,5,7,8,9 | frag2/R-DP.json |
| R-QV | col-qv-0,1,2,3,4,8；col-sim-1,2,3 | frag2/R-QV.json |
| R-ACA | col-aca-1～6；col-itv-2 | frag2/R-ACA.json |
| R-AI | col-ai-1～5；lab-server-rebuild、local-llm-behind-a-tunnel、server-setup-notes | frag2/R-AI.json |

範本（已 commit）：`posts/col-itv-1-design.{zh,en}.md`（`4d2ec65`）。規則：本資料夾 `EDIT_BRIEF.md`（骨架：開頭背景 → 問題 → 我決定的範圍 → 做了什麼 → 驗證到哪裡 → 代價 → 下一篇；拿掉「資深工程師會問」；字數 ≤2,600 漢字；只刪不加事實）。匿名規則：`WRITING_BRIEF.md` §1。

片段檔在 scratchpad `/tmp/claude-0/s/963247432808/scratchpad/work/frag2/`（**scratchpad 可能被清掉**；若不在了，就只看工作樹的 md 差異，summary 自己對齊）。片段格式：`{"patches":[{"id","set":{"summary","adr"}}],"notes":[]}`。

**整合步驤**（第一輪用過，腳本 `merge_frags.py` 是第一輪的版本，第二輪只需套 patches）：
1. 等所有 writer 的 md 改完（每篇 zh/en `##` 數相同、圖仍被引用）。
2. 把各 frag2 的 `patches` 套進 `data/posts.json`（只動 summary／adr），然後 `node -e` 用 `tools/content.mjs` 的 `format('posts', read('posts'))` 重排（測試要求存檔格式一致）。
3. `node tools/check-site.mjs`（要 `ok: 31 projects, 32 pages, 86 posts`）、`node --test "tests/*.test.mjs"`（241 pass）、`node tools/build-pages.mjs --check`。
4. `node tools/inventory.mjs --review-list` 對 `ReviewList.md`；改過的篇維持「需重審」標記。
5. commit（繁體中文訊息，結尾兩行：`Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>` 與 `Claude-Session: https://claude.ai/code/session_01PRCMmxnkeAJcoscv1vJySn`）、`git push -u origin claude/laughing-heisenberg-hmihyr`，再 `git checkout main && git merge --ff-only <commit> && git push origin main`（作者已授權 merge main 並 push）。
6. 重發盤點 artifact（見 §3）。

## 2. 其他同時在跑的 subagent（Opus 5.5 high）

- **履歷連結核對**：讀 Artifact「履歷換稿單」裡所有 `chouyangen.github.io` 連結，在 main 副本上以訪客身分開，給「舊 → 新」對照表與要勾 `reviewed: true` 的篇。結果只會回到這個 session；若沒拿到，重派一次即可（任務單在 session 紀錄裡，要點：訪客只看得到 `reviewed: true` 的文章，目前 5／86；專欄頁先列系列卡）。
- **專案分析＋重構路線 artifact ×4**：ACA、pyDMS、ISDStockProject、交易模擬器，各一份壓 2026-12-14 的 artifact（本機原檔 scratchpad `work/refactor/<ACA|PYDMS|QUANT|SIM>/index.html`）。素材是 scratchpad `work/reports/*.md`（8 份盤點報告，Fable 寫）。發佈後網址會回到 session；接手者用 `mcp__claude-artifacts__list_artifacts` 搜「技術分析與重構路線」即可找到。

## 3. Artifact（都照 artifact-sync-protocol：meta artifact-url／rev／lock）

| 名稱 | 網址 | slug | rev |
|---|---|---|---|
| 官網文章盤點（審稿用） | https://claude.ai/artifact/2k3p5PudvGgGBGNW99PukB | 0e1bda7f-bd6f-4c5a-98d6-7297991a92c8 | 2026-12-14.4（86 篇、「本次變動」欄；勾選只存瀏覽器 localStorage，不回傳） |
| 專欄計畫：用最少的篇數把能力立起來 | https://claude.ai/artifact/FNaYAXn5Sm5KpzqrZKUobj | 74633a7f-f762-4ec3-a978-d0c6702236ee | 2026-12-14.2（§七 9 個待答問題、§八履歷定位） |
| ACA 技術分析與重構路線（2026-12-14） | https://claude.ai/artifact/H4AHJuLhhaAfnVvNu26pXs | 82032b6b-1344-45a9-b1df-a97ee868b2b2 | 2026-12-14.2（19 smell、A0～A8；產生器 scratchpad work/refactor/gen_aca.py） |
| pyDMS 技術分析與重構路線（2026-12-14） | https://claude.ai/artifact/6tQVSc6rLzUjF6GPrFNR3S | 2fab1a1e-4dc9-4f56-9407-b6ba5ab2e3b5 | 2026-12-14.2（18 smell、R0～R8） |
| ISDStockProject 技術分析與重構路線（2026-12-14） | https://claude.ai/artifact/Bqkvfj8bFF4MSWuHHdBxSb | 57ca2851-5408-4b0d-8e8a-9bd696716358 | 2026-12-14.2（13 smell、Q0～Q6；產生器 scratchpad work/refactor/gen/build_quant.py；Opus 5.5 high 寫） |
| 交易模擬器 技術分析與重構路線（2026-12-14） | https://claude.ai/artifact/VZ8A9aFkJCqGXdtYQZmeHb | e73c181e-ee59-4fd0-89f7-0460e9ba1176 | 2026-12-14.2（13 smell、S0～S6；產生器 scratchpad work/refactor/gen/build_sim.py；Opus 5.5 high 寫） |
| 履歷換稿單 | https://claude.ai/artifact/PKq8eig1PxaafcuqdJRz6c | b4ca19c8-ad00-41de-b7c4-df488a125399 | 2026-12-14.4（原檔 resume-swap-sheet.html；本輪改過的 10 張卡會自動取消作者舊勾並標「⟲ 本輪有改」；綠黃紅狀態、連結現況、要審 8 篇；審過一篇就把 7 碼 hash 加進頁面 script 的 `REVIEWED` 再重發，項目才轉綠） |

盤點頁本機原檔在 scratchpad `work/plan/inventory/index.html`，資料區 `<script id="data">` 由腳本從 posts.json 重算（邏輯在 session 紀錄；重寫也只要 50 行：每篇 id/hash/title/date/status/kind/langs/漢字數/英文詞數/圖數/adr/reviewed/chg/url，依 columns.json 分系列）。

## 4. 作者定過的規則（不要再問）

- 回覆一律繁體中文。寫作類 subagent 用 **Fable medium**（2026-12-14 起）；分析／核對類可用 Opus high。
- 專欄口吻：RD 對 RD、show-off 但誠實；重點是決策範圍、做到什麼、有沒有驗證；不要太 AI、不要過度抽象、要給沒 context 的人背景；ADR 區塊＋圖解保留。
- 不寫排名預測（QS 等）那條研究；NTU Ranking 只交代做什麼、怎麼做。「發明／首創」不必刻意避，也不要刻意用。
- 匿名：同事＝「同事」；校內系統＝「校內既有系統」；不寫主機號、資料表名、帳密、真實機構清單；量化 🔴 一個字不寫（策略規則、參數、標的、訊號）。
- 新文章在這個站：`status: published` 且**不加** `reviewed`（訪客看不到），作者審完自己勾。planned 不能有正文。
- 「寫作」類系列（ai-engineering-method、dp-practice、dp-atlas、smell-series、scrap-map）不在第二輪改稿範圔；smell 系列由作者另一個 session 改，改完會通知，屆時更新 ReviewList／盤點頁。

## 5. 還沒做的

1. 第二輪改稿整合（§1）。
2. 履歷最終審稿報告：合併 scratchpad `work/resume_review_draft.md`（日期不一致 2027/2 vs 2027/3 vs 2027/04/02；年資 104 1~2 年 vs 1111 2~3 年；104 專長卡連結錯；1111 智慧製程誤填；錯字；#AI模型訓練 tag；§G commit 數）＋已核數字（pyDMS 1,775 commits、97.0% 帶 AI 共同作者，12-11 口徲）＋計畫 artifact §八的定位改法；要不要更新「履歷換稿單」由作者決定。
3. 作者審稿後的修改與 reviewed 勾選。
4. 文件對齊 subagent 留下的建議：刪 `.gitignore` 三行殘留；`tools/content.mjs` 不驗文章 reviewed 型別；games/index.html 補三行 modulepreload。

## 6. 其他 repo 狀態

`/home/user/New-NTU-Data-Management-System`、`Mirrored_NTU-Authority-Control-Analyzer`、`mirrored_isdstockproject`、`isdtradingsimulatorsystem`、`ISDAgentPractice` 全程唯讀，沒有任何改動。文件對齊分支 `claude/doc-align-20261214`（782e110）與架構分支 `claude/architecture-refactor-20261214` 都已併進 main。

## 附：量化＋模擬器 artifact 核對時發現與盤點報告不一致的地方（2026-12-14，Opus 代理回報）

- 量化：import `algorithm_trading` 的檔 93 支（文件寫 85／roughly 80）；core 另唯讀依賴 `src.config`×5、`src.strategy`×1、`minute_lab.loaders`×2，golden MANIFEST 鎖了舊目錄 hash 所以動不得；root CLAUDE.md 寫 Python 3.10+ 但開場腳本強制 3.11；root VERSION 0.1.0 vs core 3.1.0。
- 模擬器：測試 py 192＋js 50＝242（QUANT2 寫 241）；inline `on*=` 116 個（onclick 92）、呼叫 79 個全域函式——**col-sim-3 文章仍寫 83／57，數字過期，審稿時要改**；熱點自 09-10 盤點後長大（main.py 1,289→2,414 行、路由 60→77、Session 851→1,082、_convert_one 333→424、app.js 2,612→4,397、innerHTML 39→56）；CODE_AUDIT §4 的「重連競態」「ping 計時器」其實已處理。
- 兩份頁面 §7 各 8 題待作者決定（附預設答案），量化前三題：north star 改成「core 就是引擎」？4.0.0 等 E1／E2 收線？golden 六個資料集打包上雲？模擬器前三題：2.4 刪哪些替代畫法？M5 先於 M4？保護拆分要不要解凍？

## 附：R-ACA 交回（2026-12-14）需作者拍板
1. aca-1／aca-6 背景段「後來成為研究資料平台的前身」是簡報給的句子，原文沒有。
2. 四張 SVG（assets/columns/aca/architecture、rule-tree-classes、rule-tree-example、timeline）的 alt 與圖內文字仍含 PRISTree 等字樣，正文已匿名，徹底匿名要重畫。
3. aca-5 驗證段引用 itv-1 的量測補「2025 年沒量」。
4. itv-2 新增「下一篇」連到規劃中的 col-itv-3-cython。
5. aca-6 adr.decision 寫「五個跨線觀察」，正文是六條（原本就不一致），adr 未改。
frag2/R-ACA.json patches 為空。aca-4 做了什麼有四小節。

## 分工規則（作者 2026-12-14 指示）
- Fable 只做：盤點、理解狀況、改寫文章。
- 驗證環節（字數、標題對照、禁詞、node --test、圖片引用、check-site、build-pages）一律派 Sonnet 子代理跑、只收結果；Sonnet 做不了就換 Opus 5.5 high。
- 整合階段（套 frag2、format、三項檢查、ReviewList 重產、merge main）也可交 Sonnet 做，Fable 只看結果與寫報告。
- 寫作用 Fable medium。

## 附：R-LM 交回（2026-12-14）需作者拍板
1. lm-6 五步日期收進表格，表格內日期超過 4 個，要不要也拿掉。
2. er-9 保留業務方原話「每一步應該用更好的方式去檢驗，而不是人出手檢查。」
3. er-10／er-11 同一月份詞重複出現數次，嚴格計數超過 4。
4. lm-3 結尾改成〈下一篇〉指向 lm-4；lm-2 拿掉指向 col-dp-9-parity 的連結。
5. lm-1 2,009 字略超中篇上限。
6. er-11 結尾「三者都還沒在今年的真資料上跑完一輪」要不要留。
frag2/R-LM.json patches 為空。注意：子代理沒有 Agent 工具、派不出 Sonnet，改用一支腳本一次驗完。

## 附：R-ER1 交回（2026-12-14）需作者拍板
1. er-8 節名用「對上了什麼」「改變了什麼、沒做什麼」，沒嚴格套骨架。
2. er-5 2026-05 的 63% 粗估留在驗證段末（前面明寫假設學生助理全對），要不要留。
3. er-2 「院系補齊工具（2026-06）」整節拿掉（含 23.5%、1,403→1,216），建議另成一篇。
4. en 有 5 段略長於 4 行，為與 zh 一對一對應沒切。
frag2/R-ER1.json：八篇 refs.posts 建議值（由新正文 post: 連結掃出）＋兩條 notes（er-2 summary 若提院系補齊／23.5% 要刪）。整合時要套 refs。

## 附：R-QV 交回（2026-12-14）需作者拍板
1. qv-8 結尾改平述，原本「三個被收掉的實驗室，是那本帳最早的幾頁」刪了，喜歡可加回。
2. qv-1 把 2026-08 舊實驗室檢定數字整段刪、只留一句指向 qv-8；想保留建議只加回「25 支裡 2 支贏過隨機進場」。
3. qv-2 四個 8 月日期改成相對寫法。
4. sim-3 新增「驗證到哪裡」，「精靈的行為沒有測試」是從原文推出的，請確認。
5. 九篇 summary 換成 frag2/R-QV.json 的短版（整合時已套，不要可還原）。
六條改稿線全部交回。

## 整合紀錄（2026-12-14，第二輪）
- 套 frag2：R-AI（col-ai-5 summary；lab-server-rebuild summary＋adr）、R-DP（6 篇 summary）、R-ER1（8 篇 refs.posts）、R-QV（9 篇 summary）；R-LM、R-ACA patches 為空。
- 檢查：check-site ok（31 projects, 32 pages, 86 posts）、tests 241 pass／0 fail、build-pages 12 pages match。為過測試，把 resume-swap-sheet.html 第 419 行舊帳號字串拆成 `'…ChouYangEn'+'0401'`（顯示不變）。
- ReviewList：沿用手寫版（保留等候專案與審過日期），補 col-itv-2 的「需重審」，加第二輪說明；48 篇全有標記。
- 後續（commit／main merge hash、artifact rev）見下方補記。
- commit：整合 919625f；併 origin/main 的 merge 214238c（無衝突，併後 tests 252 pass、check-site ok、build-pages 12 match）；合回 main 的 merge 8d37532 已推送。
- 盤點 artifact 重發：rev 2026-12-14.5（取鎖）→ 2026-12-14.6（發佈並釋放鎖），48 篇「本次變動」加第二輪、新增「第二輪改稿整合」與需作者拍板清單；本機原檔已同步。
