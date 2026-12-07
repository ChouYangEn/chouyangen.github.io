# Nest Escape（逃出蟻穴）

Made: 2026-12-07

A small side-scrolling platformer. Picnic ingredients have been dragged into an ant nest, and one of them has to find its
way back to daylight through six chambers: the entrance tunnel, the food store, the fungus garden, a flooded cellar, a
wind shaft and the queen's hall. Each ingredient plays differently:

- **Egg**: the fastest runner, and the wind hardly moves it. Hold ↓ to curl up and roll under low root curtains. A drop of
  more than three blocks cracks it, and it worries visibly just before that happens.
- **Cabbage**: floats in water and glides while jump is held. Fans blow it away, and the stream ends in a net; a vent
  lifts it up high.
- **Tofu**: heavy and slow. Jump and press ↓ to slam down: it breaks crust floors and stuns ants nearby, even the
  armoured soldiers. It melts in water and under drips.
- **Shiitake**: jumps highest and bounces off hard landings (hold ↓ to land softly). Bounce caps send it even higher.

Ants walk a beat and chase you once you are inside their sight cone; soldier ants are stomp-proof and spit acid after a
short aim; beetles are hard from the front but you can ride on their backs; spiders drop on you from the ceiling.
Sugar floors crumble a moment after you step on them and grow back. Seeds (X) stun ants and switch a fan off for a few
seconds. Crumbs, three or four sugar stars per chamber and honey hearts are there to collect; checkpoint flags keep your
place. The queen calls ants, spits acid at marked spots and stomps pebbles loose; hit her with seeds while she is open.

You have three lives (fifty crumbs or a honey heart give one more, up to five). The score is crumbs, stars, a clear bonus
per chamber, a time bonus against each chamber's par time and, if you get out, 300 per life left. It goes to the site
scoreboard (`games/shared/scores.js`).

Open `index.html` in a browser that supports WebGL 2. It is one file with no build step and no libraries. The text is in
Traditional Chinese or English (`?lang=zh` / `?lang=en`, otherwise the site's language setting or the browser's).
`?level=1…6` starts at a chamber and `?char=egg|cabbage|tofu|mushroom` picks the ingredient.

## Controls

| | Keyboard | Touch (phone sideways) |
|---|---|---|
| Run | `←` `→` or `A` `D` | the arrow pad at the bottom left |
| Jump (hold for higher, hold in the air to glide as the cabbage) | `↑`, `W`, `Space` or `Z` | the big ▲ button |
| Toss a seed | `X`, `J`, `K` or `C` | the seed button |
| Trick: roll (egg), slam (tofu), soft landing (shiitake); with jump, drop through a twig | `↓` or `S` | the ▼ button |
| Pick an ingredient / start | `←` `→`, `Enter` | tap a card, then the start button |
| Pause, sound, language | `P` or `Esc`, `M`, the 中/EN button | the buttons at the top |

## Notes

- All the rules live in one plain object stepped at a fixed 120 Hz, separate from drawing, so a run can be copied and
  replayed. `?debug=1` exposes `window.__nest.dbg` (snapshot, restore, step) for automated play-testing; every chamber
  was finished by a beam-search bot with each ingredient using those rules, and the first chamber also by replaying the
  bot's moves through the real keyboard handlers.
- Collision is per tile with one-way twigs, root curtains whose top half is solid, coyote time and a jump buffer. Fall
  damage for the egg is measured from where it last stood or jumped.
- Rendering: plain WebGL 2. The tiles of a chamber are one instanced draw per layer (front and back wall), culled to the
  visible columns; a tile's dip and spring back when stepped on is computed in the vertex shader from a start time.
  Flat low-poly shading comes from screen-space derivatives, so meshes need no normals. Every model is built in code.
- Sight cones, the egg's worry, the soldier's aim and the queen's targets are all shown before they matter.
- The loop stops while the tab is hidden and the game pauses. Resolution drops a step if frames stay slow.
- `prefers-reduced-motion` turns off screen shake, tile pops, squash and stretch, bobbing and the drifting air puffs.
- The best score is kept in `localStorage` (`nestescape.best`), along with the chosen ingredient (`nestescape.char`) and
  the sound setting (`nestescape.mute`). The language choice is shared with the site (`site-lang`).

## Credits

Code, characters, chambers, models, colours and sounds are original, made for this site. Sounds are synthesised live with
the Web Audio API. No third-party code or assets.
