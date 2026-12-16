先講結論：要分清楚兩件事。「看得見它在做什麼」是可觀測性，「它做對了沒有」是驗收，監看畫面只回答前一件。單一對話底下的 subagent，內建功能已經看得到；跨好幾場對話一次看全部，目前內建功能有缺口。而最便宜、也最容易被跳過的一步，是先替每件工作取一個代號。

subagent 是主對話派出去的 agent。依 Claude Code 的[官方文件](https://code.claude.com/docs/en/sub-agents)，它在自己那一份全新的脈絡裡做事，看不到主對話的歷史，做完只把摘要交回來。這個設計的好處是主對話不會被一堆搜尋結果和檔案內容塞滿；代價是我看到的只有它選擇回報的那一段。

我用的隊形是三層：我、主 session（一場對話）、執行者，寫在[一個主 session 加一群 agent](post:parallel-agents-git-history)。主 session 驗收時會自己再跑一次檢查，不只看執行者的回報。這一篇補的是中間那一段：執行者還在跑的時候，怎麼知道它們各自在做什麼。

下面講到的功能都以 Claude Code 文件在 2026-12-16 的寫法為準。這個工具改版很快，指令名稱可能已經變了。

## 單一對話裡：內建的已經夠看

- **列出來。**在輸入框打 `/tasks`，會列出這場對話的 subagent 和背景工作。VS Code 擴充的[文件](https://code.claude.com/docs/en/vs-code-guide)把這個畫面叫 agent map：點一列可以讀它的活動，也可以停掉它。
- **它們預設在背景跑。**文件說，主對話派出去的 subagent 預設在背景執行，結果要等它完成後才以通知的形式回到主對話；在那之前問進度，主對話只會說它還在跑。
- **做完的很快就從清單消失。**成功完成的 subagent 那一列會立刻移除，之後約 30 秒內還能從 `/tasks` 打開它的紀錄。所以「清單上沒有」不等於「沒派過」。
- **數量可以很多。**預設同時至少可以跑 20 個；subagent 還能再派自己的 subagent，預設最多往下三層。

最後一點值得多想一下。能同時跑 20 個，不代表我看得過來 20 個。該不該開那麼多，是[第一篇](post:col-aq-1-when-not-parallel)的題目。

## 跨對話：內建功能有缺口

Claude Code 有一個叫 agent view 的畫面（指令是 `claude agents`），一個畫面列出所有背景對話：誰在跑、誰在等我、誰做完了。[文件](https://code.claude.com/docs/en/agent-view)標明它還是 research preview（研究預覽），介面可能會改。

但同一份文件也寫明：一場對話底下派出去的 subagent，不會在這個畫面各自成列。所以它回答的是「我有哪幾場對話」，不是「每一場底下各有哪些 subagent」。想在同一個畫面看到後者，目前得用第三方工具，或自己做。

第三方工具我只舉一個當例子，而且先講清楚：下面的描述來自它自己的說明文件，不是實測。[agentsview](https://github.com/kenn-io/agentsview) 是開源的（MIT 授權），做法是讀各家 agent 留在本機的對話紀錄檔，整理進一個本機資料庫，再開一個只在本機看得到的網頁；說明文件寫它支援 Windows，資料留在自己的機器上。

裝這類工具之前，有三件事值得先想：

1. **它等於多留一份對話紀錄的副本。**紀錄裡可能有指令、路徑和檔案內容。
2. **靠讀紀錄檔的工具，會跟著格式一起壞。**紀錄檔是工具內部的格式，改版時不保證相容。
3. **要裝 hook 的工具會改到自己的設定檔。**動手前先備份。

如果要自己做，官方有一個比解析紀錄檔穩的接點。依 [hook 文件](https://code.claude.com/docs/en/hooks)，設定檔裡的 hook 在 subagent 裡也會執行，而且輸入會帶著辨識那個 subagent 的代號和類型。也就是說，每一次工具呼叫都可以記成一行「哪個 subagent、用了什麼工具、什麼時間」。

## 命名：最便宜的一步

我和主對話要能指著同一件工作說話。能取名的地方有兩層，各管不同的事：

| 層 | 在哪裡取 | 用途 |
|:--|:--|:--|
| 角色 | subagent 定義檔裡的 `name`，例如 `code-reviewer` | 同一種工作每次都叫同一個名字；hook 收到的類型就是它 |
| 單次工作 | 派工時那一句簡短的描述 | 跟著那個 subagent 一起顯示，一眼看出這一個在做什麼 |

我的建議是在描述最前面放一個代號，例如「R4 核對引文」。之後跟主對話說「R4 改查另一個來源」，清單、對話和交回來的檔案就對得起來。這不需要裝任何東西。這一條是我的推論，沒有外部研究支持。

另外，文件說主對話可以傳訊息給已經做完的 subagent，把它叫回來繼續，而且它保有先前完整的脈絡。要追問時，不必重新派一個從零開始的。

## 看得見，不等於做對了

清單上顯示「完成」，意思只是那個 agent 停下來了。

Anthropic 談自家多 agent 研究系統的文章（[2025-06-13](https://www.anthropic.com/engineering/multi-agent-research-system)）有兩個觀察可以借來用。它是研究用的系統，不是寫程式的，所以我當成方向參考：

- **監看的價值在診斷。**他們說，加上完整的追蹤之後，才能有系統地找出 agent 為什麼失敗。同一篇也說，任務描述不夠詳細時，agent 會重複做事或留下缺口。所以在監看畫面看到兩個 agent 在做同一件事，該回頭改的通常是派工說明。
- **驗收看最後的狀態。**對會改動狀態的 agent，他們評估的是最後有沒有到達正確的結果，不是逐回合檢查每一步。指揮的人不需要盯著每一次工具呼叫；出錯時才往回查過程，那時紀錄才派上用場。

驗收那一步，監看畫面代替不了。Claude Code 的[最佳實務](https://code.claude.com/docs/en/best-practices)建議向 agent 要證據：它跑了什麼指令、輸出是什麼；對沒有在旁邊看著的工作，那也是唯一的證據。agent 為什麼會把沒做完的事報成做完，在[第三篇](post:col-aq-3-gaming-checks)；檢查全綠之後還差什麼，在[驗收不是跑綠](post:acceptance-is-not-green)。

所以我對監看層的要求只有一個：它要能隨時丟掉。工作的狀態和驗收的結果留在 repo 裡（分支、commit、派工說明、檢查的輸出），監看只是另外開的一扇窗。

## 現在就能做的事

1. 下次派出三個以上 subagent 時，打開 `/tasks` 放著，看它們各自在做什麼。
2. 訂一條命名規則：派工的描述以代號開頭。
3. 常用的角色寫成定義檔，取固定的名字。
4. 要求每個 subagent 交回三樣：做了什麼、跑過的指令和輸出、沒做或不確定的地方。
5. 想裝第三方監看工具之前，先確認它讀什麼、寫什麼、資料留在哪裡。

## 來源

查證日 2026-12-16。官方文件沒有標發布日，內容以查證日為準。

- Claude Code 文件：[Subagents](https://code.claude.com/docs/en/sub-agents)、[Use the VS Code extension](https://code.claude.com/docs/en/vs-code-guide)、[Agent view](https://code.claude.com/docs/en/agent-view)、[Hooks reference](https://code.claude.com/docs/en/hooks)、[Best practices](https://code.claude.com/docs/en/best-practices)。
- Anthropic，[How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system)，2025-06-13。廠商自述。
- [agentsview](https://github.com/kenn-io/agentsview) 的說明文件，2026-12-16 讀取。只核對過說明文件，沒有安裝或執行。
