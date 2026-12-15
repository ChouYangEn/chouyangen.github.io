2025 年 10 月 29 日，我把自動化框架接進 ACA，commit 訊息是這樣寫的：「feat, STOP: successfully integrate AutoAPIModule with ACA, however, i think we should reconsider using a easier method or not」。接通的那一刻，我自己先寫下了懷疑。

這一篇我想說明那個被接通的東西：一套讓 Tkinter 畫面可以被一份 JSON 驅動的自動化框架。我會先講它長什麼樣、哪些決定我現在還認為對，再講那個「STOP」到底在說什麼。

先簡單交代背景。ACA 是我 2025 年在實驗室寫的 Tkinter 桌面工具，把寫法不一的機構名稱對到標準名稱（權控）；使用者每做一次比對要在畫面上點七八步。這套框架我在同年 8 月 20 到 26 日的一週內寫完：十六種指令、一個工廠、一個靠 `app.after` 輪詢的執行器、一本給 widget 取名字的登記簿，全部是我寫的；[上一篇](post:col-aca-2-fsm-bus)講的事件匯流排在這裡拿來回報執行狀態。

## 問題

我給它的用途是「批次處理、回歸測試、無人值守流程」（`api/agent.md` 也是這樣寫）：主程式開起來之後，背景執行一份指令清單，模擬使用者填表、點按鈕、選下拉、等事件、關彈窗。腳本長這樣：

```json
{ "tasks": [
  { "command_type": "fill_text",    "widget_name": "root_entry", "content": "abc" },
  { "command_type": "click_button_and_handle_popup", "widget_name": "root_run", "popup_title": "完成" },
  { "command_type": "wait_for_widget_enabled", "widget_name": "root_export", "timeout": 15 },
  { "command_type": "log_message",  "msg": ["info", "done"] }
] }
```

我當時為什麼想要這個，沒有留下文字；現在回想，最可能的原因是同一條流程每次都要手點七八步，我想讓它可以重現。

那一週我寫得非常快：8 月 19 日我在進度簡報裡記了三個階段加總 4,848 行，旁邊寫著「破紀錄」；`api/` 前後 48 個 commit，39 個落在那一週。接進產品之後，`api/` 只再被四個 commit 碰過。寫得快、接上得少，這個對比就是後面那個「STOP」的伏筆。

## 我決定的範圍

| 選項 | 代價 |
|:--|:--|
| 座標式 RPA（`pyautogui` 照螢幕座標點） | 視窗一移、解析度一換就壞；而且 widget 就在同一個行程裡，可以直接 `invoke()` |
| 一份 Python 清單加一個迴圈：`[(widget.invoke, ()), (entry.insert, (0, "abc"))]` | 功能幾乎等價，少了 JSON、工廠、`from_config`。差別在「不會寫 Python 的人能不能寫腳本」；而這種使用者是否真的存在，我當時並沒有確認 |
| 先抽 service 層：把模組邏輯從視窗抽成純函式，腳本直接呼叫函式 | 正解的方向。但當時模組邏輯和畫面黏在一起，抽不動 |
| JSON 腳本加 Command、Simple Factory、Service Locator、`app.after` 輪詢的執行器 | 邏輯還黏在畫面上時就能動工；代價是框架先寫完、畫面後面才接 |

我選了第四條（Service Locator：一本按名字找物件的登記簿，這裡登記的是 widget）。兩組放在一起看，是 Command 加 Factory 加 Service Locator，對上 service 層加函式清單加直接呼叫：前者可以先動工，後者要先還技術債。

有幾件事不是我能決定的：ACA 只支援 Windows、要打包成單一執行檔，是上一篇說的硬需求，所以關彈窗走 `win32gui`、打包要補 `multiprocessing.freeze_support()`；Windows 的 `multiprocessing` 用 spawn 起子行程，target 必須是模組層級可以 pickle 的東西，所以非同步指令的 target 全是 `@staticmethod`，這是平台限制，跟風格無關；Tkinter 不允許跨執行緒碰 widget，這條規定決定了執行器的形狀。

## 做了什麼

### 一、腳本是資料，參數由指令自己解析

[![Command 自動化框架總覽：左起腳本 JSON、CommandFactory 查 _COMMANDS_MAP、AutomationRunner 用 app.after 輪詢、WidgetManager 按名字找部件；下方列出全部 Command 類別與 Windows 相依，底部是五個 CommandAutomation 事件。](assets/posts/col-aca-3-command/ink-command-automation.svg)](assets/posts/col-aca-3-command/ink-command-automation.svg)

