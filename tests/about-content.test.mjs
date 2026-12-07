// The About page's ability cards and radar charts in data/site.json (format in core/README.md, "關於頁：能力卡與雷達圖").
import test from 'node:test';
import assert from 'node:assert/strict';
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

test('team details and the ADR card stay marked as to be added', () => {
  const [site] = fresh();
  const team = card(site, 'teamwork');
  assert.ok(team.todo.length >= 1 && team.todo.every(t => /待補/.test(t.zh)));
  assert.doesNotMatch(JSON.stringify(team), /\d{4}\s*年|\b(19|20)\d{2}\b/, 'no years written for the team card');
  assert.equal(card(site, 'adr-architecture').placeholder, true);
  assert.ok(card(site, 'tools').rows.every(r => r.level === null), 'levels stay null (to be added) until the owner fills them in');
});

test('the radar values are placeholders on every axis of both charts', () => {
  const [site] = fresh();
  assert.equal(site.radar.charts.length, 2);
  for (const c of site.radar.charts) {
    assert.equal(c.placeholder, true);
    assert.deepEqual(Object.keys(c.values).sort(), site.radar.axes.map(a => a.id).sort());
  }
});

test('bad cards, tables and radars give readable errors', () => {
  const [site, data] = fresh();
  const ai = card(site, 'ai-agents');
  ai.examples[0].projects = ['nope'];
  ai.skills.push({ id: 'mcp', label: { zh: '重複', en: 'Dup' }, status: 'known', projects: [] });
  card(site, 'teamwork').how.push({ zh: '只有中文', en: '' });
  card(site, 'tools').rows.push({ name: 'Rust', kind: 'language', level: 'guru', projects: [] }, { name: '', kind: 'x', level: null, projects: [] });
  card(site, 'adr-architecture').deep = ['nope'];
  site.radar.charts[0].values['ai-agents'] = 9;
  site.radar.charts[1].values.extra = 1;
  delete site.radar.charts[1].values.leading;
  const errors = validate(site, data).join('\n');
  for (const part of ['找不到作品「nope」', '代號要是獨一無二', '做法（how）每一條的中文和英文都要填', 'level 只能是 null（待補）', '名稱（name）要填', 'kind 只能是',
    '深潛連結（deep）：找不到作品「nope」', '軸「ai-agents」的值要是 0 到 5 的數字', '「extra」不是任何一個軸', '軸「leading」的值要是 0 到 5']) assert.match(errors, new RegExp(part.replace(/[()]/g, '\\$&')));
});

test('the radar may be left out; a broken one is refused', () => {
  const [site, data] = fresh();
  delete site.radar;
  assert.deepEqual(validate(site, data), []);
  site.radar = { max: 5, axes: [{ id: 'a', label: { zh: 'a', en: 'a' } }], charts: [] };
  const errors = validate(site, data);
  assert.equal(errors.length, 2);
  site.radar = 'nope';
  assert.equal(validate(site, data).length, 1);
});
