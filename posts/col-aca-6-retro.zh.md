前面四篇我各講了一條線。這一篇把它們攤在同一張表上，回頭看自己當時選了什麼、為什麼、付出了什麼代價、重來會怎麼做、還會留下什麼；再講四條線並排後我才看清楚的事，最後列出還沒解的問題。這篇不講新東西，是我對前四篇的檢討。

先交代背景。ACA 是我 2025 年在實驗室寫的 Tkinter 桌面工具，把寫法不一的機構名稱對到標準名稱（權控），[開場那篇](post:col-aca-1-why)講它是什麼、用在哪裡。這個系列把它的架構拆成四條設計線：主視窗的 FSM 加事件匯流排、Command 自動化、比對規則樹、表格元件。2025 年全部是我一個人寫的；2026 年的重整一部分我自己做、一部分交給 coding agent，分工見下面的表。

## 時間線

[![ACA 的時間線，2025-06 到 2026-10，軸不等比例，2025 下半年佔六成寬度：2025-06-17 專案起點且事件目錄已在；07-10 自寫的 SingletonEventManager；07-11 虛擬捲動 Treeview 實驗；07-24 FSM 實驗並接進主視窗、勾選欄位改走事件；08-05 規則樹第一版，08-07 以 Composite 重建並加迭代框架；08-20 到 26 Command 自動化框架；09-01 事件管理器抽成套件；10-29 自動化接進 ACA 並留下「應重新考慮更簡單做法」的註記；11-03 約束樹接進規則樹；2026-04-22 到 05-04 規則樹清理十二階段與 strangler_pattern 分支；06-18 到 24 Treeview 分析、重寫、抽成 infinity-treeview；06-29 SDK 升到 0.9.1；10-13 最後一次合併，共 707 個 commit。](assets/columns/aca/timeline.zh.svg)](assets/columns/aca/timeline.zh.svg)

四條線都在 2025 年 7 到 8 月、兩個月內生出來；重整集中在 2026 年 4 到 6 月，也是兩個月。中間那半年多，我一直在長功能，架構沒動過。

## 總表

| 線 | 當時我選了 | 當時為什麼這樣選 | 現在回頭看付出的代價 | 現在我會怎麼做 | 我還是會留下的 |
|:--|:--|:--|:--|:--|:--|
| [FSM 加事件匯流排](post:col-aca-2-fsm-bus) | 用三態狀態機建每個區塊的內容；自己寫一條匯流排做通知；按鈕規則集中在一個 Proxy；結果用注入的 callback 送回 | 我當時覺得這套「Beautiful. Learnable」；而且表格元件不用認識按鈕 | 轉移失敗不會報錯；四個只差名字的事件類別、七個沒人用的、一套沒人用的延遲事件；誰在聽要用 grep 找；同一個檔裡我還留著用 `isinstance` 判斷狀態 | 讓主視窗當 composition root；區塊狀態就是一個 enum 加一個 callback；按鈕規則用一個字典；匯流排只留給真的跨邊界的那兩處 | 那個 Proxy（它其實就是 Mediator）；「發事件的位置只有一個」這條規矩；表格元件與按鈕之間那條邊界 |
| [Command 自動化](post:col-aca-3-command) | 用 JSON 寫腳本；Command 加 Factory 加 Service Locator；執行器靠 `app.after` 輪詢；非同步的部分開子行程 | 我想讓腳本可以存下來、重跑出一樣的結果；參數讓各指令自己解析 | ACA 自己的視窗我一個都沒登記進去，框架「能用、但沒接電」；等三秒要開兩個行程；私有狀態外露；示範程式留在正式模組；綁死 Win32 | 先把 service 層抽出來，讓腳本直接呼叫函式；真的要操作畫面才保留 JSON 與命名，但拿掉子行程，執行器給 `wait_until`；第一天就幫 widget 取名 | JSON 是資料；`from_config` 歸各指令自己；先啟監聽再按按鈕；失敗就停 |
| [規則樹](post:col-aca-4-rule-tree) | Composite 加 Strategy 加 Context 注入；外部執行器做後序走訪；約束樹用 Adapter 包成一片葉；N×M 用 ProcessPool 分批跑 | 我要規則能任意巢狀、每個節點的結果都看得到、畫面元件能一一對應，約束樹也不用轉換就掛得進來 | `iterrows` 把整張表物件化；每一對都重建 Context、走完整棵樹，短路沒了；節點有狀態，每批都要 pickle 整棵樹；結果還繞道 CSV；我懷疑效能的地方懷疑錯了；兩種結果形狀靠墊片接起來 | JSON 與編輯器留著；規則編譯成矩陣運算，約束樹只對候選算；節點不存狀態，要視覺化就另存 trace；把短路找回來 | JSON 格式；規則編輯器；「走訪在節點外面」這個決定；用 Adapter 包約束樹的做法 |
| [表格元件](post:col-aca-5-treeview) | 虛擬捲動；三層 Mixin；用鏈結串列管欄序；`df` 直接回參考 | 當時就是「I LIKE IT」；功能可以加也可以減；程式碼最少 | 十一個 bug，三個是結構性的；鏈結串列多餘，而且每次都 `gc.collect()`；業務邏輯混進通用元件；記憶體責任推給了呼叫端 | 這一條我已經做了：Facade 加 Model／View 加 hook 加 plugin，純函式，十二個無 GUI 測試，抽成套件，再用相容 shim 接住舊呼叫 | 虛擬捲動的核心；成對 `[EDIT]` 欄位合併的領域邏輯；header checkbox 這個介面 |

