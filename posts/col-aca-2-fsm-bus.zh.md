2025-07-25 有一個 commit，訊息的括號裡我寫了「Beautiful. Learnable」。那天我把各個模組視窗把結果交回主視窗的方式，從直接呼叫改成發一個事件。十一個月後，寫給 coding agent 看的 `events/agent.md` 裡，同一套機制的「開發注意事項」列了四條，`FSM/agent.md` 又列了四條，第一條是「靜默失敗」。

這一篇講主視窗怎麼接線：四個區塊各自用一個狀態機建內容，區塊之間靠事件通知，按鈕解鎖的規則集中在一個物件裡。先講它解決了什麼，再講為什麼選這組，最後講那八條注意事項是怎麼來的。

## 問題：四個區塊、五顆按鈕，誰該知道誰

v2 主視窗（`src/main_window/gui/main/main_window_v2.py`）右邊是四個可以收合的區塊：區塊一放待比對資料（A）、區塊二放權控表（B）、區塊三放比對或清理的結果（E）、區塊四放合併結果（H）。左邊五顆按鈕 C、D、F、G、H，規則是：

| 按鈕 | 亮起的條件 |
|:--|:--|
| C 前清理、G 後清理 | A **或** B 有勾選欄位 |
| D 比對、F 權控清理 | A **且** B 都有勾選欄位 |
| H 整併 | A 且 B 都有勾，**而且**區塊三已經有資料 |

每個區塊有自己的生命週期：一開始是「請載入資料」的面板（A、B）或一塊寫著「沒有任何內容」的空白框（E、H），載入或收到結果之後換成一張可以勾欄位的表格。按鈕要知道四個區塊的勾選狀態與區塊三的生命週期；模組視窗做完要把結果送回某個區塊；區塊換了內容要讓外面知道。

v1（`main_window.py`）是用 Notebook 分頁加一個單例的頁面管理員做的，類別上方留著一行註解：「This Code Will Have To Be Refactor Again !!」。它已經有一個事件 `OnMainWindow1_TreeviewUpdateWithNewDF(module_name, new_df, run_mode)`，用來讓模組視窗把新表格塞回對應分頁。v2 把這條路拆成兩個決定。

## 決定一：區塊內的生命週期用狀態機

2025-07-24 我在 `exps/FSM/` 寫了三個版本做比較：`FSMBase` 用 enum 狀態、巢狀 dict 寫死轉移；`FSM2_1` 用字串狀態、`(from, to) → action` 的轉移表，加 `on_enter`／`on_exit`；`FSM2_2` 同上但 action 可以帶參數。當天接進主視窗的 `WidgetBuilderFSM`（`src/hyper_framework/FSM/tk_widget_builder_fsm_model_base.py`）取了第二、三版的轉移表，拿掉 `on_enter`／`on_exit`，加了一個關鍵的差別：**action 回傳一個 widget**，狀態機把它存在 `my_widget`。

[![WidgetBuilderFSM 的 UML 狀態圖：起點進入 NULL，transit(INIT_SCENE) 的動作在區塊 A、B 建載入面板、在區塊 E、H 建空白提示框；transit(WITH_DF_LOADED, df) 的動作建無限捲動 Treeview 並把 df 登記進 GlobalDFSingletonManager；每次成功轉移後 TriggerEvent 對應的 OnFSMUpdateN；沒有登記的轉移只印錯誤不丟例外，也沒有回頭的轉移。](assets/columns/aca/fsm-states.zh.svg)](assets/columns/aca/fsm-states.zh.svg)

三個狀態、兩條轉移，三個工廠函式決定「初始畫面長什麼樣」：

| 工廠 | 區塊 | `INIT_SCENE` 建什麼 | `WITH_DF_LOADED` 建什麼 |
|:--|:--|:--|:--|
| `get_section_ab_definition` | A、B | 拖放加載檔的面板 `create_data_loader_panel` | 帶 header checkbox 的表格，並 `init_data("SectionA"／"SectionB")` |
| `get_section_df_definition` | E | 空白框 `create_empty_content_frame` | 先 `my_widget.destroy()` 再建表格，`init_data("SectionE")` |
| `get_section_h_definition` | H | 同上 | 同上，`init_data("SectionH")` |

