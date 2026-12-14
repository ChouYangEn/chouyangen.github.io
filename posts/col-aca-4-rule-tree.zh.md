一條比對規則用人話說是這樣：「待比對表的機構名稱對權控表的標準名稱，字母 LCS 相似度至少 0.97，而且兩邊國家相同；或者，這個權控詞自己帶的約束條件說它成立。」使用者要能在畫面上一層一層把這條規則組出來、存成檔、下次載回來，跑在幾十萬對資料上，還要能看到每一個節點為什麼是真或假。

這是 ACA 最難的部分，也是我用最多模式的地方：Composite 加 Strategy 加 Context 注入，外加一層把另一棵樹包進來的 Adapter。這一篇先講它怎麼長出來、怎麼運作，再誠實地指出哪裡過度設計、效率在哪裡吃虧，最後是現在會怎麼做。

## 兩天內的兩個版本

2025-08-05，`src/lib/multi_condition_clean/data_structure/MatchingTree.py`，commit 訊息「Rebuild entire comparison logic for multi-condition, multi-column comparisons (Mega 7 Commits)」。它是一棵二元樹：`MultipleConditionNode`、`MultipleColumnComparisonNode`、`MultipleComparisonMethodNode`、`SingleComparisonMethodTailNode` 四層節點各一個類別，每個都只有 `left` 和 `right`。檔案最上面的 docstring 是我自己寫的：「測試代碼，有太多不會與不確定的東西。實作起來實在太抽象了，先用簡單的架構打好，未來要調整再說。」

它的問題很具體：規則的 AND／OR 可以有任意多個子項，二元樹要表達「三個條件的 AND」得多塞一層；每一層節點的型別都不同，新增一種規則就要新增一個類別。

2025-08-07，`EntireCompareTree/` 整個重寫，commit 訊息「rebuild and clean up PRIS Tree comparison logic and visualization (Mega 7 Commits)」。`core.py` 開頭的 docstring 寫明了三個模式：Strategy 封裝運算、Composite 讓節點可以任意組合、Dependency Injection 把 Context 注入 Strategy。同一天還有另一個 Mega commit 寫了 `iterator_framework.py`。


## 更早的一條路：借 VB 的 tokenizer

在 8 月 5 日那棵二元樹之前，還有一條 7 月就在走的路。權控表裡每個標準詞帶的約束條件，在校內既有系統裡是一段字串，像「某大學 SAME NOT（$某地$ OR $某地變體$）」；那邊有一個 VB 寫的工具包，把這段字串切成 token 串存進資料庫。2025-07-08 的簡報把兩條整合路線並列：「以資料庫為媒介，兩支程式各自執行」，或「讓 Python 執行對方的 C#／VB 套件」。當時的結論是前者「相對簡單、第一階段測試成功、預計採用」，缺點寫得很清楚：「後期維護不好做（Python、VB、C#、SQL）」。

[![權控詞約束條件的 token 串與二元樹：上半部九個 token，TokenPattern、TokenDOP、TokenSOP、TokenLPT、TokenPattern、TokenDOP、TokenPattern、TokenRPT、TokenEnd；下半部依 token 建出的二元樹，根是 and，右子樹 not 底下接 or；右側註記這條路從 2025-07 到 10-31 的四個時間點。機構名以占位詞代替。](assets/posts/col-aca-4-rule-tree/ink-token-tree.svg)](assets/posts/col-aca-4-rule-tree/ink-token-tree.svg)

commit 歷史裡這條路走了三個多月：07-15「Successfully Run DLL Using Python」、08-08 從 DLL 建出 C# 物件、08-14 把 DLL 做成主程式能用的函式庫、08-15 分支 `VB_DLL_Python_Test` 併進 `dev`；然後 10-31 的 commit 寫著「try not to use dll in my project」。留下來的是 token 串的格式（資料庫裡就是這樣存的）和 Python 這邊 08-07 就有雛形的 `PRISTreeNode`；沒留下來的是吐 token 的 VB 工具。放棄的理由跟 7 月自己寫下的缺點一樣：一條比對規則要同時懂四種語言才能改。下面「把另一棵樹掛進來」那一節接的就是這裡——約束樹在 Python 裡建好之後，要怎麼跟規則樹合在一起。

