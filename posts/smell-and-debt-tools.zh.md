[先垂直，再水平](post:vertical-then-horizontal)和[刻意留下的技術債](post:tech-debt-deliberate)那二篇說：同樣的事重複兩三次、穩定的模式或壞味道出現了，才重構。可是我沒回答一個問題：壞味道要怎麼「看到」？或者怎樣的「技術債」已經不是「謹慎的範疇」了？自己寫的程式，久了會習慣它的樣子；基於錯誤的地基，錯誤的耦合關係也會越來越多；重複散在不同資料夾，也不一定記得。

有不少工具號稱能幫忙找壞味道、量技術債。我沒有長期用哪一套的經驗，所以這篇不推薦工具，而是拿這個網站自己的 repo 當材料，跑四種訊號，記下工具說了什麼、我讀完程式之後同不同意。

## 範圍

這個 repo 是純 HTML、CSS、JS 的靜態網站，沒有建置步驟，JS 用 ESM，測試用 Node 內建的 test runner。追蹤中的 `.js`／`.mjs` 有 85 個、約一萬九千行，另外還有各頁的 HTML 和幾個單檔小遊戲。

我排除了 `posts/`（文章正文）和 `assets/`（圖片、SVG），它們不是程式。工具都裝在 repo 外面的暫存資料夾，repo 裡沒有多任何設定檔。用到的版本：jscpd 5.4.3、ESLint 10.16.0、madge 8.0.0，另外拿 lizard 1.26.1 對照複雜度，git 2.43。

## 訊號一：重複（jscpd）

jscpd 掃了 122 個檔案（JS 85、HTML 29、CSS 8），找到 100 段重複。整體重複行數 1.99%，JS 只有 0.72%，HTML 3.20%，CSS 是 0。

數字本身說不出什麼，要一段一段看：

- **最多的是各頁 HTML 開頭**。`column.html`、`post.html`、`writing.html` 這些頁的 `<head>` 幾乎一樣：meta、favicon、一串 modulepreload。這是沒有建置步驟的代價，每一頁都要能單獨被打開。要消掉它就得加模板或建置流程，換來的麻煩比省下的多。我算它是誤報。
- **小遊戲之間抄了同一套 WebGL 小引擎**。矩陣（`perspective`、`lookAt`）、編譯 shader、建模型的 `Geo` 類別，在 castle-clash、egg-kitchen、sprout-crew、tiny-drive 等幾個遊戲裡各有一份。比較 `games/sprout-crew/src/gfx.js` 和 `games/tiny-drive/engine.js` 的 `Geo`，兩份已經開始分岔：一份的 `quad()` 會 `return this`，另一份不會。這是真的重複，而且已經出現「改了一份、忘了另一份」的徵兆。
- **`layout/` 每頁收尾的四行**。jscpd 只抓到 `post.js`、`project.js`、`topic.js` 三份幾乎一樣的 `paint()`，還有 `log.js` 和 `writing.js` 一對。我順手 grep 了收尾那四行（移掉舊頁尾、接上新頁尾、套主題、跑進場動畫），19 個 layout 檔裡有 13 個都有。工具因為門檻（預設最少 50 個 token）只報了一部分，實際上比它說的多。
- `apps/shunda/index.html` 自己跟自己重複的那段，是深色主題的 CSS 變數同時寫給系統設定和手動切換兩種情況，該這樣寫，誤報。

## 訊號二：複雜度與函式長度（ESLint）

我沒有幫 repo 加 ESLint 設定，只在命令列開三條規則：`complexity` 超過 15、函式超過 80 行（不算空行和註解）、巢狀超過 4 層。結果：複雜度 91 筆、函式太長 19 筆、巢狀太深 48 筆。複雜度那 91 筆裡，49 筆在小遊戲。

排最前面的是 `games/tiny-drive/game.js` 的 `render`（複雜度 140、189 行）和 `stepEnemies`（125）。遊戲以外最高的是 `tools/content.mjs` 的三個驗證函式，`validate`、`validateAbout`、`validatePosts`，都在 60 上下。lizard 對同一批函式算出來幾乎一樣，所以不是 ESLint 的怪癖。

