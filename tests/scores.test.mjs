import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAMES, MAX, MAX_BYTES, KEY_PREFIX, configOf, keyOf, dayKey, hashString, dailySeed, mulberry32, cleanEntry, compare, parseBoard, serialize,
  emptyBoard, addRun, todayOf, bestOf, load, save, record, clear, readBest, importLegacy, formatScore,
  RECENT, NAME_KEY, NAME_MAX, cleanName, loadName, saveName, recentOf, countUnnamed, claimRuns, activity, ago,
} from '../games/shared/scores.js';
import { gamesOf } from '../core/games.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const site = JSON.parse(read('data/site.json')), { projects } = JSON.parse(read('data/lab-projects.json'));

/** A localStorage stand-in; `broken` makes every call throw like a blocked frame. */
function memory(broken = false) {
  const m = new Map();
  const guard = () => { if (broken) throw new Error('blocked'); };
  return { m, getItem: k => (guard(), m.has(k) ? m.get(k) : null), setItem: (k, v) => (guard(), m.set(k, String(v))), removeItem: k => (guard(), m.delete(k)) };
}
const DEC7 = Date.UTC(2026, 11, 7, 10, 0, 0), DEC8 = Date.UTC(2026, 11, 8, 0, 30, 0);
const points = GAMES['snack-train'], time = GAMES['sky-hop'], seeds = GAMES['sprout-crew'];

test('days follow UTC; the daily seed is the same for everyone on a day and differs by game and by day', () => {
  assert.equal(dayKey(DEC7), '2026-12-07');
  assert.equal(dayKey(Date.UTC(2026, 11, 7, 23, 59, 59)), '2026-12-07');
  assert.equal(dayKey(new Date(DEC8)), '2026-12-08');
  // a time zone never changes the seed: the same instant is the same UTC day
  assert.equal(dailySeed('snack-train', DEC7), dailySeed('snack-train', Date.UTC(2026, 11, 7, 23, 0)));
  assert.equal(dailySeed('snack-train', DEC7), hashString('snack-train|2026-12-07'), 'derived from slug and date only');
  assert.notEqual(dailySeed('snack-train', DEC7), dailySeed('catch-star', DEC7));
  assert.notEqual(dailySeed('snack-train', DEC7), dailySeed('snack-train', DEC8));
  assert.equal(hashString('a'), hashString('a'));
  assert.ok(Number.isInteger(hashString('x')) && hashString('x') >= 0 && hashString('x') < 2 ** 32);
});

test('the seeded generator repeats exactly for a seed and stays in [0, 1)', () => {
  const a = mulberry32(dailySeed('catch-star', DEC7)), b = mulberry32(dailySeed('catch-star', DEC7)), c = mulberry32(dailySeed('catch-star', DEC8));
  const sa = Array.from({ length: 200 }, a), sb = Array.from({ length: 200 }, b), sc = Array.from({ length: 200 }, c);
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every(v => v >= 0 && v < 1));
  const mean = sa.reduce((s, v) => s + v, 0) / sa.length;
  assert.ok(mean > 0.4 && mean < 0.6, `roughly uniform (${mean})`);
  // a known value pins the algorithm, so a refactor cannot silently change everyone's daily level
  assert.equal(mulberry32(1)().toFixed(10), '0.6270739406');
});

test('top 10: best first, ties go to the faster time and then the earlier run; lower-is-better games sort the other way', () => {
  let board = emptyBoard();
  const scores = [50, 300, 120, 300, 10, 80, 999, 40, 70, 60, 20, 35];
  scores.forEach((s, i) => { board = addRun(board, points, { score: s }, DEC7 + i * 1000).board; });
  assert.equal(board.all.length, MAX);
  assert.deepEqual(board.all.map(e => e.s), [999, 300, 300, 120, 80, 70, 60, 50, 40, 35]);
  assert.ok(board.all[1].at < board.all[2].at, 'equal scores: the earlier run first');
  // a run that does not make the top 10 is not ranked and does not push anyone out
  const low = addRun(board, points, { score: 1 }, DEC7 + 60000);
  assert.equal(low.rankAll, 0);
  assert.equal(low.newBest, false);
  assert.deepEqual(low.board.all.map(e => e.s), board.all.map(e => e.s));
  const top = addRun(board, points, { score: 1000 }, DEC7 + 70000);
  assert.equal(top.rankAll, 1);
  assert.equal(top.newBest, true);
  assert.equal(top.prevBest.s, 999);
  // time trial: less is better
  let tb = emptyBoard();
  for (const s of [83.4, 61.2, 95]) tb = addRun(tb, time, { score: s }, DEC7).board;
  assert.deepEqual(tb.all.map(e => e.s), [61.2, 83.4, 95]);
  // seeds: more seeds first, then the faster time
  let sb = emptyBoard();
  for (const [s, t] of [[8, 100], [10, 140], [10, 120], [3, 30]]) sb = addRun(sb, seeds, { score: s, time: t }, DEC7).board;
  assert.deepEqual(sb.all.map(e => [e.s, e.t]), [[10, 120], [10, 140], [8, 100], [3, 30]]);
  assert.equal(compare(seeds)(sb.all[0], sb.all[1]) < 0, true);
});