| 元件 | 做什麼 |
|:--|:--|
| `ICommand` | 兩個方法：`execute()`，以及靜態的 `from_config(config, widget_manager, runner, app)`。每種指令自己解析自己的參數 |
| `CommandFactory` | 一個 `dict[str, type]` 叫 `_COMMANDS_MAP`，查到類別就呼叫它的 `from_config`；工廠不懂任何參數 |
| `AutomationRunner` | 執行引擎：一個產生器照順序產出指令，一個 `_task_queue` 讓外部插隊，主迴圈用 `app.after` 串起來 |
| `WidgetManager` | 給 widget 取名字的登記簿：主視窗的放普通 dict，Toplevel 的放 `WeakValueDictionary`，視窗關掉就自動消失 |
| `IAsyncResultHandler` 與五個實作 | 非同步指令結束後依 `task_type` 查表找處理器，回傳 `bool` 決定流程要不要繼續 |
| 五個事件 | `CommandAutomationStart`／`Completed`／`Finished`／`Error`、`WaitForEventSuccess`，發在上一篇的匯流排上 |

有幾個決定我到現在還認為是對的。JSON 可以存檔、傳給別人、進版本控制、diff；Command 四個賣點（排隊、記錄、撤銷、巨集）裡，「把請求物件化之後可以存」這一個真的兌現了。新增一種指令只要寫類別、在 `_COMMANDS_MAP` 加一行；我在程式碼裡留過一句註解：「這是最關鍵的修正：讓命令類別的 from_config 靜態方法自行處理所有參數」，因為前一版我曾經讓工廠自己拆參數。`tkinter.messagebox` 會把主執行緒卡住，所以 `click_button_and_handle_popup` 先開子行程等彈窗標題出現、找到就 `PostMessage(WM_CLOSE)`，然後才 `widget.invoke()`：先啟監聽，再按按鈕。處理器回 `False`、建立指令失敗、執行丟例外，三種都發 `CommandAutomationError` 停下來，沒有重試。密碼不進腳本，`fill_secret_text` 當場彈輸入框。

### 二、二十二個類別裡能用的十六個

[![自動化框架的 UML 類別圖：ICommand 介面有 execute 與靜態的 from_config；ITkWidgetCommand 持有一個 widget，底下是 FillText、InsertText、ClickButton、CheckboxSetting、OptionSelect、Scroll；非同步指令 WaitSecond、Login、GenerateFile、FindToplevel、ClickButtonAndHandlePopup 直接實作 ICommand，在 execute 裡啟動 multiprocessing.Process 再交給 runner.wait_for_async_result；輪詢指令 WaitForWidgetEnabled 與 WaitForEventTriggered 用 app.after 輪詢並直接設定 runner._is_waiting；CommandFactory 查 _COMMANDS_MAP 後呼叫 from_config；AutomationRunner 持有指令產生器與緊急佇列，發 CommandAutomation 系列事件，非同步結果交給 IAsyncResultHandler；WidgetManager 用靜態 dict 與 WeakValueDictionary 登記 widget。](assets/columns/aca/command-classes.svg)](assets/columns/aca/command-classes.svg)

腳本叫得到的是登記在 `_COMMANDS_MAP` 裡的十六種，分三類：

| 類型 | 指令 | 怎麼等 |
|:--|:--|:--|
| 同步，直接操作 widget | `fill_text`、`insert_text`、`click_button`、`checkbox_setting`、`option_select`、`scroll`、`log_message`、`close_window`、`fill_secret_text` | 做完就算完成 |
| 非同步，開子行程 | `wait_seconds`、`login`、`generate_file`、`find_toplevel`、`click_button_and_handle_popup` | `multiprocessing.Process` 加一個 `Manager().dict()` 當結果容器，執行器每 100 毫秒看 `is_alive()` |
| 輪詢，不開行程 | `wait_for_widget_enabled`、`wait_for_event_triggered` | 自己用 `app.after(100, …)` 每 100 毫秒檢查，逾時發 `CommandAutomationError` |

`APICaller.py`（1,222 行）裡實際的 Command 類別有 20 個，加兩個基底 22 個。沒登記的那幾個，比登記的更能說明我那一週的狀態：`LogMessageCommand` 與 `SystemLog` 做同一件事，只有後者登記；`InteractWithToplevelCommand` 寫好了沒登記；`HandlePopupCommand` 標了 deprecated，docstring 寫「從 YAGNI 角度，他應該被刪除」；`TreeViewManipulatorCommand` 是空殼，docstring 寫「暫時先不開發，但留下抽象介面」。22 個裡 16 個能用、4 個不該在、2 個是介面。

### 三、執行器不開第二條執行緒

[![AutomationRunner 主迴圈的流程圖：start_automation 進入 _run_next_command；先看 _task_queue 有沒有外部插入的任務，有就 pop 第一個交給 CommandFactory 建 command，沒有就從產生器取下一個，產生器耗盡時發 Finished 結束；拿到 command 後發 Start 並呼叫 execute；若 _is_waiting 不是 True 就發 Completed 並用 app.after 10 或 500 毫秒排下一次；若在等待，每 100 毫秒檢查子行程是否還活著，結束後查 _ASYNC_COMMAND_HANDLERS_MAP 呼叫 handler.handle，回 True 發 Completed 繼續，回 False 或任何例外發 Error 並停止。](assets/columns/aca/runner-loop.zh.svg)](assets/columns/aca/runner-loop.zh.svg)

