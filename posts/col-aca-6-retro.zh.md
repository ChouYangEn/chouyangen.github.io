前面四篇各講一條線。這一篇把它們排在同一張表上，看當時的取捨和現在的取捨差在哪裡；然後講四條線並排才看得到的幾件事；最後列出還沒解的問題。這一篇沒有新的證據，所有說法都在前四篇裡附過位置。

## 時間線

[![ACA 的時間線，2025-06 到 2026-10，軸不等比例，2025 下半年佔六成寬度：2025-06-17 專案起點且事件目錄已在；07-10 自寫的 SingletonEventManager；07-11 虛擬捲動 Treeview 實驗；07-24 FSM 實驗並接進主視窗、勾選欄位改走事件；08-05 規則樹第一版，08-07 以 Composite 重建並加迭代框架；08-20 到 26 Command 自動化框架；09-01 事件管理器抽成套件；10-29 自動化接進 ACA 並留下「應重新考慮更簡單做法」的註記；11-03 PRIS 約束樹接進規則樹；2026-04-22 到 05-04 規則樹清理十二階段與 strangler_pattern 分支；06-18 到 24 Treeview 分析、重寫、抽成 infinity-treeview；06-29 SDK 升到 0.9.1；10-13 最後一次合併，共 707 個 commit。](assets/columns/aca/timeline.zh.svg)](assets/columns/aca/timeline.zh.svg)

四條線都在 2025 年 7 到 8 月出生，兩個月內。重整在 2026 年 4 到 6 月，也是兩個月內。中間半年多，程式在長功能，架構沒有動。

## 總表

| 線 | 當時選了 | 當時的理由（有紀錄的） | 現在看的代價 | 現在會怎麼做 | 保留什麼 |
|:--|:--|:--|:--|:--|:--|
| [FSM 加事件匯流排](post:col-aca-2-fsm-bus) | 三態狀態機建區塊內容；自寫匯流排通知；按鈕規則集中在一個 Proxy；結果用注入的 callback 送回 | 「Beautiful. Learnable」；表格元件不用認識按鈕 | 轉移靜默失敗；四個只差名字的事件類別、八個沒人用的、一套沒人用的延遲事件；誰在聽要用 grep 找；同一個檔裡還留著 `isinstance` 判斷狀態 | 主視窗當 composition root；區塊狀態是一個 enum 加一個 callback；按鈕規則是一個字典；匯流排只留給真的跨邊界的兩處 | 那個 Proxy（它是 Mediator）；「發事件的位置只有一個」；表格元件與按鈕之間的那條邊界 |
| [Command 自動化](post:col-aca-3-command) | JSON 腳本；Command 加 Factory 加 Service Locator；靠 `app.after` 輪詢的執行器；非同步用子行程 | 腳本可以存、可以重現；參數由各指令自己解析 | ACA 自己的視窗一個都沒登記，框架「能用、沒接電」；等三秒開兩個行程；私有狀態外露；示範程式留在正式模組；綁 Win32 | 先抽 service 層，腳本呼叫函式；畫面操作保留 JSON 與命名，拿掉行程，執行器給 `wait_until`；第一天就幫 widget 取名 | JSON 是資料；`from_config` 歸各指令；先啟監聽再按按鈕；失敗就停 |
| [規則樹](post:col-aca-4-rule-tree) | Composite 加 Strategy 加 Context 注入；外部執行器後序走訪；約束樹用 Adapter 包成一片葉；N×M 用 ProcessPool 分批 | 規則任意巢狀、每個節點看得到結果、畫面元件一一對應、約束樹不用轉換 | `iterrows` 物件化整張表；每一對重建 Context 走完整棵樹、短路遺失；節點有狀態所以每批 pickle 整棵樹；結果繞 CSV；懷疑效能的地方懷疑錯；兩種結果形狀靠墊片 | 保留 JSON 與編輯器；規則編譯成矩陣運算，約束樹只對候選算；節點不存狀態，視覺化另存 trace；短路回來 | JSON 格式；規則編輯器；「走訪在節點外面」的決定；Adapter 包約束樹的做法 |
| [表格元件](post:col-aca-5-treeview) | 虛擬捲動；三層 Mixin；鏈結串列管欄序；`df` 回參考 | 「I LIKE IT」；功能可加可減；程式碼最少 | 十一個 bug，三個結構性；鏈結串列多餘且每次 `gc.collect()`；業務邏輯在通用元件裡；記憶體責任推給呼叫端 | 已經做了：Facade 加 Model／View 加 hook 加 plugin，純函式，十二個無 GUI 測試，抽成套件，相容 shim | 虛擬捲動的核心；成對 `[EDIT]` 欄位合併的領域邏輯；header checkbox 這個介面 |