test('today: a separate top 10 for the UTC day that starts empty on the next day; daily runs and extras are kept', () => {
  let board = emptyBoard();
  board = addRun(board, points, { score: 40, daily: true, combo: 6 }, DEC7).board;
  board = addRun(board, points, { score: 90 }, DEC7 + 5000).board;
  assert.deepEqual(todayOf(board, DEC7).map(e => e.s), [90, 40]);
  assert.deepEqual(todayOf(board, DEC7)[1], { s: 40, at: DEC7, day: '2026-12-07', daily: true, x: { combo: 6 } });
  assert.deepEqual(todayOf(board, DEC8), [], 'yesterday is not today');
  const next = addRun(board, points, { score: 10 }, DEC8);
  assert.equal(next.rankToday, 1, 'first run of a new day');
  assert.equal(next.rankAll, 3);
  assert.deepEqual(next.board.day, { key: '2026-12-08', list: [next.entry] });
  assert.deepEqual(next.board.all.map(e => e.s), [90, 40, 10], 'all-time keeps every day');
});

test('unusable scores are refused; extras are whitelisted integers', () => {
  for (const score of [NaN, Infinity, -1, '12', null, undefined, 2e9, 1.5]) assert.equal(addRun(emptyBoard(), points, { score }, DEC7), null, String(score));
  assert.equal(addRun(emptyBoard(), time, { score: 0 }, DEC7), null, 'a zero time is not a run');
  assert.equal(addRun(emptyBoard(), points, { score: 0 }, DEC7), null, 'nor are zero points');
  assert.equal(addRun(emptyBoard(), seeds, { score: 0, time: 90 }, DEC7), null, 'nor zero seeds');
  assert.ok(addRun(emptyBoard(), time, { score: 61.25 }, DEC7), 'times may have decimals');
  const e = cleanEntry({ s: 5, at: DEC7, x: { combo: 3, n: 2, evil: '<img>' }, daily: 'yes', name: 'x' }, points);
  assert.deepEqual(e, { s: 5, at: DEC7, day: '2026-12-07', x: { combo: 3 } });
  assert.equal(cleanEntry([1, 2], points), null);
  assert.equal(cleanEntry({ s: 5 }, points), null, 'a run needs a time stamp');
});

test('damaged storage: never throws, keeps what is still good, starts empty when nothing is', () => {
  const empty = emptyBoard();
  for (const text of [null, '', 'not json', '[]', '{"v":2,"all":[]}', 'null', '{"v":1,"all":"x","day":7}', '{'.repeat(50)]) assert.deepEqual(parseBoard(text, points), empty, String(text));
  const mixed = JSON.stringify({ v: 1, all: [{ s: 5, at: DEC7 }, { s: 'x', at: 1 }, null, { s: 70, at: DEC7 + 1, x: 'bad' }, { s: -3, at: 1 }],
    day: { key: '2026-12-07', list: [{ s: 5, at: DEC7, day: '2026-12-07' }, { s: 9, at: DEC8, day: '2026-12-08' }] } });
  const b = parseBoard(mixed, points);
  assert.deepEqual(b.all.map(e => e.s), [70, 5]);
  assert.deepEqual(b.day.list.map(e => e.s), [5], 'an entry from another day is not in today');
  assert.deepEqual(parseBoard(JSON.stringify({ v: 1, all: [], day: { key: 'tuesday', list: [{ s: 1, at: 1 }] } }), points).day, { key: '', list: [] });
  // a list longer than the cap is cut back to the best 10
  const long = JSON.stringify({ v: 1, all: Array.from({ length: 40 }, (_, i) => ({ s: i, at: DEC7 + i })), day: { key: '', list: [] } });
  assert.deepEqual(parseBoard(long, points).all.map(e => e.s), [39, 38, 37, 36, 35, 34, 33, 32, 31, 30]);
  // oversized text is ignored outright
  assert.deepEqual(parseBoard(`{"v":1,"pad":"${'x'.repeat(MAX_BYTES)}"}`, points), empty);
});

