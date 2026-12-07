# Paper Boat

Made: 2026-12-07

A small browser game: steer a little paper boat down a winding river at dusk, through a village of lit windows,
lamp posts, humped stone bridges and strings of lanterns. Catch the floating lanterns (each one rises into the sky
when you catch it), dodge the rocks and the sticky lily pads, and drift into the harbour at the end.
A run takes about one to two minutes: the current carries you, and paddling gets you there sooner for a time bonus.

Open `index.html` in a browser that supports WebGL 2. It is one file with no build step and no libraries.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Steer | `A` `D` or `Left` `Right` | push the stick left / right |
| Paddle faster | `W`, `Up` or `Space` | hold **PADDLE**, or push the stick up |
| Slow down | `S` or `Down` | pull the stick down |
| Pause | `P` or `Esc` | the pause button |
| Restart | `R` (while paused or at the harbour) | pause menu |
| Sound on / off | `M` or the note button | the note button |

## Scoring

- Each lantern is worth 10 points. Catching lanterns in a row raises the multiplier (up to x5);
  bumping a rock, or going a few seconds without a lantern, resets it.
- Lily pads don't cost points, they just slow you down for a moment.
- Reaching the harbour adds a time bonus. Stars at the end: one for arriving, two for half the lanterns, three for 85%.
- The best score is kept in `localStorage` (`paperboat.best`), along with the sound setting.

## Notes

- Rendering: plain WebGL 2. The river is a signed-distance function written once in JS and once in GLSL. One flat
  index grid (177 x 177 vertices) that follows the camera is drawn twice: as the ground, where the vertex shader lifts
  banks and hills and picks a flat colour per triangle, and as the water, where it adds the waves.
- The water shader draws the shoreline foam, a V-shaped wake from the boat's recent positions, ripple rings from rocks
  and catches, a golden sunset path, and soft reflection streaks from the 12 nearest lanterns and lamps.
- All houses, trees, bridges, lamps and rocks are built in code at load time into one static mesh (one draw call).
  Glows, fireflies and splashes share one instanced sprite draw.
- Flat low-poly shading comes from screen-space derivatives, so meshes need no normals.
- The loop stops while the tab is hidden or the game is paused, and the resolution drops a step if frames stay slow.
  The frame loop allocates very little, so the JS heap stays at a few MB.
- `prefers-reduced-motion` halves the waves and turns off camera shake, the title-screen sway, the end-screen orbit
  and the lantern flicker.

## Credits

Code, models, colours and sounds are original, made for this site. Sounds are synthesised live with the Web Audio API.
No third-party code or assets.
