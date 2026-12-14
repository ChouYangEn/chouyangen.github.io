// 程式碼區塊的語法上色：把一段程式切成 [{ kind, text }]，kind 是 null（不上色）或下面幾種之一，畫面再依 kind 給顏色（.tok-<kind>）。
// 不追求跟編輯器一樣準，只求讀的人分得出關鍵字、字串、註解、數字、型別、函式呼叫和註記；認不得的語言整段原樣回傳。
// 純邏輯、不碰畫面（node --test 測得到）；輸出只拿來建文字節點，不會變成 HTML。
//
// kind：kw 關鍵字　str 字串／字元　com 註解　num 數字　type 型別（內建型別與大寫開頭的名字）　fn 函式呼叫　meta 註記（decorator、attribute、巨集、#include）

const words = s => new Set(s.split(/\s+/).filter(Boolean));

const C_LIKE = { line: '//', block: ['/*', '*/'], quotes: ['"'], chars: true };

const LANGS = {
  python: {
    line: '#', quotes: ['"', "'"], triple: true, prefixes: /^(?:[rbfu]|rb|br|fr|rf)$/i, decorators: true,
    kw: words(`and as assert async await break class continue def del elif else except finally for from global if import in is
      lambda nonlocal not or pass raise return try while with yield match case None True False self cls`),
    types: words('int float str bool bytes list dict set tuple object type complex frozenset bytearray Exception'),
  },
  typescript: {
    ...C_LIKE, quotes: ['"', "'", '`'], chars: false, decorators: true,
    kw: words(`abstract as async await break case catch class const constructor continue debugger declare default delete do else
      enum export extends false finally for from function get if implements import in instanceof interface is keyof let module
      namespace new null of private protected public readonly return set static super switch this throw true try type typeof
      undefined var void while with yield satisfies`),
    types: words('string number boolean any unknown never object symbol bigint void Array Promise Record Map Set Date Error'),
  },
  java: {
    ...C_LIKE, decorators: true,
    kw: words(`abstract assert break case catch class const continue default do else enum extends final finally for goto if
      implements import instanceof interface native new package private protected public return static strictfp super switch
      synchronized this throw throws transient try volatile while var record sealed permits yield true false null`),
    types: words('boolean byte char short int long float double void String Object Integer Long Double List Map Set'),
  },
  csharp: {
    ...C_LIKE, verbatim: true, preprocessor: true,
    kw: words(`abstract as async await base break case catch checked class const continue default delegate do else enum event
      explicit extern false finally fixed for foreach goto if implicit in interface internal is lock namespace new null
      operator out override params private protected public readonly record ref return sealed sizeof stackalloc static struct
      switch this throw true try typeof unchecked unsafe using virtual volatile while var get set init value when where yield`),
    types: words('bool byte sbyte char decimal double float int uint long ulong short ushort object string void dynamic nint nuint'),
  },
  c: {
    ...C_LIKE, preprocessor: true,
    kw: words(`auto break case const continue default do else enum extern for goto if inline register restrict return sizeof
      static struct switch typedef union volatile while class namespace template typename public private protected virtual
      override new delete this throw try catch using nullptr true false constexpr noexcept operator friend explicit`),
    types: words(`void char short int long float double signed unsigned bool size_t int8_t int16_t int32_t int64_t uint8_t
      uint16_t uint32_t uint64_t std string vector auto`),
  },
  rust: {
    ...C_LIKE, rust: true,
    kw: words(`as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut
      pub ref return self Self static struct super trait true type unsafe use where while`),
    types: words('i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Box'),
  },
};

const ALIASES = {
  py: 'python', python: 'python', python3: 'python',
  ts: 'typescript', typescript: 'typescript', tsx: 'typescript', js: 'typescript', javascript: 'typescript', jsx: 'typescript', mjs: 'typescript',
  java: 'java',
  cs: 'csharp', csharp: 'csharp', 'c#': 'csharp',
  c: 'c', h: 'c', cpp: 'c', 'c++': 'c', cc: 'c', hpp: 'c', cxx: 'c',
  rs: 'rust', rust: 'rust',
};

/** 語言名稱（``` 後面寫的）→ 支援的語言代號，不支援就是 null。 */
export const highlightLang = lang => ALIASES[String(lang ?? '').trim().toLowerCase()] ?? null;

const NUM = /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*)?\.?\d[\d_]*(?:[eE][+-]?\d+)?)[a-zA-Z\d]*/;
const IDENT = /^[A-Za-z_$][\w$]*/;

/** 從 i 開始、以 quote 收尾的字串結束位置（含引號）；escape 為 false 時反斜線不跳脫，doubled 為 true 時兩個引號代表一個。 */
function stringEnd(src, i, quote, { escape = true, doubled = false, multiline = false } = {}) {
  let j = i + quote.length;
  while (j < src.length) {
    if (escape && src[j] === '\\') { j += 2; continue; }
    if (src.startsWith(quote, j)) {
      if (doubled && src.startsWith(quote, j + quote.length)) { j += quote.length * 2; continue; }
      return j + quote.length;
    }
    if (!multiline && src[j] === '\n') return j;
    j++;
  }
  return src.length;
}

