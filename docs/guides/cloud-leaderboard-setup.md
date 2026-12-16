> 日期：2026-12-16 · 狀態：程式寫好、測試通過，**還沒部署**（要你自己開帳號）· 標記：【已查證】有來源｜【待實測】要你部署後確認｜【推測】

# 小遊戲線上計分板：從零開始架設（Cloudflare，免費）

這份是給「沒架過後端」的人看的一步一步教學。做完以後，每個小遊戲的計分板會多一個「線上」分頁，大家可以看到今天全世界的前 20 名；
**沒做之前什麼都不會變**：網站照樣只有「這台裝置」的計分板，也不會對任何伺服器發出請求。

- 後端程式：`cloud/leaderboard/`（`leaderboard.js` 是邏輯、`worker.js` 是入口、`schema.sql` 是資料表、`wrangler.toml.example` 是設定範例）
- 網站這一側：`games/shared/online.js`（只有在設定填好時才會動）、`games/shared/leaderboard-config.js`（**你最後要填的兩個值**）
- 為什麼選 Cloudflare、威脅模型：`docs/research/20261207-game-scoreboard.md`

## 0. 先知道它怎麼運作（一分鐘）

```
玩家的瀏覽器                                Cloudflare Worker（你的小後端）           D1（資料庫）
1. 開局 ─ POST /v1/start ───────────────▶ 用密鑰簽一張「開局權杖」回傳（不寫資料庫）
2. 玩完 ─ Turnstile 確認是真人（通常看不到）
        ─ POST /v1/score（分數＋權杖＋Turnstile）▶ 檢查一長串（見第 9 節）──────────▶ 存一筆
3. 看榜 ─ GET /v1/top?game=… ───────────▶ 今天前 20 名（快取 60 秒）◀──────────── 讀
```

- 暱稱是伺服器從「形容詞＋動物」清單挑的（例如「快樂的水獺」），**玩家不能打字**，所以不會有髒話或惡意程式碼上榜。同一台裝置永遠是同一個暱稱。
- 不存 IP、不存瀏覽器資訊、不用 cookie、沒有帳號；紀錄 30 天後自動刪除。

## 1. 需要準備什麼

| 東西 | 說明 |
|---|---|
| Cloudflare 帳號 | 免費方案，註冊不用綁信用卡【已查證，研究文件來源 1、8】。**請開兩步驟驗證（2FA）**。 |
| Node.js | 你跑 studio 已經裝了（22 以上）。用它附的 `npx` 執行 Cloudflare 的命令列工具 `wrangler`，不用另外安裝什麼。 |
| 大約 30–45 分鐘 | 第一次做。 |

以下命令都在 repo 根目錄、用 **PowerShell**（Windows）執行；macOS／Linux 把 `$env:X="..."` 換成 `export X="..."`。

## 2. 建立 Turnstile（擋機器人的驗證）

1. 登入 Cloudflare 儀表板 → 左邊 **Turnstile** → **Add widget**。
2. Widget name：`games-leaderboard`；Hostname：`chouyangen.github.io`（想在自己電腦測，再加 `localhost`【待實測：Turnstile 是否接受 localhost】）。
3. Widget Mode：**Managed**（程式裡設成「需要時才出現」，大部分玩家完全看不到）。
4. 建好後會看到兩個值：
   - **Site Key**（`0x4AAAA…` 開頭）：公開的，等一下填進網站。
   - **Secret Key**：**秘密**，只放進 Worker（第 5 步），絕對不要貼到 repo、聊天或截圖裡。

## 3. 建一把權限最小的 API token（不用 `wrangler login`）

`wrangler login` 會在你電腦開一個暫時的登入回呼埠；改用 API token 就完全不開埠，也能隨時撤銷。

1. 儀表板右上角頭像 → **My Profile** → **API Tokens** → **Create Token** → **Create Custom Token**。
2. Permissions 加三條：`Account` → `Workers Scripts` → `Edit`；`Account` → `D1` → `Edit`；`Account` → `Account Settings` → `Read`。
3. Account Resources：只選你自己的帳號。TTL（有效期限）：設一個月左右，到期再做一把。
4. 建好後複製 token（只會顯示一次），以及儀表板右側的 **Account ID**。在 PowerShell：

