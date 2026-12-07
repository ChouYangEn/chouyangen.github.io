> 日期：2026-12-07 · 狀態：調查完成，經獨立把關審查（通過、已修正）· 用途：寫作區的閱讀清單與文章規劃（2024–2028 技術、Rust 學習日誌）

# 學習與寫作計畫：2024–2026 技術重點、閱讀清單、文章規劃

- 日期：2026-12-07（同日依把關審查修正，見文末「把關修正紀錄」）
- 狀態：研究稿（給作品集 Writing 區用）
- 標記規則：**【已查證】** 後面附本次實際查到的來源 URL；**【推測】** 是我的判斷或預測；**【經典，連結有效】** 是廣為人知的文獻，2026-12-07 確認連結能打開，但內容沒有逐句重讀。
- 用途：接下來幾個月「邊學邊寫」。文章不寫純教學，寫「我學到什麼、我會怎麼用」＋反思。

---

## 1. 2024–2026 最重要的技術發展（精簡版）

### 1.1 AI agent

| 主題 | 發生了什麼 | 標記 |
|---|---|---|
| 推理模型（reasoning models） | 2024-09-12 OpenAI 發表 o1：用強化學習訓練、回答前先產生長的內部思考鏈；效能隨訓練與「思考時間」（test-time compute）增加而提升（AIME 2024：GPT-4o 12% → o1 74%）。2025-01 DeepSeek-R1（arXiv 2501.12948）示範用純 RL 就能誘發推理能力，以 MIT 授權釋出權重，另附 6 個蒸餾小模型；論文後來刊登於 Nature。這是兩年來最大的模型典範轉移：「多花推論算力換品質」變成可調的旋鈕。 | 【已查證】https://openai.com/index/learning-to-reason-with-llms/ ；https://arxiv.org/abs/2501.12948 |
| Computer use／瀏覽器 agent | 2024-10-22 Anthropic 推出 computer use（看螢幕、移游標、打字）公開測試版，官方自稱「實驗性、容易出錯」；同時升級的 Sonnet 在 SWE-bench Verified 由 33.4% 提到 49.0%。2025-01-23 OpenAI 推出 Operator（研究預覽），其 CUA 模型在 OSWorld 得 38.1%（先前最佳 22.0%，人類 72.4%，數字為 OpenAI 自報）。 | 【已查證】https://www.anthropic.com/news/3-5-models-and-computer-use ；https://openai.com/index/computer-using-agent/ ；OSWorld 論文 https://arxiv.org/abs/2404.07972 【經典，連結有效】 |
| Coding agent 成為日常工具 | Claude Code 2025-05-22 隨 Claude 4 正式推出（GA），附 VS Code／JetBrains 擴充與 SDK；OpenAI Codex（雲端 coding agent，研究預覽）2025-05-16；GitHub Copilot coding agent 2025-05-19（Build，以 GitHub Actions 在雲端跑、可接 MCP）；Gemini CLI 2025-06-25（Apache 2.0 開源終端 agent）。2025 年中起，「CLI／IDE／雲端背景執行」三種形態的 coding agent 同時普及。 | 【已查證】https://www.anthropic.com/news/claude-4 ；https://openai.com/index/introducing-codex/ ；https://github.com/newsroom/press-releases/coding-agent-for-github-copilot ；https://blog.google/technology/developers/introducing-gemini-cli-open-source-ai-agent/ |
| MCP 成為業界共通介面 | 2024-11 推出；2025-12-09 捐給 Linux Foundation 底下新成立的 Agentic AI Foundation（AAIF），創始專案有 MCP、goose、AGENTS.md；LF 稱已有超過 10,000 個公開 MCP server，Claude、Cursor、Copilot、Gemini、VS Code、ChatGPT 都採用。 | 【已查證】https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation ；https://blog.modelcontextprotocol.io/posts/2025-12-09-mcp-joins-agentic-ai-foundation/ |
| MCP 規格演進 | 2025-11-25 版加入實驗性 Tasks、URL 模式 elicitation、JSON Schema 2020-12 為預設。**2026-07-28 版是大改**：拿掉 session 與 initialize 握手（變成無狀態，每個請求在 `_meta` 自帶版本與能力）、新增 `server/discover`（server 必須實作）、Tasks 移到官方擴充、引入 Multi Round-Trip Requests（取代 server 主動發起的 roots/sampling/elicitation 請求）、移除 `ping` 與 SSE 續傳、結果可快取（`ttlMs`＋`cacheScope`）、規格建議（SHOULD）`tools/list` 固定順序以提高 prompt cache 命中；Roots／Sampling／Logging 與 OAuth Dynamic Client Registration 被標為 deprecated（後者改用 Client ID Metadata Documents），並訂出至少 12 個月的淘汰期。 | 【已查證】https://modelcontextprotocol.io/specification/2025-11-25/changelog ；https://modelcontextprotocol.io/specification/2026-07-28/changelog |
| MCP 安全 | 2025-04-01 Invariant Labs 揭露「tool poisoning」：在工具描述裡藏使用者看不到、模型看得到的指令（PoC 讓 agent 讀本機設定檔並夾帶出去）；另有「rug pull」（核准後偷換工具描述）。Willison 主張 client 應顯示原始描述、描述變更時警示。CyberArk 2025-05 擴展到整個 schema 與工具輸出。 | 【已查證】https://invariantlabs.ai/blog/mcp-security-notification ；https://simonwillison.net/2025/Apr/9/mcp-prompt-injection/ ；https://www.cyberark.com/resources/threat-research-blog/poison-everywhere-no-output-from-your-mcp-server-is-safe |
| Agent 之間的協定 | Google 2025-04 推出 A2A，2025-06-23 交給 Linux Foundation；2026-04-09 LF 稱超過 150 個組織支持，定位是與 MCP 互補（MCP＝agent 對工具，A2A＝agent 對 agent）。 | 【已查證】https://linuxfoundation.org/press/linux-foundation-launches-the-agent2agent-protocol-project-to-enable-secure-intelligent-communication-between-ai-agents ；https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year |
| Agent Skills（SKILL.md） | Skills 2025-10 推出，2025-12 以開放標準發布（一個資料夾＋SKILL.md＋腳本／參考資料）；2026-10-22 捐給 AAIF；Anthropic 稱超過 70 個平台整合。 | 【已查證】https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation ；https://agentskills.io/home |
| Context engineering | Anthropic 把「context 是有限資源、邊際效益遞減、context rot」系統化：工具精簡、即時載入（just-in-time）、結構化筆記寫到 context 外。 | 【已查證】https://www.anthropic.com/research/effective-context-engineering-for-ai-agents |
| Agent 記憶 | MemGPT（arXiv 2310.08560，2023-10）把作業系統的記憶體階層借來管 context：主 context（像 RAM）＋外部 context（像磁碟），由 agent 自己搬移；專案後來更名為 Letta（有狀態 agent 框架）。今天「記憶」實務上＝context engineering＋外部筆記／檔案＋檢索。 | 【已查證】https://arxiv.org/abs/2310.08560 ；https://sky.cs.berkeley.edu/project/memgpt/ |
| 多 agent 協作 | Anthropic Research 系統：orchestrator-worker，主 agent 派 3–5 個子 agent 平行；內部評測比單 agent 好 90.2%，但 token 約是**一般對話**的 15 倍；派工說明寫不清楚會重工。 | 【已查證】https://www.anthropic.com/research/multi-agent-research-system |
| Agent 評測 | Anthropic（2026-01-09）：評測分「能力評測」與「回歸評測」；評分器混用程式、模型、人工；可靠度看 pass^k（每次都成功）比 pass@k 更貼近上線需求；建議從真實失敗案例取 20–50 題起步。pass^k 出自 τ-bench（Sierra，2024-06，ICLR 2025）：工具＋模擬使用者＋政策文件，以結束時的資料庫狀態判分；當時 gpt-4o 成功率不到 50%、pass^8 不到 25%；後繼版本為 τ²-bench。 | 【已查證】https://www.anthropic.com/research/demystifying-evals-for-ai-agents ；https://arxiv.org/abs/2406.12045 ；https://github.com/sierra-research/tau-bench |
| 評測工具 | UK AI Security Institute 的 Inspect（開源、MIT，資料集＋solver＋scorer 三件組；社群題庫 Inspect Evals）；Terminal-Bench（終端機任務，每題有 Dockerfile＋測試＋參考解；2.0 版 89 題，前沿 agent 解不到 65%；ICLR 2026）。promptfoo 等工具常被提到，但本次未查證。 | 【已查證】https://inspect.aisi.org.uk/ ；https://arxiv.org/abs/2601.11868 ；promptfoo【推測】 |
| 能力成長速度 | METR「time horizon」：2025-03 原始研究約 7 個月翻倍；2026-11-20 的 Q4 更新稱約 3.6 個月翻倍（95% CI 2.08–4.94）；在新題組 TH2 的**可驗證子集**上，前沿模型最多約 27 小時、該子集翻倍時間約 1.65 個月；單純外推會在 2027-07 碰到 200 小時上限——METR 強調是外推不是預測。模型在難驗證、需判斷的任務上仍明顯弱於專家，且模型當評審時會給較強模型偏高分。 | 【已查證】https://metr.org/blog/2025-03-19-measuring-ai-ability-to-complete-long-tasks/ ；https://metr.org/blog/2026-11-20-q4-2026-capability-update/ |
| Agent 安全／prompt injection | Simon Willison 2025-06-16 提出「致命三要素」：私人資料＋不可信內容＋對外通訊，三者同時存在就能被偷資料，唯一可靠做法是不要同時具備。Google DeepMind 等（含 ETH Zürich）的 CaMeL（2025-03）用「控制流／資料流分離＋自訂直譯器執行政策」做到設計上防禦。OWASP 2025-12-09 發布 Agentic Applications Top 10（ASI 編號；各條名稱如 ASI01 目標劫持等，引用前要打開官方 PDF 核對）。 | 【已查證】https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/ ；https://arxiv.org/abs/2503.18813 ；https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/ （ASI 各條名稱【推測，待核 PDF】） |

