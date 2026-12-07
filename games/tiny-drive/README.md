# Tiny Drive

Made: 2026-12-07

A cute low-poly toy car on a small island made of grid tiles. The tiles dip and spring back as you drive over them,
ripple out when you land a jump or bump into something, and keep pixel skid marks after a drift.
Find the 15 stars (some sit on hilltops or high above the pink spring pads) and knock over the cones, crates and beach balls.

Open `index.html` in a browser that supports WebGL 2. It is one file with no build step and no libraries.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Drive | `W A S D` or arrow keys | push the stick where you want to go |
| Drift | hold `Space` while turning | hold **DRIFT** while turning |
| Turbo | let go of the drift; longer drifts give a bigger turbo (sparks turn blue, orange, pink) | let go of **DRIFT** |
| Boost | `Shift` uses the rainbow bar (drifting and stars refill it) | hold **BOOST** |
| Reset car | `R` | |
| Sound on / off | `M` or the note button | the note button |

Blue chevron tiles on the ring road give a free turbo. Pink spring pads bounce the car up; come in fast to land on the hill next to them.

## Notes

- Rendering: plain WebGL 2. About 1,800 ground tiles are drawn in one instanced call; each tile's pop is a damped
  spring computed in the vertex shader from a start time, so the CPU only writes a tile when something new hits it.
- Flat low-poly shading comes from screen-space derivatives, so meshes need no normals.
- The game pauses when the tab is hidden, lowers its resolution if frames get slow, and honours
  `prefers-reduced-motion` (smaller tile pops, no camera shake, no idle tile wave, smaller speed effects).
- The best time is kept in `localStorage` (`tinydrive.best`), along with the sound setting.

## Credits

Code, models, colours and sounds are original, made for this site. Sounds are synthesised live with the Web Audio API.
No third-party code or assets.
