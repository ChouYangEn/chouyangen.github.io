# Castle Clash（城堡大作戰）

Made: 2026-12-07

A small action game about two castles on a floating tile battlefield. You play one little hero. Your castle is on
the left, the Grumble King's is on the right, and a river runs between them. The enemy commander keeps sending
troops along the tiles, and you call soldiers out of your own keep and tell them how to fight. There are ten
stages, and they switch between **defending** (survive the waves and keep your gate and keep standing) and
**attacking** (break the enemy gate, then topple their keep). The last stage is the Grumble King's own castle, where
the king fights in person. Between stages you pick one of three upgrades and spend coins at the armory. The run ends
when the hero runs out of hearts or your keep falls.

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
| Send three knights | `Q`, or the **Q** button bottom right | **Knights** |
| Send two bowmen (once unlocked) | `R`, or the **R** button | **Bowmen** |
| Soldier stance: follow / hold / charge | `F`, or the **F** button | **Stance** |
| Build or fix (the prompt at the bottom says what) | `E`, or click the prompt | **Build** |
| Between stages: pick an upgrade, buy at the armory, go on | `1` `2` `3`, `4`–`9`, `Enter`, or click | tap |
| Continue a saved run (title) | `C`, or the button | tap |
| Pause, sound, language | `P` or `Esc`, `M`, the 中/EN button | the buttons at the top |

The soldier buttons show the cost, a cooldown sweep and the squad count (`Soldiers 3/5`). On a phone the same three
actions are the round **Knights**, **Bowmen** and **Stance** buttons next to the attack button.

## Soldiers

- **Knights** (spear, melee) and **bowmen** (ranged; their arrows also chip gates, towers and keeps). A squad costs
  coins from the keep and shares one cooldown; the keep also sends a free knight now and then. The squad has a size
  limit.
- **Stance** (`F`), shown on the button and set fresh each stage (defend stages start on *hold*, attack stages on
  *follow*):
  - *Follow*: they walk in a loose arc behind the hero, bowmen a step further back, and fight what comes within reach.
  - *Hold*: they make a line across the lanes where the hero stood when *hold* was chosen (a blue ring marks it; on
    defend stages it starts in front of your gate), bowmen behind, and only leave it a few steps to fight.
  - *Charge*: they march along the path to the enemy keep (or the enemy camp) and take on anything on the way.
- **Who they hit**: whatever is closest, but anything threatening the gate or keep (rams first) comes before
  everything else, then whatever is on the hero. Spearmen spread around a target instead of piling up, and keep a
  little room between each other. Bowmen step back from anything that gets into melee.
- **Falling back**: below 30% health a soldier walks back (towards the keep on defend stages, behind the hero when
  following, a few steps back otherwise; an orange ring shows it), heals, and rejoins at 70%.
- **Dodging**: the big hits are telegraphed with red tiles (a Big Grumble's smash, the King's smash and his leap).
  A soldier standing in one notices it after a short delay and sidesteps out, but it can fumble. With no drill it
  reacts in about 0.6 s and fumbles half the time; at full drill about 0.2 s and 1 time in 12. In a balance run this
  took the share of telegraphed smashes dodged from about 35% to about 83%.
- Ground units that keep pushing without getting anywhere (a rock, a crowd, a corner) slide sideways for a moment, so
  nobody stays wedged.

## The armory (between stages)

After every stage except the last you get clear coins (15 + 5 per stage), then the card shows the three perks and the
armory. Pick one perk (`1`–`3`), buy as many armory levels as you can afford (`4`–`9`), then **On to stage n**
(`Enter`). Armory levels last the whole run; coins you keep go to towers and barricades on the next stage.