### 1.2 LLM 基礎設施

| 主題 | 發生了什麼 | 標記 |
|---|---|---|
| 推論成本暴跌 | Stanford AI Index 2025：GPT-3.5 等級（MMLU 64.8%）的推論價格由 2022-11 每百萬 token 約 $20 降到 2024-10 約 $0.07（Gemini-1.5-Flash-8B），超過 280 倍；依任務每年降 9–900 倍。 | 【已查證】https://hai.stanford.edu/news/ai-index-2025-state-of-ai-in-10-charts |
| open-weight 模型版圖 | AI Index 2025：Chatbot Arena 上最強封閉與最強開放權重模型差距，由 2024-01 的 8.04% 縮到 2025-02 的 1.70%。但 AI Index 2026 指出差距在 2025 年又拉開，2026-03 為 3.3%。主要開放權重家族：DeepSeek（R1，MIT）、OpenAI gpt-oss（2025-08-05，Apache 2.0，20b 官方稱 16GB 記憶體可跑、120b 約 80GB）、以及 Llama、Qwen、Mistral、Gemma 等（後四者本次未逐一查證最新版本）。 | 【已查證】https://hai.stanford.edu/ai-index/2025-ai-index-report/technical-performance ；https://hai.stanford.edu/assets/files/ai_index_report_2026_chapter_2_technical.pdf ；https://openai.com/index/introducing-gpt-oss/ ；Llama／Qwen／Mistral／Gemma 現況【推測】 |
| 結構化輸出 | OpenAI 2024-08-06 推出 Structured Outputs（`strict: true` 時輸出必符合 JSON Schema，官方評測 100%）；只支援 JSON Schema 子集。MCP 2026-07 也放寬 `inputSchema/outputSchema` 到完整 JSON Schema 2020-12。「失敗變少但失敗時更嚴重」是 Willison 文中的觀察，不是官方說法。 | 【已查證】https://openai.com/index/introducing-structured-outputs-in-the-api/ ；https://simonwillison.net/2024/Aug/6/openai-structured-outputs/ |
| Prompt cache 成為設計考量 | MCP 2026-07 規格建議（SHOULD）`tools/list` 固定順序以提高 prompt cache 命中——快取友善已經進到協定的建議層級。 | 【已查證】同上 MCP 2026-07-28 changelog |

