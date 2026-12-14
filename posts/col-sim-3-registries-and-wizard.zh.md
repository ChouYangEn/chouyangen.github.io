「快速收斂的倍率只有播放中的彈窗改得到，開局時設不了；每點價值只有設定視窗改得到，練習中改不了。」這兩個問題在 2026-10 都被報過，而且都不是功能沒做——是同一份設定在兩個面板各抄了一份清單，有一邊漏了。

這一篇講前端怎麼在零框架的條件下處理這類問題：把工具、設定、幾何判斷各收成一張註冊表當單一真相，由三方一致性測試擋住「設了卻到不了」的設定；以及為什麼 2026-10-29 把開局流程從三個分頁改成 4 步精靈、手機版為什麼一次只顯示一塊。

照例：程式大部分由 Claude Code 的多個 session 寫；哪些是單一真相、哪些測試要有、什麼算做完，是我定的。日期依設計文件與交接文件內的記載。本篇的數字是 2026-12-14 用 node 載入註冊表數出來的，跟 10-29 交接文件的數字（63 支工具）不同是因為之後又加了工具。

## 問題：手抄的清單一定會漂

前端有三種「清單」，每一種都曾經被手抄過不只一份：

- **工具**。66 支繪圖、標註、下單工具。工具列要列、手機版要列、tooltip 要文案、匯出要知道每一種型別對到後端的哪一個 kind。
- **設定**。19 個設定。開局時有一個面板、播放中有一個彈窗，各自一份 DOM id 對照表；後端另有一份 `DEFAULT_SETTINGS`。
- **幾何**。「這條線該畫在哪」——趨勢線延伸到哪、測距的起訖點、三推投射的落點。這些判斷散在 `chart.js` 的繪製函式裡，跟 canvas 操作混在一起。

手抄清單的失敗方式是**安靜的**：少登記一個 id 不會丟例外，那個設定只是永遠不出現；工具列少一支不會報錯，只是找不到。開頭那兩個問題就是這樣來的。

## 限制

- **零相依。** 沒有 schema 函式庫、沒有表單產生器、沒有 build step；註冊表只能是一個普通的 JavaScript 物件。
- **`app.js` 載不進 node。** 它依賴真實 DOM、WebSocket、fetch，所以能在測試裡載入的只有「純資料」的檔案。
- **同一份東西要出現在四個地方。** 桌面工具列、手機工具格、文件、匯出對映；設定要出現在開局面板、播放彈窗、文件、後端。
- **幾何判斷是這個專案的核心資產。** 它們之後要搬出前端；在那之前，至少要知道「哪些是」。

## 一般會怎麼做，我怎麼做

一般的做法是 schema-driven UI：用 JSON Schema 或某個表單函式庫描述設定，UI 由 schema 產生，驗證也由 schema 做。這條路在零相依的前提下走不通，而且它解決的是「產生 UI」，不是「兩邊的清單有沒有對上」——後端的 `DEFAULT_SETTINGS` 是 Python，schema 管不到它。

我的做法是：**註冊表是普通物件，測試當編譯器。** 每張註冊表是一個可以被 node 直接載入的純資料檔；需要它的地方（工具列、精靈、文件）從它推導；跨語言對不上的地方，由一支測試把兩邊倒成 JSON 來比。

[![三個註冊表：ToolRegistry、SettingRegistry、Geom 各是什麼的單一真相、由誰生成、由哪支測試鎖住](assets/posts/col-sim-3-registries-and-wizard/ink-registries.zh.svg)](assets/posts/col-sim-3-registries-and-wizard/ink-registries.zh.svg)

## 三張註冊表

**`ToolRegistry`**（`tools.js`）：66 支工具、9 組，每一支有 id、圖示、中文名、tooltip、群組、手勢、吸附分類（free／flex／required／undefined，只有 flex 可調）、定版狀態、匯出去向。42 種繪圖型別對到後端的 `_KIND`；匯不出去的 7 種要在 `NO_EXPORT` 裡寫明原因，不能默默不管。桌面工具列、手機工具格、tooltip、`docs/DRAWING_TOOLS.md` 全部從它生成。