```powershell
$env:CLOUDFLARE_API_TOKEN="貼上 token"
$env:CLOUDFLARE_ACCOUNT_ID="貼上 Account ID"
npx wrangler@latest whoami        # 看到你的帳號就成功了
```

這兩個值只放在這個 PowerShell 視窗裡，關掉就沒了；不要寫進任何檔案。

## 4. 建資料庫、套用資料表

```powershell
cd cloud\leaderboard
copy wrangler.toml.example wrangler.toml      # wrangler.toml 已列在 .gitignore，不會被 git 加進去
npx wrangler@latest d1 create games-leaderboard
```

命令會印出一段含 `database_id = "…"` 的設定，把那串 id 貼到 `wrangler.toml` 的 `database_id`。然後：

```powershell
npx wrangler@latest d1 execute games-leaderboard --remote --file=schema.sql
```

## 5. 放入兩個秘密

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"   # 產生一串亂碼，複製它
npx wrangler@latest secret put TOKEN_SECRET          # 貼上剛剛那串亂碼（簽開局權杖、雜湊裝置 id 用）
npx wrangler@latest secret put TURNSTILE_SECRET      # 貼上第 2 步的 Secret Key
```

- 程式會**拒絕** Cloudflare 公開的測試用 secret（`1x0000…AA` 那種，什麼都會過），除非另外設 `ALLOW_TEST_SECRET=true`。正式環境不要設。
- `TOKEN_SECRET` 少於 32 個字元時整個寫入功能會關著（fail closed）。

## 6. 部署

```powershell
npx wrangler@latest deploy
```

成功會印出網址，例如 `https://games-leaderboard.<你的子網域>.workers.dev`。這就是 **endpoint**。
`wrangler.toml` 也同時設好每天 03:17（UTC）的清理排程。

## 7. 先用命令列試一下

```powershell
curl.exe "https://games-leaderboard.<你的子網域>.workers.dev/v1/top?game=snack-train"
# 應該回 {"ok":true,"game":"snack-train","day":"…","entries":[]}

curl.exe -X POST -H "content-type: application/json" -d "{\"game\":\"snack-train\"}" https://games-leaderboard.<你的子網域>.workers.dev/v1/start
# 應該回 403 {"ok":false,"error":"origin"}：沒有從你的網站來的請求一律拒絕，這是對的
```

## 8. 打開網站這一側

編輯 `games/shared/leaderboard-config.js`，填兩個值（都是公開的，可以進 repo）：

```js
endpoint: 'https://games-leaderboard.<你的子網域>.workers.dev',
turnstileSiteKey: '0x4AAAA…',
```

commit、push，等 GitHub Pages 更新（一兩分鐘）。用手機和電腦各玩一局：結算卡會出現「線上今日第 n 名 · 快樂的水獺」，計分板多一個「線上」分頁。

**想先在自己電腦測**（選做）：`origins` 加 `'http://localhost:8000'`，`wrangler.toml` 的 `DEV_ORIGIN = "http://localhost:8000"`、`TURNSTILE_HOSTNAMES` 加 `localhost`，重新 deploy，
用 `node tools/serve.mjs` 開 `http://localhost:8000/games/snack-train/`。測完**記得把這三個都拿掉再 deploy**。

## 9. 防作弊做到哪（以及做不到的）

每一筆分數要依序通過這些才會被收下，任何一關失敗就拒收，**沒有一關是「出錯就放行」**：

1. 來源（Origin）必須是 `https://chouyangen.github.io`。
2. 總開關開著（`WRITES_ENABLED` 和資料庫裡的 `writes` 旗標）。
3. 開局權杖是伺服器簽的、是這個遊戲的、沒過期（4 小時）、而且**離開局已經過了這個遊戲最短的一局時間**（例如接住小星星一局 75 秒，60 秒內交分數一律不收）。
4. 分數是整數、不超過這個遊戲的上限；時間賽的時間在合理範圍、而且不能比實際經過的時間還長。
5. 這台裝置沒被封鎖；今天全站總量沒超過上限（預設 2,000 筆）；同一個來源沒超過限流（每 10 分鐘 30 筆、每天 300 筆）。
6. Turnstile 驗證通過，而且回報的網域、動作（`score`）、綁定的 nonce 都對得上。
7. 這張權杖沒用過（資料庫一次 INSERT 決定，不可能用兩次）。

