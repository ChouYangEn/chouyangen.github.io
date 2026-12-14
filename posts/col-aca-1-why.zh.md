同一所大學，在不同資料庫的作者機構欄位裡，可以被寫成幾十種樣子：全名、縮寫、舊名、加了系所、少了國家、多了一個逗號。要把這些收斂到一份「標準名稱表」，靠人眼一筆一筆對，對不完。

ACA 就是為了這件事寫的桌面工具。這個系列寫的不是它的功能，而是它的架構：我第一次有意識地把好幾個設計模式組在一起，當時為什麼那樣選，現在回頭看哪裡選對、哪裡過頭。

## ACA 是什麼

ACA 是一個用 Python 與 Tkinter 寫的 Windows 桌面程式，做兩件事：

- **權控比對**：把一張待整理的表（例如論文的作者機構欄位）對上一張已標準化的「權控表」（authority table，圖書館學裡控制名稱寫法的那張表），把亂寫的名稱收斂到標準詞。
- **權控表清理**：對權控表自己做分群，把重複、相近的條目合併、正名。

使用者在畫面上走一條固定的路：載入資料（模組 A）、載入權控表（模組 B）、前清理（C）、比對（D）或清理（F）、後清理（G）、合併或回填（H）、匯出（I）。主視窗右邊是四個區塊，左邊是一排按鈕；按鈕要等對的欄位被勾起來才會亮。

它是我工作上為一個做書目計量的研究單位寫的，程式庫是私有的，所以這個系列不放連結；下面每一個說法，我都寫出它來自哪個檔案、哪個類別或哪一天的 commit，讓讀者至少知道證據在哪裡。資料與客戶的細節一律不寫。

## 為什麼這次想把 pattern 用對

在這之前我學過設計模式，也寫過筆記（[設計模式圖鑑](post:col-dpa-1-map)那個系列引用的 DesignPatternPalace 就是）。但筆記裡的模式一次只出現一個。真正的程式裡，一個功能通常要三個模式一起上，而且三個模式配三個模式，有好幾種配法；同樣是三加三，為什麼選 A 不選 B，才是分辨「懂」和「會背」的地方。

ACA 是我第一個刻意這樣做的專案。從 git 歷史看得很清楚：

| 日期 | 發生的事 | 證據 |
|:--|:--|:--|
| 2025-06-17 | 第一個 commit，`src/hyper_framework/events/` 目錄就已經在 | commit「initialize GUI framework and event system structure」 |
| 2025-07-10 | 自己寫的事件匯流排 `SingletonEventManager` | commit「SingletonEventManager」 |
| 2025-07-11 | 虛擬捲動表格的第一個實驗 | commit「Try Build Virtual Render Treeview, Use 10 Object To Display 20 Items」 |
| 2025-07-24 | 三個 FSM 實驗版本，同一天接進主視窗 | `exps/FSM/`、commit「integrate FSM-based UI updater」 |
| 2025-08-05 → 08-07 | 比對規則樹寫了一版、兩天後整個重寫成 Composite | commit 訊息各帶「Mega 7 Commits」 |
| 2025-08-20 → 08-26 | 一週內長出 Command 自動化框架 | `src/hyper_framework/api/` |
| 2025-10-29 | 自動化接進 ACA，commit 訊息裡自己寫下「應該重新考慮更簡單的做法」 | commit「feat, STOP: …」 |
| 2026-04-22 → 05-04 | 十二個階段的規則樹清理，分支叫 `strangler_pattern` | commit「[stage1] … [stage12]」 |
| 2026-06-18 → 06-24 | 表格元件被重新分析、重寫、抽成獨立套件 | `exps/new_infinity_treeview/*.md` |

事件目錄在第一天就存在，這句話很誠實地說明了一件事：很多模式不是被需求逼出來的，是我先知道它們、想用用看。這個系列要做的，就是把「想用用看」和「真的需要」分開。


## 第一個 commit 之前：2025 年 4 月到 6 月

git 歷史從 6 月 17 日開始，但決定不是那天做的。往前翻每週的進度簡報，可以把前史排出來：

