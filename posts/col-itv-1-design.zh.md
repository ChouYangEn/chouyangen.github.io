Tkinter 內建的 `ttk.Treeview` 是一列一個項目。塞一百萬列進去，在我量的環境要 7 秒、多吃將近 700 MB，之後每捲一列 62 毫秒。同一份資料交給 Infinity Treeview：建表 0.04 秒、捲一列 2.8 毫秒、記憶體幾乎不增加。

差別只有一個決定：**畫面上看得到幾格，就只建幾格。** 這篇寫這個決定怎麼來、我改了哪三件事、哪些驗過、哪些沒有。

先交代背景。我在實驗室做一個桌面工具，工作是把幾十萬條寫法不一的機構名稱對到標準名稱；資料是 pandas 的 DataFrame，操作的人要在表格裡捲、選列、勾欄位。表格原本綁在主程式裡，用多重繼承疊功能。2026 年 6 月我把它抽成獨立套件 [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview)：4 個 commit、`src/` 約 1,690 行、15 個測試，6 月 29 日標了 `release_0.2.0`。抽出來這一版大部分程式由 AI coding agent 寫；要解決什麼、怎麼切層、怎麼驗收是我定的。

## 問題

`ttk.Treeview` 每 `insert()` 一列，Tk 內部就多留一份那一列的資料，從建好到關掉都在。幾千列沒感覺；幾十萬列的 DataFrame 一進來，建表時間、記憶體、捲動延遲三個一起漲。

| 列數 | `ttk.Treeview` 建表／捲一列／多用記憶體 | Infinity Treeview 建表／捲一列／多用記憶體 |
|--:|:--|:--|
| 1 萬 | 0.07 s／2.5 ms／10 MB | 0.05 s／2.8 ms／4 MB |
| 10 萬 | 0.64 s／4.2 ms／75 MB | 0.05 s／2.9 ms／1 MB |
| 100 萬 | 7.15 s／62.5 ms／694 MB | 0.04 s／2.8 ms／0 MB |

量法：雲端容器的虛擬顯示（Xvfb），Python 3.12、Tk 8.6，4 欄、畫面 12 列；「捲一列」是連捲 200 次取平均。每格只跑一次，看數量級。「多用記憶體」接近零是因為 DataFrame 本來就在記憶體裡，Infinity Treeview 沒有再複製一份。

## 我決定的範圍

四條路可選：

| 做法 | 例子 | 代價 |
|:--|:--|:--|
| 全部插進 Treeview | 內建 | 成本跟列數線性成長 |
| 分頁 | ttkbootstrap 的 Tableview | 要翻頁，跨頁選取與捲動斷開 |
| Canvas 上只畫看得到的格子 | tksheet、pandastable | 文字、框線、選取、點擊判定全部自己算 |
| 固定數量的 Label，捲動時換字 | Infinity Treeview | 欄沒有虛擬化；每次捲動要對每一格 `config` 一次 |

我選第四條。理由是一格就是一個真的 Tk 元件，點擊、字型、框線都現成，程式短。代價是欄這個方向沒有省到，下面會量給你看。

「用固定數量的 Label 換字」不是這次新想的。舊元件就這樣畫，2025 年 7 月的第一個實驗是「十個 Label 顯示二十筆」。這次抽出來，我改的是三件事：視窗的計算搬進一個不碰 Tk 的類別、擴充方式從繼承改成 hook、外掛不再自己算格線座標。畫面那一層沿用。

## 做了什麼

### 一、捲動只改一個整數

[![虛擬視窗示意圖：左邊是 N 列的 DataFrame，其中從 start_index 開始、長 visible_rows 列的一段是目前的視窗；右邊是開表時建好、之後不再增減的 Label 格子，列數是 visible_rows、欄數是資料的欄數。捲動只把 start_index 加減一，再呼叫 refresh 把視窗裡的值寫進對應的 Label。infinity_scroll 讓 start_index 對 N 取餘數，head_tail_connect 讓第 i 格顯示第 start 加 i 對 N 取餘數的那一列。](assets/columns/infinity-treeview/virtual-window.zh.svg)](assets/columns/infinity-treeview/virtual-window.zh.svg)

整張表的狀態只有一個 `start_index`。開表時建好 `visible_rows × 欄數` 個 `Label`；捲輪往下一格就是 `start_index + 1`，然後 `refresh()` 把 `df.iloc[start_index + i]` 寫進第 i 列。元件數量跟資料有幾列無關。

捲軸要自己接：Tk 的捲軸只懂「目前在全體的幾分之幾」，拖到 0.37 就換成 `int(0.37 × N)` 當新的 `start_index`，捲完再用 `start_index / N` 把滑塊放回去。名字裡的 Infinity 另一層意思是環狀：開 `infinity_scroll`，捲到底再往下回到第 0 列；開 `head_tail_connect`，視窗跨過尾端時上半是最後幾列、下半接第 0 列。這時同一筆會出現兩次，所以有索引欄可以打開對照。

這些計算全在 `TableDataModel`，裡面沒有 Tk，所以不開視窗就能測：空表不除以零、尾端不夠補空白列、環狀取餘數。