## 結構

[![EntireCompareTree 的 UML 類別圖：抽象的 Node 聚合零到多個子 Node，持有一個 Strategy 與可變的 result，宣告 run_strategy、node_type、display_value；CompositeNode、LeafNode、PRISLeafNode 繼承它；泛型的 Strategy 有 evaluate 回傳 StrategyResult 與 run 回傳 bool，AndStrategy 與 OrStrategy 吃 ChildrenValueComparisonContext，LetterLCS 等字串策略吃 TwoSeriesComparisonContext，PRISTreeWalkingStrategy 吃 PRISTreeStructureContext；三個 Context 都實作 IComparisonContext；TreeExecutor 從一對資料列建出 Context，用兩個堆疊做後序遍歷並依 node_type 注入；build_tree 從 STRATEGY_TABLE 建節點；ComparisonEngine 組合一個 TreeExecutor，用 ProcessPoolExecutor 以 5000 筆為一批跑 N×M。](assets/columns/aca/rule-tree-classes.svg)](assets/columns/aca/rule-tree-classes.svg)

從設定檔到結果，走這幾步：

**1. JSON 是規則的來源。** 外層一定有 `"Rules"`，值是一個 list，第 0 項是邏輯運算子，其餘是子規則；子規則是 dict，裡面可以再有 list。葉規則是一個帶 `algo` 和 `standard` 的 dict。畫面上的規則編輯器（`compare_matcher/v2/mega_complex_matchers.py`，852 行）用四個可巢狀的元件類別對應四層：總條件群組、條件群組、欄位比較、方法與門檻；每個元件的 `get_config_data()` 往下收集，拼出這份 JSON。畫面可以從檔案或貼上的文字載入設定，也能把設定印出來。


JSON 與畫面是雙向的。往上是 `get_config_data()`：四層元件各自回傳一個 dict 或 list，上層把下層的結果塞進自己的 `"Rules"`，根元件收完就是整份設定；往下是 `_parse_config()`：讀到 list 就建條件群組、讀到帶 `algo` 的 dict 就建一個方法列，遞迴建出同樣四層的元件。載入有兩個入口（`filedialog` 選 `.json`、或貼一段文字 `json.loads`），匯出是 `_generate_config()` 把 `json.dumps(config, indent=4)` 印出來。**一般做法**是畫面有自己的 model、存檔時再序列化一次；**我的做法**是讓 JSON 本身就是 model，畫面只是它的一種檢視。好處是「存成檔、下次載回來、跑在無畫面模式」三件事不用三份格式；代價在下面第 7 點：讀這份 JSON 的有兩支程式（`_parse_config` 與 `build_tree`），而它們對同一份設定的理解不一樣。

**2. `build_tree()` 把 JSON 變成樹。** `list` 變成一個 `CompositeNode`，策略是 `STRATEGY_TABLE[運算子]()`；`dict` 裡有 `algo` 就變成一個 `LeafNode`，策略是 `STRATEGY_TABLE[algo](**攤平後的參數)`；`dict` 裡有 `PRIS_Tree` 就變成 `PRISLeafNode`。參數用 `{**parent_params, **config_rule}` 逐層往下攤平，所以葉節點拿得到上層寫的 `df1`、`df2` 欄名。

**3. 三種節點、三種 Context。** `Node` 是抽象基底（在 [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit) 裡，`base/AbstractNode.py`）：持有子節點清單、一個 `Strategy`、一個可變的 `_result`，還有為了畫圖保留的 `_last_executed_context`。三個子類別只差 `node_type` 字串和「接受哪一種 Context」：

| 節點 | `node_type` | 吃的 Context | 策略做什麼 |
|:--|:--|:--|:--|
| `CompositeNode` | `"Logic"` | `ChildrenValueComparisonContext(children_results)` | AND／OR／NotAND／NotOR |
| `LeafNode` | `"Comparison"` | `TwoSeriesComparisonContext(row1, row2)` | 取 `row1[df1]`、`row2[df2]` 算相似度，與 `standard` 比 |
| `PRISLeafNode` | `"SpecialOperator"` | `PRISTreeStructureContext(source_row, root_node)` | 把來源字串交給另一棵樹 |

