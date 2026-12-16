一條比對規則用人話說是這樣：「待比對表的機構名稱對權控表的標準名稱，字母 LCS 相似度至少 0.97，而且兩邊國家相同；或者，這個標準詞自己帶的約束條件說它成立。」

使用者要能在畫面上一層一層把這條規則組出來、存成檔、下次載回來，跑在幾十萬對資料上，還要看到每一個節點為什麼是真或假。

想法其實很單純：四則運算用括號和加減乘除把數字組起來，我用一棵樹把實務上的「多個條件 × 多個欄位 × 多種比對方法」組成一條規則。

這是 ACA 最難的部分，也是我用最多模式的地方：Composite 加 Strategy 加 Context 注入，外加一層把另一棵樹包進來的 Adapter。

這一篇講我怎麼把它做出來、它怎麼運作、2025 年 8 月我做的那一輪效能優化，以及現在回頭看，效率吃虧在哪裡。

先交代背景。ACA 是我 2025 年在實驗室寫的 Tkinter 桌面工具，把寫法不一的機構名稱對到標準名稱（權控）。

權控表裡每個標準詞自帶一組約束條件（「名稱裡要有某個詞、不能有另一個詞」），在校內既有系統裡是一段字串，格式不是我定的。

規則樹、執行器、引擎是我寫的；`Node` 與 `Strategy` 兩個基底在 2026 年抽到公開套件 [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit)，整棵樹也複製了一份放在那個程式庫的 `legacy/`，是它現在唯一公開可讀的版本。

## 問題

三個需求：規則的 AND／OR 可以任意巢狀；規則要能存成檔、載回來、跑在無畫面模式；每一對資料算完，每個節點為什麼是真或假要看得到。資料是待比對表 N 列對權控表 M 列，全配對 N×M，幾十萬對。

8 月 5 日我寫的第一版是一棵二元樹，四層節點各一個類別，每個只有 `left` 和 `right`；我當時在檔頭寫了一句：「有太多不會與不確定的東西，先用簡單的架構打好。」它的問題很快就冒出來：三個條件的 AND 要多塞一層，新增一種規則就要新增一個類別。

兩天後我整個重寫，在 `core.py` 開頭寫明這次要用的三個模式：Strategy 封裝運算、Composite 讓節點任意組合、Dependency Injection 把 Context 注入 Strategy。

## 我決定的範圍

| 選項 | 代價 |
|:--|:--|
| 一個遞迴函式：list 就對子項做 `all`／`any`，dict 就查策略表算分數 | 二十行。少了三樣當時都是需求的東西：節點保存結果（視覺化要）、畫面元件和節點一一對應（規則編輯器要）、一個能掛約束樹的位置 |
| 編譯成向量運算：每個葉規則一次算出 N×M 的分數矩陣，邏輯閘變成矩陣的 `&`、`\|` | 快得多。當時我沒想到這條路，還認定「字串無法向量化」；約束樹那片葉子也要另外處理 |
| Composite 加 Strategy 加 Context 注入 | 每個節點是一個可以被畫、被查、被掛東西的物件；代價是每一對資料都要走一遍物件樹 |

我選了第三條。三個需求裡「看得到每個節點為什麼是真」最重：這是主管的硬性要求，它決定了節點必須保存狀態；回頭看，後面大半的效率問題都從這裡來。

我的折衷是走兩套模式：平常跑不畫圖的無畫面模式，效能比較好；需要除錯時才打開圖像化模式，一個節點一個節點追下去。

不是我決定的：約束條件的字串格式與資料庫裡的 token 串，是校內既有系統的；「每個節點要看得到結果」是主管要求的；邏輯閘策略在套件 0.4.6 讀了不存在的欄位、0.4.7 才修，中間 ACA 用自己的版本蓋過去，這是套件那邊的演化。

## 做了什麼

### 一、JSON 就是規則的 model

[![EntireCompareTree 的 UML 類別圖：抽象的 Node 聚合零到多個子 Node，持有一個 Strategy 與可變的 result，宣告 run_strategy、node_type、display_value；CompositeNode、LeafNode、約束樹葉節點繼承它；泛型的 Strategy 有 evaluate 回傳 StrategyResult 與 run 回傳 bool，AndStrategy 與 OrStrategy 吃 ChildrenValueComparisonContext，LetterLCS 等字串策略吃 TwoSeriesComparisonContext，走約束樹的策略吃約束樹 Context；三個 Context 都實作 IComparisonContext；TreeExecutor 從一對資料列建出 Context，用兩個堆疊做後序遍歷並依 node_type 注入；build_tree 從 STRATEGY_TABLE 建節點；ComparisonEngine 組合一個 TreeExecutor，用 ProcessPoolExecutor 以 5000 筆為一批跑 N×M。](assets/columns/aca/rule-tree-classes.svg)](assets/columns/aca/rule-tree-classes.svg)

