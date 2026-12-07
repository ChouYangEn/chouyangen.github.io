我現在的工作方式是：一個主 session，加上好幾個子 agent 和雲端 session 同時做事，每一個都在自己的分支或 git worktree 上。[一個 worktree 一個 agent](post:one-worktree-per-agent) 講的是為什麼要隔離；這篇講實際怎麼組、分支圖長什麼樣、要怎麼管。

證據就是這個網站自己的 git 歷史。架構、派工單、驗收和合不合併由我決定；程式和文章大多是 AI agent 照派工單做出來的。我其他專案的歷史也是同一個形狀，不過這篇只用這個 repo 的數字。

## 怎麼組起來：三層

- **我**：決定做什麼、拆成幾件、哪幾件可以同時做，最後看驗收結果決定合不合。
- **主 session**：把我的決定寫成派工單，開子 agent、收回報、跑檢查，我點頭之後由它合併。它自己也有一條分支，例如 `claude/friendly-ride-y22lwx`。
- **執行者**，分兩種：
  - 主 session 開的**子 agent**：每個一個 git worktree、一條 `feat/<月日>-<主題>` 分支，例如 `feat/1207-tradeoff`。
  - 另外開的**雲端 session**：各自 clone 一份 repo，在 `claude/<session 名稱>` 上做；同一場 session 再接新的工作就加後綴，例如 `claude/magical-mendel-cj2uyj-scores`。

規矩只有一條：一個執行者一條分支，只 commit、只推自己的分支，不合併 main。

## 數字

數到 main 的 `158e05f` 為止，時間都是台北時間。

| 項目 | 數字 |
|:--|:--|
| 期間 | 2026-12-02 17:33 第一個 commit，到 12-08 01:14 |
| commit 總數 | 318，其中合併 commit 92 個 |
| 合併的種類 | 84 次是把分支合進來；8 次是把 main 併進別的線 |
| 合併訊息裡出現的分支名稱 | 79 個：`feat/` 59、`claude/` 11、`fix/` 4、`chore/` 3、`docs/` 2 |
| main 的第一父線 | 92 個 commit，78 個是合併。直接 commit 只有 14 個：還沒開始用分支前的 5 個、自動更新活動資料的 3 個、清單和註解的小修 6 個 |
| 最忙的一天（12-07） | 179 個 commit、50 次合併 |
| 一小時內最多的分支合併 | 9 次（12-04 00:00–01:00，四個設計稿分支 5 分鐘內全部合進來） |
| 每次分支合併帶進的 commit | 中位數 2 個；84 次裡 35 次只有 1 個；最多 10 個 |
| 要手動解衝突的合併 | 92 次裡 13 次。其中 8 次碰到 `data/*.json`，4 次碰到共用的測試清單 `HumanTestList.md` |

「要手動解衝突」是用 `git show --remerge-diff` 算的：git 自己重新合一次，結果跟實際的合併 commit 不一樣，就算一次。

## 一個晚上的分支圖

下面是 12-07 22:10 到 12-08 01:14 的真實 commit，橫軸是 commit 時間。

[![一個晚上的分支圖：上方是雲端 session 的四條短分支，各一個 commit 就合進 main；兩條功能分支在 23:32、23:33 合進 main；主 session 的分支在 22:57 先把 main 併回，三個子 agent 從同一個 commit 5d7f71e 分出、各一個 commit，23:32、23:51、00:09 合回主 session 的分支；01:14 主 session 再併一次 main，然後合進 main](assets/posts/parallel-agents-git-history/ink-branch-graph.zh.svg)](assets/posts/parallel-agents-git-history/ink-branch-graph.zh.svg)

這張圖可以這樣讀：

- **main 只收合併。**這段時間 main 上有 7 個 commit，全部是合併。
- **23:00 到 24:00 之間有 7 次分支合併**：雲端 session 的 `-scores`、`-rating`、`-zoo4`，兩條專欄分支合進 main；子 agent 的 `feat/1207-tradeoff`、`feat/1207-dp-practice` 合進主 session 的分支。
- **三個子 agent 從同一個 commit 出發。**`5d7f71e` 是主 session 剛把 main 併回之後的那一個。三個子 agent 各做一份不同的內容（一篇文章、兩個專欄系列），各交一個 commit，依序合回來。
- **虛線是把 main 併回。**主 session 合進 main 之前先併一次 main（01:14 的 `43b0a34`），所以最後那個合進 main 的 `158e05f` 沒有任何衝突。

同一段在 `git log --graph --oneline` 裡長這樣（三個子 agent 那一段，太長的訊息截掉了）：

```text
*   56a3ea3 Merge branch 'feat/1207-dp-atlas' into claude/friendly-r…
|\
| * f5d248f Add the design-pattern atlas column so a pattern can be…
* |   9133d69 Merge branch 'feat/1207-dp-practice' into claude/frie…
|\ \
| * | 3a3ac03 Explain why design patterns matter instead of re-teaching them
| |/
* |   752338d Merge branch 'feat/1207-tradeoff' into claude/friendl…
|\ \
| |/
|/|
| * 1fe747c Add a Writing essay on trade-offs over perfect architecture
|/
* 5d7f71e Unlink the foundation-SDK log entry from the LLM SDK episode…
```

## 怎麼管

下面每一條都附它在歷史裡的樣子。

### 1. 分支名稱要看得出是誰、做什麼

子 agent 用 `feat/<月日>-<主題>`，雲端 session 用平台給的 `claude/<session 名稱>`，再加後綴分出不同工作。修 bug 用 `fix/`、雜事用 `chore/`、文件用 `docs/`。翻歷史的時候，光看合併訊息就知道哪一塊是哪個執行者做的。

### 2. 從同一個、最新的基底開

