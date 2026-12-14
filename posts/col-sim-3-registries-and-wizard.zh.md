「快速收斂的倍率只有播放中的彈窗改得到，開局時設不了；每點價值只有設定視窗改得到，練習中改不了。」這兩個問題都實際出現過，原因相同：同一份設定在兩個面板各抄了一份清單，有一邊漏了。快速收斂是講 tick 路徑那篇的一種播放節奏，每點價值是價格每動一點值多少錢；兩個設定本身沒什麼，麻煩在於設了改不到，程式也不報錯。

這一篇講前端在零框架的條件下怎麼處理這類問題：把工具、設定、幾何判斷各收成一張註冊表（一份列出所有項目的資料清單，其他地方都從它讀），用一致性測試擋住「設了卻到不了」；以及為什麼開局流程從三個分頁改成 4 步精靈、手機版為什麼一次只顯示一塊。

背景給沒看過的人。這是我為自己做的本機交易練習工具，講快照協定與 tick 路徑的兩篇談的是狀態住在後端、一根 K 怎麼播，這一篇全在前端（原生 JavaScript 加 Canvas，零外部相依）。程式大部分由 Claude Code 的多個 session 寫，哪些是單一真相、哪些測試要有、什麼算做完是我定的。文中數字是 12 月用 node 載入註冊表數出來的，比交接文件記的 63 支工具多，因為之後又加了。

## 問題

前端有三種清單，每一種都曾被手抄過不只一份。工具：66 支繪圖、標註、下單工具，工具列要列、手機版要列、tooltip 要文案、匯出要知道每種型別對到後端哪一個 kind。設定：19 個設定，開局有一個面板、播放中有一個彈窗，各自一份 DOM id 對照表，後端另有一份 `DEFAULT_SETTINGS`。幾何：「這條線該畫在哪」的判斷散在 `chart.js` 的繪製函式裡，跟 canvas 操作混在一起。

手抄清單的失敗方式是安靜的：少登記一個 id 不會丟例外，那個設定只是永遠不出現；工具列少一支不報錯，只是找不到。開頭兩個問題就是這樣來的。

限制四條。零相依：沒有 schema 函式庫、表單產生器、build step，註冊表只能是普通 JavaScript 物件。`app.js` 依賴真實 DOM、WebSocket、fetch，載不進 node，能在測試裡載入的只有純資料檔。同一份東西要出現在四個地方（桌面工具列、手機工具格、文件、匯出對映）。幾何判斷是這個專案的核心資產，原本打算配合日後公開版與付費版的拆分搬出前端，在那之前至少要知道哪些是。

JavaScript 沒有編譯器替我檢查兩份清單對不對得上，我讓測試做這件事，標題說「測試當編譯器」就是這個意思。

## 我決定的範圍

| 做法 | 代價 |
|:--|:--|
| schema-driven UI：用 JSON Schema 或表單函式庫描述設定，UI 和驗證由 schema 產生 | 零相依走不通；它解決的是產生 UI，不是兩邊清單有沒有對上，後端的 `DEFAULT_SETTINGS` 是 Python，schema 管不到 |
| 註冊表是普通物件，測試當編譯器：每張是可被 node 載入的純資料檔，需要它的地方從它推導，跨語言對不上的地方由測試把兩邊倒成 JSON 來比 | 輸入框仍要手放，註冊表只驗證、不產生 UI |

我選第二種。我定的：三張註冊表的範圍、一致性檢查要查什麼、精靈必須依序走完四步才能開局、手機版圖表永遠不卸載。AI session 寫的：註冊表的欄位設計、測試、精靈與手機版的實作、文件生成器。

## 做了什麼

### 三張註冊表

[![三個註冊表：ToolRegistry、SettingRegistry、Geom 各是什麼的單一真相、由誰生成、由哪支測試鎖住](assets/posts/col-sim-3-registries-and-wizard/ink-registries.zh.svg)](assets/posts/col-sim-3-registries-and-wizard/ink-registries.zh.svg)

