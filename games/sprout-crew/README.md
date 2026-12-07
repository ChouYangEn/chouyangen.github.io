# Sprout Crew（芽芽小隊）

Made: 2026-12-07

A small real-time-strategy style game. Five round little sprouts live on a floating garden made of grid tiles.
Pick them with the mouse, send them across the garden, and bring all 12 glowing seeds back to the golden tiles by
their hut within two minutes. Tiles dip and glow where a sprout walks, and every order shows its route as a dotted
line. Some seeds sit behind hedges or on an island in the pond: sprouts can spread their two leaves and glide over
hedges, rocks, mushrooms and water, which is slower and uses leaf energy.

Open `index.html` in a browser that supports WebGL 2. It is one file with no build step and no libraries.
The text is in Traditional Chinese or English (`?lang=zh` / `?lang=en`, otherwise the site's language setting or the
browser's).

## Controls

| | Mouse and keyboard | Touch |
|---|---|---|
| Pick sprouts | left-click one, drag a box, `Shift` to add; `Q` or **All** for everyone; `Tab` for the next one | tap a sprout or its round button |
| Send them | right-click a tile (hovering shows the planned route first) | tap a tile |
| Groups | `Ctrl` + `1–9` saves the picked sprouts, `1–9` picks them again (press twice to look at them); without a saved group `1–5` pick one sprout | the round buttons |
| Go home | `H` or **Home** | **Home** |
| Route style | `G` cycles mixed / walk only / glide only; click a row in the planner; the slider trades energy against time | **Plan** button |
| Camera | `W A S D` or arrows move, wheel or `+` `-` zoom, middle-drag pans, `V` angled / top-down / follow, `F` looks at the picked sprouts, click the minimap | drag with one finger, pinch to zoom |
| Info card | left-click the hut, a seed, a hedge, a rock, the pond or a tree | tap it while no sprout is picked |
| Pause, sound | `P` or `Esc`, `M` | the buttons at the top |

## Notes

- Route planning: A* over (cell, mode), where mode is walking or gliding. Walking is fastest; gliding is slower,
  costs leaf energy per tile and a moment plus a little energy to take off, and must land on open ground. The cost is
  `time + λ × energy`; the slider sets λ. The planner table shows the three options for the first picked sprout (time
  and energy), greyed out when a route is impossible or needs more energy than the sprout has. A mixed route that
  needs too much energy falls back to walking. Leaf energy refills slowly, and fast on the golden tiles.
- A group order spreads the sprouts over nearby free tiles so they do not stack; home orders fill the golden tiles first.
- Rendering: plain WebGL 2. The 352 tiles are one instanced draw. A tile's pop is a damped spring computed in the
  vertex shader from a start time, and its glow fades from the time a sprout stepped on it, so the CPU only writes a
  tile when something happens to it. The previewed route lifts and lights its tiles the same way. Dots, rings, blob
  shadows and sparkles share one more instanced draw. Flat low-poly shading comes from screen-space derivatives, so
  meshes need no normals. Every model is built in code when the page loads.
- While you hover, a faint ghost of the first picked sprout runs the planned route ahead of it.
- The loop stops while the tab is hidden and the round pauses. Resolution drops a step if frames stay slow.
- `prefers-reduced-motion` turns off tile pops and lifts, hopping, idle bobbing, the ghost and the marching dots, makes the
  camera settle almost at once, and keeps sparkles to a few.
- The best result is kept in `localStorage` (`sproutcrew.best`), along with the sound setting (`sproutcrew.mute`).
  The language choice is shared with the site (`site-lang`).

## Credits

Code, models, colours, the garden and the sounds are original, made for this site. Sounds are synthesised live with
the Web Audio API. No third-party code or assets.