| | Levels | Cost | Each level |
|---|---|---|---|
| Thick Armour | 3 | 30 / 50 / 80 | soldier health +25% |
| Sharp Spears | 3 | 30 / 50 / 80 | soldier damage +22% |
| Dodge Drill | 3 | 25 / 45 / 70 | quicker to spot red tiles, fumbles less |
| Muster Horn | 3 | 25 / 45 / 70 | squads cost 3 less (knights 20 → 11), cooldown 1 s shorter (6 → 3 s) |
| Bigger Squad | 3 | 35 / 60 / 90 | squad limit +2 (5 → 11) |
| Bow Range | 1 | 55 | unlocks bowmen (26 coins for two, less with the horn) |

Soldiers start weak on purpose (a knight is about as strong as a basic Grumble and the squad is five), so early on
they buy time and soak hits rather than win fights for you. The *Rally Horn* perk still makes the free
reinforcements come more often and adds 30% soldier health per level.

## Saving and continuing

Progress is kept on this device with `games/shared/save.js` (key `gamesave.v1.castle-clash`):

- the farthest stage reached (shown on the title card);
- the current run, written at the start of every stage and when the between-stage card opens. Close the tab or
  reload mid-run and the title card offers **Continue: stage n**, which starts that stage from the top with the same
  score, coins, hearts, perks and armory (or reopens the between-stage card if that is where you left).
- after a loss, **Practice stage n** goes back to the start of the stage you lost on. Practice runs are never sent to
  the scoreboard and do not set a best.
- Daily runs are not saved for continuing (their shared random stream cannot be restored).

The save is plain `localStorage`, so it is checked field by field on load: stage, coins, hearts, keep and hero
health must be in range, the perk list must match the perk levels and have one perk per cleared stage, and the score
has a ceiling per stage. Anything that does not fit is treated as no save.

## Enemies and counters

Each new enemy brings a one-line tip the first time it shows up.

- **Grumble**: basic foot soldier.
- **Shield Grumble**: blocks swings from the front. Hit it from behind, or slam to break the shield.
- **Archer**: shoots from the back. Dash past the arrows and get close.
- **Ram**: only hits gates and keeps, and it is tough. Focus it.
- **Bat**: flies over walls straight at you. Towers shoot it too.
- **Big Grumble**: slow and very tough. Red tiles mean a smash is coming: dash out. Your soldiers try to, too.
- **Enemy towers**: shoot at you. Get close and break them, or let knights draw the fire.
- **Grumble King**: summons troops, and his keep stays shielded while he stands. Below half health he leaps, and red
  tiles show where he will land. The shield drops when he does.

## Score

- Knockouts, multiplied by the combo (knockouts less than 2.6 s apart, up to ×2).
- Each cleared stage adds: a clear bonus, keep health, time under par, and a no-fall bonus.
- Enemy towers knocked down add more.
- Winning the whole run adds a big bonus plus extra for every heart left.

Results go to the site's shared scoreboard (`games/shared/scores.js`), once per run when it ends (practice and
`?debug=1` runs are not recorded). **Daily run** uses the same maps, waves and upgrade offers for everyone that day
(UTC).

## Notes

- Soldier brains (`allyPick`, `allyMove`, `watchDangers`, `allyHealth`): targets are re-picked every ~0.25 s;
  the red-tile warnings of the frame are collected once (`collectDangers`) and each soldier remembers which warnings it
  has already judged, so a fumble stays a fumble.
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
  The language choice is shared with the site (`site-lang`). `?debug=1` adds test hooks on `window.__castle.debug`
  (jump to a stage, coins, armory levels, clear a stage, teleport the hero, and `sim(seconds, bot)` to run the game
  without drawing, optionally with a crude stand-in player for balance checks); runs that use them are never
  recorded.
- Stuck safety: on the last wave of a defend stage, after a minute with three or fewer Grumbles left, the stragglers
  come looking for the hero, so a stage cannot hang on one enemy wedged somewhere.

## Credits

Code, models, colours, levels and the sounds are original, made for this site. Sounds are synthesised live with
the Web Audio API. No third-party code or assets.
