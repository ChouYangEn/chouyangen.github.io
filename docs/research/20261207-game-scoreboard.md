> 日期：2026-12-07 · 狀態：調查完成，經獨立把關審查（通過、已修正）· 用途：小遊戲線上計分板的安全做法與選項，未實作

# 靜態作品集小遊戲的線上排行榜：安全選項研究

- 日期：2026-12-07｜狀態：研究稿（已依把關審查修正；只調查，沒有實作、沒有註冊）
- 前提：GitHub Pages 靜態網站、公開 repo、單檔 Canvas/WebGL 遊戲；本機不開入站埠；repo 裡不放密鑰；免費或接近免費；維護量要低。
- 標記：【已查證】附來源編號｜【推測】｜【待實測】｜【把關回報】＝把關者查到、本文作者沒有獨立再查

## 0. 一句話先講

**分數在玩家的瀏覽器裡算，所以一定能偽造。** 任何後端都只能讓偽造更費工、更容易被發現、損害有上限，沒辦法讓它不可能。所以設計目標是**損害有上限、能一鍵關掉**，而不是防作弊。【推測，業界共識】

## 1. 選項比較

| 選項 | 寫入怎麼驗證 | 攻擊者能做什麼 | 內容審核 | 費用／維護 | 有哪些鑰匙、放哪 |
|---|---|---|---|---|---|
| **A. 沒有後端**（本機最佳＋每日種子；可分享成績文字） | 不寫入任何伺服器 | 只能改自己的 localStorage。分享連結可以手改數字；前端簽章擋不住，因為密鑰會在前端。要伺服器簽才有意義，那就等於有後端了 | 不需要 | 0；幾乎不用維護 | 沒有 |
| **A2. 擁有者自己管的靜態榜**（玩家用表單或 email 交截圖，擁有者手動改 repo 裡的 JSON） | 擁有者本人看過才收 | 只能送假截圖，由擁有者判斷收不收 | 擁有者人工審 | 0 元、零攻擊面；要人工處理、會延遲 | 沒有新的鑰匙 |
| **B. Cloudflare Workers + D1 + Turnstile** | Worker 收具名 POST：檢查 Origin、在伺服器端用 siteverify 驗 Turnstile、速率限制、合理性檢查 | 用腳本送「看起來合理」的假分數（真人代解 CAPTCHA 很便宜）；洗版會被限流和每日總量擋住 | 不收自由文字；暱稱由伺服器產生 | Workers 免費 10 萬請求／日，每次請求 CPU 上限 10 ms【已查證 1,2】。D1 寫 10 萬列／日、讀 500 萬列／日、儲存 5 GB【已查證 1,9】。超額時：Workers 設 fail closed 會回 1027，fail open 則跳過 Worker【已查證 2】；D1 會回錯誤，UTC 00:00 歸零【已查證 9】。「不會扣款」是推論：文件只寫報錯，且免費帳號沒綁付款方式【推測】。維護量低 | Turnstile secret 和 HMAC secret 放 Worker secret；部署憑證二選一：`wrangler login` 會把 OAuth token 存在本機，或改用最小權限的 API token（建議）；Cloudflare 帳號要開 2FA |
| **C. Supabase**（Postgres + RLS + Edge Function） | Edge Function 驗證後用 service key 寫入；表格對 anon 只開 SELECT | 同 B；RLS 設錯的話，本來就公開的 anon key 可以直接寫表 | 同 B | 免費版 500 MB、Edge Function 50 萬次；**閒置 1 週會被暫停**【已查證 3】；維護量中等 | anon key 本來就公開；service_role key 只能放 Edge Function 環境變數，外洩等於整個資料庫可寫 |
| **D. Firebase**（Firestore rules + App Check） | 玩家瀏覽器直接寫 Firestore，靠 rules＋App Check | rules 寫錯就能任意寫；App Check 官方說只能降低濫用、不保證消除【已查證 4】。伺服器端邏輯要靠 Cloud Functions，**Spark 免費方案不能用**【已查證 5】 | rules 很難審字串，只能禁止名字欄位 | Spark：Firestore 每日寫 2 萬、讀 5 萬【已查證 5】；要伺服器邏輯就得升 Blaze（綁卡、按量計費），有帳單風險 | Firebase 網頁設定本來就公開 |
| **E. GitHub 當寫入佇列**（Issues／Actions） | 玩家要登入 GitHub 開 Issue；或在前端放 token（**絕不可**） | 公開 repo 誰都能開 Issue，會有垃圾 Issue 和髒話 | Issue 是自由文字，很難審 | 0 元；流程繞、延遲數分鐘 | 寫回 repo 需要 GITHUB_TOKEN 的 contents: write 權限，攻擊面就是作品集 repo 本身【推測】 |
| **F. 第三方排行榜／託管服務** | 各家不同，多數在前端放公開 key | 多數沒有伺服器端驗證，等於任意寫【推測】 | 常允許自由輸入名字 | **服務會消失有實例**：Val Town 2026-11-10 宣布收攤，12-10 變唯讀、2027-01-10 停止服務【已查證 10，次級來源】；Deno Deploy 官方頁寫 2027 年 4 月停止服務【已查證 11】 | 公開 key；資料在第三方手上 |
| **G. Netlify／Vercel／Fly 的函式＋外接資料庫**（例如 Upstash Redis） | 跟 B 同一套模式 | 同 B | 同 B | 要兩個帳號、兩份額度。Netlify 改成點數制，用完整個團隊的網站都暫停【把關回報】，所以別把主站搬過去。Fly 免費方案要綁卡，超額自動轉按量計費【把關回報】，排除。Upstash 免費每月 50 萬次指令、不綁卡【把關回報】，可用，但不比 D1 好 | 函式的環境變數、資料庫連線字串 |

