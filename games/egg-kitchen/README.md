# Egg Kitchen（蛋蛋小廚房）

Made: 2026-12-07 · Updated: 2026-12-16 (thirteen dishes in five chapters, the full course, shorter recipe cards)

A small cooking game that teaches you to cook eggs. Pick a dish from the recipe book, glance at its card (three key
numbers, one key point, the steps as icons), then cook it by hand in a low-poly kitchen: crack the eggs, beat them,
pour the oil, turn the heat dial, flip, stir, roll, cover the pot and watch the clock. The eggs cook by temperature
over time, so a dish can come out just right, burnt or still raw. When you serve it, the customer (a chick, a cat or a
bunny) gives it one to three stars on doneness, colour, texture, seasoning, cleanliness and method, and one line on
what to do next time.

## Dishes

Five chapters open with stars (the number is the total stars needed). A dish that already has stars stays open.

| Chapter | Dish | What it teaches |
|---|---|---|
| 1 Basics (0 ★) | Fried egg | hot pan and hot oil (about 150 °C), medium heat, flip once it is golden underneath |
| | Jammy eggs | boiling start, 6½ minutes, ice bath, peeling |
| | Soft scrambled eggs | low heat (about 100 °C), butter, constant stirring, off the heat while still glossy |
| 2 Pan skills (3 ★) | French omelette | stir fast for 20 s into fine curds, stop so a skin forms, roll; no browning at all |
| | Tamagoyaki | square pan, oil before every layer, three thin layers each rolled at about 80 % set |
| 3 Water & steam (6 ★) | Poached egg | water just under a simmer (85–95 °C), vinegar, a swirl, 3 minutes, drain |
| | Steamed egg custard | 1 : 1.5 egg to warm water, strain, cover, a gentle boil so it stays smooth |
| | Onsen egg | boil, cool with cold water, then hold 65–72 °C for 18 minutes: the yolk sets, the white stays soft |
| 4 Wok (10 ★) | Tomato and egg stir-fry | eggs out at 70 %, tomatoes until juicy, salt and sugar, back together |
| | Egg fried rice | day-old rice, a very hot wok (190 °C +), rice in while the egg is half set, toss until the grains jump |
| | Radish omelette (菜脯蛋) | rinse the salted radish, dry-fry it, plenty of hot oil, push then leave, golden on both sides, no salt |
| 5 Chef's specials (15 ★) | Egg drop soup | a little starch, off the boil, a thin stream, wait 8 s before one gentle stir |
| | Tea eggs | simmer, crack the shells, braise in tea, soy and spices, soak overnight in the fridge |
| | The full course (24 ★) | French omelette, poached egg and egg fried rice back to back, scored as one meal |

The first time through, the game guides you: the action to take glows, the heat dial shows the right range, the
current step is a short line with an icon, and the "cook's senses" panel shows pan temperature, browning and how set
the egg is. The full sentence and the reason for a step are one tap away (tap the step, or "Why?" on the recipe card
and on the grade card). Chef mode (after one star on a dish) hides all of that and scores ×1.2.