**誠實說，擋不住的**：分數是在玩家的瀏覽器裡算的，所以會寫程式的人一定能偽造一個「看起來合理」的分數
（照規矩開局、等夠久、自己點 Turnstile、送一個上限以內的數字）。後端能做的是讓作弊**很費工、損害有上限、看得到、刪得掉**：
每天榜單重置、每台裝置只算最好的一筆、有總量上限、你可以刪單筆和封鎖裝置。換手機或清掉瀏覽器資料就是新裝置，封鎖只是擋一下。
真正防得住的做法是「把整局的操作送上去、伺服器重算一次」，這些單檔小遊戲不划算。

### 調整上限（建議做）

`cloud/leaderboard/leaderboard.js` 最上面的 `GAMES` 表：先用很寬的值（點數遊戲上限 100 萬），等你知道自己的最佳分數，把 `cap` 改成大約 3 倍；
也可以設 `perSec`（每秒最多得幾分）和 `minSec`（最短一局幾秒）。改完 `npx wrangler deploy`。新增遊戲時兩邊都要加（`games/shared/scores.js` 和這裡），測試會檢查兩邊一致。

## 10. 日常管理

所有命令在 `cloud\leaderboard` 資料夾、設好第 3 步的兩個環境變數後執行。

**看今天某遊戲的前幾名**

```powershell
npx wrangler@latest d1 execute games-leaderboard --remote --command "SELECT id, game, score, t, nick, player, datetime(at/1000,'unixepoch') FROM scores WHERE game='snack-train' AND day='2026-12-16' ORDER BY score DESC LIMIT 20"
```

**刪掉作弊的一筆、封鎖那台裝置**

```powershell
npx wrangler@latest d1 execute games-leaderboard --remote --command "DELETE FROM scores WHERE id=123"
npx wrangler@latest d1 execute games-leaderboard --remote --command "INSERT OR IGNORE INTO banned VALUES ('貼上那筆的 player', 0)"
```

榜單有 60 秒快取，刪掉後最多一分鐘才看得到變化。

**暫停收分數（緊急開關）**，三種擇一：

1. 最快、不用重新部署：`npx wrangler@latest d1 execute games-leaderboard --remote --command "INSERT OR REPLACE INTO flags VALUES ('writes','off')"`；恢復：`DELETE FROM flags WHERE k='writes'`。
2. 儀表板 → Workers → games-leaderboard → Settings → Variables：`WRITES_ENABLED` 改成 `false`。
3. 整個下線：把 `leaderboard-config.js` 兩個值清空再 push，網站就回到「只有這台裝置」，不會再連任何伺服器。

暫停時看榜還是可以，網站上會寫「線上榜暫停收分數」。

**換密鑰**（懷疑外洩時）：重做第 5 步的 `secret put`；換 `TOKEN_SECRET` 會讓所有人的暱稱換一個，舊的開局權杖也全部失效。

## 11. 費用與額度

| 項目 | 免費額度 | 這個榜大概用多少 |
|---|---|---|
| Workers 請求 | 每天 10 萬次【已查證，研究來源 1】 | 每局約 3 次（開局、交分數、偶爾看榜） |
| D1 寫入 | 每天 10 萬列【已查證，研究來源 9】 | 每筆分數約 5 列；總量上限 2,000 筆 → 最多約 1 萬列 |
| D1 讀取 | 每天 500 萬列 | 看榜有 60 秒快取 |
| D1 儲存 | 5 GB | 30 天的紀錄遠小於 1 MB |
| Turnstile | 免費【已查證，研究來源 8】 | — |

超過免費額度時 Cloudflare 是**回錯誤**，不是扣款（免費帳號沒綁卡）【推測，研究文件同樣標推測】。遊戲本身完全不受影響，只是當天線上榜收不到分數。
有人狂打 `/v1/start` 會吃掉 Workers 的請求額度（它不寫資料庫，吃不到 D1）；要再加一層，得把 Worker 掛在你自己的網域上才能用 Cloudflare 的 WAF 限流規則，`workers.dev` 網址不行【推測】。

## 12. Google 有沒有可以用的？

你問過能不能用 Google。答案：**可以做，但都比 Cloudflare 弱，不建議當主力。**

### Firebase（Firestore + Security Rules + App Check，免費的 Spark 方案）

