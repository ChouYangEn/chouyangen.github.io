// 文章（data/posts.json）的純邏輯：整理清單、篩選、挑正文檔。不碰畫面，node --test 測得到。說明見 core/README.md。
export const KINDS = ['article', 'tutorial', 'note', 'research'];
/** 研究文章（kind: "research"）的 ADR 摘要有哪些欄位；說明見 core/README.md「研究專欄」。 */
export const ADR_KEYS = ['context', 'options', 'decision', 'consequences', 'evidence'];
export const STATUSES = ['published', 'planned', 'draft'];
export const LANGS = ['zh', 'en'];

/**
 * 審核（reviewed）的唯一判定處：文章與系列「有沒有審過」都從這裡算，要改預設只改 REVIEWED_DEFAULT。
 * 注意兩者的預設故意不同（維持現行行為，有測試鎖住，見 tests/review.test.mjs）：
 *   - 文章（data/posts.json）沒寫 reviewed＝未審（false）：AI 寫好、站長還沒看過的文章不能自動公開；studio 勾「已審」才寫 true。
 *   - 系列（data/columns.json）沒寫 reviewed＝已審（true）：系列只是把文章串起來，能不能看主要由單集決定；寫 false 才把整個系列藏起來。
 * 不是布林值（打錯字，例如 "yes"）一律當作沒寫，用預設值；check-site 會另外擋下這種值。
 * 文章另外有一個中間態 "final"（待終審，見下面的 reviewState）：它不是 true，所以 isReviewed 照樣算「沒審」、訪客照樣看不到。
 */
export const REVIEWED_DEFAULT = Object.freeze({ post: false, series: true });
/** raw 是 posts.json 的一篇或 columns.json 的一個系列（原始資料），what 是 'post' 或 'series'。 */
export const isReviewed = (raw, what) => typeof raw?.reviewed === 'boolean' ? raw.reviewed : REVIEWED_DEFAULT[what];

/**
 * 文章的三種審核狀態（2026-12-17；只有文章有，系列仍是布林）。data/posts.json 的 reviewed 怎麼寫 → 哪一態：
 *   - 沒寫或 false → 'unreviewed'（未審）：還沒看過，可能是 AI 的初稿。
 *   - "final"      → 'final'（待終審）：站長初審過、還在做最後確認（例如交給 AI 再檢查一次）。**訪客仍然看不到**，跟未審一樣只有開發者看得到；
 *                    分出這一態只是為了把「審過一輪、還差最後一步」的文章抓得出來（studio 篩選、node tools/inventory.mjs --list final）。
 *   - true         → 'reviewed'（已審）：公開。
 * 其他亂寫的值當作沒寫（未審）；check-site 會擋下。公開與否仍只看 isPublicPost（reviewed === true），所以加這一態不改變誰看得到什麼。
 */
export const REVIEW_STATES = Object.freeze(['unreviewed', 'final', 'reviewed']);
/** 三態的中文名稱（studio、盤點工具、文件共用這一份）。 */
export const REVIEW_LABELS = Object.freeze({ unreviewed: '未審', final: '待終審', reviewed: '已審' });
/** posts.json 的一篇（原始資料）→ 'unreviewed'｜'final'｜'reviewed'。 */
export const reviewState = raw => raw?.reviewed === true ? 'reviewed' : raw?.reviewed === 'final' ? 'final' : 'unreviewed';
/** reviewState 的反向：這一態要寫進 posts.json 的 reviewed 值；undefined＝拿掉這個欄位（未審不寫）。 */
export const reviewValue = state => state === 'reviewed' ? true : state === 'final' ? 'final' : undefined;

const isObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x) : [];
const filled = s => typeof s === 'string' && s.trim() !== '';

/**
 * 中英兩格，英文可以是 null：英文沒寫就用中文，並在 missing 記下哪一格是借中文的（畫面可以標「中文」）。
 * 兩格都沒有就回傳 null。
 */
export function bilingual(v) {
  if (!isObject(v) || !filled(v.zh)) return null;
  return filled(v.en) ? { zh: v.zh, en: v.en } : { zh: v.zh, en: v.zh, enMissing: true };
}

/**
 * data/posts.json → 網站上看得到的文章（published 與 planned；draft 一律拿掉）。
 * 排序：已發表的新到舊，接著規劃中的（照檔案裡的順序）。每篇補好預設值，畫面不用再判斷 undefined。
 */