The score is the points for one dish (up to 1000, 1200 in chef mode). The full course scores the average of its three
dishes, and one ruined dish caps it at a single star. The daily run (the scoreboard's daily switch) picks one of the
thirteen dishes as today's special and opens it even if its chapter is still locked.

Serve it with a local server (`node tools/serve.mjs 0` from the repository root) in a browser that supports WebGL 2:
the page loads its cooking engine as ES modules, which browsers do not allow from `file://`. No build step and no
libraries. The text is in Traditional Chinese or English (`?lang=zh` / `?lang=en`, otherwise the site's language
setting or the browser's).

## Controls

| | Mouse and keyboard | Touch |
|---|---|---|
| Actions | click the buttons at the bottom, or click the thing in the kitchen; `1–9`; `Space` does the glowing one | tap the buttons, or the thing in the kitchen |
| Hold actions (pour, beat, stir, toss, swirl, rinse, lower the eggs) | hold the button or the number key | hold the button |
| Crack an egg | hold, then let go while the power meter is in the green band | the same |
| Heat | the dial (drag, wheel, or `−` `+`), `↑` `↓` | drag the dial or tap `−` `+` |
| Fast-forward | `F` or **Fast** (it stops by itself near the important moments) | **⏩** |
| Recipe panel, pause, sound | `R`, `P` or `Esc`, `M` | the buttons at the top |

## Files

| File | What it is |
|---|---|
| `index.html` | the page: WebGL 2 drawing, Web Audio, the buttons, the recipe book, how each dish looks (`VIEWS`) |
| `kitchen.js` | the cooking engine, with no DOM: pan, pot and egg models, pressing and holding, grading, chapters, progress, and the hint-following cook used by the tests |
| `dishes-classic.js` | the first five dishes: steps, actions, model and grading |
| `dishes-new.js` | the eight newer dishes |

`node --test tests/egg-kitchen.test.mjs` cooks every dish without a browser: a cook that follows the hints must earn
three stars, both ends of every heat range the dial shows must work, a dish must still be finishable after random
button mashing, and each dish has a run that goes wrong on purpose (burnt, boiled, unrinsed) and must lose stars.
`?debug=1` adds `window.__egg.start(id, { auto: true })`, which plays a dish in the page by the same hints.

## Notes

- Cooking models (simplified, but with real numbers): the pan heats toward a temperature set by the dial with a time
  constant, and food on it pulls it down. Fried egg whites set from the bottom; browning only starts above about
  105 °C and speeds up with temperature (a thin sheet of egg on butter colours sooner, from about 115 °C). A boiled
  egg is two layers (white and yolk) heated through from the water, tuned so 6 minutes gives a runny yolk, 6½ jammy
  and 10 hard; the same model at 70 °C gives the onsen egg its thick yolk and soft white. The custard only sets while
  the water under it is boiling, and a hard boil makes it honeycombed. A poached egg holds together with vinegar and a
  swirl and shreds in a rolling boil. Scrambled eggs set as stirred curds; tomatoes soften, give juice and scorch if
  left still; rice dries and separates when tossed in a hot wok and scorches when it is not. Egg poured into soup sets
  as ribbons under the boil, foams above it and dissolves if the soup is too cool. Tea eggs take colour where the
  shell is cracked and flavour from the soak.
- Kitchen time runs faster than real time (each dish has its own rate), so an 18-minute soak takes a minute and a half
  to play, or less with fast-forward.
- The guided mode cannot get stuck: a step that can no longer be done (the eggs are already in the pan, so there is no
  more cracking) is marked "–" and skipped, and when the current step's action is not available, the next thing that
  can be done glows instead.
- One criterion at 20 or below is never a three-star dish, whatever the average.
- Rendering: plain WebGL 2. Flat low-poly shading comes from screen-space derivatives, so meshes need no normals.
  Colours that change while cooking (egg white, browning, yolk) are live colour slots on one mesh, and the cracked
  shell, tea-egg marbling, custard bubbles and browning are small patterns in the fragment shader. The backsplash
  tiles are one instanced draw that pops when something happens; particles and decals share one more.
- The loop stops while the tab is hidden and the dish pauses. Resolution drops a step if frames stay slow.
- `prefers-reduced-motion` turns off the tile pops, bobbing, flicker and camera swings, and keeps particles to a few.
- Best score and stars per dish and the sound setting are kept on this device with `../shared/save.js`
  (`gamesave.v1.egg-kitchen`), checked on load. The older keys (`eggkitchen.v1`, `eggkitchen.mute`) are read once and
  moved over. The language choice is shared with the site (`site-lang`). Scores go to the shared scoreboard: one run
  per dish, or one per full course.

## Credits

Code, models, recipes, colours and sounds are original, made for this site. Sounds are synthesised live with the
Web Audio API. No third-party code or assets.
