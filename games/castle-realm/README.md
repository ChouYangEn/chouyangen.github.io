# Castle Realm（城堡王國）

Made: 2026-12-16

A cute low-poly real-time kingdom builder that you can keep playing. You start with one small castle, five workers and a
soldier in the middle of a big map. Send workers for wood, stone, gold and food, decide for yourself what to build, train an
army, and hold back the Grumble waves that march in from the map edge every few minutes, a bit bigger every time. Twelve
Grumble camps sit around the map, tougher the farther out; taking one gives you its loot and turns it into your outpost. There
is no last level: the game ends when your castle falls (or when you end the reign from the pause card), and the score goes on
the site's shared scoreboard. It is the big, open-ended sibling of `games/castle-clash/` (the ten-stage action demo), in the same
look and with the same Grumbles, but a separate game.

The page is `index.html` plus plain ES modules in `src/` (no build step, no libraries). Modules do not load from `file://`, so
serve the folder over HTTP (for example `node tools/serve.mjs` from the repository root and open `/games/castle-realm/`). The
text is in Traditional Chinese or English (`?lang=zh` / `?lang=en`, otherwise the site's language setting or the browser's).

## How it plays

- **Resources.** Food (berry bushes, and farms that grow it by themselves), wood (trees), stone and gold (rock deposits). Workers
  carry ten at a time back to the castle, a lumber camp (wood) or a mine (stone and gold), and go back for more on their own. When a
  node runs out they move to the next one nearby.
- **Buildings** (from the panel when workers are picked): house (+5 room), farm, lumber camp, mine, barracks (soldiers), archery
  range (archers), tower (shoots), wall (drag a line), gate (your people pass, enemies do not), smithy and stable (Town Age),
  workshop (Castle Age) and up to three castles. A ghost shows where it goes, green or red. Workers build it; more workers build
  faster, and workers also repair damaged buildings.
- **Units.** Worker, soldier, archer, knight (Town Age), catapult (Castle Age, long range, hurts buildings most). Training needs room
  (houses, castles, outposts) and the price; each building queues up to six and sends new units to its rally point.
- **Ages and research.** The castle advances to the Town Age and the Castle Age (it grows a bit taller and tougher each time).
  Research: wheelbarrow and iron plough at the castle, sharper blades, better arrows, armour, masonry and steel blades at the smithy.
- **Enemies.** Grumbles, slingers, bats (fly over walls), big Grumbles (a slam you can see coming: your units hop out of the way
  most of the time), rams (only hit buildings) and a Grumble chief every fifth wave. Waves walk a distance field toward your
  nearest building, so walls and towers in front take the first hits; they stop to fight units that come close.
- **Your units' AI.** Idle soldiers fight what comes into view and go back to where they stood; attack-move fights everything on the
  way; a hurt unit hits back; groups spread into a formation instead of standing in one spot; units heal slowly near a castle or outpost.
- **Goals.** A card on the left gives one goal at a time with a reward. The first twelve teach the game (wood, a house, workers, a
  drop-off, barracks, an army, a tower, the first wave, a camp, the next ages, research), each with a how-to line; after that they
  keep coming (hold more waves, take more camps, grow the population). A how-to-play card opens on the first game and from the `?` button.
- **Score.** Knockouts (10–220 each), every wave held (60 × its number), camps (250 × tier), ages (400 and 800), goals, research,
  buildings and units; calling a wave early adds half the seconds skipped. It goes on the shared local scoreboard
  (`gamescores.v1.castle-realm`, unit: points) when the reign ends.

## Controls