## 分界線：同樣三加三，為什麼選 A 不選 B

這是開場那篇留下的問題：每條線我選了三個模式，旁邊都有一組更簡單、我沒選的三件事。四條線各一組：

| 線 | 選了 | 沒選 | 分界線在哪裡 |
|:--|:--|:--|:--|
| 主視窗 | FSM 加事件匯流排加 Mediator | callback 加字典加直接呼叫 | 元件會不會被整個換掉。會，就留一條邊界，讓它不認識誰在用它（事件或注入的 callback 都行）；不會，直接呼叫 |
| 自動化 | Command 加 Factory 加 Service Locator | service 層加函式清單加直接呼叫 | 邏輯有沒有從畫面抽出來。沒有，只能操作 widget；有，就不需要操作 widget |
| 規則 | Composite 加 Strategy 加 Context 注入 | 函式加字典加向量化 | 要不要看到每個節點的結果、要不要掛第二棵樹。要，節點得是物件；不要，矩陣快得多 |
| 表格 | Mixin 加鏈結串列加寬介面 | Facade 加 plugin 加 hook | 各功能會不會改同一批方法。不會，Mixin 夠；會，要組合 |

這是我從 ACA 帶走最實用的習慣：選做法前先問一個是或否的問題。例如表格元件以後會不會被整個換掉？會，就多花力氣隔開；不會，主視窗直接呼叫就好。

## 四條線並排之後我才看清楚的事

- 我先蓋了框架，才做產品。`hyper_framework/` 占了 `src/` 的四分之一，事件目錄第一天就在，自動化框架在接上畫面之前就寫完了。沒人用的部分我列得出一張清單：`DelayEventBusManager`、`GenericFactory`、`ObjectPool`、`SingletonObjectsPool`、`AuthManager`、七個每區塊一個的勾選事件類別、兩個沒登記的指令、一個空殼指令。它們沒造成 bug，但每個讀程式的人都得先判斷「這個有在用嗎」。
- 「能通」和「有接上」是兩件事。自動化框架每個元件都跑得動，但 ACA 的按鈕沒有名字；完成度 100%，對產品的效用是 0%。接通那天我自己標了 STOP，之後再沒動過它。
- 我的效能直覺放錯了地方。規則樹裡，我在只跑一次的那一行寫下懷疑，每一對都要付的成本（`iterrows`、重建 Context、整棵樹 pickle）反而沒標；兩邊我都沒量過。
- 壞掉的不是模式本身，是疊加的方式。三層 Mixin 出問題，是因為三層都在改同一批方法；事件匯流排出問題，是因為我拿它來做同一個視窗裡的呼叫。每個模式單獨看，用法都沒錯。
- 真正的收穫在專案外面。ACA 長出了三個公開套件：事件匯流排與日誌抽成 [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK)，字串比對策略與規則樹的基底抽成 [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit)，表格元件抽成 [infinity-treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview)。抽出去時，每一個都逼我補了文件和測試。如果一開始就寫成套件，沒有 ACA 這個真實的使用者，我不會知道該抽什麼。
- 兩次重整我用的是同一招。規則樹的清理分支我取名叫 `strangler_pattern`，表格元件則靠相容 shim 讓舊呼叫端繼續活著：先讓新的在旁邊長，再一條一條切過去。代價是舊名字活得比預期久，兩條線都還看得到。

## 我估的和實際花的

[![ACA 每月 commit 數長條圖，2025-06 到 2026-10，分成兩個時期：2025 下半年長功能、2026 上半年重整；標出 2026-03 第一次與 coding agent 協作的 commit。](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)](assets/posts/col-aca-6-retro/ink-timeline-2025-2026.svg)

我在進度簡報裡估過幾次時間，現在回頭對照實際花了多久：

