先講結論：寫在規則檔裡的規矩是「建議」。模型會讀、通常會照做，但沒有任何東西保證它照做，也沒有任何東西會告訴我它這次沒照做。一次都不能破的規矩，要搬到由程式執行的地方。而且程式那幾層也各有洞，預設值常常是「檢查壞了就放行」，要自己打開才會擋。

規則檔是 agent 每一場開工時自動讀進來的說明文件，Claude Code 叫 `CLAUDE.md`，其他工具多半叫 `AGENTS.md`。

## 官方自己就說它不是強制的

Claude Code 的文件把指示分成兩種，我覺得這是整件事最好用的一個區分：

- **由模型決定的**：提示、`CLAUDE.md`、skill（用到時才載入的操作說明）。模型讀了之後自己決定怎麼做。[最佳實務](https://code.claude.com/docs/en/best-practices)那一頁的說法是：它通常會照做，但不保證。
- **由程式執行的**：hook（agent 每次要用工具之前或之後，由外層程式自動執行的一段腳本）、權限規則、測試、CI。不管模型怎麼決定，這些都會跑。

談規則檔的[那一頁](https://code.claude.com/docs/en/memory)寫得更直接：`CLAUDE.md` 是脈絡，不是強制執行的設定；要不管模型怎麼決定都擋下某個動作，請用 hook。

同一份文件還有一個實用的訊號：如果某一行規矩一直被漏掉，替它加上大寫的 IMPORTANT 大概沒用。要嘛是檔案長到那一行被淹沒了，要嘛那是一條不能有例外的規矩，那它就該變成 hook。

## 實際上被遵守多少

有研究直接去數。〈Do They Do as They Are Told?〉（[arXiv 2611.13709](https://arxiv.org/abs/2611.13709)，2026-11-10）蒐集 268 個公開專案的規則檔，和 6,541 個由 agent 提交的 commit，把規則一條條寫成檢查腳本去對。

結果是兩極的。在評估得了的 2,053 條規則裡，平均遵守率是 59.8%；但拆開看，54.4% 的規則每一次都被遵守，37.3% 一次都沒有，落在中間的只有 8.3%。也就是說，一條規矩通常不是「大部分時候有用」，而是「有用」或「完全沒用」。

引用這份研究要帶著它的限制：每條規則能對到的 commit 中位數只有 3 個；檢查腳本是模型寫的，作者抽查 94 支，正確的是 71.3%；而且它沒有對照組，分不出 agent 是「照規矩做」還是「本來就會這樣做」。

另一份研究從安全規則的角度看（[arXiv 2608.23550](https://arxiv.org/abs/2608.23550)，2026-08，單一作者）。它分析 481 份公開的 `CLAUDE.md`，摘要說裡面寫到的安全規則，只有大約 4% 到 16% 找得到對應的內建控制可以真的強制執行。作者把規則檔叫做「只寫不回」的管道：寫下「絕不」之後，沒有任何回饋告訴你它有沒有被執行。

## 檔案寫短一點有用嗎：證據互相拉扯

官方的建議是每個 `CLAUDE.md` 控制在 200 行以內，理由是檔案越長，占的脈絡越多，遵守度也會下降。

但有一份實驗量不到這個效果。〈Instruction Adherence in Coding Agent Configuration Files〉（[arXiv 2605.10039](https://arxiv.org/abs/2605.10039)，2026-05，單一作者）跑了 1,650 場 Claude Code，變動檔案大小、規則放的位置、檔案怎麼拆、相鄰檔案有沒有互相矛盾的規則。摘要說這四個因素都沒有測出差別。真正測到的是同一場裡的變化：每多產生一個函式，守規矩的勝算大約降 5.6%。作者註明這是事後分析時才發現的，不是事先設計要驗的，而且這個關係不是一路往下。

還有一份研究問的是更基本的問題：規則檔到底有沒有讓 agent 更會解題。〈Evaluating AGENTS.md〉（[arXiv 2602.11988](https://arxiv.org/abs/2602.11988)，第三版 2026-09-29）的摘要說，規則檔整體上沒有提高解題成功率，推論成本反而多了兩成以上。有意思的是，同一份摘要說 agent 對規則檔裡的指示遵守得不錯，和上面那份兩極的結果並不一致；兩邊量法不同，我沒辦法判定誰比較接近實況。它的建議是規則檔只寫專案裡不尋常的要求，不要寫整個 repo 的概觀。

我的解讀是：「越短越好」沒有鐵證，但把「讀程式碼就看得出來的事」寫進去，多半只是多花錢。比較好的問法不是「我的規則檔幾行」，而是「這一行拿掉會不會出錯」和「這一行能不能改成程式檢查」。我自己在這上面欠著債：研究資料平台的 `CLAUDE.md` 長到 528 行，我在[一個人加很多個 agent](post:col-dp-4-ai-lanes) 裡把它列為要還的。

## 由程式執行的那幾層，也各有洞

把規矩搬到程式那一邊之後，還要知道每一層擋不住什麼。以下都是 Claude Code 文件在 2026-12-16 的寫法，這個工具改版很快，照做之前請再看一次原文。

**權限規則會被換個寫法繞過。**[官方文件](https://code.claude.com/docs/en/permissions)自己列了例子：

| 拒絕規則 | 擋得住 | 擋不住 |
|:--|:--|:--|
| `Bash(rm *)` | `rm -rf build/` | `/bin/rm -rf build/`、`bash -c 'rm -rf build/'` |
| `Bash(git push *)` | `git push origin main` | `git -C . push origin main` |

文件的說法是，這種規則涵蓋的是模型平常會寫出來的寫法，不是圍住那支程式的安全邊界。我遇過它的另一面：同一條指令我核准了五次都沒用，因為 agent 每次換一種寫法，寫在[少一點機制，夠不夠用](post:col-ai-4-mvp)。

**hook 壞掉時，預設是放行。**這一點最容易誤會。依[官方文件](https://code.claude.com/docs/en/hooks)，工具執行前的 hook 只有在結束代碼是 2 的時候才擋；它自己當掉、回了別的代碼、輸出壞掉的 JSON、或是逾時，都不算擋：那個動作會回到一般的權限流程繼續走。預設的逾時是 600 秒。要改成「檢查壞了就擋」，得替那支 hook 設 `"onFailure": "block"`，這個欄位要 v2.1.295 以上才有。我自己寫判斷器時選的是壞了就擋，代價是判斷器一壞，整場就停。

另外，有一類 hook 是去問另一個模型的。文件說那不算確定性的強制，因為做決定的還是模型。

**沙箱預設沒開，開了也不是安全邊界。**沙箱是作業系統對一支程式加的限制，例如只能寫某個資料夾。Claude Code 的[沙箱](https://code.claude.com/docs/en/sandboxing)要自己打開，支援 macOS、Linux 和 WSL2。文件明說它不是安全邊界：能左右 agent 跑什麼指令的人，可以讓指令在沙箱外重跑。要真的圈住它，用容器或虛擬機。

**人也不是可靠的一層。**Anthropic 2026-03-25 的[文章](https://www.anthropic.com/engineering/claude-code-auto-mode)說，使用者對手動詢問的核准率是 93%，並把這種現象叫核准疲勞：問太多次，人就不看了。它用一個分類模型代替人審，在真實流量上的誤擋率是 0.4%；但對 52 個真的越權的動作，漏掉了 17%。這些是廠商自己報的數字。

四層沒有一層是完整的。疊起來用，每一層擋自己擋得住的那一種。

## 現在就能做的事

把規則檔裡的每一條規矩，照下面的順序分到一個地方：

1. 模型讀程式碼就看得出來的，**刪掉**。
2. 只跟某個資料夾有關的，放到只在碰到那些檔案時才載入的規則。
3. 是一段流程、不是一個事實的，寫成 skill。
4. 一次都不能破的，做成 hook、拒絕規則或 CI；hook 設成壞了就擋，逾時設短。
5. 剩下的才留在規則檔。

然後挑一條「只有文字、沒有程式擋」的硬規矩，回頭查過去的 commit 有沒有違反，看它是不是也像那份研究一樣落在兩極。

## 來源

查證日 2026-12-16。標〔摘要〕的只核對過論文的摘要頁；標〔部分正文〕的另外核對過文中引用的段落，沒有逐頁核對。官方文件沒有標發布日，內容以查證日為準。

- Claude Code 文件：[Best practices](https://code.claude.com/docs/en/best-practices)、[How Claude remembers your project](https://code.claude.com/docs/en/memory)、[Hooks reference](https://code.claude.com/docs/en/hooks)、[Configure permissions](https://code.claude.com/docs/en/permissions)、[Bash sandboxing](https://code.claude.com/docs/en/sandboxing)。
- Do They Do as They Are Told?，[arXiv 2611.13709](https://arxiv.org/abs/2611.13709)，2026-11-10。〔部分正文〕
- When "Do Not" Is Not Deny，[arXiv 2608.23550](https://arxiv.org/abs/2608.23550)，2026-08-24。〔摘要〕單一作者。
- Instruction Adherence in Coding Agent Configuration Files，[arXiv 2605.10039](https://arxiv.org/abs/2605.10039)，2026-05-11。〔摘要〕單一作者。
- Evaluating AGENTS.md，[arXiv 2602.11988](https://arxiv.org/abs/2602.11988)，v3 2026-09-29。〔摘要〕
- Anthropic，[How we built Claude Code auto mode](https://www.anthropic.com/engineering/claude-code-auto-mode)，2026-03-25。廠商自述。
