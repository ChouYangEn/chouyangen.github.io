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

Two people can also play together on one keyboard or one phone (see "Two players" below).

You have three lives (fifty crumbs or a honey heart give one more, up to five). The score is crumbs, stars, a clear bonus
per chamber, a time bonus against each chamber's par time and, if you get out, 300 per life left. It goes to the site
scoreboard (`games/shared/scores.js`): solo runs on `nest-escape`, two-player runs on `nest-escape-duo`. Only a run started from
the first chamber is recorded; one continued part-way in (or started with `?level=`) is practice.

Open `index.html` in a browser that supports WebGL 2. It is one file with no build step and no libraries. The text is in
Traditional Chinese or English (`?lang=zh` / `?lang=en`, otherwise the site's language setting or the browser's).
`?level=1…6` starts at a chamber and `?char=egg|cabbage|tofu|mushroom` picks the ingredient; `?players=2` opens the two-player
mode (`?level=1…5`, `?char2=` for P2).

## Controls

| | Keyboard | Touch (phone sideways) |
|---|---|---|
| Run | `←` `→` or `A` `D` | the arrow pad at the bottom left |
| Jump (hold for higher, hold in the air to glide as the cabbage) | `↑`, `W`, `Space` or `Z` | the big ▲ button |
| Toss a seed | `X`, `J`, `K` or `C` | the seed button |
| Trick: roll (egg), slam (tofu), soft landing (shiitake); with jump, drop through a twig | `↓` or `S` | the ▼ button |
| Pick an ingredient / start | `←` `→`, `Enter` (`1` / `2` picks the number of players) | tap a card, then the start button |
| Back to the last flag (no life lost) | `R` | the ↺ button at the top, or in the pause card |
| Pause, sound, language | `P` or `Esc`, `M`, the 中/EN button | the buttons at the top |

Two players:

| | P1 | P2 | Touch (phone sideways) |
|---|---|---|---|
| Run | `A` `D` | `←` `→` | P1: the left half (orange rings), P2: the right half (blue rings), each with a move pad |
| Jump | `W` | `↑` | ▲ on each side |
| Trick (and ↓ + jump through a twig) | `S` | `↓` | ▼ on each side |
| Toss a seed | `F` or `G` | `/`, `.`, `0` on the number pad or right `Shift` | the seed button on each side |
| Pick an ingredient | `A` `D` | `←` `→` | tap a card in your row (1P / 2P) |
| Step back out of the exit | `A` | `←` | ◀ |

## Two players

One device, two ingredients, five chambers of their own (Two-Key Door, Leaf Lift, Fan Hall, Ant Post, The Two-Plate Gate), about
five to ten minutes. The two pick different ingredients. Every chamber needs both:

- **Plates and gates.** A plate (`1`–`4` in the map) keeps every gate (`w` `x` `y` `z`) and fan of its colour open or still only while
  someone stands on it. Each gate has a plate on both sides, so one holds it, the other goes through and holds the far one.
  A gate never closes on someone standing in it. The last chamber's gate needs both of its plates at once and then stays open.
- **Leaf lift.** While one stands on the plate, the lift (`L`) carries the other up to a shelf; the plate up there opens the gate below.
- **Fan hall.** The plate also stops the fan, so the cabbage is not blown into the net.
- **Standing on each other.** A player can land on the other's head and ride along, to reach a ledge or a star; a tofu slam next to
  the other one bounces them up.
- **Exit.** Each one who walks into the exit waits there (`←` steps back out, in case the other still needs a plate held); the
  chamber is cleared when both are in.
- **Camera and distance.** The camera aims between the two and pulls back as far as it takes. Neither can walk more than 20 blocks
  away from the other; one left far behind (26 blocks, or 13 below) for more than a second is brought back beside the other, without
  losing a life. A lost life respawns next to the partner when the partner stands somewhere safe, else at the last flag.
- Lives are shared (five, up to seven); the score is counted together.

The stars are bonus and depend on the pair: some need a stack, the shiitake, the cabbage on the vent.

## Progress on this device

`games/shared/save.js`, key `gamesave.v1.nest-escape`: for solo and for two players, which chambers were cleared, the chamber to
continue from and the ingredients picked; also the last number of players. Checked on load (unknown chambers and ingredients dropped,
"continue" only right after a cleared chamber, a pair must be two different ingredients). The title card shows "Continue from chamber
n" and how many chambers this device has cleared.

## Notes

- All the rules live in one plain object stepped at a fixed 120 Hz, separate from drawing, so a run can be copied and
  replayed. They sit between `// ---------- levels` and `// @rules-end` in the page: `tests/nest-escape-rules.mjs` loads exactly that
  part into Node. `?debug=1` exposes `window.__nest.dbg` (snapshot, restore, step, place) for automated play-testing.
- **Audit** (`tests/nest-escape-audit.mjs`; the last two-player chamber has too many joint states and is checked as a plan, both roles, in seconds, run with `NEST_AUDIT=solo` or `duo` or `1` and optionally `NEST_AUDIT_LV=n` before
  `node --test tests/nest-escape.test.mjs`; solo takes about ten minutes, all two-player chambers about an hour and a half): a search over
  the real rules with macro moves (walks, jumps of several lengths, tricks, seeds, waiting) from every reachable state, enemies taken
  out. For every chamber × ingredient, and every two-player chamber × pair, it checks the exit is reachable and that there is no state
  from which neither the exit nor a death can be reached (a soft-lock). What it found and what was fixed (2026-12-16):
  - Entrance tunnel (egg): rolled under a root curtain right at its edge, a jump stood the egg up with its head in the root, which
    pushed it down into the floor; inside the floor it slid through walls and out of the world. The stand-up check now uses the same
    edges as the collision, a head bump never pushes a body down, and a body found inside a wall is moved to the nearest free spot.
  - Flooded cellar (egg, cabbage, shiitake): the swim jump reached half a block short of the twigs, so anything but the tofu (which
    melts) that fell into a pool floated there for ever. The swim jump is stronger.
  - Fungus garden (cabbage): the vent under the high star pocket blew all the time, so the cabbage hovered up there for ever. The vent
    now pauses (4 s on, 2.5 s off) and the cabbage drops back down.
  - Two players: whoever walked into the exit first could leave the other behind a gate with nobody to hold its plate; now `←` steps
    back out of the exit, and "back to the flag" brings everyone back.
  - The ↺ "back to the flag" (key `R`) is a safety net for anything the audit cannot see (enemies are left out of it).
- Collision is per tile with one-way twigs, root curtains whose top half is solid, coyote time and a jump buffer. Fall
  damage for the egg is measured from where it last stood or jumped.
- Rendering: plain WebGL 2. The tiles of a chamber are one instanced draw per layer (front and back wall), culled to the
  visible columns; a tile's dip and spring back when stepped on is computed in the vertex shader from a start time.
  Flat low-poly shading comes from screen-space derivatives, so meshes need no normals. Every model is built in code.
- Sight cones, the egg's worry, the soldier's aim and the queen's targets are all shown before they matter.
- The loop stops while the tab is hidden and the game pauses. Resolution drops a step if frames stay slow.
- `prefers-reduced-motion` turns off screen shake, tile pops, squash and stretch, bobbing and the drifting air puffs.
- The best solo score is also kept in `localStorage` (`nestescape.best`, the scoreboard's legacy key), along with the chosen
  ingredient (`nestescape.char`) and the sound setting (`nestescape.mute`). The language choice is shared with the site (`site-lang`).

## Credits

Code, characters, chambers, models, colours and sounds are original, made for this site. Sounds are synthesised live with
the Web Audio API. No third-party code or assets.