`ToolRegistry`（`tools.js`）：66 支工具、9 組，每支有 id、圖示、中文名、tooltip、群組、手勢、吸附分類、定版狀態、匯出去向。42 種繪圖型別對到後端的 `_KIND`；匯不出去的 7 種要在 `NO_EXPORT` 寫明原因。桌面工具列、手機工具格、tooltip、`docs/DRAWING_TOOLS.md` 全部從它生成。

`SettingRegistry`（`settings.js`）：19 個設定，每個有 key、中文名、hint、範圍、`where`（出現在哪些面板）、`live`（播放中能不能改）、`modes`（哪些練習模式會讀它）、`ids`（各面板的 DOM id）。9 個標 `engine` 的 key 會送到後端。開頭兩個問題的修法，就是把兩個面板各自的 id 對照表改成從它推導：`SETTING_IDS = engineIds('setup')`、`POP_IDS = engineIds('pop')`。

`Geom`（`geometry.js`）：純函式，吃 anchors 加 bars、吐座標與數字，不碰 canvas 也不碰 DOM。同年 8 月底把散在繪製函式裡的判斷收回這裡，過程中發現 `tradeRangeStats` 與 `rrLevels` 兩個函式曾被改壞要補回，這是判斷跟畫圖混在一起的代價。每個函式用 `@tier` 註記標 `pro` 或 `open`，`docs/TIER_MANIFEST.md` 由註記生成，目前 18 個 `pro`、12 個 `open`；`pro` 的內容這裡不寫，清單的意義是要搬時知道搬哪些。

### 三方一致性測試

`tests/settings_test.py` 用 node 把 `settings.js` 倒成 JSON，跟 `index.html` 和後端 `engine.py` 三邊比對，只要某個設定在任何一邊漏了就報錯。九項檢查分三組：

| 比對 | 檢查 |
|:--|:--|
| 註冊表 ↔ `index.html`（四項） | 登記的 DOM id 都存在；`index.html` 每個 `id="set-*"` 都有登記；`where` 列的面板與 id 兩個方向都對得上；群組與形狀合法 |
| 註冊表 ↔ 後端（兩項） | `modes` 只能是後端 `PRACTICE_MODES` 登記的值；標 `engine` 的 key 集合等於 `DEFAULT_SETTINGS` 的欄位集合 |
| 推導與載入（三項） | 兩個面板都蓋住全部 9 個 engine 設定；`app.js` 從註冊表推導兩份 map 而不是又抄一份；`index.html` 先載 `settings.js` 再載 `app.js` |

直接擋住開頭那兩個問題的，是「兩個面板都蓋住全部 9 個 engine 設定」這一項。第二組擋的是另外兩種錯：後端有、註冊表沒有的設定，使用者改不到；註冊表有、後端沒有的，送過去會被忽略。這裡的練習模式是精靈第 1 步選的那幾種，跟講 tick 路徑那篇的三種播放節奏是兩組不同的選項。

`tests/tool_export_test.py` 對工具做同樣的事：`EXPORT_KIND` 跟後端 kind 對得上、`NO_EXPORT` 有理由、同一型別不能兩邊都在、一組超過 14 支就紅（那一組又變成雜物櫃了）。`tests/docs_links_test.py` 擋被引用卻不存在的文件，起因是一份 `PRACTICE_API.md` 從來沒存在過卻被十幾個地方引用。`tests/run_all.py` 另外比對三份生成文件有沒有過期。

### 4 步精靈與手機版

開局流程原本是三個可以隨便跳的分頁。10 月底改成 4 步：選練習模式 → 選資料 → 參數 → 確認。

