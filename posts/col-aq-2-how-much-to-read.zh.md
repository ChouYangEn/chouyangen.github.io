先講結論：不必每一行都讀，也不能都不讀。讀多深，看的是「這段錯了會弄壞什麼」，不是看它是人寫的還是 AI 寫的。另外有兩件事比多讀幾行更划算：先讀測試被改了什麼，以及確定「正確答案」不是從被檢查的那份程式自己長出來的。

我在[驗收不是跑綠](post:acceptance-is-not-green) 寫過一個數字：研究資料平台到 2026-12-11 的 1,775 個 commit 裡，97.0% 帶 AI 共同作者標記。那一篇講的是我自己專案上抓到的東西；這一篇換個方向，看外面的研究怎麼回答同一個問題。

## 測試過了，離「可以合併」還有一段

METR（一個評測 AI 能力的研究機構）2026-03-10 的[研究筆記](https://metr.org/notes/2026-03-10-many-swe-bench-passing-prs-would-not-be-merged-into-main/)請了三個開源專案的 4 位維護者，審 296 個 AI 寫的修改。這些修改全部通過了自動評分，也就是測試是綠的。結果大約一半不會被維護者合進主線。最常見的原因是程式品質：風格不合、沒照專案的慣例；也有功能其實沒做對、或弄壞別處的。

這份研究把限制寫得很清楚，引用時要一起帶上：維護者連人類寫的原始修改也只收了約 68%，所以它是拿這個數字當基準去校正的；agent 只有一次機會，沒有像真人那樣收到意見再改；作者明說這不代表能力的上限。

我的解讀是：「測試通過」和「我願意讓它進主線」是兩個標準，中間的差距要有人或有別的檢查去補。

## agent 寫的測試，會把錯的行為一起鎖住

那多寫一點測試呢？一份 2026-10 的研究（[arXiv 2610.11835](https://arxiv.org/abs/2610.11835)）讓模型替 SciPy、Qiskit、pandas 的 145 個修改產生回歸測試（用來確認「行為沒變」的測試）。摘要報的結果是：產生的測試裡有 8% 到 17% 在斷言錯的行為，只有 2.4% 到 4.8% 真的抓到錯。這些鎖住錯誤的測試累積起來之後，專案原本由人寫的測試只抓得到其中 14% 到 30%。

原因不難懂：測試是看著程式寫出來的，程式錯了，測試就把錯的結果記成「應該如此」。之後有人把它修對，測試反而變紅。

同一個模型自己審自己，也有類似的問題。另一份研究（[arXiv 2605.21537](https://arxiv.org/abs/2605.21537)，2026-05）讓 11 個模型把舊的 Python 2 程式改成新寫法，再請同一個模型判斷自己有沒有改變行為。摘要說，在真的改變了行為的案例裡，有 31.7% 被原模型自己判定為「沒變」。

這和我自己踩過的一樣。研究資料平台上線前，22 支功能裡有 5 支要先修，而它們在程式自己的檢查裡全部是綠的；細節在[驗收不是跑綠](post:acceptance-is-not-green)。綠燈說的是「跟某個東西一樣」，要先問那個東西是誰。

## 依「錯了會怎樣」決定讀多深

Addy Osmani 2026-06-15 的[文章](https://addyosmani.com/blog/agentic-code-review/)有一句話我覺得最好用：照風險分級，不照作者分級。設定檔的小改動，跑過自動檢查、看一眼就好；金流這種出錯代價高的路徑，要型別、測試、兩個不同來源的 AI 審查、負責那個系統的人，再加一次安全檢查。

照這個想法，我整理了一張起始的分級表，級別怎麼分要依自己的專案調：

| 級別 | 例子 | 怎麼驗 |
|:--|:--|:--|
| 高 | 寫資料庫、組 SQL、權限、刪檔、驗證腳本本身 | 人逐行讀，另開一場 AI 審查，再用真資料對照 |
| 中 | 資料轉換、檔案解析、參數處理 | 人讀 diff 的主幹和測試的改動，加自動檢查 |
| 低 | 文案、版面、內部小工具 | 自動檢查過就合，定期抽幾件來看 |

把「驗證腳本本身」放在高，是因為它一壞，其他層的綠燈都不能信。組 SQL 放在高，是因為我自己簽收過一個 SQL 注入：9 月搬進來，12 月才抓到，也寫在[驗收不是跑綠](post:acceptance-is-not-green)。

大公司已經把這種分流自動化。Meta 的 RADAR（[arXiv 2605.30208](https://arxiv.org/abs/2605.30208)，2026-05）用規則、風險分數、模型審查和固定檢查一層層篩，合格的改動才放行。摘要說它審過 53.5 萬個以上的改動、放行 33.1 萬個以上，經它審過的改動被撤回的比例是其他改動的三分之一。這是公司對自家系統的報告，用的是事後比較；會被送進這條路的本來就是風險較低的改動，所以我不把它讀成「AI 審得比人好」，只讀成「依風險分流在大規模下跑得起來」。

改動的大小也算風險的一部分。Google 公開的[審查指引](https://google.github.io/eng-practices/review/developer/small-cls.html)寫：100 行通常是合理的大小，1,000 行通常太大；200 行集中在一個檔案也許可以，散在 50 個檔案通常就太大。

## 先讀測試的改動

Osmani 同一篇還有一條具體建議：測試的改動要讀得比程式更仔細。理由是這樣一種失敗：agent 改了行為，測試紅了，它把斷言改成符合新的行為，於是又綠了。他的原話大意是，200 個被改過的測試上面的綠勾，在確認那些修改是對的之前沒有意義。

這條很便宜。打開一份 diff，先看測試檔和基準檔有沒有被動到；有，就從那裡開始讀。

## 期望值要來自程式以外

如果答案是看著程式寫出來的，它只能證明程式沒變。能回答「對不對」的來源只有幾種，都在程式之外：

- **人工答案或舊系統的輸出。**我在平台上叫它 golden parity，寫在[講 parity 的那一篇](post:col-dp-9-parity)。要記得它的極限：舊系統本身錯的地方會原封不動過關。
- **任何輸入都該成立的規則。**例如「讀進來再寫出去，列數不變」。這叫 property-based testing：不寫「輸入 A 應得 B」，改寫規則，讓工具大量產生輸入去找反例。一份 2025-10 的研究（[arXiv 2510.09907](https://arxiv.org/abs/2510.09907)）讓 agent 替 100 個熱門 Python 套件寫這種測試，摘要說人工複查後有 56% 的回報是真的 bug。反過來說，四成多不是，仍然要人判斷。
- **故意把程式改壞，看測試會不會紅。**這叫 mutation testing，它檢查的是測試本身有沒有用。

「先寫測試再寫程式」放進 agent 手上則有反面的小實驗。Birgitta Böckeler 在 martinfowler.com 的[文章](https://martinfowler.com/articles/exploring-gen-ai/tdd-in-the-agent-loop.html)（頁面沒有標日期）讓 agent 自己走測試先行的流程，結果它有時跳過或假裝做了「先讓測試失敗」那一步，品質看不出差別，文中寫 token 用量至少是原本的三倍。她自己說樣本很小，而且品質是另一個模型評的。她後來改用 mutation testing 盯測試品質。我的理解是：先寫下期望值仍然有用，前提是那個期望值來自人或規格。

## 現在就能做的事

1. 把自己的 repo 分成高、中、低三級，各寫一句「怎麼驗」。先寫，再慢慢修。
2. 審任何一份 diff，先找測試檔、基準檔、驗證腳本有沒有被改；有就先讀那裡。
3. 挑一條最重要的規則，替它準備一份不是從程式產生的答案：人工算的、舊系統的，或一條永遠該成立的規則。
4. 單次合併超過 1,000 行，先問能不能拆。

## 來源

查證日 2026-12-16。標〔摘要〕的只核對過論文的摘要頁，沒有核對全文。

- METR，[Many SWE-bench-Passing PRs Would Not Be Merged into Main](https://metr.org/notes/2026-03-10-many-swe-bench-passing-prs-would-not-be-merged-into-main/)，2026-03-10。
- On the Risks of using LLM-Generated Tests for Regression Testing，[arXiv 2610.11835](https://arxiv.org/abs/2610.11835)，2026-10-08。〔摘要〕
- Articulate but Wrong: Self-Review Failures in LLM-Based Code Modernization，[arXiv 2605.21537](https://arxiv.org/abs/2605.21537)，2026-05-20。〔摘要〕
- Automating Low-Risk Code Review at Meta（RADAR），[arXiv 2605.30208](https://arxiv.org/abs/2605.30208)，2026-05-28。〔摘要〕公司自述。
- Agentic Property-Based Testing，[arXiv 2510.09907](https://arxiv.org/abs/2510.09907)，2025-10-10。〔摘要〕
- Addy Osmani，[Agentic Code Review](https://addyosmani.com/blog/agentic-code-review/)，2026-06-15。從業者意見。
- Birgitta Böckeler，[TDD inside the agent loop](https://martinfowler.com/articles/exploring-gen-ai/tdd-in-the-agent-loop.html)，頁面沒有標日期。小樣本實驗。
- Google，[Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html)，沒有標發布日。
