先講結論：要看是從哪裡比到哪裡。從「沒調好的 harness」到「堪用的 harness」，差別很大，大到使用者會覺得模型變笨了。但在幾個成熟的產品之間互換，目前幾份有重跑對照的比較量不到一致的贏家；差比較多的是花費。所以「該用哪一家」沒有想像中重要，值得花工夫的是自己加在外面的那一層。

harness 指的是包在模型外面、讓它能做事的那一層：迴圈、工具、權限、系統提示、檢查、交接。Mitchell Hashimoto 2026-02-05 的[文章](https://mitchellh.com/writing/my-ai-adoption-journey)說他開始把一種做法叫做 harness engineering：每次發現 agent 犯錯，就花時間做一個東西，讓它不再犯同一種錯。

我在[我怎麼指揮 coding agent](post:how-i-direct-coding-agents) 寫過一句「決定結果的是 agent 周圍的東西」，其中一項是「用哪家的 harness」。這一篇把那句話拆開來看，哪一部分有證據，哪一部分要收斂。

## 影響很大的證據

**模型沒動，外層改了三處，使用者就覺得它變笨。**Anthropic 2026-04-23 的[事後檢討](https://www.anthropic.com/engineering/april-23-postmortem)說明了那陣子 Claude Code 品質下滑的原因，三個都在產品層，API 和推論層沒有受影響：

1. 預設的推理強度從 high 調成 medium（3 月 4 日，4 月 7 日改回）。
2. 一個本來只該對閒置超過一小時的對話清一次舊推理的改動，變成之後每一輪都清，模型因此顯得健忘、重複（3 月 26 日，4 月 10 日修好）。
3. 系統提示加了字數限制，要求兩次工具呼叫之間的文字不超過 25 個英文單字（4 月 16 日，4 月 20 日撤回）。事後在一項範圍較廣的評測上量到約 3% 的下降。

這個案例兩邊都能用：它說明外層很重要，也說明提示裡的一兩句話很重要。

**同一個模型，把 harness 調好，分數多十幾分。**LangChain 2026-02-17 的[文章](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering)固定用同一個模型，只改系統提示、工具和包在呼叫前後的檢查，在 Terminal-Bench 2.0 這份評測上從 52.8% 升到 66.5%。這是廠商報自己的產品，起點是他們還沒調好的版本，而且改動包含系統提示。

那一篇最值得記的不是分數，是他們觀察到最常見的失敗：agent 寫完之後重讀一遍自己的程式，覺得沒問題就停了，沒有真的去測。他們的修法是在它宣布完成之前，強制插入一輪驗證。

## 影響沒那麼大的證據

把範圍限在「成熟產品互換」，結果就不一樣。

- 〈What Does a Harness Buy? Tokens, Mostly〉（[arXiv 2610.04433](https://arxiv.org/abs/2610.04433)，第二版 2026-11-18）讓七個模型各跑三個 harness（Claude Code、mini-SWE-agent、OpenCode），而且每一組都原封不動重跑一次。摘要的結論是：沒有哪個 harness 在各模型上都領先；換 harness 改變的題目數，和同一組設定重跑一次差不多。例外是特定的搭配：OpenCode 在某個模型上落後 8 到 9 分，在另一個模型上領先 14 分。花費的差距看模型，從不到 10% 到 3、4 倍。
- 〈Harness or Model?〉（[arXiv 2609.11987](https://arxiv.org/abs/2609.11987)，2026-09，單一作者）從沒有公開過的私有題庫取 80 題，比原廠 harness 和中立 harness。摘要報的差距是：一個模型低 1.25 個百分點，另一個高 1.25 個百分點，誤差範圍都跨過零。
- METR 2026-02-13 的[研究筆記](https://metr.org/notes/2026-02-13-measuring-time-horizon-using-claude-code-and-codex/)拿 Claude Code 和 Codex 跟他們自己平常用的外殼比，結論是兩者都沒有勝過。作者也寫了限制：只測兩個模型，而且實際使用時常有人在旁邊互動，和全自動的評測不同。

還有一個提醒是量測本身的雜訊。Anthropic 2026-02-05 的[文章](https://www.anthropic.com/engineering/infrastructure-noise)說，光是跑評測的機器資源給多給少，就能讓 Terminal-Bench 2.0 的分數差 6 個百分點；它建議對排行榜上 3 個百分點以內的差距保持懷疑。

## 怎麼把兩邊放在一起

下面是我的解讀，不是哪一篇的原話。

兩邊量的是不同的距離。一個差的設定可以毀掉好模型：推理強度調低一級、提示多一句限制，就看得出來。但在已經調好的產品之間換來換去，通過率的差別和重跑一次的波動差不多。

所以 harness 其實有兩層，要分開講。Birgitta Böckeler 2026-04-02 的[文章](https://martinfowler.com/articles/harness-engineering.html)就是這樣分的：一層是廠商做在產品裡的，一層是使用者自己在外面加的。她把外面那層再分成兩種：做之前引導的（規則檔、範例、規格），和做之後感測的（測試、linter、審查）。

第一層我能做的選擇不多，而且現有的證據說選哪家差別有限。第二層是我自己的：它在哪裡做、能碰什麼、規矩由誰執行、做完由什麼檢查。這些決定的是另一種結果：我敢不敢把它合進主線。這件事模型再強也不會自動解決，因為模型再強，也不會自動得到我的授權。

所以我在地圖篇那句話，現在會說得窄一點：決定「能不能合進主線」的是我加在外面的那一層；「用哪一家」影響的主要是花費和它能做什麼。

## 這一層會過期

Anthropic 2026-03-24 的[文章](https://www.anthropic.com/engineering/harness-design-long-running-apps)有一句很值得記：harness 的每個元件，都藏著一個「模型自己做不到什麼」的假設。假設會過期。他們舉的例子是：舊模型接近脈絡上限時會急著收工，所以 harness 要定期重開對話；換了新模型之後這個行為大致消失，那一段就拿掉了。

同一篇也給了成本。同一個任務，單一 agent 跑 20 分鐘、9 美元；完整的 harness 跑 6 小時、200 美元，貴了 20 倍以上，作者說品質差別一眼看得出來。品質是買來的，任務在模型能力之內時不一定值得。

我在自己的 harness 上學過同一課：跟原生功能重疊的每一塊都是輸定的賽跑，寫在[少一點機制，夠不夠用](post:col-ai-4-mvp)。我現在的分法是：補能力的機制（教它拆步驟、提醒它別偷懶）會變薄；管授權的（誰能推送、能碰哪些檔案、誰簽收、花費上限）不會。

## 提示還是有用，只是用處變了

一份 2026-12 的研究（[arXiv 2612.04613](https://arxiv.org/abs/2612.04613)）發現 agent 常常寫得比需要的多：多加測試、文件、錯誤處理。在系統提示加一小段「只做最小改動、沒要求的不要加」，摘要報的結果是在 14 個模型上平均把多餘的改動量降了 40%，解題率整體沒有顯著變化。

提示在這裡改變的不是對錯，是我要審多少行。貶值的是咒語式的措辭，沒有貶值的是把規格講清楚。

## 現在就能做的事

1. 選工具時，不要看排行榜上兩三分的差距。拿自己的幾件真實工作試，看它怎麼收尾、花多少錢。
2. 把自己加的機制列成清單，每一條標上它屬於哪一種：補模型能力的，還是管授權的。
3. 換新模型時，把「補能力」那幾條拿掉一條試試，看結果有沒有變差。
4. 先補最站得住的一條：agent 說做完之前，有沒有一個程式會去檢查。

## 來源

查證日 2026-12-16。標〔摘要〕的只核對過論文的摘要頁，沒有核對全文。

- Anthropic，[An update on recent Claude Code quality reports](https://www.anthropic.com/engineering/april-23-postmortem)，2026-04-23。官方事後檢討。
- LangChain，[Improving Deep Agents with harness engineering](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering)，2026-02-17。廠商自述。
- What Does a Harness Buy? Tokens, Mostly，[arXiv 2610.04433](https://arxiv.org/abs/2610.04433)，v2 2026-11-18。〔摘要〕
- Harness or Model?，[arXiv 2609.11987](https://arxiv.org/abs/2609.11987)，2026-09-08。〔摘要〕單一作者。
- METR，[Measuring Time Horizon using Claude Code and Codex](https://metr.org/notes/2026-02-13-measuring-time-horizon-using-claude-code-and-codex/)，2026-02-13。
- Anthropic，[Quantifying infrastructure noise in agentic coding evals](https://www.anthropic.com/engineering/infrastructure-noise)，2026-02-05。廠商自述。
- Anthropic，[Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps)，2026-03-24。廠商自述。
- Mitchell Hashimoto，[My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey)，2026-02-05。個人經驗。
- Birgitta Böckeler，[Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html)，2026-04-02。從業者意見。
- Don't Over-Engineer It，[arXiv 2612.04613](https://arxiv.org/abs/2612.04613)，2026-12-02。〔摘要〕
