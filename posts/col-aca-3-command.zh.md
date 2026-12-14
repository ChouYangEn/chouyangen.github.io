2025-10-29 的 commit 訊息是這樣寫的：「feat, STOP: successfully integrate AutoAPIModule with ACA, however, i think we should reconsider using a easier method or not」。接通的那一刻，我自己先寫下了懷疑。

這一篇講那個被接通的東西：一套讓 Tkinter 畫面可以被一份 JSON 驅動的自動化框架。它在 2025-08-20 到 08-26 的一週內寫完，十六種指令、一個工廠、一個靠 `app.after` 輪詢的執行器、一本給 widget 取名字的登記簿。先講它長什麼樣、哪些決定我現在還認為對，再講那個「STOP」到底在說什麼。

## 想要的東西：一份 JSON 把畫面跑一遍

`api/agent.md` 寫的用途是「批次處理、回歸測試、無人值守流程」：主程式開起來之後，背景執行一份指令清單，模擬使用者填表、點按鈕、選下拉、等事件、關彈窗。一份腳本長這樣：

```json
{ "tasks": [
  { "command_type": "fill_text",    "widget_name": "root_entry", "content": "abc" },
  { "command_type": "click_button_and_handle_popup", "widget_name": "root_run", "popup_title": "完成" },
  { "command_type": "wait_for_widget_enabled", "widget_name": "root_export", "timeout": 15 },
  { "command_type": "log_message",  "msg": ["info", "done"] }
] }
```

載入的方式有三種，寫在 `api/tests/facade_config_app_executor.py`：命令列給了路徑就讀那個檔；沒給但程式內建了預設設定就用預設；兩者都沒有就跳檔案對話框讓人選。`main2_api.py` 的流程是：建主視窗、建一個 `ActivatorClass`、在背景執行緒呼叫 `run_automation(config)`，然後進 `mainloop`。

為什麼要這個，程式庫裡沒有一份文件寫下來。最可能的動機是：同一條流程每次要手點七八步，想要能重現【推測】。

## 一週長出來的框架

先給一張全貌，再拆開講：

[![Command 自動化框架總覽：左起腳本 JSON、CommandFactory 查 _COMMANDS_MAP、AutomationRunner 用 app.after 輪詢、WidgetManager 按名字找部件；下方列出全部 Command 類別與 Windows 相依，底部是五個 CommandAutomation 事件。](assets/posts/col-aca-3-command/ink-command-automation.svg)](assets/posts/col-aca-3-command/ink-command-automation.svg)

那一週的規模，簡報上有數字（2025-08-19 的進度簡報，當時這一塊叫「Module J2：Auto-API」）：第一階段實驗 47 版、2,446 行、23 個檔案互動，標「成功」；第二階段 870 行、17 個檔案，「進行中」；第三階段「架構正式融入 ACA」還沒開始。同一頁把那一週的三項加總成 1,532 ＋ 2,446 ＋ 870 ＝ 4,848 行，旁邊寫著「破紀錄」。`git log -- src/hyper_framework/api` 在 `dev` 上一共 48 個 commit，其中 39 個落在 2025-08-20 到 08-26。數字放在這裡不是炫耀，是下面「STOP」那一段的對照組：一週 4,848 行，接進產品之後只再被四個 commit 碰過。

[![自動化框架的 UML 類別圖：ICommand 介面有 execute 與靜態的 from_config；ITkWidgetCommand 持有一個 widget，底下是 FillText、InsertText、ClickButton、CheckboxSetting、OptionSelect、Scroll；非同步指令 WaitSecond、Login、GenerateFile、FindToplevel、ClickButtonAndHandlePopup 直接實作 ICommand，在 execute 裡啟動 multiprocessing.Process 再交給 runner.wait_for_async_result；輪詢指令 WaitForWidgetEnabled 與 WaitForEventTriggered 用 app.after 輪詢並直接設定 runner._is_waiting；CommandFactory 查 _COMMANDS_MAP 後呼叫 from_config；AutomationRunner 持有指令產生器與緊急佇列，發 CommandAutomation 系列事件，非同步結果交給 IAsyncResultHandler；WidgetManager 用靜態 dict 與 WeakValueDictionary 登記 widget。](assets/columns/aca/command-classes.svg)](assets/columns/aca/command-classes.svg)

