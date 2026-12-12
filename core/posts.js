// 文章（data/posts.json）的純邏輯：整理清單、篩選、挑正文檔。不碰畫面，node --test 測得到。說明見 core/README.md。
export const KINDS = ['article', 'tutorial', 'note', 'research'];
/** 研究文章（kind: "research"）的 ADR 摘要有哪些欄位；說明見 core/README.md「研究專欄」。 */
export const ADR_KEYS = ['context', 'options', 'decision', 'consequences', 'evidence'];
export const STATUSES = ['published', 'planned', 'draft'];
export const LANGS = ['zh', 'en'];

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
      series: isObject(p.series) && typeof p.series.id === 'string' ? { id: p.series.id, order: Number(p.series.order) || 0 } : null,
      tested: isObject(p.tested) ? { env: typeof p.tested.env === 'string' ? p.tested.env : null, on: typeof p.tested.on === 'string' ? p.tested.on : null } : null,
      source: p.kind === 'note' && isObject(p.source) ? { ...p.source } : null,
      adr: p.kind === 'research' ? buildAdr(p.adr) : null,
      sample: p.sample === true,
      // 審核：站長看過、在 studio 勾了「已審」（reviewed: true）才公開；沒寫或 false 都算未審，只有開發者看得到。
      reviewed: p.reviewed === true,
    });
  });
  return posts.sort((a, b) => a.planned !== b.planned ? (a.planned ? 1 : -1)
    : a.planned ? a.order - b.order : (b.date ?? '').localeCompare(a.date ?? '') || a.order - b.order);
}

/** 一般瀏覽者看得到的文章：不是範例（sample），而且站長審過（reviewed: true）。全站唯一的公開規則。 */
export const isPublicPost = post => !post.sample && post.reviewed === true;
/** 依身分給文章（core/dev-mode.js 的 getViewer）：'developer' 全部，其他（visitor）只有公開的。全站的文章清單與數字都從這裡來。 */
/** 文章與專欄分開算：專欄＝排進「專欄系列」（columns.json place 不是 writing）的單集，column.html；文章＝其餘的，writing.html（寫作系列的單集也在這；不屬於任何系列的研究文不列）。 */
export const isColumnPost = post => Boolean(post.series) && post.inColumn !== false;   // inColumn：core/site.js 依 columns.json 的 place 標上
export const isWritingPost = post => !isColumnPost(post) && (post.kind !== 'research' || Boolean(post.series));
export const postsFor = (posts, viewer) => viewer === 'developer' ? posts : posts.filter(isPublicPost);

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
