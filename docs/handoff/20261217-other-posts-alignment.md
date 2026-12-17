# 其他文章對齊主線：改了什麼、還要你決定什麼（2026-12-17）

主線＝訪客看得到的 17 篇：已審 13 篇（`col-dp-1～3`、`col-aca-1`、`col-aca-4`、`col-itv-1`、`col-lm-1～3`、`how-i-direct-coding-agents`、三篇單篇）＋待終審 4 篇（`col-dpi-1～4`）。
這一輪只動「未公開」的文章，讓它們跟主線的數字、名稱、說法對得上，方便你之後逐篇審。

- 沒動的：任何一篇的 `reviewed`、`ReviewList.md` 的記號、主線 17 篇的正文、`data/columns.json` 的系列簡介。
- 沒套用的：你還沒回答的必答題（#4、#5、#7～#17），只在下面列出現況。
- 檢查：`node tools/check-site.mjs` 印 `ok: 32 projects, 33 pages, 104 posts`；`node --test "tests/*.test.mjs"` 398 項、396 過、0 失敗、2 略過。

## 一、這一輪改了什麼（6 篇，中英同步；`col-dpi-5` 只有中文）

| 系列 | 文章 | 改了什麼 | 為什麼 |
|:--|:--|:--|:--|
| research-data-platform | `col-dp-4-ai-lanes` 第 1 段 | 「前三篇講的平台，是我一個人帶著很多個 AI agent 做出來的」→「平台這一側的程式是我一個人帶著……（同事的功能由他們自己寫、自己合併，上一篇講過）」 | 主線寫的是主要開發者、PR 由作者合併（`col-dp-3`）；原句讀起來像整個平台只有你一個人 |
| research-data-platform | `col-dp-9-parity` 最後一段 | 「同事的 repo 已經接得上，但同事版的工作流還沒切換」→ 改成 12 月 15 日六條報表工作流的報表產出段已換到同事自己宣告的版本、逐格 0 格不同、舊實作只標「即將移除」，並連到 `col-dp-3` | 原句跟 `col-dp-3`、`col-lm-3`（12/15 換線）直接矛盾 |
| data-platform-internals | `col-dpi-5-debts`「驗證到哪裡」第 1 點 | 補一句：67 份決策紀錄、101 支驗證腳本是 12 月中數的，所以比 `col-dp-4` 12 月 11 日前後的 65 份、99 支多一點 | 同一個平台兩篇數字不同，不註明日期會像矛盾 |
| legacy-modernization | `col-lm-6-strangler-order`「報表那一層」段尾 | 補一句：那張表是 10 月 20 日的樣子，報表線後來走到 12 月 15 日換線，見第三章 | 第三章（主線）已寫到換線；這篇只停在 10 月的快照，容易被讀成現況 |
| entity-resolution | `col-er-2-ladder` 第 3 段 | 「1,078 筆 commit 裡標 AI 協作的有 14 筆」→「`dev` 分支 707 個 commit 裡標 AI 協作的有 14 個」 | 主線 `col-aca-1` 寫 `dev` 分支 707 個 commit；`col-aca-6` 也寫 `dev` 上 14 個有 agent 署名。**請你確認**：如果 1,078 是「所有分支」的口徑，可以改回並寫明口徑 |
| ai-engineering-method | `mechanism-brake-three-questions`「證據一」 | 「12 種檢查器」後面加「這是當時的數字，到 12 月是 16 種」 | 主線 `col-dp-2`、`col-dpi-3` 寫 16 種 |

對應 commit：`5e01e31`（dp-4、dp-9、dpi-5）、`bcf9bce`（lm-6）、`71ca15c`（er-2、mechanism-brake）。

## 二、看過、沒有發現跟主線矛盾的