元件與它們的檔案：

| 元件 | 檔案 | 做什麼 |
|:--|:--|:--|
| `ICommand` | `api/core/CommandBase.py` | 兩個方法：`execute()`，以及靜態的 `from_config(config, widget_manager, runner, app)`。每種指令自己解析自己的參數 |
| `ITkWidgetCommand` | 同上 | 建構時就拿到 widget，存在 `_widget`，執行時不用再找 |
| 十六種具體指令 | `api/APICaller.py`（1,222 行） | 下表 |
| `CommandFactory` | `api/handlers/CommandFactory.py` | 一個 `dict[str, type]` 叫 `_COMMANDS_MAP`，查到類別就呼叫它的 `from_config` |
| `AutomationRunner` | `api/handlers/AutomationRunner.py` | 執行引擎：一個產生器照順序產出指令，一個 `_task_queue` 讓外部插隊，主迴圈用 `app.after` 串起來 |
| `WidgetManager` | `api/managers/UIManagers.py` | 給 widget 取名字的登記簿 |
| `AutoCommandToplevelBase` | `api/core/WindowBase.py` | 可被自動化的 Toplevel 基底：建構時把自己登記進 `WidgetManager`，`destroy()` 時自動解除 |
| `IAsyncResultHandler` 與五個實作 | `api/APIResultHandler.py` | 非同步指令結束後，依 `task_type` 查表找處理器，回傳 `bool` 決定流程要不要繼續 |
| 五個事件 | `events/UIEvents.py` | `CommandAutomationStart`／`Completed`／`Finished`／`Error`，以及 `WaitForEventSuccess(id_mark)` |

十六種指令分三類：

| 類型 | 指令 | 怎麼等 |
|:--|:--|:--|
| 同步，直接操作 widget | `fill_text`、`insert_text`、`click_button`、`checkbox_setting`、`option_select`、`scroll`、`log_message`、`close_window`、`fill_secret_text` | 做完就算完成 |
| 非同步，開子行程 | `wait_seconds`、`login`、`generate_file`、`find_toplevel`、`click_button_and_handle_popup` | `multiprocessing.Process` 加一個 `Manager().dict()` 當結果容器，交給 `runner.wait_for_async_result()` |
| 輪詢，不開行程 | `wait_for_widget_enabled`、`wait_for_event_triggered` | 自己用 `app.after(100, …)` 每 100 毫秒檢查，逾時發 `CommandAutomationError` |

上表的「十六種」是登記在 `_COMMANDS_MAP` 裡、腳本叫得到的。`APICaller.py` 裡實際的 Command 類別有 20 個，加上 `CommandBase.py` 的兩個基底是 22 個；把全部攤開，沒登記的那幾個比登記的更能說明這一週的狀態：

| 狀態 | 類別 | 個數 |
|:--|:--|--:|
| 基底 | `ICommand`、`ITkWidgetCommand` | 2 |
| 登記、同步 | `FillText`、`InsertText`、`FillSecretText`、`ClickButton`、`CheckboxSetting`、`OptionSelect`、`Scroll`、`SystemLog`（key 是 `log_message`）、`ForceCloseToplevel`（key 是 `close_window`） | 9 |
| 登記、非同步（開行程） | `WaitSecond`、`Login`、`GenerateFile`、`FindToplevel`、`ClickButtonAndHandlePopup` | 5 |
| 登記、輪詢 | `WaitForWidgetEnabled`、`WaitForEventTriggered` | 2 |
| 寫了、沒登記 | `LogMessageCommand`（與 `SystemLog` 重複）、`InteractWithToplevelCommand` | 2 |
| 標了 deprecated | `HandlePopupCommand`（docstring：「從 YAGNI 角度，他應該被刪除」） | 1 |
| 空殼 | `TreeViewManipulatorCommand`（docstring：「暫時先不開發，但留下抽象介面」） | 1 |