export function buildPosts(raw) {
  const list = isObject(raw) && Array.isArray(raw.posts) ? raw.posts : [];
  const posts = [];
  list.forEach((p, order) => {
    if (!isObject(p) || typeof p.id !== 'string' || !KINDS.includes(p.kind) || !['published', 'planned'].includes(p.status)) return;
    const title = bilingual(p.title);
    if (!title) return;
    const published = p.status === 'published';
    posts.push({
      id: p.id, hash: typeof p.hash === 'string' ? p.hash : null, kind: p.kind, status: p.status, planned: !published, order,
      title, summary: bilingual(p.summary),
      date: typeof p.date === 'string' ? p.date : null, updated: typeof p.updated === 'string' ? p.updated : null,
      topics: strings(p.topics), tags: strings(p.tags),
      langs: published ? strings(p.langs).filter(l => LANGS.includes(l)) : [],
      refs: { projects: strings(p.refs?.projects), posts: strings(p.refs?.posts) },
      // order 可以不寫（0）：系列順序的來源是 columns.json 的 episodes，withSeriesOrder 會補上
      series: isObject(p.series) && typeof p.series.id === 'string' ? { id: p.series.id, order: Number(p.series.order) || 0 } : null,
      tested: isObject(p.tested) ? { env: typeof p.tested.env === 'string' ? p.tested.env : null, on: typeof p.tested.on === 'string' ? p.tested.on : null } : null,
      source: p.kind === 'note' && isObject(p.source) ? { ...p.source } : null,
      adr: p.kind === 'research' ? buildAdr(p.adr) : null,
      sample: p.sample === true,
      // 審核：站長看過、在 studio 勾了「已審」（reviewed: true）才公開；沒寫或 false 都算未審，只有開發者看得到（預設值見 isReviewed）。
      reviewed: isReviewed(p, 'post'),
      // 三態（未審／待終審／已審，見 reviewState）：只給開發者畫面分徽章、數待辦用；公開規則仍只看上面的 reviewed。
      review: reviewState(p),
    });
  });
  return posts.sort((a, b) => a.planned !== b.planned ? (a.planned ? 1 : -1)
    : a.planned ? a.order - b.order : (b.date ?? '').localeCompare(a.date ?? '') || a.order - b.order);
}

/**
 * 系列順序的單一來源：data/columns.json 每個系列的 episodes（陣列位置就是集數）。放在這裡（不是 core/columns.js）是因為每一頁都會載入
 * core/posts.js，core/site.js 用它不必多抓一個檔。回傳 Map<文章代號, { id: 系列代號, order: 從 1 算的位置 }>；
 * 同一篇列在兩個系列時以先出現的為準（check-site 會擋這種情形）。
 */
export function episodeOrder(columnsRaw) {
  const out = new Map();
  for (const s of isObject(columnsRaw) && Array.isArray(columnsRaw.series) ? columnsRaw.series : []) {
    if (!isObject(s) || typeof s.id !== 'string' || !Array.isArray(s.episodes)) continue;
    s.episodes.forEach((id, i) => { if (typeof id === 'string' && !out.has(id)) out.set(id, { id: s.id, order: i + 1 }); });
  }
  return out;
}

/**
 * 文章的 series.order 可以不寫：沒寫（buildPosts 給 0）就用 columns.json episodes 的位置補上；有寫就照原樣（寫錯由 check-site 的
 * validateColumns 擋）。只補 series.id 對得上的系列；不在任何 episodes 的文章不動。回傳新的清單，不改傳進來的物件。
 */
export function withSeriesOrder(posts, columnsRaw) {
  const where = episodeOrder(columnsRaw);
  return (posts ?? []).map(p => {
    if (!p?.series || p.series.order) return p;
    const at = where.get(p.id);
    return at && at.id === p.series.id ? { ...p, series: { ...p.series, order: at.order } } : p;
  });
}

/** 一般瀏覽者看得到的文章：不是範例（sample），而且站長審過（reviewed: true）。全站唯一的公開規則。 */
export const isPublicPost = post => !post.sample && post.reviewed === true;
/** 依身分給文章（core/dev-mode.js 的 getViewer）：'developer' 全部，其他（visitor）只有公開的。全站的文章清單與數字都從這裡來。 */
/** 文章與專欄分開算：專欄＝排進「專欄系列」（columns.json place 不是 writing）的單集，column.html；文章＝其餘的，writing.html（寫作系列的單集也在這；不屬於任何系列的研究文不列）。 */
export const isColumnPost = post => Boolean(post.series) && post.inColumn !== false;   // inColumn：core/site.js 依 columns.json 的 place 標上
export const isWritingPost = post => !isColumnPost(post) && (post.kind !== 'research' || Boolean(post.series));
export const postsFor = (posts, viewer) => viewer === 'developer' ? posts : posts.filter(isPublicPost);

