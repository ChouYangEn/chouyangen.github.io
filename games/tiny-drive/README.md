# Tiny Drive

Made: 2026-12-07

A cute low-poly toy car on springy grid tiles. The tiles dip and spring back as you drive over them,
ripple out when you land a jump or bump into something, and keep pixel skid marks after a drift.

The first visit starts on the **tutorial island**: nine short steps teach driving, drift and turbo, cones (they make
you dizzy), ramming trees for wood and rocks for stone and iron, health and regeneration, spring pads and the workshop.
Then you drive through the rainbow gate into the **road trip**: an endless, seeded world that is built in 16×16 chunks
as you go. The road winds through meadows, forests, rocky ore fields, deserts and snow, and crosses lakes and the sea
on wooden bridges. Drive off the road into water and the car turns into a boat; drive onto a purple sky pad and it
unfolds wings and glides (fly through the gold rings).

Critters live on land (roly-poly bugs, rock golems), at sea (jellyfish, sharks) and in the air (crows, drones).
A red "!" and a red ring or line warn before each attack. They get tougher and more common the farther you go
(a new zone every 250 m). Ram them at speed, or buy the star blaster, which aims by itself.

Every 280 m there is a **workshop** beside the road: drive onto its green pad to get repaired for free and spend
wood, stone, iron and crystal on four upgrades with five levels each (speed, handling, armour, weapon).
Health refills by itself a few seconds after the last hit. When the car is wrecked the run ends with a score:
metres driven + points for each critter (tougher ones give more) + 5 per material picked up + 50 per star + 25 per ring.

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
| Reset the car (on the trip: back onto the road) | `R` | |
| Pause | `P` or `Esc` | the pause button |
| Sound on / off | `M` or the note button | the note button |

The tutorial can be skipped from its card, and replayed from the title screen ("Tutorial island").

## Files

- `index.html`: the page, HUD, menus and styles; loads `game.js` only when WebGL 2 is there.
- `engine.js`: WebGL 2 context, maths, shaders, mesh builder (`Geo`) and instanced batches (`Batch`).
- `meshes.js`: every model, built in code from boxes, cylinders and icosahedra.
- `world.js`: tiles, chunks and objects: the island, the endless world generator and chunk streaming.
- `game.js`: the car, health, resources, enemies, upgrades, tutorial, camera and rendering.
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
- `localStorage`: `tinydrive.v2` keeps whether the tutorial is done, the best score and distance and the number of
  runs (anything unreadable is ignored); `tinydrive.mute` keeps the sound setting; `site-lang` is the site's language.
  Finished runs go to the site's scoreboard (`gamescores.v1.tiny-drive`, highest score first).

## Credits

Code, models, colours and sounds are original, made for this site. Sounds are synthesised live with the Web Audio API.
No third-party code or assets.