22 個裡 16 個能用、4 個不該在、2 個是介面。非同步那五個的 `target=` 全是 `@staticmethod`（`_perform_wait_static`、`_perform_login_static`、`_generate_file_static`、`_find_window_static`、`_handle_popup_static`）——這不是風格，是 Windows 的 `multiprocessing` 用 spawn 起子行程，target 必須是模組層級可以 pickle 的東西，bound method 帶著 Tk 物件過不去。再加上 `FindToplevel` 與 `ClickButtonAndHandlePopup` 靠 `win32gui.FindWindow`／`PostMessage(WM_CLOSE)` 關 `messagebox`，整個 `api/` 在 import 那一行就綁死 Windows；打包成執行檔時還得補 `multiprocessing.freeze_support()`，不然子行程會重新跑一次主程式。

執行器的主迴圈是整個框架的心臟：

[![AutomationRunner 主迴圈的流程圖：start_automation 進入 _run_next_command；先看 _task_queue 有沒有外部插入的任務，有就 pop 第一個交給 CommandFactory 建 command，沒有就從產生器取下一個，產生器耗盡時發 Finished 結束；拿到 command 後發 Start 並呼叫 execute；若 _is_waiting 不是 True 就發 Completed 並用 app.after 10 或 500 毫秒排下一次；若在等待，每 100 毫秒檢查子行程是否還活著，結束後查 _ASYNC_COMMAND_HANDLERS_MAP 呼叫 handler.handle，回 True 發 Completed 繼續，回 False 或任何例外發 Error 並停止。](assets/columns/aca/runner-loop.zh.svg)](assets/columns/aca/runner-loop.zh.svg)

兩個模式：`RUN` 兩條指令間隔 10 毫秒，`DISPLAY` 間隔 500 毫秒讓人看得到畫面在動。整條流程不開第二條 Tkinter 執行緒，所有對 widget 的操作都在主迴圈裡，用 `after` 排程。這一點是對的，Tkinter 不允許跨執行緒碰 widget。

**一般做法**是開一條背景執行緒跑腳本，碰 widget 的時候再 `after_idle` 丟回主執行緒。**我的做法**是整條流程都用 `app.after` 排程、不開第二條執行緒；等待（子行程還活著沒、widget 亮了沒、事件來了沒）全部是每 100 毫秒再排一次自己。兩種做法在 Tkinter 下都能跑，差別在出錯的方式：背景執行緒忘了丟回主執行緒，症狀是偶發的 `RuntimeError: main thread is not in main loop` 或無聲的畫面不更新，而且只在某些時序出現；`after` 鏈的錯是確定性的，一個 callback 丟例外就停在那一步、事件發 `CommandAutomationError`。代價是每一種「等」都要寫成一個會重新排程自己的小狀態機，而且執行器的程式會比一條 `for` 迴圈難讀——`_run_next_command` 一個方法裡有三個 `after` 出口（10 毫秒、500 毫秒、100 毫秒）。`AutomationRunner.py` 頂端同時 `import threading` 與 `import multiprocessing`，`_check_async_result` 用 `isinstance` 兩種都收，是為了留一條以後改成執行緒的路；那條路沒有走過。

## 幾個我現在還認為對的決定

- **腳本是資料。** JSON 可以存檔、傳給別人、放進版本控制、diff。Command pattern 四個賣點（排隊、記錄、撤銷、巨集）裡，「把請求物件化之後可以存」這一個，是這裡真的兌現的。
- **參數由指令自己解析。** `CommandFactory.create_command` 查完表就把 `config` 整個交給 `from_config`，工廠不懂任何參數。程式碼裡的註解寫著「這是最關鍵的修正：讓命令類別的 from_config 靜態方法自行處理所有參數」，可見前一版工廠曾經想自己拆參數。新增一種指令只要改兩處：寫類別、在 `_COMMANDS_MAP` 加一行。
- **先啟監聽，再按按鈕。** `tkinter.messagebox` 會把主執行緒卡住，等它出現再去關就來不及。`ClickButtonAndHandlePopupCommand.execute()` 的順序是：先開一個子行程用 `win32gui.FindWindow` 等標題出現、找到就 `PostMessage(WM_CLOSE)`，然後才 `widget.invoke()`。前一版 `HandlePopupCommand` 標了 deprecated，docstring 寫著「從 YAGNI 角度，他應該被刪除」。
- **失敗就停。** 處理器回 `False`、建立指令失敗、執行丟例外，三種情況都發 `CommandAutomationError` 並把 `_is_running` 設成 `False`。沒有重試。
- **短命的 widget 用弱引用登記。** `WidgetManager` 分兩本：主視窗的 widget 放普通 dict，Toplevel 的放 `weakref.WeakValueDictionary`，視窗關掉就自動消失；`AutoCommandToplevelBase.destroy()` 再補一次明確的解除。
- **密碼不進腳本。** `fill_secret_text` 彈一個輸入框要人當場輸入，JSON 裡只有欄位的描述。