`transit()` 做三件事：查 `(目前狀態, 目標狀態)` 在不在轉移表；在的話改狀態、呼叫 action 建 widget；最後 `SingletonEventManager().TriggerEvent(self._eventmanager_class_type())`，也就是發一個建構時指定的事件類別。四個區塊各自拿一個事件類別：`OnFSMUpdate1` 到 `OnFSMUpdate4`。

區塊的容器 `ToggleSectionFrame` 在建構時訂閱自己那個事件，收到就執行 `reset_widget()`：把 `fsm.my_widget` pack 進可捲動的框裡。於是「狀態機建好了新內容」和「容器把它放上畫面」是兩個物件，中間隔著一個事件。

## 決定二：區塊之間用事件匯流排

事件匯流排是 2025-07-10 自己寫的 `SingletonEventManager`，2025-09-01 抽成獨立套件，現在 ACA 用的是公開的 [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK) 0.9.1 版。介面只有三個方法：`RegisterEvent(事件類別, callback)`、`UnregisterEvent(...)`、`TriggerEvent(事件實例)`。事件分兩種基底：`IEventBase` 是沒有資料的訊號，callback 不帶參數；`IParsEventBase` 是 `@dataclass`，callback 收到整個事件實例。主題就是事件的類別本身，沒有字串名稱。

ACA 裡誰發、誰聽，我這次寫文章才用 `git grep` 整理出完整的表：

| 事件 | 誰發 | 誰聽 |
|:--|:--|:--|
| `OnFSMUpdate1`～`4`（無資料） | 四個區塊的 FSM，在 `transit()` 成功後 | 對應的 `ToggleSectionFrame.reset_widget` |
| `OnTableCheckboxSelected(module_key, column_name, is_selected)` | 表格的 header checkbox，經 FSM 的 `module_selector_cb` 轉成事件 | `ModuleButtonsProxy.checkbox_selected_event_handler` |
| `OnModuleD_ResultTreeviewUpdate(dfs)`、`OnModuleF_…` | 模組 D／F 視窗裡的功能套用元件 | 同一個模組視窗自己的結果表格 |
| `ModuleH_OnRefillDf1`／`Df2`、`OnInnerMerge`、`OnGetYesResult`（無資料） | 模組 H 的功能套用元件，依使用者選的模式 | 同一個元件裡的四個處理函式 |
| `OnMainWindow1_TreeviewUpdateWithNewDF` | 模組 C／D／F／H 視窗 | v1 主視窗（v2 沒有人聽） |
| `CommandAutomationStart`／`Completed`／`Finished`／`Error` | 自動化框架 | 主視窗的四個 log 方法（下一篇） |

[![UML 時序圖，七條生命線：使用者、區塊 A 的 FSM、事件匯流排、區塊 A 的 Section、ModuleButtonsProxy、Module D 視窗、區塊 E。載入檔案後 FSM 轉到 WITH_DF_LOADED 並發 OnFSMUpdate1，匯流排通知 Section 執行 reset_widget；勾選欄位時發 OnTableCheckboxSelected，匯流排通知 Proxy 解鎖 D、F；按 D 後 Proxy 直接建立 Module D 的 Toplevel 並傳入 export_callback；比對完成後 Module D 直接呼叫 export_callback 把結果 set_data 進區塊 E。虛線是事件，實線是直接呼叫。](assets/columns/aca/event-flow.zh.svg)](assets/columns/aca/event-flow.zh.svg)

圖上有一件事值得注意：**模組視窗把結果送回區塊，走的不是事件，是注入的 callback**。`ModuleButtonsProxy.run_module()` 開模組視窗時，把區塊三表格的 `set_data` 當 `export_callback` 傳進去；模組做完直接呼叫它。`ModuleWindowBase` 的建構子寫 `self._update_main_window_treeview_cb = on_send_df_back_callback or self._update_main_window_treeview`，而後者的內容是 `raise NotImplementedError("Please Connect The Correct Callback To Send Data !!")`。接錯會立刻炸，這是故意的。

## 為什麼是這一組，不是另一組

真實的組合其實有四個東西，不是兩個：

