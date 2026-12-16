// Game progress saved on this device (localStorage), for every small game: which stages are cleared, upgrades bought, settings.
// No DOM, no network, no libraries, so `node --test` covers it (tests/save.test.mjs). Scores are not kept here: they go to scores.js.
//
// Key: `gamesave.v1.<slug>` → JSON { v: 1, at: epoch ms, data: <the game's own object> }.
// The game owns the shape of `data` and must check it on load (old saves, hand-edited storage): treat anything odd as "no save".
// A save bigger than MAX_BYTES is refused (write returns false) and an unreadable one loads as null; storage being off (private mode,
// blocked cookies) is not an error: load returns null and write returns false, so a game always runs without a save.
//
// From a game's module script:   import { loadSave, writeSave, clearSave } from '../shared/save.js';
// From a classic script:          window.GameSave?.load(slug) / .write(slug, data) / .clear(slug)   (set once this file has loaded)

export const SAVE_PREFIX = 'gamesave.v1.';
export const MAX_BYTES = 65536;
const SLUG = /^[a-z0-9-]{1,40}$/;

const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/** The game's saved object, or null when there is none or it cannot be read. */
export function loadSave(slug) {
  if (!SLUG.test(slug)) return null;
  try {
    const raw = store()?.getItem(SAVE_PREFIX + slug);
    if (!raw || raw.length > MAX_BYTES) return null;
    const box = JSON.parse(raw);
    return box && box.v === 1 && box.data && typeof box.data === 'object' ? box.data : null;
  } catch { return null; }
}

/** Save the game's object (plain JSON data). True when it was written. */
export function writeSave(slug, data) {
  if (!SLUG.test(slug) || !data || typeof data !== 'object') return false;
  try {
    const raw = JSON.stringify({ v: 1, at: Date.now(), data });
    if (raw.length > MAX_BYTES) return false;
    const s = store();
    if (!s) return false;
    s.setItem(SAVE_PREFIX + slug, raw);
    return true;
  } catch { return false; }
}

/** Forget the game's save. */
export function clearSave(slug) {
  if (!SLUG.test(slug)) return;
  try { store()?.removeItem(SAVE_PREFIX + slug); } catch { /* storage off */ }
}

if (typeof window !== 'undefined') window.GameSave = { load: loadSave, write: writeSave, clear: clearSave };
