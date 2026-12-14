同一所大學，在不同資料庫的作者機構欄位裡可以有幾十種寫法：全名、縮寫、舊名、加了系所、少了國家、多一個逗號。靠人眼一筆一筆對到標準名稱，對不完。

ACA 是為這件事寫的桌面工具。這一篇講它是什麼、哪些決定是我做的、哪些不是，以及接下來五篇怎麼讀。

先交代背景。2025 年我在大學一個做書目計量的實驗室工作，同事要把幾十萬條寫法不一的機構名稱對到一份標準名稱表，這件事叫權控（authority control）。ACA 是我用 Python 與 Tkinter 寫的 Windows 桌面程式，`dev` 分支 707 個 commit、`src/` 約 24,000 行，從頭到尾一個人寫；後來成為研究資料平台的前身。程式庫私有，不放連結；每個說法寫出它來自哪個檔案或 commit，沒看到的不寫，回憶標【推測】，沒量過的標【待實測】。2025 年的 commit 沒有 AI 協作；2026 年起部分分析與重寫交給 coding agent，提到時會說哪些是我決定、哪些是它做的。

## 問題

ACA 做兩件事。權控比對：把一張待整理的表（例如論文的作者機構欄）對上權控表，把亂寫的名稱收斂到標準詞。權控表清理：對權控表自己分群，合併重複與相近的條目。使用者走一條固定的路：載入資料（模組 A）、載入權控表（B）、前清理（C）、比對（D）或清理（F）、後清理（G）、合併或回填（H）、匯出（I）。主視窗右邊四個區塊、左邊一排按鈕，按鈕要等對的欄位被勾起來才亮。

它長到多大：

| 項目 | 數量 |
|:--|--:|
| commit（`dev` 分支，2025-06 到 2026-10） | 707 |
| `src/` 的 Python 檔／行數（含註解與空行） | 231 檔／約 24,000 行 |
| `hyper_framework/`（框架層） | 約 6,300 行、68 檔 |
| `lib/`（演算法） | 約 6,700 行、74 檔 |
| `main_window/`（畫面與業務） | 約 9,600 行、81 檔 |

框架層占四分之一。這個比例是後面幾篇要談的事。

## 我決定的範圍

git 歷史從 2025 年 6 月 17 日開始，決定不是那天做的。往前翻每週的進度簡報，5 月評估過三個現成的資料流程工具：

| 選項 | 代價 |
|:--|:--|
| Spoon（Pentaho Data Integration）、Kedro、KNIME（KNIME 做過一次示範） | 都要使用者在工具裡拼流程；這裡要的是比對規則本身可以當資料換掉，而且要打包給不寫程式的同事。簡報結論「不建議用 Spoon」，另外兩個也沒採用 |
| 自己寫一層框架（當時叫 Hyper Framework） | 全部自己來。5 月底那張設計圖已寫著「先 LIB 再 GUI」：先收成函式庫，再長畫面 |

我定的，而且後來沒改的：

- Python 3.11，三條理由寫在簡報上：pandas 2.2 的支援、PyInstaller 5 系列只支援到 3.11、GIL 的行為已知。
- 模組切法。A 到 I 九個模組（J 是底層）從 6 月初那份文件到最後一次 commit 沒改過名字，改的是內部。
- 框架先於功能。第一個 commit 那天 `src/hyper_framework/events/` 目錄就在。
- 四條設計線各用哪一組模式（下一節）。

不是我挑的：目標環境是 Windows、要打包成單一執行檔，這是硬需求；權控表與標準詞自帶的約束條件格式沿用校內既有系統；為什麼用 Tkinter 而不是 Qt 或 web，程式庫裡沒有文件，「內建、打包最省事」是【推測】。

## 做了什麼

### 一、五段式設計與九個模組

5 月底的第一張設計圖把所有工作切成「資料輸入 → 前處理 → 核心運算 → 後處理 → 輸出」五段，段與段之間只允許兩種型別（表格，或字串清單），運算單元用策略模式換。6 月初定了模組 A 到 J 的分工：每個模組要能從 Excel、SQL、DataFrame 三種來源進出、可分階段執行、有斷點。6 月 24 日畫了五層架構圖（底層、延伸層、橋樑層、資料層、使用者介面），那一週的完成度估「不到 10%」。

