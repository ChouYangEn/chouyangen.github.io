// 防回歸：GitHub 帳號改名後，追蹤中的檔案不得再把舊帳號名當 repo owner、個人頁或 Pages 主機名。
// 舊帳號名一旦被別人註冊，GitHub 的轉址就失效，頁面上的下載連結可能被冒名者接走。
// 會被抓（不分大小寫）：<舊名>/<repo>、github.com/<舊名>（個人頁）、<舊名>.github.io。
// 不會被抓：git 作者用的 noreply 信箱字串（…+<舊名>@users.noreply.github.com）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OLD = 'ChouYangEn' + '0401';                      // 拆開寫，本檔才不會自己命中
const PATTERN = new RegExp(`${OLD}(?:/|\\.github\\.io)|github\\.com/${OLD}(?![A-Za-z0-9_-])`, 'i');
const SELF = 'tests/account-rename.test.mjs';
const MAX_BYTES = 20 * 1024 * 1024;

test('tracked files do not use the old account name as owner or host', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT }).toString('utf8').split('\0').filter(Boolean);
  const hits = [];
  for (const rel of files) {
    if (rel === SELF) continue;
    const full = path.join(ROOT, rel);
    let data;
    try {
      if (statSync(full).size > MAX_BYTES) continue;
      data = readFileSync(full);
    } catch { continue; }
    if (data.subarray(0, 8192).includes(0)) continue;   // 二進位檔（圖片、影片）
    data.toString('utf8').split(/\r?\n/).forEach((line, i) => {
      if (PATTERN.test(line)) hits.push(`${rel}:${i + 1}`);
    });
  }
  assert.deepEqual(hits, [], '這些地方還用舊帳號名，改成新帳號名');
});

test('pattern catches owner forms but not the noreply address', () => {
  for (const s of [`https://github.com/${OLD}/X`, `https://github.com/${OLD}`, `href="https://github.com/${OLD}">`,
                   `git clone https://github.com/${OLD}/X.git`, `https://${OLD.toLowerCase()}.github.io/app/`]) {
    assert.ok(PATTERN.test(s), s);
  }
  assert.equal(PATTERN.test(`123+${OLD}@users.noreply.github.com`), false);
  assert.equal(PATTERN.test('https://github.com/ChouYangEn/X'), false);
});