test('the stored board stays small: 10 + 10 full entries fit well under the cap', () => {
  let board = emptyBoard();
  for (let i = 0; i < 40; i++) board = addRun(board, seeds, { score: 100000 + i, time: 99999.9, daily: true, combo: 999999 }, DEC7 + i).board;
  const text = serialize(board);
  assert.ok(text.length < MAX_BYTES / 2, `${text.length} bytes`);
  assert.deepEqual(parseBoard(text, seeds), board, 'round-trips');
});

test('storage: record, reload, best, clear; a blocked storage never breaks the game', () => {
  const store = memory();
  const r1 = record(store, 'catch-star', { score: 120, combo: 8, daily: true }, DEC7);
  assert.equal(r1.saved, true);
  assert.equal(r1.rankAll, 1);
  assert.equal(r1.newBest, true);
  assert.ok(store.m.has(`${KEY_PREFIX}catch-star`));
  assert.equal(keyOf('catch-star'), 'gamescores.v1.catch-star');
  const r2 = record(store, 'catch-star', { score: 80 }, DEC7 + 1000);
  assert.equal(r2.rankAll, 2);
  assert.equal(r2.newBest, false);
  assert.deepEqual(load(store, 'catch-star').all.map(e => e.s), [120, 80], 'a reload reads the same board');
  assert.equal(readBest(store, 'catch-star').s, 120);
  assert.equal(readBest(store, 'robot-arm'), null, 'playgrounds have no board');
  assert.equal(record(store, 'robot-arm', { score: 5 }, DEC7), null);
  assert.equal(clear(store, 'catch-star'), true);
  assert.equal(readBest(store, 'catch-star'), null);
  // damaged text in storage: the next run starts a fresh board over it
  store.setItem(keyOf('paper-boat'), '{oops');
  assert.equal(record(store, 'paper-boat', { score: 300 }, DEC7).rankAll, 1);
  assert.deepEqual(load(store, 'paper-boat').all.map(e => e.s), [300]);
  // blocked storage: the run is still ranked for this visit, just not saved
  const blocked = memory(true);
  const r3 = record(blocked, 'snack-train', { score: 10 }, DEC7);
  assert.equal(r3.saved, false);
  assert.equal(r3.rankAll, 1);
  assert.deepEqual(load(blocked, 'snack-train'), emptyBoard());
  assert.equal(clear(blocked, 'snack-train'), false);
  assert.equal(save(null, 'x', emptyBoard()), false);
});

test('an older per-game best is carried in once, only into an empty board', () => {
  const store = memory();
  assert.equal(importLegacy(store, 'sky-hop', { score: 74.2 }), true);
  assert.deepEqual(load(store, 'sky-hop').all, [{ s: 74.2, at: 0, day: '1970-01-01' }]);
  assert.equal(importLegacy(store, 'sky-hop', { score: 50 }), false, 'not twice');
  assert.equal(record(store, 'sky-hop', { score: 70 }, DEC7).newBest, true, 'a faster run beats the carried record');
  assert.equal(importLegacy(store, 'snack-train', { score: 0 }), false, 'no zero points');
  assert.equal(importLegacy(store, 'snack-train', { score: 'abc' }), false);
  assert.equal(importLegacy(store, 'sprout-crew', { score: 9, time: 140.5 }), true);
  assert.deepEqual(bestOf(load(store, 'sprout-crew')), { s: 9, at: 0, day: '1970-01-01', t: 140.5 });
  assert.equal(importLegacy(store, 'nope', { score: 3 }), false);
});

test('how scores read', () => {
  assert.equal(formatScore(points, { s: 1240 }), '1,240');
  assert.equal(formatScore(time, { s: 83.44 }), '1:23.4');
  assert.equal(formatScore(time, { s: 5.06 }), '0:05.1');
  assert.equal(formatScore(seeds, { s: 12, t: 125.7 }, 'zh'), '12 顆種子 · 2:05');
  assert.equal(formatScore(seeds, { s: 1, t: 59 }, 'en'), '1 seed · 0:59');
  assert.equal(formatScore(points, null), '');
});