**防作弊能做到哪**（適用 B/C/G）【推測】
- 合理性檢查（分數上限、每秒最多得分、遊玩時間下限）：擋得住「改成 999999」這種粗糙作弊。
- 開局權杖（記開局時間、只能用一次）：擋「沒玩就交分數」，也擋重送。
- 重播驗證（送輸入紀錄，由伺服器重算）：效果最好，但遊戲邏輯要做成確定性、還要能在伺服器重跑，單檔小遊戲不划算；而且擋不住機器人真的玩出來的分數。
- 結論：做前兩項；另外由擁有者把分數上限訂成自己實測最高分的幾倍，並且可以刪單筆。

## 2. 威脅模型與對策（以 B 為準）

| 威脅 | 會發生什麼 | 對策 |
|---|---|---|
| 分數偽造 | 榜首被灌假分數 | 合理性檢查＋開局權杖＋分數上限；榜單每日重置，假分數只活一天；可以刪單筆 |
| 洗版／DoS | 大量假紀錄、吃掉額度 | Turnstile 權杖 5 分鐘有效【已查證 6】＋速率限制＋自己在 D1 記每日總寫入、超過就拒收 |
| **灌爆開局端點 `/v1/start`** | 如果每次開局都寫 D1，無限開局可以吃光每天 10 萬筆寫入，當天全站榜單失效 | `/start` **不寫資料庫**，改發無狀態的 HMAC 權杖（用 Worker secret 簽遊戲 id、開局時間、nonce），交分數時才記「這個 nonce 用過了」【建議】；備案是 `/start` 也驗 Turnstile 並限流 |
| 重送權杖 | 同一局交好幾次 | 權杖綁遊戲 id、設到期時間；用**原子操作**保證只用一次（nonce 設唯一索引，或 `UPDATE … WHERE used=0` 後看影響幾列）。Turnstile 的防重送是最終一致，間隔很短的重送可能都會過，不能拿來保證只用一次【已查證 6】 |
| 速率限制失準 | 限流不嚴 | Rate-limit binding 只有 10／60 秒兩種視窗，是近似值、各機房各算各的；官方**不建議用 IP 當 key**，因為很多人可能共用一個 IP【已查證 7】。key 改用「HMAC(每日鹽, IP)」再加上 session nonce；要嚴格限流就用 Durable Objects 或 D1 計數。免費方案能不能用 binding【待實測】 |
| 名字 XSS／髒話 | 頁面被插腳本或冒犯文字 | **完全不收文字**：伺服器從固定清單產生暱稱（形容詞＋動物）；前端只用 `textContent` 顯示；回應用 `application/json` |
| 讀取額度被吃光 | 換參數繞過快取，吃掉每天 500 萬列讀取 | `GET /v1/top`：`game` 用白名單、`day` 只接受最近 30 天、只回前 N 名；用 Cache API 快取 60 秒 |
| CSRF | 不適用：API 不用 cookie 或任何身分憑證 | 明文規定**永遠不加 cookie session**；寫入只認 Turnstile＋權杖 |
| Turnstile 被繞過或設錯 | 機器人通過驗證 | **測試用的 secret 不管給什麼都會過**：要確認正式環境用的是正式 secret，並在測試裡確認亂給權杖時 siteverify 回 `success=false`【把關回報】。要比對 `hostname` 和 `action`【已查證 6】；回應有 `error-codes` 就拒收（fail closed） |
| 額度耗盡／帳單 | 服務停擺或被扣錢 | 只用免費方案、不綁卡；Worker route 設 fail closed；排除會自動轉計費的方案（Blaze、Fly） |
| 金鑰外洩 | secret 被冒用 | repo 裡零密鑰（Turnstile site key 本來就公開）；secret 只放在 Worker secret；外洩就換新的 |
| 帳號被盜 | Worker 或資料被改 | Cloudflare、GitHub 開 2FA（最好用硬體金鑰）；部署用最小權限的 API token（只給 Workers＋D1 編輯權限），用完就撤銷或設到期 |
| 個資／隱私 | IP 雜湊可以被暴力還原（IPv4 只有約 43 億個） | 不存原始 IP 和 UA。限流用的雜湊要用 HMAC(secret, 每日換的鹽)，最多留一天。頁面放一段簡短的隱私說明：用了 Turnstile、存了什麼、存多久。每日榜保留 30 天，到期由 Cron 自動刪除 |
| 擁有者電腦 | — | 全部跑在雲端，本機不開埠。`wrangler login` 會在本機短暫開一個回呼埠（可能是 8976），只綁 localhost、登入完就關【待實測】。用 API token（`CLOUDFLARE_API_TOKEN`）就完全不開埠【建議】 |

