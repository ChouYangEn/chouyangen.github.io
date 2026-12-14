# 系列與單篇索引

> 📚 紀錄｜讀者：接手專欄改稿的人與 agent｜3 分鐘
>
> 建立：2026-12-14｜最後更新：2026-12-14。資料來源：`data/columns.json`、`data/posts.json`（分支 `claude/laughing-heisenberg-hmihyr`，產生時 HEAD `2335ff1`）。hash＝posts.json 的 `hash` 欄（多數＝sha1(id) 前 7 碼；不相等的 4 篇列在文末）。只列事實。

系列 14 個；文章 86 篇。

## 系列總表

| # | 系列 id | 標題 | 集數 | place | status |
|---|---|---|---|---|---|
| 1 | `research-data-platform` | 從報表腳本到研究資料平台 | 8 | column（未設，預設 column） | ongoing |
| 2 | `ai-engineering-method` | AI 協作的工程方法 | 8 | column（未設，預設 column） | ongoing |
| 3 | `ai-harness` | 讓 AI 更好用：從 SDK 到 harness | 5 | column（未設，預設 column） | ongoing |
| 4 | `dp-practice` | 為什麼要懂設計模式：從做到、做穩到團隊不壞 | 5 | writing | done |
| 5 | `dp-atlas` | 設計模式圖鑑：遇到什麼情境，該想到哪個 pattern | 6 | writing | done |
| 6 | `legacy-modernization` | 接手一套不敢動的舊系統 | 5 | column（未設，預設 column） | ongoing |
| 7 | `entity-resolution` | 兩個機構名是不是同一個 | 11 | column（未設，預設 column） | ongoing |
| 8 | `servers-and-services` | 伺服器與服務架構 | 3 | column（未設，預設 column） | ongoing |
| 9 | `quant-validation` | 把運氣和 alpha 分開 | 6 | column（未設，預設 column） | ongoing |
| 10 | `infinity-treeview` | Infinity Treeview：一個 Tkinter 虛擬表格 | 3 | column（未設，預設 column） | ongoing |
| 11 | `aca` | ACA：我第一次把多個 pattern 組在一起 | 6 | column（未設，預設 column） | done |
| 12 | `scrap-map` | 屎山地圖：從爛 code 反向收斂 | 1 | writing | ongoing |
| 13 | `smell-series` | 壞味道與負面寫法 | 3 | writing | ongoing |
| 14 | `trading-simulator` | 交易模擬器：前端是畫筆，後端是下筆的人 | 3 | column（未設，預設 column） | ongoing |

## `research-data-platform`：從報表腳本到研究資料平台

place：column｜集數：8

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-dp-1-workflow` | `ef502d1` | 人做的步驟也是節點：只用檔案交接的工作流引擎 |
| 2 | `col-dp-2-contract-gate` | `c2fb57d` | 每個輸入埠一把鎖：不預測筆數的資料契約閘門 |
| 3 | `col-dp-3-plugin-sdk` | `703592d` | 平台、零相依 SDK，和兩位同事的四個 repo |
| 4 | `col-dp-4-ai-lanes` | `94d657b` | 一個人加很多個 agent：規矩寫在哪、誰能合併、怎麼知道沒做壞 |
| 5 | `col-dp-5-job-platform` | `9cdf6f0` | 一個 job 的一生：模組化單體、worker 進程池、走檔案的事件流 |
| 6 | `col-dp-7-write-paths` | `6bd4b4e` | 平台上只有兩條會寫東西的路：十一道防線、只新增、刪得掉是紅燈 |
| 7 | `col-dp-8-human-check` | `893e7ca` | 人工確認也是平台的一頁：第三次案例才萃取、六個裁決、Excel 來回的三方比對 |
| 8 | `col-dp-9-parity` | `3af22a6` | 沒有 CI 也能搬二十幾支舊程式：golden parity 的兩種標準、有理由的差異、項數不能變少 |

## `ai-engineering-method`：AI 協作的工程方法

place：column｜集數：8

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `how-i-direct-coding-agents` | `c73e351` | 我怎麼指揮 coding agent |
| 2 | `one-worktree-per-agent` | `d046807` | 一個 worktree 一個 agent：我怎麼讓多 agent 開發不互撞 |
| 3 | `parallel-agents-git-history` | `e92434b` | 一個主 session 加一群 agent：這個網站的 git 歷史長什麼樣 |
| 4 | `gates-over-agent-count` | `450dd6c` | 閘門比 agent 數量重要 |
| 5 | `own-agent-loop` | `79487bd` | 自己寫 agent loop 之後，我才懂框架在藏什麼 |
| 6 | `curated-context-engineering` | `2a58abb` | 精選筆記：Context engineering 的五個要點 |
| 7 | `mechanism-brake-three-questions` | `f427fec` | 加機制前的三題：一個人帶很多 agent 時，煞車怎麼設計 |
| 8 | `acceptance-is-not-green` | `4861eb6` | 驗收不是跑綠：97% 由 agent 提交之後，我驗的是什麼 |

## `ai-harness`：讓 AI 更好用：從 SDK 到 harness

place：column｜集數：5

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-ai-1-sdk` | `2f43d42` | 起點：一個把各家 LLM API 收成一套的 SDK |
| 2 | `col-ai-2-login` | `d565a4d` | 訂閱當 API：借官方 CLI 的登入，呼叫 Claude／ChatGPT／Copilot |
| 3 | `col-ai-3-timer` | `b51142b` | 額度用完之後：到點替我把卡住的對話接回去 |
| 4 | `col-ai-4-mvp` | `f8dbfe8` | 少一點機制，夠不夠用：不需要 DAG，缺的是權限與收尾 |
| 5 | `col-ai-5-system` | `379ee64` | 五個專案放在一起：哪些真的接上了、還欠什麼 |

