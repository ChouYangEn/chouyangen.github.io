# 人工審核清單（給人，不顯示在網頁上）

逐篇確認：內容正確、是你的口吻、是你的理解。**打勾 = 你親自讀過並認可**；沒勾 = 還沒審（可能是 AI 寫的初稿）。
找文章用 hash（文章頁資訊列的 `#abc1234`，或 `data/posts.json` 的 `hash`）。改了內容要重審就取消打勾。新增文章時在這裡補一行。

**網站不讀這份清單**：一般訪客看不看得到一篇文章，程式只看 `data/posts.json` 那一筆有沒有 `"reviewed": true`（沒寫＝未審，只有開發者模式 `?dev=1` 看得到；`core/posts.js` 的 `isPublicPost`）。所以這裡打勾時，也要在 studio「文章審核」分頁勾「已審」（或手動在 `status` 後面加 `"reviewed": true`），取消打勾就把它拿掉；兩邊要一起改，`node tools/check-site.mjs` 不會幫你對。系列（`data/columns.json`）相反：沒寫就是已審，只有 `reviewed: false` 才會把整個系列藏起來。做法見 `docs/column-authoring.md`「審核」一節。

規劃中（planned）的文章只有標題、沒有正文，不用審，列在最後。

## 等候專案（2026-12-12 站長）

專欄＝某個專案的詳細解說。下面兩個系列留在專欄，但對應的作品還沒放進網站，站長之後會給專案：

- [ ] 「從報表腳本到研究資料平台」（`research-data-platform`）：等候專案
- [ ] 「把運氣和 alpha 分開」（`quant-validation`）：等候專案

## 單篇

> 2026-12-14：新增 24 篇正文（含原本只有標題的 server-setup-notes）、改寫或補圖 43 篇（標在每行括號裡）。新篇與改寫篇都還沒 `reviewed: true`，訪客看不到，審完勾選即可。

> 2026-12-14 第二輪改稿（口吻／字數／骨架）：48 篇（col-dp-*、col-ai-*、lab-server-rebuild、local-llm-behind-a-tunnel、server-setup-notes、col-er-1～11、col-lm-*、col-qv-*、col-sim-*、col-aca-1～6、col-itv-2）正文已重寫，一律標「需重審」或「未審」；改稿細節與待拍板事項見 `docs/handoff/20261214-column-rewrite/README.md`。

- [ ] `91fbcc3` · Rust 學習日誌 1：所有權，從一個工程師的直覺出發 · `rust-log-1-ownership`（原審過 2026-12-12；2026-12-14 已改寫或補圖，需重審）
- [ ] `dec7748` · 改文件不該重建 image：我想怎麼在小團隊推 CI/CD · `ci-cd-for-small-teams`（原審過 2026-12-12；2026-12-14 依站長審核清單改為未審）
- [x] `428221c` · 最好的實作不是最完美的：我學到的 trade-off · `tradeoff-not-perfection` · 審過 2026-12-09（2026-12-14 已改寫或補圖，需重審）
- [x] `d88b0f4` · 先垂直，再水平：架構像蓋房子，一層一層來 · `vertical-then-horizontal` · 審過 2026-12-11（2026-12-14 已改寫或補圖，需重審）
- [x] `035759b` · 刻意留下的技術債：我目前懂到哪裡 · `tech-debt-deliberate` · 審過 2026-12-11（2026-12-14 已改寫或補圖，需重審）
- [ ] `88c2c0a` · 範例筆記：精選筆記長這樣 · `sample-note`
- [ ] `95f2b70` · 範例筆記：只有中文的一篇 · `sample-note-zh`

## 專欄：從報表腳本到研究資料平台（`research-data-platform`）

