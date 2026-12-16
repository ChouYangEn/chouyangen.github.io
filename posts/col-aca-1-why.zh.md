同一所大學，在不同資料庫的作者機構欄位裡可以有幾十種寫法：全名、縮寫、舊名、加了系所、少了國家、多一個逗號。「Natl Taiwan Univ」「National Taiwan University, Dept. of Physics」「NTU, Taipei」都要對到同一個標準名稱。靠人眼一筆一筆對，對不完。

**如果有相關 nlp 經驗的人，基本會知道這是非演算法問題，但當時教授堅決不使用 AI 相關技術，因此我只能在此前提下，嘗試透過演算法來處理這類性質的問題。但也因此之後誕生出了不少以 ACA 為基礎的比對與清理套件。而這些研發的最開頭就是始於我的 ACA，而這程式也是我第一次將學習到的「Design Pattern」投入實際的場域從頭打出 app 的經歷，是我很珍惜的一次成長經歷與作品。(如今回頭再看，感慨萬千，既感恩，又嘆事事無常人無法測度未來，這份磨練也成為我十分寶貴的回憶。好，小抒情一下，我們言歸正傳!!)**（這是當時的前提；後來才讓 LLM 幫忙查證比對不確定的候選。）

ACA 就是我為這件事寫的桌面工具，也是我第一次刻意把好幾個設計模式組在一起的專案。

這個系列我想回頭說清楚一件事：ACA 有四條設計線，每一條我都用了一組三個模式，但旁邊其實都有一組更簡單的三件事可選（例如主視窗那條，FSM、事件匯流排、Mediator，對上 callback、字典、直接呼叫）；哪些是需求逼出來的、哪些只是我想用用看，分界線在哪裡。

答案我放在最後一篇的總表。這一篇先介紹 ACA 是什麼，以及哪些決定是我做的、哪些不是。

先交代背景。2025 年我在大學一個做書目計量的實驗室工作，同事要把幾十萬條寫法不一的機構名稱對到一份標準名稱表，這件事叫權控（authority control）。

ACA 是我用 Python 與 Tkinter 寫的 Windows 桌面程式，`dev` 分支 707 個 commit、`src/` 約 24,000 行，2025 年的程式(再沒有 vibe coding 以前)就完全是我一個人手寫的。

