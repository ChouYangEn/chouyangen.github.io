2025 年 7 月 25 日，我把各個模組視窗交回結果的方式從直接呼叫改成發一個事件，commit 訊息的括號裡寫著「Beautiful. Learnable」，那時我是真心覺得這樣很漂亮。十一個月後，寫給 coding agent 看的 `events/agent.md` 與 `FSM/agent.md` 替同一套機制列了八條注意事項，第一條就是「靜默失敗」。

這一篇我想說明主視窗是怎麼接線的：四個區塊各用一個狀態機建內容，區塊之間靠事件通知，按鈕解鎖的規則集中在一個物件裡。我會先講當時要解決的問題，再講我選了哪一組、為什麼，最後說那份清單上的幾條代價是怎麼來的。

先簡單交代背景。ACA 是我 2025 年在實驗室寫的 Tkinter 桌面工具，把寫法不一的機構名稱對到標準名稱（權控），[上一篇](post:col-aca-1-why)講它是什麼。主視窗右邊是四個可收合的區塊：區塊一放待比對資料（A）、區塊二放權控表（B）、區塊三放比對或清理的結果（E）、區塊四放合併結果（H）；左邊五顆按鈕 C、D、F、G、H 各開一個模組視窗。這一層全部是我寫的；事件匯流排後來被我抽成公開套件，2026 年升版時的驗證與 `agent.md` 則交給 coding agent 做。

## 問題

[![ACA 主視窗 v2：左邊一排按鈕 C、D、F、G、H，右邊四個可收合的區塊，區塊一與區塊二已載入帶 header checkbox 的表格，示意資料。](assets/posts/col-aca-2-fsm-bus/shot-main-window.webp)](assets/posts/col-aca-2-fsm-bus/shot-main-window.webp)

按鈕的規則：

| 按鈕 | 亮起的條件 |
|:--|:--|
| C 前清理、G 後清理 | A 或 B 有勾選欄位 |
| D 比對、F 權控清理 | A 且 B 都有勾選欄位 |
| H 整併 | A 且 B 都有勾，而且區塊三已經有資料 |

每個區塊有自己的生命週期：一開始是「請載入資料」的面板（A、B）或一塊「沒有任何內容」的空白框（E、H），載入或收到結果之後換成一張可以勾欄位的表格。於是三件事要接：按鈕要知道四個區塊的勾選狀態與區塊三的生命週期；模組視窗做完要把結果送回某個區塊；區塊換了內容要讓外面知道。

v1 我是用 Notebook 分頁加一個單例的頁面管理員硬接起來的，寫的時候就在類別上方留了一行註解給自己：「This Code Will Have To Be Refactor Again !!」。

## 我決定的範圍

| 選項 | 代價 |
|:--|:--|
| 全部直接呼叫：表格勾選時呼叫按鈕面板，區塊換內容時呼叫容器 | 表格要認識按鈕面板、FSM 要認識容器，元件互相 import。主視窗本來就擁有所有元件，由它接線其實做得到 |
| 全部走事件，模組結果也用事件送回 | v1 就是這樣：每個收事件的人都要先判斷「是不是給我的」 |
| 區塊用一個布林旗標取代狀態機 | 三個狀態、兩條單向轉移，一個布林確實夠；狀態機多給的是一個名字和一個固定的「發事件的位置」 |
| Tkinter 自己的 virtual event | 不用自己寫匯流排，但事件綁在 widget 上、帶資料要繞路。這一條我當時沒有認真比較，是現在回頭補的判斷 |

我最後選的是四樣東西的組合：轉移表式的狀態機管區塊內的生命週期；自己寫的事件匯流排送「區塊變了」「欄位被勾了」，發的人不認識聽的人；`ModuleButtonsProxy` 認識四個區塊和五顆按鈕，「A 且 B 才亮 D」只住在它裡面，它其實是一個 Mediator；模組結果用注入的 callback 送回，一對一、方向固定，不廣播。老實說，當時的理由就是 commit 訊息裡那兩個詞：發事件那一行很乾淨，而且我想把這套學會。現在回頭看，真正值回票價的只有一處：表格元件不認識按鈕，一年後表格被整個換掉時主視窗幾乎不用動（「驗證到哪裡」有細節）。

