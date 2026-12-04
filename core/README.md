# 內容與畫面分開

- `data/site.json`：個人介紹、選單、經歷、介面文字（中英）
- `data/lab-projects.json`：作品清單
- `core/site.js`：讀內容、雙語、經歷、Gallery、開啟作品、捲動位置（沒有樣式）
- `core/gallery.js`、`core/journey.js`：上面用到的純邏輯（不碰畫面，`node --test` 測得到）
- `lab/<版型>/`：只有畫面，內容一律從 core 拿

```js
import { loadSite, createGallery, linkAttrs, el, animate, reducedMotion } from '../../core/site.js';

const site = await loadSite();            // name github photo intro about tracks journey journeyGroups pages projects featured categories
site.onLang(() => { /* render，用 site.t(...) 取文字 */ });
site.toggleLang();                        // 留在同一頁；也支援 ?lang=en

const gallery = createGallery(site, ({ items, counts, shown, total, state, tags }) => { /* render */ });
gallery.set({ q: 'python', category: 'tool', tag: '', sort: 'name' });  // 給要改的欄位就好
gallery.reset();

el('a', linkAttrs(site, project), site.t(project.title));
el('a', linkAttrs(site, project.repo), site.t('source'));   // 也可以給網址字串
```

- HTML 裡可以寫 `<span data-t="featured"></span>`，換語言時自動更新。
- `photo` 是 `null` 代表待補，畫面要顯示 `site.t('photo')`。
- `cover` 是 `null` 時由版型自己畫一張。
- 作品的 `url`、`cover` 已經轉成完整網址，不用自己補路徑。

## 經歷（journey）

`data/site.json` 裡有兩個欄位：

```jsonc
"tracks": [                                   // 分類，網站照這個順序分組
  { "id": "education", "label": { "zh": "學歷", "en": "Education" } },
  { "id": "experience", "label": { "zh": "經歷", "en": "Experience" } },
  { "id": "competition", "label": { "zh": "比賽", "en": "Competitions" } }
],
"journey": [
  {
    "id": "education-1",                      // 小寫英文、數字和 -，不能重複
    "track": "education",                     // 要是 tracks 裡的 id
    "title": { "zh": "…", "en": "…" },        // 一定要填
    "org": { "zh": "…", "en": "…" },          // 學校／公司／主辦單位，可以是 null
    "from": "2019-09",                        // "YYYY" 或 "YYYY-MM"，不知道就 null
    "to": "now",                              // 同上，或 "now"（至今）；只有一個時間（例如比賽）就只填 from
    "summary": { "zh": "…", "en": "…" },      // 可以是 null
    "details": [{ "zh": "…", "en": "…" }],    // 一條一件事，可以是空的
    "link": "https://…",                      // 可以是 null
    "placeholder": false                      // true：還沒有真的資料，畫面要標成待補
  }
]
```

```js
site.tracks                // [{ id, label }]，照 tracks 的順序
site.journey               // 全部經歷，已排好：照 tracks 的順序，同一類裡新的在前（看結束時間，沒有就看開始時間），沒有時間的放最後
site.journeyGroups         // [{ track, entries }]：已分好組，沒有內容的分類也在（entries 是空的）
site.period(entry)         // 目前語言的時間文字：「2019 – 2023」「2021 年 9 月 – 至今」「Sep 2021 – Present」；沒有時間回傳 null
```

- `org`、`summary`、`link`、`period(entry)` 是 `null`，或 `placeholder` 是 `true`，代表待補，畫面要顯示 `site.t('todo')` 之類的待補樣子。
- 中英文要兩個都填，或兩個都空著（`null`）；開始時間不能晚於結束時間。`node tools/check-site.mjs` 和 studio 存檔時會檢查。
- 舊的格式（`kind`、`period`、`text`）不再支援，檢查會說明要改成上面的格式。

## 會長大的設計：作品的固定位置

有些版型把作品放在固定的「位置」上（星座裡的一顆星、地景裡的一塊地）。新作品進來時，舊作品不能跟著搬家，所以大家照同一條規則放：

- **一件作品的位置 = 它在 `data/lab-projects.json` 裡「同類別」作品中的序號**（第幾件）。studio 與 `tools/import-app.mjs` 都把新作品加在清單最後，所以序號只會往後長，不會變。
- 版型為每個類別準備一份**排好順序的位置清單**（例如 `FIGURES[類別].order`），同類別第 n 件作品拿第 n 個位置；還沒輪到的位置可以畫成空的（暗星、空地）。
- 位置用完時**照樣要畫**：多出來的作品放到一個合理的溢出位置（例如繞在圖形外圍），並 `console.info` 一次讓人注意到；要不要重畫圖形由擁有者決定。
- 位置清單和這條規則寫在模組最上面的註解裡（例如 `lab/a-starmap/sky.js`），改圖形的人才知道哪些位置已經有作品、不能動。