## `dp-practice`：為什麼要懂設計模式：從做到、做穩到團隊不壞

place：writing｜集數：5

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-dpp-1-three-levels` | `b8def26` | 三種「做完」：做到、做穩、團隊不壞 |
| 2 | `col-dpp-2-principles` | `eee6c81` | 原則不是清單：SOLID、三次法則、MVC 各自在問什麼 |
| 3 | `col-dpp-3-lifetime` | `787dae9` | 物件什麼時候死：Python、C++、C# 與模式的生命週期 |
| 4 | `col-dpp-4-drivers` | `e21f468` | 一個函式、一個字典：事件、資料、函式驅動，以及不用模式的時候 |
| 5 | `col-dpp-5-practice` | `79f1717` | 實務上的問題：過度設計、可測試性、團隊讀不讀得懂 |

## `dp-atlas`：設計模式圖鑑：遇到什麼情境，該想到哪個 pattern

place：writing｜集數：6

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-dpa-1-map` | `8c3c3ce` | 怎麼用這本圖鑑：從痛點走到 pattern 的總流程 |
| 2 | `col-dpa-2-creational` | `5984c4a` | 建立型：誰來決定要產生哪個物件 |
| 3 | `col-dpa-3-structural` | `d4fbaec` | 結構型：接起來、包起來、組起來 |
| 4 | `col-dpa-4-behavioral` | `9b94701` | 行為型：行為怎麼換、請求怎麼傳、物件怎麼溝通 |
| 5 | `col-dpa-5-beyond` | `2d074b2` | GoF 之外：事件匯流排、Repository、Unit of Work 與韌性 |
| 6 | `col-dpa-6-lookalikes` | `8ae80bd` | 長得像的 pattern：一個問題分出來，再談組合 |

## `legacy-modernization`：接手一套不敢動的舊系統