**4. `TreeExecutor` 負責走樹和注入。** 它不遞迴：第一個堆疊做深度優先、推進第二個堆疊，第二個堆疊彈出來就是後序。每彈一個節點，`_process_node()` 看 `node_type` 決定給它哪個 Context；邏輯閘拿的是子節點已算好的 `result` 組成的 Context。`CompositeNode.run_strategy()` 裡留著一段被註解掉的遞迴，旁邊寫：「此部分邏輯，現在要把它搬到外面的 visitor 去，以確保 Node 之間關係平等，且遍歷邏輯由外部管理，同時確保可以精準注入所需要的 context。」這就是把走訪從節點裡搬到執行器的決定。

[![一棵實際的規則樹與後序執行順序：左邊是 JSON 設定，Rules 以 OR 開頭，第一個子群組是 AND 包含「機構名稱對權控名稱 LetterLCS 大於等於 0.97」與「國家對國家 EXACT」兩條葉規則，第二個子項是 PRIS_Tree；右邊是建出來的樹，根是 OR，左子樹是 AND 帶兩個葉，右子樹是 PRIS_Tree 葉；圈號標出後序執行順序 LetterLCS、EXACT、AND、PRIS_Tree、OR；下方註記三種節點各拿哪一種 Context，以及每一對資料列都要重建 Context 走一遍整棵樹，共 N×M 次。](assets/columns/aca/rule-tree-example.zh.svg)](assets/columns/aca/rule-tree-example.zh.svg)

**5. `ComparisonEngine` 跑 N×M。** 外層迴圈走權控表的每一列，內層把待比對表切成每批 5,000 列，丟進 `ProcessPoolExecutor`；同時在飛的批次不超過 CPU 數的兩倍。子行程裡執行的是一個模組層級的函式 `_multiprocess_comparison_task`，它收到的是「一列權控資料的內容、一批來源列、整棵樹、執行器的類別」，在子行程裡重新 `TreeExecutor()`，對每一對呼叫 `set_primary_context().set_pris_tree_context().compile().execute_tree()`。只有結果為真的配對會被寫出，先進 CSV，再由 `try_run()` 用 pandas 讀回來跟原表 merge。還有一個 `GUITreeTraversalApp`，用 Tkinter 一步一步畫出樹的走訪過程，節點上標結果，可以存成圖。

## 把另一棵樹掛進來

權控表裡每個標準詞自己帶一組約束條件，例如「名稱裡要有某個詞，而且不能有另一個詞」。這組條件原本就是一棵二元樹（`PRISTree/PRISTreeNodeBase.py` 的 `PRISTreeNode`，`left` 是約束、`right` 是詞本身），每個節點有自己的策略與記憶化的結果，`And` 策略先算右邊再算左邊、右邊為假就短路。

2025-10-31 到 11-03 我要讓規則樹能用這些條件，有兩條路：把約束樹轉成規則樹的 JSON，或者把整棵約束樹當成規則樹的一片葉子。選了後者。`PRISLeafNode` 的 docstring 寫得很直白：「因為 PRIS 結構很不好管理與轉換（或至少我現在不想做），所以用此樹來當 container 處理就好。」做法是三個小東西：一個 `PRISTreeStructureContext(source_row, root_node)`，一個 `PRISTreeWalkingStrategy`（它的 `evaluate()` 直接 raise `NotImplementedError`，只實作 `run()`：先 `root_node.reset_results()`，再 `run_strategy_and_get_result(source_row[df1_col])`），以及執行器裡多一個 `set_pris_tree_context()`。這是 Adapter 最便宜的形式：不改兩邊，加一個殼。

## 為什麼是 Composite 加 Strategy 加 Context 注入

規則是一棵可以任意巢狀的 AND／OR 樹，葉子是「某兩欄用某演算法比、門檻多少」。對應的模式幾乎是教科書答案：樹用 Composite，演算法用 Strategy，資料不讓策略自己去拿、由外面送進來。但同一個問題還有別的組合：

