# 寫一篇專欄／文章（作者流程）

完整規格在 `core/README.md` 的「文章」「研究專欄」「專欄」三節；這一頁只放照著做的步驟。範例：系列 `ai-harness`（`col-ai-1-sdk` … `col-ai-5-system`）、單篇文章 `tradeoff-not-perfection`（不屬於系列）。`local-llm-behind-a-tunnel` 現在是系列 `servers-and-services` 的第 2 集，不是單篇。

## 三個概念

| 名稱 | 是什麼 | 資料 |
| --- | --- | --- |
| 文章 | 寫作頁上的一篇；`kind` 是 `article`（原創）、`tutorial`（教學）、`note`（精選筆記，要 `source`）、`research`（研究，可寫 `adr`） | `data/posts.json` ＋ `posts/<id>.<zh\|en>.md` |
| 研究 | `kind: "research"`：寫到決策紀錄的深度；只在專欄頁的系列裡出現（不在寫作頁）、有 `adr` 就在正文前畫 ADR 卡 | 同上，加 `adr` |
| 專欄系列 | 一組照順序讀的文章（通常是研究，也可以是任何 `kind`）；專欄頁 `column.html` 先列全部系列的卡片、點一張才展開單集，文章頁多一條「第 N 篇」系列列。專欄＝某個專案的詳細解說；教學、反思類的系列寫 `place: "writing"`，單集改在寫作頁以系列呈現、不在專欄頁 | `data/columns.json` ＋ 每一集文章的 `series` |

`series` 只用在專欄；主題頁的「學習路線」是另一件事，寫在 `data/site.json` 的 `topics[].path`。

研究（`kind: "research"`）要排進系列才會出現在網站上：寫作頁不列研究、也不列專欄系列的單集（`core/posts.js` 的 `isWritingPost`），所以一篇沒有 `series` 的研究哪一頁都不會顯示。

## 加一集到現有系列

1. 定代號 `<id>`（小寫英文、數字、`-`；系列單集慣例 `col-<系列縮寫>-<n>-<主題>`），寫正文 `posts/<id>.zh.md`、`posts/<id>.en.md`。
   - 不寫檔頭（標題、日期在 posts.json），從內文直接開始，段落用 `##`。
   - 研究建議段落：問題、比較過的選項、決定與理由、後果／代價、還沒驗證的。數字帶出處，沒量過的寫明是推測；不寫沒做過的事。
   - 連到另一篇用 `[文字](post:<id>)`；圖片放 `assets/posts/<id>/`。
   - 系列共用的圖（UML、流程圖）放 `assets/columns/<系列 id>/*.svg`，用 `[![替代文字](路徑)](路徑)` 嵌入（點了開原圖）；SVG 深色線條、透明背景、要有 `<title>`，暗色主題會自動反相。範例：`dp-atlas`。替代文字裡不要放 `[` `]`。
2. 在 `data/posts.json` 的 `posts` 加一筆（位置不影響顯示；已發表的照日期新到舊排）：

   ```jsonc
   { "id": "<id>", "kind": "research", "status": "published",
     "reviewed": true,                 // 三態：true＝已審（公開）；"final"＝待終審（初審過、等最後確認，訪客仍看不到）；沒寫＝未審（見下面「審核」）
     "title":   { "zh": "…", "en": "…" },
     "summary": { "zh": "一句", "en": "One line" },
     "date": "YYYY-MM-DD", "updated": null,
     "topics": ["ai"],                 // data/site.json 的 topics[].id
     "tags": ["…"],
     "langs": ["zh", "en"],            // 有哪幾個正文檔
     "refs": { "projects": ["<作品 slug>"], "posts": ["<上一集 id>"] },
     "series": { "id": "<系列 id>" },                 // order 可省略：集數＝在 columns.json 那個系列 episodes 的位置（從 1 算）；有寫就要等於那個位置
     "adr": { "context": {…}, "options": [{ "name": {…}, "tradeoff": {…} }, …], "decision": {…},
              "consequences": {…}, "evidence": [{ "label": {…}, "url": "https://…" }] } }   // 選填，有寫就整張中英都填、options 至少兩個
   ```

3. 在 `data/columns.json` 那個系列的 `episodes` 尾端加 `"<id>"`。插在中間只要改 `episodes` 的位置；後面每一集如果有寫 `series.order` 就要一起改，或乾脆把 `order` 拿掉（寫錯 `check-site` 會擋）。
4. 還沒寫好的集數可以先放：`"status": "planned"`、`"date": null`、`"langs": []`、不寫正文檔；專欄頁會淡色、不能點。寫好再改成 `published`、填 `date`、`langs`。

## 開一個新系列

在 `data/columns.json` 的 `series` 加：

```jsonc
{ "id": "<系列 id>",                       // 也是錨點 column.html#<系列 id>
  "title": { "zh": "…", "en": "…" },
  "dek":   { "zh": "…", "en": "…" },       // 副標，可 null
  "intro": { "zh": "…", "en": "…" },       // 一段介紹，可 null
  "status": "ongoing",                     // ongoing | done
  "place": "column",                       // 選填：column（預設）放專欄頁；writing＝教學、反思類，單集在寫作頁以系列呈現
  "reviewed": true,                        // 選填：系列只有寫 false 才是「還沒審」（整個系列訪客看不到）；不寫就是已審——跟文章相反
  "standIn": "aca",                        // 選填：這個系列還在審核中時，訪客點到它的連結（?open= 或 #錨點）改看這個已公開的系列，頁首加一句「還在整理中」；系列公開後自動失效
  "episodes": ["<id1>", "<id2>"] }
```

