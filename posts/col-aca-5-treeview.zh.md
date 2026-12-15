2025 年 7 月 14 日，我把表格欄寬做成可以用滑鼠拖，commit 訊息結尾寫了「(I LIKE IT !!)」。十一個月後，一份分析文件替同一個元件列出十一個 bug，其中一個是「載入空表格之後一捲就除以零」。

這一篇我想說明 ACA 裡每個區塊都在用的那個表格元件：前半講 2025 年 7 月主程式裡的版本，我為什麼自己畫、當時怎麼包；2026 年 6 月我把它拆掉重寫，後半講為什麼。重寫後的元件本身怎麼設計，在[只建畫面上那幾格](post:col-itv-1-design)那一篇，這裡不重複。

先簡單交代背景。ACA 是我 2025 年在實驗室寫的 Tkinter 桌面工具，把寫法不一的機構名稱對到標準名稱（權控）；待比對的書目資料一張表可以有幾萬列，使用者要在表格裡捲、勾欄位、拖欄寬。2025 年的版本是我寫的；後來的分析與重寫交給 coding agent 動手，但分析什麼、重寫的邊界劃在哪、結果接不接受，都是我決定的。

## 問題

Tkinter 的 `ttk.Treeview` 能顯示表格，但有兩件事我要、它沒有：欄位標題上要放一個 checkbox（使用者勾哪幾欄要拿去比對，[講 FSM 加事件匯流排那篇](post:col-aca-2-fsm-bus)的勾選事件就從這裡發出），以及欄寬要能拖。標題放不了 widget，是我決定自己畫的直接理由；至於幾萬列放進內建元件會多慢，我當時其實沒有量。

自己畫的核心想法，我在 7 月 11 日的 commit 訊息裡寫成一句：「Try Build Virtual Render Treeview, Use 10 Object To Display 20 Items」。畫面上只建 `visible_rows`（預設 10）乘以欄數個 `tk.Label`；捲動不重建 widget，只改一個 `start_index`，把 `df.iloc[start_index : start_index + visible_rows]` 的值塞回那批固定的 label。資料幾萬列，widget 永遠幾十個。這個想法我到今天都認為是對的，重寫時原封不動留下。

## 我決定的範圍

| 選項 | 代價 |
|:--|:--|
| `ttk.Treeview` 加外掛的 checkbox 列 | 內建、不用畫；標題放不了 widget 要另外想辦法 |
| 自己畫虛擬捲動表格，功能用 Mixin 疊（用多重繼承把一小塊功能混進類別） | 程式碼最少、最快看到效果；每一層都要知道其他層怎麼排 grid |
| 自己畫，功能用組合（表格持有一組 plugin） | 代價在前面：要先訂 plugin 與元件之間的介面 |

2025 年我選了第二條。老實說當時沒有認真比較過，現在能給的理由只有「程式碼最少、最快看到效果」。兩組放在一起看，是 Mixin 加鏈結串列加寬介面（`df` 直接給參考、業務方法掛在元件上），對上 Facade 加組合式 plugin 加 hook；前者在只有一個使用者、功能還在長的時候跑得最快，後者的收益在之後每一次改動。2026 年我換成了第三條。

有些事不是我決定的：checkbox 與欄寬拖曳是使用上的需求；2026 年重寫的程式碼大部分由 coding agent 寫，那份十一條 bug 的分析也是它寫的。

## 做了什麼

### 一、三天長出一堆功能，三層 Mixin 疊起來

[![表格元件的兩版對照圖：左邊是 2025 年 7 月的版本，VirtualSimpleTreeViewWithHeaderCheckbox 以多重繼承疊起 ExcelExportImportMixin、HeaderCheckboxMixin 與基底 VirtualSimpleTreeView，三層各有一份 _create_headers_and_rows 與 _apply_column_widths，grid 欄位的偏移不一致；基底裡放了專案專屬的 proj_specific_module_cg__update_data，df 屬性回傳內部參考並每次 print；旁邊是管欄位順序的 DoublyLinkedList，每次操作都 gc.collect。右邊是 2026 年 6 月的版本，InfinityTable 是 Facade，內部組合 TableDataModel、VirtualTableView、HookRegistry、SelectionManager，HeaderCheckboxPlugin 與 ExcelIOPlugin 以組合掛上，grid 幾何只在 View 算一次；成對編輯欄位的合併是純函式 merge_edit_paired_columns；專案留一層相容 shim 保住舊的類別名與呼叫方式。中間箭頭寫著重寫、十二個無 GUI 測試、抽成 pip 套件。](assets/columns/aca/treeview-before-after.zh.svg)](assets/columns/aca/treeview-before-after.zh.svg)