## 3. 建議（給這位擁有者）

**階段 0（現在就做，約 0.5–1 天）**：每個遊戲存本機最佳成績，加上「每日種子」（以日期為亂數種子，同一天所有人玩同一關）；另有「複製成績文字」按鈕，純文字、不當證明用。零後端、零風險。

**階段 0.5（選做，約 0.5 天）**：擁有者自己管的靜態榜。repo 裡放一份 `leaderboard.json`，擁有者看過截圖才手動加；在一般作品集的流量下，人工量可以接受。

**階段 1（有需要才做，約 3 天加 1 天測試）**：Cloudflare Workers + D1 + Turnstile，最小權限設計：
1. **具名動作只有兩個 POST**：`POST /v1/start` 回無狀態的 HMAC 開局權杖，不寫資料庫；`POST /v1/score` 帶遊戲 id、分數、開局權杖、Turnstile 權杖。其他路徑一律 404。
2. **公開讀取唯讀**：`GET /v1/top?game=x&day=YYYY-MM-DD`，參數有範圍限制、只回前 N 名、快取 60 秒。這是唯讀查詢，跟「會改狀態的動作用 POST」的規則不衝突。
3. **伺服器端驗證**：遊戲 id 白名單；分數是整數且不超過上限；檢查權杖簽章和到期時間；遊玩時間要合理；nonce 用原子操作確保只用一次；用 siteverify 驗 Turnstile，並比對 hostname 和 action。
4. **檢查 Origin，CORS 只允許作品集網域**：擋得住別的網頁盜用，擋不住腳本，所以 Turnstile 還是要。
5. **限流**：key 用 HMAC 處理過的 IP 加 nonce；另外在 D1 記「今日總寫入」上限（例如 2,000 筆），超過就拒收。
6. **不收任何自由文字**：暱稱由伺服器產生；不存原始 IP 和 UA；資料保留 30 天；附隱私說明。
7. **開關**：手動總開關用 Worker 環境變數 `WRITES_ENABLED`，要改就重新部署或到儀表板改。排程開關因為 Cron **改不了環境變數**，旗標要放 D1 或 KV 的一列，由 Cron Trigger 改它，Worker 每次請求都讀這個旗標【待實測】。
8. **管理**：不做網頁管理介面，要刪單筆就用 `wrangler d1 execute`（搭配最小權限的 API token）。