| 什麼時候估 | 估什麼 | 我估了多久 | 實際 |
|:--|:--|:--|:--|
| 2025-06-03 | 把校內既有系統的 C# 邏輯轉成 Python | 4 個月～半年（不含平行運算） | 最後沒有做：我把路線改成「用 Python 重寫、以資料庫為媒介」，見下一列 |
| 2025-06-03 | 用 Python 重寫（不含平行運算、不含進階集合篩選） | 1～3 個月 | 06-17 第一個 commit → 07-25「Successfully Rebuild Entire Workflow In New App Window」：五週就有一條能走完的工作流。但規則樹 08-07 才重建、約束樹 11-03 才掛上 |
| 2025-06-03 | Python 平行運算架構 | 2 週～2 個月 | 07-09 畫面那一側先有多行程比對；07-08 的進度板上我記著模組 D「平行運算出現問題」；引擎本體的 `ProcessPoolExecutor` 11-06 才進去。從第一次嘗試到進引擎花了四個月 |
| 2025-07-22 | 跟既有系統做整合實驗之前還要多久 | 15～25.5 天 | 約束樹 11-03 才掛進規則樹，相隔 3 個半月。中間我插進了自動化框架和一整段效能實驗，兩件都不在那次估計的範圍裡 |
| 2026-04-14 | 把 ACA 拆乾淨、抽出可重用套件（51 項盤點） | 每項各估天數、附風險倍數 | 04-22 第一個 `[stage1]` → 05-18 `strangler_pattern` 併回 `dev`，五週；套件那一側 04-07 第一個 wheel → 06-29 framework 0.9.1，十二週 |

我的檢討有兩點。第一，我低估的是範圍會長：每次估的範圍都不離譜，但下一次估之前範圍就換過一次（C# 轉 Python 變成自己重寫；整合實驗之前先做了自動化與效能）。第二，2026 年那次是唯一能逐項對回去的，因為我先盤點再估：51 項每一項都有描述、優先級、風險倍數，做的時候用 `[stageN]` 一段一段 commit，事後對得回去。

## 2026 年的重整：階段、套件、agent

[![2026-04-14 簡報的依賴圖：節點分成架構、工具、模組、專案、需求五種顏色，箭頭標出誰依賴誰；只有內部專案與模組名稱。](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)](assets/posts/col-aca-6-retro/shot-2026-04-dependency-graph.webp)

2026 年 4 月 14 日，我做了一張 51 列的盤點表，分 SUPER／HIGH／MEDIUM／LOW／0need 五級；最高的 SUPER 有七項，包括被我自評為「God Package，裡面太多東西」的規則樹、清理策略、路徑管理。接著動手清，用 `[stageN]` 標階段，共 31 個 commit、編到 17：

| 階段 | 日期 | 做了什麼 | 對應盤點表的哪幾項 |
|:--|:--|:--|:--|
| 1～8 | 04-22～04-27 | 清理 `lib` 裡的 `EntireCompareTree`，八次 | SUPER：規則樹、`multi_condition_clean` |
| 9 | 04-29 | 同上，順手備份一級權控地址比對工具的資料 | 同上 |
| 10-1～10-4 | 05-04 | GUI 的 logger 換成框架版；刪掉舊的 logger、timer 結構，「因為框架已經有了」 | HIGH：`logging` |
| 11、12 | 04-30、05-04（兩個編號各用了兩次） | 刪不需要的檔、重查 import；`Node` 改從 isd_str_sdk 來；舊的 `SingletonMetaclass` 換成框架版 | 規則樹的收尾；框架的 `base` |
| 13 | 05-05 | 清理 `RefillingNAProj` | HIGH：三個 refilling 測試專案之一 |
| 14～16 | 05-06 | 「Old Exp Fix」四次 | MEDIUM／LOW 裡的舊實驗 |
| 17-1～17-7 | 05-08～05-13 | `ThesisNAProblem` 清理五次、核心函式庫升級、整個專案抽出；最後一個 commit「ARCHIVED: clean up old projects」 | HIGH：refilling 的另一個 |

SUPER 七項裡有四項我直接搬進 isd_str_sdk 與 isd_py_framework_sdk，ACA 這邊只剩 import 改向。所以這 17 個階段只是「留在 ACA 裡的東西怎麼清」，另一半在套件那邊的 commit 裡。

套件那一側我分三步走。**單檔**（2025 年 12 月）：我先把排名權控產線的一對一比對從實驗腳本切成比對 → 合併統計 → 交接三段，段與段之間只用檔案交接，所以可以只重跑其中一段；「打包成 exe」「做成 GUI」我在簡報上標成取消。

**套件**（2026 年 4 到 5 月）：字串清理、比對策略、路徑管理這些每個專案都要的東西，我抽成四個 wheel：framework 從 0.0.1 到 6 月底的 0.9.1、isd_str_sdk 0.3.3 → 0.4.5、ntu_easy_llm、後來的 infinity-treeview 0.2.0。4 月 framework 版本號跳得快，因為每抽一塊都要裝回 ACA 試一次。