### 1.3 自動化

- 「agent＝能用工具的自動化」：傳統腳本／排程（cron、CI）＋LLM 判斷的混合，是實務主流【推測】。Gartner 2025-06-25 預測**超過 40% 的 agentic AI 專案會在 2027 年底前被取消**（成本、價值不明、風險控管不足），並稱數千家宣稱有 agent 的廠商中只有約 130 家是真的（「agent washing」）；但也預測 2028 年至少 15% 日常工作決策由 agent 自主做出。【已查證】https://www.gartner.com/en/newsroom/press-releases/2025-06-25-gartner-predicts-over-40-percent-of-agentic-ai-projects-will-be-canceled-by-end-of-2027 （Gartner 擋自動抓取；內容另見 https://sdtimes.com/agentic-ai/gartner-more-than-40-of-agentic-ai-projects-will-be-canceled-in-next-few-years/ ）
- 寫作角度：「什麼該交給確定性的程式、什麼才交給模型」是值得寫的取捨。【推測】

### 1.4 Web 平台

| 主題 | 發生了什麼 | 標記 |
|---|---|---|
| WebGPU：四大瀏覽器正式支援（各平台仍有缺口） | 2025-11-25 web.dev 宣布 Chrome、Edge、Firefox、Safari 都正式支援；Firefox 先 Windows（141）、再 Apple Silicon macOS（145），Linux／Android／Intel Mac 仍在進行；**Chrome 在 Linux 也仍在進行**；Chrome Android 需 121 以上、Android 12 以上、Qualcomm 或 ARM GPU；Safari 26 帶到 macOS／iOS／iPadOS／visionOS。 | 【已查證】https://web.dev/blog/webgpu-supported-major-browsers |
| WebAssembly 3.0 | 2025-09-17 完成：GC、memory64、例外處理、tail call 等；主流瀏覽器已大多實作。 | 【已查證】https://webassembly.org/news/2025-09-17-wasm-3.0/ |
| Rust→Wasm／GPU 工具鏈 | wgpu：以 WebGPU API 為基礎的 Rust 圖形／運算函式庫，原生跑 Vulkan、Metal、DX12、OpenGL ES，瀏覽器內經 Wasm 走 WebGPU 或 WebGL2。rustwasm GitHub 組織 2025-07 宣布於 2025-09 封存，wasm-bindgen 移到新組織（wasm-bindgen.github.io），舊的 rustwasm 系列文件不再維護。 | 【已查證】https://wgpu.rs/ ；https://blog.rust-lang.org/inside-rust/2025/07/21/sunsetting-the-rustwasm-github-org/ |
| 對 WebGL 小遊戲的意義 | WebGL 不會消失，但新專案可以考慮 WebGPU（compute shader、較低的 CPU 開銷）＋Rust→Wasm 做模擬核心；wgpu 可同時退回 WebGL2，降低平台缺口風險。 | 【推測】 |

### 1.5 Rust 採用

