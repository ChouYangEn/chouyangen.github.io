// ADR 卡片標籤檢查（2026-12-16）：掃 data/posts.json 每一篇有 adr 的文章，中英文各一次，逐欄（context、options[].name、options[].tradeoff、
// decision、consequences）用 core/posts.js 的 adrLines 解析，列出：
//   (a) 每篇用了哪些標籤字；
//   (b) 看起來是標籤、卻沒被辨認出來的行（半形冒號、標籤前有編號或空白、太長被當成句子、沒有冒號只寫「好處」、整段沒分行卻寫了「好處：…代價：…」）；
//   (c) 同一個概念用了不同標籤詞（好處／優點、代價／壞處／缺點、Upside／Gains／Benefits…），以及同一欄中英文的標籤數對不上。
// 只讀不改。用法：node tools/adr-labels.mjs [--json]。有 (b) 類問題時結束碼是 1（測試與 VerifyList 用），只有 (c) 類的用詞差異是 0。
import { readFileSync } from 'node:fs';
import { adrLines, adrParts, adrLabelKind } from '../core/posts.js';

const FIELDS = adr => [['context', adr.context], ...(adr.options ?? []).flatMap((o, i) => [[`options[${i}].name`, o.name], [`options[${i}].tradeoff`, o.tradeoff]]),
  ['decision', adr.decision], ['consequences', adr.consequences]];
const text = (v, lang) => typeof v === 'string' ? v : v && typeof v === 'object' ? v[lang] ?? null : null;
// 常見的分類標籤詞（判斷「像標籤」用；真正畫成標籤與否仍只看 adrLines）
const WORDS = /^(好處|優點|優勢|壞處|缺點|代價|限制|風險|已知限制|代價與已知限制|Upside|Downside|Gains?|Benefits?|Pros|Cons|Advantages?|Disadvantages?|Costs?|Drawbacks?|Limits?|Limitations?|Risks?|Costs and known limits)$/i;

/** 一行看起來像標籤卻沒被辨認：回傳原因，沒問題回 null。 */
export function suspectLine(line) {
  const s = line.replace(/^\s+/, '');
  const body = s.replace(/^(?:[0-9０-９]+[.、)）]|[-*•・‧·])\s*/, '');
  const m = body.match(/^([^：:]{1,40}?)\s*([:：])/);
  const word = (m ? m[1] : body).trim(), colon = m?.[2];
  if (!WORDS.test(word)) return null;
  if (/^(?:[0-9０-９]+[.、)）]|[-*•・‧·])/.test(s)) return `標籤前有編號或項目符號（${s.slice(0, 2)}）`;
  if (!colon) return '只寫了標籤詞、沒有冒號';
  if (colon === ':' && /[㐀-鿿]/.test(word)) return '中文標籤用了半形冒號「:」';
  if (colon === '：' && /^[A-Za-z]/.test(word)) return '英文標籤用了全形冒號「：」';
  if (colon === ':' && !/^\S+(?: \S+)*:(?:\s|$)/.test(s.slice(s.indexOf(word)))) return '英文冒號後面沒有空白';
  return '辨識規則沒認出來（請看 adrLines）';
}

export function scan(posts) {
  const rows = [];
  for (const p of posts) {
    if (!p?.adr) continue;
    for (const lang of ['zh', 'en']) {
      for (const [field, value] of FIELDS(p.adr)) {
        const t = text(value, lang);
        if (typeof t !== 'string' || !t) continue;
        const lines = adrParts(t);
        const inline = !adrLines(t) && !!lines;   // 沒有「\n」、段落中寫了「好處：…。代價：…」：畫面由 adrParts 自動分段
        const labels = [], suspects = [];
        if (!lines) {
          // 整段一行：段首、逗號或空白之後仍有「好處：」之類但 adrParts 沒切到（例如標籤前是逗號不是句末標點）；「第一版的代價：」這種句子不算
          const left = [...t.matchAll(/(?:^|[。；！？;.!?，,、\s])(好處|優點|壞處|缺點|代價|Upside|Downside|Gains?|Benefits?|Pros|Cons|Costs?)\s*[:：]/g)].map(x => x[1]);
          if (left.length) suspects.push({ line: t.slice(0, 40), why: `段落中有標籤字卻沒被切開：${left.join('、')}` });
        } else {
          for (const l of lines) {
            if (l.label) labels.push({ label: l.label, kind: adrLabelKind(l.label), bullet: !!l.bullet });
            else { const why = suspectLine((l.bullet ? '・' : '') + l.text); if (why) suspects.push({ line: l.text.slice(0, 40), why }); }
          }
        }
        rows.push({ id: p.id, lang, field, inline, labels, suspects });
      }
    }
  }
  return rows;
}