那三天我做出了：資料可以是 DataFrame 或 list、Y 捲軸、滑鼠滾輪、Shift 加滾輪捲 X、頭尾相連、無限循環、可調顯示列數、欄寬拖曳。十天後加上標題 checkbox 與左上角全選，commit 訊息寫「by using mixin pattern」；隔天我又另寫一個 `DoublyLinkedList` 管欄位順序。

圖的左半是 2025 年的樣子。ACA 用的類別定義只有一行繼承：

```python
class VirtualSimpleTreeViewWithHeaderCheckbox(
    ExcelExportImportMixin,    # 加「匯出／載入 Excel」按鈕
    HeaderCheckboxMixin,       # 每欄標題加 checkbox、左上角全選
    VirtualSimpleTreeView,     # 基底：虛擬捲動表格
): ...
```

三個類別靠合作式的 `super()` 串起 `__init__` 與 `_create_headers_and_rows`。基底 1,139 行，鏈結串列 699 行。對外的介面我當時認為封裝得不錯：`set_data(df)` 是換資料的單一入口；`df` 是 property；勾選欄位只有一個 callback；`proj_specific_module_cg__update_data(concat_df, prefix="[EDIT] ")` 把模組 C／G 清理完回傳的成對欄位合併回表格。

### 二、一年後的分析

2026 年 6 月 18 日我請 coding agent 把這個元件從頭分析一次，目的寫在 `exps/new_infinity_treeview/README.md`：「把那套無限捲動 Treeview 從專案裡抽出來，在一個乾淨空白專案重製成更好用、API 化、帶 callback／hook 的獨立工具。」結論不太好看，但我照實說。

Mixin 疊法是最該重寫的理由：`_create_headers_and_rows`、`_apply_column_widths`、`_rebuild_rows` 在基底和 Mixin 各有一份；基底把資料列放在 grid 的 `col*2`，checkbox Mixin 因為左上角全選佔了兩格改成 `col*2+2`，另一個檔覆寫的 `_rebuild_rows` 又寫回 `col*2`。使用者一改「顯示幾列」觸發重建，資料就和標題錯開一格。

會直接壞的還有空表格：`start_index % data_len` 除以零。其餘是品質問題：`df` property 每次被讀都 `print`；選取記的是畫面上第幾列，捲動之後高亮停在原位、指的卻是別的資料；每次 `set_data` 全部重建，使用者拖好的欄寬被清掉；匯出執行緒直接讀 `self._df`，中途換資料就不一致。

鏈結串列多餘：pandas 的 `df.columns` 本來就有序，它每次操作最後都用 `df[cols]` 整個重建，O(1) 插入的優勢被抵消，末尾還呼叫 `gc.collect()`；持有它的那個 proxy 類別從沒被實例化過，是死碼。真正有價值的只有合併成對 `[EDIT]` 欄位的那段領域邏輯，而它和元件裡的 `proj_specific_*` 是同一件事的兩份實作。

### 三、重寫與相容層

6 月 22 日的 commit「add layered InfinityTable widget to replace mixin-based treeview」，兩天後抽成獨立 pip 套件 [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview)，ACA 改裝 0.2.0 的 wheel。圖的右半是它的形狀：`InfinityTable` 是 [Facade](post:col-dpa-3-structural)，內部組合資料模型、渲染層、hook 登記簿、選取管理（選取記資料列索引）；checkbox 列與 Excel 匯入匯出變成 plugin，用 `plugins=[…]` 掛上，不覆寫任何方法；成對 `[EDIT]` 欄位的合併變成一個純函式。細節在[只建畫面上那幾格](post:col-itv-1-design)那篇。