place：column｜集數：5

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-lm-1-inventory` | `f61c075` | 先編號、先救唯一副本，再談重寫：盤點一套 16 萬行的舊系統 |
| 2 | `col-lm-2-oracle` | `e07bcce` | 沒有測試的舊系統，標準答案從哪裡來：無畫面產生器與跨語言逐格比對 |
| 3 | `col-lm-3-spec` | `fc82881` | 近三百個分析選項，其實是 9 個操作：一份還沒實作的規格 |
| 4 | `col-lm-4-rule-core` | `fbba5d0` | 八萬條布林式逐字搬：規則語言、815,065／815,111，和 48 分鐘變 15 秒 |
| 5 | `col-lm-6-strangler-order` | `257259f` | 下架不是刪除、凍結要寫條件：替換舊系統時，順序本身就是方法 |

## `entity-resolution`：兩個機構名是不是同一個

place：column｜集數：11

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-er-1-rules` | `d605ae2` | 從模型實驗到可解釋的規則：機構名稱比對的起點 |
| 2 | `col-er-4-patent-bucketing` | `53a1b7c` | 122 億對做不完：字首分桶、桶內比對、並查集收尾 |
| 3 | `col-er-5-na-refilling` | `4dce650` | 讓共同作者替你作證：候選、綁定、驗證三件組與逐年回溯 |
| 4 | `col-er-2-ladder` | `09278f6` | 20 段階梯與一萬筆判定：確定的自動配，模糊的交給 LLM，有疑慮的才給人 |
| 5 | `col-er-6-231-billion` | `393b65b` | 231 億對：先算 ETA 再動手，從估 2,615 天到估 9 天 |
| 6 | `col-er-7-why-authority-is-hard` | `ee46b9a` | 權控表為什麼難自動化：一張表管三件事 |
| 7 | `col-er-3-library` | `cb7d36b` | 兩個空白格以滿分配對成功：把名稱比對抽成共用函式庫之後 |
| 8 | `col-er-8-what-i-later-learned` | `0a97c25` | 一年後對照教科書：我多做了什麼、沒做什麼 |
| 9 | `col-er-9-aca-core` | `9bec519` | 五條比對流程收成一條產線，而且每一條逐格不變 |
| 10 | `col-er-10-dictionary-gap` | `e4d9cb5` | 18 萬條配不到的地址裡，七成二是字典沒有：餵字典比改演算法重要 |
| 11 | `col-er-11-one-stop` | `c6bdde9` | 九步停四次變成每段只停一次：三支功能一行不改的外殼 |

## `servers-and-services`：伺服器與服務架構

place：column｜集數：3

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `lab-server-rebuild` | `a35d983` | 把實驗室伺服器重架成單一入口：存取控制驗過了，完整重架與還原還沒走 |
| 2 | `local-llm-behind-a-tunnel` | `bec8212` | 把自己的模型接出去：通道、加密、中繼各換到什麼 |
| 3 | `server-setup-notes` | `1f6f2c8` | 給下一個人的手冊怎麼寫：六階段、一支腳本五模式、每階段先驗再走 |

## `quant-validation`：把運氣和 alpha 分開

place：column｜集數：6

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-qv-0-exec-modes` | `c5b4c9d` | 訊號在收盤才存在，成交就不能早於收盤：三種成交模式，與為什麼預設用最保守的那一種 |
| 2 | `col-qv-1-ladder` | `31e6d32` | 107 個變體，走完七關的只有 1 個：成敗條件先寫死的驗證階梯 |
| 3 | `col-qv-2-autopsy` | `75be181` | 唯一為正的那一格不存在：假陽性解剖，與逐位元對照的新回測核心 |
| 4 | `col-qv-3-research-ledger` | `ee52b6c` | 沒有記憶的研究者怎麼記帳：路線→格→策略→變體四層、數字只准程式寫、一條路線一個 worktree |
| 5 | `col-qv-4-change-requests` | `45ba593` | 路線不能改核心，只能開需求單：三種角色、版本號代表數字變了沒、27 張單收成三個大版 |
| 6 | `col-qv-8-old-lab-negatives` | `1a587cd` | 三個被收掉的實驗室：老指標、市場假說、舊邊界，三個負結果，與同一個假陽性的三次出現 |

## `infinity-treeview`：Infinity Treeview：一個 Tkinter 虛擬表格

place：column｜集數：3

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-itv-1-design` | `e2434d1` | 列再多也不卡的桌面表格：Infinity Treeview 只建畫面上那幾格 |
| 2 | `col-itv-2-landscape` | `cdb9fba` | 我是第一個嗎？Tkinter 虛擬表格的前人與一份誠實比較 |
| 3 | `col-itv-3-cython` | `b7e41c9` | 延伸研究：Cython 與 .pyd 能替 Tkinter 表格加速多少？ |

## `aca`：ACA：我第一次把多個 pattern 組在一起

