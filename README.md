# Chou YangEn — Personal Portfolio

A responsive, static personal portfolio for GitHub Pages. Built with plain HTML, CSS and JavaScript. No npm, build step or framework required.

## 視覺風格挑選（先選風格，不急著定稿）

本版提供四種獨立首頁預覽，所有版本共用同一份 `data/projects.json`、Gallery 篩選邏輯、專案頁與 Artifact 資料。

先用本機 HTTP Server 開啟 `http://localhost:8000/index_style.html`，再選擇：

- `index_style_01_editorial.html` — Editorial Atelier
- `index_style_02_swiss.html` — Swiss Grid
- `index_style_03_playful.html` — Playful Studio
- `index_style_04_nocturne.html` — Nocturne Digital

選定後，把對應的 `index_style_XX_*.html` 複製並覆蓋為 `index.html`，並保留 `assets/css/style-*.css`。之後再部署 GitHub Pages。四種預覽檔可保留，也可在定稿後刪除。

**注意：** 請透過 `py -m http.server 8000` 預覽，不要直接雙擊 HTML，因為 Gallery 會透過 `fetch()` 讀取 JSON 設定。

## Preview locally

Because the gallery loads `data/projects.json` with `fetch()`, do not open `index.html` directly as `file://`. Start a local HTTP server in this folder:

```powershell
py -m http.server 8000
```

Then visit http://localhost:8000.

## Publish to GitHub Pages

1. Create a **public** repository named `chouyangen.github.io`.
2. Upload the contents of this folder to the repository root (not the enclosing ZIP folder).
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/(root)`, then Save.
5. Wait for the Pages deployment to finish. The site will be at `https://chouyangen.github.io/`.

## Add or update Gallery items

The Gallery is data-driven. Edit only `data/projects.json` to add, remove, reorder or categorize cards. The `projects` array supports:

- `id`: unique slug
- `title`, `subtitle`, `description`
- `category`: `systems`, `ai`, `tools`, or `play`
- `kind`: `artifact`, `project`, `github`, or `claude` (label only)
- `url`: local relative path or external HTTPS URL
- `visual`: one of `pastel-coral`, `pastel-blue`, `pastel-green`, `pastel-lilac`, `pastel-yellow`, `pastel-mint`
- `symbol`: one short character/emoji
- `order`: smaller numbers appear first
- `featured`: reserved for future featured-work filtering
- `tags`: optional descriptive tags

Example: local self-hosted HTML artifact:

```json
{
  "id": "my-visual-demo",
  "title": "My Visual Demo",
  "subtitle": "An interactive experiment",
  "description": "A standalone HTML experiment.",
  "category": "play",
  "kind": "artifact",
  "url": "artifacts/my-visual-demo/",
  "visual": "pastel-lilac",
  "symbol": "✦",
  "order": 7,
  "featured": false,
  "tags": ["HTML", "Interactive"]
}
```

Create `artifacts/my-visual-demo/index.html` and copy all supporting files (CSS, JS, images, fonts, etc.) into that folder. Keep relative paths inside the artifact. The Gallery card will appear automatically after you add its JSON entry.

## Claude Artifact or local HTML?

You can add a Claude share URL as an external link, for example `"kind": "claude", "url": "https://claude.ai/..."`. This opens Claude in a new tab. It is not automatically synchronized and may depend on Claude's sharing/access settings.

For a reliable portfolio experience, prefer exporting/copying the Artifact's HTML and assets into `artifacts/<slug>/`, then point `url` to `artifacts/<slug>/`. This gives you a stable URL under your own domain and avoids depending on a third-party embed policy. If you choose to embed an external Artifact, the remote site must permit iframe embedding; many services restrict it, so this is not guaranteed.

## Notes

- `index.html` and all asset paths are relative, so this works at the root of `chouyangen.github.io`.
- The Gallery is loaded from JSON at runtime. Use a local HTTP server for preview; `file://` blocks fetch in most browsers.
- Replace placeholder project descriptions and links as your real case studies become ready.
- The selected-work feature cards on the homepage are intentionally curated in `index.html`; the Playground Gallery is config-driven.
