2025-07-14 有一個 commit，訊息結尾我寫了「(I LIKE IT !!)」。那天做好的功能是：表格的欄寬可以用滑鼠拖。十一個月後，2026-06-18，另一份文件把同一個元件列出十一個 bug，其中兩個會直接丟例外，一個是「載入空表格之後一捲就除以零」。

這一篇講 ACA 裡每個區塊都在用的那個表格元件：為什麼要自己畫、當時怎麼包、一年後為什麼拆掉重寫，以及「封裝」這兩個字在這件事上教了我什麼。

## 問題：幾萬列資料要在 Tkinter 裡捲得順

待比對的書目資料一張表可以有幾萬列。Tkinter 的 `ttk.Treeview` 能顯示表格，但有兩件事我當時要、它沒有：欄位標題上要放一個 checkbox（使用者勾哪幾欄要拿去比對，就是[第 2 篇](post:col-aca-2-fsm-bus)那個 `OnTableCheckboxSelected` 事件的來源），以及欄寬要能拖。我沒有量過 `ttk.Treeview` 塞幾萬列會多慢；決定自己畫，主要是為了那兩個功能【推測：commit 訊息只寫做了什麼，沒寫為什麼不用內建的】。

自己畫的核心想法在 2025-07-11 的 commit 訊息裡：「Try Build Virtual Render Treeview, Use 10 Object To Display 20 Items」。畫面上只真的建 `visible_rows`（預設 10）乘以欄數那麼多個 `tk.Label`；捲動時不重建任何 widget，只改一個 `start_index`，然後把 `df.iloc[start_index : start_index + visible_rows]` 的值塞回那批固定的 label。資料幾萬列，widget 永遠只有幾十個。這個想法到今天都是對的，重寫時原封不動留下來。

接下來三天（07-14）長出一堆功能：資料可以是 DataFrame 或 list、Y 捲軸、滑鼠滾輪捲 Y、Shift 加滾輪捲 X、頭尾相連（`head_tail_connect`）、無限循環（`infinity_scroll`）、可調的顯示列數、欄寬拖曳。07-24 加上欄位標題的 checkbox 與左上角全選，commit 訊息寫「by using mixin pattern」。07-25 另外寫了一個 `DoublyLinkedList`，用來管欄位的順序。

## 當時的包法

[![表格元件的兩版對照圖：左邊是 2025 年 7 月的版本，VirtualSimpleTreeViewWithHeaderCheckbox 以多重繼承疊起 ExcelExportImportMixin、HeaderCheckboxMixin 與基底 VirtualSimpleTreeView，三層各有一份 _create_headers_and_rows 與 _apply_column_widths，grid 欄位的偏移不一致；基底裡放了專案專屬的 proj_specific_module_cg__update_data，df 屬性回傳內部參考並每次 print；旁邊是管欄位順序的 DoublyLinkedList，每次操作都 gc.collect。右邊是 2026 年 6 月的版本，InfinityTable 是 Facade，內部組合 TableDataModel、VirtualTableView、HookRegistry、SelectionManager，HeaderCheckboxPlugin 與 ExcelIOPlugin 以組合掛上，grid 幾何只在 View 算一次；成對編輯欄位的合併是純函式 merge_edit_paired_columns；專案留一層相容 shim 保住舊的類別名與呼叫方式。中間箭頭寫著重寫、十二個無 GUI 測試、抽成 pip 套件。](assets/columns/aca/treeview-before-after.zh.svg)](assets/columns/aca/treeview-before-after.zh.svg)

左半邊是 2025 年的樣子。ACA 用的類別叫 `VirtualSimpleTreeViewWithHeaderCheckbox`，它的定義只有一行繼承：

```python
class VirtualSimpleTreeViewWithHeaderCheckbox(
    ExcelExportImportMixin,    # 加「匯出／載入 Excel」按鈕
    HeaderCheckboxMixin,       # 每欄標題加 checkbox、左上角全選
    VirtualSimpleTreeView,     # 基底：虛擬捲動表格
): ...
```