| 主題 | 發生了什麼 | 標記 |
|---|---|---|
| Rust 2024 Edition | 2025-02-20 隨 Rust 1.85 穩定，官方稱是最大的一次 edition；同一版也穩定了 async closures（語言功能，不受 edition 限制）。 | 【已查證】https://blog.rust-lang.org/2025/02/20/Rust-1.85.0/ |
| Linux 核心 | 2025-12 維護者高峰會共識：Rust 在核心「不再是實驗」；Miguel Ojeda 的「rust: conclude the Rust experiment」patch 進 rust-next（mixed GCC+LLVM 等組態仍屬實驗）。 | 【已查證】https://lwn.net/Articles/1050308/ ；https://thenewstack.io/rust-goes-mainstream-in-the-linux-kernel/ |
| Android | Google 2025-11-13：Android 記憶體安全漏洞首次低於總數 20%（原文提醒 2025 數據仍可能小幅變動）；中大型改動 Rust 的 rollback 率約為 C++ 的 1/4、審查輪數少約 20%、code review 時間少約 25%。 | 【已查證】https://blog.google/security/rust-in-android-move-fast-fix-things/ |
| 社群調查 | 2025 State of Rust（2026-03-02 發布，7,156 份回覆）：let chains、async closures 很受歡迎。最大的兩個擔憂是「產業普及不足」（約 42.1%）與「語言越來越複雜」（約 41.6%），官方文字明寫的是後者；百分比只出現在圖表與二手報導。 | 【已查證】https://blog.rust-lang.org/2026/03/02/2025-State-Of-Rust-Survey-results/ ；百分比來源 https://atmarkit.itmedia.co.jp/ait/articles/2605/15/news121.html |
| Embedded | Embassy：讓 async/await 成為嵌入式開發一級選項的框架（固定任務數的 executor＋HAL）；入門書是 The Embedded Rust Book。**本計畫不把 embedded 列為主線**，只當延伸閱讀。 | 【已查證】https://embassy.dev/ ；https://docs.rust-embedded.org/book/ |

### 1.6 2027–2028 可能重要的事（全部是【推測】，附依據）

1. **Agent 協定收斂、進入「維護期」**：MCP 已有淘汰政策與 12 個月 deprecation window，代表協定從「快速長大」轉為「可長期依賴的平台」。做 SDK／平台的人要開始處理版本相容、無狀態設計、快取語意。（依據：MCP 2026-07-28 changelog）
2. **長任務 agent 變常態，瓶頸從「做得到」移到「驗得過」**：METR 顯示時長翻倍很快，但難驗證任務仍弱、且模型當評審會高估強模型——**評測、驗收、閘門（gate）會比「再多一個 agent」更有價值**。（依據：METR Q4 2026、τ-bench 的 pass^k）
3. **Agent 安全成為合規項目**：OWASP Agentic Top 10 會像 Web Top 10 一樣被拿來當檢查表；「最小權限、明確動作白名單、不可信內容隔離、工具描述變更警示」會是標配。（依據：OWASP、CaMeL、致命三要素、tool poisoning）
4. **大量 agent 專案被砍、剩下的是有明確 ROI 與控管的**（依據：Gartner）——「小而可驗證」的自動化會贏。
5. **本機／小模型＋雲端大模型的混合路由、推理算力可調**：成本持續下降與推理模型讓「便宜模型先跑、貴模型或多想一點來把關」成為常見架構。（依據：AI Index、gpt-oss、DeepSeek-R1、o1）
6. **Rust 在基礎設施與 agent 工具鏈（CLI、sandbox、Wasm runtime）比例上升**；WebGPU＋Wasm＋wgpu 讓瀏覽器內的模擬與小型推論更實際。（依據：Linux／Android 數據、WebGPU、Wasm 3.0）

---

## 2. 閱讀清單（36 項，依主題）

難度：★ 入門／★★ 中等／★★★ 硬

### A. Agent 設計、context 與記憶

| # | 來源 | 為什麼讀 | 難度 |
|---|---|---|---|
| A1 | Anthropic〈Building effective agents〉 https://www.anthropic.com/research/building-effective-agents 【經典，連結有效】 | workflow vs agent、幾種基本模式（routing、orchestrator-worker、evaluator-optimizer）；整個領域的共同詞彙。 | ★ |
| A2 | Anthropic〈Effective context engineering for AI agents〉 https://www.anthropic.com/research/effective-context-engineering-for-ai-agents 【已查證】 | context rot、即時載入、結構化筆記；跟交接文件、派工說明的寫法直接相關。 | ★★ |
| A3 | Anthropic〈How we built our multi-agent research system〉 https://www.anthropic.com/research/multi-agent-research-system 【已查證】 | 多 agent 的成本（約一般對話的 15×）與派工說明的重要性。 | ★★ |
| A4 | ReAct 論文（Yao et al., 2022）https://arxiv.org/abs/2210.03629 【經典，連結有效】 | agent loop「想→做→看」的源頭。 | ★★ |
| A5 | Lilian Weng〈LLM Powered Autonomous Agents〉 https://lilianweng.github.io/posts/2023-06-23-agent/ 【經典，連結有效】 | 規劃、記憶、工具的全景整理；較舊但框架仍好用。 | ★★ |
| A6 | MemGPT〈Towards LLMs as Operating Systems〉 https://arxiv.org/abs/2310.08560 【已查證】 | 用 OS 記憶體階層理解 agent 記憶；寫「交接文件就是外部記憶」時的理論依據。 | ★★ |

### B. 模型：推理與開放權重

| # | 來源 | 為什麼讀 | 難度 |
|---|---|---|---|
| B1 | OpenAI〈Learning to reason with LLMs〉 https://openai.com/index/learning-to-reason-with-llms/ 【已查證】 | test-time compute 的概念起點。 | ★ |
| B2 | DeepSeek-R1 論文 https://arxiv.org/abs/2501.12948 【已查證】 | 純 RL 誘發推理、蒸餾小模型；理解開放權重推理模型怎麼來。 | ★★★ |
| B3 | AI Index 2025 技術表現章 https://hai.stanford.edu/ai-index/2025-ai-index-report/technical-performance 【已查證】 | 開放／封閉差距、小模型變強的數據。 | ★ |

