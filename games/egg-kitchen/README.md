# Egg Kitchen（蛋蛋小廚房）

Made: 2026-12-07

A small cooking game that teaches you to cook eggs. Pick a dish from the recipe book, read the recipe card (amounts,
steps, and why each step matters), then cook it by hand in a low-poly kitchen: crack the eggs, beat them, cut the
tomatoes, pour the oil, turn the heat dial, flip, stir, cover the pot and watch the clock. The eggs cook by
temperature over time, so a dish can come out just right, burnt or still raw. When you serve it, the customer (a
chick, a cat or a bunny) gives it one to three stars on doneness, colour, texture, seasoning, cleanliness and
method, with a short critique that says what to do next time.

Dishes, unlocked by stars:

| Dish | What it teaches |
|---|---|
| Fried egg | hot pan and hot oil, medium-low heat, when to flip |
| Jammy eggs | boiling start, 6½ minutes, ice bath, peeling |
| Tomato and egg stir-fry | eggs first and out at 70 %, tomatoes until juicy, salt and sugar, toss together |
| Steamed egg custard | 1 : 1.5 egg to warm water, strain, cover, low steam so it stays smooth |
| Tea eggs | simmer, crack the shells, braise in tea, soy and spices, soak overnight |

The first time through, the game guides you: the current step is highlighted with its reason, the action to take
glows, the heat dial shows the right range, and the "cook's senses" panel shows pan temperature, browning and how
set the egg is. Chef mode (after one star on a dish) hides all of that and scores ×1.2. The daily run (the scoreboard's
daily switch) picks one dish as today's special. The score for the leaderboard is the points for one dish (up to
1000, 1200 in chef mode).

Open `index.html` in a browser that supports WebGL 2. It is one file with no build step and no libraries.
The text is in Traditional Chinese or English (`?lang=zh` / `?lang=en`, otherwise the site's language setting or the
browser's).

## Controls

| | Mouse and keyboard | Touch |
|---|---|---|
| Actions | click the buttons at the bottom, or click the thing in the kitchen; `1–9` | tap the buttons |
| Hold actions (pour, beat, stir, lower the eggs) | hold the button or the number key | hold the button |
| Crack an egg | hold, then let go while the power meter is in the green band | the same |
| Heat | the dial (drag, or `−` `+`), `↑` `↓` | drag the dial or tap `−` `+` |
| Fast-forward | `F` or **Fast** (it stops by itself near the important moments) | **Fast** |
| Recipe panel, pause, sound | `R`, `P` or `Esc`, `M` | the buttons at the top |

## Notes

- Cooking models (simplified, but with real numbers): the pan heats toward a temperature set by the dial with a time
  constant, and food on it pulls it down. Fried egg whites set from the bottom; browning only starts above about
  105 °C and speeds up with temperature. A boiled egg is two layers (white and yolk) heated through from the water,
  tuned so 6 minutes gives a runny yolk, 6½ jammy and 10 hard. The custard sets faster on a harder boil, and a hard
  boil makes it honeycombed. Scrambled eggs set as stirred curds; tomatoes soften, give juice and scorch if left
  still. Tea eggs take colour where the shell is cracked and flavour from the soak.
- Kitchen time runs faster than real time (each dish has its own rate), so a 12-minute recipe takes a couple of
  minutes to play.
- Rendering: plain WebGL 2. Flat low-poly shading comes from screen-space derivatives, so meshes need no normals.
  Colours that change while cooking (egg white, browning, yolk) are live colour slots on one mesh, and the cracked
  shell, tea-egg marbling, custard bubbles and browning are small patterns in the fragment shader. The backsplash
  tiles are one instanced draw that pops when something happens; particles and decals share one more.
- The loop stops while the tab is hidden and the dish pauses. Resolution drops a step if frames stay slow.
- `prefers-reduced-motion` turns off the tile pops, bobbing, flicker and camera swings, and keeps particles to a few.
- Best stars per dish are kept in `localStorage` (`eggkitchen.v1`), with the sound setting (`eggkitchen.mute`).
  The language choice is shared with the site (`site-lang`). Scores go to the shared scoreboard.

## Credits

Code, models, recipes, colours and sounds are original, made for this site. Sounds are synthesised live with the
Web Audio API. No third-party code or assets.