### 二、動作前先問一次

[![Hook 管線示意圖：一個動作，例如 set_data，先把主要值依序交給 before 事件的三個回呼。回 None 表示不介入、值原樣往下傳；回新值表示改寫、下一個回呼拿到新值；回 False 或 CANCEL 表示取消，後面的回呼不跑、動作不發生，set_data 回傳 False、畫面不變；回呼丟出例外時預設記錄後略過，strict 模式直接拋出。全部通過才執行動作，再用 emit 通知 after 事件的回呼，它們只能觀察。一共 8 個可攔截事件、7 個通知事件，同一事件可以掛多個回呼。](assets/columns/infinity-treeview/hook-pipeline.zh.svg)](assets/columns/infinity-treeview/hook-pipeline.zh.svg)

最常被問的是「我想在資料換掉之前先檢查，要改哪裡」。舊版的答案是繼承表格類別、覆寫方法；新版是掛一個 hook，元件原始碼不動。

規則一套通用：`before_*` 事件用 `pipe()` 依序叫每個回呼，回 `None` 是不管、回新值是改寫、回 `False` 或 `CANCEL` 是取消，後面的不跑、動作不發生。`after_*` 事件用 `emit()` 通知，不能取消。回呼丟例外預設記錄後略過，建表時給 `strict_hooks=True` 就直接拋，開發時用。可攔截的 8 個（換資料、重畫、捲動、選列、調欄寬、勾欄位、匯出、匯入），通知用的 7 個。

```python
def validate(new_df, old_df):
    if "id" not in new_df.columns:
        return False                   # 取消這次換資料
    return new_df.drop_duplicates()    # 或改寫之後再套用

table.on(Events.BEFORE_SET_DATA, validate)
```

### 三、外掛不算座標

舊版的勾選框、匯出各是一個 mixin，各自覆寫建表格的方法，格線座標各算一次。加一排勾選框把表頭往下推一列，另一個 mixin 不知道，版面就錯位。

現在座標只在渲染層算一次：有索引欄時偏移 g 是 2，否則 0；第 c 欄放第 `g + 2c` 個格線欄，隔壁 `g + 2c + 1` 是拖欄寬的把手。外掛只實作 `attach(table)`，在裡面掛 hook、放按鈕；要佔表頭上方的實作 `HeaderDecorator`，用 `row_count()` 宣告佔幾列，渲染層負責往下推、把「第 c 欄對應第幾個格線欄」這個函式交給它。外掛從頭到尾不自己算座標，多掛幾個也不互踩。

資料存取順帶一提：核心全程唯讀，畫面用 `iloc` 讀，匯出前 `.copy()`；`get_row(label)` 走 `.loc`、`get_row_at(i)` 走 `.iloc`；選取記的是資料的第幾列，不是畫面的第幾格，捲走再捲回來還在。

## 驗證到哪裡

- 上面的表是寫文章時量的，單次、看數量級，量測腳本沒進 repo。
- 15 個測試，14 個不用開視窗（hook 的改寫、取消、串接、例外處理，視窗計算，三種選取，欄寬保留），1 個真的建表檢查索引欄。虛擬顯示下全過。
- 舊版修過的四個問題在程式註解留著編號：空表除以零、換資料洗掉欄寬、捲輪事件外洩到父視窗、匯出執行緒讀到正在換掉的資料。原始紀錄不在這個 repo。
- 欄沒有虛擬化，實測會痛。2 萬列、畫面 12 列：

| 欄數 | Infinity Treeview 元件數／捲一列 | tksheet 元件數／捲一列 |
|--:|:--|:--|
| 10 | 154／5.9 ms | 46／3.4 ms |
| 50 | 714／24.6 ms | 46／4.4 ms |
| 200 | 2,814／113 ms | 46／4.2 ms |

- 沒驗的三件：一千萬列（視窗計算跟列數無關，我預期一樣，但沒量；瓶頸會先在 DataFrame 本身）；換資料後選取是否還指對（列數相同、順序不同時會指到別筆，沒有防護也沒有測試）；從背景執行緒呼叫 `after()` 更新進度條在不同平台是否安全。

## 代價與沒做的

- 沒做：編輯儲存格、排序、篩選、鍵盤移動、複製貼上、搜尋、欄的虛擬化。畫面列數用下拉選（5、10、20、30），不跟視窗高度連動。
- 範圍選取是「點起點、再點終點」，不是 Shift 加點擊。
- `False` 被保留成取消，before hook 沒辦法把值改寫成 `False`。
- 事件命名不一致：`on_row_select` 可攔截，`on_select_all` 只是通知，光看名字分不出。
- 它叫 Treeview，但沒有樹狀結構；名字來自它取代的東西。
- README 寫 `pip install infinity-treeview`，但沒發到 PyPI，要從原始碼裝。
- 如果重做，我會在 Canvas 上畫，至少讓欄也能虛擬化。

## 下一篇

我原本以為「能在 Tkinter 裡無限捲動的表格」沒人做過。查完才知道最早的前人在 1997 年，最強的對手比我早七年。[下一篇](post:col-itv-2-landscape)把它們列出來，逐項檢查我原本的說法哪些站得住。