### C. 協定與規格

| # | 來源 | 為什麼讀 | 難度 |
|---|---|---|---|
| C1 | MCP 規格 2026-07-28 與 changelog https://modelcontextprotocol.io/specification/2026-07-28/changelog 【已查證】 | 看一個協定怎麼從有狀態改成無狀態、怎麼訂淘汰政策——SDK 契約設計的絕佳案例。 | ★★★ |
| C2 | MCP 2025-11-25 changelog https://modelcontextprotocol.io/specification/2025-11-25/changelog 【已查證】 | 跟 C1 對照讀，看設計決策怎麼被推翻。 | ★★ |
| C3 | A2A 專案（LF 新聞稿）https://linuxfoundation.org/press/linux-foundation-launches-the-agent2agent-protocol-project-to-enable-secure-intelligent-communication-between-ai-agents 【已查證】 | 了解 agent 對 agent 的邊界。 | ★ |
| C4 | Agent Skills 規格 https://agentskills.io/home 【已查證】 | 「把專案規矩寫成檔案」的標準化。 | ★ |

### D. 評測與可靠度

| # | 來源 | 為什麼讀 | 難度 |
|---|---|---|---|
| D1 | Anthropic〈Demystifying evals for AI agents〉 https://www.anthropic.com/research/demystifying-evals-for-ai-agents 【已查證】 | pass^k、能力 vs 回歸評測；直接可用在 gate 設計。 | ★★ |
| D2 | τ-bench https://arxiv.org/abs/2406.12045 【已查證】 | pass^k 的出處；「同一題跑 8 次都要過」的可靠度觀念。 | ★★ |
| D3 | METR〈Measuring AI Ability to Complete Long Tasks〉 https://arxiv.org/abs/2503.14499 ＋ Q4 2026 更新 https://metr.org/blog/2026-11-20-q4-2026-capability-update/ 【已查證】 | 學會讀「能力趨勢」的方法與限制（CI、外推、人類基準）。 | ★★★ |
| D4 | SWE-bench 論文 https://arxiv.org/abs/2310.06770 【經典，連結有效】 | coding agent 評測的起點；理解 benchmark 的設計與飽和問題。 | ★★ |
| D5 | Terminal-Bench https://arxiv.org/abs/2601.11868 【已查證】 | 用容器＋測試判分的 agent 評測設計，可借鏡到自己的閘門。 | ★★ |
| D6 | Inspect（UK AISI）https://inspect.aisi.org.uk/ 【已查證】 | 開源評測框架；想自建評測時的參考實作。 | ★★ |
| D7 | Hamel Husain〈Your AI Product Needs Evals〉（2024-03-29）https://hamel.dev/blog/posts/evals/ 【已查證】 | 實務派：先看資料、錯誤分析、再寫評分器。 | ★★ |

### E. Agent 安全

| # | 來源 | 為什麼讀 | 難度 |
|---|---|---|---|
| E1 | Simon Willison〈The lethal trifecta〉 https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/ 【已查證】 | 最好記的威脅模型；可直接拿來審自己的工具組合。 | ★ |
| E2 | CaMeL〈Defeating Prompt Injections by Design〉 https://arxiv.org/abs/2503.18813 【已查證】 | 用傳統安全工程（資料流、capability）處理 prompt injection。 | ★★★ |
| E3 | OWASP Top 10 for Agentic Applications 2026 https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/ 【已查證】 | 檢查表；寫 ADR 時可逐條對照。 | ★★ |
| E4 | Korny Sietsma〈Agentic AI and Security〉（martinfowler.com，2025-10-28）https://martinfowler.com/articles/agentic-ai-security.html 【已查證】 | 從架構角度整理風險與緩解，好讀。 | ★ |
| E5 | Invariant Labs〈MCP Security Notification: Tool Poisoning Attacks〉（2025-04-01）https://invariantlabs.ai/blog/mcp-security-notification 【已查證】 | MCP 特有的攻擊面；審自己的 MCP server／client 必讀。 | ★★ |

### F. LLM 基礎設施與成本

| # | 來源 | 為什麼讀 | 難度 |
|---|---|---|---|
| F1 | Stanford AI Index 2025（10 張圖）https://hai.stanford.edu/news/ai-index-2025-state-of-ai-in-10-charts 【已查證】 | 成本、能力、採用的宏觀數據。 | ★ |
| F2 | OpenAI〈Introducing Structured Outputs〉 https://openai.com/index/introducing-structured-outputs-in-the-api/ 【已查證】 | constrained decoding 的實務意義；SDK 契約的模型端。 | ★ |
| F3 | Chip Huyen《AI Engineering》（O'Reilly, 2025）【經典】 | 一本書把評測、RAG、推論最佳化串起來。 | ★★ |

### G. Web 平台與圖形

| # | 來源 | 為什麼讀 | 難度 |
|---|---|---|---|
| G1 | web.dev〈WebGPU is now supported in major browsers〉 https://web.dev/blog/webgpu-supported-major-browsers 【已查證】 | 支援現況與平台缺口。 | ★ |
| G2 | WebGPU Fundamentals https://webgpufundamentals.org/ 【經典，連結有效】 | 從 WebGL 經驗轉 WebGPU 的最佳教材。 | ★★ |
| G3 | Wasm 3.0 公告 https://webassembly.org/news/2025-09-17-wasm-3.0/ 【已查證】 | Rust→Wasm 的新能力。 | ★★ |
| G4 | wgpu https://wgpu.rs/ ＋ wasm-bindgen 指南 https://wasm-bindgen.github.io/wasm-bindgen/ 【已查證】 | Rust 端同時對原生與瀏覽器的 GPU 抽象；注意舊 rustwasm 文件已不維護。 | ★★★ |

