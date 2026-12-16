import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const file = new URL('games/castle-clash/index.html', root);
const html = readFileSync(file, 'utf8');
const code = html.slice(html.indexOf('<script type="module">'), html.indexOf('</script>', html.indexOf('<script type="module">')));

test('castle clash keeps its progress with the shared device save', () => {
  const m = code.match(/import \{ loadSave, writeSave \} from '([^']+)'/);
  assert.ok(m, 'imports loadSave / writeSave');
  assert.ok(existsSync(new URL(m[1], file)), `${m[1]} resolves`);
  assert.match(code, /const SAVE_SLUG = 'castle-clash'/);
  assert.match(code, /function cleanSave\(/, 'a save is checked before it is used');
});

test('castle clash records a run once, and never a practice or debug run', () => {
  assert.equal(code.match(/GameScores\?\.record\(/g)?.length, 1, 'one record call');
  assert.match(code, /if \(run\.over\) return;/, 'finishRun cannot run twice');
  assert.match(code, /const scored = !run\.debug && !run\.practice;/);
});

test('castle clash: soldiers can be summoned and steered with mouse, keyboard and touch', () => {
  for (const id of ['aKnight', 'aBow', 'aStance', 'bTroop', 'bArch', 'bStance']) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const key of ['KeyQ', 'KeyR', 'KeyF']) assert.match(code, new RegExp(`code === '${key}'`), key);
  assert.match(html, /body\.playing:not\(\.touch\) #acts \{ display: flex; \}/, 'the desktop bar shows while playing without touch');
  // every word used on the new buttons exists in both languages
  for (const k of ['tArch', 'tStance', 'sn_follow', 'sn_hold', 'sn_charge', 'armory', 'a_bow', 'e_bow', 'cont', 'practice']) {
    assert.equal(code.match(new RegExp(`\\b${k}: '`, 'g'))?.length, 2, `${k} in zh and en`);
  }
});

test('castle clash keeps exactly two promo-marked cards', () => {
  assert.equal(html.match(/\sdata-promo[\s>]/g)?.length, 2);
});