- [ ] `ef502d1` · 人做的步驟也是節點：只用檔案交接的工作流引擎 · `col-dp-1-workflow`（2026-12-14 已改寫或補圖，需重審）
- [ ] `c2fb57d` · 每個輸入埠一把鎖：不預測筆數的資料契約閘門 · `col-dp-2-contract-gate`（2026-12-14 已改寫或補圖，需重審）
- [ ] `703592d` · 平台、零相依 SDK，和兩位同事的四個 repo · `col-dp-3-plugin-sdk`（2026-12-14 已改寫或補圖，需重審）
- [ ] `94d657b` · 一個人加很多個 agent：規矩寫在哪、誰能合併、怎麼知道沒做壞 · `col-dp-4-ai-lanes`（2026-12-14 已改寫或補圖，需重審）
- [ ] `9cdf6f0` · 一個 job 的一生：模組化單體、worker 進程池、走檔案的事件流 · `col-dp-5-job-platform`（新篇 2026-12-14，未審）
- [ ] `6bd4b4e` · 平台上只有兩條會寫東西的路：十一道防線、只新增、刪得掉是紅燈 · `col-dp-7-write-paths`（新篇 2026-12-14，未審）
- [ ] `893e7ca` · 人工確認也是平台的一頁：第三次案例才萃取、六個裁決、Excel 來回的三方比對 · `col-dp-8-human-check`（新篇 2026-12-14，未審）
- [ ] `3af22a6` · 沒有 CI 也能搬二十幾支舊程式：golden parity 的兩種標準、有理由的差異、項數不能變少 · `col-dp-9-parity`（新篇 2026-12-14，未審）

## 專欄：AI 協作的工程方法（`ai-engineering-method`）

- [ ] `c73e351` · 我怎麼指揮 coding agent · `how-i-direct-coding-agents`（2026-12-14 已改寫或補圖，需重審）
- [ ] `d046807` · 一個 worktree 一個 agent：我怎麼讓多 agent 開發不互撞 · `one-worktree-per-agent`（2026-12-14 已改寫或補圖，需重審）
- [ ] `e92434b` · 一個主 session 加一群 agent：這個網站的 git 歷史長什麼樣 · `parallel-agents-git-history`
- [ ] `450dd6c` · 閘門比 agent 數量重要 · `gates-over-agent-count`（2026-12-14 已改寫或補圖，需重審）
- [ ] `79487bd` · 自己寫 agent loop 之後，我才懂框架在藏什麼 · `own-agent-loop`（2026-12-14 已改寫或補圖，需重審）
- [ ] `2a58abb` · 精選筆記：Context engineering 的五個要點 · `curated-context-engineering`（2026-12-14 已改寫或補圖，需重審）
- [ ] `f427fec` · 加機制前的三題：一個人帶很多 agent 時，煞車怎麼設計 · `mechanism-brake-three-questions`（新篇 2026-12-14，未審）
- [ ] `4861eb6` · 驗收不是跑綠：97% 由 agent 提交之後，我驗的是什麼 · `acceptance-is-not-green`（新篇 2026-12-14，未審）

## 專欄：讓 AI 更好用：從 SDK 到 harness（`ai-harness`）

- [ ] `2f43d42` · 起點：一個把各家 LLM API 收成一套的 SDK · `col-ai-1-sdk`（2026-12-14 已改寫或補圖，需重審）
- [ ] `d565a4d` · 訂閱當 API：借官方 CLI 的登入，呼叫 Claude／ChatGPT／Copilot · `col-ai-2-login`（2026-12-14 已改寫或補圖，需重審）
- [ ] `b51142b` · 額度用完之後：讓 session 自己接回去 · `col-ai-3-timer`（2026-12-14 已改寫或補圖，需重審）
- [ ] `f8dbfe8` · 少一點機制，夠不夠用：一個刻意不加東西的 Claude Code harness 實驗 · `col-ai-4-mvp`（2026-12-14 已改寫或補圖，需重審）
- [ ] `379ee64` · 收成一套系統：給別人用的工具鏈 · `col-ai-5-system`（2026-12-14 已改寫或補圖，需重審）

