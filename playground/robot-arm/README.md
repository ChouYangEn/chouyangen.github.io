# 機械手臂小筆記 · Robot Arm Notes

Made: 2026-12-07

A learning notebook, not an expert tool: I studied mechanical engineering and robotics is something I'm curious about and
still learning. A small planar arm (2 or 3 links) follows your mouse or finger through inverse kinematics, picks up blocks
and stacks them. Under the canvas the maths is derived step by step in Chinese and English: forward kinematics, the
Jacobian, singularities, the manipulability ellipse, analytic IK, the pseudo-inverse, the Jacobian transpose, damped
least squares and statics (τ = Jᵀ F). Some numbers in the notes follow the arm's current pose.

Open `index.html` in a browser. It is one file with no build step and no libraries.

## How to use it

| | Mouse | Touch | Keyboard (click the canvas first) |
|---|---|---|---|
| Move the hand | move the mouse | drag on empty space | arrow keys (`Shift` for bigger steps) |
| Grip / drop | press and hold, release to drop | put your finger on a block and drag | `Space` or `Enter` toggles |

- **Links**: 2 or 3. **IK method**: analytic (law of cosines; with 3 links the gripper is kept pointing down), Jacobian
  transpose, pseudo-inverse J⁺, or damped least squares with a λ slider.
- **Elbow** (analytic only): pick the θ₂ < 0 or θ₂ > 0 solution; the dashed grey arm always shows the other one for 2 links.
- **Show me a singularity** drives the target just outside the reach along the current direction. With J⁺ the requested
  joint speed jumps to thousands of °/s and the elbow twitches; with DLS it stays calm.
- Toggles: workspace (dots = reachable within joint limits, dashed circle = reach without limits), manipulability
  ellipse, Jacobian columns as arrows, joint limits.

## Notes

- Canvas 2D. The grid, the sampled workspace, the floor and the pedestal are drawn once into an offscreen canvas and
  redrawn only when the size, link count, limits or colour scheme change.
- Iterative IK is a velocity loop: ẋ = K(target − hand) with a speed cap, θ̇ from the chosen method, 4 sub-steps per
  frame, joint speeds scaled down to 286°/s, and hard clamps at the joint limits. The readout shows the speed the method
  *asked for* before that cap, so the pseudo-inverse blow-up is visible.
- The Jacobian is built from geometry: column j = ẑ × (p − pⱼ). Singular values come from the 2×2 matrix JJᵀ in closed form.
- Torques assume massless links and a block hanging at the hand: τ = Jᵀ (0, m g).
- The animation stops when the tab is hidden or when neither the canvas nor the notes are on screen. With
  `prefers-reduced-motion` the arm does not wander on its own before you touch it, the eyes don't blink, and blocks don't squash.
- Light and dark follow the system. Language: `?lang=zh|en`, then the parent page's language when embedded on this site,
  then the last choice (`localStorage` key `robotarm.lang`), then the browser language.
- `window.__arm` exposes read-only state for automated checks.

## References

- John J. Craig, *Introduction to Robotics: Mechanics and Control* — forward kinematics, the Jacobian, statics.
- Kevin M. Lynch and Frank C. Park, *Modern Robotics: Mechanics, Planning, and Control* — velocity kinematics,
  manipulability ellipsoids, statics via virtual work.
- Bruno Siciliano, Lorenzo Sciavicco, Luigi Villani and Giuseppe Oriolo, *Robotics: Modelling, Planning and Control* —
  kinematic singularities, inverse differential kinematics, damped least squares.
- Samuel R. Buss, *Introduction to Inverse Kinematics with Jacobian Transpose, Pseudoinverse and Damped Least Squares
  Methods* (lecture notes) — the step size α for the transpose method and the DLS formula used here.
- Tsuneo Yoshikawa, "Manipulability of Robotic Mechanisms", *The International Journal of Robotics Research* 4(2), 1985 —
  the manipulability measure w = √det(JJᵀ).

## Credits

Code, colours and drawings are original, made for this site. No third-party code, fonts or assets; nothing is fetched
at runtime. Maths is rendered with the browser's native MathML.
