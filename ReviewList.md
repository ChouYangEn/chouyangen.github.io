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

- [x] `91fbcc3` · Rust 學習日誌 1：所有權，從一個工程師的直覺出發 · `rust-log-1-ownership` · 審過 2026-12-12
- [x] `dec7748` · 改文件不該重建 image：我想怎麼在小團隊推 CI/CD · `ci-cd-for-small-teams` · 審過 2026-12-12
- [ ] `8972059` · 壞味道與負面寫法：技術債也不該是爛到極點的程式 · `smell-and-debt-tools`（已改寫，需重審）
- [x] `428221c` · 最好的實作不是最完美的：我學到的 trade-off · `tradeoff-not-perfection` · 審過 2026-12-09
- [x] `d88b0f4` · 先垂直，再水平：架構像蓋房子，一層一層來 · `vertical-then-horizontal` · 審過 2026-12-11
- [x] `035759b` · 刻意留下的技術債：我目前懂到哪裡 · `tech-debt-deliberate` · 審過 2026-12-11
- [ ] `a3c91e7` · 團隊裡常見的幾種習慣：負面寫法是怎麼累積的 · `smell-2-team-habits`
- [ ] `5be0d42` · 進階語法與設計模式的誤用：抽象先於需求 · `smell-3-pattern-misuse`
- [ ] `88c2c0a` · 範例筆記：精選筆記長這樣 · `sample-note`
- [ ] `95f2b70` · 範例筆記：只有中文的一篇 · `sample-note-zh`

## 專欄：從報表腳本到研究資料平台（`research-data-platform`）

- [ ] `ef502d1` · 人做的步驟也是節點：只用檔案交接的工作流引擎 · `col-dp-1-workflow`
- [ ] `c2fb57d` · 每個輸入埠一把鎖：不預測筆數的資料契約閘門 · `col-dp-2-contract-gate`
- [ ] `703592d` · 平台、零相依 SDK，和兩位同事的四個 repo · `col-dp-3-plugin-sdk`
- [ ] `94d657b` · 一個人加很多個 agent：規矩寫在哪、誰能合併、怎麼知道沒做壞 · `col-dp-4-ai-lanes`

## 專欄：AI 協作的工程方法（`ai-engineering-method`）

- [ ] `c73e351` · 我怎麼指揮 coding agent · `how-i-direct-coding-agents`
- [ ] `d046807` · 一個 worktree 一個 agent：我怎麼讓多 agent 開發不互撞 · `one-worktree-per-agent`
- [ ] `e92434b` · 一個主 session 加一群 agent：這個網站的 git 歷史長什麼樣 · `parallel-agents-git-history`
- [ ] `450dd6c` · 閘門比 agent 數量重要 · `gates-over-agent-count`
- [ ] `79487bd` · 自己寫 agent loop 之後，我才懂框架在藏什麼 · `own-agent-loop`
- [ ] `2a58abb` · 精選筆記：Context engineering 的五個要點 · `curated-context-engineering`

## 專欄：讓 AI 更好用：從 SDK 到 harness（`ai-harness`）

- [ ] `2f43d42` · 起點：一個把各家 LLM API 收成一套的 SDK · `col-ai-1-sdk`
- [ ] `d565a4d` · 訂閱當 API：借官方 CLI 的登入，呼叫 Claude／ChatGPT／Copilot · `col-ai-2-login`
- [ ] `b51142b` · 額度用完之後：讓 session 自己接回去 · `col-ai-3-timer`
- [ ] `f8dbfe8` · 少一點機制，夠不夠用：一個刻意不加東西的 Claude Code harness 實驗 · `col-ai-4-mvp`
- [ ] `379ee64` · 收成一套系統：給別人用的工具鏈 · `col-ai-5-system`

## 專欄：為什麼要懂設計模式：從做到、做穩到團隊不壞（`dp-practice`）

- [ ] `b8def26` · 三種「做完」：做到、做穩、團隊不壞 · `col-dpp-1-three-levels`
- [ ] `eee6c81` · 原則不是清單：SOLID、三次法則、MVC，還有 MVCC · `col-dpp-2-principles`
- [ ] `787dae9` · 物件什麼時候死：Python、C++、C# 與模式的生命週期 · `col-dpp-3-lifetime`
- [ ] `e21f468` · 一個函式、一個字典：事件、資料、函式驅動，以及不用模式的時候 · `col-dpp-4-drivers`
- [ ] `79f1717` · 實務上的問題：過度設計、可測試性、團隊讀不讀得懂 · `col-dpp-5-practice`