/** 同一概念不同用詞：每種語言、每個 kind（pro／con）用過哪些詞、各幾次。 */
export function synonyms(rows) {
  const out = {};
  for (const r of rows) for (const l of r.labels) if (l.kind && !l.bullet) {
    const k = `${r.lang}:${l.kind}`; out[k] ??= {}; out[k][l.label] = (out[k][l.label] ?? 0) + 1;
  }
  return out;
}

/** 同一篇同一欄，中文與英文的分類標籤（pro／con）數目對不上。 */
export function langMismatch(rows) {
  const by = new Map();
  for (const r of rows) { const k = `${r.id}|${r.field}`; const e = by.get(k) ?? {}; e[r.lang] = r.labels.filter(l => l.kind && !l.bullet).map(l => l.kind).join(','); by.set(k, e); }
  return [...by].filter(([, e]) => e.zh != null && e.en != null && e.zh !== e.en).map(([k, e]) => ({ where: k, zh: e.zh || '（無）', en: e.en || '（無）' }));
}

if (/adr-labels\.mjs$/.test(process.argv[1] ?? '')) {   // run as a script (the tests import the functions)
  const data = JSON.parse(readFileSync(new URL('../data/posts.json', import.meta.url), 'utf8'));
  const rows = scan(data.posts ?? data);
  const syn = synonyms(rows), mismatch = langMismatch(rows);
  const suspects = rows.flatMap(r => r.suspects.map(s => ({ id: r.id, lang: r.lang, field: r.field, ...s })));
  const ids = [...new Set(rows.map(r => r.id))];
  if (process.argv.includes('--json')) console.log(JSON.stringify({ posts: ids.length, rows, synonyms: syn, mismatch, suspects }, null, 1));
  else {
    console.log(`ADR 標籤檢查：${ids.length} 篇有 adr、${rows.length} 個欄位（中英各算一次）`);
    console.log('\n(a) 每篇用到的標籤（· 開頭＝項目符號行的開頭詞，不畫成標籤）');
    for (const id of ids) {
      const per = lang => [...new Set(rows.filter(r => r.id === id && r.lang === lang).flatMap(r => r.labels.map(l => (l.bullet ? '·' : '') + l.label)))].join('、') || '—';
      console.log(`  ${id}\n    zh：${per('zh')}\n    en：${per('en')}`);
    }
    const inl = rows.filter(r => r.inline);
    console.log(`\n(a2) 沒有「\\n」、靠段落中的標籤自動分段的欄位：${inl.length} 個`);
    for (const r of inl) console.log(`  ${r.id} [${r.lang}] ${r.field}：${r.labels.map(l => l.label).join('、')}`);
    console.log('\n(b) 像標籤卻沒被辨認的行');
    if (!suspects.length) console.log('  （沒有）');
    for (const s of suspects) console.log(`  ${s.id} [${s.lang}] ${s.field}：${s.why}｜${s.line}`);
    console.log('\n(c) 同一概念的不同用詞（次數）');
    for (const [k, v] of Object.entries(syn)) console.log(`  ${k}：${Object.entries(v).map(([w, n]) => `${w} ×${n}`).join('、')}`);
    console.log('\n(c2) 同一欄中英文的分類標籤對不上');
    if (!mismatch.length) console.log('  （沒有）');
    for (const m of mismatch) console.log(`  ${m.where}：zh ${m.zh}｜en ${m.en}`);
  }
  process.exitCode = suspects.length ? 1 : 0;
}