JSON 外層一定有 `"Rules"`，值是一個 list，第 0 項是邏輯運算子，其餘是子規則；子規則是 dict，裡面可以再有 list；葉規則是帶 `algo` 和 `standard` 的 dict。

畫面上的規則編輯器（852 行）用四個可巢狀的元件對應這四層。往上，每個元件的 `get_config_data()` 收集下層結果拼出整份 JSON；往下，`_parse_config()` 照同樣的規則把 JSON 建回元件。

一般做法是畫面有自己的 model、存檔時再序列化；我讓 JSON 本身就是 model，畫面只是它的一種檢視，「存檔、載回、無畫面跑」三件事不用三份格式。

`build_tree()` 把 JSON 變成樹：list 變 `CompositeNode`，策略是 `STRATEGY_TABLE[運算子]()`；有 `algo` 的 dict 變 `LeafNode`，策略是 `STRATEGY_TABLE[algo](**參數)`；標了約束樹的 dict 變約束樹的葉。

參數用 `{**parent_params, **config_rule}` 逐層攤平，葉節點拿得到上層寫的欄名。三種節點只差 `node_type` 字串和吃哪一種 Context：

| 節點 | 吃的 Context | 策略做什麼 |
|:--|:--|:--|
| `CompositeNode` | 子節點已算好的結果 | AND／OR／NotAND／NotOR |
| `LeafNode` | 一對資料列 `(row1, row2)` | 取兩欄算相似度，與 `standard` 比 |
| 約束樹的葉 | 來源字串與約束樹的根 | 把字串交給另一棵樹 |

### 二、執行器在節點外面走樹

[![一棵實際的規則樹與後序執行順序：左邊是 JSON 設定，Rules 以 OR 開頭，第一個子群組是 AND 包含「機構名稱對權控名稱 LetterLCS 大於等於 0.97」與「國家對國家 EXACT」兩條葉規則，第二個子項是約束樹葉；右邊是建出來的樹，根是 OR，左子樹是 AND 帶兩個葉，右子樹是約束樹葉；圈號標出後序執行順序 LetterLCS、EXACT、AND、約束樹、OR；下方註記三種節點各拿哪一種 Context，以及每一對資料列都要重建 Context 走一遍整棵樹，共 N×M 次。](assets/columns/aca/rule-tree-example.zh.svg)](assets/columns/aca/rule-tree-example.zh.svg)

`TreeExecutor` 不遞迴：第一個堆疊做深度優先、推進第二個堆疊，彈出來就是後序。每彈一個節點，看 `node_type` 決定給它哪個 Context；邏輯閘拿的是子節點已算好的結果。

`CompositeNode.run_strategy()` 裡還留著一段被我註解掉的遞迴，旁邊是我當時寫的話：「此部分邏輯，現在要把它搬到外面的 visitor 去，以確保 Node 之間關係平等，且遍歷邏輯由外部管理。」

這就是我把走訪從節點裡搬到執行器的決定；名字借了 visitor，實際上是執行器依字串分支。

`ComparisonEngine` 跑 N×M：外層走權控表每一列，內層把待比對表切成每批 5,000 列丟進 `ProcessPoolExecutor`，同時在飛的批次不超過 CPU 數的兩倍。

子行程收到「一列權控資料、一批來源列、整棵樹、執行器的類別」，重新 `TreeExecutor()`，對每一對建 Context、走一遍樹。只有結果為真的配對會寫出，先進 CSV，再用 pandas 讀回來跟原表 merge。

我另外寫了一個小程式，一步一步畫出走訪過程，節點上標結果，這就是除錯時打開的那套圖像化模式。

### 三、把另一棵樹掛成一片葉

[![權控詞約束條件的 token 串與二元樹：上半部九個 token，TokenPattern、TokenDOP、TokenSOP、TokenLPT、TokenPattern、TokenDOP、TokenPattern、TokenRPT、TokenEnd；下半部依 token 建出的二元樹，根是 and，右子樹 not 底下接 or；右側註記這條路從 2025-07 到 10-31 的四個時間點。機構名以占位詞代替。](assets/posts/col-aca-4-rule-tree/ink-token-tree.svg)](assets/posts/col-aca-4-rule-tree/ink-token-tree.svg)

