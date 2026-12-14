# 履歷連結核對（2026-12-14，Opus 5.5 subagent，在 origin/main 副本上以訪客身分用 Playwright 逐條開）

## 結論
1. 所有專欄連結訪客都看到空的專欄頁：86 篇只有 5 篇 `reviewed: true`，且那 5 篇都不在任何系列；系列至少要一集公開才顯示（`core/columns.js` isPublicSeries）。未審的單篇 `post.html?id=…` 訪客看到「沒有這篇文章」。
2. 兩條連結本身錯：`column.html#ai-engineering-method`、`column.html#legacy-modernization`——這兩個系列 `place: writing`，不在專欄頁；開發者模式也不會展開。正確格式 `writing.html?sort=series#series-<id>`，但 writing 頁的錨點載入後不會自動捲動（網站小 bug），不建議用。

## 舊 → 新對照（右欄要等那篇勾 reviewed 並推上 main 才有內容）
| 舊 | 建議 | 備選 |
|---|---|---|
| column.html#research-data-platform | 保留（審過一集後會展開） | post.html?id=ef502d1 |
| column.html#ai-engineering-method ❌ | post.html?id=c73e351 | post.html?id=4861eb6（驗收不是跑綠）；writing.html?sort=series |
| column.html#legacy-modernization ❌ | post.html?id=f61c075 | post.html?id=e07bcce |
| column.html#aca | 保留 | post.html?id=deb21d0 |
| column.html#entity-resolution | 保留 | post.html?id=09278f6 |
| column.html#infinity-treeview | 保留 | post.html?id=e2434d1 |
| column.html#quant-validation | 保留 | post.html?id=31e6d32 |
| column.html（附件「專欄目錄」） | 審過前先拿掉 | writing.html |
| post.html?id=how-i-direct-coding-agents | post.html?id=c73e351（同篇，標準 hash） | — |
| post.html?id=lab-server-rebuild | post.html?id=a35d983（同篇） | column.html#servers-and-services（審過後） |
| /、gallery.html、project.html?id=synox、project.html?id=shunda | 不變（現在就有效） | — |

## 最少要審的 8 篇（每系列第一集）
ef502d1 col-dp-1-workflow｜c73e351 how-i-direct-coding-agents｜f61c075 col-lm-1-inventory｜deb21d0 col-aca-1-why｜d605ae2 col-er-1-rules｜e2434d1 col-itv-1-design｜31e6d32 col-qv-1-ladder｜a35d983 lab-server-rebuild。
建議一起審：c2fb57d、703592d、94d657b、3af22a6（dp）；4861eb6、450dd6c、d046807（aem）；e07bcce、fbba5d0（lm）；59e037c、341b193（aca）；09278f6、53a1b7c、cb7d36b（er）；cdb9fba（itv）；75be181（qv）。

## 要作者決定
1. 審哪幾篇、是否先審再投。
2. ai-engineering-method、legacy-modernization 要不要搬回專欄頁（columns.json 拿掉 `place: writing`）；搬回去現有兩條連結就正確。
3. 104 新增專案 ③「Claude Code 任務編排平台」連到的是「我怎麼指揮 coding agent」（講方法）、④「自架服務控制平面」連到伺服器重架那篇；網站沒有這兩個主題的專文。接受暫連、補文章或改連作品頁。
4. 104 專長卡 1「後端與系統架構」文字講研究資料平台，連結卻是 #aca。
5. GitHub 帳號 ChouYangEn 無法在容器內驗證（換稿單已列待決）。

截圖與腳本在 scratchpad `linkcheck-shots/`、`linkcheck-tools/`（可能被清）。