一般做法是開一條背景執行緒跑腳本，碰 widget 時再 `after_idle` 丟回主執行緒。我選的做法是整條流程都用 `app.after` 排程：`RUN` 模式兩條指令間隔 10 毫秒，`DISPLAY` 模式間隔 500 毫秒讓人看得到畫面在動；每一種「等」（子行程還活著沒、widget 亮了沒、事件來了沒）都是每 100 毫秒再排一次自己。

兩種做法差在出錯的方式。背景執行緒忘了丟回主執行緒，症狀是偶發的 `RuntimeError: main thread is not in main loop` 或無聲的畫面不更新，只在某些時序出現；`after` 鏈的錯是確定性的，一個 callback 丟例外就停在那一步、發 `CommandAutomationError`；這只限同步與輪詢指令，開子行程的五種什麼時候結束不由主迴圈決定。代價是每一種等都要寫成一個會重新排程自己的小狀態機，`_run_next_command` 一個方法裡有三個 `after` 出口（10、500、100 毫秒），比一條 `for` 迴圈難讀。

## 驗證到哪裡

- 框架能跑：`api/tests/` 裡五種示範 Toplevel 都能被腳本操作，載入腳本有三條路（命令列路徑、內建預設、檔案對話框）。
- 接進 ACA 之後我回頭檢查了一次，結果很尷尬：主視窗只在 `ON_AUTO_MODE` 為真時建 `WidgetManager`，而且只登記了一個名字 `"root"`；ACA 正式程式裡沒有任何一個 Toplevel 繼承可被自動化的基底 `AutoCommandToplevelBase`，模組 D 的視窗繼承的是 `tk.Toplevel`；`wait_for_event_triggered` 等的事件，整個正式程式沒有地方發，唯一發它的是一支測試腳本。
- ACA 自己的按鈕沒有名字，腳本沒有地方下手。所以「能接通」和「有接上」是兩件事：框架完成度 100%，對產品的效用 0%。那個 STOP，就是我在接通當下意識到這點：要讓它有用，得回頭把每個模組視窗改成可登記的基底，而更簡單的做法（先抽 service 層）已經擺在眼前。一週後分支合進 `dev`，之後沒有再動。我現在的做法寫在最後一節：先抽 service 層，寫畫面的第一天就幫 widget 取名字。
- 還沒做到或沒確認的：跨平台做不到（`FindToplevel`、關彈窗都走 `win32gui`，框架層本來可以不綁）；有沒有不寫程式的使用者會寫 JSON 腳本，我始終沒有確認；`add_task(is_urgent=True)` 這個插隊只有兩個處理器在用，登入或寫檔結束後插一條 `insert_text` 把訊息寫進畫面的 log 框。

## 代價與沒做的

- 等三秒要開兩個行程：`WaitSecondCommand` 開一個 `Process` 去 `time.sleep`，再開一個 `Manager()` 只為了一個共享字典。`app.after(3000, …)` 一行就夠；同樣的模式複製到 `login`、`generate_file`、`find_toplevel`。
- 示範程式留在正式模組：`LoginCommand` 的子行程寫死了測試帳密，`GenerateFileCommand` 把字串寫進檔案，`AuthManager` 建構時開 `multiprocessing.Pool(4)` 沒人用。
- 私有狀態外露：兩個輪詢指令直接寫 `self._runner._is_waiting = True`、直接呼叫 `_run_next_command()`；執行器該給一個 `wait_until(predicate, timeout)`。
- `events/UIEvents.py` 為了型別標註 import 了 `ICommand`，events 與 api 互相 import，就是[開場那篇](post:col-aca-1-why)依賴圖上的反向邊之一。
- 找 Toplevel 繞一圈 Win32：兩邊在同一個行程裡，直接查 `app.winfo_children()` 就好。
- 撤銷、巨集都沒有；Command 的四個賣點用到一個半。
- 如果現在重來，我會先抽 service 層。模組 D 其實已經有一個不碰畫面的函式 `main_outer_caller(df1, df2, config, …)`，腳本呼叫它，畫面只是另一個呼叫端；真的要操作畫面的部分（回歸測試）保留 JSON 與命名，拿掉 `multiprocessing`，widget 命名在寫畫面的第一天就做。

## 下一篇

模組 D 按下「執行」之後發生的事，是整個 ACA 最難的部分，也是我用最多模式的地方。[下一篇](post:col-aca-4-rule-tree)：比對規則是一棵 Composite 樹，葉子是策略，資料用 Context 注入，還要把另一棵長得完全不一樣的舊樹掛進來。