## 四條線並排才看得到的事

**框架先於產品。** `hyper_framework/` 占了 `src/` 四分之一的行數，而第一天就有事件目錄、自動化框架在接上畫面前就寫完。沒人用的部分可以列成清單：`DelayEventBusManager`、`GenericFactory`、`ObjectPool`、`SingletonObjectsPool`、`AuthManager`、八個 `On?TableCheckboxSelected` 事件類別、兩個沒登記的指令、一個空殼指令。它們沒有造成 bug，造成的是每個讀程式的人都要先判斷「這個有在用嗎」。[為什麼要懂設計模式](post:col-dpp-5-practice)第 5 篇說過度設計長什麼樣子，這就是其中一種：為了「未來可能需要」先付的錢，而未來沒有來。

**「能通」和「有接上」是兩件事。** 自動化框架的每個元件都能跑、測試腳本裡的示範視窗都能被操作，但 ACA 的按鈕沒有名字。框架完成度 100%，對產品的效用 0%。這個落差在 commit 訊息裡被我自己標成 STOP，然後擱置了一年。

**效能的直覺放錯地方。** 規則樹裡我在「建樹時攤平參數」旁邊寫了懷疑，那一行只跑一次；真正每一對都付的（`iterrows`、重建 Context、整棵樹 pickle）我沒有標。兩邊都沒有量過。這條線的教訓是：沒有量測的效能直覺，標記出來的地方和真正貴的地方，常常不是同一個。

**壞掉的不是模式，是疊加的方式。** 三層 Mixin 的問題不在 Mixin，在三層都改同一批方法；事件匯流排的問題不在匯流排，在它被拿去做同一個視窗裡的呼叫。每一個模式單獨看都是對的用法；疊在一起之後，誰負責什麼就模糊了。

**真正的回收在專案外面。** 三個公開套件是從 ACA 長出來的：事件匯流排與日誌抽成 [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK)，字串比對策略與規則樹的基底抽成 [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit)，表格元件抽成 [infinity-treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview)。抽出去的時候，每一個都被迫補了文件和測試，也都把專案專屬的部分留在 ACA 這邊的墊片裡。如果一開始就寫成套件會更好嗎？我不這麼認為：沒有 ACA 這個真實的使用者，我不知道該抽什麼。

**重整用的是同一招。** 規則樹的清理分支叫 `strangler_pattern`，表格元件的重寫靠相容 shim 讓舊的呼叫端活著：都是先讓新的在旁邊長、再一條一條切過去。這招的代價是「舊名字活得比預期久」，兩條線都還留著證據。

## 估的和實際的