1. **State 式的狀態機**管區塊內的生命週期（它比較接近[轉移表](post:col-dpa-4-behavioral)那一型，不是每個狀態一個類別）。
2. **事件匯流排**把「區塊變了」「欄位被勾了」送出去，發的人不認識聽的人。
3. **`ModuleButtonsProxy` 其實是一個 Mediator**：它認識四個區塊和五顆按鈕，「A 且 B 才亮 D」這種規則只住在它裡面。[圖鑑第 6 篇](post:col-dpa-6-lookalikes)講 Observer、Mediator、Event Bus 的分法時說：需要一個地方寫出「A 變了、B 要灰掉」的規則，那是 Mediator。這裡就是。
4. **注入的 callback**把結果送回去，一對一、方向固定，不需要廣播。

對照當時可以選的另外幾組：

| 選項 | 做法 | 少了什麼、多了什麼 |
|:--|:--|:--|
| 全部直接呼叫 | 表格勾選時直接呼叫按鈕面板的方法；區塊換內容時直接呼叫容器 | 表格要認識按鈕面板、FSM 要認識容器，元件之間互相 import。但主視窗本來就擁有所有元件，由它接線其實做得到 |
| 全部走事件 | 模組結果也用事件送回 | v1 就是這樣（`OnMainWindow1_TreeviewUpdateWithNewDF` 帶 `module_name` 與 `run_mode`），結果是每個收事件的人都要先判斷「是不是給我的」 |
| 一個布林旗標 | 區塊用 `has_df: bool` 取代狀態機 | 三個狀態、兩條單向轉移，一個布林確實夠。狀態機多給的是一個名字（`WITH_DF_LOADED`）和一個固定的「發事件的位置」 |
| Tkinter 自己的 virtual event | `widget.event_generate("<<Loaded>>")` | 不用自己寫匯流排。但 virtual event 綁在 widget 上、帶資料要繞路；當時我想自己寫一個也是原因之一【推測：沒有紀錄比較過】 |

選了現在這組，我當時的理由寫在 commit 訊息裡（「Beautiful. Learnable」），現在翻成白話是：發事件的那一行很乾淨，而且我想學會這套。它真正換來的好處只有一個：**勾選欄位的表格元件完全不知道按鈕存在**，後來表格元件被整個換掉（第 5 篇）時，這條邊界讓主視窗只改了三個 import。

## 當時沒看到、現在看到的

這些全部查得到位置：

- **靜默失敗。** `WidgetBuilderFSM.transit()` 對沒登記的 `(from, to)` 只 `print(f"錯誤：不能從 {self._state} 轉換到 {to_state}")`，不 raise。畫面沒更新時，第一個要懷疑的就是這裡。2026 年寫的 `FSM/agent.md` 把它列為第一條注意事項。
- **四個只差名字的事件類別。** `OnFSMUpdate1`～`4` 是四個空類別，差別只有名字，因為匯流排用類別當主題。一個帶 `section_index` 的事件就夠。同一個檔案裡還有 `OnATableCheckboxSelected` 到 `OnHTableCheckboxSelected` 八個類別，`git grep` 顯示沒有任何地方發或聽它們。
- **一套沒人用的延遲事件。** 2025-07-16 我寫了 `DelayEventBusManager`，為的是「聽的人比事件晚出現」時能補播。它沒有被任何正式程式 import；而且 `RegisterEvent` 對沒初始化的 key 直接 `.append`，字典不是 `defaultdict`，第一次呼叫就會 `KeyError`；`Evoke` 之後把 callback 從清單移除，所以每個事件只能補播一次。這是 YAGNI 的教科書案例，作者是我。
- **訂閱要成對解除。** `ToggleSectionFrame.destroy()` 和 `ModuleButtonsProxy.__del__` 都有 `UnregisterEvent`。匯流排 0.9 版改用弱引用之後，忘了解除不再洩漏，但換來另一個坑：用 lambda 訂閱會被立刻回收、無聲失效。0.9.1 乾脆在 `RegisterEvent` 裡拒絕 lambda。
- **同一個事件類別被載入兩次。** 事件以類別為主題，若 `Events.py` 被兩條不同的 import 路徑載入，`RegisterEvent` 登記的和 `TriggerEvent` 發的是兩個物件，handler 無聲不觸發。`Events.py` 頂部那段 `__module_debugger()` 掃 `sys.modules` 找重複載入，就是為了這個症狀寫的。
- **索引寫死。** `ModuleButtonsProxy.run_module()` 用 `toggle_frame_sections[0]`～`[3]` 對應 A、B、E、H，旁邊的註解寫「a little danger, if the workflow is changed, will be broken」。
- **有狀態機，還是用 `isinstance` 判斷。** 同一個方法裡，判斷區塊三準備好沒有，用的是 `isinstance(widget_content, VirtualSimpleTreeViewWithHeaderCheckbox)`，不是問 FSM 的 `current_state`。而按鈕 H 的規則卻是問 FSM。兩種寫法並存。
- **`init_data` 只能呼叫一次。** `GlobalDFSingletonManager.init_data` 對已存在的 key 會 raise；A、B 重新載入檔案要走 `reset_data`，但工廠裡寫的是 `init_data`。