## 專欄：為什麼要懂設計模式：從做到、做穩到團隊不壞（`dp-practice`）

- [ ] `b8def26` · 三種「做完」：做到、做穩、團隊不壞 · `col-dpp-1-three-levels`（2026-12-14 已改寫或補圖，需重審）
- [ ] `eee6c81` · 原則不是清單：SOLID、三次法則、MVC，還有 MVCC · `col-dpp-2-principles`（2026-12-14 已改寫或補圖，需重審）
- [ ] `787dae9` · 物件什麼時候死：Python、C++、C# 與模式的生命週期 · `col-dpp-3-lifetime`（2026-12-14 已改寫或補圖，需重審）
- [ ] `e21f468` · 一個函式、一個字典：事件、資料、函式驅動，以及不用模式的時候 · `col-dpp-4-drivers`（2026-12-14 已改寫或補圖，需重審）
- [ ] `79f1717` · 實務上的問題：過度設計、可測試性、團隊讀不讀得懂 · `col-dpp-5-practice`（2026-12-14 已改寫或補圖，需重審）

## 專欄：設計模式圖鑑：遇到什麼情境，該想到哪個 pattern（`dp-atlas`）

- [ ] `8c3c3ce` · 怎麼用這本圖鑑：從痛點走到 pattern 的總流程 · `col-dpa-1-map`
- [ ] `5984c4a` · 建立型：誰來決定要產生哪個物件 · `col-dpa-2-creational`
- [ ] `d4fbaec` · 結構型：接起來、包起來、組起來 · `col-dpa-3-structural`
- [ ] `9b94701` · 行為型：行為怎麼換、請求怎麼傳、物件怎麼溝通 · `col-dpa-4-behavioral`
- [ ] `2d074b2` · GoF 之外：事件匯流排、Repository、Unit of Work 與韌性 · `col-dpa-5-beyond`
- [ ] `8ae80bd` · 長得像的 pattern：一個問題分出來，再談組合 · `col-dpa-6-lookalikes`

## 專欄：接手一套不敢動的舊系統（`legacy-modernization`）

- [ ] `f61c075` · 先編號、先救唯一副本，再談重寫：盤點一套 16 萬行的舊系統 · `col-lm-1-inventory`（2026-12-14 已改寫或補圖，需重審）
- [ ] `e07bcce` · 沒有測試的舊系統，標準答案從哪裡來：無畫面產生器與跨語言逐格比對 · `col-lm-2-oracle`（2026-12-14 已改寫或補圖，需重審）
- [ ] `fc82881` · 近三百個分析選項，其實是 9 個操作：一份還沒實作的規格 · `col-lm-3-spec`（2026-12-14 已改寫或補圖，需重審）
- [ ] `fbba5d0` · 八萬條布林式逐字搬：規則語言、815,065／815,111，和 48 分鐘變 15 秒 · `col-lm-4-rule-core`（新篇 2026-12-14，未審）
- [ ] `257259f` · 下架不是刪除、凍結要寫條件：替換舊系統時，順序本身就是方法 · `col-lm-6-strangler-order`（新篇 2026-12-14，未審）

## 專欄：兩個機構名是不是同一個（`entity-resolution`）