**`SettingRegistry`**（`settings.js`）：19 個設定，每一個有 key、中文名、hint、範圍、`where`（出現在哪些面板）、`live`（播放中能不能改）、`modes`（哪些練習模式會讀它）、`ids`（各面板的 DOM id）。9 個標 `engine` 的 key 會送到後端。開頭那兩個問題的修法，就是把兩個面板各自的 id 對照表改成從它推導：`SETTING_IDS = engineIds('setup')`、`POP_IDS = engineIds('pop')`，不再手抄。

**`Geom`**（`geometry.js`）：純函式，吃 anchors 加 bars、吐座標與數字，不碰 canvas 也不碰 DOM。2026-08-28 把散在繪製函式裡的判斷收回這裡，過程中發現 `tradeRangeStats` 與 `rrLevels` 兩個函式曾經被改壞、要補回——這就是「判斷跟畫圖混在一起」的代價。每個函式用 `@tier` 註記標 `pro` 或 `open`，`docs/TIER_MANIFEST.md` 由註記生成：目前 18 個 `pro`、12 個 `open`。`pro` 那些是核心資產，這一篇不寫它們的內容；清單存在的意義是「要搬的時候知道要搬哪些」。

## 三方一致性測試

`tests/settings_test.py` 用 node 把 `settings.js` 倒成 JSON，再跟 `index.html` 和後端 `engine.py` 比，九項檢查：

1. 註冊表寫的 DOM id 在 `index.html` 裡真的存在。
2. 反向：`index.html` 裡每個 `id="set-*"` 都有被登記——抓「加了 DOM 卻忘了登記」。
3. `where` 說得到的面板一定有對應的 id，反之亦然。
4. `modes` 只能是後端 `PRACTICE_MODES` 那四個值。
5. 群組與形狀合法。
6. 標 `engine` 的 key 集合等於後端 `DEFAULT_SETTINGS` 的欄位集合——後端有、註冊表沒有＝使用者改不到的設定；反過來＝送過去會被忽略。
7. 兩個面板都蓋住全部 9 個 engine 設定——這一條直接擋開頭那兩個問題。
8. `app.js` 確實從註冊表推導兩份 map，而不是又抄一份。
9. `index.html` 在 `app.js` 之前載入 `settings.js`。

`tests/tool_export_test.py` 做同樣的事：`EXPORT_KIND` 跟後端的 kind 對得上、`NO_EXPORT` 有理由、同一型別不能兩邊都在、一組超過 14 支就紅（那一組又變成雜物櫃了，該拆）。`tests/docs_links_test.py` 擋「幻影文件」——文件裡引用了不存在的檔案路徑；起因是一份 `PRACTICE_API.md` 從來沒存在過，卻被十幾個地方引用。`tests/run_all.py` 另外比對三份生成文件有沒有過期。

這些測試不證明功能正確；它們證明清單對得上。但「設了卻到不了」這一類 bug，在這之後就沒有再出現過。

## 4 步精靈取代分頁

開局流程原本是三個可以隨便跳的分頁。使用者的要求很直接：「next next next 然後才可以 create，確保參數設定正確」。2026-10-29 改成 4 步：① 選練習模式 → ② 選資料 → ③ 參數 → ④ 確認。