約束條件原本就是一棵二元樹（`left` 是約束、`right` 是詞本身），每個節點有自己的策略與記憶化的結果，`And` 先算右邊、右邊為假就短路。

在這之前，我試過直接用校內既有系統那套 VB／C# 工具包（它把約束字串切成 token 串存進資料庫），7 月時我就看到它的缺點：Python、VB、C#、SQL 四種混在一起，後期維護不好做。

拖了三個多月，10 月底我決定不再依賴 dll（「try not to use dll in my project」），理由就是這個。留下來的是 token 串的格式和 Python 這邊的約束樹節點。

同年 11 月初，我要讓規則樹能用這些條件，有兩條路：把約束樹轉成規則樹的 JSON，或把整棵約束樹當成規則樹的一片葉子。我選了後者。

老實說，約束樹的結構不好管理也不好轉換，我在 docstring 裡寫得很直白：「或至少我現在不想做」，所以乾脆整棵當 container。

做法是三個小東西：一個 Context 裝來源字串與約束樹的根，一個 Strategy 只實作 `run()`（先 `reset_results()` 再走約束樹），執行器多一個設定這個 Context 的方法。兩邊的程式都沒改，只多一個殼，這就是 Adapter。

### 四、規則樹之後：模組 H 先分再合

[![模組 H 合併視窗：選旗標欄與旗標值、兩邊的查找欄、合併模式，下方預覽結果，示意資料。](assets/posts/col-aca-4-rule-tree/shot-module-h-merge.webp)](assets/posts/col-aca-4-rule-tree/shot-module-h-merge.webp)

規則樹吐出一張旗標表：待比對表第 i 列、權控表第 j 列、配不配。模組 H 拿它把兩邊合回去，三種模式：兩表合併、表二回填表一、表一回填表二。

一般做法 `df1.merge(flags).merge(df2)` 三行，有一個安靜的錯：同一個 i 配到三個 j，merge 會把列數乘開，一篇論文變三列，沒有錯誤訊息。對權控比對這是常態，門檻放寬一點一對多就滿地都是。

我的做法是先分再合：濾出旗標為真的列，算每個 i、每個 j 出現幾次，兩個都等於 1 的留下來當 `one_to_one`，其餘丟進 `multi_match`。

只有 `one_to_one` 進合併，而且不走 `pd.merge`，用字典逐列查、逐列拼欄位；`multi_match` 標成「1對多」「多對1」「多對多」，Excel 分三張工作表交給人判讀。

代價是所有不是一對一的都推給人，對權控表這是對的，拿去做真正的多對多關聯就不能用；Python 迴圈逐列拼接也比 `merge` 慢，幾萬列時差多少，我沒有量過。

## 驗證到哪裡

[![2025-08 的效能優化表：基準與五種優化手段逐一列出時間、優化後時間、節省比例與是否採用，兩項標了取消。](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-table.webp)](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-table.webp)

8 月中我做了一輪效能優化，當時在進度簡報裡記過這張表：2,000 × 100 對、不開平行運算，基準 45.16 秒，五種手段依序疊上去：

| 手段 | 時間（秒） | 相對前一步 | 採用 |
|:--|--:|--:|:--|
| 基準 | 45.16 | — | — |
| 不再每一對都重建樹 | 39.44 | −12.67% | 採用 |
| 結果先進 buffer 再寫檔 | 35.08 | −11.05% | 採用 |
| 後序遍歷短路 | 34.08 | −2.85% | 取消：「錯誤跳過節點，狀態機要修。優化壞了，數據會錯」 |
| 改用 `pd.Series` 取值 | 49.75 | 變慢 | 取消 |
| 字串處理器優化 | 1.95 | −94.29% | 採用 |

- 從 45.16 秒降到 1.95 秒，小資料上快了約 23 倍（我當時粗估寫成約 22 倍）。但大資料只快了 2.84 倍，當時我沒追原因，到現在也說不出來。表中「相對前一步」的最後一列，是對已取消的 34.08 秒算的。
- 省下來的幾乎都在字串處理那一步（strProcessor），樹本身只省了一小部分：跟樹有關的只有「不再每一對都重建樹」一項，省 12.67%。字串處理這一步的做法，我在同年 5、6 月的進度簡報裡整理過，也在專利權人名稱清理上測過：先把字串正規化（全轉小寫、統一公司詞與學校詞、字詞照字典序排好、去掉符號），讓寫法不同的同一個名字先變成同一串；再用字首分桶（Prefix Bucketing）：依每個字的字首替名字掛上幾個組別標籤，只跟同組的比，五個名字的示範裡比較次數從 20 次降到 5 次；跨組的用併查集（Disjoint Set）合併，分好的桶可以平行處理。那套做法在專利權人清理上理論估算能到 280 倍，當時實作卡在核心切分，實際做到 28 倍。
- 短路量完當週我就把它標成取消，因為它會跳過不該跳的節點。現在 `dev` 上的執行器裡沒有它；是我當場拿掉的，還是 10 月底重寫執行器時一起消失的，我已經不確定。也因為沒有測試守著，它不見的時候沒有任何東西提醒我。
- 量之前我先列過一張候選表（下圖）：向量化我標了效益「巨量」，可能性卻寫「字串應該是無法像量化，所以不行」；字串處理器的效益我打了問號。結果打問號的那一項貢獻了 94%，而我說「不行」的那一項，正是我現在會做的事。