然後每一集照上面寫 `series: { id }`（`order` 可省略）。至少要有一集在 posts.json（可以是 planned）系列才會顯示。

## 單篇（不屬於系列）

照「加一集」的 1–2 步，不寫 `series`、不動 `columns.json`。`kind` 照內容選；`note` 另外要 `source` 與「我的看法」段落（規則見 `core/README.md`「精選筆記」）。

## 審核：一般訪客什麼時候看得到

- **文章有三種審核狀態**（2026-12-17 起；`core/posts.js` 的 `reviewState`）：

  | `posts.json` 的 `reviewed` | 狀態 | 意思 | 一般訪客 | 開發者模式（`?dev=1`） |
  |---|---|---|---|---|
  | 沒寫（或 `false`） | **未審** | 還沒看過，可能是 AI 的初稿 | 看不到 | 看得到，標灰色「未審」 |
  | `"final"` | **待終審** | 站長初審過，還在做最後確認（例如交給 AI 再檢查一次） | **看不到** | 看得到，標強調色框的「待終審」；文章頁頂端的提醒也寫「待終審」 |
  | `true` | **已審** | 確認完成 | 看得到 | 看得到，不加標記 |

  公開規則沒變：`isPublicPost` 只放行 `reviewed === true` 而且不是 `sample` 的文章，所以「待終審」對訪客來說跟「未審」完全一樣（寫作頁、專欄頁、主題頁、首頁的數字都不算它；點到連結看到的是「還在審稿中」）。中間態只是讓你**把「審過一輪、還差最後一步」的文章抓得出來**：`grep -n '"reviewed": "final"' data/posts.json`，或在開發者模式的文章卡上找「待終審」徽章；左下角開發者標籤的「待審 N 篇」後面也會寫其中幾篇待終審。研究、專欄單集也一樣。
- **新增的文章預設是未審**：沒寫 `reviewed`，一般訪客就看不到，只有開發者模式看得到（任何頁網址加 `?dev=1`，離開加 `?dev=0`）。
- **怎麼切換狀態**：兩種做法擇一。(1) 開 studio（`studio.cmd` 或 `node tools/studio.mjs`）的「文章審核」分頁：每篇文章一組三選一「未審／待終審／已審」，點一下就馬上寫進 `data/posts.json`（只改這一個欄位，不用按存檔；三個方向都能切，例如已審可以直接退回待終審，不會掉成未審）；先按「在網站上看」用開發者模式讀過再切。(2) 手改 `data/posts.json`：已審 `"reviewed": true`、待終審 `"reviewed": "final"`（慣例放在 `status` 後面）、未審就拿掉欄位。改完一樣要 `git commit`、`git push`。
- **把待終審的抓出來**：studio 審核分頁上方的篩選（全部／還沒公開／未審／待終審／已審）選「待終審」，按「複製這份清單」；或用命令列 `node tools/inventory.mjs --list final`。每行一篇、Tab 隔開：hash、代號、標題、正文檔路徑（有中英文就用逗號隔開），可以整批丟給 AI 做最後檢查。`--list` 也收 `unreviewed`（未審）、`reviewed`（已審）、`all`；規劃中沒有正文的不列。
- **系列相反**：`data/columns.json` 的系列沒寫 `reviewed` 就是已審；只有寫 `reviewed: false` 才會把整個系列藏起來。另外，系列裡一集公開的都沒有，訪客也看不到那個系列。
- **跟 `ReviewList.md` 的關係**：`ReviewList.md` 是給人看的紀錄（每篇的 hash、審過的日期），**網站不讀它**；程式只看 `posts.json` 的 `reviewed`。新增文章時在 `ReviewList.md` 補一行（未勾 `- [ ]`），初審完標 `- [~]`（＝`posts.json` 寫 `"reviewed": "final"`），終審完打勾 `- [x]`（＝`reviewed: true`），兩邊一起改（想一次產生就跑 `node tools/inventory.mjs --review-list`，三種記號會照 `posts.json` 印）。`node tools/check-site.mjs` 會擋文章 `reviewed` 寫成這三種以外的值（例如 `"yes"`、`"Final"`），但不比對 `ReviewList.md`。

## 檢查與發布

```sh
node tools/check-site.mjs            # 要印 ok:；會擋：缺欄位、正文檔不在或有檔頭、series 與 episodes 對不上、寫了 order 但跟 episodes 對不上、ADR 不完整、系列的 place／reviewed 值不對、文章的 reviewed 不是 true／"final"／false、根目錄頁面與 tools/pages/ 樣板不一致
node --test "tests/*.test.mjs"       # 全過；studio.test 偶爾不穩，只有它壞就重跑一次
node tools/serve.mjs 0               # 本機預覽：看 writing.html、column.html、post.html?id=<id>（中英都切），看完關掉
```

中英兩份正文的段落要對得上；英文暫缺時 `title.en` / `summary.en` 可以是 `null`、`langs` 只寫 `["zh"]`（研究的 `adr` 例外，一律中英都填）。

## 文章 hash

每篇文章在 `data/posts.json` 有固定的 `hash`（7 碼小寫 16 進位，`sha1(id)` 前 7 碼），顯示在文章頁的資訊列（`#abc1234`）。要改哪一篇直接講 hash；新增文章時用 `node -e "console.log(require('crypto').createHash('sha1').update('<id>').digest('hex').slice(0,7))"` 算出來填進去。固定後不改，即使 id 改名。

文章網址用 hash：`post.html?id=428221c`；舊的 `?id=<代號>` 仍然有效。`posts.json` 就是對照表（hash ↔ 代號 ↔ 標題），正文裡寫 `[文字](post:<代號 或 hash>)` 都行。