不是我這次決定的：模組 A 到 I 的切法與五層圖是 6 月定的（上一篇）；匯流排 0.9 版改用弱引用、0.9.1 拒絕 lambda 訂閱，是後來套件那邊的改動；2026 年升版時逐條檢查全程式庫有沒有 lambda 訂閱，是我交給 coding agent 做的。

## 做了什麼

### 一、區塊內的生命週期用狀態機

[![WidgetBuilderFSM 的 UML 狀態圖：起點進入 NULL，transit(INIT_SCENE) 的動作在區塊 A、B 建載入面板、在區塊 E、H 建空白提示框；transit(WITH_DF_LOADED, df) 的動作建無限捲動 Treeview 並把 df 登記進 GlobalDFSingletonManager；每次成功轉移後 TriggerEvent 對應的 OnFSMUpdateN；沒有登記的轉移只印錯誤不丟例外，也沒有回頭的轉移。](assets/columns/aca/fsm-states.zh.svg)](assets/columns/aca/fsm-states.zh.svg)

7 月 24 日我先在 `exps/FSM/` 寫了三個版本來比較：enum 狀態加寫死的巢狀 dict；字串狀態加 `(from, to) → action` 的轉移表，有 `on_enter`／`on_exit`；同上但 action 可以帶參數。當天接進主視窗的 `WidgetBuilderFSM`，我取了轉移表、拿掉 `on_enter`／`on_exit`，再加一個差別：action 回傳一個 widget，狀態機把它存在 `my_widget`。

三個狀態、兩條轉移。進 `INIT_SCENE` 的 action 在 A、B 建拖放載檔的面板、在 E、H 建空白框；進 `WITH_DF_LOADED` 的 action 建帶 header checkbox 的表格，並把 DataFrame 登記進資料層。`transit()` 做三件事：查 `(目前狀態, 目標狀態)` 在不在轉移表；在的話改狀態、呼叫 action 建 widget；最後對匯流排發一個建構時指定的事件類別，四個區塊各一個，`OnFSMUpdate1` 到 `OnFSMUpdate4`。區塊的容器訂閱自己那個事件，收到就把 `fsm.my_widget` 放進可捲動的框。我刻意讓「狀態機建好了新內容」和「容器把它放上畫面」是兩個物件，中間隔一個事件。

### 二、區塊之間用匯流排，結果用 callback 送回

[![UML 時序圖，七條生命線：使用者、區塊 A 的 FSM、事件匯流排、區塊 A 的 Section、ModuleButtonsProxy、Module D 視窗、區塊 E。載入檔案後 FSM 轉到 WITH_DF_LOADED 並發 OnFSMUpdate1，匯流排通知 Section 執行 reset_widget；勾選欄位時發 OnTableCheckboxSelected，匯流排通知 Proxy 解鎖 D、F；按 D 後 Proxy 直接建立 Module D 的 Toplevel 並傳入 export_callback；比對完成後 Module D 直接呼叫 export_callback 把結果 set_data 進區塊 E。虛線是事件，實線是直接呼叫。](assets/columns/aca/event-flow.zh.svg)](assets/columns/aca/event-flow.zh.svg)

匯流排是我 7 月 10 日自己寫的 `SingletonEventManager`，同年 9 月抽成獨立套件，現在 ACA 用的是公開的 [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK) 0.9.1。介面三個方法：`RegisterEvent(事件類別, callback)`、`UnregisterEvent`、`TriggerEvent(事件實例)`。事件類別本身就是主題，沒有字串名稱；`IEventBase` 是沒有資料的訊號，`IParsEventBase` 是 `@dataclass`，callback 收到整個事件實例。

圖上有一條線跟「全部走事件」不同：模組視窗把結果送回區塊，走的是注入的 callback。`ModuleButtonsProxy.run_module()` 開模組視窗時，把區塊三表格的 `set_data` 當 `export_callback` 傳進去，模組做完直接呼叫它。沒傳 callback 時的預設實作是 `raise NotImplementedError("Please Connect The Correct Callback …")`，接錯會立刻炸，這是我故意的。

### 三、第三個模式：一個 singleton 持有四張表