[![2025-08 的優化候選表：九種手段各標效益與可能性，向量化被標為不行、strProcessor 的效益是問號。](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-candidates.webp)](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-candidates.webp)

- 同一時期，我拿同事的結果驗證 ACA 配得對不對：同一組 3,221 × 6,403 的比對，同事用 pandas 的雜湊合併，一秒內出 6,596 筆；ACA 跑了 244.78 秒、6,594 筆。差的兩筆，是因為 pandas 把空值也當成可以比，ACA 會先濾掉沒有意義的空白。兩種做法差在這裡：雜湊合併把一邊建成雜湊表、另一邊逐列去查，大約是 N＋M 的工作量，但只能做「完全相等」；規則樹逐對算，是 N×M，換來的是相似度門檻和約束條件這類雜湊做不到的條件。那次的題目剛好是完全相等，所以兩邊結果幾乎一樣。我當時給自己的解釋是「省力就費時」：在畫面上按一按就能組出新的比對、不用工程師重寫，代價是時間；現在回頭看，該做的是先用雜湊篩掉一大半、剩下的再逐對算，ACA 到最後都沒做（總表那篇的「還沒解的」有列）。
- 這套分批做法後來我量過：同樣每批 5,000 對、同時在飛的批次不超過核心數兩倍，在[231 億對那篇](post:col-er-6-231-billion)實測 120 萬對 16 個 worker 30.28 秒、4 億對 3 小時 23 分；231 億對那一次是估算，沒有跑完。
- 還有幾件我沒驗過：`iterrows` 物件化、每批 pickle 整棵樹的成本沒量；模組 H 的迴圈對 `merge` 也沒量；樹的執行順序、短路、Context 注入都沒有測試，整個專案也沒有統一的 pytest 入口。

## 代價與沒做的

- `iterator_framework.py` 的任意層巢狀迴圈框架，正式引擎沒用；留下的 `UniversalIterator` 用 `iterrows` 把整張表每一列變成 `pd.Series` 先放進 list，是 pandas 最慢的走法之一。
- 每一對重建三種 Context、走完整棵樹，沒有短路：AND 的第一個葉已經為假，第二個葉還是會算一次相似度。
- 節點有狀態（圖像化模式要保存每個節點的 `_result`）：開圖像化模式時，同一棵樹不能被兩個行程同時走，每批 5,000 列都要 pickle 整棵樹送到子行程。我當時知道序列化貴，但把原因歸到資料列。
- 結果繞一圈 CSV（預設相對路徑，旁邊留著我寫的 REFACTOR 註解）。
- 我懷疑錯地方：在建樹攤平參數那一行寫了「效能好像不是太好」，那一行只跑一次；每一對都付的那些沒標。
- 舊策略回 bool、新策略回 `StrategyResult`，靠 `sdk_compat.py` 的墊片兩種都收；JSON 的鍵名 `build_tree` 從來不看，畫面的 `_parse_config` 卻依賴它們，兩支程式對同一份設定兩種理解。
- 如果現在重做，我會：留下 JSON 與編輯器；把規則編譯成矩陣（rapidfuzz 有整批算距離的函式），約束樹只對已通過的候選逐對算；節點不存狀態，視覺化另記 trace；把短路找回來。這些我還沒在 ACA 的資料上量過，所以不敢說能快幾倍。2026 年 4 到 5 月，我花了十二個 commit 專門清理這棵樹，分支就叫 `strangler_pattern`。

## 下一篇

規則樹算出來的結果，和使用者載進來的幾萬列資料，最後都顯示在同一種表格元件裡。[下一篇](post:col-aca-5-treeview)講那個元件：虛擬捲動的想法對，三層 Mixin 的包法錯，以及一年後拆掉重寫時留下的十一條 bug 清單。