三個類別靠合作式的 `super()` 串起 `__init__`、`_pre_init`、`_create_headers_and_rows`。基底 `VirtualSimpleTreeView` 在 `exps/unlimited_treeview/infinity_custom_treeview.py`，1,139 行；`DoublyLinkedList` 在 `exps/tree_node_df_column_manager.py`，699 行。對外的介面我當時認為封裝得不錯：

- `set_data(df)` 是換資料的單一入口。
- `df` 是一個 property，外面讀表格現在的資料就讀它。
- 勾選欄位只有一個 callback：`on_checkbox_value_change_callback(header_name, is_checked)`。
- `proj_specific_module_cg__update_data(concat_df, prefix="[EDIT] ")`：模組 C／G 清理完會回傳「原欄位加上一個 `[EDIT]` 開頭的新欄位」，這個方法把成對的欄位合併回表格、做嚴格驗證。
- Excel 匯出在背景執行緒跑、有進度條，超過一百零四萬列自動切檔。

## 為什麼是 Mixin

想要的是「功能可以加可以減」：有的表格要 checkbox，有的不要；有的要 Excel 按鈕。Python 的多重繼承讓這件事看起來最省：寫一個 Mixin，誰要就繼承誰。替代方案是組合（表格持有一組 plugin 物件）或單線繼承。當時選 Mixin 的理由，我現在能給的只有「程式碼最少、最快看到效果」【推測：沒有紀錄比較過】。

三加三的對照是：Mixin 加鏈結串列加寬介面（`df` 直接給參考、業務方法掛在元件上），對上 Facade 加組合式 plugin 加 hook。前者在只有一個使用者、功能還在長的時候跑得最快；後者的代價在前面，收益在之後每一次改動。

## 一年後的分析

2026-06-18，我請 coding agent 把這個元件從頭分析一次，目的寫在 `exps/new_infinity_treeview/README.md`：「把那套無限捲動 Treeview 從專案裡抽出來，在一個乾淨空白專案重製成更好用、API 化、帶 callback／hook 的獨立工具，之後再把現有專案的內部實作換掉。」分析是 agent 寫的，要分析什麼、重寫的邊界、最後接不接受，是我決定的。它的結論我照實列：

**Mixin 疊法是最該重寫的理由。** `_create_headers_and_rows`、`_apply_column_widths`、`_rebuild_rows` 在基底和 Mixin 各有一份；基底把資料列放在 grid 的 `col*2`，`HeaderCheckboxMixin` 因為左上角的全選佔了兩格、改成 `col*2+2`，而 `infinity_custom_treeview_2.py` 覆寫的 `_rebuild_rows` 又寫回 `col*2`。只要使用者改「顯示幾列」觸發重建，資料就和標題錯開一格。這是清單上的 B1。

**十一個 bug。** 除了 B1，會直接壞的還有 B5：`start_index % data_len` 在空表格時除以零。其餘是品質問題：`df` property 每次被讀都 `print("Get Reference Of Big Data !!")`；畫布和資料框留著 debug 用的藍色與黃色背景；頂層 import 了一個只在註解裡用到的模組；選取的列記的是「畫面上第幾列」而不是「資料第幾列」，捲動之後高亮停在原位、指的卻是別的資料；欄寬從像素換字元用的是魔術數字 7；每次 `set_data` 全部重建、使用者拖好的欄寬被清掉；匯出的執行緒直接讀 `self._df`，中途換資料就不一致。

**鏈結串列其實多餘。** `DoublyLinkedList` 用雙向鏈結串列保存欄名順序，但 pandas 的 `df.columns` 本來就是有序的，而且它每次操作最後都用 `df[cols]` 整個重建一次，鏈結串列號稱的 O(1) 插入優勢被抵消；每次操作末尾還呼叫 `gc.collect()`；其中一個分支用了 `Node(...)` 這個名字，而類別叫 `LinkedListNode`，一走到那裡就 `NameError`。它當時被 `main_window_v2.py` 的一個 proxy 類別持有，而那個 proxy 沒有被實例化過，是死碼。分析的結論是四個字：「概念留，實作不要照搬。」真正有價值的只有 `add_edit_paired_columns` 那段領域邏輯，而它和元件裡的 `proj_specific_module_cg__update_data` 是同一件事的兩份實作。

**通用元件裡有業務邏輯。** `proj_specific_module_cg__update_data` 的名字已經承認了這件事。