- research-data-platform：`col-dp-5`、`col-dp-7`、`col-dp-8`。單位都寫臺灣大學（同這個系列的公開三篇）；22 支、27 套件 32 案例（9 忠實／23 回歸）、18 條工作流等數字都跟主線一致。
- legacy-modernization：`col-lm-4`。815,111 條差 46 條、48 分鐘到 15 秒，跟 `col-lm-2` 一致；系列開頭與第三章的連結文字是現在的標題。
- aca：`col-aca-2`、`3`、`5`、`6`。707 個 commit、36 個清理策略（第 6 篇寫明後來變 37）、2025 年一個人手寫，都跟 `col-aca-1` 一致；前後篇連結正確。
- infinity-treeview：`col-itv-2`。0.04 秒／7.15 秒／2.8 毫秒／15 個測試都跟 `col-itv-1` 一致。
- entity-resolution：`col-er-1`、`3～11`。280 倍／28 倍、815,065／815,111、93% 配錯等跟 `col-aca-4`、`col-lm-2` 一致；上一篇／下一篇的連結照系列順序是對的。
- ai-engineering-method 其餘 6 篇、ai-harness 5 篇：四位同事、15 份報表、22 支（3／5／10／4）、納米比亞 NA、核准五次、107 場約 11% 都跟 `how-i-direct-coding-agents` 一致。
- servers-and-services、quant-two-roads、quant-validation：對主線只有連結、沒有重複的數字；量化兩個系列彼此的「107 個變體、走完七關 1 個」一致。
- 全部未公開文章都沒有「唯一開發者」「帶領／管理 N 人」這類說法。

沒有逐字讀的：`dp-practice`、`dp-atlas`、`agent-questions`、`trading-simulator`、`scrap-map`、`smell-series`、`rust-log-1-ownership`、`ci-cd-for-small-teams`（只用關鍵字掃過對主線的連結與數字，沒有命中）。

## 三、還要你決定的

### A. 主線文章自己的事（我沒動，照你的規定只列出）

1. **系列簡介跟公開範圍對不上**（`data/columns.json`，發佈後訪客看得到）：
   - data-platform-internals：「目前只有中文」，但 `col-dpi-1` 已有英文版。建議改「第一篇有英文版，其餘目前只有中文」。
   - infinity-treeview：「已刊出兩篇，第三篇規劃中」，但 `col-itv-2` 未公開，訪客只看得到一篇。建議等 `col-itv-2` 審完再一起公開，或先改成「第一篇已刊出」。
   - research-data-platform：「這個系列八篇」，公開的只有前三篇；其餘五篇訪客會看到淡色卡片還是完全看不到，請用無痕視窗確認一次。
2. **公開文章連到未公開文章**（訪客點了會看到「還在審稿中」）：`col-aca-1` 連 `col-er-2`、`col-er-6`、`col-dp-9` 與 entity-resolution 系列頁；`col-dp-1`、`col-dp-3` 連 `col-dp-4`；`col-lm-3` 連 `col-lm-4`、`col-lm-6`；`col-dpi-4` 連 `col-er-2`；`how-i-direct-coding-agents` 的地圖七篇全未公開，另連 `col-ai-4-mvp`、`col-dp-4`、`col-dp-9`。這不是錯誤，但決定了下面的審稿順序。
3. **必答題現況**（我對過正文）：
   - 看起來已經處理：#5（`col-dp-3` 現在寫「舊實作不再接任何工作流，標成即將移除，程式留著當退路」「之後另開的最後 3 筆，12 月 15 日時還在等他們合」）、#10 的④⑧（兩句在 `col-lm-1`、`col-lm-3` 已找不到）、#14（`col-itv-1` 已沒有「trade-off」小標）。請你在選單上把這三題標掉。
   - 還沒處理：#12（`col-aca-1` 第 3 行「當時教授堅決不使用 AI 相關技術」；`col-er-1` 第 57 行「這類問題不靠 AI 相關的技術，要用演算法來解」，兩篇目前說法一致）、#15（`col-aca-1`「這裡摘三件……一級權控全量重跑（26 萬條地址對 8.7 萬條規則）用的是 ACA 的規則樹」；`col-er-6` 自己寫那一輪是估 9 天的桌面工具規則樹、`col-er-7` 寫這條線後來凍結）、#7～#9、#11、#13。
4. **主線內部還沒統一的三件**（exam-compact 已列）：團隊人數（`col-dp-1`「開發團隊至少四個人」、`col-lm-1`「團隊五個人」、`how-i-direct`「四位同事在用」）；單位名稱（dp／lm／how 寫臺灣大學，dpi 寫某大學）；桌面工具行數（`col-lm-1`「四萬多行」對 `col-aca-1`「`src/` 約 24,000 行」）。未公開文章目前跟各自系列的寫法一致，你定案後我再一起改。

### B. 未公開文章，審的時候要你回答