| 選項 | 做法 | 少了什麼、多了什麼 |
|:--|:--|:--|
| 一個遞迴函式 | `eval_rule(rule, row1, row2)`：list 就對子項做 `all`／`any`，dict 就查策略表算分數 | 二十行。少了三樣東西：節點保存結果（視覺化要）、畫面元件和節點一一對應（規則編輯器要）、以及一個能掛約束樹的位置。這三樣當時都是需求 |
| 編譯成向量運算 | 每個葉規則對兩欄一次算出 N×M 的分數矩陣，門檻變布林矩陣，邏輯閘變成矩陣的 `&`、`\|` | 快得多。當時沒有想到，而且約束樹那片葉子沒辦法向量化，要另外處理 |
| Interpreter／Specification | 其實這棵樹就是一個 [Interpreter](post:col-dpa-4-behavioral)：設定檔是句子，`build_tree` 是 parser，`execute_tree` 是 interpret。[Specification](post:col-dpa-5-beyond) 是它在業務規則上的名字 | 不是另一個選項，是同一個東西的另一個名字。寫這篇時才意識到 |

三加三的對照：Composite 加 Strategy 加 Context 注入，對上函式加字典加向量化。前者換到的是「每個節點是一個可以被畫、被查、被掛東西的物件」；代價是每一對資料都要走一遍物件樹。

當時的三個需求裡，「看得到每個節點為什麼是真」是最重的一個，它決定了節點必須保存狀態。後面大半的效率問題都從這裡來。

## 哪裡過度設計、效率在哪裡吃虧

每一條都附位置，而且分清楚哪些是我當時就懷疑的、哪些是現在才看到的：

1. **為任意層巢狀迴圈寫的框架，正式引擎沒有用它。** `iterator_framework.py` 的 `LoopCoordinator` 用堆疊模擬任意層的巢狀迴圈，每層可以掛 `on_item`／`on_exit`。`git grep` 顯示只有 GUI 版的引擎用它；`ComparisonEngine._core_logic` 是兩個普通的 `for`。留下來的只有 `UniversalIterator`，而它做的事是 `[IterationItem(idx, row) for idx, row in df.iterrows()]`：把整張表的每一列變成一個 `pd.Series` 物件，先全部放進 list。`iterrows` 是 pandas 裡最慢的走法之一，這是現在看到的。
2. **每一對都重建三種 Context、走完整棵樹，沒有短路。** 2025-08-15 的 commit「Short-Circuiting Logic to skip the node which result will not effect final state anymore」曾經在執行器裡加了短路：父節點是 AND 而子節點為假，就標記父節點、跳過其餘子節點。現在 `dev` 上的 `executor.py` 是兩個堆疊的後序遍歷，沒有這段；從歷史看，它是在 2025-10-31 到 11-04 為了接約束樹重寫執行器時沒有留下來的【依歷史推斷】。而且簡報記著這一版在量完當週就被標成取消——「錯誤跳過節點、狀態機要修。優化壞了，數據會錯」（下面「2025 年 8 月那一週量了什麼」）。於是「AND 的第一個葉已經為假」時，第二個葉還是會算一次相似度。
3. **節點有狀態，所以樹不能共享。** 為了視覺化，節點保存 `_result` 和 `_last_executed_context`。代價是同一棵樹不能被兩個行程同時走，所以每一批 5,000 列（2025-11-06 起的 `DEFAULT_BATCH_SIZE`，可由設定檔覆寫）都要把整棵樹（含策略物件）pickle 一次送到子行程，子行程再 `TreeExecutor()` 一次。`ComparisonEngine.py` 的註解寫得很清楚：「因為我們正在透過 pickle 進行序列化操作，因此會建議能夠用越輕省的資料的話就用越輕省的資料。」我當時知道序列化貴，但把原因歸到資料列，沒有歸到樹本身。
4. **結果繞一圈 CSV。** 子行程回傳的配對先寫進 CSV（預設檔名是相對路徑 `wsr_report_raw.csv`，旁邊留著我自己寫的 `### REFACTOR: this code should use relative path, or it may contaminate core lib space ###`），`try_run()` 再用 pandas 讀回來、轉型、merge。對幾十萬列是可接受的設計，但多了一次完整的寫與讀。
5. **我懷疑錯地方。** `build_tree()` 裡攤平參數那一行旁邊，我寫了「透過每次逐層擴展，會把內部陣列扁平化，但我覺得這樣效能好像不是太好？」建樹只做一次，這一行根本不是瓶頸；真正的瓶頸是上面 1 到 3，每一對都付一次的那些。這是對效能的直覺放錯位置的例子，當時沒有量，現在也沒有量【待實測】。
6. **兩種結果形狀要靠一層墊片。** `sdk_compat.py` 的 `run_strategy_as_bool()` 先試 `.run()`，遇到「bool 沒有 success 屬性」的 `AttributeError` 就退回 `.evaluate()`，因為舊策略回 bool、新策略回 `StrategyResult`。同一個檔案還覆寫了四個邏輯閘：isd_str_sdk 0.4.6 的 `AndStrategy.evaluate()` 讀了 Context 裡不存在的欄位，任何 AND／OR 一執行就 `AttributeError`，ACA 這邊先用 `Fixed*Strategy` 蓋過去，SDK 0.4.7 才修回去（SDK 的 `logic_gate.py` docstring 記著這件事）。這不是設計問題，是演化的痕跡，但它留在正式程式裡。
7. **結構的名字沒有人檢查。** JSON 裡的 `"ColsCompare"`、`"method"` 這些鍵，`build_tree` 從來不看；它只看值是 list 還是 dict。畫面的 `_parse_config` 卻依賴這些鍵名。兩邊對同一份設定有兩種理解。
8. **我自己的事後評語。** 2026-04-22 到 05-04 的十二個 commit，標題全是「try clean up nasty `EntireCompareTree` in `lib`」。分支叫 `strangler_pattern`。