## 重寫

2026-06-22 的 commit「add layered InfinityTable widget to replace mixin-based treeview」，兩天後抽成獨立的 pip 套件，公開在 [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview)，ACA 改裝 0.2.0 版的 wheel。右半邊的圖是它的形狀：

- `InfinityTable` 是 [Facade](post:col-dpa-3-structural)，內部組合四個物件：`TableDataModel`（資料、欄序、欄寬、捲動視窗的數學）、`VirtualTableView`（只負責畫，grid 幾何只在這一處算）、`HookRegistry`、`SelectionManager`（選取記的是資料列索引，支援單選、多選、範圍）。
- checkbox 列和 Excel 匯入匯出變成 `HeaderCheckboxPlugin`、`ExcelIOPlugin`，用 `plugins=[…]` 掛上去，不覆寫任何方法。B1 那種「兩個類別各算一份偏移」在結構上不可能再發生。
- hook 分兩種，合約寫死：`before_*` 可以回傳 `None`（不介入）、`False`（取消這個動作）、或同型別的新值（改寫後繼續），多個 hook 照註冊順序串成 pipeline；`after_*` 只通知。hook 裡丟例外預設記 log、跳過、不讓畫面掛掉。
- 成對 `[EDIT]` 欄位的合併變成一個純函式 `merge_edit_paired_columns(base_df, source_df, prefix, …)`，不碰 GUI、不 `gc.collect()`。
- 十二個不開視窗的單元測試，涵蓋 hook 的取消、改寫、pipeline、fail-safe，空表格、頭尾相連，三種選取模式，欄寬保留，成對欄位合併。

ACA 這邊的改動很小：三個 import 改指向一層相容 shim（`src/main_window/gui/components/infinity_treeview_compat.py`），shim 繼承 `InfinityTable`、保留舊的類別名、舊的參數順序（`callback` 是第一個位置參數）和 `proj_specific_module_cg__update_data`（內部改呼叫純函式）；另外刪掉主視窗裡那段持有 `DoublyLinkedList` 的死碼。這是[第 2 篇](post:col-aca-2-fsm-bus)說的那個好處：表格元件和按鈕之間只有一個事件，換掉元件時主視窗幾乎不用動。

## 現在回頭看

- **虛擬捲動的想法對，外層的包法錯。** 這是這條線最乾淨的一句總結。
- **「封裝」不是把東西包起來就算。** 當時的 `df` property 回傳內部的 DataFrame 參考，而 `DoublyLinkedList` 的 docstring 叮嚀使用者「一律建議不要儲存 `.df` 到變數裡面」，否則 gc 清不掉。把記憶體管理的責任用文件推給呼叫端，不叫封裝。重寫版的這一題（`.df` 回 copy 還是參考）其實還沒拍板，列在待決清單。
- **一個 Mixin 不壞，三個疊起來就壞。** 第一個 Mixin（checkbox）加上去的那天沒有問題；問題在第二個 Mixin 也要改同一批方法。合作式 `super()` 能動，但每一層都要知道其他層怎麼排 grid，那已經不是「可加可減」了。
- **分析比重寫值錢。** 那十一條 bug 和六條鏈結串列的問題，一半以上我在重寫之前並不知道。沒有那份清單，重寫很可能把 B7（選取黏在畫面列）原樣搬過去。

還沒解的：`proj_specific_*` 還留在相容層，沒有搬到呼叫端；對外類別名要不要從舊名改成 `InfinityTable` 沒定；舊的 `exps/unlimited_treeview/` 檔案還在，等新版穩定再刪。

## 2026-06 之後，ACA 這邊還剩什麼

元件抽成 wheel 之後，值得把「留在 ACA 這邊的東西」逐項點一次，因為它們就是這次抽取的邊界：

