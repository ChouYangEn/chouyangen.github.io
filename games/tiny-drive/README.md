# Tiny Drive

Made: 2026-12-07

A cute low-poly toy car on springy grid tiles. The tiles dip and spring back as you drive over them,
ripple out when you land a jump or bump into something, and keep pixel skid marks after a drift.

The first visit starts on the **tutorial island**: ten short steps teach driving, drift and turbo, cones (they make
you dizzy), ramming trees for wood and rocks for stone and iron, health and regeneration, spring pads, the workshop and
the goal of a road trip run (grab two stars: they add fuel). Then you drive through the rainbow gate into the **road trip**:
an endless, seeded world that is built in 16×16 chunks as you go. The road winds through meadows, forests, rocky ore fields, deserts and snow, and crosses lakes and the sea
on wooden bridges. Drive off the road into water and the car turns into a boat; drive onto a purple sky pad and it
unfolds wings and glides (fly through the gold rings).

Critters live on land (roly-poly bugs, rock golems), at sea (jellyfish, sharks) and in the air (crows, drones).
A red "!" and a red ring or line warn before each attack. They get tougher and more common the farther you go
(a new zone every 250 m). Ram them at speed, or buy the star blaster, which aims by itself.

Every 280 m there is a **workshop** beside the road, with a checkpoint arch over the road: drive onto its green pad to get
repaired for free and spend wood, stone, iron and crystal on four upgrades with five levels each (speed, handling, armour, weapon).
Health refills by itself a few seconds after the last hit.

## The goal: a road trip run

After the tutorial the title card offers three ways to play:

- **Road trip run** (the main one): a fuel clock starts at 60 s and ticks down while you play. Passing a workshop is a
  **checkpoint**: it adds fuel (32 s at the first one, 2 s less at each next one, never under 12 s) and points
  (100, 125, 150…). Stars add 1 s and gold rings 1.5 s. The run ends when the fuel is gone (the car rolls to a stop) or the car
  is wrecked. With the scoreboard's **daily run** switch on, everyone gets the same world and the same first missions that day (UTC).
- **Free drive**: the endless road with no fuel clock and no score. Missions still pay coins; a wreck ends the drive.
- **Tutorial island**, to replay it.

**Missions.** Three are always on, on the left under the HUD. Finishing one gives points (100, then 50 more for each one done
this run), 6 s of fuel and coins, and a new, slightly harder one takes its place. There are 14 kinds: drive a distance without
hitting a cone, fly through gold rings, collect wood / stone or iron / crystal, hold one drift for some seconds, fire blue
turbos, knock out critters, grab stars, glide, drive over boost arrows, smash crates, sail as a boat, and reach the next
workshop without a scratch. Crystal and critter missions only come once the road is far enough for them.

**Score** (the end card lists each part):

| part | points |
|---|---|
| distance | 1 per metre from the start (the farthest point) |
| checkpoints | 100 + 25 × (checkpoint number − 1) each |
| missions | 100 + 50 × (missions already done) each |
| style | turbo 10 / 25 / 50 (white, blue, orange-pink sparks), ring 25, star 40, critter 20–60 and more farther on, crate 10, boost arrow 10, 20 per second of air from a jump; each move in a chain multiplies by the combo (×1.1 per move, up to ×3; the chain breaks after 4 s without one) |
| materials | 5 per wood, stone, iron or crystal picked up |
| new places | 150 the first time a run reaches the forest, rocky hills, desert, snow or the sea |

**Coins and the garage.** A run pays one coin per 100 points plus the missions' coins (free drive: the missions' coins).
Coins buy, in the garage (title card or end card), paint for the car (looks only) and two lasting parts: a **big tank**
(+6 s of fuel at the start, three levels) and a **tool kit** (start each trip with 3 wood and 2 stone more per level).

