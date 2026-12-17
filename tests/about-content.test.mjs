// The About page's ability cards and the three-layer radar in data/site.json (format in core/README.md, "關於頁：能力卡與雷達圖").
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { read, validate, SKILL_STATUS } from '../tools/content.mjs';

const fresh = () => [read('site'), read('projects')];
const card = (site, id) => site.capabilities.find(c => c.id === id);

test('the six ability cards are there, in both languages, and pass the checks', () => {
  const [site, data] = fresh();
  assert.deepEqual(validate(site, data), []);
  assert.deepEqual(site.capabilities.map(c => c.id), ['ai-agents', 'teamwork', 'adr-architecture', 'trading', 'games', 'tools']);
  for (const c of site.capabilities) {
    assert.ok(c.label.zh && c.label.en && c.text.zh && c.text.en, c.id);
    for (const x of [...(c.how ?? []), ...(c.todo ?? []), ...(c.examples ?? []).map(e => e.text)]) assert.ok(x.zh.trim() && x.en.trim(), c.id);
  }
});

test('the AI card has both tag states, and changing one tag is one value', () => {
  const [site, data] = fresh();
  const ai = card(site, 'ai-agents');
  const states = new Set(ai.skills.map(s => s.status));
  assert.deepEqual([...states].sort(), [...SKILL_STATUS].sort());
  for (const s of ai.skills.filter(s => s.status === 'known')) assert.ok(s.projects.length, `${s.id} is known, so it names a project`);
  ai.skills.find(s => s.status === 'learning').status = 'known';
  assert.deepEqual(validate(site, data), []);
  ai.skills[0].status = 'expert';
  assert.match(validate(site, data).join('\n'), /status 只能是 "known"/);
});

test('startup team details stay marked as to be added; the ADR card is written by the owner', () => {
  const [site] = fresh();
  const team = card(site, 'teamwork');
  assert.ok(team.todo.length >= 1 && team.todo.every(t => /待補/.test(t.zh)));
  assert.doesNotMatch(JSON.stringify(team), /\d{4}\s*年|\b(19|20)\d{2}\b/, 'no years written for the team card');
  const adr = card(site, 'adr-architecture');
  assert.equal(adr.placeholder, false);
  assert.ok(adr.text.zh && adr.text.en, 'the ADR card has text in both languages');
  assert.ok(card(site, 'tools').rows.every(r => r.level === null), 'levels stay null (to be added) until the owner fills them in');
});

test('one radar, three layers: ability, time and an inferred interest; every score has a value and evidence', () => {
  const [site, data] = fresh();
  const r = site.radar;
  assert.deepEqual(r.layers.map(l => l.id), ['ability', 'time', 'interest']);
  assert.equal(r.layers.find(l => l.id === 'interest').inferred, true, 'interest is labelled as an inference');
  assert.ok(r.layers.filter(l => l.id !== 'interest').every(l => !l.inferred));
  assert.ok(r.axes.length >= 6 && r.axes.length <= 8, `6 to 8 axes, got ${r.axes.length}`);
  for (const a of r.axes) assert.ok(a.short?.zh && a.short?.en, `${a.id} has a short label for the chart`);
  const slugs = new Set(data.projects.map(p => p.slug));
  for (const l of r.layers) {
    assert.deepEqual(Object.keys(l.scores).sort(), r.axes.map(a => a.id).sort(), l.id);
    for (const [id, s] of Object.entries(l.scores)) {
      assert.ok(Number.isInteger(s.value * 2) && s.value >= 0 && s.value <= r.max, `${l.id}/${id}: whole or half steps, 0..max`);
      assert.ok(s.basis.zh.length >= 12 && s.basis.en.length >= 24, `${l.id}/${id}: the evidence is a real sentence`);
      for (const p of s.projects ?? []) assert.ok(slugs.has(p), `${l.id}/${id}: ${p}`);
    }
  }
  assert.equal(r.charts, undefined, 'the old two-chart format is gone');
});

test('a draft radar carries a visible note; once the owner confirms (draft: false) no note is needed', () => {
  const [site, data] = fresh();
  if (site.radar.draft) {   // the owner turns this off after reviewing the numbers (HumanTestList)
    assert.match(site.radar.note.zh, /初稿/);
    assert.match(site.radar.note.en, /Draft/);
  }
  site.radar.draft = true;
  delete site.radar.note;
  assert.match(validate(site, data).join('\n'), /draft 是 true 時要寫說明/);
  site.radar.draft = false;
  assert.deepEqual(validate(site, data), [], 'a confirmed radar needs no note');
});