## 2025 年 8 月那一週量了什麼

上面第 1 到 5 點講的是現在程式裡看得到的樣子。2025-08-12 那週的進度簡報（檔名是 08-12，表裡的 commit 到 08-15）有一頁是當時真的量過的數字，值得整頁搬過來，因為它解釋了第 2 點那段短路為什麼會不見：

[![2025-08-12 簡報的優化表：六種優化手段逐一列出基準時間、優化後時間、節省比例與是否採用，兩項標了取消。](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-table.webp)](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-table.webp)

測試條件是 2,000 × 100 對、**沒有平行運算**。基準 45.16 秒。六種手段依序疊上去：

| 手段 | 時間（秒） | 相對前一步 | 採用 |
|:--|--:|--:|:--|
| 基準 | 45.16 | — | — |
| 不再每一對 i×j 都重建樹 | 39.44 | −12.67% | 採用 |
| 結果先進 buffer 再寫檔 | 35.08 | −11.05% | 採用 |
| 後序遍歷短路 | 34.08 | −2.85% | **取消**：「錯誤跳過節點，狀態機要修。優化壞了，數據會錯」 |
| 改用 `pd.Series` 取值 | 49.75 | 變慢 | **取消** |
| 字串處理器（strProcessor）優化 | 1.95 | −94.29% | 採用 |

六種試了、四種留下來，小資料省 95%、約 22 倍；簡報同一頁也老實寫了「大資料表現 2.84 倍（原因待究）」。三件事從這張表看得出來：

