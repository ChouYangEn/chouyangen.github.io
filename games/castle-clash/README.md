# Castle Clash（城堡大作戰）

Made: 2026-12-07

A small action game about two castles on a floating tile battlefield. You play one little hero. Your castle is on
the left, the Grumble King's is on the right, and a river runs between them. The enemy commander keeps sending
troops along the tiles, and your own keep sends friendly knights. There are ten stages, and they switch between
**defending** (survive the waves and keep your gate and keep standing) and **attacking** (break the enemy gate,
then topple their keep). The last stage is the Grumble King's own castle, where the king fights in person. After
each stage you pick one of three upgrades. The run ends when the hero runs out of hearts or your keep falls.

Open `index.html` in a browser that supports WebGL 2. It is one file with no build step and no libraries.
The text is in Traditional Chinese or English (`?lang=zh` / `?lang=en`, otherwise the site's language setting or the
browser's).

## Controls

| | Keyboard and mouse | Touch (landscape) |
|---|---|---|
| Move | `W A S D` or arrows | the stick on the left |
| Swing (three-hit combo) | `J`, `Space` or left click | **Attack** |
| Charged slam (hold, then let go) | hold `J` / `Space` / left button | hold **Attack** |
| Dash (dodges through hits) | `K`, `Shift` or right click | **Dash** |
| Build a tower on a gold pad, upgrade it, place a barricade, fix the gate or keep | `E` while standing there | **Build** |
| Send knights (20 coins) | `Q` | **Knights** |
| Pick an upgrade | `1` `2` `3` or click | tap |
| Pause, sound, language | `P` or `Esc`, `M`, the 中/EN button | the buttons at the top |

## Enemies and counters

Each new enemy brings a one-line tip the first time it shows up.

- **Grumble**: basic foot soldier.
- **Shield Grumble**: blocks swings from the front. Hit it from behind, or slam to break the shield.
- **Archer**: shoots from the back. Dash past the arrows and get close.
- **Ram**: only hits gates and keeps, and it is tough. Focus it.
- **Bat**: flies over walls straight at you. Towers shoot it too.
- **Big Grumble**: slow and very tough. Red tiles mean a smash is coming: dash out.
- **Enemy towers**: shoot at you. Get close and break them, or let knights draw the fire.
- **Grumble King**: summons troops, and his keep stays shielded while he stands. Below half health he leaps, and red
  tiles show where he will land. The shield drops when he does.

## Score

- Knockouts, multiplied by the combo (knockouts less than 2.6 s apart, up to ×2).
- Each cleared stage adds: a clear bonus, keep health, time under par, and a no-fall bonus.
- Enemy towers knocked down add more.
- Winning the whole run adds a big bonus plus extra for every heart left.

Results go to the site's shared scoreboard (`games/shared/scores.js`). **Daily run** uses the same maps, waves and
upgrade offers for everyone that day (UTC).

## Notes

- Pathing: every team has a Dijkstra distance field over the 34 × 15 grid toward the other side's keep. A friendly
  gate or barricade is cheap to pass and an enemy one costs much more, so troops walk around or stop to break it.
  Towers block. Bats ignore the grid. Fields are rebuilt only when a structure appears or falls.
- Rendering: plain WebGL 2. The tiles are one instanced draw. A tile's pop is a damped spring computed in the vertex
  shader from a start time, and a per-tile warning window makes the tiles under a slam, a leap or a brute's swing glow
  first. Shadows, rings and warning discs are one more instanced draw, and so are the cube particles. Flat low-poly
  shading comes from screen-space derivatives. Every model is built in code when the page loads.
- Juice: hit-stop on heavy hits, screenshake, tile ripples, banners and the combo counter. Tutorial hints appear in
  stage 1 only, one at a time, and each waits for you to try the move.
- The loop stops while the tab is hidden and the game pauses (also on window blur). Resolution drops a step if frames
  stay slow.
- `prefers-reduced-motion` turns off screenshake, hopping, the tile wave and most ripples, softens tile pops and
  hit-stop, halves particles, and makes banners fade instead of zoom.
- The best score is kept in `localStorage` (`castleclash.best`), along with the sound setting (`castleclash.mute`).
  The language choice is shared with the site (`site-lang`). `?debug=1` adds a stage-skip hook for testing; runs
  that use it are never recorded.

## Credits

Code, models, colours, levels and the sounds are original, made for this site. Sounds are synthesised live with
the Web Audio API. No third-party code or assets.