/**
 * 一篇文章「存在、但還沒審」（2026-12-15）：不是範例、不是規劃中、而且 reviewed 不是 true。訪客點到這種文章的連結時，畫面講「作者還在趕工審核」，
 * 而不是「沒有這篇文章」。規劃中（還沒寫）與範例都不算：那兩種跟審核無關，照舊當作沒有這篇。
 */
export const isPendingPost = post => !post.sample && !post.planned && post.reviewed !== true;

/**
 * 文章頁（post.html?id=…）要畫哪一種：posts 是**沒有依身分過濾**的整份清單（core/site.js 在過濾前留一份），key 是代號或 7 碼 hash。
 * - { status: 'open' }：這個身分看得到（公開，或 developer）→ 照舊畫整篇。
 * - { status: 'pending', place }：存在、但 visitor 還看不到（isPendingPost）→ 畫「審核中」。place 是 'column'（專欄系列的單集）或 'writing'，
 *   只給「回到哪裡」的按鈕用；**絕不回傳標題、摘要、系列代號、集數**，呼叫的人拿不到就不可能洩漏。
 * - { status: 'missing', place: null }：沒有這個 key、或是 sample／規劃中的看不到的文章 → 照舊「沒有這篇文章」。
 * developer 身分永遠是 open 或 missing（看得到全部，沒有「審核中」這回事）。
 */
export function postAccess(posts, key, viewer) {
  const k = typeof key === 'string' ? key : '';
  const post = k ? (posts ?? []).find(p => p.id === k || (p.hash && p.hash === k)) : undefined;
  if (!post) return { status: 'missing', place: null };
  if (viewer === 'developer' || isPublicPost(post)) return { status: 'open', place: null };
  return isPendingPost(post) ? { status: 'pending', place: isColumnPost(post) ? 'column' : 'writing' } : { status: 'missing', place: null };
}

/**
 * 研究文章的 ADR 摘要：{ context, options: [{ name, tradeoff }], decision, consequences, evidence: [{ label, url }] }，文字都是 { zh, en }。
 * 背景、決定、後果缺一個，或一個選項都沒有，就當作沒有（null），畫面不畫半張卡；格式錯的選項與證據跳過。
 */
export function buildAdr(v) {
  if (!isObject(v)) return null;
  const context = bilingual(v.context), decision = bilingual(v.decision), consequences = bilingual(v.consequences);
  const options = (Array.isArray(v.options) ? v.options : []).filter(isObject)
    .map(o => ({ name: bilingual(o.name), tradeoff: bilingual(o.tradeoff) })).filter(o => o.name);
  const evidence = (Array.isArray(v.evidence) ? v.evidence : []).filter(isObject)
    .map(x => ({ label: bilingual(x.label), url: filled(x.url) ? x.url : null })).filter(x => x.label);
  if (!context || !decision || !consequences || !options.length) return null;
  return { context, options, decision, consequences, evidence };
}

/**
 * ADR 卡片裡一格文字的分行（2026-12-15）：字串裡用「\n」分行，例如 "好處：…\n代價與已知限制：…"。
 * 沒有「\n」→ 回傳 null，畫面照原樣整段顯示（舊資料不變）。有「\n」→ 一行一筆 { label, text }，空行跳過：
 * 行首到第一個冒號是短標籤（中文全形「：」最多 16 字；英文「: 」最多 40 字、不含句讀）就拆成 label（不含冒號），其餘是 text；
 * 只有標籤的一行（"好處："）text 是空字串，內容在下一行。不像標籤的（句子裡的冒號、時間 12:30）label 是 null。
 * 項目符號開頭的行（「・」「•」「‧」「·」或「- 」「* 」，2026-12-16）多一個 bullet: true，符號拿掉（畫面自己畫）；
 * 這種行開頭的「短詞：」仍拆成 label，但它是這一條的開頭詞，不是分類標籤（畫面不畫成小標籤）。
 */
