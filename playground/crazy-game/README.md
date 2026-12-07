# Catch the Little Star · 接住小星星

Made: 2026-12-07

A short arcade game for the playground. Mochi, a squishy marshmallow holding a net over its head, catches stars falling
from the night sky. Each round lasts 75 seconds. Every star has a personality:

| Star | Points | What it does |
|---|---|---|
| Twinkle (yellow) | 1 | Just falls, smiling. Gets excited when you are right under it. |
| Shy (pink) | 3 | Dodges sideways (up to twice) when you walk up under it. Hop and it cannot see you coming. |
| Grumpy (purple) | 4 | Falls fast and zigzags. The first catch bounces it out of the net with a "hmph!"; catch it again. |
| Sleepy (blue) | 2 | Floats down slowly and stops in midair for a nap now and then. |
| Shooting star | 10 | Rare: three per round, flying across the sky. Catching one starts six seconds of "wish time": double points and a shower of extra stars. |
| Pebble (grey) | 0 | Not a star. A "!" flashes at the top before it drops. Catching it bonks Mochi, who is dizzy for a second and loses the combo. |

Catching stars in a row builds a combo. From 3 in a row you get ×2, from 7 ×3, from 12 ×4 and from 20 ×5. A star that hits the
grass sulks for a moment and resets the combo. At the end you see your score, a silly rank, what you caught and your best score.

Open `index.html` in any modern browser. It is one file with no build step, no libraries and no image or sound files.

## Controls

| | Mouse | Keyboard | Touch |
|---|---|---|---|
| Move | move the mouse left and right | `←` `→` or `A` `D` | drag a finger left and right, anywhere |
| Hop | click | `Space`, `↑` or `W` | tap (or flick up) |
| Pause | the II button | `P` or `Esc` | the II button |
| Sound on / off | the note button | `M` | the note button |
| Start / play again | the button | `Space` or `Enter` | the button |

The text is in Traditional Chinese or English (`?lang=zh` / `?lang=en`, the browser language, or the button on the title card).

## Notes

- Rendering: Canvas 2D. The sky, hills and grass are painted once into an offscreen canvas when the window size changes.
  Each frame then draws that image, about 30 twinkling stars, the falling stars (one shared `Path2D` star shape), Mochi,
  particles and text. Update and draw take about 1 ms per frame on a laptop, and the JS heap stays under 2 MB.
- Star and particle objects are reused from a pool. The HUD updates the page only when a value changes.
- The game pauses when the tab is hidden or the window loses focus, for example when you click outside the gallery viewer.
  The animation loop stops completely while the tab is hidden.
- `prefers-reduced-motion`: no screen shake, no drifting clouds or twinkling, gentler squash and stretch, a third of the
  particles and no pop-in on the text.
- Saved in `localStorage`: best score (`catchstar.best`), sound setting (`catchstar.mute`) and language (`catchstar.lang`).
- The "← Back to the site" link only shows when the game is opened on its own page, not inside the gallery frame.

## Credits

All code, drawings, colours and sounds are original, made for this site. Sounds are synthesised live with the Web Audio API.
No third-party code or assets.