程式庫是私有的，不放連結；公開的只有後來從它抽出去的三個套件：事件匯流排 [isd_py_framework_sdk](https://github.com/ChouYangEn/ISDPythonFrameworkSDK)、字串比對與規則樹基底 [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit)、表格元件 [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview)。

文中提到的檔案名稱和 commit，是我翻歷史時對照過的；有些當時的想法我已經記不清，遇到時會直接說這是我現在的推測，沒量過的我也不敢說快了多少。

2025 年的 commit 沒有 AI 署名；2026 年起，我把部分分析與重寫交給 coding agent，提到時我會講清楚哪些是我決定的、哪些是它做的。

它用在哪裡、準不準，同站[「兩個機構名是不是同一個」系列](https://chouyangen.github.io/column.html?open=entity-resolution)寫得比較多，這裡摘三件：排名榜校名逐一對回標準機構清單（給圖書館與校務分析人員用）是在 ACA 裡做的，見[20 段階梯那篇](post:col-er-2-ladder)；一級權控全量重跑（26 萬條地址對 8.7 萬條規則）用的是 ACA 的規則樹，見[231 億對那篇](post:col-er-6-231-billion)；後來的研究資料平台（把單位裡的報表與資料整理腳本收進網頁的內部平台）也搬上了一批 ACA 的比對功能，見[搬運驗證那篇](post:col-dp-9-parity)。

那個系列我沒有給準確率數字，因為手上沒有標註集，能拿出來的是對帳與紀錄。

## 問題

ACA 做兩件事。權控比對：把一張待整理的表（例如論文的作者機構欄）對上權控表，把亂寫的名稱收斂到標準詞。權控表清理：對權控表自己分群，合併重複與相近的條目。

使用者走一條固定的路：載入資料（模組 A）、載入權控表（B）、前清理（C）、比對（D）或清理（F）、後清理（G）、合併或回填（H）、存檔或寫入資料庫（I）；E 是右邊顯示比對與清理結果的區塊，不算一步。

主視窗右邊四個區塊、左邊一排按鈕，按鈕要等對的欄位被勾起來才亮。

[![2025 年 6 月 9 日進度簡報裡的模組 A 到 I 流程圖，是當時的規劃、不是照程式畫的：A 資料經 C 前清理進 D 比對，B 權控表接到 D 與 F；比對成功的進 G 後處理、H 產出結果、I 匯入資料庫，比對失敗的進 F 權控表清理。和現行程式的差異：圖上沒有 E（程式裡是 D、F 共用的結果顯示區），H 後來變成合併或回填，I 後來也能存成檔案。](assets/posts/col-aca-1-why/module-flow-v7.webp)](assets/posts/col-aca-1-why/module-flow-v7.webp)

它長到多大：

| 項目 | 數量 |
|:--|--:|
| commit（`dev` 分支，2025-06 到 2026-10） | 707 |
| `src/` 的 Python 檔／行數（含註解與空行） | 231 檔／約 24,000 行 |
| `hyper_framework/`（框架層） | 約 6,300 行、68 檔 |
| `lib/`（演算法） | 約 6,700 行、74 檔 |
| `main_window/`（畫面與業務） | 約 9,600 行、81 檔 |
| 其他（`src/` 下其餘目錄，由總數相減） | 約 1,400 行、8 檔 |

光框架層就占了四分之一，對一個桌面工具來說偏多；多在哪裡，後面幾篇會一條一條講。

## 我決定的範圍

ACA 要交給不寫程式的同事用，得打包成點開就能跑的程式，所以動手之前我得先決定：用現成的工具，還是自己寫。

git 歷史從 2025 年 6 月 17 日才開始，但這個決定做得更早：5 月時，我評估過三個現成的資料流程工具，也認真考慮過自己寫一層框架：

| 選項 | 為什麼沒選，或要付的代價 |
|:--|:--|
| Spoon（Pentaho Data Integration）、Kedro、KNIME（KNIME 實際做過一次示範） | 都要使用者在工具裡拼流程；這裡要的是比對規則本身可以當資料換掉，而且要打包給不寫程式的同事。我當時的結論是「不建議用 Spoon」，另外兩個最後也沒採用 |
| 自己寫一層框架（當時叫 Hyper Framework） | 全部自己來。我 5 月底畫的設計圖上已經寫著「先 LIB 再 GUI」：先把運算收成函式庫，再長出畫面 |

最後我選了自己寫。由我拍板、後來也沒改的有四件事。

Python 版本定在 3.11，理由是 pandas 2.2 的支援，以及打包工具 PyInstaller 5 系列只支援到 3.11。模組的切法從 6 月初定下 A 到 I 的名字（E 是結果顯示區，J 是底層），之後一直沒改。

框架先於功能：第一個 commit 那天，`src/hyper_framework/events/` 目錄就已經在了。最後是四條設計線各用哪一組模式，下一節講。

也有幾件事不是我選的。程式要跑在 Windows、要打包成單一執行檔，是硬需求；權控表與標準詞自帶的約束條件，格式沿用校內既有系統。

至於為什麼用 Tkinter 而不是 Qt 或網頁，我當時沒有寫下來；現在回想，多半是因為它內建在 Python、打包最省事，但這只是我現在的推測。

## 做了什麼

### 一、五段式設計與模組 A 到 J

5 月底的第一張設計圖把所有工作切成「資料輸入 → 前處理 → 核心運算 → 後處理 → 輸出」五段，段與段之間只允許兩種型別（表格，或字串清單），運算單元用策略模式換。

6 月初定了模組 A 到 J 的分工：每個模組要能從 Excel、SQL、DataFrame 三種來源進出、可分階段執行、有斷點。

6 月 24 日畫了五層架構圖（底層、延伸層、橋樑層、資料層、使用者介面），那一週的完成度估「不到 10%」。那是規劃；下一節的四層圖是照最後的程式碼畫的。

[![2025 年 6 月 24 日簡報裡的第一張 GUI 截圖：空的主視窗，左邊一排按鈕、右邊四個還沒載入資料的區塊。](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)](assets/posts/col-aca-1-why/shot-2025-06-first-gui.webp)

到 7 月 8 日，進度板上各模組的完成度是：A 22.62%、B 10.4%、C 66.77%、D 24.15%（備註「平行運算出現問題」）、H 10.25%（這些百分比當時怎麼算的，現在已經查不到）。前清理最先成形，因為它最不依賴其他段。

[![2025 年 7 月 8 日的模組進度板：A 22.62%、B 10.4%、C 66.77%、D 24.15%、H 10.25%。](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)](assets/posts/col-aca-1-why/shot-2025-07-progress-board.webp)

### 二、四層與四條線

[![ACA 的四層架構圖：最上層是主視窗 v2，左邊 ModuleButtonsProxy 持有按鈕解鎖規則，右邊四個 ToggleSectionFrame 各帶一個 WidgetBuilderFSM；中間一條 SingletonEventManager 事件匯流排；第三層是 Module C／G、D／F、H 的 Toplevel 視窗和自動化框架的 JSON 腳本、AutomationRunner、Command 物件、WidgetManager；最下層是演算法庫的 EntireCompareTree 規則樹引擎、約束樹、isd_str_sdk 策略表，以及 GlobalDFSingletonManager 持有的 DataFrame。虛線代表事件，實線代表直接呼叫或注入的 callback。](assets/columns/aca/architecture.zh.svg)](assets/columns/aca/architecture.zh.svg)

由上往下四層：主視窗、事件匯流排、模組視窗與自動化框架、演算法庫。穿過四層的是四條各自獨立的設計線，對應接下來四篇：

每條線三個模式，各自都有一組沒選的替代，這就是開頭說的「三加三」：

1. **[FSM 加事件匯流排](post:col-aca-2-fsm-bus)**：四個區塊怎麼知道彼此變了。每個區塊的內容由一個三態狀態機建出來，區塊之間用事件通知，按鈕解鎖的規則集中在一個 Proxy 裡。
2. **[表格元件](post:col-aca-5-treeview)**：幾萬列資料要在 Tkinter 裡捲得順，第一版用三層 Mixin 疊，一年後重寫成 Facade 加 plugin。
3. **[規則樹](post:col-aca-4-rule-tree)**：比對規則是一棵 Composite 樹，葉子是字串比對策略，資料用 Context 物件注入；另一棵結構不同的舊約束樹要掛進來。
4. **[Command 自動化](post:col-aca-3-command)**：一份 JSON 怎麼把整個畫面跑一遍。Command 物件、工廠、一個靠 `app.after` 輪詢的 Runner、一本給 widget 取名字的登記簿。

排除`表格元件`的另外三條在當下都是刻意組合多個 design pattern 開發出來的，當時也以為這才是最好的實作[(相關心得文章)](post:tradeoff-not-perfection)，而後理解更以後便在最後一篇寫上了反思，[總反思比對表](post:col-aca-6-retro)。

### 三、三十六個清理策略與型別守衛

[![模組 C 前清理視窗：左邊是分類的清理策略清單，右邊是選好的策略串與參數，底下是處理前後的對照預覽，示意資料。](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)](assets/posts/col-aca-1-why/shot-module-c-precleaning.webp)

四條線之外，前清理（模組 C）的字串策略每天都在用，也最能說明這個專案的習慣：每個小運算都做成可以換的物件。

`str_processors.py` 裡有 36 個 `StrFunc_*` 類別，畫面上分八類；使用者挑幾個排成一串，`StrProcessorChain` 照順序套到選定的欄位，結果寫進名字帶 `[EDIT]` 前綴的新欄，原欄不動。

一般做法是一個 dict 對到一串函式，或一條 pandas 的 `.str` 鏈。我讓每個策略繼承一個基底類別，再用兩個裝飾器把型別釘住：進來的字串或回傳值不是宣告的型別，直接 `raise TypeError`。

我這樣做，是因為策略的順序由使用者在畫面上排，不是寫程式的人排；「上一個吐 list、下一個以為是 str」這種錯，型別守衛把它提前到第一列就爆，訊息還指得出是哪個策略。

代價是每個策略多一層 class 樣板；36 個加起來多了幾行我沒算過，粗估兩三百行。

## 驗證到哪裡

[![ACA src 套件依賴圖：三層由上而下是 main_window、hyper_framework、lib；黑色箭頭是順向依賴，紅色虛線是兩條反向邊，FSM 回頭 import GUI 元件、events 回頭 import api；下方是各套件對第三方套件的 import 行數矩陣。](assets/posts/col-aca-1-why/ink-module-deps.svg)](assets/posts/col-aca-1-why/ink-module-deps.svg)

- 依賴方向大致是對的：回頭用正規表示式掃過 `src/` 裡的 `from src.… import`（2026 年 10 月的 `origin/dev`，同一子套件內部不計），`lib/` 沒有一行 import 回 `main_window/`；GUI 依賴框架、框架依賴演算法庫。
- 兩條反向邊，都在框架層：狀態機在「載入完成」那一態要建表格元件，直接去 GUI 層拿；事件層為了讓事件帶 Command 物件當參數，import 了 api 層。現在我會讓狀態機收一個建表格的工廠函式、事件只帶 Command 的識別字；但當時兩邊都只有一個呼叫者，我覺得多繞一層是多餘的。這筆帳在 2026 年抽表格元件時還了：得留一個轉接檔在原位，FSM 才不用改。
- 型別守衛守不到的地方：`RuntimeMatchingController` 是一個純 `Enum`（沒有繼承 `str`），程式裡有八處寫 `mode == "MatchBreak"`。Enum 成員跟字串比永遠是 False，「配到就停」這個模式從來沒生效，也不會報錯；旁邊的 FIXME 擔心的是比字串太慢。這是我 2026 年重讀程式碼才發現的，不在當年任何 commit 訊息裡。
- 還沒做到的：整個專案沒有統一的 pytest 入口，測試散在各目錄；內建表格與規則樹引擎的效能，2025 年我都沒量過；Tkinter 為什麼選，當時也沒寫下來。

## 代價與沒做的

- 框架層占四分之一，而且事件目錄比需求還早出現：老實說，很多模式不是需求逼出來的，是我先知道它們、想用用看。這個系列要做的，就是把「想用用看」和「真的需要」分開。
- 兩條反向邊是我當時為了省一層留下的，算是技術債。
- 我說哪裡過度設計，只拿三種東西當根據：後來被刪掉或沒人呼叫的程式、我自己留在註解與 commit 訊息裡的懷疑、2026 年兩次重寫實際拿掉的東西。
- 模式本身的定義這裡不再重講，要查請翻[設計模式圖鑑](post:col-dpa-1-map)與[為什麼要懂設計模式](post:col-dpp-1-three-levels)。

## 下一篇

從主視窗開始。[四個區塊怎麼知道彼此變了](post:col-aca-2-fsm-bus)：三個狀態的 FSM、一條自己寫的事件匯流排，以及一個其實是 Mediator 的 Proxy。