讀了程式之後，兩邊我的看法不同。`render` 是一格畫面要畫的所有東西，用註解分成天空、地塊、車、物件、雲幾段，長但順著讀得懂。驗證函式則是一長串 `bad(條件, 訊息)`，每一行檢查一個欄位，條件裡的 `&&`、`??`、`?.` 每一個都會被算進複雜度。它的分數像一團糾結的邏輯，讀起來卻是一張檢查清單。分數高，不等於難改。

## 訊號三：常改的地方（git 歷史）

這個不用裝東西，數每個檔案出現在幾個 commit 裡就好。排最前面的是 `core/README.md`（41 次）、`HumanTestList.md`、`data/` 底下幾個 JSON，都是文件和資料，常改是正常的。程式檔裡最常改的是 `tools/content.mjs`（24 次）。

再數「哪兩個檔案常在同一個 commit 裡一起改」：`tools/content.mjs` 和 `tests/content.test.mjs` 一起改了 14 次，和 `data/site.json` 也是 14 次。這是好的耦合：加一個資料欄位，就同時改驗證和測試。`layout/gallery.js` 和 `layout/project.js` 一起改 9 次，比較值得留意，可能有共用的東西還沒抽出來，這我還沒細看。

這個訊號有兩個限制，都是這次實際碰到的。第一，這個 repo 公開的歷史是從一次匯入開始的，第一個 commit 就帶了 203 個檔案，所以只反映最近這段時間。第二，已經刪掉的 `lab/f-atlas/` 還排在前面，數歷史會連死掉的檔案一起數。

## 訊號四：依賴方向（madge）

madge 處理了 61 個檔案，沒有循環依賴。依賴方向也乾淨：`layout/` 指向 `core/` 29 條、`tools/` 指向 `core/` 11 條，`core/` 沒有反過來依賴誰。這一項工具什麼都沒找到，這也是一個結果。

它報的 18 個「孤兒」檔案，其實是各頁的進入點，由 HTML 的 `<script>` 載入，madge 只看 JS 的 import，看不到。另外它跳過了 4 個檔案，因為 `tools/studio/app.js` 用 `/core/site.js` 這種從網站根目錄算的路徑 import，它解析不了。工具的盲點要自己知道。

## 把訊號疊起來

單看一種訊號，誤報很多。疊在一起比較有用：又複雜、又常改的地方，才是每次改都在付利息的地方。這個想法我是從 Adam Tornhill 談「熱點」的書和文章看來的，我只用最陽春的版本：複雜度排行和修改次數排行各拉前二十名，取交集，交集裡的才值得先打開來讀。

只看其中一張排行去重構，很容易先動到最不需要動的地方：最複雜的函式可能半年沒人碰，它的債目前不收利息；最常改的檔案分數很高，讀起來卻可能只是一張長清單。

## 工具會把你帶到哪些地方

前面跑的都是這個網站自己的 repo，但說實話，拿一個小型個人網站當示範，看到的東西太溫和，不太有代表性。工具真正值錢的地方，是把你帶到下面這幾種常見、而且放著不管一定會變貴的壞味道前面。我把它們跟「哪個訊號會先亮」對起來：

- **過長的函式、什麼都做的函式。**一個函式裡同時讀設定、查資料、算邏輯、組畫面、寫 log。複雜度和長度會一起亮。問題不在行數，在於每次改其中一件事，都要把其他四件讀懂才敢動。
- **複製貼上後慢慢分岔的邏輯。**同一段計算抄到三個地方，其中一份修了 bug、另外兩份沒有。重複偵測會抓到，但它分不出「刻意的重複」和「已經開始分岔的重複」，後者才是地雷。
- **隱藏的全域狀態。**模組層級的可變變數、到處都能拿到的 Singleton、偷偷改參數內容的函式。工具很少直接報這個，通常是測試難寫、執行順序一換就壞，你才發現。
- **過度耦合、依賴方向亂掉。**底層模組 import 上層的東西、兩個模組互相 import、改一個檔案總要連帶改另外三個。依賴圖會畫出循環，git 的「一起改」排行會把總是綁在一起的檔案揪出來。
- **散彈式修改（shotgun surgery）。**加一個欄位要改七個檔案：model、驗證、序列化、畫面、測試、文件、設定。它跟上一條是一體兩面，git 歷史最容易看出來。
- **魔術數字和用字串當型別。**`if status == 3`、`if kind == "vip2"`，到處散落、沒有一個地方定義。lint 規則抓得到一部分，剩下的要靠讀。
- **吞掉的錯誤。**空的 `catch`、`except: pass`、失敗了回 `None` 讓呼叫端自己猜。工具抓得到語法上的空 catch，抓不到「回了一個看起來正常的預設值」。