## 作品怎麼打開

`linkAttrs(site, project)` 會依作品決定，版型不用自己判斷：

| 作品 | 點下去 |
|---|---|
| 外部網址（GitHub、別的網站） | 新分頁打開 |
| 放在網站裡的作品（`apps/…`、小遊戲） | 在頁內的作品檢視窗打開；按 Ctrl／Shift／中鍵照一般連結 |

外部連結會多兩個屬性，**不會改到連結裡的文字或子元素**，版型照原本的方式把文字當 children 傳進 `el()` 就好：

- `data-external`：給版型畫一個小小的 ↗，例如 `a[data-external]::after { content: " ↗"; font-size: .8em; }`。
- `aria-describedby="site-new-tab-note"`：螢幕閱讀器會在連結名稱後面念「在新分頁開啟」。那段文字是 core 放在 `<body>` 最後的一個 `hidden` 元素，換語言時自動更新；版型不要刪掉它（只換 `<main>` 的內容沒關係）。

要自己做連結文字的版型，也可以不用 `aria-describedby`，改在 children 裡放 `site.t('newTab')`（用你自己的「只給螢幕閱讀器看」的 class）。

### 作品檢視窗（openProject）

網站裡的作品一律用這個大視窗打開（不管 `open` 是什麼）。`open: "page"` 現在的意思是：檢視窗上方的預設動作是「整頁開啟」（那個連結有 `data-default`，打開時焦點在它上面）；`open: "embed"` 時預設動作是「關閉」。

```html
<dialog class="app-dialog app-viewer" aria-label="作品名" data-slug="synox">
  <div class="app-dialog-bar">
    <strong class="app-dialog-title">作品名</strong>
    <a class="app-dialog-full" href="…" data-default>整頁開啟</a>      <!-- 同一個分頁 -->
    <button class="app-dialog-close" type="button">關閉</button>
  </div>
  <iframe class="app-dialog-frame" src="…" title="作品名" allow="fullscreen"></iframe>
</dialog>
```

- 沒有樣式，各版型自己畫；建議接近整個畫面，例如 `width: calc(100vw - 2rem); height: calc(100dvh - 2rem)`。`[data-default]` 可以畫成主要按鈕。
- 打開時網址加上 `?view=<slug>`（其他參數像篩選、`lang` 都留著），瀏覽器多一筆紀錄：按上一頁就關掉，按下一頁又打開。
- 有 `?view=<slug>` 的網址直接打開（分享出去的連結）會在載入後自動開檢視窗；關掉時把參數拿掉。
- Esc 或「關閉」都會關掉，焦點回到原本按的那個元素。
- 要自己打開：`openProject(site, project)`。

## 捲動位置

按上一頁回到某一頁時，core 會捲回離開時的位置（即使內容是讀完資料才畫的）。版型**什麼都不用叫**：只要照平常在 `await loadSite()` 之後馬上畫第一次畫面就好。

- 位置在離開頁面時存進 `sessionStorage`，鍵是路徑加查詢字串（不含 `view`），所以 Gallery 不同的篩選各自記得。
- 只有「上一頁／下一頁」和重新整理會捲回去；點連結進來的從最上面開始。
- 版面還不夠高（圖片還在載入）時會多等幾格，最多約 2 秒；使用者自己先捲了就不再動。
- Gallery 的篩選本來就在網址裡（`?q=…&category=…`），回來時照樣還原。

## 自訂頁與板塊

`data/site.json` 的每一頁都可以有 `blocks`。新的一頁用 `"file": "page.html?id=<id>"`，各版型都有 `page.html`。

```js
const page = site.page();                 // page.html 用網址的 id；其他頁用 site.page('home')
main.append(...renderBlocks(site, page, project => card(project)));   // 放在 onLang 裡重畫
```

| type | 欄位（title 都可省略） |
|---|---|
| `text` | `text {zh,en}`，空一行就是新段落 |
| `projects` | `slugs [..]` 或 `category` |
| `links` | `items [{label {zh,en}, url}]`（外部網址一樣有 `data-external`） |
| `image` | `url`、`alt {zh,en}` |
| `embed` | `url` |

內容平常用 studio 改（雙擊 `studio.cmd`，說明在根目錄的 README；經歷在「經歷」分頁）。命令列也可以：`node tools/import-app.mjs <html 或資料夾> <代號>`，再改 `data/lab-projects.json` 那一筆。
