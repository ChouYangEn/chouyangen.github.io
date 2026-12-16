我在臺灣大學一個實驗室當研究助理。2026 年 7 月起，我把單位裡一組靠人工接力的報表腳本做成內部的研究資料平台：單機、沒有 CI，四位同事在用，要產出每年固定的 15 份報表，上面有 22 支功能是從舊桌面工具和校內既有系統搬過來的。程式大多是 coding agent 寫的；平台的定位、每一條硬規則、哪些改動可以合進主線、怎樣才算驗收通過，由我決定。

透過 vibe coding，寫程式會變得很快，難的變成另一件事：這麼多不是我親手打的程式，哪些可以信、憑什麼信、如何驗證細節code是否正確，變得格外重要。而這個系列寫我在這件事上的做法、證據，以及還沒做到的部分。證據只有我自己的專案：研究資料平台，和這個網站本身。

這一篇是地圖。
[一個 worktree 一個 agent](post:one-worktree-per-agent) 講怎麼讓好幾個 agent 同時做而不互相蓋掉；
[一個主 session 加一群 agent](post:parallel-agents-git-history) 用這個網站的 git 歷史看實際的分支圖；
[閘門比 agent 數量重要](post:gates-over-agent-count) 講合併前一定要過的檢查；
[加機制前的三題](post:mechanism-brake-three-questions) 講做得太快時怎麼煞車；
[驗收不是跑綠](post:acceptance-is-not-green) 講檢查全過之後還要用真資料驗什麼。
另外兩篇是讀和試的筆記：[自己寫 agent 迴圈](post:own-agent-loop) 與 [Context engineering 的五個要點](post:curated-context-engineering)，說明派工說明為什麼這樣寫。

## 過去大家很強調的 prompt engineering

過去我跟很多人一樣以為重點是 prompt 寫得好不好，以及同時開幾個 agent，才能讓他完整的做完任務。然而實際上他卻不全然是能夠「妥善利用 Agent」的萬能妙藥，然而我也並非說「好的 prompt」不重要，只是我覺得大部分的人會過度神話這一件事達成的果效。

## 實際上

決定結果的是 agent 周圍的東西：包含你用哪家的harness、它在哪裡做還有怎麼做、審核與合作機制如何編織、它讀到的規矩是否邊界清晰指令明確、它說「做完了」之後由什麼來檢查。所以接下來，我想要深入剖析進入這個議題的討論。

### 1. 一個 agent 一個 worktree，合併只有人做

worktree 是同一個 git repo 在另一個資料夾的另一份工作目錄，共用同一份歷史。每個 agent 在自己的 worktree 和分支裡做，只 commit、不合併、不 push。合併是我確認「合在一起之後檢查沒有變壞」的那個時間點；我用 `--no-ff` 留下一個合併 commit，要撤就整塊撤。

寫在：[一個 worktree 一個 agent](post:one-worktree-per-agent)、[一個主 session 加一群 agent](post:parallel-agents-git-history)；研究資料平台上的實例在另一個系列的[一個人加很多個 agent](post:col-dp-4-ai-lanes)。

### 2. 照職責分角色，照代價選模型

我不讓同一場對話又規劃、又實作、又驗收。分三種：

- **規劃的**：唯讀，只產出一份給我核准的計畫。
- **做事的**：只做一件指定的事，只動自己的 worktree。
- **檢查的**：永遠是一場新的 session，看不到做事那一場的對話，只拿任務、驗收條件和 diff。

彼此不傳逐字稿，只傳固定格式的東西。模型和推理強度照兩件事選：要讀的資料量有多大、做錯的代價有多高。架構和審查這種錯了會往下游傳的，用高階的；盤點、跑驗證用便宜的。

寫在：另一個系列的[少一點機制，夠不夠用](post:col-ai-4-mvp)（角色）與[一個人加很多個 agent](post:col-dp-4-ai-lanes)（依失敗代價分配）。

### 3. 人和 agent 之間的介面是文件

agent 每一場都從零開始，所以我跟它之間真正的介面是三種文件：

- **決策紀錄**：只增不改，agent 可以起草、不能讓它生效。
- **規格與硬規矩**：每一條附「怎麼確認」。
- **自給自足的工作單**：固定幾段（我的原話、問題一句話、脈絡、選項、驗收、不要做的事），當成寫給從沒看過這個專案的人。

好幾條施工線同時開的時候，還有一個跨 worktree 的信箱：要交給另一條線的東西寫成一張交接單，放在所有 worktree 上一層的資料夾，不塞進 repo。交接單只是通知對方有東西要處理；真正的決定另外寫進決策紀錄，因為信箱沒有版本紀錄。

寫在：[一個人加很多個 agent](post:col-dp-4-ai-lanes)；為什麼要這樣寫，在[Context engineering 的五個要點](post:curated-context-engineering)。

### 4. 閘門：合併前一定要過的檢查

agent 變多，產出變多，信心不會跟著變多。所以每一份工作都有它要過的檢查：開工前先記基準、派工時寫好驗收清單、合併時跟基準比不能多壞。資料也一樣：[資料契約閘門](post:col-dp-2-contract-gate)做的是同一件事，只是對象從程式換成檔案。

寫在：[閘門比 agent 數量重要](post:gates-over-agent-count)。搬進來的舊程式另外用 golden parity 守「同一份輸入、同一份輸出」，在[資料平台系列講 parity 的那一篇](post:col-dp-9-parity)；加機制之前先答三題，在[加機制前的三題](post:mechanism-brake-three-questions)；檢查全過之後還差什麼，在[驗收不是跑綠](post:acceptance-is-not-green)。

## 這個系列沒有展開的兩件

下面兩件是我在另一個專案做的：一個自己寫的 harness，也就是讓 agent 跑起來的那層外殼（開 session、給權限、收結果）。細節寫在「讓 AI 更好用」系列的[少一點機制，夠不夠用](post:col-ai-4-mvp)，這裡只交代它們是什麼。

### 讓 agent 能操作工具：JSON CLI 加一份 Skill

harness 每一顆按鈕都有一個對應的 CLI 動詞，每個動詞回一行固定形狀的 JSON：做了沒、一個代號、資料、`next`（下一個該打的動詞）、`needs`（還缺哪個參數、有哪些選項）。再寫一份 Skill，也就是一份 agent 讀得懂的操作說明，教另一個 agent 用它。最重要的規則只有一條：照代號做決定，不比對文字。

![harness 的畫面：agent 停下來問人，選項、建議與自己輸入的欄位](assets/posts/how-i-direct-coding-agents/decision-card.webp)

*harness 停下來問人的卡片。agent 不必讀懂這個畫面，它讀的是 `needs` 列出的選項代號。這張圖用的是為截圖建的拋棄式 repo 和一支假的 claude 腳本，問題、花費都是假資料。*

### 權限邊界在 hook，不在字串規則

Claude Code 內建的權限規則是字串比對，同一條指令換個寫法就可能穿過去。所以主要的邊界改放在 PreToolUse hook，也就是 agent 每次要執行工具之前先呼叫的一段程式：先把指令正規化，再分成放行、問人、拒絕；hook 自己出錯或逾時，一律擋。代價是判斷器一壞，整場就停；它也不是作業系統層級的沙箱。

## 以後會怎麼做

- 先決定誰能合併、用什麼檢查，再決定開幾個 agent。
- 規矩只留一份原文，其他地方只指過去。
- 能由程式確定的事（git、格式、驗收）不交給模型。
- 數字帶出處；沒數過的寫「文件自述」。
- 做不到的寫下來。這幾篇裡的每一個專案都還有沒做完的部分，都列在各自那一篇。