## 為什麼是這一組，不是另一組

這套的組合是：Command（請求物件化）加 Simple Factory（一個 dict 查表）加 Service Locator（`WidgetManager` 用名字找 widget）加 Observer（執行狀態用[上一篇](post:col-aca-2-fsm-bus)的匯流排發出去）加一張處理器查表（非同步結果依 `task_type` 找 `IAsyncResultHandler`）。當時可以選的另外幾組：

| 選項 | 做法 | 為什麼沒選、現在怎麼看 |
|:--|:--|:--|
| 座標式 RPA | `pyautogui` 之類，照螢幕座標點 | 視窗一移、解析度一換就壞；而且我們有程式內部的 widget 可以直接 `invoke()`，不必走螢幕 |
| 一份 Python 腳本 | `[(widget.invoke, ()), (entry.insert, (0, "abc"))]` 一個清單加一個迴圈 | 功能上幾乎等價，少了 JSON、工廠、`from_config`。差別只在「不會寫 Python 的人能不能寫腳本」和「能不能當資料存」。有沒有這種使用者，程式庫裡沒有紀錄【推測】 |
| 先抽 service 層 | 把每個模組的邏輯從 Toplevel 抽成純函式，腳本直接呼叫函式，不碰 widget | 這才是正解的方向。但當時模組的邏輯和畫面黏在一起（第 4 篇的 `main_outer_caller` 是少數抽出來的例外），抽不動，所以選了「操作 widget」這條比較貴的路 |

三加三的對照是：Command 加 Factory 加 Service Locator，對上 service 層加函式清單加直接呼叫。前者在「邏輯還黏在畫面上」的時候可以先動工，後者要先還技術債。我選了前者，代價在下面。

## 那個「STOP」在說什麼

把 `api/` 接進 ACA 之後，我做了一次 `git grep`，結果是這一篇最重要的一段：

- 主視窗只在 `ON_AUTO_MODE` 為真時建 `WidgetManager`，而且只登記了一個名字：`"root"`。
- ACA 正式程式裡**沒有任何一個 Toplevel 繼承 `AutoCommandToplevelBase`**。模組 D 的 `ModuleDF_UIFrame_Toplevel` 繼承的是 `tk.Toplevel`。
- `wait_for_event_triggered` 等的事件 `CommandAutomationWaitForEventSuccess`，整個正式程式沒有任何地方發；唯一發它的是 `api/tests/exp02_advanced/type_ii_toplevel.py` 這支測試腳本。
- 接通之後，`api/` 目錄只被四個 commit 碰過：SDK 升版、單例改用 SDK 版本、補 `agent.md`、清理。沒有再長功能。

也就是說：框架能跑，測試腳本裡的五種示範 Toplevel 也能被它操作，但 ACA 自己的按鈕沒有名字，腳本沒有地方下手。「能接通」和「有接上」是兩件事，而那個 STOP 就是我在接通的當下意識到這點：要讓它有用，得回頭把每個模組視窗改成可登記的基底，而那時候更簡單的做法（先抽 service 層）已經擺在眼前。

## 其他現在看過頭的地方