- 免費額度：Firestore 每天寫 2 萬、讀 5 萬、刪 2 萬、存 1 GiB【已查證：firebase.google.com/docs/firestore/quotas、firebase.google.com/pricing】；App Check 在 Spark 方案可用【已查證：pricing 頁列為免費產品】。
- **問題在於沒有自己的後端**：Spark 方案不能用 Cloud Functions（要升 Blaze、綁卡、按量計費）【已查證於研究文件，2026-12-07】。所以玩家的瀏覽器是**直接寫資料庫**，只能靠 Security Rules 把關。
- Rules 能做到：檢查欄位型別和分數範圍、遊戲白名單、`request.time` 是伺服器時間、配合匿名登入綁定使用者，甚至可以要求「先建一筆開局文件、過 N 秒後才能寫分數」。
- Rules 做不到或很難：**沒有限流**（每秒寫多少、每天總量都管不了，額度可以被一個人吃光）、沒辦法在伺服器產生暱稱（只能讓瀏覽器從清單挑，再用 rules 檢查在清單裡）、
  App Check（reCAPTCHA）官方也說只能「降低」濫用【已查證，研究來源 4】、rules 寫錯一行就變成任何人都能寫。也沒有像 Worker 這樣一個地方把所有檢查集中、寫測試。
- 適合：如果你之後本來就要用 Firebase 做別的東西（登入、雲端存檔）。

### Google Apps Script + Google 試算表

- 做法：在試算表寫一個 `doPost` 網頁應用程式，遊戲把分數 POST 過去，寫成一列。完全免費、看資料就是看試算表，很直覺。
- 限制：同時執行最多 30 個、每次執行最多 6 分鐘【已查證：developers.google.com/apps-script/guides/services/quotas】；配額每 24 小時重算，而且 Google 寫明配額「可能隨時變動、不另通知」。網頁應用程式每天能接多少次沒有官方數字【待查證】。
- 防作弊很弱：網址是公開的、沒有 Turnstile 之類的真人驗證可以在伺服器端確認（要自己用 UrlFetch 去打 reCAPTCHA，又吃配額）、沒有原子操作（同時兩筆寫入可能互相蓋掉，要自己用 LockService）、
  回應很慢（常常 1–3 秒）、而且瀏覽器跨網域呼叫 Apps Script 會被轉址，要用特殊寫法。試算表被灌爆了也只能手動清。
- 適合：只給朋友圈玩、你願意每天看一下表格的小活動。

### 結論

| | Cloudflare（已做好） | Firebase Spark | Apps Script + 試算表 |
|---|---|---|---|
| 綁卡 | 不用 | 不用（要 Functions 就得綁） | 不用 |
| 伺服器端檢查 | 完整（第 9 節全部） | 只有 Rules | 有，但要自己寫、很慢 |
| 真人驗證 | Turnstile，伺服器確認 | App Check（只能降低） | 難 |
| 限流／每日總量 | 有 | 沒有 | 要自己寫 |
| 一鍵關掉 | 有（三種） | 改 rules | 停用部署 |
| 這個 repo 的程式 | 已寫好、有測試 | 要重寫 | 要重寫 |

**建議：用 Cloudflare。** Google 的兩條路都能做出「可以記分數的榜」，但「不容易被駭、可以收拾」這兩點，你的要求只有 Cloudflare 這套做得到，而且程式已經在 repo 裡、測過了。

## 13. 隱私說明（網站上已經寫在「線上」分頁）

線上榜只存分數、遊戲、日期、一個自動產生的暱稱，以及一個用秘密金鑰雜湊過的裝置代號（還原不回原本的代號）；不存名字、IP 或帳號；30 天後刪除。
送出前用 Cloudflare Turnstile 確認不是機器人。玩家可以在「線上」分頁把「把我的分數送到線上榜」關掉。
玩家在本機打的名字**不會**上傳；分享成績卡時名字是印在圖片上、由玩家自己決定要不要分享。

## 部署後請你確認（【待實測】清單）

- [ ] 手機（iOS Safari、Android Chrome）玩一局，結算卡出現線上名次；Turnstile 大部分時候看不到。
- [ ] 打開開發者工具確認：設定清空時，遊戲頁沒有任何對 `workers.dev` 或 `challenges.cloudflare.com` 的請求。
- [ ] 隔天 03:17 UTC 後，`SELECT COUNT(*) FROM rate` 前天的列有被清掉。
- [ ] 用 `flags` 暫停後，網站顯示「線上榜暫停收分數」，恢復後又能收。