| 週 | 當時在做的事 |
|:--|:--|
| 2025-05-06、05-13 | 選型。評估過三個現成的資料流程工具：Spoon（Pentaho Data Integration）、Kedro、KNIME，KNIME 還做了一次示範。結論是「不建議用 Spoon」，另外兩個也沒有採用：它們都要使用者在工具裡拼流程，而這裡要的是比對規則本身可以當資料換掉、而且要打包給不寫程式的同事。於是決定自己寫一層框架，當時叫 Hyper Framework。 |
| 2025-05-27 | 第一張設計圖：所有工作切成「資料輸入 → 前處理 → 核心運算 → 後處理 → 輸出」五段，段與段之間只允許兩種型別（表格，或字串清單），運算單元用策略模式換。痛點寫得很直接：各支程式各自為政，要先收成一個函式庫，再長 GUI。 |
| 2025-06-03 | 模組 A 到 J 的第一版分工（v6 文件）：每個模組都要能從 Excel、SQL、DataFrame 三種來源進出、可以分階段執行、有斷點。 |
| 2025-06-24 | 五層架構圖：底層（簡報上寫「憲法」，改了全部要跟著改）、延伸層（「法律」，功能在這裡長）、橋樑層、資料層、使用者介面；一個請求的六步：請求 → 命令 → 向資料層要資料 → 送資料 → 回結果 → 顯示。那一週的進度估計是「不到 10%」。 |