**SDK**（4 月底起）：套件之上，我再做了一個給不寫程式的同事用的桌面工具 Workbench：清理函式串成 chain、兩個清單加策略加門檻、兩張表加比對結果整理成三份輸出，標題列寫著「37 cleaning functions · 18 matching strategies」。

順序不能倒：單檔跑過一輪，我才知道哪些東西每年都要。開場那篇的 36 個清理策略到這裡變成 37 個，多的那一個是抽成套件時補上的；套件最後有 185 個測試通過、4 個預期失敗。

[![ISD String SDK Workbench 的 Cleaning Lab 畫面：四個分頁 Cleaning Lab、Matching Lab、TDD Workbench、Result Helper；左邊挑清理函式串成 chain，右邊是跑在 CSV 欄上的結果預覽；示意資料。](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)](assets/posts/col-aca-6-retro/shot-2026-04-workbench.webp)

哪些交給了 agent：`dev` 上和 agent 共同署名的 commit 有 14 個；31 個 `[stage]` commit 則沒有一個有 agent 署名。

| 日期 | 做的事 | 誰決定、誰執行 |
|:--|:--|:--|
| 2026-03-12 | 「try build new IN-STRATEGY with agent」（我在訊息裡寫了 agent，但沒有共同署名） | 我第一次試 |
| 06-18 | 每個模組一份 `agent.md` | 我要求、agent 寫 |
| 06-22 | 分層的 `InfinityTable`；主視窗換用、解掉 `DoublyLinkedList` | 範圍與邊界我定，分析與重寫 agent 做，接不接受由我看 |
| 06-24、06-25 | 改用外部 wheel、相容層搬進 `src/`；LLM facade 換成 ntu_easy_llm 0.3.0 的 adapter | 同上 |
| 06-26、06-29 | framework 0.9.0 → 0.9.1（「event-dispatch hardening verified safe」）；numpy 2.4.x 降到 1.26.4 | 升版的逐條驗證 agent 做 |
| 10-13（6 個） | 一對一比對工具的 GUI 加 AI 模型與共識選項、isd_str_sdk 0.4.3 → 0.4.6、三個執行檔的 PyInstaller spec 進版控 | 同上 |

我分工的標準是：開工前能不能寫出「做完長什麼樣」。拆規則樹的時候我寫不出來（每拆一段才知道下一段長怎樣），所以自己做；換 wheel 的時候寫得出來（舊呼叫端一行不改、十二個測試要過），就交出去。

## 我到現在還沒解的

- 整個專案沒有統一的測試入口；規則樹的執行順序與短路，沒有任何測試守著。
- ACA 的視窗我一個都沒有登記進 `WidgetManager`，自動化框架對產品沒有效用。
- `WidgetBuilderFSM.transit()` 遇到沒登記的轉移，仍然只是 print。
- 模組視窗持有主視窗 DataFrame 的參考，程式碼裡好幾處我自己標著「this is reference call」；`GlobalDFSingletonManager.init_data` 只能呼叫一次，重載資料的路徑我還沒理順。
- N×M 全配對還沒有 blocking。
- `proj_specific_*` 還留在表格元件的相容層；`.df` 該回 copy 還是參考，我還沒定案。
- 沒人用的框架程式還在。

## 回到系列開頭

[開場那篇](post:col-aca-1-why)說，這個系列要分開「想用用看」和「真的需要」。我自己分完的比例大約是：主視窗那條線一半一半（31 個事件類別裡 16 個有人用）；自動化那條線大部分是想用用看（16 種指令，ACA 自己的視窗一個都沒接上）；規則樹那條線大部分是真的需要，只是我用得太重；表格那條線的核心是真的需要，外層是想用用看。括號裡的數字是事實，比例是我自己的判斷。

如果重來一次，我還會用這些模式，但順序倒過來：先一個函式加一個字典，真的痛了再升級，而我現在知道升級時每條線該問哪個是或否的問題。我在[最好的實作不是最完美的](post:tradeoff-not-perfection)那篇寫的「一個 function 配一個 dictionary 就能解決，就不用 event bus」，就是從這裡學到的。老實說，總表「現在我會怎麼做」那一欄大多是沒實測過的判斷，我不敢說一定更快；能確定的只有結構上的事：短路消失了、節點有狀態、`iterrows` 把整張表物件化了。一個人寫的專案，「團隊吸收不了」這句話仍然成立，因為那個團隊包括一年後的我自己：2026 年的 `agent.md` 得用八條注意事項解釋 2025 年的事件與狀態機，誰發誰聽還是要靠 grep 才找得全。
