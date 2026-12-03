# Chou YangEn — Personal Portfolio

A responsive, static personal portfolio for GitHub Pages. Built with plain HTML, CSS and JavaScript. No npm, build step or framework required.

## 用 studio 改網站內容

studio 是只在自己電腦上跑的編輯小工具：在瀏覽器裡填表單，存檔後自己用 git 推上去，GitHub Pages 就會更新。需要 Node.js 24。

1. 雙擊 `studio.cmd`（或在這個資料夾執行 `node tools/studio.mjs`），瀏覽器會打開 `http://127.0.0.1:8010/`。
2. 在上面的分頁改內容：
   - **作品**：標題、簡介、分類、標籤、封面、連結；從清單移除只會拿掉設定，`apps/` 裡的檔案不會刪。
   - **匯入作品**：把 `.html` 檔或整個資料夾拖進去，原封不動放進 `apps/<代號>/`。
   - **網站文字**：自我介紹、照片、選單上的頁面名稱。
   - **經歷**：學歷、經歷、比賽等分類（可以改名、新增、調順序），每一筆的標題、單位、時間（可選「至今」）、簡介、細節、連結；還沒有真的資料的可以勾「待補」。
   - **頁面與板塊**：新增頁面，加入文字、作品、連結、圖片、嵌入頁面等板塊。
3. 按下方的「存檔」。有沒填好的地方會列在存檔按鈕旁邊，修好才會寫進檔案；上一版設定留在 `.studio-backup/`（不進版控）。
4. 到「檢查與發布」看預覽，照著上面的指令 `git add`、`git commit`、`git push`。studio 不會自己 commit 或 push。

改的是 `data/site.json` 和 `data/lab-projects.json`（`lab/` 版型讀的內容）。舊的 `index*.html` 仍然讀 `data/projects.json`，studio 不會改它。

不用 studio 也可以：`node tools/import-app.mjs <html 或資料夾> <代號>` 匯入作品、`node tools/check-site.mjs` 檢查設定、`node --test "tests/*.test.mjs"` 跑測試。

## Preview locally

Because the pages load JSON with `fetch()`, do not open them directly as `file://`. Start the loopback preview server in this folder:

```powershell
node tools/serve.mjs 8000
```

Then visit http://127.0.0.1:8000.

## Publish to GitHub Pages

1. Create a **public** repository named `chouyangen.github.io`.
2. Upload the contents of this folder to the repository root (not the enclosing ZIP folder).
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/(root)`, then Save.
5. Wait for the Pages deployment to finish. The site will be at `https://chouyangen.github.io/`.

After that, every `git push` to `main` updates the site within a minute or two.

## Notes

- All asset paths are relative, so this works at the root of `chouyangen.github.io`.
- Files and folders starting with `_` are not published by GitHub Pages unless the repository has a `.nojekyll` file; studio warns when an import contains them.
- GitHub refuses files over 100 MB.

## 在自己的電腦上看網站

雙擊 `preview.cmd`，會打開 style 選單（`index_style.html`）；關掉黑色視窗就停止。不要直接雙擊 HTML 檔，瀏覽器會擋掉讀取內容的程式，只看得到空殼。
