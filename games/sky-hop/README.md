# Sky Hop

Made: 2026-12-07

A small browser game: fly a tiny courier drone over Pebble Vale, a low-poly valley town. There are two modes,
picked on the title card (`1` / `2` on a keyboard); each keeps its own scoreboard.

- **Sky Patrol** (the main mode). The drone flies a long loop around the valley while you dodge and pop
  mischief-makers with a soft bubble gun. Popped foes drop stars; catching them quickly builds a combo
  and a score multiplier (up to x5). Each stage is waves, a mini boss, more waves, then a boss; beat it
  to pick one of three perks before the next, faster stage. Three hearts; the run ends when they are gone.
  A **daily run** switch on the title card gives everyone the same waves for the day (UTC).
- **Ring Run**. Hop through 10 rings as fast as you can. Lean to speed up, let go to glide and brake;
  the drone keeps its momentum. A soft shadow and a glowing grid under the drone show where you are.

Open `index.html` through any static server (it is plain HTML and one ES module, no build step).

## Sky Patrol

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move | `W` `A` `S` `D` or arrows, or move the mouse | drag anywhere on the screen |
| Fire | automatic | automatic |
| Spin (half a second of safety, pops nearby bullets into stars) | `Shift`, `Z`, `K`, `C` or left click | SPIN button |
| Bubble bomb (clears bullets, hurts everything) | `Space`, `X`, `B` or right click | BOMB button |
| Pick a perk | `1` `2` `3` or click | tap |

- **Foes**: grumpy puff clouds, swooping crows, kites that fire fans, rival drones that dash and aim,
  ladybug balloons that carry a power-up, and spiky thistle seeds that drift at you (and burst into a ring
  of bullets from stage 2).
- **Bosses**: Big Grumbly (a thunder cloud) mid-stage, then the Grumpy Blimp or the Kite King at the end,
  with more health and denser patterns every stage.
- **Power-ups**: power (up to 4 shot patterns), shield, star magnet, slow-mo, heart, bomb.
- **Perks** after a boss: more power, a heart, faster fire, stronger bubbles, quicker spin,
  a permanent magnet, an extra bomb or a shield every stage.
- **Bubble guns** (loadout on the title card): Bubble Blaster from the start; Confetti Popper (fast spread)
  unlocks by beating the Grumpy Blimp, Balloon Lobber (slow, splash) by reaching stage 3.
- The first runs show short hints in the first minute. Best score, unlocks and the chosen gun are kept
  in local storage.

## Ring Run

| Action | Keyboard | Touch |
|---|---|---|
| Tilt forward / back | `W` `S` or `Up` `Down` | left stick up / down |
| Turn | `A` `D` or `Left` `Right` | left stick left / right |
| Climb / dive | `Space` / `Shift` (or `C`) | the up / down buttons |
| Slide sideways | `Q` `E` | - |

The yellow arrow at the top points to the next ring, with its distance and whether it is above or below you.

## Both modes

| Action | Keyboard | Touch |
|---|---|---|
| Restart | `R` | pause menu |
| Sound on / off | `M` | the note button |
| Pause | `Esc` or `P` | the pause button |
| Language | - | the 中 / EN button (also `?lang=zh` / `?lang=en`) |

## Notes

- WebGL2, flat-shaded meshes built in code at load time; the whole town is one draw call. Patrol foes,
  bullets, stars and particles are instanced meshes drawn from fixed pools, so a frame allocates nothing.
- Patrol entities live on a rail around the valley (distance ahead, lateral offset) that floats above the
  rooftops; a long-lens camera follows it so the town scrolls by underneath.
- The drone shadow and the grid glow are drawn in the ground shader, so they follow slopes and roofs for free.
- The loop stops while the tab is hidden or the game is paused (Patrol pauses itself when the tab is hidden);
  resolution drops a step if frames stay slow.
- `prefers-reduced-motion` turns off screen shake, the speed FOV change and hover bobbing, softens the bomb flash,
  and slows the title orbit.
- Scores go to the shared on-device scoreboard (`games/shared/scoreboard.js`): `sky-hop` for Ring Run,
  `sky-hop-patrol` for Sky Patrol. `?test` exposes `window.__skyhop` for automated play-tests.

## Credits

Code, models, colours and sounds are original, written for this site. No libraries, images, fonts or audio files are used;
the sounds are synthesised with the Web Audio API.