**為什麼不選其他**：Supabase 閒置 1 週會暫停；Firebase 要伺服器邏輯得綁卡；GitHub 佇列會把作品集 repo 本身變成攻擊面；第三方服務多半沒有伺服器端驗證，也可能收掉（Val Town、Deno Deploy 都有實例）；Netlify 和 Fly 有暫停或計費風險。

## 4. 要擁有者決定的事（一件一題）

1. **要不要線上榜？** (a) 只做階段 0【建議先做】 (b) 階段 0 加 0.5 的人工靜態榜 (c) 之後再做階段 1
2. **後端選哪家？** (a) Cloudflare Workers + D1 + Turnstile【建議】 (b) Supabase (c) 先不決定
3. **暱稱怎麼來？** (a) 伺服器隨機產生、不能改【建議】 (b) 從固定清單挑 (c) 自由輸入（不建議）
4. **榜單多久重置？** (a) 每日，配每日種子【建議】 (b) 每週 (c) 永久
5. **要不要每天自動關閉寫入？** (a) 不用，靠總量上限＋手動開關【建議】 (b) 要，旗標放 D1，由 Cron 每天開關
6. **要不要儀表板？** (a) 不做【建議】 (b) 做唯讀統計頁，只讀公開的 GET

## 後續（2026-12-07）

- 階段 0 已做，另外加了「玩家自己打的名字」，但**只存在玩家自己的瀏覽器**、不送出去，所以第 3 題「暱稱怎麼來」對線上榜仍然有效（建議照舊是伺服器產生）。
- 有人問「去後端看某人今天玩了什麼、幫她改名字」：做不到，因為沒有後端，每個人的紀錄只在自己的瀏覽器。要做到就得先有階段 1。

## 來源
1. https://developers.cloudflare.com/workers/platform/pricing/
2. https://developers.cloudflare.com/workers/platform/limits/
3. https://supabase.com/pricing
4. https://firebase.google.com/docs/app-check
5. https://firebase.google.com/pricing
6. https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
7. https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
8. Turnstile 免費（每帳號 20 個 widget、每個 widget 10 個網域）：https://developers.cloudflare.com/turnstile/plans/
9. https://developers.cloudflare.com/d1/platform/pricing/
10. Val Town 收攤（次級來源；官方公告在 blog.val.town/winding-down）：https://runtimewire.com/article/val-town-winding-down-steve-krouse
11. https://deno.com/deploy/pricing

## 把關修正紀錄（2026-12-07）
- 標記：「不扣款」改成【推測】，並補上 fail open／fail closed 的差別；D1 超額行為從【待實測】改成【已查證】；wrangler 那條補上回呼埠【待實測】和 API token 的替代做法。
- 實作：緊急開關改成環境變數當手動開關、排程旗標放 D1／KV 由 Cron 改；`/v1/start` 改發無狀態 HMAC 權杖；nonce 用原子操作只用一次。
- 威脅模型新增：灌爆開局端點、重送權杖、限流 key 不用原始 IP、IP 雜湊改成 HMAC＋每日鹽、GET 參數範圍限制＋快取、CSRF 不適用的說明、隱私說明＋30 天保存、Turnstile 測試 secret 檢查、Worker CPU 限制、部署用最小權限 API token。
- 選項新增：A2 擁有者自己管的靜態榜（並排進階段 0.5）；F 列補上 Val Town、Deno Deploy 收攤的實例（本文作者已查證）；G 列補上 Netlify 暫停、Fly 綁卡自動計費、Upstash（標【把關回報】）。
- 鑰匙欄補上：HMAC secret、wrangler OAuth token 或 API token。