[![2025 年 6 月 24 日簡報裡的第一張 GUI 截圖：空的主視窗，左邊一排按鈕、右邊四個還沒載入資料的區塊。](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)

7 月 8 日的進度板記著各模組完成度：A 22.62%、B 10.4%、C 66.77%、D 24.15%（備註「平行運算出現問題」）、H 10.25%。前清理最先成形，因為它是五段裡最不依賴其他段的一段。

[![2025 年 7 月 8 日的模組進度板：A 22.62%、B 10.4%、C 66.77%、D 24.15%、H 10.25%。](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)

### 二、四層與四條線

[![ACA 的四層架構圖：最上層是主視窗 v2，左邊 ModuleButtonsProxy 持有按鈕解鎖規則，右邊四個 ToggleSectionFrame 各帶一個 WidgetBuilderFSM；中間一條 SingletonEventManager 事件匯流排；第三層是 Module C／G、D／F、H 的 Toplevel 視窗和自動化框架的 JSON 腳本、AutomationRunner、Command 物件、WidgetManager；最下層是演算法庫的 EntireCompareTree 規則樹引擎、PRISTree 約束樹、isd_str_sdk 策略表，以及 GlobalDFSingletonManager 持有的 DataFrame。虛線代表事件，實線代表直接呼叫或注入的 callback。](assets/columns/aca/architecture.zh.svg)](assets/columns/aca/architecture.zh.svg)

由上往下四層：主視窗、事件匯流排、模組視窗與自動化框架、演算法庫。穿過四層的是四條各自獨立的設計線，對應接下來四篇：

1. **[FSM 加事件匯流排](post:col-aca-2-fsm-bus)**：四個區塊怎麼知道彼此變了。每個區塊的內容由一個三態狀態機建出來，區塊之間用事件通知，按鈕解鎖的規則集中在一個 Proxy 裡。
2. **[Command 自動化](post:col-aca-3-command)**：一份 JSON 怎麼把整個畫面跑一遍。Command 物件、工廠、一個靠 `app.after` 輪詢的 Runner、一本給 widget 取名字的登記簿。
3. **[規則樹](post:col-aca-4-rule-tree)**：比對規則是一棵 Composite 樹，葉子是字串比對策略，資料用 Context 物件注入；另一棵結構不同的舊約束樹要掛進來。
4. **[表格元件](post:col-aca-5-treeview)**：幾萬列資料要在 Tkinter 裡捲得順，第一版用三層 Mixin 疊，一年後重寫成 Facade 加 plugin。

最後一篇是[總表](post:col-aca-6-retro)。系列是 2026 年 12 月整理成文的，每篇日期壓回那個設計成形的月份，方便對 git 歷史。

### 三、三十六個清理策略與型別守衛

[![模組 C 前清理視窗：左邊是分類的清理策略清單，右邊是選好的策略串與參數，底下是處理前後的對照預覽，示意資料。](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)

四條線之外，前清理（模組 C）的字串策略每天都在用，也最能說明這個專案的習慣：每個小運算都做成可以換的物件。`str_processors.py` 裡有 36 個 `StrFunc_*` 類別，畫面上分八類；使用者挑幾個排成一串，`StrProcessorChain` 照順序套到選定的欄位，結果寫進名字帶 `[EDIT]` 前綴的新欄，原欄不動。

一般做法是一個 dict 對到一串函式，或一條 pandas 的 `.str` 鏈。我讓每個策略繼承一個基底類別，再用兩個裝飾器把型別釘住：進來的字串或回傳值不是宣告的型別，直接 `raise TypeError`。理由是策略的順序由使用者在畫面上排，不是寫程式的人排；「上一個吐 list、下一個以為是 str」這種錯，型別守衛把它提前到第一列，訊息指得出是哪個策略。代價是每個策略多一層 class 樣板，36 個多出的行數沒量，【估】兩三百行。

同一個套件裡另有一組靠 `IntFlag` 選替換表的策略：八類表（停用詞、符號、學校、機構、醫院……）用 `|` 任意組合，`get_data(mask)` 回傳組合後的表；寫八個布林參數太長。

## 驗證到哪裡

[![ACA src 套件依賴圖：三層由上而下是 main_window、hyper_framework、lib；黑色箭頭是順向依賴，紅色虛線是兩條反向邊，FSM 回頭 import GUI 元件、events 回頭 import api；下方是各套件對第三方套件的 import 行數矩陣。](assets/posts/col-aca-1-why/ink-module-deps.svg)](assets/posts/col-aca-1-why/ink-module-deps.svg)

- 依賴方向：用正規表示式掃 `src/` 裡的 `from src.… import`（2026 年 10 月的 `origin/dev`，同一子套件內部不計），`lib/` 沒有一行 import 回 `main_window/`；GUI 依賴框架、框架依賴演算法庫，方向大致對。
- 兩條反向邊，都在框架層：狀態機在「載入完成」那一態要建表格元件，直接去 GUI 層拿；事件層為了讓事件帶 Command 物件當參數，import 了 api 層。對的做法是狀態機收一個建表格的工廠函式、事件只帶 Command 的識別字；當時兩邊都只有一個呼叫者，多繞一層看起來多餘。代價在 2026 年抽表格元件時付了：得留一個轉接檔在原位，FSM 才不用改。
- 型別守衛守不到的地方：`RuntimeMatchingController` 是一個 `Enum`，程式裡有八處寫 `mode == "MatchBreak"`。Enum 成員跟字串比永遠是 False，「配到就停」這個模式從來沒生效，也不會報錯；旁邊的 FIXME 擔心的卻是比字串慢。這是 2026 年重讀程式碼才發現的，不在任何 commit 訊息裡。
- 沒驗的：整個專案沒有統一的 pytest 入口，測試散在各目錄；內建表格與規則樹引擎的效能在 2025 年都沒量過；Tkinter 的選型理由沒有紀錄。

## 代價與沒做的

- 框架層占四分之一，而且事件目錄比需求早：很多模式不是需求逼出來的，是我先知道它們、想用用看。這個系列要做的就是把「想用用看」和「真的需要」分開。
- 兩條反向邊是當時省一層的結果，要算技術債。
- 「配到就停」模式從沒生效，也沒有測試抓到。
- 說哪裡過度設計只用三種證據：後來被刪或沒人呼叫的程式、我留在註解與 commit 訊息裡的懷疑、2026 年兩次重寫實際拿掉的東西。沒有證據的地方只寫「現在會換一種做法」。
- 產品那一側（`main_window/` 9,600 行、`StableProjs/` 裡打包成執行檔的回填流程）跟使用者資料綁太緊，這個系列不講。
- 模式的定義不再教，要查請翻[設計模式圖鑑](post:col-dpa-1-map)與[為什麼要懂設計模式](post:col-dpp-1-three-levels)。

## 下一篇

從主視窗開始。[四個區塊怎麼知道彼此變了](post:col-aca-2-fsm-bus)：三個狀態的 FSM、一條自己寫的事件匯流排，以及一個其實是 Mediator 的 Proxy。