/** 一段程式 → [{ kind, text }]；相鄰同類合併，全部 text 接起來就是原文。 */
export function highlight(src, lang) {
  const text = String(src ?? '');
  const L = LANGS[highlightLang(lang)];
  if (!L) return text ? [{ kind: null, text }] : [];
  const out = [];
  const push = (kind, s) => {
    if (!s) return;
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += s; else out.push({ kind, text: s });
  };
  let i = 0;
  const lineStart = () => /(^|\n)[ \t]*$/.test(text.slice(Math.max(0, i - 200), i));
  while (i < text.length) {
    const rest = text.slice(i), c = text[i];
    // 註解
    if (L.line && rest.startsWith(L.line)) { const e = text.indexOf('\n', i); const end = e < 0 ? text.length : e; push('com', text.slice(i, end)); i = end; continue; }
    if (L.block && rest.startsWith(L.block[0])) { const e = text.indexOf(L.block[1], i + 2); const end = e < 0 ? text.length : e + L.block[1].length; push('com', text.slice(i, end)); i = end; continue; }
    // 前置處理器（C、C#）：#include、#define、#region…到行尾
    if (L.preprocessor && c === '#' && lineStart()) { const e = text.indexOf('\n', i); const end = e < 0 ? text.length : e; push('meta', text.slice(i, end)); i = end; continue; }
    // Rust：#[attr]、r"…"/r#"…"#、b"…"、字元與 lifetime
    if (L.rust) {
      if (rest.startsWith('#[') || rest.startsWith('#![')) { const e = text.indexOf(']', i); const end = e < 0 ? text.length : e + 1; push('meta', text.slice(i, end)); i = end; continue; }
      const raw = rest.match(/^b?r(#*)"/);
      if (raw) { const close = '"' + raw[1]; const e = text.indexOf(close, i + raw[0].length); const end = e < 0 ? text.length : e + close.length; push('str', text.slice(i, end)); i = end; continue; }
      if (rest.startsWith('b"')) { const end = stringEnd(text, i + 1, '"', { multiline: true }); push('str', text.slice(i, end)); i = end; continue; }
      if (c === "'") {
        const ch = rest.match(/^'(?:\\(?:x[\da-fA-F]{2}|u\{[\da-fA-F]+\}|.)|[^\\'\n])'/);
        if (ch) { push('str', ch[0]); i += ch[0].length; continue; }
        const life = rest.match(/^'[A-Za-z_]\w*/);
        if (life) { push('type', life[0]); i += life[0].length; continue; }
      }
    }
    // C#：@"…"、$"…"、$@"…"
    if (L.verbatim) {
      const pre = rest.match(/^(?:\$@|@\$|@|\$)"/);
      if (pre) { const verb = pre[0].includes('@'); const end = stringEnd(text, i + pre[0].length - 1, '"', { escape: !verb, doubled: verb, multiline: verb }); push('str', text.slice(i, end)); i = end; continue; }
    }
    // 字串（Python 的 f"…"、r"…" 前綴與三引號）
    if (L.prefixes) {
      const p = rest.match(/^([A-Za-z]{1,2})(["'])/);
      if (p && L.prefixes.test(p[1])) {
        const q = p[2], triple = rest.startsWith(q.repeat(3), p[1].length);
        const quote = triple ? q.repeat(3) : q;
        const end = stringEnd(text, i + p[1].length, quote, { escape: !/r/i.test(p[1]), multiline: triple });
        push('str', text.slice(i, end)); i = end; continue;
      }
    }
    if (L.quotes.includes(c)) {
      const triple = L.triple && rest.startsWith(c.repeat(3));
      const quote = triple ? c.repeat(3) : c;
      const end = stringEnd(text, i, quote, { multiline: triple || c === '`' });
      push('str', text.slice(i, end)); i = end; continue;
    }
    if (L.chars && c === "'") {
      const ch = rest.match(/^'(?:\\.[^'\n]{0,8}|[^\\'\n])'/);
      if (ch) { push('str', ch[0]); i += ch[0].length; continue; }
    }
    // 註記：@decorator、@Annotation
    if (L.decorators && c === '@') { const m = rest.slice(1).match(/^[A-Za-z_][\w.]*/); if (m) { push('meta', '@' + m[0]); i += 1 + m[0].length; continue; } }
    // 數字（前一個字不能是字母，免得把 x1 的 1 拆出來）
    if (/[\d.]/.test(c) && !/[\w$]/.test(text[i - 1] ?? '')) {
      const m = rest.match(NUM);
      if (m && /\d/.test(m[0])) { push('num', m[0]); i += m[0].length; continue; }
    }
    // 名字：關鍵字、型別、Rust 巨集、函式呼叫
    const id = rest.match(IDENT);
    if (id) {
      const w = id[0], after = text.slice(i + w.length);
      const kind = L.kw.has(w) ? 'kw'
        : L.rust && after.startsWith('!') && !after.startsWith('!=') ? 'meta'
        : L.types.has(w) || /^[A-Z][a-z\d]\w*$/.test(w) ? 'type'
        : /^\s*\(/.test(after) ? 'fn' : null;
      if (kind === 'meta') { push('meta', w + '!'); i += w.length + 1; continue; }
      push(kind, w); i += w.length; continue;
    }
    push(null, c); i++;
  }
  return out;
}