Open `index.html` in a browser that supports WebGL 2. Plain ES modules, no build step and no libraries.
`?lang=zh` or `?lang=en` picks the language (otherwise the site's language); `?seed=123` fixes the road trip's world.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Drive | `W A S D` or arrow keys | push the stick where you want to go |
| Drift | hold `Space` while turning | hold **DRIFT** while turning |
| Turbo | let go of the drift; longer drifts give a bigger turbo (sparks turn blue, orange, pink) | let go of **DRIFT** |
| Boost | `Shift` uses the rainbow bar (drifting, stars, rings and pads refill it) | hold **BOOST** |
| Fly | `W` climbs, `S` or `Space` dives, `Shift` lifts | stick up climbs, down or **DIVE** dives |
| Workshop | drive onto the green pad; `1`–`4` buy, `Enter` leaves | tap the buttons |
| Title card | `Enter` road trip run (or the tutorial the first time), `F` free drive, `G` garage, `T` tutorial | tap the buttons |
| Reset the car (on the trip: back onto the road) | `R` | |
| Pause | `P` or `Esc` | the pause button |
| Sound on / off | `M` or the note button | the note button |

The tutorial can be skipped from its card, and replayed from the title screen ("Tutorial island").

## Files

- `index.html`: the page, HUD, menus and styles; loads `game.js` only when WebGL 2 is there.
- `engine.js`: WebGL 2 context, maths, shaders, mesh builder (`Geo`) and instanced batches (`Batch`).
- `meshes.js`: every model, built in code from boxes, cylinders and icosahedra.
- `world.js`: tiles, chunks and objects: the island, the endless world generator and chunk streaming.
- `game.js`: the car, health, resources, enemies, upgrades, tutorial, the run's events, camera and rendering.
- `run.js`: the rules of a run with no DOM or WebGL: fuel clock, checkpoints, missions, combo and score, the garage's
  paint and parts, and cleaning the save. `tests/tiny-drive.test.mjs` covers it.
- `ui.js`: words in zh-Hant and English, HUD, workshop, result screen, toasts and hints.
- `audio.js`: synthesised sounds (Web Audio API).

## Notes

- Rendering: plain WebGL 2. Each chunk's 256 tiles live in a pooled GPU slot with its own instance buffers and are
  drawn in one instanced call; a tile's pop is a damped spring computed in the vertex shader from a start time, so
  the CPU only writes a tile when something new hits it. Chunks outside the view are skipped; trees, rocks, props
  and critters are drawn as instanced batches, one call per mesh.
- The world is a pure function of the seed and the tile position, so chunks can be dropped and built again and their
  borders always match. A few chunks are built per frame; chunk slots, objects, critters, shots and particles are
  pooled, so the frame loop makes no garbage.
- Flat low-poly shading comes from screen-space derivatives, so meshes need no normals.
- The game pauses when the tab is hidden or loses focus, lowers its resolution if frames get slow, and honours
  `prefers-reduced-motion` (smaller tile pops, no camera shake, no idle tile wave, smaller speed effects).
- Saved on this device with `games/shared/save.js` (`gamesave.v1.tiny-drive`): whether the tutorial is done, the best score
  and distance, runs, coins, missions done, the paint you own and wear, the parts' levels and the places ever reached.
  `run.js` `cleanSave` turns anything odd into the default. The older `tinydrive.v2` (tutorial, best, runs) is carried over
  once, so returning players are not sent back to the tutorial. `tinydrive.mute` keeps the sound setting; `site-lang` is the site's language.
- Finished road trip runs (not free drive) go to the site's scoreboard (`gamescores.v1.tiny-drive`, highest score first,
  with the time and the best combo; daily runs are marked). The scoreboard lives on this device only, so a determined player
  can edit it; the page at least keeps the handles that change a run (`window.tinyDrive.teleport`, `give`, `endRun`…) behind `?debug=1`.

## Credits

Code, models, colours and sounds are original, made for this site. Sounds are synthesised live with the Web Audio API.
No third-party code or assets.
