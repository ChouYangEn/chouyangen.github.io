// Loads the rules of games/nest-escape (the part of its page between the "levels" heading and @rules-end, plus the small maths and
// the ingredients) into Node, without WebGL or the page around it, so tests can play the chambers. Effects become no-ops.
import { readFileSync } from 'node:fs';

export function loadNestRules(url = new URL('../games/nest-escape/index.html', import.meta.url)) {
  const html = readFileSync(url, 'utf8');
  const start = html.indexOf('<script type="module">') + 22;
  const js = html.slice(start, html.indexOf('</script>', start));
  const cut = (a, b) => { const i = js.indexOf(a), j = js.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`nest-escape: marker not found: ${a}`); return js.slice(i, j); };
  const src = cut('// ---------- small maths', '// ---------- mesh builder') + cut('// ---------- the ingredients', '// ---------- meshes')
    + cut('// ---------- levels', '// @rules-end');
  const noop = new Proxy({}, { get: () => () => {} });
  return new Function('fx', src + `
return { LEVELS, DUO_LEVELS, buildState, tick, restartFromFlag, CHARS, CHAR_IDS, code, bodyHits, pHH, SOLID, DT, G_ACC, SAFE_DROP, DUO_SEP,
  T: { EMPTY: T_EMPTY, DIRT: T_DIRT, ONEWAY: T_ONEWAY, WATER: T_WATER, GATE: T_GATE, GATE_OPEN: T_GATE_OPEN, SEAL: T_SEAL } };`)(noop);
}