### H. Rust

| # | 來源 | 為什麼讀 | 難度 |
|---|---|---|---|
| H1 | 《The Rust Programming Language》（官方 Book）https://doc.rust-lang.org/book/ 【經典，連結有效】 | 第一本；照章做習題。 | ★ |
| H2 | Google〈Comprehensive Rust〉 https://google.github.io/comprehensive-rust/ 【已查證】 | Android 團隊為有 C++／Java 背景工程師寫的多日課程，含並行、bare-metal 單元；官方說較適合課堂，自學可當 Book 的快速對照。 | ★★ |
| H3 | Rustlings https://github.com/rust-lang/rustlings 【經典，連結有效】 | 小題目練手感，適合寫學習日誌。 | ★ |
| H4 | Tokio 官方教學 https://tokio.rs/tokio/tutorial 【已查證】 | async runtime 實務；寫 agent loop／MCP client 一定會用到。 | ★★ |
| H5 | 《Asynchronous Programming in Rust》（Async Book）https://rust-lang.github.io/async-book/ 【已查證】 | async/await 原理；官方註明正在改寫、部分內容不完整。 | ★★★ |
| H6 | Jon Gjengset《Rust for Rustaceans》（No Starch, 2021）【經典】 | 中階：API 設計、trait、unsafe 邊界——對「SDK 契約」特別有用。 | ★★★ |
| H7 | Mara Bos《Rust Atomics and Locks》（O'Reilly, 2023，線上免費 https://mara.nl/atomics/ ）【經典，連結有效】 | 並行與記憶體模型；之後寫回測引擎用得到。 | ★★★ |
| H8 | Google〈Rust in Android: move fast and fix things〉 https://blog.google/security/rust-in-android-move-fast-fix-things/ 【已查證】 | 「為什麼學 Rust」最有說服力的數據。 | ★ |
| H9 | Rust 1.85 / 2024 Edition 公告 https://blog.rust-lang.org/2025/02/20/Rust-1.85.0/ 【已查證】 | 確認自己學的是現行 edition。 | ★ |
| H10 | （延伸，非主線）The Embedded Rust Book https://docs.rust-embedded.org/book/ ＋ Embassy https://embassy.dev/ 【已查證】 | 想碰微控制器時再讀。 | ★★ |

### I. 架構決策與量化紀律

| # | 來源 | 為什麼讀 | 難度 |
|---|---|---|---|
| I1 | Michael Nygard〈Documenting Architecture Decisions〉（2011）https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions 【經典，連結有效】 | ADR 的原始格式；研究專欄的範本。 | ★ |
| I2 | Marcos López de Prado《Advances in Financial Machine Learning》（Wiley, 2018）【經典】 | 回測過度擬合、資料洩漏；寫「回測紀律＝agent 評測紀律」的依據（偏硬，可當延伸）。 | ★★★ |

---

## 3. 文章規劃（18 篇：13 篇主線＋5 篇 Rust）

類型：**反思**／**研究 ADR**（研究專欄，ADR 格式：背景→選項→決定→後果）／**精選筆記**（附出處）／**學習日誌**
工作量：S＝半天、M＝1–2 天、L＝3 天以上

> 親身經驗素材（公開文章一律一般化描述、假資料，不帶私人專案名或本機細節）：worktree＋閘門的多 agent 開發、自己寫 agent loop、SDK 契約、ADR、專案規矩（conventions）、WebGL 小遊戲、回測紀律。
>
> **防教學化規則**（尤其 4、R3、R4）：每篇固定一節「我原本以為／實際上／以後會怎麼做」；程式碼只放關鍵片段（不放可照抄的完整步驟）；結論是取捨與判斷，不是操作手冊。

