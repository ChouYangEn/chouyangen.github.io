做研究資料平台和這個網站的這幾個月，我常讓好幾個 coding agent 同時改同一個 repository：一個修頁面、一個寫測試、一個整理資料檔。最早幾次結果很普通地糟：兩個 agent 改到同一個檔案，一個蓋掉另一個；第三個在別人改到一半時跑測試。單看每個 agent 都沒錯，錯的是整個安排。

## 一開始想的是協調

我以為難的是協調：agent 互相告知自己在改哪裡、加某種鎖，或是讓一個「經理」agent 排程其他人。

## 後來改成隔離

我沒有走協調那條路，改成**隔離**：每個 agent 有自己的 git worktree、自己的分支。worktree 是同一個 repository 在另一個資料夾的另一份工作目錄，共用同一份歷史。每個 agent 看到乾淨的檔案、跑自己的測試，平常不會碰到別人的檔案。

隔離之後，檔案互相蓋掉的問題消失了。剩下的是另一種衝突：兩個 agent 各自都對，合起來卻用了互相矛盾的假設。這種事 worktree 防不了，要靠兩個地方處理：開工前的派工說明，和完工後的合併。

worktree 也不是完全隔開：同一個 repository 的 stash 和分支紀錄是共用的，電腦上的埠（port）和資料庫也是。要同時跑服務的話，這些得另外分。

[![一個 agent 一個 worktree：隔離在哪、合併在哪](assets/posts/one-worktree-per-agent/ink-worktrees.zh.svg)](assets/posts/one-worktree-per-agent/ink-worktrees.zh.svg)

圖上三個 agent 各在自己的 worktree 和分支上做，各改各的檔案；它們只 commit，合進 main（主分支）只有右邊那一個點，什麼時候合由我決定。

## 派工說明要自給自足

在新 worktree 裡的 agent，完全不知道這個任務是從哪段對話來的。它需要的一切都得寫在派工說明裡：先讀什麼、什麼不能碰、怎麼檢查、怎樣算做完。

Anthropic 談他們多 agent 研究系統的文章（[連結](https://www.anthropic.com/research/multi-agent-research-system)）從另一個方向得到類似結論：指示模糊時，子 agent 會重複做事或跑偏，解法是寫清楚任務與邊界。要補一句的是，那是一套做研究的系統；同一篇也說，多數寫程式的工作能平行的部分比較少。所以我只把彼此獨立的工作拆開同時做。

我現在的派工說明一定有：

- 開工前要讀的檔案；
- 別的 agent 負責、不能碰的範圍（例如「不要動遊戲資料夾」）；
- 開工前、完工後都要通過的檢查；
- 要回報什麼：改了什麼、檢查了什麼、卡在哪裡。

少寫一項，結果通常就剛好在那裡出問題。

## 只 commit，不合併

第二條規矩：agent 在自己的分支 commit 就停，不合併進 main。合併是確認「合在一起之後檢查沒有變壞」的時間點，檢查跑完、我點頭之後才做。合併時用合併 commit（`--no-ff`），每個 agent 的工作在歷史裡是一整塊，要撤也可以整塊撤。

整塊撤有一個陷阱：撤掉之後，如果在同一條分支上修好再合一次，先前撤掉的那些改動不會跟著回來，因為 git 認為它們已經合過了。要先把「撤銷」那個 commit 再撤銷一次，或是重開一條分支。

也有例外：改動小、閘門夠好時，我會明確請 agent 檢查全過後自己合併。那是我對那個任務另外下的決定；預設還是不合併。

## 收尾

worktree 會越堆越多，每個做完的任務都留下一個資料夾和一個分支。一段簡短的收尾流程（合併或放棄、移除 worktree、刪分支）讓 repository 不會變成考古現場。我把它寫成任務的最後一步。

## 以後會怎麼做

- 一個任務、一個 worktree、一個分支；不共用工作資料夾。
- 派工說明當成寫給從沒看過這個專案的人，因為它真的沒看過。
- agent 只 commit；合併要過檢查。
- agent 變多，只有在閘門夠好時才有幫助，寫在[閘門比 agent 數量重要](post:gates-over-agent-count)。

這些規矩在 git 歷史裡長什麼樣、數字是多少，寫在[一個主 session 加一群 agent：這個網站的 git 歷史長什麼樣](post:parallel-agents-git-history)。

相關筆記：[精選筆記：Context engineering 的五個要點](post:curated-context-engineering)，談派工說明和交接文件為什麼要這樣寫。
