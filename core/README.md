# 內容與畫面分開

- `data/site.json`：個人介紹、選單、經歷、介面文字（中英）
- `data/lab-projects.json`：作品清單
- `core/site.js`：讀內容、雙語、Gallery、開啟作品（沒有樣式）
- `lab/<版型>/`：只有畫面，內容一律從 core 拿

```js
import { loadSite, createGallery, linkAttrs, el, animate, reducedMotion } from '../../core/site.js';

const site = await loadSite();            // name github photo intro about journey pages projects featured categories
site.onLang(() => { /* render，用 site.t(...) 取文字 */ });
site.toggleLang();                        // 留在同一頁；也支援 ?lang=en

const gallery = createGallery(site, ({ items, counts, shown, total, state, tags }) => { /* render */ });
gallery.set({ q: 'python', category: 'tool', tag: '', sort: 'name' });  // 給要改的欄位就好
gallery.reset();

el('a', linkAttrs(site, project), site.t(project.title));
```

- HTML 裡可以寫 `<span data-t="featured"></span>`，換語言時自動更新。
- `photo`、`journey[].period`、`journey[].text` 是 `null` 代表待補，畫面要顯示 `site.t('todo')` 或 `site.t('photo')`。
- `cover` 是 `null` 時由版型自己畫一張。
- 作品的 `url`、`cover` 已經轉成完整網址，不用自己補路徑。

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
| `links` | `items [{label {zh,en}, url}]` |
| `image` | `url`、`alt {zh,en}` |
| `embed` | `url` |

內容平常用 studio 改（雙擊 `studio.cmd`，說明在根目錄的 README）。命令列也可以：`node tools/import-app.mjs <html 或資料夾> <代號>`，再改 `data/lab-projects.json` 那一筆。