ACA 這邊改動很小：三個 import 改指向一層 133 行的相容 shim（第四個是狀態機那一個，相容層就放在原位，它連改都不用改），shim 繼承 `InfinityTable`、保留舊類別名、舊的參數順序和 `proj_specific_module_cg__update_data`（內部改呼叫純函式）；另外刪掉主視窗裡持有鏈結串列的死碼。留在 ACA 的東西就是這次抽取的邊界，是我劃的：

| 留下的 | 為什麼留 |
|:--|:--|
| 相容層 133 行：兩個舊類別名、舊參數順序、`.df`／`set_data` 那組舊方法名 | docstring 自己寫明「這一層刻意放在應用程式的原始碼樹裡，因為它是唯一的專案專屬黏合」 |
| 每個欄位一個 callback（`set_header_checkbox_callback`） | wheel 的 plugin 只有一個 `on_change`；ACA 的 FSM 要照欄名分流 |
| `proj_specific_module_cg__update_data` | 呼叫端（模組 C／G）還在用這個名字；下一步是搬進主視窗、刪掉這層 |
| 四個 import 點，全指向相容層 | 其中 FSM 那一個就是[開場那篇](post:col-aca-1-why)依賴圖上的紅色反向邊 |
| 舊實驗 `exps/unlimited_treeview/` | 等新版穩定再刪；到 2026 年 10 月最後一次合併還在 |

## 驗證到哪裡

- 重寫那個 commit 帶十二個不開視窗的單元測試：hook 的取消、改寫、pipeline、fail-safe，空表格、頭尾相連，三種選取模式，欄寬保留，成對欄位合併。抽成套件時是 15 個測試。
- 標題與資料錯開一格（偏移各算各的）在組合結構上不可能再發生，空表格與捲動後選取錯位有測試守著。
- 舊呼叫端一行不改：三個 import 改向、一個 `isinstance` 檢查照舊，主視窗幾乎不用動，這是[講 FSM 加事件匯流排那篇](post:col-aca-2-fsm-bus)說的那條邊界兌現。
- 那份分析雖然是 agent 寫的，但每一條 bug 都附了檔名、行號和觸發情境，對著程式碼查得到；錯開一格的觸發步驟（改「顯示幾列」的下拉）也寫在清單裡。
- `ttk.Treeview` 塞幾萬列到底多慢，我 2025 年沒有量；直到寫[只建畫面上那幾格](post:col-itv-1-design)那篇時才補量：一百萬列要 7 秒建表、多吃將近 700 MB、每捲一列 62 毫秒，自己畫的版本是 0.04 秒與 2.8 毫秒。
- 還沒有答案的：這個套件在 ACA 以外有沒有人用，我不知道；`.df` 該回 copy 還是參考，我也還沒拍板。

## 代價與沒做的

- 只建幾十個 label、捲動時換資料這招到今天都留著；壞的是外面那層包法。問題不在 Mixin 有幾個，在每一層都覆寫同一批方法、各算一份 grid 偏移。照這個標準，當年我加第二個 Mixin 那天就該換成組合。
- 「封裝」我當時沒做到：`df` property 回傳內部參考，鏈結串列的 docstring 叮嚀使用者「一律建議不要儲存 `.df` 到變數裡面」，把記憶體管理的責任用文件推給呼叫端。
- 通用元件裡有業務邏輯，`proj_specific_` 這個名字已經承認了。
- 相容層要刪，得先改四個呼叫端與那條 FSM 反向邊，而那條邊從第一版留到現在。
- hook 的合約（`None`／`False`／新值、pipeline、fail-safe）多了一套規則要記；結構性的 bug 少了三個，算淨減，但有成本。
- 回頭看，我讓 agent 先做的那份分析，比重寫本身更值錢：十一條 bug 一半以上我在重寫之前不知道；沒有那份清單，捲動後選取錯位很可能原樣搬過去。

## 下一篇

四條線講完了。[最後一篇](post:col-aca-6-retro)是一張總表：每條線當時選了什麼、為什麼、現在看代價是什麼、現在會怎麼做、保留什麼。