- [ ] `d605ae2` · 從模型實驗到可解釋的規則：機構名稱比對的起點 · `col-er-1-rules`（2026-12-14 已改寫或補圖，需重審）
- [ ] `09278f6` · 20 段階梯與一萬筆判定：確定的自動配，模糊的交給 LLM，有疑慮的才給人 · `col-er-2-ladder`（2026-12-14 已改寫或補圖，需重審）
- [ ] `cb7d36b` · 兩個空白格以滿分配對成功：把名稱比對抽成共用函式庫之後 · `col-er-3-library`（2026-12-14 已改寫或補圖，需重審）
- [ ] `53a1b7c` · 122 億對做不完：字首分桶、桶內比對、並查集收尾 · `col-er-4-patent-bucketing`（新篇 2026-12-14，未審）
- [ ] `4dce650` · 讓共同作者替你作證：候選、綁定、驗證三件組與逐年回溯 · `col-er-5-na-refilling`（新篇 2026-12-14，未審）
- [ ] `393b65b` · 231 億對：先算 ETA 再動手，從估 2,615 天到估 9 天 · `col-er-6-231-billion`（新篇 2026-12-14，未審）
- [ ] `ee46b9a` · 權控表為什麼難自動化：一張表管三件事 · `col-er-7-why-authority-is-hard`（新篇 2026-12-14，未審）
- [ ] `0a97c25` · 一年後對照教科書：我多做了什麼、沒做什麼 · `col-er-8-what-i-later-learned`（新篇 2026-12-14，未審）
- [ ] `9bec519` · 五條比對流程收成一條產線，而且每一條逐格不變 · `col-er-9-aca-core`（新篇 2026-12-14，未審）
- [ ] `e4d9cb5` · 18 萬條配不到的地址裡，七成二是字典沒有：餵字典比改演算法重要 · `col-er-10-dictionary-gap`（新篇 2026-12-14，未審）
- [ ] `c6bdde9` · 九步停四次變成只停一次：三支功能一行不改的外殼 · `col-er-11-one-stop`（新篇 2026-12-14，未審）

## 專欄：伺服器與服務架構（`servers-and-services`）

- [ ] `a35d983` · 把實驗室伺服器重架成單一入口：設計做完了，重架還沒走完 · `lab-server-rebuild`（2026-12-14 已改寫或補圖，需重審）
- [ ] `bec8212` · 把自己的模型接出去：通道、加密、中繼各換到什麼 · `local-llm-behind-a-tunnel`（2026-12-14 已改寫或補圖，需重審）
- [ ] `1f6f2c8` · 給下一個人的手冊怎麼寫：六階段、一支腳本五模式、每階段先驗再走 · `server-setup-notes`（新篇 2026-12-14，未審）

## 專欄：把運氣和 alpha 分開（`quant-validation`）

- [ ] `31e6d32` · 107 個變體，走完七關的只有 1 個：成敗條件先寫死的驗證階梯 · `col-qv-1-ladder`（2026-12-14 已改寫或補圖，需重審）
- [ ] `75be181` · 唯一為正的那一格不存在：假陽性解剖，與逐位元對照的新回測核心 · `col-qv-2-autopsy`（2026-12-14 已改寫或補圖，需重審）
- [ ] `c5b4c9d` · 訊號在收盤才存在，成交就不能早於收盤：三種成交模式，與為什麼預設用最保守的那一種 · `col-qv-0-exec-modes`（新篇 2026-12-14，未審）
- [ ] `ee52b6c` · 沒有記憶的研究者怎麼記帳：路線→格→策略→變體四層、數字只准程式寫、一條路線一個 worktree · `col-qv-3-research-ledger`（新篇 2026-12-14，未審）
- [ ] `45ba593` · 路線不能改核心，只能開需求單：三種角色、版本號代表數字變了沒、27 張單收成三個大版 · `col-qv-4-change-requests`（新篇 2026-12-14，未審）
- [ ] `1a587cd` · 三個被收掉的實驗室：老指標、市場假說、舊邊界，三個負結果，與同一個假陽性的三次出現 · `col-qv-8-old-lab-negatives`（新篇 2026-12-14，未審）

## 專欄：Infinity Treeview：一個 Tkinter 虛擬表格（`infinity-treeview`）

- [ ] `e2434d1` · 只建畫面上那幾格：Infinity Treeview 怎麼設計 · `col-itv-1-design`（2026-12-14 已改寫或補圖，需重審）
- [ ] `cdb9fba` · 我是第一個嗎？Tkinter 虛擬表格的前人與一份誠實比較 · `col-itv-2-landscape`（2026-12-14 已改寫或補圖，需重審）
- （系列簡介已改：補上第三篇規劃、狀態改為連載中，需重審；第三篇 `col-itv-3-cython` 還是規劃中，列在最後「規劃中」）