[![ACA 每月 commit 數長條圖，2025-06 到 2026-10，分成兩個時期：2025 下半年長功能、2026 上半年重整；標出 2026-03 第一次與 coding agent 協作的 commit。](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)

進度簡報裡留了三次估時，可以逐一對 git 歷史：

| 什麼時候估 | 估什麼 | 估了多久 | 實際 |
|:--|:--|:--|:--|
| 2025-06-03 | 把校內既有系統的 C# 邏輯轉成 Python | 4 個月～半年（不含平行運算） | 沒有做：路線改成「用 Python 重寫、以資料庫為媒介」，見下一列 |
| 2025-06-03 | 用 Python 重寫（不含平行運算、不含進階集合篩選） | 1～3 個月 | 06-17 第一個 commit → 07-21 新主視窗接上自製元件與舊的視窗框架、07-25「Successfully Rebuild Entire Workflow In New App Window」：五週有一條能走完的工作流。但那是「能走完」，規則樹 08-07 才重建、約束樹 11-03 才掛上 |
| 2025-06-03 | Python 平行運算架構（「解決 Python 記憶體處理問題」） | 2 週～2 個月 | 07-09 畫面那一側先有多行程比對（commit「add multiprocess compare feature with progress bar」）；07-08 的進度板記著模組 D「平行運算出現問題」；引擎本體的 `ProcessPoolExecutor` 與批次是 11-06 才進去。從第一次嘗試到進引擎四個月 |
| 2025-07-22 | 跟既有系統做整合實驗之前還要多久 | 15～25.5 天 | 約束樹 11-03 掛進規則樹，相隔 3 個半月。中間插進了自動化框架（08-20～26）與一整段效能實驗（08-12～18），都不在 7 月 22 日那份估計的範圍裡 |
| 2026-04-14 | 把 ACA 拆乾淨、抽出可重用套件（51 項盤點） | 每項各估天數、附風險倍數（總數簡報沒有加） | 04-22 第一個 `[stage1]` → 05-18 `strangler_pattern` 併回 `dev`，五週；套件那一側 04-07 第一個 wheel → 06-29 framework 0.9.1，十二週 |

兩個觀察。第一，低估的不是工作量，是**範圍會長**：每一次估的時候那個範圍都估得不算離譜，但下一次估之前範圍就換了一次（C# 轉 Python → 自己重寫；整合實驗 → 先做自動化與效能）。第二，2026 年那次最準，因為它是先盤點再估：51 項每一項有描述、優先級、風險倍數，而且做的時候用 `[stageN]` 一段一段 commit，對得回去。2025 年的估計沒有盤點表，只有一個數字。

## 十七個階段各抽了什麼

2026-04-14 的盤點表有 51 列，分 SUPER／HIGH／MEDIUM／LOW／0need 五級；SUPER 那一級是 `path_manager`、`EntireCompareTree`（自評「God Package，裡面太多東西」）、`cleaning_module`、`stras.py`、`school_name_ac_table_gen`、`processors_strategies`、`multi_condition_clean`。兩張依賴圖把 51 項分成架構／工具／模組／專案／需求五色：

[![2026-04-14 簡報的依賴圖：節點分成架構、工具、模組、專案、需求五種顏色，箭頭標出誰依賴誰；只有內部專案與模組名稱。](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)

51 項沒有一對一變成 51 個階段。repo 上用 `[stageN]` 標題的 commit 有 31 個、編到 17：

| 階段 | 日期 | 做了什麼 | 對應盤點表的哪幾項 |
|:--|:--|:--|:--|
| 1～8 | 04-22～04-27 | 「try clean up nasty `EntireCompareTree` in `lib`」八次 | SUPER：`EntireCompareTree`、`multi_condition_clean` |
| 9 | 04-29 | 同上，順手備份一級權控地址比對工具的資料 | 同上 ＋ `school_name_ac_table_gen` 的資料 |
| 10-1～10-4 | 05-04 | GUI 的 logger 換成框架版；刪掉 `monitor.logger`、`monitor.logging`、`monitor.timer` 舊結構，「因為框架已經有了」 | HIGH：`logging`；對應 framework 0.3.x～0.6.x 的 `message_logger` |
| 11 | 04-30、05-04（兩次用了同一個編號） | 刪不需要的檔、重查 import；重新指向正確的 `Node` | `EntireCompareTree` 的收尾；`Node` 改從 isd_str_sdk 來 |
| 12 | 04-30、05-04（也是兩次） | 舊的 `SingletonMetaclass` 換成框架版；`EntireCompareTree` 最後一次清理 | 框架的 `base`；SUPER 收尾 |
| 13 | 05-05 | 「try clean up nasty `RefillingNAProj`」 | HIGH：三個 refilling 測試專案之一 |
| 14、15-1、15-2、16 | 05-06 | 「Old Exp Fix」四次 | MEDIUM／LOW 裡的舊實驗 |
| 17-1～17-7 | 05-08～05-13 | `ThesisNAProblem` 清理五次、核心函式庫升級、整個專案抽出 | HIGH：refilling 的另一個；最後 05-13 `b9f45e9`「ARCHIVED: clean up old projects」 |

對照盤點表會發現：SUPER 七項裡，`cleaning_module`、`processors_strategies`、`stras.py`、`path_manager` 四項**不在任何 `[stage]` 裡**——它們走的是另一條路，直接變成 isd_str_sdk（04-27 第 0.3.3 版）與 isd_py_framework_sdk（04-07 第 0.0.1 版）的內容，ACA 這邊只剩 import 改向。所以「17 個階段」是「留在 ACA 裡的東西怎麼清」，不是「51 項怎麼做完」；另外一半在套件那邊的 commit 裡。

## 哪些交給 agent、哪些自己做

[第 1 篇](post:col-aca-1-why)說過 2026 年起 commit 裡開始有 coding agent。用 `git log --grep="Co-Authored-By: Claude"` 數，`dev` 上有 14 個；用時間排：

| 日期 | commit | 做的事 | 誰決定、誰執行 |
|:--|:--|:--|:--|
| 2026-03-12 | `18a1e6c`、`0b3945d` | 「try build new IN-STRATEGY with agent」（訊息裡寫 agent，沒有署名） | 第一次試 |
| 06-18 | `115bb8c` | 每個模組一份 `agent.md`（沒有署名，是我 commit 的） | 我要求、agent 寫 |
| 06-22 | `a9e6caa`、`df675da` | 分層的 `InfinityTable`；主視窗換用、解掉 `DoublyLinkedList` | 範圍與邊界我定，分析與重寫 agent 做，接不接受我看 |
| 06-24 | `a7ad372`、`afeaec8` | 改用外部 wheel、相容層搬進 `src/` | 同上 |
| 06-25 | `584b4df` | LLM facade 換成 ntu_easy_llm 0.3.0 的 adapter | 同上 |
| 06-26、06-29 | `f0a2435`、`26be7e2` | framework 0.9.0 → 0.9.1（「event-dispatch hardening verified safe」） | 升版的逐條驗證（第 2 篇提到的那份分析）agent 做 |
| 06-29 | `0a0cb5e` | numpy 2.4.x 降到 1.26.4 | 相依修復 |
| 10-13 | `8acaba0`…`72d70b3`（6 個） | 一對一比對工具的 GUI 加 AI 模型與共識選項、isd_str_sdk 0.4.3 → 0.4.6、三個執行檔的 PyInstaller spec 進版控 | 同上 |

對照上一節：**31 個 `[stage]` commit 沒有一個是 agent 署名的**。4 到 5 月那次「拆 God Package」是自己一段一段做的，6 月開始才把「分析一個元件、照分析重寫、換 SDK 版本並逐條驗證」這種邊界清楚、可以用測試驗收的工作交出去。分界線是：工作能不能在開始之前就寫出「做完長什麼樣」。拆 `EntireCompareTree` 的時候我寫不出來（每拆一段才知道下一段），所以自己做；換 wheel 的時候寫得出來（舊呼叫端一行不改、十二個測試過），所以交出去。

## 模組化的三段：單檔 → 套件 → SDK

四條線的重整之外，還有一條 2025 年底開始、到 2026 年 4 月才收尾的線，值得單獨寫，因為它是上面「估的和實際的」那張表的第五列從哪裡來的。

**第一段，單檔（2025-12）。** 排名權控產線的一對一比對本來是一支實驗腳本。12 月把它切成三段：比對（每個來源系統各跑一份、產結果＋流程明細＋交接檔）→ 合併統計 → 交接最終輸出；三段之間只用檔案交接（三個資料夾），所以可以只重跑一段；所有參數進一個 `run_automation(..., SYSTEMS=[…], 今年檔, 去年檔, 參考表, 輸出檔)`。12-30 的進度簡報把兩件事標成取消：「打包成 exe（很難處理）」、「做成 GUI」。同一份簡報的 README 寫了適用與不適用：「比對對象多於一欄」「不是一對一映射」不適合。

**第二段，套件（2026-04～05）。** 盤點表的 SUPER 項（上一節）裡，字串清理、比對策略、路徑管理這些「每個專案都要」的東西，不是留在 ACA 清，而是抽成四個 wheel：`isd_py_framework_sdk`（04-07 第 0.0.1 版 → 06-29 的 0.9.1）、`isd_str_sdk`（04-27 的 0.3.3 → 05-08 的 0.4.5）、`ntu_easy_llm`（0.1.0 → 0.4.3）、後來的 `infinity-treeview`（06-24 的 0.2.0）。4 月一個月 framework 從 0.0.1 到 0.6.3，版本號跳得快，是因為每抽一塊 ACA 就要裝回來試一次。

**第三段，SDK（2026-04-29 起）。** 套件之上再做一個給不寫程式的同事用的桌面工具，ISD String SDK Workbench：Cleaning Lab（把清理函式串成 chain、跑在 CSV 的一欄上）、Matching Lab（兩個清單＋策略＋門檻）、TDD Workbench、Result Helper（兩張表加比對結果 → 配到、表 A 沒配到、表 B 沒配到三份輸出）；標題列自述「37 cleaning functions · 18 matching strategies」。

[![ISD String SDK Workbench 的 Cleaning Lab 畫面：四個分頁 Cleaning Lab、Matching Lab、TDD Workbench、Result Helper；左邊挑清理函式串成 chain，右邊是跑在 CSV 欄上的結果預覽；示意資料。](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)

三段的順序不能倒過來。12 月那支單檔如果一開始就做成套件，我不知道該抽什麼；4 月能抽，是因為單檔跑了一輪、知道哪些東西每年都要、哪些是那一年的。[第 1 篇](post:col-aca-1-why)的「三十六個清理策略」在 2025-06 是 ACA 裡的 36 個類別，到 2026-04 變成 Workbench 標題列上的「37 cleaning functions」，中間差的一個，與每一個策略的型別守衛，都是在抽成套件的時候才被測試逼著補齊的（isd_str_sdk 的 README 自述 185 個測試通過、4 個預期失敗）。

## 三加三

這個系列開頭問的問題是：同樣是三個模式配三個模式，為什麼選 A 不選 B。四條線各一組：

| 線 | 選了 | 沒選 | 分界線在哪裡 |
|:--|:--|:--|:--|
| 主視窗 | FSM 加事件匯流排加 Mediator | callback 加字典加直接呼叫 | 元件會不會被整個換掉。會，就留一條事件邊界；不會，直接呼叫 |
| 自動化 | Command 加 Factory 加 Service Locator | service 層加函式清單加直接呼叫 | 邏輯有沒有從畫面抽出來。沒有，只能操作 widget；有，就不需要操作 widget |
| 規則 | Composite 加 Strategy 加 Context 注入 | 函式加字典加向量化 | 要不要看到每個節點的結果、要不要掛第二棵樹。要，節點得是物件；不要，矩陣快得多 |
| 表格 | Mixin 加鏈結串列加寬介面 | Facade 加 plugin 加 hook | 有幾個功能要疊。一個，Mixin 夠；三個，要組合 |

每一組的分界線都不是「哪個模式比較高級」，是一個可以回答是或否的問題。這是我現在認為「真的懂」和「會背」的差別：能說出那個問題是什麼。

## 還沒解的

- 整個專案沒有統一的測試入口；規則樹的執行順序與短路沒有測試守著。
- ACA 的視窗一個都沒有登記進 `WidgetManager`，自動化框架對產品沒有效用。
- `WidgetBuilderFSM.transit()` 對沒登記的轉移仍然只 print。
- 模組視窗持有主視窗 DataFrame 的參考，程式碼裡多處標著「this is reference call」與「if outer df be modified, key-bind may broken」。
- `GlobalDFSingletonManager.init_data` 只能呼叫一次，重載資料的路徑沒有理順。
- N×M 全配對沒有 blocking。
- `proj_specific_*` 還在表格元件的相容層；`.df` 回 copy 還是參考沒定。
- 沒人用的框架程式還在。

## 資深工程師會問

**如果重來一次，你還會用這些模式嗎？**
會，但順序倒過來。先一個函式加一個字典，被真的痛推著升級；升級的時候我現在知道每一條線的分界線是什麼問題。[那篇講 trade-off 的文章](post:tradeoff-not-perfection)寫的「一個 function 配一個 dictionary 就能解決，就不用 event bus」，就是從這裡學到的。

**這些「現在會怎麼做」有沒有量測支持？**
大多沒有，每一處都標了【待實測】。能確定的只有結構上的事：短路消失了、節點有狀態、`iterrows` 物件化整張表。倍數我沒有寫，因為沒有量。

**一個人寫的專案，談「團隊吸收不了」有意義嗎？**
有，因為那個團隊包括一年後的我。2026 年寫的 `agent.md` 得用八條注意事項解釋 2025 年的事件與狀態機怎麼用，誰發誰聽還是要靠 grep 才找得全；這就是吸收不了的樣子。

**這個系列最重要的一句話是什麼？**
每一個模式都在回答一個是或否的問題；答不出那個問題，就還不該用它。

## 回到系列開頭

[第一篇](post:col-aca-1-why)說這個系列要分開「想用用看」和「真的需要」。分完之後的比例大約是：主視窗那條線一半一半，自動化那條線大部分是想用用看，規則樹那條線大部分是真的需要、只是用得太重，表格那條線的核心是真的需要、外層是想用用看。這個比例本身，就是我從第一次認真用模式學到的東西。