| 文章 | 原文 | 問題 | 建議 |
|:--|:--|:--|:--|
| `col-er-2-ladder` | （已改）「`dev` 分支 707 個 commit 裡標 AI 協作的有 14 個」 | 原本是 1,078 筆，跟 `col-aca-1` 的 707 不同 | 確認 707 是對的；若 1,078 是全部分支，寫成「全部分支 1,078 筆，其中 `dev` 707」 |
| `col-dpi-5-debts` | （已改）「比……12 月 11 日前後數的 65 份、99 支多一點」 | 「12 月中」與「12 月 11 日前後」是我照 `col-dp-4` 的 ADR 欄（2026-12-11）和這個系列的成文日（12-16）推的 | 你確認日期；不對就把後半句刪掉 |
| `col-dpi-5-debts` | 「我在某大學研究資訊單位做的內部資料平台」 | 同系列寫某大學，dp 系列寫臺灣大學 | 等 A-4 定案 |
| `col-er-8-what-i-later-learned` | 「八篇照方法成形的順序是：[規則與分數](post:col-er-1-rules) → ……」 | `col-er-1` 已改成故事版總覽，不再是「規則與分數」一篇；跟 #11 有關 | #11 維持故事版的話，改成「[故事版總覽](post:col-er-1-rules)之外，七篇照方法成形的順序是……」 |
| `col-er-1-rules` | 第 53 行「我教它分辨大學和醫院，考試卻問它這兩張名片是不是同一個人的」；第 57 行同上 | #12、#13 未答 | 照舊選單的建議 |
| `col-dp-4-ai-lanes` | 「決策紀錄 65 份」「1,775 筆提交……1,721 筆」「12 月初……1,634 筆、1,592 筆」 | 履歷用的是 1,634 與 65；兩個數字文中都有日期，沒有矛盾 | 履歷引用時寫日期（12 月初 1,634；12-11 為 1,775） |
| `qtr-1`、`qtr-2`、`qtr-4` | `qtr-1` 第 19 行「我考慮過三種做法……」；`qtr-2` 第 37 行「三段式進場」；`qtr-4` 第 65 行「用哪一種方式出場」 | #16、#17 未答 | 照舊選單的建議 |
| `lab-server-rebuild` | 「平台是我寫的，所以後面應用層那一段改得動」 | 主線說法是主要開發者 | 可改「平台主要是我寫的」；不改也不算矛盾（`col-dp-3` 寫「功能都還是我這一側寫的」） |

## 四、建議的審稿順序（之後要公開時）

照「公開文章已經連過去」排，先補掉訪客會點到的斷點：

1. `col-dp-4-ai-lanes`：`col-dp-1`、`col-dp-3`、`how-i-direct` 都連它，也是履歷「97%、65 份 ADR、四條施工線、G1～G6」唯一的出處。
2. `col-dp-9-parity`：`col-aca-1`、`how-i-direct` 連它；「27 套件 32 案例」的細節在這。
3. `col-lm-4-rule-core`、`col-lm-6-strangler-order`：`col-lm-3` 的兩篇深入篇，系列簡介已經預告。
4. `col-dpi-5-debts`：審完深入篇系列就完整（簡介寫五篇）。
5. `col-itv-2-landscape`：審完系列簡介的「已刊出兩篇」才成立。
6. ai-engineering-method 其餘七篇：`how-i-direct` 的地圖；先審 `acceptance-is-not-green`、`gates-over-agent-count`、`one-worktree-per-agent`（短、數字少），再 `mechanism-brake-three-questions`、`parallel-agents-git-history`，最後兩篇筆記。
7. `col-ai-4-mvp`：`how-i-direct` 連三次（「107 場、約 11%」的出處，必答題 #2）。要公開它，最好連 `col-ai-1～5` 一起審。
8. `col-dp-5`、`7`、`8`：沒有公開文章直接連，但補完研究資料平台八篇。
9. `col-aca-2`、`3`、`5`、`6`：補完 ACA 六篇。
10. entity-resolution：先回答 #11～#13、#15，再審 `col-er-1`（故事版），其餘十篇照系列順序。`col-er-2`、`col-er-6` 被 `col-aca-1`、`col-dpi-4` 連到，可以提前。
11. servers-and-services、量化兩個系列：跟主線沒有數字牽連，最後審；量化先回答 #4、#16、#17。
