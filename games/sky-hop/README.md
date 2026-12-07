# Sky Hop

Made: 2026-12-07

A small browser game: fly a tiny courier drone over Pebble Vale, a low-poly valley town, and hop through
10 rings as fast as you can. Lean to speed up, let go to glide and brake; the drone keeps its momentum.
A soft shadow and a glowing grid under the drone show where you are over the ground.

Open `index.html` through any static server (it is plain HTML and one ES module, no build step).

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Tilt forward / back | `W` `S` or `Up` `Down` | left stick up / down |
| Turn | `A` `D` or `Left` `Right` | left stick left / right |
| Climb / dive | `Space` / `Shift` (or `C`) | the up / down buttons |
| Slide sideways | `Q` `E` | - |
| Restart the course | `R` | pause menu |
| Sound on / off | `M` | the note button |
| Pause | `Esc` or `P` | the pause button |

The yellow arrow at the top points to the next ring, with its distance and whether it is above or below you.
The best time is kept in the browser's local storage.

## Notes

- WebGL2, flat-shaded meshes built in code at load time; the whole town is one draw call.
- The drone shadow and the grid glow are drawn in the ground shader, so they follow slopes and roofs for free.
- The loop stops while the tab is hidden or the game is paused; resolution drops a step if frames stay slow.
- `prefers-reduced-motion` turns off camera shake, the speed FOV change and hover bobbing, and slows the title orbit.

## Credits

Code, models, colours and sounds are original, written for this site. No libraries, images, fonts or audio files are used;
the sounds are synthesised with the Web Audio API.
