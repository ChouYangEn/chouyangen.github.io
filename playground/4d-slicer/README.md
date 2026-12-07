# 4D Slicer · 四維切片機

Made: 2026-12-07

An interactive simulator for looking at four-dimensional things the only way we can: one three-dimensional slice at a time.
A 3D "knife" (a hyperplane) cuts a 4D shape, and you see the cut. Move the knife and the cut changes; play it and the
fourth axis turns into time. Then turn the knife so that it contains the time axis, and a moving ball's whole history
appears at once as a tube. The last step shows why "now" itself depends on who is moving (special relativity).

Open `index.html` in a browser that supports WebGL 2. It is one file with no build step, no libraries and no network requests.

## The guided tour (中英)

1. **The Flatland analogy** — a plane cuts a sphere; a Flatlander sees a circle grow and shrink (the inset, bottom left).
2. **A hypersphere passes through our space** — a glome cut at `w = s` is a ball of radius `√(1 − s²)`.
3. **A tesseract: slices and shadow** — vertex-first, the slices go tetrahedron → octahedron → tetrahedron; next to it, its projection.
4. **Turn the knife: slice along time** — the knife rotates from "one instant" (0°) to "contains the time axis" (90°).
5. **A worldline becomes a tube** — a moving ball is a slanted tube, a pulsing ball a string of beads, an orbiting ball a helix.
6. **Relativity: whose "now"?** — a 1+1 spacetime diagram; an observer's line of simultaneity tilts with their speed.

## The maths, in plain words

Coordinates are `(x, y, z, w)`. For the "spacetime" objects `w` is time `t`, in units where the speed of light is 1.

- **The knife** is an origin `O` plus three perpendicular 4D directions `E₁, E₂, E₃`. A point `u = (u₁, u₂, u₃)` of the
  slice is the 4D point `O + u₁E₁ + u₂E₂ + u₃E₃`. Its fourth direction, the normal `N`, says which way the knife faces;
  the slider "knife position" moves `O = s·N`.
- **Slicing along time (mode A).** `N` is the `w` axis, so the slice is "everything at `w = s`". If `w` is time, each slice
  is one instant and playing `s` forwards is an ordinary animation. This is Hinton's and Abbott's picture: a higher thing
  is seen as a sequence of lower-dimensional sections.
- **Slicing "vertically" (mode B).** The knife angle θ rotates the frame in the `y–w` plane: `E₂ = (0, cos θ, 0, sin θ)`,
  `N = (0, −sin θ, 0, cos θ)`. At 90° the knife is `y = const` and contains the time axis, so one slice holds a whole
  history: a ball's worldline appears as a tube, and "up" in the picture is time. In between, each slice is part space,
  part time. (This is a plain Euclidean rotation; it treats a second of time like a light-second of space.)
- **Whose "now" (mode C).** In special relativity an observer moving at `v` along `x` calls "simultaneous" the events
  with equal `t′ = γ(t − v x)`, `γ = 1/√(1 − v²)`. In the station's diagram those are tilted lines `t = v x + t′/γ`; the
  tilt never reaches the 45° light cone. The 3D view uses the same tilted knife (a Lorentz boost of the frame), measured
  in the observer's own coordinates, so a ball at rest in the station looks shorter along `x` to the traveller (length
  contraction falls out by itself). The two lamps flash together for the station; for the traveller the flash ahead
  comes first, by `γ v Δx`.
- **Shadow (projection).** Each point is written in the knife's frame `(u, d)`, where `d` is its distance from the knife,
  and drawn at `u · D/(D − d)` (perspective from a 4D eye at distance `D` along the normal, like a Schlegel diagram) or at
  `u` (a parallel shadow). The slice is exactly the part with `d = 0`, so it sits inside its own shadow; edges glow pink
  where they cross the knife, blue behind it, orange in front.

### How it is drawn

Every object is a 4D signed distance function. Restricted to the knife it is still a lower bound for the distance inside
the 3D slice, so the slice can be raymarched directly (divided by the frame's largest stretch when the knife is boosted,
and by a Lipschitz bound for the moving objects). Polytopes are written as intersections of half-spaces: the tesseract
`max|xᵢ| ≤ h`, the 16-cell `Σ|xᵢ| ≤ r`, the 24-cell `max|xᵢ| ≤ k` and `Σ|xᵢ| ≤ 2k`. The duocylinder is a disc × disc,
the 4D torus `|(|xy| − R, |zw| − R)| ≤ r`. Polytope slices are coloured by the cell they cut; spacetime slices by time.
The glome's shadow uses Hopf fibres (linked great circles). Lines are instanced quads; the inset is the same idea in 3D.

## Controls

| | Mouse / keyboard | Touch |
|---|---|---|
| Orbit the camera | drag | one finger |
| Zoom | wheel | pinch |
| Play / pause the knife | `Space` or ▶ | ▶ |
| Tour steps | `←` `→` or the dots | the dots / Next |
| Reset the camera | `R` or double-click | Reset camera |
| Change the observer's speed and "now" | drag sideways / up-down on the spacetime diagram | same |

Views: **Slice**, **Shadow**, **Both** side by side, and **Spacetime** (slice + 1+1 diagram).

## Notes

- The animation loop only runs while something moves (play, spin, a tour transition); a still picture costs nothing.
  It stops when the tab is hidden and lowers its resolution if frames get slow.
- `prefers-reduced-motion`: the tour jumps instead of animating and does not autoplay; play still works when pressed, at half speed.
- Every speed stays below light speed (the moving balls go 0.45 c, the orbiting one about 0.9 c), so the light-cone picture stays honest.
- Language: `?lang=zh` or `?lang=en`; otherwise the site's language when opened in its project viewer, else the browser's language.

## Sources

- Edwin A. Abbott, *Flatland: A Romance of Many Dimensions* (1884) — the sphere visiting a 2D world.
- Charles Howard Hinton, *A New Era of Thought* (1888) and *The Fourth Dimension* (1904) — the tesseract and learning 4D through sequences of 3D sections.
- Thomas F. Banchoff, *Beyond the Third Dimension* (Scientific American Library, 1990) — slices, shadows and the hypercube; Hopf-fibre pictures of the 3-sphere.
- H. S. M. Coxeter, *Regular Polytopes* (3rd ed., 1973) — the 16-cell and 24-cell.
- Hermann Minkowski, "Raum und Zeit" (1908) — spacetime and worldlines.
- Albert Einstein, *Relativity: The Special and the General Theory* (1916), ch. 8–9 — the train, the embankment and the two lightning strikes.
- Edwin F. Taylor and John A. Wheeler, *Spacetime Physics* (2nd ed., 1992) — spacetime diagrams and the relativity of simultaneity.
- Brian Greene, *The Fabric of the Cosmos* (2004), ch. 5 — the "spacetime loaf" sliced at an angle by a moving observer.
- Inigo Quilez's articles on distance functions — the raymarching technique.

Which video inspired the request is not known; the "slicing time vertically" idea here is read in the two standard
ways above (a knife that contains the time axis, and an observer's tilted "now").

## Credits

Code, shapes, colours and text are original, made for this site. No third-party code or assets.