## 現在會怎麼做

主視窗本來就擁有四個區塊和五顆按鈕，它就是 composition root。我現在會：

- 區塊的狀態留一個 enum 屬性，加一個 `on_loaded` callback；不定義的轉移直接 raise。狀態機這個詞可以留，但轉移表只有兩行，就讓它只有兩行。
- 按鈕規則就是[一個函式加一個字典](post:col-dpp-4-drivers)：`{"D": lambda s: s.A and s.B, "H": lambda s: s.A and s.B and s.E_loaded}`，由主視窗在任何區塊變化時重算。那個 Mediator 留著，只是不用再透過匯流排聽。
- 事件匯流排只留給真的跨模組、彼此不該 import 的地方。ACA 裡有兩處符合：自動化框架回報執行狀態（下一篇），以及模組 H 那四種模式。其餘的訂閱改成直接的 callback。
- 要發事件就帶資料：`SectionChanged(index, state)` 一個類別，取代四個空類別。

## 資深工程師會問

**三個狀態也敢叫狀態機？**
叫得有點大。它的實際價值是逼我把「這個區塊現在長什麼樣」寫成一個 enum，而不是散在各處的 `if widget is None`。但上面也寫了，同一個檔案裡還是留了一個 `isinstance` 在做同樣的判斷，所以這個價值只兌現了一半。

**事件匯流排最大的問題是「誰在聽」找不到。你怎麼處理？**
沒有處理好。上面那張誰發誰聽的表，是這次寫文章用 `git grep "TriggerEvent\|RegisterEvent"` 整理出來的，程式碼裡沒有一個地方能看到全貌。要我現在做，我會在匯流排加一個 `describe()` 印出所有登記，或者乾脆少用它。

**弱引用的匯流排，訂閱者被回收了事件就丟了，這樣安全嗎？**
對 ACA 安全，因為所有訂閱都是長命物件（視窗、容器、Proxy）的 bound method。升到 0.9.1 時做過逐條驗證：全程式庫沒有 lambda 訂閱，也沒有把事件實例當主題傳。這份驗證寫在 `hyper_framework/ANALYSIS_ISD_SDK_MIGRATION.md`，由 coding agent 執行，結論附了每一條的檢查方法。

**模組視窗內部也在用事件（`OnModuleD_ResultTreeviewUpdate`），發和聽都在同一個視窗裡，為什麼不直接呼叫？**
沒有好理由。那是 2025-07-25 那天「把所有呼叫改成事件」的副產品；發的元件和聽的表格在同一個 `__create_widget` 裡建出來，一個 callback 參數就夠。這是「學會一個工具之後拿它敲所有釘子」的例子。

**為什麼不乾脆把匯流排拿掉？**
因為下一篇的 `WaitForEventTriggeredCommand` 靠它，模組 H 的四種模式也靠它；拿掉要一起改。它現在的角色是「少數幾條真的跨邊界的線」，這個角色是對的，只是用的地方比需要的多。

## 下一篇

事件匯流排在 ACA 裡最合理的用途，是讓一個沒有畫面的執行器回報「我做到哪了」。[下一篇](post:col-aca-3-command)講那個執行器：一份 JSON、十六種 Command、一個靠 `app.after` 輪詢的 Runner，以及 commit 訊息裡那個「STOP」。