[![開局精靈第 1 步：三張練習模式卡片](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)

精靈的狀態是一個小物件 `Wizard = {step, reached, mode, source, plistIndex}`。`wizardValidate(step)` 回 `{ok, why}`，不過就把 `why` 寫進 `#wiz-why` 讓人看到為什麼不能下一步；換模式會把 `reached` 重設回 2，因為後面的參數跟模式有關。

[![開局精靈第 3 步：參數列只顯示這個模式會讀的設定](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)

第 3 步是註冊表的直接消費者：每一列掛 `data-skey`，`app.js` 用 `s.modes.includes(mode)` 過濾——不是灰掉，是整列拿掉。實測三種模式分別顯示 11、10、2 列（靜態全圖只剩週期與根數）。這一條的地基是 `wizard_test.py` 的第 6 項：每一列的 `data-skey` 真的在 `settings.js` 裡，key 打錯會變成整列永遠不顯示而且不報錯。

[![開局精靈第 4 步：總覽表只讀開局面板的輸入](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)

第 4 步的總覽只讀開局面板的輸入（`settingValue(s, true)`），不讀播放彈窗——兩個面板可能有不同的值，總覽要講的是「你即將用這些開局」。

精靈壞掉的樣子也是安靜的：少一個步驟容器就變空白、「下一步」掛不到函式就按了沒反應。`app.js` 載不進 node，所以 `wizard_test.py` 改成解析 HTML 驗結構：四個步驟容器、四顆指示器掛到 `wizardGo(N)`、底列的上一步／下一步、`#start-btn` 只在第 4 步、常駐區（繼續這局／還原存檔）不在任何步驟裡、舊分頁的殘骸（`setupTab`、`#stab-*`）已經拿掉。七項，全部過。

## 手機版：一次一塊，圖永遠不卸載

同一天做的另一件事是手機版。桌面是四塊同時在畫面上；手機一次只顯示一塊，用 `hidden` 切換，圖表那一塊**永遠不卸載**，其他頁是蓋上來——卸載 canvas 會讓容器的寬高變成 0，`Chart.resize()` 跟著把畫布設成 0×0，切回來時縮放、視野全要重算。

[![手機版三個畫面：精靈第 3 步、圖表、工具格](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)

`mobile.css` 的所有規則關在 `body.is-mobile` 裡，桌面一行不受影響；工具頁從同一份 `ToolRegistry` 生成；觸控事件翻譯成跟滑鼠同一組 `onDown/onMove/onUp`，互動狀態機不用改。viewport 要寫 `minimum-scale=1`，否則頂欄橫向捲動時整頁會被縮小。10-29 當天只在 Chromium 的 iPhone 模擬上驗過，真機的修正是之後的事。

## 代價與沒做的

**輸入框還是手放的。** 註冊表知道每個設定在哪個面板、對到哪個 id，但 `index.html` 裡的 `<input>` 還是手寫的——註冊表只驗證、不產生 UI。這是零相依的代價，我接受。

**滑桿 id 的慣例不一致。** 設定視窗的滑桿是 `id + '-r'`、播放彈窗是 `id + 'r'`，是歷史遺留，靠慣例推出來而不是登記。

**83 個 inline 事件還在。** `index.html` 裡 83 個 `on*=` 呼叫 57 個全域函式，這是 `app.js` 拆不了模組的原因；改成 `data-action` 事件委派排在下一輪（M4），還沒做。

**生成的文件進了版控。** `DRAWING_TOOLS.md`、`SETTINGS.md`、`TIER_MANIFEST.md` 都是生成的，但 commit 進 repo 讓人直接讀；代價是每次改註冊表要重跑生成器，`run_all.py` 比對過期只是補救。

**幾何還在前端。** 第一篇提過：`Geom` 的 `pro` 函式還在瀏覽器裡跑，等於沒有保護。搬出去的工作 2026-09-09 起凍結，因為我決定把公開／付費的拆分整個延後——先把工具做對，再決定哪些要藏。

這個系列三篇講的都是同一件事：前端是畫筆，後端是下筆的人；而畫筆自己的清單，也要有人守。上一篇是 [tick 路徑的鐵律與三個週期](post:col-sim-2-tick-path-rules)，第一篇是 [快照協定與 (ts, price) 定位](post:col-sim-1-snapshot-protocol)。