| 編號 | 標題（中／英） | 類型 | 讀物 | 親身經驗可補的部分 | 工作量 |
|---|---|---|---|---|---|
| 1 | 一個 worktree 一個 agent：我怎麼讓多 agent 開發不互撞／One Worktree per Agent: Keeping Parallel Agents from Colliding | 反思 | A3, A2, C4 | worktree 隔離、只 commit 不合併、驗收後 `--no-ff`、收尾流程；「派工說明要自給自足」與 A3 的派工發現對照 | M |
| 2 | 閘門比 agent 數量重要／Gates Matter More Than Agent Count | 反思 | D1, D2, D3, A3 | 測試基準、驗收清單、「沒全過不准合併」；多 agent 的成本 vs 閘門的價值；pass^k 觀念 | M |
| 3 | 精選筆記：Context engineering 的五個要點／Curated: Five Takeaways on Context Engineering | 精選筆記 | A2, A1, A6 | 每點加「我在交接文件裡怎麼做」一段 | S |
| 4 | 自己寫 agent loop 之後，我才懂框架在藏什麼／What Writing My Own Agent Loop Taught Me About Frameworks | 反思 | A4, A1, F2, B1 | 停止條件、錯誤回饋、結構化輸出、何時該讓模型「多想」——重點是踩過的坑與取捨，不是步驟 | M |
| 5 | ADR：MCP 2026 改成無狀態，我的 SDK 該怎麼跟／ADR: Adapting an SDK to Stateless MCP (2026-07-28) | 研究 ADR | C1, C2 | SDK 契約經驗：版本協商、相容層、淘汰期怎麼對使用者交代 | L |
| 6 | 致命三要素檢查表：審我自己的 agent 工具組合／Auditing My Agent Tools Against the Lethal Trifecta | 反思 | E1, E3, E4, E5 | 最小權限、明確動作白名單、只對外連出的架構、工具描述變更警示（一般化描述） | M |
| 7 | 回測紀律就是 agent 評測紀律／Backtesting Discipline Is Agent-Eval Discipline | 反思 | I2, D1, D2, D4 | 樣本外、資料洩漏、過度擬合 ↔ 評測集污染、benchmark 飽和、pass^k | M |
| 8 | 把規矩寫成檔案：conventions、AGENTS.md 與 Skills／Conventions as Files: AGENTS.md and Skills | 反思 | C4, A2 | 規矩怎麼長出來、哪些寫了有用、哪些 agent 不遵守；各家 coding agent 的讀法差異 | M |
| 9 | 研究 ADR：結構化輸出 vs 自己解析／ADR: Structured Outputs vs Hand-Parsing | 研究 ADR | F2, C1 | 在 SDK 契約裡驗證 schema、失敗時怎麼處理 | M |
| 10 | 精選筆記：CaMeL 怎麼用傳統安全工程對付 prompt injection／Curated: CaMeL and Prompt Injection by Design | 精選筆記 | E2, E1 | 「我會怎麼套在自己的工具上」一段 | M |
| 11 | 讀 METR：能力翻倍很快，但驗收沒有跟上／Reading METR: Capability Doubles, Verification Lags | 反思 | D3, F1 | 長任務上「做完了但沒驗過」的案例（一般化） | S |
| 12 | 研究 ADR：便宜模型先跑、貴模型把關／ADR: Cheap Model First, Strong Model as Gate | 研究 ADR | F1, A3, B1, D3 | 「低成本挑問題、較強模型裁判」的流程；**反方證據**：METR 發現模型評審會高估強模型——所以裁判也需要可驗證的檢查，不能只靠模型判斷 | M |
| 13 | 我學到的 agent 十件事／Ten Things I Learned About Agents | 反思 | 全部 | 總結前面文章的索引文；文首寫「學習期間：2024 ～ 發佈月」，不把年份放進標題，避免過時 | M |
| R1 | Rust 學習日誌 1：所有權，從一個工程師的直覺出發／Rust Log 1: Ownership from an Engineer's Intuition | 學習日誌 | H1, H2, H3, H8, H9 | 為什麼學（Android／Linux 數據）、Book 前 6 章、Rustlings 卡關點、跟熟悉語言的直覺衝突 | S |
| R2 | Rust 學習日誌 2：用 trait 寫 SDK 契約／Rust Log 2: Traits as SDK Contracts | 學習日誌 | H1, H6 | 把既有 SDK 介面用 trait＋型別狀態重想一次，比較哪些錯誤能提前到編譯期 | M |
| R3 | Rust 學習日誌 3：用 Rust 重想 agent loop，型別系統逼我面對什麼／Rust Log 3: What Rust's Types Forced Me to Face in an Agent Loop | 學習日誌 | H4, H5, C1, A4 | async（Tokio）、`Result` 錯誤處理、serde 結構化輸出跟 Python 版的差異——寫「原本以為／實際上」，不寫步驟 | M |
| R4 | Rust 學習日誌 4：WebGPU 小遊戲，渲染層與模擬核心怎麼切／Rust Log 4: Splitting a WebGPU Game into Renderer and Rust Core | 學習日誌 | G1, G2, G3, G4 | **（合併原 12 與 R4）** 從 WebGL 移到 WebGPU 的取捨、遊戲邏輯搬進 Rust→Wasm、wgpu 退回 WebGL2 的考量、量測前後差異；重點是切分決策與量測結果 | L |
| R5 | Rust 學習日誌 5：並行回測引擎的第一版（可選）／Rust Log 5: A First Parallel Backtester | 學習日誌 | H7, I2 | 執行緒／rayon、可重現性、避免前視偏差 | L |

### 建議順序與節奏

- **節奏**：主線每 2 週 1 篇；Rust 日誌每 3–4 週 1 篇，穿插。主線 13 篇約 26 週，加上 Rust 日誌大約 6–7 個月。精選筆記（S）可在忙的週補位，維持不斷更。【推測：以兼職寫作的產能估】
- **建議順序**：1 → 3 → R1 → 2 → 4 → 6 → R2 → 7 → 5 → 8 → R3 → 9 → 10 → 11 → R4 → 12 → R5 → 13
  - 先寫親身經驗最多、最不需要新研究的（1、3、2），快速建立 Writing 區的內容與節奏；
  - 研究型 ADR（5、9、12）放中段，等讀物讀完；
  - 索引文（13）放最後。

### 誠實標日期