| | Mouse and keyboard | Touch |
|---|---|---|
| Pick | left-click, drag a box (`Shift` adds, double-click picks the same kind on screen); a box with soldiers picks only the soldiers | tap your unit (double-tap: same kind); the box button, then drag |
| Order | right-click: move, attack, gather, build or repair; with a training building picked, set the rally point | with units picked, tap a place or a target |
| Attack-move | `R` or the panel button, then right-click a place | the red arrow button, then tap a place |
| Groups | `Ctrl` + `1–9` saves, `1–9` calls (twice: look at them) | — |
| Quick picks | `Q` next idle worker, `E` whole army, `H` castle, `Space` look at the selection | the two buttons at the left of the panel |
| Panel buttons | `Z X C V B N G T Y U I O J L` in order | tap |
| Build | pick a building in the panel, click the ground (walls and gates: click a start, then an end); right-click or `Esc` cancels; hold `Shift` to keep building | place it, then **Build here** |
| Camera | `W A S D`, arrows or the screen edge; wheel or `+` `-`; click or drag the minimap; middle-drag | one-finger drag, pinch; **Map** opens the minimap |
| Pause, sound, help | `P` or `Esc`, `M`, `F1` | the buttons at the top |

## Notes

- Code layout: `src/defs.js` (every number), `src/map.js` (the map from a seed), `src/path.js` (A* and the enemy's distance field),
  `src/waves.js` (waves and camp guards from the seed), `src/sim.js` (the rules), `src/save.js` (save format), `src/gfx.js` (WebGL,
  shaders, every model), `src/main.js` (drawing, screen, input, loop), `src/words.js`, `src/audio.js`. The first six have no DOM;
  `tests/castle-realm.test.mjs` checks them and plays a first wave headless.
- The map: 160 × 160 cells grown from a seed with value noise: lakes (land that home cannot reach turns to water), forests, and
  deposits of stone, gold and berries, with a sure set near home; twelve camps on rings outward, each with a path cut to home.
- Path finding: A* on the grid (8 directions, no cutting corners, a work budget, the closest reachable cell when the goal is
  blocked), at most 14 paths a frame from a queue. The enemy follows one Dijkstra distance field toward all of your buildings,
  rebuilt only when a building appears or falls. A spatial hash finds neighbours for targeting and for pushing bodies apart.
- Rendering: plain WebGL 2. Units, buildings, projectiles and carried loads are drawn instanced, one draw per model per frame
  (8 floats per instance: position, heading, scale, squash, hit flash, team). Terrain tiles are one instanced draw per 16 × 16 chunk
  in view; trees and rocks are baked into one mesh per chunk, rebuilt a few per frame when a node runs out. Fog of war is a
  160 × 160 texture every shader reads: never seen is a drifting lilac cloud, seen before is dimmed, in sight is full colour.
  Rings, shadows, health bars, sparkles and dust share one instanced pass. Flat low-poly shading comes from screen-space derivatives.
- Saving: the whole game goes to `localStorage` through `games/shared/save.js` (`gamesave.v1.castle-realm`) every 30 seconds, on
  pause, when the tab is hidden and when the page closes. Only the seed and what changed are stored (used-up nodes, explored land as
  run lengths, buildings, units, the clock), so a long game stays far below the 64 KB limit (about 7 KB for 120 units). Reading back
  checks every field and drops or clamps anything odd; a save that cannot be read starts a new kingdom. The title offers *Continue*
  and *Start a new kingdom* (press twice). A finished game's save is deleted.
- Fair scores: the save carries a seal, so a save edited by hand still loads but is marked and not put on the scoreboard; the same
  for games that used the test levers (`?debug=1`). This only keeps honest scores honest on this device: there is no server.
- The loop stops while the tab is hidden and the game pauses (and saves). Resolution drops a step if frames stay slow.
- `prefers-reduced-motion` turns off hopping, screen shake, chips and dust, makes the camera settle at once and banners fade
  instead of zoom.
- `localStorage`: the game (`gamesave.v1.castle-realm`), the sound setting (`castlerealm.mute`), whether the how-to card was
  seen (`castlerealm.help`); the language choice is shared with the site (`site-lang`).
- For automated checks the page exposes `window.__realm` (read-only state); `?debug=1` adds levers under `dev`.

## Credits

Code, models, colours, the map generator and the sounds are original, made for this site; the look and the Grumbles follow this
site's own Castle Clash. Sounds are synthesised live with the Web Audio API. No third-party code or assets.
