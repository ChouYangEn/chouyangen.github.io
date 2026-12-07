# Sprout Crew（芽芽小隊）

Made: 2026-12-07 · colony mode added 2026-12-07

A small real-time-strategy style game about round little sprouts on floating grid tiles.

1. **The seed round (tutorial).** Five sprouts, a springy tile garden, two minutes: pick them with the mouse, send them
   across the garden and bring all 12 glowing seeds back to the golden tiles by their hut. Some seeds sit behind hedges
   or on an island in the pond: sprouts can spread their two leaves and glide over hedges, rocks, mushrooms and water,
   which is slower and uses leaf energy. This is the original game, unchanged.
2. **The colony.** The end card leads into a colony that keeps going. You start with the hut, two sprouts and some
   seeds (the seeds you brought home in the round are added). The world is generated from a seed, chunk by chunk, as
   sprouts walk toward its edges, and it never ends: meadows near home, then a sea with an island, terraced cliffs up to
   a snowy peak, and a lava field, getting more dangerous the farther you go.

The page is `index.html` plus plain ES modules in `src/` (no build step, no libraries). Modules do not load from
`file://`, so serve the folder over HTTP (for example `node tools/serve.mjs` from the repository root and open
`/games/sprout-crew/`). The text is in Traditional Chinese or English (`?lang=zh` / `?lang=en`, otherwise the site's
language setting or the browser's).

## Playing the colony

- **Gather.** Pick sprouts and right-click (tap) a tree, stone pile, seed bush, clam, crystal or ember rock: they keep
  walking back and forth, one item at a time, to the golden tiles by the hut or an outpost. Everything grows back after
  a while. Left-click anything to see what it is and what it needs.
- **Grow the crew.** Click the hut: *Grow a sprout* costs seeds (3 + 2 per sprout you already have). *Grow the hut*
  raises its hearts, how many sprouts it houses (6 / 9 / 12) and how hard it zaps monsters.
- **Skills** (`U`). Each sprout learns up to two:
  swimmer (crosses the sea, dives for pearls), climber (three terrace steps at once, reaches the peaks and crystals),
  flyer (big leaves: long cheap glides, one step up), fire-proof (walks on lava, picks up embers), builder, fighter
  (more hearts, hits hard, guards nearby), carrier (three at a time, no slowdown). The badges on the crew buttons
  show who knows what.
- **Build** (`B`, needs a builder): log bridges over water next to land, stone paths over lava, outposts (golden tiles
  far from home: drop-off, refill, heal), lanterns (light the night and keep monsters away), seed gardens.
- **Missions.** Three at a time on the left, each with a reward; a scripted first set teaches the mechanics, then they
  are generated. Click one with an arrow to look at its target; an arrow at the screen edge points to it too.
- **Day and night.** The pill at the top shows the time of day. At night glooms drift in from the dark and go for
  sprouts and the hut; their number grows every night. Beetles, ember imps and snappers live in the wilder regions
  (more and tougher farther out). Fighters beat them, everyone else only bonks back when hit, and the hut zaps
  monsters close by. Golden tiles heal.
- **The end.** The run ends when the hut falls or every sprout has fainted with no seeds left to grow a new one (or
  you retire it from the pause card). The score is
  `15 × regions + 2 × items gathered + 60 × missions + 40 × nights + 8 × monsters + 10 × buildings + 10 × skills + 5 × sprouts grown`,
  and it goes on the shared local scoreboard.
- **Saving.** The colony saves itself to `localStorage` every 20 seconds, on pause and when the tab is hidden or closed.
  The title card then offers *Continue* and *New colony* (press twice). Saves live in this browser only. A save that
  cannot be read is moved aside (`sproutcrew.colony.bad`) and the game starts fresh instead of failing; odd values
  inside a readable save are dropped or clamped. A finished colony's save is deleted.
- **Hints.** The first time something shows up (gathering, enough seeds, skills, night, a monster, a hurt sprout,
  the sea, cliffs, lava, a builder, new regions) a bubble explains it once.

## Controls

| | Mouse and keyboard | Touch |
|---|---|---|
| Pick sprouts | left-click one, drag a box, `Shift` to add; `Q` or **All** for everyone; `Tab` for the next one | tap a sprout or its round button |
| Send them | right-click a tile (hovering shows the planned route first) | tap a tile |
| Gather, attack | right-click a resource or a monster | tap it with sprouts picked |
| Groups | `Ctrl` + `1–9` saves the picked sprouts, `1–9` picks them again (press twice to look at them); without a saved group `1–9` pick one sprout | the round buttons |
| Go home, stop | `H` or **Home**; `X` stops the picked sprouts' jobs | **Home** |
| Skills, build | `U`, `B` (`Esc` closes; placing: click a tile, right-click or `Esc` cancels) | **Skills**, **Build** |
| Route style | `G` cycles mixed / walk only / glide only; click a row in the planner; the slider trades energy against time | **Plan** button |
| Camera | `W A S D` or arrows move, wheel or `+` `-` zoom, middle-drag pans, `V` angled / top-down / follow, `F` looks at the picked sprouts, click the minimap | drag with one finger, pinch to zoom |
| Info card | left-click the hut, a resource, a monster, a building, the sea, lava or a cliff | tap it while no sprout is picked |
| Pause, sound | `P` or `Esc`, `M` | the buttons at the top |

## Notes

- Code layout: `src/util.js` (noise, hashing, cell keys), `src/world.js` (the tutorial map and the endless chunked
  world), `src/plan.js` (route planning), `src/sim.js` (units, jobs, monsters, day and night, missions, saving),
  `src/gfx.js` (WebGL setup, shaders and every model), `src/main.js` (drawing, the screen around the game, input,
  the loop), `src/words.js`, `src/audio.js`, `src/save.js`. `world.js`, `plan.js` and `save.js` have no DOM, and
  `tests/sprout-crew.test.mjs` checks them.
- The world: 16 × 16 tile chunks, generated on first use from the colony seed with value noise. The seed also fixes a
  direction for the sea, the mountains and the lava, and places one island, one peak and one lava field so every
  world has all three. Terraces come in steps; cliffs above level 2 are two steps high, so only climbers get
  up. The same seed always grows the same world, in whatever order it is explored; only changes
  (bridges, buildings, used-up resources, revealed chunks) are saved.
- Route planning: A* over (cell, mode), where mode is walking or gliding, in a window around start and goal. A
  sprout's traits set what it may stand on (land, water, lava), how far it climbs and drops, and the cost of gliding.
  The cost is `time + λ × energy`; the slider sets λ. The planner table shows the three options for the first picked
  sprout, greyed out when a route is impossible or needs more energy than the sprout has.
- Rendering: plain WebGL 2. Each visible chunk is one instanced tile draw plus one mesh for its trees, rocks and
  buildings. A tile's pop is a damped spring computed in the vertex shader from a start time, its glow fades from the
  time a sprout stepped on it, and newly found land rises tile by tile, so the CPU only writes a tile when something
  happens to it. Chunk buffers are built a few per frame as they come into view and freed when they have been off
  screen for a while, so a long trip does not pile up GPU memory. Night darkens the shading and lights pools of
  light around the hut, outposts and lanterns. Dots, rings, blob shadows, sparkles and health bars share one more
  instanced draw. Flat low-poly shading comes from screen-space derivatives, so meshes need no normals. Every model
  is built in code when the page loads.
- The loop stops while the tab is hidden and the game pauses (and saves). Resolution drops a step if frames stay slow.
- `prefers-reduced-motion` turns off tile pops, lifts and rising land, hopping, idle bobbing, the ghost and the
  marching dots, makes the camera and the dusk settle almost at once, and keeps sparkles to a few.
- `localStorage`: the colony (`sproutcrew.colony.v1`), whether the round was played (`sproutcrew.tut`), hints already
  shown (`sproutcrew.tips`), the round's best (`sproutcrew.best`), the sound setting (`sproutcrew.mute`); colony
  scores go to the shared scoreboard (`gamescores.v1.sprout-crew`, unit: points). The language choice is shared with
  the site (`site-lang`).
- For automated checks the page exposes `window.__sprout` (read-only state plus a few test levers under `dev`).

## Credits

Code, models, colours, the worlds and the sounds are original, made for this site. Sounds are synthesised live with
the Web Audio API. No third-party code or assets.