- **等三秒要開一個行程。** `WaitSecondCommand.execute()` 開一個 `multiprocessing.Process` 去 `time.sleep`，另外還開一個 `multiprocessing.Manager()`，那是第二個子行程，只為了一個共享字典。`app.after(3000, …)` 一行就夠。同樣的模式複製到 `login`、`generate_file`、`find_toplevel`，每個都是「一個 Manager 加一個 Process」。
- **示範程式留在正式模組。** `LoginCommand` 的子行程裡寫死了測試帳號密碼；`GenerateFileCommand` 把字串寫進檔案；`AuthManager` 在建構時開 `multiprocessing.Pool(4)`，沒有任何地方用它。這些是 08-21 那天練習非同步結構留下的。
- **私有狀態外露。** `WaitForWidgetEnabledCommand` 和 `WaitForEventTriggeredCommand` 直接寫 `self._runner._is_waiting = True`、直接呼叫 `self._runner._run_next_command()`。執行器該提供一個 `wait_until(predicate, timeout)`，而不是讓指令伸手進去。
- **事件模組反過來依賴指令模組。** `events/UIEvents.py` 為了型別標註 `from src.hyper_framework.api.APICaller import ICommand`，於是 `events` 和 `api` 互相 import。`agent.md` 把它列為循環依賴風險。
- **兩份一樣的東西、一個空殼。** `LogMessageCommand` 和 `SystemLogCommand` 做同一件事，只有後者登記在表裡；`InteractWithToplevelCommand` 寫好了沒登記；`TreeViewManipulatorCommand` 是空殼，docstring 寫「YAGNI 原則的狀況下，暫時先不開發，但留下抽象介面」。留下介面本身就違反了那條原則。
- **找 Toplevel 要繞一圈 Win32。** `FindToplevelCommand` 用 `win32gui.FindWindow` 等視窗標題出現，找到之後 `ToplevelFoundHandler` 再靠 `app.toplevel_instance`（基底類別建構時塞進父視窗的一個屬性，註解寫「此法應該要再改善一下」）找回 Tkinter 物件。兩邊都在同一個行程裡，直接查 `app.winfo_children()` 就好。這也讓整個框架只能在 Windows 上跑。
- **撤銷、巨集都沒有。** 指令沒有 `undo()`，JSON 以外也沒有別的序列化。Command 的四個賣點，這裡用到一個半：可存的請求、以及插隊用的佇列。

## 現在會怎麼做

- 先抽 service 層。模組 D 其實已經有：`main_outer_caller(df1, df2, config, …)` 是一個不碰畫面的函式。腳本呼叫 service，畫面只是 service 的另一個呼叫端；這樣「批次處理」根本不需要開視窗。
- 真的需要操作畫面的部分（例如回歸測試），保留 JSON 加 `from_config`，保留 `WidgetManager` 的命名，但：所有等待都用 `after` 做成一個小狀態機；執行器提供 `wait_until`；拿掉 `multiprocessing`。
- widget 命名在寫畫面的第一天就做。`register_dynamic_widget` 一行一個，當時沒做是因為「框架先寫完、畫面後面再接」，順序反了。

## 資深工程師會問

**這不就是自己重造一個 GUI 測試框架？**
一半是。差別是它跑在產品裡、對真實視窗操作、可以展示給人看（`DISPLAY` 模式每步停 500 毫秒）。但如果目的只是回歸測試，在 pytest 裡建一個 `Tk()`、呼叫 `widget.invoke()`、`update()` 就能做到大部分，不需要行程、不需要 Win32。

**非同步指令用子行程，結果怎麼回來？**
用 `multiprocessing.Manager().dict()` 當共享容器，子行程寫 `result_container["result"]`，執行器每 100 毫秒看 `process.is_alive()`，結束後 `join()` 再讀。能動，但每個等待都付了兩個行程的代價。

**腳本可以跨平台嗎？**
不能。`FindToplevel`、關彈窗、`PopupManager` 都走 `win32gui`／`win32api`。這和 ACA 本身只支援 Windows 一致，但框架層本來可以不綁。

**`add_task(is_urgent=True)` 這個插隊是誰在用？**
`LoginResultHandler` 和 `FileGenerationResultHandler`：登入或寫檔結束後，插一條 `insert_text` 把訊息寫進畫面上的 log 框。這是「處理器可以在執行中動態加指令」的唯一用例。

**那個 STOP 之後呢？**
2025-11-05 把分支合進 `dev`，之後沒有再動。它現在的狀態是「能用、沒接電」：框架完整，ACA 自己的視窗一個都沒登記。

## 下一篇

模組 D 按下「執行」之後發生的事，是整個 ACA 最難的部分，也是我用最多模式的地方。[下一篇](post:col-aca-4-rule-tree)：比對規則是一棵 Composite 樹，葉子是策略，資料用 Context 注入，還要把另一棵長得完全不一樣的舊樹掛進來。
