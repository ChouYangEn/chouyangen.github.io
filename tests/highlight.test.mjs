import test from 'node:test';
import assert from 'node:assert/strict';
import { highlight, highlightLang } from '../core/highlight.js';
import { parseMarkdown, renderMarkdown } from '../core/markdown.js';

// 指定文字被切成哪一種；同一段文字出現多次時看第一個
const kindOf = (tokens, text) => tokens.find(t => t.text === text)?.kind;
const joined = tokens => tokens.map(t => t.text).join('');

test('language names and aliases', () => {
  assert.equal(highlightLang('py'), 'python');
  assert.equal(highlightLang('TS'), 'typescript');
  assert.equal(highlightLang('js'), 'typescript');
  assert.equal(highlightLang('c#'), 'csharp');
  assert.equal(highlightLang('csharp'), 'csharp');
  assert.equal(highlightLang('cpp'), 'c');
  assert.equal(highlightLang('rs'), 'rust');
  assert.equal(highlightLang('java'), 'java');
  assert.equal(highlightLang('yaml'), null);
  assert.equal(highlightLang(null), null);
});

test('unknown language comes back as one plain token; empty code gives nothing', () => {
  assert.deepEqual(highlight('a: 1\nb: "x"', 'yaml'), [{ kind: null, text: 'a: 1\nb: "x"' }]);
  assert.deepEqual(highlight('x = 1', null), [{ kind: null, text: 'x = 1' }]);
  assert.deepEqual(highlight('', 'python'), []);
});

const SAMPLES = {
  python: '@dataclass\nclass User:\n    def name(self) -> str:  # 名字\n        return f"{self.id}" + \'\'\'x\n\'\'\' + r"\\d" * 0x1F\n',
  ts: '@Injectable()\nclass A implements B {\n  // c\n  get(id: string): User { return `t ${id}`; /* x */ }\n}\nconst n = 1.5e3;\n',
  java: '@Override\npublic String toString() { char c = \'a\'; return "x" + 42L; }\n',
  csharp: '#region X\n[Serializable]\npublic class C { string p = @"C:\\dir"; var s = $"{p}!"; int n = 7; }\n#endregion\n',
  c: '#include <stdio.h>\nint main(void) { printf("%d\\n", sizeof(int)); return \'\\0\'; }\n',
  rust: '#[derive(Debug)]\nfn first<\'a>(s: &\'a str) -> Option<char> { println!("{}", r#"raw"#); let c = \'x\'; s.chars().next() }\n',
};

test('every sample round-trips: the pieces joined back are exactly the source', () => {
  for (const [lang, src] of Object.entries(SAMPLES)) assert.equal(joined(highlight(src, lang)), src, lang);
});

test('python', () => {
  const t = highlight(SAMPLES.python, 'python');
  assert.equal(kindOf(t, '@dataclass'), 'meta');
  assert.equal(kindOf(t, 'class'), 'kw');
  assert.equal(kindOf(t, 'User'), 'type');
  assert.equal(kindOf(t, 'str'), 'type');
  assert.equal(kindOf(t, 'name'), 'fn');
  assert.equal(kindOf(t, '# 名字'), 'com');
  assert.equal(kindOf(t, 'f"{self.id}"'), 'str');
  assert.equal(kindOf(t, "'''x\n'''"), 'str', 'triple-quoted string spans lines');
  assert.equal(kindOf(t, 'r"\\d"'), 'str');
  assert.equal(kindOf(t, '0x1F'), 'num');
});

test('typescript', () => {
  const t = highlight(SAMPLES.ts, 'ts');
  assert.equal(kindOf(t, '@Injectable'), 'meta');
  assert.equal(kindOf(t, 'implements'), 'kw');
  assert.equal(kindOf(t, 'string'), 'type');
  assert.equal(kindOf(t, '// c'), 'com');
  assert.equal(kindOf(t, '/* x */'), 'com');
  assert.equal(kindOf(t, '`t ${id}`'), 'str');
  assert.equal(kindOf(t, '1.5e3'), 'num');
  assert.equal(kindOf(t, 'get'), 'kw');
});

test('java', () => {
  const t = highlight(SAMPLES.java, 'java');
  assert.equal(kindOf(t, '@Override'), 'meta');
  assert.equal(kindOf(t, 'String'), 'type');
  assert.equal(kindOf(t, 'toString'), 'fn');
  assert.equal(kindOf(t, "'a'"), 'str');
  assert.equal(kindOf(t, '42L'), 'num');
});

test('csharp', () => {
  const t = highlight(SAMPLES.csharp, 'c#');
  assert.equal(kindOf(t, '#region X'), 'meta');
  assert.equal(kindOf(t, '@"C:\\dir"'), 'str', 'verbatim string: backslash is literal');
  assert.equal(kindOf(t, '$"{p}!"'), 'str');
  assert.equal(kindOf(t, 'string'), 'type');
  assert.equal(kindOf(t, 'var'), 'kw');
});

test('c and c++', () => {
  const t = highlight(SAMPLES.c, 'c');
  assert.equal(kindOf(t, '#include <stdio.h>'), 'meta');
  assert.equal(kindOf(t, '"%d\\n"'), 'str');
  assert.equal(kindOf(t, 'printf'), 'fn');
  assert.equal(kindOf(t, 'sizeof'), 'kw');
  assert.equal(kindOf(t, "'\\0'"), 'str');
  assert.equal(highlight('std::vector<int> v;', 'cpp').find(t => t.text === 'vector').kind, 'type');
});

test('rust: attributes, lifetimes, chars, macros, raw strings', () => {
  const t = highlight(SAMPLES.rust, 'rust');
  assert.equal(kindOf(t, '#[derive(Debug)]'), 'meta');
  assert.equal(kindOf(t, "'a"), 'type', 'lifetime is not a char literal');
  assert.equal(kindOf(t, "'x'"), 'str');
  assert.equal(kindOf(t, 'println!'), 'meta');
  assert.equal(kindOf(t, 'r#"raw"#'), 'str');
  assert.equal(kindOf(t, 'Option'), 'type');
  assert.equal(kindOf(t, 'fn'), 'kw');
});

test('a number glued to a name is part of the name', () => {
  const t = highlight('x1 = y2 + 3', 'python');
  assert.equal(kindOf(t, '3'), 'num');
  assert.ok(!t.some(tok => tok.kind === 'num' && tok.text !== '3'));
});

test('markdown: highlighted code renders as spans, plain text stays text, c# fences work', () => {
  const h = (tag, attrs = {}, ...children) => ({ tag, attrs: attrs ?? {}, children: children.flat(Infinity).filter(c => c != null && c !== '') });
  const [pre] = renderMarkdown(parseMarkdown('```python\nreturn 1  # x\n```'), { h });
  const code = pre.children[0];
  assert.equal(pre.attrs['data-lang'], 'python');
  assert.deepEqual(code.children, [
    { tag: 'span', attrs: { class: 'tok-kw' }, children: ['return'] }, ' ',
    { tag: 'span', attrs: { class: 'tok-num' }, children: ['1'] }, '  ',
    { tag: 'span', attrs: { class: 'tok-com' }, children: ['# x'] },
  ]);
  const [plain] = renderMarkdown(parseMarkdown('```yaml\na: 1\n```'), { h });
  assert.deepEqual(plain.children[0].children, ['a: 1']);
  const [cs] = renderMarkdown(parseMarkdown('```c#\nvar x = 1;\n```'), { h });
  assert.equal(cs.tag, 'pre');
  assert.equal(cs.attrs['data-lang'], 'c#');
});