| 留下的 | 在哪裡 | 為什麼留 |
|:--|:--|:--|
| 相容層，133 行 | `src/main_window/gui/components/infinity_treeview_compat.py`（06-24 `afeaec8` 從 `exps/` 搬進 `src/`） | 兩個類別 `VirtualSimpleTreeView(InfinityTable)`、`VirtualSimpleTreeViewWithHeaderCheckbox(InfinityTable)`，保留舊名、舊的參數順序（`callback` 是第一個位置參數）、`.df`／`set_data`／`get_header_checkbox_state` 那一組舊方法名。docstring 自己寫明：「這一層刻意放在應用程式的原始碼樹裡，因為它是唯一的專案專屬黏合」 |
| 每個欄位一個 callback | 同上，`set_header_checkbox_callback(header_name, cb)` 加一個 `_per_header_callbacks` 字典 | wheel 的 `HeaderCheckboxPlugin` 只有一個 `on_change`；ACA 的 FSM 要照欄名分流，分流邏輯留在這邊 |
| `proj_specific_module_cg__update_data` | 同上，內部改呼叫 wheel 的純函式 `merge_edit_paired_columns(self.df, concat_df, prefix)` | 呼叫端（模組 C／G 的視窗）還在用這個名字；docstring 寫的下一步是「把這個呼叫搬進主視窗、呼叫端直接用 `InfinityTable`，然後刪掉這層」 |
| 四個 import 點 | `main_window_v2.py`、`main_window_v2_temp_objects.py`、FSM 的 `tk_widget_builder_fsm_model_base.py`、相容層自己 | 全部指向相容層，沒有一個直接 import `infinity_treeview`。FSM 那一個就是[第 1 篇](post:col-aca-1-why)依賴圖上的紅色反向邊 |
| 一行 requirements | `infinity-treeview @ https://…/release_0.2.0/…whl` | 用 GitHub release 的 wheel 網址釘版本，不進 PyPI |
| 舊實驗 | `exps/unlimited_treeview/`（README、`core/`、`imgs/`、`infinity_custom_treeview.py`） | 等新版穩定再刪；到 2026-10 的最後一次合併還在 |

一句話：wheel 裡是通用的表格，ACA 裡是 133 行的翻譯。這個邊界對不對，可以用一個問題檢查——「把 wheel 拿去另一個專案，需要帶走相容層的哪一行？」答案是零行，所以邊界畫對了；但反過來問「ACA 什麼時候可以刪掉相容層？」答案是要先改四個呼叫端與 FSM，而那條 FSM 反向邊從 2025-07 留到現在。

## 資深工程師會問

**`ttk.Treeview` 本來就能顯示幾萬列，你確定需要自己畫？**
不確定，因為沒量。我能確定的是兩個功能需求：標題列的 checkbox 和欄寬拖曳。`ttk.Treeview` 的標題放不了 widget，這是當時自己畫的直接理由；「幾萬列會卡」是我現在補的理由，沒有數據支持。

**重寫是不是只是把 A 的複雜度換成 B 的複雜度？**
一部分是。hook 的合約（`None`／`False`／新值、pipeline、fail-safe）多了一套規則要記。但 B1、B5、B7 是結構性的：偏移算兩份、空表格除零、選取記錯對象。組合版本讓第一個在結構上不可能發生，另外兩個有測試守著。這不是對換，是淨減。

**為什麼留一層相容 shim 而不是直接改呼叫端？**
呼叫端有三處 import 加一個 `isinstance` 檢查。shim 讓新元件先上線、改名後做，兩步分開；這和規則樹那條分支叫 `strangler_pattern` 是同一個想法。代價是 `proj_specific_*` 這個名字還活著。

**分析是 agent 寫的，你怎麼確定它沒有亂講？**
每一條 bug 都附了檔名、行號和觸發情境，對著程式碼都查得到；B1 的觸發步驟（改「顯示幾列」的下拉會走到覆寫版的 `_rebuild_rows`）就寫在清單裡。分析文件開頭那句「你印象中那個 linked-treeview-table 的資料結構，就是 `DoublyLinkedList`」，寫法顯示它是在回答一個被問到的問題，不是自己發揮。

**抽成套件之後，ACA 以外有人用嗎？**
程式庫裡看不出來。套件的 README 和範例是為了讓它能被別人用而寫的，但有沒有被用，不在這個系列的證據範圍內。

## 下一篇

四條線講完了。[最後一篇](post:col-aca-6-retro)是一張總表：每條線當時選了什麼、當時為什麼、現在看代價是什麼、現在會怎麼做、保留什麼；以及四條線放在一起才看得到的幾件事。