test('evidence counts quoted in the radar match the data they point at', () => {
  const [site, data] = fresh();
  const deep = data.projects.filter(p => p.deep && Object.keys(p.deep).length);
  const conv = deep.filter(p => (Array.isArray(p.deep.conventions) ? p.deep.conventions.length : p.deep.conventions));
  const basis = (layer, axis) => site.radar.layers.find(l => l.id === layer).scores[axis].basis.en;
  assert.match(basis('time', 'leading'), new RegExp(`${conv.length} of the ${deep.length} deep dives`));
  assert.deepEqual(site.radar.layers.find(l => l.id === 'time').scores.leading.projects.sort(), conv.map(p => p.slug).sort());
  const play = data.projects.filter(p => p.category === 'play').length;
  const sim = data.projects.filter(p => p.category === 'sim').length;
  const others = Object.values(Object.groupBy(data.projects.filter(p => !['play', 'sim'].includes(p.category)), p => p.category)).map(list => list.length);
  assert.match(basis('interest', 'games'), new RegExp(`Play has ${play} entries and Simulators ${sim}`));
  assert.match(site.radar.layers.find(l => l.id === 'interest').scores.games.basis.zh, new RegExp(`「好玩的」分類有 ${play} 件，加上「模擬器」${sim} 件`));
  assert.ok(others.every(n => play + sim > n), '"together the most of any category" still holds');
  const games = data.projects.filter(p => p.category === 'play' && p.type === 'game').length;
  assert.match(basis('ability', 'games'), new RegExp(`^${games} games`));
  assert.match(basis('time', 'games'), new RegExp(`\\(${games} games plus the 4D slicer, ${games + 1} in all\\)`));
  assert.equal(site.radar.layers.find(l => l.id === 'time').scores.games.projects.length, games + 1, 'the time layer lists every game and the slicer');
  const ai = card(site, 'ai-agents').skills;
  assert.match(basis('ability', 'ai-agents'), new RegExp(`${ai.filter(s => s.status === 'known').length} of the ${ai.length} skill tags`));
});

// activity.json is refreshed every day by a workflow, so the day counts are a snapshot: they are checked only against the file of radar.asOf.
// The radar is a snapshot dated radar.asOf; data/activity.json is a rolling 90-day window refreshed daily, so it cannot be compared
// with it after that day. Check instead that the snapshot agrees with itself: one day total, and the same SYNOX counts everywhere.
test('activity day counts in the time layer agree with each other (snapshot of the radar date)', () => {
  const [site] = fresh();
  const time = site.radar.layers.find(l => l.id === 'time');
  const basis = axis => time.scores[axis].basis.en;
  const total = time.hint.en.match(new RegExp(`as of ${site.radar.asOf}, (\\d+) recorded days`))?.[1];
  assert.ok(total, 'the time hint names the radar date and its number of recorded days');
  const [, a1, b1, n1] = basis('ai-agents').match(/(\d+) and (\d+) of (\d+) recorded days/);
  const [, n2, a2, b2] = basis('architecture').match(/of the (\d+) recorded days in the last 90, SYNOX was active on (\d+) and SYNOX_Libs on (\d+)/);
  assert.deepEqual([n1, n2], [total, total]);
  assert.deepEqual([a1, b1], [a2, b2]);
  assert.match(basis('dev-tools'), /shunda-ime was active on \d+ days, PersonalToolZoo on \d+/);
});

test('bad cards, tables and radars give readable errors', () => {
  const [site, data] = fresh();
  const ai = card(site, 'ai-agents');
  ai.examples[0].projects = ['nope'];
  ai.skills.push({ id: 'mcp', label: { zh: '重複', en: 'Dup' }, status: 'known', projects: [] });
  card(site, 'teamwork').how.push({ zh: '只有中文', en: '' });
  card(site, 'tools').rows.push({ name: 'Rust', kind: 'language', level: 'guru', projects: [] }, { name: '', kind: 'x', level: null, projects: [] });
  card(site, 'adr-architecture').deep = ['nope'];
  const [ability, time, interest] = site.radar.layers;
  ability.scores['ai-agents'].value = 9;
  time.scores.extra = { value: 1, basis: { zh: 'x', en: 'x' } };
  delete time.scores.leading;
  interest.scores.games.basis = { zh: '只有中文', en: '' };
  interest.scores.frontend.projects = ['nope2'];
  site.radar.axes[0].short = { zh: '架構', en: '' };
  site.radar.asOf = 'yesterday';
  site.radar.layers.push({ id: 'fourth', label: { zh: '四', en: 'Four' }, scores: {} });
  const errors = validate(site, data).join('\n');
  for (const part of ['找不到作品「nope」', '代號要是獨一無二', '做法（how）每一條的中文和英文都要填', 'level 只能是 null（待補）', '名稱（name）要填', 'kind 只能是',
    '深潛連結（deep）：找不到作品「nope」', '軸「ai-agents」的值要是 0 到 5 的數字', '「extra」不是任何一個軸', '軸「leading」沒有分數',
    '軸「games」要寫依據', '找不到作品「nope2」', '短名稱（short）', '最多 3 層', 'asOf（依據的資料日期）']) assert.match(errors, new RegExp(part.replace(/[()]/g, '\\$&')));
});

test('the radar may be left out; a broken one or the old format is refused', () => {
  const [site, data] = fresh();
  delete site.radar;
  assert.deepEqual(validate(site, data), []);
  site.radar = { max: 5, axes: [{ id: 'a', label: { zh: 'a', en: 'a' } }], layers: [] };
  assert.equal(validate(site, data).length, 2);
  site.radar = { max: 5, axes: [1, 2, 3].map(i => ({ id: `a${i}`, label: { zh: 'a', en: 'a' } })), charts: [{ id: 'x', values: {} }] };
  assert.match(validate(site, data).join('\n'), /舊格式的 charts 已經換成 layers/);
  site.radar = 'nope';
  assert.equal(validate(site, data).length, 1);
});