export function adrLines(text) {
  if (typeof text !== 'string' || !text.includes('\n')) return null;
  return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(raw => {
    const b = raw.match(/^(?:[・•‧·]\s*|[-*]\s+)(?=\S)/);
    const line = b ? raw.slice(b[0].length) : raw;
    const zh = line.match(/^([^：:。，、；！？\s][^：:。，、；！？]{0,15})：\s*(.*)$/);
    const en = !zh && line.match(/^([A-Za-z][A-Za-z0-9 '’()&/-]{0,39}):(?:\s+(.*))?$/);
    const m = zh || en;
    const out = m ? { label: m[1].trim(), text: (m[2] ?? '').trim() } : { label: null, text: line };
    return b ? { ...out, bullet: true } : out;
  });
}

// 段落中間的分類標籤（adrParts 用）：「好處：」「代價：」「Gains: 」「Costs: 」…，在段首或句末標點之後
const LABEL_WORDS = '(?:好處|優點|壞處|缺點|代價與已知限制|代價|限制|Upside|Downside|Gains?|Benefits?|Pros|Cons|Costs and known limits|Costs?|Limits)\\s*[:：]';
const INLINE_LABEL = new RegExp(`(?:^|(?<=[。；！？;.!?]\\s*))(?=${LABEL_WORDS})`, 'g'), LABEL_FIRST = new RegExp(`^${LABEL_WORDS}`);

/**
 * 畫 ADR 欄位用的分段（2026-12-16）：有「\n」→ 同 adrLines。沒有「\n」、但段落裡寫了「好處：…。代價：…」這種分類標籤
 * （段首或句末標點之後的好處／代價／Gains／Costs…加冒號）→ 在每個標籤前切開，一段一筆 { label, text }，標籤照 adrLines 拆；
 * 標籤之前的開頭一段照原文（label: null，不猜它的冒號）。都沒有 → null，整段照原樣。資料不用改：舊的一段式寫法畫出來也會分段。
 */
export function adrParts(text) {
  const lines = adrLines(text);
  if (lines || typeof text !== 'string') return lines;
  const parts = text.trim().split(INLINE_LABEL).map(s => s.trim()).filter(Boolean);
  if (!parts.some(p => LABEL_FIRST.test(p))) return null;
  return parts.map(p => LABEL_FIRST.test(p) ? adrLines(`${p}\n`)[0] : { label: null, text: p });
}

/**
 * ADR 分類標籤的種類（2026-12-16，畫成小標籤時的色調）：'pro'（好處、優點、Upside、Gains、Benefits…）、'con'（代價、壞處、缺點、限制、風險、
 * Downside、Costs、Cons、Limits…，含「代價與已知限制」「Costs and known limits」這類以它們開頭的）、其他 null（中性）。顏色只是輔助，標籤字本身就在。
 */
export function adrLabelKind(label) {
  if (typeof label !== 'string') return null;
  const s = label.trim();
  if (/^(好處|優點|優勢|益處)/.test(s) || /^(upsides?|gains?|benefits?|pros|advantages?)\b/i.test(s)) return 'pro';
  if (/^(代價|壞處|缺點|限制|風險|已知限制|成本)/.test(s) || /^(downsides?|costs?|cons|drawbacks?|disadvantages?|limits?|limitations?|risks?)\b/i.test(s)) return 'con';
  return null;
}

/**
 * ADR「決定」一整段（沒有「\n」）的第一句（2026-12-16）：卡片把第一句稍微強調、其餘照一般字重，不再整段粗體。
 * 第一句到第一個「。！？」為止（連同緊跟的右引號、右括號；英文是後面接空白的「. ! ?」，所以 0.5 的點不算）；
 * 回傳 { lead, rest }，rest 含原本句子之間的空白。
 * 只有一句、第一句超過 80 字（強調一大塊等於沒強調）、或不是字串 → null，整段照一般字重。
 */
export function adrLead(text) {
  if (typeof text !== 'string') return null;
  const m = text.trim().match(/^(.+?(?:[。！？][」』）"”]*|[.!?]["”)]*(?=\s)))(\s*\S[\s\S]*)$/);
  return m && m[1].length <= 80 ? { lead: m[1], rest: m[2] } : null;
}

/**
 * 篩選：{ topic, kind, status: 'published'|'planned', year, sample: false（拿掉範例）, project: 作品代號（refs.projects 有它）}；沒給的條件不篩。
 */
export function filterPosts(posts, { topic, kind, status, year, sample, project } = {}) {
  return posts.filter(p => (!topic || p.topics.includes(topic)) && (!kind || p.kind === kind) && (!status || p.status === status) &&
    (!year || (p.date ?? '').startsWith(String(year))) && (sample === undefined || p.sample === sample) &&
    (!project || p.refs.projects.includes(project)));
}

/**
 * 要讀哪一個正文檔：目前語言有就用，沒有就退到另一個（fallback: true）。規劃中、或一個語言都沒有就回傳 null。
 * 檔名一律是 posts/<id>.<lang>.md（不寫檔頭）。
 */
export function bodyFile(post, lang) {
  if (!post || post.planned || !post.langs.length) return null;
  const use = post.langs.includes(lang) ? lang : post.langs.includes('zh') ? 'zh' : post.langs[0];
  return { file: `posts/${post.id}.${use}.md`, lang: use, fallback: use !== lang };
}

/** 有文章的年份，新到舊。 */
export const yearsOf = posts => [...new Set(posts.filter(p => p.date).map(p => p.date.slice(0, 4)))].sort().reverse();
