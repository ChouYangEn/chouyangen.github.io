# 作品展示卡（showcase card）樣板

首頁 Stage 3「挑幾件做過的東西給你看看」那兩張卡是**正式的展示樣板**。之後要展示任何作品，都用這兩種，只加資料、不另寫版面。

程式：`layout/chapters.js` 的 `showcaseIntro(site, p)` 與 `showcaseBleed(site, p)`；樣式：`layout/chapters.css` 的 `.big`、`.shot-tile`（各主題的微調在 `layout/themes.css`）。資料：`data/lab-projects.json`。

## 兩種卡

| | 介紹卡 `intro`（現在：SYNOX） | 滿版卡 `bleed`（現在：順打輸入法） |
|---|---|---|
| 樣子 | 白底大卡：左上 logo＋標題＋類別·年份，下面簡介、標籤、按鈕（打開／原始碼／深潛）；右邊一張大圓角截圖（有 `preview` 就播短片） | 深色卡：截圖鋪滿當背景（左側漸層淡出），上面疊類別、標題、簡介、「打開」 |
| 佔位 | 2 欄 × 2 列 | 2 欄 × 1 列 |
| 適合 | 主力作品、要讓人讀完一段話再決定要不要點；有深潛、有原始碼 | 介面本身就好看、一張圖就說得清楚的作品；點下去就是去用 |
| 手機 | 截圖藏起來，只留文字與按鈕 | 截圖移到上方，文字在下 |

在哪裡用：首頁精選（`focus: true` 的前兩件，第一件 intro、第二件 bleed；作品可用 `showcase` 指定）、合集作品頁裡「有真截圖」的成員（例如 PersonalToolZoo 的 Git Helper Pro，用 bleed）。

作品頁（`gallery.html`）的作品牆用的是小卡，不是這兩種；但同一條規則：**有 `cover` 的小卡最上面放那張真截圖（滿版、不淡化），標誌在下面；沒有 `cover` 就只有標誌。**
小遊戲的 `cover` 是遊戲畫面截圖 `assets/games/<代號>.webp`，遊戲總覽 `games/` 的卡片用的也是它（一張圖、寫在資料一個地方）。

## 需要的資料

| 欄位 | intro | bleed | 說明 |
|---|---|---|---|
| `title`、`summary`（中英） | 必要 | 必要 | 簡介一到兩句；bleed 只放得下兩三行 |
| `icon` | 必要 | — | **作品自己的標誌**，見下 |
| `cover` | 建議 | 必要 | **真的介面截圖**（webp、寬 1200–1600、`deviceScaleFactor 2` 拍）。沒有時畫一張字母圖，bleed 會變得很空，所以沒有截圖就不要用 bleed |
| `preview` | 選填 | — | 短片；intro 的右邊會播 |
| `tags` | 建議 | — | 三個以內 |
| `repo` | 選填 | — | 有就出現「原始碼」 |
| `deep` | 選填 | — | 有就出現「深潛」 |
| `showcase` | 選填 | 選填 | `"intro"` 或 `"bleed"`，只在首頁精選時改變預設 |

合集成員（`members[]`）的欄位：`slug`、`title`、`summary`、`url`、`icon`，選填 `image`（真截圖，等同 `cover`）、`version`、`tags`、`download`（該工具在 GitHub 的發佈頁，`https://`；作品頁會把有 `download` 的工具集成一排「下載」按鈕）。`version` 要跟發佈頁的版本一致。

### `icon`：作品的臉

三種寫法，`node tools/check-site.mjs` 會檢查：

```jsonc
"icon": "assets/icons/synox.svg"                         // logo 檔：.svg / .png / .webp
"icon": { "glyph": "順", "fg": "#2255D6", "bg": "#FFFFFF" } // 一到兩個字＋顏色（fg 預設白）
// 不寫：標題第一個字，底色由代號固定挑一個（core 的 iconColor）
```

## 要與不要

- **要**：icon 用作品自己的 logo 或吉祥物（SYNOX 的 S、順打的藍色「順」鍵帽）；沒有 logo 就寫 `glyph` 配作品的主色。
- **要**：`cover`／`image` 是真的介面截圖。只有桌面程式、拍不到又沒有現成圖時，就不放截圖，只用 icon 和小卡。
- **不要**：把截圖縮小當 icon（檢查會擋 `assets/covers/` 與 `media/` 底下的檔案當 icon）。
- **不要**：假造截圖（畫一個看起來像介面的圖）、截圖裡有本機路徑、帳號、私人專案名稱。
- **不要**：為了有東西可拍，攔下工具的後端回應、塞自己編的假狀態（版本號、「ffmpeg ✓」、存檔位置）。曾經發生過一次，已換掉。
- **怎麼拍真截圖**：跑真的程式（網頁型：開在 127.0.0.1 的空 port，用乾淨的暫存 profile 的無頭瀏覽器；桌面型：載入它的真實主程式、只截它自己的視窗），資料用中性的範例檔或公開 repo，存檔位置改成像 `C:\Videos` 這種不帶使用者名稱的路徑；webp、約 1280 寬、約 150KB 以下。畫面上的每個數值都必須是程式真的算出來的。
- **不要**：為一件作品另寫一種卡。需要新變體時先改這份文件，再改 `chapters.js`。
- 一頁最多一張 intro＋一張 bleed 當重點；其餘用小卡（`miniTile`、作品牆的 tile），頁面才不會太重。