test('every score game on the hub has a board, playgrounds none; each loads the panel and records its runs', () => {
  const games = gamesOf(site.play, projects);
  const scored = games.filter(g => configOf(g.id)).map(g => g.id);
  assert.deepEqual(scored.sort(), Object.keys(GAMES).sort(), 'every configured game is a live game on the hub');
  for (const g of games) {
    const file = new URL(`${g.url}index.html`, root), html = readFileSync(file, 'utf8');
    const tag = html.match(/<script type="module" src="([^"]*shared\/scoreboard\.js)" data-game="([a-z0-9-]+)"[^>]*><\/script>/);
    if (g.kind === 'playground') { assert.equal(tag, null, `${g.id}: no scoreboard on a playground`); assert.equal(configOf(g.id), null); continue; }
    assert.ok(tag, `${g.id} loads scoreboard.js`);
    assert.equal(tag[2], g.id, `${g.id}: data-game matches`);
    assert.match(html, /GameScores\?\.record\(/, `${g.id} records its runs`);
    assert.match(html, /\sdata-scores[\s>]/, `${g.id} marks its end card`);
    if (configOf(g.id).daily) {
      assert.match(html, /GameScores\?\.round\(/, `${g.id} asks for today's seed at the start of a round`);
      assert.match(html, /\sdata-daily[\s>]/, `${g.id} has a place for the daily switch`);
    }
  }
});

test('the scoreboard code builds no HTML from strings and makes no network requests', () => {
  for (const path of ['games/shared/scores.js', 'games/shared/scoreboard.js', 'layout/play-activity.js']) {
    const code = read(path).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');   // code only, not the comments
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|import\(/, path);
  }
});

test('player names: cleaned to plain text of at most 20 characters, kept on the device, written on each run', () => {
  assert.equal(cleanName('  Lee   Mu\tJou  '), 'Lee Mu Jou');
  assert.equal(cleanName('Tester\u202e\u200b\u0000\n'), 'Tester', 'bidi overrides, zero-width and control characters go');
  assert.equal(cleanName('慕'.repeat(30)), '慕'.repeat(NAME_MAX));
  assert.equal([...cleanName('😀'.repeat(25))].length, NAME_MAX, 'counted in characters, not UTF-16 units');
  for (const bad of [null, 7, {}, '   ', '\u200b']) assert.equal(cleanName(bad), '');
  const store = memory();
  assert.equal(loadName(store), '');
  assert.equal(saveName(store, '  Mochi  '), 'Mochi');
  assert.equal(store.m.get(NAME_KEY), 'Mochi');
  assert.equal(loadName(store), 'Mochi');
  const r = record(store, 'paper-boat', { score: 120, name: loadName(store) }, DEC7);
  assert.equal(r.entry.n, 'Mochi');
  assert.equal(load(store, 'paper-boat').all[0].n, 'Mochi', 'the name survives a reload');
  assert.equal(saveName(store, ''), '', 'an empty name forgets it');
  assert.equal(store.m.has(NAME_KEY), false);
  assert.equal(record(store, 'paper-boat', { score: 90 }, DEC7 + 1000).entry.n, undefined, 'a run without a name has none');
  assert.equal(saveName(memory(true), 'x'), null, 'blocked storage');
  assert.equal(loadName(memory(true)), '');
  // a damaged name in storage is cleaned on the way out
  store.setItem(NAME_KEY, 'A\u202eB'); assert.equal(loadName(store), 'AB');
  assert.deepEqual(cleanEntry({ s: 5, at: DEC7, n: '<b>\u202ehi' }, points), { s: 5, at: DEC7, day: '2026-12-07', n: '<b>hi' }, 'kept as text; pages use textContent');
});

test('recent runs: the last 5 whatever their score, newest first; older boards fall back to their dated runs', () => {
  let board = emptyBoard();
  for (let i = 0; i < 12; i++) board = addRun(board, points, { score: 100 - i }, DEC7 + i * 1000).board;
  assert.equal(board.recent.length, RECENT);
  assert.deepEqual(board.recent.map(e => e.s), [89, 90, 91, 92, 93]);
  const low = addRun(board, points, { score: 1 }, DEC7 + 60000);
  assert.equal(low.rankAll, 0, 'not in the top 10…');
  assert.equal(low.board.recent[0].s, 1, '…but it is the latest run');
  assert.deepEqual(parseBoard(serialize(low.board), points).recent, low.board.recent, 'round-trips');
  // a board saved before the recent list existed
  const old = parseBoard(JSON.stringify({ v: 1, all: [{ s: 50, at: DEC7 }, { s: 70, at: DEC7 + 5 }, { s: 9, at: 0 }], day: { key: '', list: [] } }), points);
  assert.deepEqual(old.recent, []);
  assert.deepEqual(recentOf(old).map(e => e.s), [70, 50], 'the carried-in legacy best (at 0) has no date and is not "recent"');
  assert.deepEqual(parseBoard(JSON.stringify({ v: 1, all: [], day: { key: '', list: [] }, recent: 'x' }), points).recent, []);
});

test('putting a name on earlier unnamed runs only touches this device\'s runs without a name', () => {
  const store = memory();
  record(store, 'snack-train', { score: 40 }, DEC7);
  record(store, 'snack-train', { score: 60, name: 'Kai' }, DEC7 + 1000);
  record(store, 'sky-hop', { score: 80.5 }, DEC7 + 2000);
  assert.equal(countUnnamed(store), 2, 'one run in several lists counts once');
  assert.equal(claimRuns(store, '   '), 0);
  assert.equal(claimRuns(store, 'Mochi'), 2);
  assert.equal(countUnnamed(store), 0);
  const snack = load(store, 'snack-train');
  assert.deepEqual(snack.all.map(e => [e.s, e.n]), [[60, 'Kai'], [40, 'Mochi']], 'a run that already had a name keeps it');
  assert.deepEqual(snack.recent.map(e => e.n), ['Kai', 'Mochi']);
  assert.equal(load(store, 'sky-hop').day.list[0].n, 'Mochi');
});

test('activity across games: the latest runs newest first and one best per game, most recently played first', () => {
  const store = memory();
  assert.deepEqual(activity(store), { recent: [], bests: [] });
  record(store, 'paper-boat', { score: 300, name: 'Mochi' }, DEC7);
  record(store, 'sky-hop', { score: 61.2 }, DEC7 + 60000);
  record(store, 'paper-boat', { score: 120, name: 'Mochi' }, DEC7 + 120000);
  const a = activity(store, 2);
  assert.deepEqual(a.recent.map(r => [r.slug, r.entry.s]), [['paper-boat', 120], ['sky-hop', 61.2]]);
  assert.deepEqual(a.bests.map(r => [r.slug, r.entry.s, r.entry.n ?? '']), [['paper-boat', 300, 'Mochi'], ['sky-hop', 61.2, '']]);
  assert.equal(activity(memory(true)).recent.length, 0, 'blocked storage reads as nothing played');
});

test('how long ago, in both languages', () => {
  const now = DEC7;
  assert.equal(ago(now - 5000, now), 'just now');
  assert.equal(ago(now - 5 * 60000, now, 'zh'), '5 分鐘前');
  assert.equal(ago(now - 3 * 3600000, now), '3 h ago');
  assert.equal(ago(now - 30 * 3600000, now, 'zh'), '昨天');
  assert.equal(ago(now - 4 * 86400000, now), '4 days ago');
  assert.equal(ago(now - 40 * 86400000, now), '2026-10-28');
  assert.equal(ago(0, now, 'zh'), '更早');
  assert.equal(ago(now + 9999, now), 'just now', 'a clock a little ahead is not negative');
});

test('the side board: every game page places it in a valid corner; the home page and the hub read this browser only', () => {
  for (const g of gamesOf(site.play, projects).filter(x => configOf(x.id))) {
    const tag = readFileSync(new URL(`${g.url}index.html`, root), 'utf8').match(/<script[^>]*shared\/scoreboard\.js"[^>]*>/)[0];
    const corner = tag.match(/data-board="([a-z]+)"/)?.[1];
    if (corner) assert.ok(['tl', 'tr', 'bl', 'br'].includes(corner), `${g.id}: data-board ${corner}`);
  }
  assert.match(read('layout/home.js'), /playActivityTile\(site\)/, 'the home page shows the activity tile');
  assert.match(read('layout/play-activity.js'), /activity\(storage\(\)/, 'from this browser\'s scoreboards');
  assert.match(read('layout/games.js'), /boardTile\(g\)/, 'the hub intro shows the small board');
});