- **發佈日期＝真的寫完、發出的那天**，不回填。
- 可選欄位「學習期間（learned during）」：例如 `學習期間：2026-12 ～ 2027-01`。
- 引用會變的東西（規格版本、模型能力、價格）時，在文內寫「截至 YYYY-MM-DD」與版本號（例：MCP 2026-07-28）。
- 事後修正：保留原發佈日，加「更新於 YYYY-MM-DD：改了什麼」，不要悄悄改。
- 研究 ADR 加狀態欄：草稿／已決定／已被取代（附取代它的文章連結）。
- 標題避免寫年份範圍（例：13 篇不寫「2024–2026」），年份放在「學習期間」欄位。

---

## 4. 精選筆記的著作權與出處提醒

- **短引用、用自己的話**：原文只引真正需要的一兩句（加引號、標出處），其餘用自己的話重述並加上自己的觀點；不要整段翻譯或轉貼全文、圖表（圖表要嘛自己重畫並註明「依據 X 重繪」，要嘛只放連結）。
- **一定附連結與作者**：文首或文末列「來源：作者〈標題〉，發佈日期，URL」；從二手摘要得知的要標明是二手、並盡量回去讀原文。
- **加值才是精選筆記**：每篇至少要有「我的看法／我會怎麼用」一節，否則只是摘要。
- **法源參考**：台灣《著作權法》第 52 條（為報導、評論、研究等正當目的，在合理範圍內得引用已公開著作）、第 65 條（合理使用的判斷因素：目的、性質、引用的質與量、對市場的影響）、第 64 條（須明示出處）。https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=J0070017 【經典；非法律意見】
- **授權特別的來源**：有些部落格／論文用 CC 授權（CC BY 要署名、CC BY-NC 禁商用、CC BY-SA 要同樣授權），引用前看頁尾授權；arXiv 論文授權各篇不同。
- **不放私人資訊**：「我的經驗」段落一樣一般化描述、不寫私人專案名與本機細節。

---

## 5. 前 5 篇建議先寫

1. 一個 worktree 一個 agent／One Worktree per Agent（反思，M）
2. 精選筆記：Context engineering 五個要點／Curated: Five Takeaways on Context Engineering（精選筆記，S）
3. Rust 學習日誌 1：所有權／Rust Log 1: Ownership（學習日誌，S）
4. 閘門比 agent 數量重要／Gates Matter More Than Agent Count（反思，M）
5. 自己寫 agent loop 之後，我才懂框架在藏什麼／What Writing My Own Agent Loop Taught Me About Frameworks（反思，M）

---

## 6. 把關修正紀錄（2026-12-07）

依獨立把關審查（結論：通過但要修正）所做的變更：

| # | 修正 | 位置 |
|---|---|---|
| 1 | METR「約 27 小時」限定為「TH2 可驗證子集」，補 1.65 個月翻倍與「模型評審高估強模型」 | §1.1 |
| 2 | MCP `tools/list` 固定順序由「明文要求」改為「規格建議（SHOULD）」；補 `cacheScope`、MRTR 取代範圍、`ping`／SSE 續傳移除、DCR deprecated | §1.1、§1.2 |
| 3 | WebGPU 標題改「四大瀏覽器正式支援（各平台仍有缺口）」，補 Chrome Linux 仍在進行、Chrome Android 條件 | §1.4 |
| 4 | async closures 改為「同一版穩定，不受 edition 限制」 | §1.5 |
| 5 | Rust 調查擔憂改寫，百分比註明來自圖表／二手報導 | §1.5 |
| 6 | 篇數統一（合併後 18 篇＝13＋5） | §3 |
| 7 | Coding agent 由【推測】改【已查證】，附 Claude Code、Codex、Copilot coding agent、Gemini CLI 的官方來源與日期（本次自行查證） | §1.1 |
| 8 | Evals 刪除「部分二手」註記並補發布日；Martin Fowler 站文章改【已查證】並補作者 Korny Sietsma、2025-10-28 | §1.1、§2 E4 |
| 9 | Structured Outputs「失敗更嚴重」註明為 Willison 的觀察 | §1.2 |
| 10 | CaMeL 改「Google DeepMind 等（含 ETH Zürich）」；OWASP ASI 各條名稱標【推測，待核 PDF】 | §1.1 |
| 11 | 轉址 URL 改為最終網址（anthropic.com/research/…、agentskills.io/home、mara.nl/atomics/）；Hamel 改指向具體文章 | §1、§2 |
| 12 | 新增主題（每項本次自行查證；未查證者標【推測】）：推理模型（o1、DeepSeek-R1）、open-weight 版圖（AI Index 2025／2026 差距）、主要 coding agent、computer use 後續（Operator、OSWorld）、agent 記憶（MemGPT／Letta）、評測工具（τ-bench、Terminal-Bench、Inspect；promptfoo【推測】）、MCP 安全（tool poisoning、rug pull）、Rust async（Tokio、Async Book）、Comprehensive Rust、embedded（Embedded Rust Book、Embassy，列為非主線）、wgpu 與 rustwasm 封存 | §1、§2 |
| 13 | 原 12（WebGL→WebGPU）與 R4 合併為新 R4（渲染層／模擬核心切分） | §3 |
| 14 | 4、R3、R4 改寫成反思角度並加「防教學化規則」 | §3 |
| 15 | 索引文（原 14，現 13）標題拿掉年份，改用「學習期間」欄位 | §3 |
| 16 | ADR「便宜模型先跑」補 METR 反方證據 | §3 #12 |
| 17 | 「經典，未重抓」改為「經典，連結有效」（把關者已確認連結可開） | 全文 |