三個子 agent 都從 `5d7f71e` 開分支。雲端 session 的分支也是一樣：`-scores`、`-rating`、`-zoo4` 的那個 commit，父節點都是當下 main 的最新一個。基底舊了，衝突就留到合併時才爆。

### 3. 小分支、小 commit

84 次分支合併裡，35 次只帶進 1 個 commit，中位數是 2 個。分支小，審得完，要撤也撤得乾淨。commit 訊息寫為什麼，不只寫改了什麼，例如 `Unlink the foundation-SDK log entry from the LLM SDK episode; they are different projects`。

### 4. 一律 `--no-ff`

雲端 session 的分支常常就是在 main 最新的 commit 上多一個 commit，本來可以快轉，我還是留合併 commit。所以 main 的第一父線幾乎全是合併：92 個裡 78 個。每個執行者的工作在歷史裡是一整塊，要撤就 `git revert -m 1` 撤一整塊。

### 5. 合併前先把 main 併回來

這個 repo 裡有 7 次是先把 main 併進功能分支，衝突在分支上解，也在分支上驗證，然後才合進 main。這 7 次裡有 6 次在這一步就解了衝突。這 7 次分屬 6 條分支；它們後來被合併時，5 次完全乾淨，剩下 1 次只在共用的測試清單上多補了一筆。衝突沒有消失，只是移到一個測試還能跑、壞了不影響別人的地方。

### 6. 資料檔的衝突：取聯集，再交給格式器

最常衝突的是登記用的資料檔，例如文章清單 `data/posts.json`、專欄清單 `data/columns.json`。兩個子 agent 各加自己的內容，兩邊都在清單同一個位置後面加了新的項目，git 就分不出先後。`56a3ea3` 就是這樣：`feat/1207-dp-practice` 和 `feat/1207-dp-atlas` 各在兩個檔案裡加了自己的系列。

解法固定：兩邊都留（取聯集），不要挑一邊；再用 repo 自己的格式器重寫一次（這裡是 `tools/content.mjs` 的 `format()`）；最後跑 `node tools/check-site.mjs`。歷史裡也有專門把資料檔排回格式器版面的 commit，例如 `Write posts.json in the repo formatter's layout`、`columns.json: canonical formatting for the new series`。大家的格式一樣，下一次衝突的 diff 才會小。

### 7. 只有一個地方合併到 main

12-07 21:52 同一分鐘，兩條線各自往 main 合併：一邊合了 `feat/works-real-shots`，另一邊合了主 session 的分支。三分鐘後多了一個 `695f8f7 Merge origin/main` 把兩份 main 對起來，還得在三個檔案上手動解衝突。

所以規則是：子 agent 和雲端 session 只推自己的分支；合併到 main 只在一個地方做，也就是主 session（或我自己），而且要等我看過驗收結果。git 看不出是誰合併的，因為 commit 用的都是同一個 noreply 身分，所以這條要靠派工單寫死，不能只靠習慣。

### 8. 不讓兩個 agent 改同一個檔

拆工作時照檔案的範圍拆：三個子 agent 各寫自己的文章檔、自己的圖檔資料夾，彼此不重疊。真的避不開的只有登記用的清單（第 6 條），那種衝突形狀固定，取聯集就好。派工單裡也會寫「共用檔案只做加在既有行之間的修改，方便和其他分支合併」。如果兩件工作一定要改同一個程式檔，就排成先後，不要同時做。

### 9. 每個執行者一份自給自足的派工單

子 agent 和雲端 session 看不到我和主 session 的對話。這個 repo 的 [`docs/handoff/`](https://github.com/ChouYangEn/chouyangen.github.io/tree/main/docs/handoff) 留著 8 份派工單，段落都一樣：狀態與基底分支、前情提要、任務（含不要做的事）、從空白 clone 開始的安裝步驟、驗證清單、要交回什麼。分支名稱寫在單子裡；每一份也都寫明不要自己合併。

### 10. 合併前驗證

驗證清單照抄進每一份派工單：開工前先記測試基準；做完 `node --test` 要 fail 0、不能比基準多壞；`node tools/check-site.mjs` 要印出 `ok:`；用無頭瀏覽器截圖看過；diff 和 commit 訊息裡搜不到個人路徑和信箱；人才能做的檢查寫進 `HumanTestList.md`。大部分清單的最後一句是：任何一項沒過，不准合併。主 session 驗收時會自己再跑一次檢查，不只看執行者的回報。

這篇文章也是這樣做出來的：一個子 agent 在主 session 的分支上寫、跑檢查、截圖、commit，合不合併由我決定。

### 11. 收掉 worktree 和分支

做完的流程應該是：合併或放棄、`git worktree remove`、刪本地和遠端的分支。這一條我做得最差：寫這篇的時候，那三個子 agent 的 worktree 還在，遠端還有 13 條早就合進 main、但沒刪的分支。分支本身不會壞事，但下一個人（或下一個 agent）會花時間猜哪些還活著。

## 這些證據的限制

- 只有一個 repo、不到六天，而且是個人網站，不是大型程式庫。
- commit 時間不等於工作時間。雲端 session 的 commit 時間常常和合併只差幾分鐘，看不出它實際做了多久。
- 「同時」是用「同一個小時內有 commit 或剛合併」來算的，不代表同一秒有好幾個 agent 在打字。
- git 分不出哪個合併是誰做的，「只在一個地方合併」是我的規矩，不是從歷史推出來的。

## 相關

- [一個 worktree 一個 agent](post:one-worktree-per-agent)：為什麼隔離比協調便宜。
- [閘門比 agent 數量重要](post:gates-over-agent-count)：第 10 條為什麼是硬規矩。
- [我怎麼指揮 coding agent](post:how-i-direct-coding-agents)：這套做法在整體裡的位置。