[![2025 年 6 月 24 日簡報裡的第一張 GUI 截圖：空的主視窗，左邊一排按鈕、右邊四個還沒載入資料的區塊。](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)

幾個那時候定下、後來沒有改的決定：

- Python 3.11.12。簡報上寫了三條理由：pandas 2.2 的支援、PyInstaller 5 系列只支援到 3.11（打包成單一執行檔是硬需求）、GIL 的行為是已知的。
- 模組的切法。A 到 I 九個模組（J 是底層）從 6 月 3 日那份文件到最後一次 commit 沒有改過名字，改的是模組內部。
- 框架先於功能。上一節的 commit 表看得到結果（事件目錄第一天就在），這裡看得到來源：5 月 27 日那張圖已經寫著「先 LIB 再 GUI」。

2025-07-08 的進度板記著各模組的完成度：A 22.62%、B 10.4%、C 66.77%、D 24.15%（備註「平行運算出現問題」）、H 10.25%。前清理（C）最先成形不是偶然：它是五段裡最不依賴其他段的一段，也是下面「三十六個清理策略」那一節的主角。

[![2025 年 7 月 8 日的模組進度板：A 22.62%、B 10.4%、C 66.77%、D 24.15%、H 10.25%。](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)

## 它有多大

數字來自 `dev` 分支（2025-06-17 到 2026-10-13 的最後一次合併）：

| 項目 | 數量 |
|:--|--:|
| commit | 707 |
| `src/` 裡的 Python 檔 | 231 |
| `src/` 裡的 Python 行數（含註解與空行） | 約 24,000 |
| 其中 `hyper_framework/`（框架層） | 約 6,300 行、68 檔 |
| 其中 `lib/`（演算法） | 約 6,700 行、74 檔 |
| 其中 `main_window/`（畫面與業務） | 約 9,600 行、81 檔 |

框架層占了四分之一。這個比例本身就是後面幾篇要談的事。


下面這張圖是用正規表示式掃 `src/` 裡的 `from src.… import` 算出來的套件依賴（2026-10-13 的 `origin/dev`；同一個子套件內部的 import 不計，箭頭上的數字是 import 行數）：

[![ACA src 套件依賴圖：三層由上而下是 main_window、hyper_framework、lib；黑色箭頭是順向依賴，紅色虛線是兩條反向邊，FSM 回頭 import GUI 元件、events 回頭 import api；下方是各套件對第三方套件的 import 行數矩陣。](assets/posts/col-aca-1-why/ink-module-deps.svg)](assets/posts/col-aca-1-why/ink-module-deps.svg)

三層的方向大致是對的：GUI 依賴框架、框架依賴演算法庫，`lib/` 沒有任何一行 import 回 `main_window/`。但有兩條紅色虛線是反向的，而且都出在框架層：

- `hyper_framework/FSM/tk_widget_builder_fsm_model_base.py` import 了 `main_window.gui.components.infinity_treeview_compat` 與 `main_window.gui.core.main_window_v2_temp_objects`：狀態機在「載入完成」那一態要建表格元件，就直接去 GUI 層拿。
- `hyper_framework/events/UIEvents.py` import 了 `hyper_framework.api.APICaller.ICommand`：自動化的事件帶著 Command 物件當參數，事件層因此認識了 api 層。

這兩條是技術債，不是設計。對的做法是 FSM 收一個「怎麼建表格」的工廠函式當參數、事件只帶 Command 的識別字；當時沒這樣做，是因為兩邊都只有一個呼叫者，多繞一層看起來多餘。代價在 2026 年把表格元件抽成獨立套件時付了：得先把 `infinity_treeview_compat` 這個轉接檔留在原位，FSM 才不用跟著改。

## 四層與四條線

[![ACA 的四層架構圖：最上層是主視窗 v2，左邊 ModuleButtonsProxy 持有按鈕解鎖規則，右邊四個 ToggleSectionFrame 各帶一個 WidgetBuilderFSM；中間一條 SingletonEventManager 事件匯流排；第三層是 Module C／G、D／F、H 的 Toplevel 視窗和自動化框架的 JSON 腳本、AutomationRunner、Command 物件、WidgetManager；最下層是演算法庫的 EntireCompareTree 規則樹引擎、PRISTree 約束樹、isd_str_sdk 策略表，以及 GlobalDFSingletonManager 持有的 DataFrame。虛線代表事件，實線代表直接呼叫或注入的 callback。](assets/columns/aca/architecture.zh.svg)](assets/columns/aca/architecture.zh.svg)

由上往下四層：主視窗、事件匯流排、模組視窗與自動化框架、演算法庫。穿過這四層的，是四條各自獨立的設計線，剛好對應接下來的四篇：

1. **[FSM 加事件匯流排](post:col-aca-2-fsm-bus)**：四個區塊怎麼知道彼此變了。每個區塊的內容由一個三態的狀態機建出來，區塊之間用事件通知；按鈕解鎖的規則集中在一個 Proxy 裡。
2. **[Command 自動化](post:col-aca-3-command)**：一份 JSON 怎麼把整個畫面跑一遍。Command 物件、工廠、一個靠 `app.after` 輪詢的 Runner、一個給 widget 取名字的登記簿。
3. **[規則樹](post:col-aca-4-rule-tree)**：比對規則是一棵 Composite 樹，葉子是字串比對策略，資料用 Context 物件注入；還要把另一棵結構完全不同的舊約束樹掛進來。
4. **[表格元件](post:col-aca-5-treeview)**：幾萬列資料要在 Tkinter 裡捲得順，第一版用三層 Mixin 疊起來，一年後拆掉重寫成 Facade 加 plugin。

最後一篇是[總表](post:col-aca-6-retro)：每一條線當時選了什麼、為什麼、現在看代價是什麼、現在會怎麼做。

系列是 2026 年 12 月整理成文的；每一篇的日期壓回那個設計成形的月份，方便跟 git 歷史對照。

## 三十六個清理策略，與它們的型別守衛

四條線之外還有一塊不成「線」、但每天都在用的東西：前清理（模組 C）的字串策略。放在這一篇，是因為它最能說明這個專案的一個習慣——把每一個小運算都做成可以換的物件。

[![模組 C 前清理視窗：左邊是分類的清理策略清單，右邊是選好的策略串與參數，底下是處理前後的對照預覽，示意資料。](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)

`src/lib/processors_strategies/cleaning_module/str_processors.py` 裡有 36 個 `class StrFunc_*`，畫面上分成八類：不處理、字串簡易變型、單字詞換順序、保留篩選、特殊符號清除、特殊變換（取代）、文字字詞校正、透過權控表替換字詞。使用者在模組 C 裡挑幾個排成一串，`StrProcessorChain` 照順序套到選定的欄位上，結果寫進一欄名字帶 `[EDIT]` 前綴的新欄位，原欄不動。

**一般做法**是一個 dict 對到一串函式，或者乾脆一條 pandas 的 `.str` 鏈。**我的做法**是每個策略一個類別，繼承 `StrProcessorBase`（無參數）、`StrProcessorWithParamBase`（一個參數）、`StrProcessorWithListStrParam`／`StrProcessorWithListTupleStrParam`（清單參數），並且在 `base/processor_base.py` 裡用兩個裝飾器把型別釘住：

- `enforce_types(input_type, output_type)`：進來的 `self.input_str` 不是宣告的型別、或回傳值不是宣告的型別，直接 `raise TypeError`。
- `enforce_types_with_pars_check(input_type, output_type, param_type)`：多檢查第一個參數。

為什麼要這樣：策略是使用者在畫面上任意排列的。一條 `.str` 鏈的順序是寫程式的人決定的，錯了自己會發現；一串由使用者拼出來的策略，「上一個吐出 list、下一個以為是 str」這種錯要跑到那一列才炸，而且訊息是 pandas 的。型別守衛把它提前到第一列、而且訊息指得出是哪個策略。代價是每個策略多一層 class 樣板，36 個加起來多出的行數我沒有量，【估】兩三百行。

同一個套件裡還有一組靠位元旗標選資料的策略：`UnionLetterExcelACTableContext` 是一個 singleton，持有八類替換表，`ACTableType(IntFlag)` 的八個值（STOPWORD、SYMBOL、ENCODING、FOREIGN、COMPANY、SCHOOL、ORG、HOSPITAL）可以用 `|` 組合，`get_data(mask)` 回傳組合後的表；`StrFunc_ExcelACTable_UnionLetter_*` 每個旗標一個策略，另有 `_ALLOrg` 是 `SCHOOL | ORG | HOSPITAL | COMPANY` 的組合。IntFlag 在這裡用得順手：八張表要任意組合，寫八個布林參數太長。

但同一個套件裡也有一個反例，提醒我型別守衛守不到的地方。`utils.py` 裡的 `RuntimeMatchingController` 是一個 `Enum`（AllMatch、MatchBreak、ExactMatchBreak、FuzzyMatchBreak、ExactMetBreak、FuzzyMetBreak），`MatchSession.mode` 的型別就是它，旁邊還留著一行 `### FIXME: string compare will be slower than boolean flag ###`。然後有八個地方寫的是 `….mode == "MatchBreak"`：Enum 成員跟字串比，永遠是 False，「配到就停」這個模式從來沒有生效過，而且不會報錯。那個 FIXME 擔心的是比字串慢，真正的問題是比字串根本比不到。這是 2026 年重讀程式碼才發現的，不在任何 commit 訊息裡；守衛守的是策略的進出型別，守不到策略之間傳的狀態。

## 這個系列怎麼寫

每一篇固定有這幾段：遇到的問題；考慮過的選項，特別是「為什麼是這幾個模式的組合，不是另一組」；決定與證據；現在回頭看的缺點與還沒解的問題；最後一段是我想像一位資深工程師會問的問題，答案照實寫。文章前面有一張決策摘要卡。

幾條規矩：

- 沒有在程式碼或 git 歷史裡看到的事，不寫。推測的地方標【推測】，沒量過的標【待實測】。
- 「當時為什麼這樣做」有兩種來源：程式碼裡的註解與 commit 訊息，這是證據；我現在的回憶，這是推測。兩種我會分開寫。
- 2025 年的 commit 沒有 AI 協作的署名。2026 年 3 月起，commit 訊息開始出現與 coding agent 協作的註記；2026 年 6 月的表格元件分析與重寫、各模組的 `agent.md` 說明文件，是 AI coding agent 依我的要求執行的，分析的範圍、重寫的邊界、要不要接受，由我決定。文中引用那些文件時會說明。
- 模式的寫法本身不再教。需要查定義時，請翻[設計模式圖鑑](post:col-dpa-1-map)；需要「什麼時候不該用」的框架，請看[為什麼要懂設計模式](post:col-dpp-1-three-levels)。

## 資深工程師會問

**為什麼是 Tkinter，不是 Qt 或 web？**
程式庫裡沒有一份文件寫下這個決定。能確定的事實是：目標環境是 Windows（用到 `pywin32`），而且要打包成單一執行檔（根目錄有三份 PyInstaller 的 spec）。Tkinter 內建、打包最省事，是我現在能想到最可能的理由，但這是【推測】。

**這些模式是不是為了學而學？**
一部分是，而且我會在每一篇指出是哪一部分。事件目錄在需求出現之前就存在；自動化框架在接上真正的畫面之前就寫完了。但也有反例：規則樹的 Composite 是在第一版二元樹寫不下去之後才換的，兩天內的兩個版本都在歷史裡。

**第一天就有框架層，那產品呢？**
產品的部分在 `main_window/`，9,600 行，是三層裡最大的；另外 `StableProjs/` 裡有一條已經穩定、打包成執行檔的回填工作流程。這個系列不講它們，因為它們與使用者的資料綁得太緊。

**你憑什麼說哪裡過度設計？**
三種證據：後來被刪掉或沒人呼叫的程式（`git grep` 查得到）；我自己留在註解和 commit 訊息裡的懷疑（「nasty」「應該重新考慮更簡單的做法」）；還有 2026 年那兩次重寫實際拿掉了什麼。沒有這三種證據的地方，我只寫「現在會換一種做法」，不寫「當時錯了」。

## 下一篇

從主視窗開始。[四個區塊怎麼知道彼此變了](post:col-aca-2-fsm-bus)：三個狀態的 FSM、一條自己寫的事件匯流排，以及一個其實是 Mediator 的 Proxy。