## 專欄：ACA：我第一次把多個 pattern 組在一起（`aca`）

- [ ] `deb21d0` · ACA 是什麼，以及為什麼這次我想把 pattern 用對 · `col-aca-1-why`（2026-12-14 已改寫或補圖，需重審）
- [ ] `341b193` · 四個區塊怎麼知道彼此變了：FSM 加 Event Bus · `col-aca-2-fsm-bus`（2026-12-14 已改寫或補圖，需重審）
- [ ] `8b70626` · 讓畫面被一份 JSON 開：Command、Factory 與一個會輪詢的 Runner · `col-aca-3-command`（2026-12-14 已改寫或補圖，需重審）
- [ ] `59e037c` · 規則是一棵樹：Composite、Strategy 與被注入的 Context · `col-aca-4-rule-tree`（2026-12-14 已改寫或補圖，需重審）
- [ ] `9f3aad9` · 把表格畫乾淨：虛擬捲動、Mixin 疊疊樂，到一年後的重寫 · `col-aca-5-treeview`（2026-12-14 已改寫或補圖，需重審）
- [ ] `c19f126` · 當時的取捨與現在的取捨：一張總表 · `col-aca-6-retro`（2026-12-14 已改寫或補圖，需重審）

## 專欄：屎山地圖：從爛 code 反向收斂（`scrap-map`）

- [ ] `07777be` · 屎山地圖（一）：用爛 code 反向畫出架構的邊界 · `col-scrap-1-reverse`（2026-12-14 已改寫或補圖，需重審）

## 專欄：壞味道與負面寫法（`smell-series`）

- [x] `8972059` · 壞味道與負面寫法：技術債也不該是爛到極點的程式 · `smell-and-debt-tools`（已改寫，需重審；2026-12-14 補圖） · 審過 2026-12-14
- [x] `a3c91e7` · 團隊裡常見的幾種習慣：負面寫法是怎麼累積的 · `smell-2-team-habits`（2026-12-14 已改寫或補圖，需重審） · 審過 2026-12-14
- [x] `5be0d42` · 進階語法與設計模式的誤用：抽象先於需求 · `smell-3-pattern-misuse`（2026-12-14 已改寫或補圖，需重審） · 審過 2026-12-14

## 專欄：交易模擬器：前端是畫筆，後端是下筆的人（`trading-simulator`）

- [ ] `7c92da4` · 大的丟掉重建，小的才增量：交易模擬器的快照協定與 (ts, price) 定位 · `col-sim-1-snapshot-protocol`（新篇 2026-12-14，未審）
- [ ] `b1e30b1` · 一根 K 棒只有四個數字：tick 路徑的鐵律、三個週期與永遠不利的滑價 · `col-sim-2-tick-path-rules`（新篇 2026-12-14，未審）
- [ ] `79f8cd6` · 註冊表是普通物件，測試當編譯器：三個註冊表與 4 步精靈 · `col-sim-3-registries-and-wizard`（新篇 2026-12-14，未審）

## 規劃中（不用審）

- `035f125` · Agent 架構怎麼設計？ · `agent-architecture`
- `f1ca1a0` · MCP 是什麼、怎麼把自己的工具接上去？ · `mcp-basics`
- `473282e` · 設計模式要怎麼學？一條學習路線 · `design-patterns-path`
- `aa99e3a` · 遇過的 bug 與怎麼解 · `bugs-met`
- `d3ab2b7` · 我在專案裡用的幾個做法 · `conventions`
- `0dec995` · 好用的工具 · `useful-tools`
- `b7e41c9` · 延伸研究：Cython 與 .pyd 能替 Tkinter 表格加速多少？ · `col-itv-3-cython`