- **真正的 22 倍不是樹的功勞，是字串處理那一層。** 樹相關的兩項（不重建、短路）加起來不到 16%。這跟上面第 5 點「我懷疑錯地方」是同一件事的另一面：當時量了，量的結果也指向字串層，但後來的注意力還是回到樹上。
- **短路當週就被標成取消。** 表裡那一列的 commit 就是 08-15 的 `d628d76`「Short-Circuiting Logic to skip the node which result will not effect final state anymore」：它會跳過不該跳的節點、算出錯的配對，所以量完就標「取消」。程式碼是當場拿掉、還是留到 10 月底重寫執行器時才消失，歷史裡沒有 revert 可以證明【依歷史推斷】；確定的是現在的執行器裡沒有它。一個量過、做錯過、沒有測試守著的優化就這樣不見，不奇怪。
- **I/O 那一項的歷史也有一次回頭。** 08-15 的 `52712d4`「optimize I/O logic」把寫檔 buffer 做成 10,000 列一批，08-18 `7780ea0` 整個 revert；現在程式裡每 5,000 列寫一次的那個 `BATCH_SIZE`，連同 `ProcessPoolExecutor`，是 2025-11-06 `7abc7c8`「integrate new timer object」才進 `ComparisonEngine` 的，那時候正在做一級權控的地址比對工具，批次大小才變成可以從設定檔覆寫的 `DEFAULT_BATCH_SIZE = 5000`。所以上面第 3 點與第 5 步寫的「每批 5,000 列、丟進行程池」是 11 月之後的樣子；8 月那一週的引擎是單行程的。

量之前先列過候選。同一份簡報有一張九列的表，每一種想過的手段標效益與可行性：pandas／numpy 向量化（效益「巨量」，可能性寫「字串應該是無法像量化，所以不行」）、Cython（2～10 倍、難度高）、Numba（顯著、「decorator 即可，但不確定好不好維護」）、建樹優化、比對樹的 SKIP、底層 iterator、strProcessor（效益欄是一個問號）、後序遍歷短路、處理 `pd.Series` 的 get。對照結果表會看到兩件事：效益欄寫問號的那一項最後給了 94%，寫「不行」的那一項（向量化）正是下面「現在會怎麼做」的第二點。當時把「字串不能向量化」當成定論，沒有想到可以先用整批算分數的函式把每個葉算成矩陣。

[![2025-08-12 簡報的優化候選表：九種手段各標效益與可能性，向量化被標為不行、strProcessor 的效益是問號。](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-candidates.webp)](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-candidates.webp)

同一份簡報的另一頁是另一種對照：同事用 pandas 的雜湊合併做同一組 3,221 × 6,403 的比對，一秒內 6,596 筆；ACA 跑 244.78 秒、6,594 筆（差的兩筆是 pandas 把 NaN 當可比較、ACA 把空白濾掉）。簡報上我自己寫的解釋是「省力就費時」：GUI 按一按就好、不用工程師重寫，代價是 O(N×M) 對上 O(N+M)。這句話對了一半，另一半還是那件事——規則樹其實可以編譯成先雜湊、後逐對的兩段。

## 模組 H：合併與回填的笛卡兒陷阱

規則樹吐出來的是一張旗標表：每一列是「待比對表的第 i 列、權控表的第 j 列、配不配」。模組 H（`src/main_window/core/module_h_data_process_logics/`，2025-07-11 建、07-18 第一版完成）拿這張表把兩邊合回去，有三種模式：兩表合併（inner）、表二回填表一（left）、表一回填表二（right）。

[![模組 H 合併視窗：選旗標欄與旗標值、兩邊的查找欄、合併模式，下方預覽結果，示意資料。](assets/posts/col-aca-4-rule-tree/shot-module-h-merge.webp)](assets/posts/col-aca-4-rule-tree/shot-module-h-merge.webp)

**一般做法**是 `df1.merge(flags).merge(df2)`，三行。它有一個安靜的錯：旗標表裡同一個 i 配到三個 j、或同一個 j 被五個 i 配到，merge 會把列數乘開——一個機構名對到三個權控詞，合併後那篇論文變三列，而且沒有任何錯誤訊息，只有總筆數變多。對權控比對這是常態不是例外：相似度門檻放寬一點，一對多就滿地都是。

