# Snack Train

Made: 2026-12-07

A tiny toy train on a picnic blanket. The train lays its own wooden track one tile ahead of the engine, and each tile
springs into place. Roll over snacks (strawberries, donuts, cupcakes, rice balls, cookies) to load them onto a new wagon.
The train gets longer and a little faster each time. Don't bump into your own wagons or the picnic things, and don't
roll off the blanket. Each round lasts 90 seconds.

Open `index.html` in a browser that supports WebGL 2. It is one file with no build step and no libraries.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Steer (up, down, left, right on the screen) | `W A S D` or arrow keys | swipe anywhere, or the arrow pad |
| Start / play again | `Space` or `Enter` | the button |
| Pause | `P` or `Esc` | the pause button |
| Sound on / off | `M` | the note button |

The light tile in front of the engine is where the train goes next. Turning changes that tile; it flashes red if the
train is about to hit something. Snacks eaten within 4.5 seconds of each other build a combo (up to x5), and a golden
star turns up after every five snacks for a short time.

## Notes

- Rendering: plain WebGL 2 with flat shading from screen-space derivatives, so meshes need no normals. Every model is
  built in code when the page loads.
- The 256 blanket cells are one instanced draw. A cell dips on a damped spring when the engine rolls onto it and
  ripples outward when a snack is eaten; the spring runs in the vertex shader from a start time, so the CPU only writes
  a cell when something new happens to it. Track tiles are two instanced draws (straight and curved) and pop in and
  out the same way.
- Shadows are soft blobs drawn in one blended instanced pass. Snacks have a glowing ring so they stand out from the
  picnic things.
- The loop stops while the tab is hidden, and the game pauses. Resolution drops a step if frames stay slow. Nothing is
  allocated per frame apart from short-lived track tile objects.
- `prefers-reduced-motion` turns off camera shake, the idle blanket wave, train bobbing and snack bobbing, swaps the
  springy pops for short linear ones, and calms the butterflies.
- The best score is kept in `localStorage` (`snacktrain.best`), along with the sound setting (`snacktrain.mute`).

## Credits

Code, models, colours and sounds are original, made for this site. The sounds are synthesised live with the Web Audio
API. No third-party code or assets.