`GlobalDFSingletonManager` 是整個程式唯一持有表格的地方：一個 `dict[str, DataFrame]`，key 用 `Literal["SectionA", "SectionB", "SectionE", "SectionH"]` 釘死。A、B 由區塊的狀態機在載入時放進去，模組 C、G 清理完就地改（`get_data` 回傳的是引用）；E 由 D 或 F 的結果放進去、再跑一次就整個換掉；H 給匯出。一般做法是把 df 掛在主視窗的屬性上一路當參數傳；singleton 換來的是模組視窗不必認識主視窗，代價是誰在什麼時候改了 A，從型別上看不出來。

## 驗證到哪裡

- 誰發、誰聽，程式碼裡沒有一個地方看得到全貌。寫這篇時我用 `git grep "TriggerEvent\|RegisterEvent"` 自己整理了一次：`Events.py` 與 `UIEvents.py` 共 31 個事件類別，真的有人發、有人聽的 16 個，剛過一半；沒人用的集中在每區塊一個的勾選事件（7 個）與模組視窗內的表格更新（4 個）。多出來的不會讓程式壞，但每個接手的人都得先確認它們是不是活的，這是我留下的負擔。

| 類別 | 個數 | 有人用 |
|:--|--:|:--|
| 區塊內容更新：`OnFSMUpdate`（基底）、`OnFSMUpdate1`～`4` | 5 | 4 |
| 欄位勾選 `OnTableCheckboxSelected`（帶資料） | 1 | 1 |
| 欄位勾選，每區塊一個、無資料 | 7 | 0 |
| 模組視窗內的表格更新 | 6 | 2 |
| 模組 H 的四種模式 | 6 | 4 |
| v1 主視窗 | 1 | v1 才有 |
| 自動化框架（下一篇） | 5 | 5 |

- 那條邊界真的派上用場過一次：2026 年表格元件整個換掉時（見[講表格元件重寫的那篇](post:col-aca-5-treeview)），主視窗只改了三個 import，因為表格元件完全不知道按鈕存在。不過我不想把這筆全算成匯流排的功勞：同一條邊界，由主視窗注入一個 callback 也做得到（「我決定的範圍」第一列）。
- 升到 0.9.1 時我請 coding agent 逐條檢查：全程式庫沒有 lambda 訂閱、沒有把事件實例當主題傳，所有訂閱都是長命物件（視窗、容器、Proxy）的 bound method，所以弱引用對 ACA 是安全的；每一條都附了檢查方法。
- 我沒顧到的：資料層的 `reset_data` 與 `add_listener` 在正式程式裡零個呼叫點，「表格換了要通知誰」我設計了，卻從沒用上，換表格靠的是狀態機重建 widget；A、B 重新載入檔案該走 `reset_data`，我在工廠裡寫的卻是 `init_data`（對已存在的 key 會 raise）；這一層也沒有任何自動測試。

## 代價與沒做的

- 靜默失敗：`transit()` 對沒登記的轉移只 `print`，不 raise。畫面沒更新時第一個要懷疑的就是這裡。
- 四個只差名字的事件類別，一個帶 `section_index` 的事件就夠；另外七個每區塊一個的勾選事件沒人發也沒人聽。
- 一套沒人用的延遲事件 `DelayEventBusManager`（給「聽的人比事件晚出現」補播）：沒有正式程式 import 它，第一次呼叫就會 `KeyError`。這套是我自己寫的，寫完就沒再用過。
- 有狀態機，同一個方法裡判斷區塊三準備好沒有卻用 `isinstance`，按鈕 H 的規則又問 FSM，兩種寫法並存。
- 模組視窗內部的表格更新也走事件，發和聽都在同一個視窗裡，一個 callback 參數就夠。
- `run_module()` 用索引 `[0]`～`[3]` 對應 A、B、E、H，註解寫「a little danger, if the workflow is changed, will be broken」。
- 如果現在重寫，我會把主視窗當 composition root（由它統一建立元件、把彼此接起來）：區塊狀態是一個 enum 加一個 callback，不定義的轉移直接 raise；按鈕規則是[一個函式加一個字典](post:col-dpp-4-drivers)；匯流排只留給真的跨邊界的兩處（自動化框架回報狀態、模組 H 的四種模式）。

## 下一篇

事件匯流排在 ACA 裡最合理的用途，是讓一個沒有畫面的執行器回報「我做到哪了」。[下一篇](post:col-aca-3-command)講那個執行器：一份 JSON、十六種 Command、一個靠 `app.after` 輪詢的 Runner，以及 commit 訊息裡那個「STOP」。