[![開局精靈第 1 步：三張練習模式卡片](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)

精靈的狀態是一個小物件 `Wizard = {step, reached, mode, source, plistIndex}`，`reached` 記使用者走到過的最遠一步。`wizardValidate(step)` 回 `{ok, why}`，不過就把 `why` 寫進 `#wiz-why`，讓人看到為什麼不能下一步；換模式把 `reached` 重設回 2，因為後面的參數跟模式有關。

[![開局精靈第 3 步：參數列只顯示這個模式會讀的設定](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)

第 3 步是註冊表的直接消費者：每一列掛 `data-skey`，`app.js` 用 `s.modes.includes(mode)` 過濾，這個模式不讀的設定整列拿掉，不只是灰掉；三種模式分別顯示 11、10、2 列。

[![開局精靈第 4 步：總覽表只讀開局面板的輸入](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)

第 4 步的總覽只讀開局面板的輸入（`settingValue(s, true)`），不讀播放彈窗，因為兩個面板可能有不同的值，總覽要講的是「你即將用這些開局」。

手機版同一天做。桌面四塊同時在畫面上；手機一次只顯示一塊，用 `hidden` 切換，圖表那一塊永遠不卸載、其他頁蓋上來。卸載 canvas 會讓容器寬高變 0，`chart.js` 這個自己寫的圖表模組裡的 `Chart.resize()` 跟著把畫布設成 0×0，切回來時縮放、視野全要重算。

[![手機版三個畫面：精靈第 3 步、圖表、工具格](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)

`mobile.css` 的規則全關在 `body.is-mobile` 裡，桌面一行不受影響；工具頁從同一份 `ToolRegistry` 生成；觸控事件翻譯成跟滑鼠同一組 `onDown/onMove/onUp`，互動狀態機不用改。viewport 要寫 `minimum-scale=1`，否則頂欄橫向捲動時整頁會被縮小。

## 驗證到哪裡

- `settings_test.py` 九項、`tool_export_test.py`、`docs_links_test.py` 全綠；「設了卻到不了」這類 bug 在這之後我沒有再遇到。
- `wizard_test.py` 解析 HTML 驗結構七項：四個步驟容器、四顆指示器掛到 `wizardGo(N)`、底列的上一步／下一步、`#start-btn` 只在第 4 步、常駐區（繼續這局／還原存檔）不在任何步驟裡、舊分頁的殘骸已拿掉、每一列的 `data-skey` 真的在 `settings.js` 裡。最後一項擋的是 key 打錯：那一列會永遠不顯示而且不報錯。全部過。

沒驗的：

- 這些測試擋得住清單漏抄，擋不住按下去之後行為錯：精靈的行為（按了下一步會不會動）沒有測試，`app.js` 載不進 node，只驗了結構。
- 手機版只在 Chromium 的 iPhone 模擬上驗過，真機的修正是之後的事。

## 代價與沒做的

- 輸入框還是手放的：`index.html` 的 `<input>` 是手寫的，註冊表只驗證、不產生 UI，這是零相依的代價。
- 滑桿 id 的慣例不一致：設定視窗是 `id + '-r'`、播放彈窗是 `id + 'r'`，歷史遺留，靠慣例不靠登記。
- inline 事件還在：`index.html` 裡 116 個 `on*=` 呼叫 79 個全域函式（12 月的數字），這是 `app.js` 拆不了模組的原因；改成 `data-action` 事件委派排在下一輪，還沒做。
- 生成的文件進了版控：三份生成文件 commit 進 repo 讓人直接讀，代價是每次改註冊表要重跑生成器。
- 幾何還在前端：`Geom` 的 `pro` 函式在瀏覽器裡跑，等於沒有保護；搬出去的工作目前凍結，因為我把公開／付費的拆分整個延後，先把工具做對再決定哪些要藏。

## 系列到這裡

講[快照協定與 (ts, price) 定位](post:col-sim-1-snapshot-protocol)和[tick 路徑的鐵律與三個週期](post:col-sim-2-tick-path-rules)的兩篇是前後端的分工：狀態住在後端，後端決定怎麼下筆。這一篇是前端自己的紀律：清單只留一份，對不上就由測試報錯。