這份清單不完整，也不是要你一次全清掉。它是一張「工具亮燈之後，你大概會看到什麼」的對照表。

## 全包式平台

另外有一類平台把這些合在一起，直接報一個「技術債」數字。以 SonarQube 為例，依它的文件，每條規則有一個估計的修復時間（以分鐘計），全部加總就是技術債，換算成天的時候一天算 8 小時；再拿技術債跟估計的開發成本相比，給一個 A 到 E 的可維護性評等。這類平台我沒有實際跑過，上面只是照文件整理的概念，評等的門檻也可能隨版本改過。

我會保留一點懷疑：把每個問題換成分鐘再加總，看起來很精確，但這次就看到了，同樣複雜度 60 的函式，一個是清單、一個可能是真的糾結，修起來的成本差很多。

## 工具跟「先垂直、再水平」怎麼接

我現在的理解是：工具告訴我**該往哪裡看**，人決定**現在值不值得付**。

上一篇的判斷是「重複兩三次、模式穩定了，才抽」。工具剛好補上前半段，幫我發現重複和壞味道，包括自己寫久了已經看不見的那些。後半段要回答的問題，工具答不了：這段程式之後還會常改嗎？抽出來之後，呼叫端會不會反而更難懂？現在付，還是等下一次真的要改它的時候順便付？

所以我會把工具的結果當成一張待看清單，不當成待辦清單。標記為「先留著」的債，寫下觸發條件，例如「第三個地方也要用這段計算時，就抽成共用函式」，比把分數壓到門檻以下更有用。

但「先留著」有一個前提：它真的是被看過、被選擇、有寫下來的。上面那張清單裡的東西，如果只是因為沒人想碰而一直留著，那不叫刻意的技術債，那叫還沒爆的屎山。這條線要怎麼畫，我打算另外開一個系列，從反方向一個一個寫：[屎山地圖](post:col-scrap-1-reverse)。

## 自己跑一次

工具裝在 repo 外面，不要讓報告和設定檔跑進 repo：

```sh
mkdir -p ~/scratch/tools && cd ~/scratch/tools
npm init -y && npm i jscpd eslint madge
T=~/scratch/tools/node_modules/.bin
cd 你的 repo
```

重複：

```sh
$T/jscpd -f javascript,css,markup -i "**/node_modules/**,posts/**,assets/**" \
  -r console,json -o ~/scratch/out/jscpd .
```

複雜度與長度（不加設定檔，直接在命令列開規則）：

```sh
$T/eslint --no-config-lookup \
  --rule '{"complexity":["warn",15],"max-lines-per-function":["warn",{"max":80,"skipBlankLines":true,"skipComments":true}],"max-depth":["warn",4]}' \
  core layout tools games playground tests
```

常改的檔案，和常一起改的檔案：

```sh
git log --no-merges --format= --name-only | grep -v '^$' | sort | uniq -c | sort -rn | head -20

git log --no-merges --format='--%h' --name-only | awk '
  /^--/ { for (i in f) for (j in f) if (i < j) c[i " & " j]++; delete f; next }
  NF    { f[$0] = 1 }
  END   { for (i in f) for (j in f) if (i < j) c[i " & " j]++; for (k in c) print c[k], k }' \
  | sort -rn | head -15
```

依賴循環與孤兒：

```sh
$T/madge --circular --extensions js,mjs core layout tools games playground
$T/madge --orphans --extensions js,mjs core layout games
```

跑完之後，最花時間、也最有價值的一步，是打開被點名的程式，一段一段讀，決定它是壞味道、誤報，還是一筆可以先留著的債。