place：column｜集數：6

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-aca-1-why` | `deb21d0` | ACA 是什麼，以及為什麼這次我想把 pattern 用對 |
| 2 | `col-aca-2-fsm-bus` | `341b193` | 四個區塊怎麼知道彼此變了：FSM 加 Event Bus |
| 3 | `col-aca-3-command` | `8b70626` | 讓畫面被一份 JSON 開：Command、Factory 與一個會輪詢的 Runner |
| 4 | `col-aca-4-rule-tree` | `59e037c` | 規則是一棵樹：Composite、Strategy 與被注入的 Context |
| 5 | `col-aca-5-treeview` | `9f3aad9` | 把表格畫乾淨：虛擬捲動、Mixin 疊疊樂，到一年後的重寫 |
| 6 | `col-aca-6-retro` | `c19f126` | 當時的取捨與現在的取捨：一張總表 |

## `scrap-map`：屎山地圖：從爛 code 反向收斂

place：writing｜集數：1

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-scrap-1-reverse` | `07777be` | 屎山地圖（一）：用爛 code 反向畫出架構的邊界 |

## `smell-series`：壞味道與負面寫法

place：writing｜集數：3

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `smell-and-debt-tools` | `8972059` | 壞味道與負面寫法：技術債也不該是爛到極點的程式 |
| 2 | `smell-2-team-habits` | `a3c91e7` | 團隊裡常見的幾種習慣：負面寫法是怎麼累積的 |
| 3 | `smell-3-pattern-misuse` | `5be0d42` | 進階語法與設計模式的誤用：抽象先於需求 |

## `trading-simulator`：交易模擬器：前端是畫筆，後端是下筆的人

place：column｜集數：3

| 集 | id | hash | 標題 |
|---|---|---|---|
| 1 | `col-sim-1-snapshot-protocol` | `7c92da4` | 大的丟掉重建，小的才增量：交易模擬器的快照協定與 (ts, price) 定位 |
| 2 | `col-sim-2-tick-path-rules` | `b1e30b1` | 一根 K 棒只有四個數字：tick 路徑的鐵律、三個週期與永遠不利的滑價 |
| 3 | `col-sim-3-registries-and-wizard` | `79f8cd6` | 註冊表是普通物件，測試當編譯器：三個註冊表與 4 步精靈 |

## 單篇文章（不屬任何系列）

共 13 篇。

| # | id | hash | kind | status | 標題 |
|---|---|---|---|---|---|
| 1 | `rust-log-1-ownership` | `91fbcc3` | article | published | Rust 學習日誌 1：所有權，從一個工程師的直覺出發 |
| 2 | `tech-debt-deliberate` | `035759b` | article | published | 刻意留下的技術債：我目前懂到哪裡 |
| 3 | `vertical-then-horizontal` | `d88b0f4` | article | published | 先垂直，再水平：架構像蓋房子，一層一層來 |
| 4 | `ci-cd-for-small-teams` | `dec7748` | article | published | 改文件不該重建 image：我想怎麼在小團隊推 CI/CD |
| 5 | `tradeoff-not-perfection` | `428221c` | article | published | 最好的實作不是最完美的：我學到的 trade-off |
| 6 | `sample-note` | `88c2c0a` | note | published | 範例筆記：精選筆記長這樣 |
| 7 | `sample-note-zh` | `95f2b70` | note | published | 範例筆記：只有中文的一篇 |
| 8 | `agent-architecture` | `035f125` | article | planned | Agent 架構怎麼設計？ |
| 9 | `mcp-basics` | `f1ca1a0` | tutorial | planned | MCP 是什麼、怎麼把自己的工具接上去？ |
| 10 | `design-patterns-path` | `473282e` | article | planned | 設計模式要怎麼學？一條學習路線 |
| 11 | `bugs-met` | `aa99e3a` | tutorial | planned | 遇過的 bug 與怎麼解 |
| 12 | `conventions` | `d3ab2b7` | article | planned | 我在專案裡用的幾個做法 |
| 13 | `useful-tools` | `0dec995` | article | planned | 好用的工具 |

## 資料不一致（自動檢查）

- col-itv-3-cython：posts.json hash b7e41c9 ≠ sha1 前 7 碼 63b71b5
- col-scrap-1-reverse：posts.json hash 07777be ≠ sha1 前 7 碼 76d6a43
- smell-2-team-habits：posts.json hash a3c91e7 ≠ sha1 前 7 碼 36b1654
- smell-3-pattern-misuse：posts.json hash 5be0d42 ≠ sha1 前 7 碼 244e24f
