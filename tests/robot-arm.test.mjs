import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const json = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const page = readFileSync(new URL('playground/robot-arm/index.html', root), 'utf8');

test('the robot arm notes are listed as an embedded play item', () => {
  const p = json('data/lab-projects.json').projects.find(x => x.slug === 'robot-arm');
  assert.ok(p, 'in data/lab-projects.json');
  assert.equal(p.category, 'sim');   // a simulator (2026-12-12), still in the play hub
  assert.equal(p.open, 'embed');
  assert.equal(p.url, 'playground/robot-arm/');
  assert.ok(existsSync(new URL('playground/robot-arm/README.md', root)));
  const slot = json('data/site.json').play.find(x => x.id === 'robot-arm');
  assert.ok(slot, 'in the works page play area');
  assert.equal(slot.url, p.url);
});

test('every play icon has a drawn preview', () => {
  const art = readFileSync(new URL('layout/play-art.js', root), 'utf8');
  for (const s of json('data/site.json').play) if (s.icon) assert.match(art, new RegExp(`icon === '${s.icon}'`), s.icon);
});

test('it is framed as learning notes, not expertise', () => {
  const p = json('data/lab-projects.json').projects.find(x => x.slug === 'robot-arm');
  const words = [p.summary.zh, p.summary.en, page].join('\n');
  assert.match(p.summary.zh, /邊玩邊學/);
  assert.match(p.summary.en, /learning notes/i);
  assert.doesNotMatch(words, /\bexpert|專家|精通|skilled in|years of experience/i);
});

test('the page is self-contained and bilingual', () => {
  assert.doesNotMatch(page, /<(script|link|img|iframe)[^>]+(src|href)="https?:/i, 'no external assets');
  assert.doesNotMatch(page, /fetch\(|XMLHttpRequest|import\(/, 'no runtime requests');
  assert.match(page, /<math display="block">/, 'native MathML');
  const zh = page.match(/data-l="zh"/g).length, en = page.match(/data-l="en"/g).length;
  assert.equal(zh, en, 'every Chinese passage has an English twin');
  assert.match(page, /visibilitychange/);
  assert.match(page, /prefers-reduced-motion/);
});