**我的做法**是先分再合。`get_valid_matches()` 濾出旗標為真的列，順手算每個 i 出現幾次（`source_count`）、每個 j 出現幾次（`target_count`）；`split_match_types()` 把兩個都等於 1 的留下來當 `one_to_one`，其餘丟進 `multi_match`。只有 `one_to_one` 進合併，而且合併不走 `pd.merge`：`make_match_dict` 把 i→j 做成字典、`build_lookup` 把表二依查找欄做成字典，逐列查、逐列拼欄位（同名欄加前綴或後綴，`apply_affix`）。`multi_match` 另外走 `summarize_multi_matches()`，用 `classify_relation` 標成「1對多」「多對1」「多對多」，輸出時 Excel 分三張工作表：`one_to_one`（或回填模式的 `refilled`）、`multi_summary`、`multi_detail`，後兩張交給人判讀（07-18 `9f050a6`「export not-one-to-one summary as result」）。

這個設計的代價是：它把所有不是一對一的東西都推給人。對權控表這是對的，因為一對多本來就是要人裁決的；但同一支程式拿去做真正的多對多關聯就不能用。另一個代價是 Python 迴圈拼列，比 `merge` 慢；這裡的資料是幾萬列，當時沒量過差多少【待實測】。還有一條紀錄說明它接得多緊：08-19 模組 D 的輸出格式一改，模組 H 就壞了，hotfix `98fa6fc` 的訊息寫「避免 module_d 回傳時出錯，但功能仍然不如預期」，同一週的簡報把「ModuleH 需要修補，1～3 天」列成副作用。兩個模組之間的契約是「旗標表長什麼樣」，而它沒有被寫下來。

## 現在會怎麼做

- JSON 的格式和畫面的規則編輯器留著，它們是使用者看得到的部分，而且是對的。
- 規則改成編譯：每個葉規則對兩個欄位一次算完 N×M 的分數矩陣（rapidfuzz 有整批算距離的函式），門檻變成布林矩陣，邏輯閘變成 numpy 的 `&`、`|`、`~`。約束樹那片葉子照舊逐對算，但只對前面條件已經通過的候選算。這樣「每一對建三個物件、走一棵樹」就變成「每個葉算一個矩陣」。沒有在 ACA 的資料上量過，倍數不敢寫【待實測】。
- 節點不保存狀態。視覺化另外記一份 trace（節點 id 對結果），樹就可以在行程之間共享，或者乾脆只傳 JSON 讓子行程自己建。
- 短路回來。不管是物件樹還是矩陣，AND 的第一個條件已經刷掉的配對，後面不要算。

## 資深工程師會問

**N×M 全配對本身就是問題吧？**
是。沒有 blocking、沒有索引、沒有先用便宜的條件縮小候選集。`BATCH_SIZE` 和「同時在飛的批次不超過 CPU 兩倍」只是讓它跑得完，不是讓它變快。前清理（模組 C）是使用者手動縮小規模的唯一手段。

**為什麼 `Node` 和 `Strategy` 在外部套件裡？**
2026 年 4 月它們被抽到 [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit) 公開；整個 `EntireCompareTree` 也被複製了一份放在那個程式庫的 `legacy/` 目錄。那是這棵樹現在唯一公開可讀的版本。

**測試呢？**
`EntireCompareTree/test/` 有針對一個「IN 變體比對器」的測試檔；整個專案沒有統一的 pytest 入口，這一點 `CLAUDE.md` 自己就這麼寫。樹的執行順序、短路、Context 注入，沒有測試守著，所以短路消失時沒有任何東西叫。

**Composite 有沒有讓新增東西變簡單？**
新增邏輯閘有：`NotAND`、`NotOR` 加進 `STRATEGY_TABLE` 就好，節點不用改。新增一種葉（一種演算法）沒有：要改 SDK 的策略表，還要改畫面下拉清單 `usable_methods_in_moduleDF_combo`，兩處。

**那個「visitor」的註解，所以它是 Visitor pattern 嗎？**
不算。Visitor 的核心是雙重分派；這裡是執行器依 `node_type` 字串分支。它比較接近「把走訪從節點搬到外部迭代器」，名字借用了，結構沒有。

## 下一篇

規則樹算出來的結果，和使用者載進來的幾萬列資料，最後都要顯示在同一種表格元件裡。[下一篇](post:col-aca-5-treeview)講那個元件：虛擬捲動的想法是對的，三層 Mixin 的包法是錯的，以及一年後拆掉重寫時留下的十一條 bug 清單。
