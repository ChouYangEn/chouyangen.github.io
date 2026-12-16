先講結論：多開幾個 agent（能自己讀檔、改檔、跑指令的 AI 程式助手），買到的是「同時做」和「每個 agent 只看自己那一塊」，買不到更好的答案。兩件工作之間還有沒講定的共同決定、會改到同一個地方，或是做完之後我審不完，這三種情況多開只會更糟。

我在[一個 worktree 一個 agent](post:one-worktree-per-agent) 寫過怎麼讓好幾個 agent 同時做而不互相蓋掉檔案。那一篇回答「怎麼開」，這一篇回答更前面的問題：該不該開。

## 隔離好了，照樣會失敗

worktree 是同一個 git repo 在另一個資料夾的另一份工作目錄，一個 agent 一份，檔案就不會互蓋。但檔案不互蓋，不代表做出來的東西合得起來。

CooperBench（[arXiv 2601.13295](https://arxiv.org/abs/2601.13295)，2026-01）專門量這件事。它有 600 多題，每題讓兩個 agent 各做一個功能，各自在自己的容器裡工作，做完再合併、跑兩邊的測試。摘要報的平均結果是：一起做的成功率比各自單獨做低約 30%。正文裡，GPT-5 和 Claude Sonnet 4.5 在兩個 agent 合作時只有約 25%，比一個 agent 包辦兩件低了大約一半。

失敗的樣子比數字更值得記。這份研究替失敗分類，最常見的兩種是「工作重疊」（33.2%）和「架構分歧」（29.7%）：兩邊各自做了合理的決定，只是決定不一樣。讓兩個 agent 互相傳訊息，合併衝突明顯變少，成功率卻沒有顯著變好。它另外用 46 題試了 2、3、4 個 agent，成功率是 68.6%、46.5%、30.0%，數量越多越低。

我自己的理解是：每一個動作都偷偷帶著一個決定。一個 agent 決定日期存 UTC，另一個決定存本地時間，git 一行衝突都不會報，系統卻壞了。隔離擋得住檔案互踩，擋不住決定互相矛盾。

## 平行不一定比較快，但一定比較貴

第二個常見的期待是「同時做，所以早點做完」。卡內基美隆大學的 CAID（[arXiv 2603.21489](https://arxiv.org/abs/2603.21489)，2026-03-23）用的隊形和我在這個網站用的很接近：一個負責派工的 agent，加上幾個各有 worktree 的執行者，最後合併。在寫 Python 函式庫的題組上（Commit0-Lite，模型是 Claude Sonnet 4.5），分數從單一 agent 的 53.1 升到 59.1；執行時間卻從約 693 秒變成約 1,583 秒，成本從 1.9 變成 8.1，大約四倍。作者自己寫：雖然平行執行，實際經過的時間沒有明顯縮短。

所以這份研究同時是正面和反面的證據。正面：有硬隔離的多 agent，分數確實比較高；同一篇在另一個題組上，只靠口頭約束、共用資料夾的版本（55.5）還輸給單一 agent（57.2），worktree 版是 63.3。反面：換來的是品質，不是速度，而且帳單是好幾倍。

它和 CooperBench 乍看相反，一個說多 agent 分數比較高，一個說比較低。我的解讀是兩邊的隊形不同：CAID 有一個中央的派工者先把工作切好、最後統一合併；CooperBench 的兩個 agent 是對等的，各自做決定。差別不在有沒有隔離，在共同的決定有沒有人先做。

Anthropic 談自家多 agent 研究系統的文章（[2025-06-13](https://www.anthropic.com/engineering/multi-agent-research-system)）也是這個形狀。它說多 agent 在內部的研究評測上比單一 agent 高 90.2%，用掉的 token（模型計費的文字單位）大約是一般聊天的 15 倍。這是廠商自己報的內部數字。同一篇也說，需要所有 agent 共享同一份脈絡的工作不適合這樣做，而寫程式能真正平行的部分比做研究少。

## 看工作的形狀，不是看 agent 的數量

〈Towards a Science of Scaling Agent Systems〉（[arXiv 2512.08296](https://arxiv.org/abs/2512.08296)，第三版 2026-04-08）比了 260 組設定。摘要裡的兩個極端很好記：可以拆開各自算的財務推理題，表現的相對變化最多是 +80.8%；一步接一步的規劃題，最多是 −70.0%。同一套做法，結果差這麼多，決定因素是工作能不能真的拆開。

怎麼拆也有講究。Anthropic 另一篇文章（[2026-01-23](https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them)）說，他們試過照軟體職稱分工：規劃、實作、測試、審查各一個 agent，結果這些 agent 花在互相協調的 token 比花在做事的還多。它建議照「每一塊需要知道什麼」來切，只在脈絡真的切得開的地方切。它也點名一個例外：負責驗證的 agent 行得通，因為驗證幾乎不需要知道東西是怎麼做出來的。

原本反對多 agent 的一方也走到差不多的位置。Cognition（做 Devin 的公司）2026-04-22 的[文章](https://cognition.com/blog/multi-agents-working)說，現在行得通的是這一種：多個 agent 一起貢獻判斷，但寫入維持單線（原文是 writes stay single-threaded）；審查的 agent 事先不和寫的 agent 共享任何脈絡時效果最好。這兩家都在賣相關產品，我把它們當實作者的經驗看，不當成實驗結果。

## 多開不會讓答案變好

還有一種動機是「同一題多派一個，答案會比較好」。Claude Code 的[官方文件](https://code.claude.com/docs/en/best-practices)直接否定這件事：subagent（主對話派出去、在自己那一份脈絡裡做事的 agent）預設是同一個模型做同一件事，得到的是平行或一雙沒看過過程的眼睛，不是更聰明的答案。

一份預印本（[arXiv 2603.26458](https://arxiv.org/abs/2603.26458)，2026-03，單一作者）給了初步數字：強模型指揮弱模型做事（62%）大致等於強模型自己做（60%）；弱模型指揮弱模型（42%）比弱模型自己做（44%）還差。拆開看，先探索再規劃加了 11 個百分點，只加一道審查加了 2 個。只有 200 題、一位作者，當線索就好。

## 最後的瓶頸是我

Simon Willison 寫他同時開好幾個 agent 的經驗（[2025-10-05](https://simonwillison.net/2025/Oct/5/parallel-coding-agents/)）時講得很直白：這一切的瓶頸是他審查結果的速度，他一次只能專心審一個重要的改動。

這和我在自己專案上看到的一致。這個網站的 git 歷史裡，92 次合併有 13 次要手動解衝突，數字和算法在[一個主 session 加一群 agent](post:parallel-agents-git-history)；其餘 79 次 git 自己合得起來，但合得起來只代表文字沒有衝突，不代表合對了。我在[閘門比 agent 數量重要](post:gates-over-agent-count)寫過：寫的速度已經不是瓶頸，瓶頸在驗。所以先把檢查備好，才談開幾個。

## 現在就能做的事

派出第二個 agent 之前，先問四題：

1. **兩件工作有沒有還沒決定的共同事項？**介面、命名、資料格式都算。有，就先由我決定並寫進派工說明，或是排成先後。
2. **會不會改到同一個檔案或同一個模組？**會，就排先後，或重新切。
3. **做完之後我審得完嗎？**審不完，多開只是把待審的東西堆高。
4. **我是不是只是想要更好的答案？**是的話不要多派。要的是一個沒看過過程的審查者，那是另一件事。

四題都過了，最適合平行的是彼此不相干、各自有檢查可以跑的工作，以及只讀不寫的調查。

## 來源

查證日 2026-12-16。標〔摘要〕的只核對過論文的摘要頁；標〔部分正文〕的另外核對過文中引用的段落，沒有逐頁核對。

- CooperBench，[arXiv 2601.13295](https://arxiv.org/abs/2601.13295)，2026-01-19。〔部分正文〕
- Effective Strategies for Asynchronous Software Engineering Agents（CAID），[arXiv 2603.21489](https://arxiv.org/abs/2603.21489)，2026-03-23。〔部分正文〕
- Towards a Science of Scaling Agent Systems，[arXiv 2512.08296](https://arxiv.org/abs/2512.08296)，v3 2026-04-08。〔摘要〕
- Can AI Models Direct Each Other?，[arXiv 2603.26458](https://arxiv.org/abs/2603.26458)，2026-03-27。〔摘要〕
- Anthropic，[How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system)，2025-06-13。廠商自述。
- Anthropic，[Building multi-agent systems: when and how to use them](https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them)，2026-01-23。廠商自述。
- Cognition，[Multi-Agents: What's Actually Working](https://cognition.com/blog/multi-agents-working)，2026-04-22。廠商自述。
- Claude Code 文件，[Best practices](https://code.claude.com/docs/en/best-practices)，沒有標發布日。
- Simon Willison，[Embracing the parallel coding agent lifestyle](https://simonwillison.net/2025/Oct/5/parallel-coding-agents/)，2025-10-05。個人經驗。