## 專欄：設計模式圖鑑：遇到什麼情境，該想到哪個 pattern（`dp-atlas`）

- [ ] `8c3c3ce` · 怎麼用這本圖鑑：從痛點走到 pattern 的總流程 · `col-dpa-1-map`
- [ ] `5984c4a` · 建立型：誰來決定要產生哪個物件 · `col-dpa-2-creational`
- [ ] `d4fbaec` · 結構型：接起來、包起來、組起來 · `col-dpa-3-structural`
- [ ] `9b94701` · 行為型：行為怎麼換、請求怎麼傳、物件怎麼溝通 · `col-dpa-4-behavioral`
- [ ] `2d074b2` · GoF 之外：事件匯流排、Repository、Unit of Work 與韌性 · `col-dpa-5-beyond`
- [ ] `8ae80bd` · 長得像的 pattern：一個問題分出來，再談組合 · `col-dpa-6-lookalikes`

## 專欄：接手一套不敢動的舊系統（`legacy-modernization`）

- [ ] `f61c075` · 先編號、先救唯一副本，再談重寫：盤點一套 16 萬行的舊系統 · `col-lm-1-inventory`
- [ ] `e07bcce` · 沒有測試的舊系統，標準答案從哪裡來：無畫面產生器與跨語言逐格比對 · `col-lm-2-oracle`
- [ ] `fc82881` · 近三百個分析選項，其實是 9 個操作：一份還沒實作的規格 · `col-lm-3-spec`

## 專欄：兩個機構名是不是同一個（`entity-resolution`）

- [ ] `d605ae2` · 從模型實驗到可解釋的規則：機構名稱比對的起點 · `col-er-1-rules`
- [ ] `09278f6` · 20 段階梯與一萬筆判定：確定的自動配，模糊的交給 LLM，有疑慮的才給人 · `col-er-2-ladder`
- [ ] `cb7d36b` · 兩個空白格以滿分配對成功：把名稱比對抽成共用函式庫之後 · `col-er-3-library`

## 專欄：伺服器與服務架構（`servers-and-services`）

- [ ] `a35d983` · 把實驗室伺服器重架成單一入口：設計做完了，重架還沒走完 · `lab-server-rebuild`
- [ ] `bec8212` · 把自己的模型接出去：通道、加密、中繼各換到什麼 · `local-llm-behind-a-tunnel`

## 專欄：把運氣和 alpha 分開（`quant-validation`）

- [ ] `31e6d32` · 107 個變體，走完七關的只有 1 個：成敗條件先寫死的驗證階梯 · `col-qv-1-ladder`
- [ ] `75be181` · 唯一為正的那一格不存在：假陽性解剖，與逐位元對照的新回測核心 · `col-qv-2-autopsy`

## 專欄：Infinity Treeview：一個 Tkinter 虛擬表格（`infinity-treeview`）

- [ ] `e2434d1` · 只建畫面上那幾格：Infinity Treeview 怎麼設計 · `col-itv-1-design`
- [ ] `cdb9fba` · 我是第一個嗎？Tkinter 虛擬表格的前人與一份誠實比較 · `col-itv-2-landscape`
- （系列簡介已改：補上第三篇規劃、狀態改為連載中，需重審）

## 規劃中（不用審）

- `035f125` · Agent 架構怎麼設計？ · `agent-architecture`
- `f1ca1a0` · MCP 是什麼、怎麼把自己的工具接上去？ · `mcp-basics`
- `473282e` · 設計模式要怎麼學？一條學習路線 · `design-patterns-path`
- `1f6f2c8` · 伺服器怎麼架？架設筆記 · `server-setup-notes`
- `aa99e3a` · 遇過的 bug 與怎麼解 · `bugs-met`
- `d3ab2b7` · 我在專案裡用的幾個做法 · `conventions`
- `0dec995` · 好用的工具 · `useful-tools`
- `b7e41c9` · 延伸研究：Cython 與 .pyd 能替 Tkinter 表格加速多少？ · `col-itv-3-cython`
