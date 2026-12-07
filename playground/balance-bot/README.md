# Balance Bot · 平衡小機器人

Made: 2026-12-07

Learning notes, not expertise: I studied mechanical engineering and was curious why a two-wheeled robot can balance at all,
so I worked the control maths out from scratch and built a small simulation to play with it.

A cute two-wheeled robot, seen from the side, keeps itself upright. You can push it, send it to another spot, switch the
controller off and watch it fall, and compare a PID controller with an LQR controller. Below the simulation is a
step-by-step derivation (Traditional Chinese and English) whose boxed numbers update live with the parameters.

Open `index.html` through a web server (the page loads `model.js` as an ES module, which browsers block on `file://`),
for example `node tools/serve.mjs 0` from the site root. No build step, no libraries, no external requests.

## Controls

| | Mouse / keyboard | Touch |
|---|---|---|
| Push the robot | drag the body sideways, or click it (it is shoved away from where you click); `Z` / `X` | drag or tap the body; the **← Push** / **Push →** buttons |
| Move the target | click the ground; `←` `→` (0.5 m steps); the ◀ ▶ buttons | tap the ground; ◀ ▶ |
| Controller on / off | `C` or the orange button | the orange button |
| Stand it back up | `R` or **Stand up** (also switches the controller back on) | **Stand up** |
| Pause | `P` or **Pause** | **Pause** |

Sliders: body mass and length, motor force limit, tilt-sensor noise and control delay; for PID `Kp`, `Ki`, `Kd` and the
optional outer position loop (`kx`, `kv`); for LQR the diagonal of `Q` and `R` (log scale). The gain is shown live, and a
small complex-plane plot shows the closed-loop eigenvalues of the linear model (green stable, amber marginal, red unstable,
grey circles the uncontrolled system).

## How it works

- **Model** (`model.js`): a cart-pole. The wheels and base are the cart (mass `M`, wheel spin inertia folded in), the body is
  a uniform rod of length `L` and mass `m` pivoting on the axle, the motor is a horizontal force `u` with a saturation limit.
  Equations of motion from the Lagrangian, integrated with classic RK4 at 1 kHz.
- **Controller** runs at 200 Hz with zero-order hold, reading a delayed and noisy copy of the state (ring buffer).
  It gives up past 0.9 rad (about 50°) of tilt, like many real balancing robots cut their motors.
- **LQR**: the linearised model is discretised (`Ad = e^{AΔt}`, `Bd` by series, Δt = 5 ms), then the discrete Riccati
  equation is iterated until `P` stops changing (warm-started from the previous answer when a slider moves).
  With `Q·Δt` and `R·Δt` as the per-step weights this approaches the continuous LQR gain as Δt → 0; the unit test checks the
  continuous Riccati residual.
- **Eigenvalues**: characteristic polynomial by Faddeev–LeVerrier, roots by Durand–Kerner. Controllability by the rank of
  `[B AB A²B A³B]`.
- **PID** is written out as an equivalent state feedback `u = −F s` (plus an integral state when `Ki > 0`) so the same
  eigenvalue plot works for it.
- **Maths on the page** is native MathML (no KaTeX/MathJax). Matrix brackets are drawn with CSS because stretchy brackets
  need a math font with a MATH table, which many phones lack.
- The loop stops when the tab is hidden; canvases that are scrolled out of view are not redrawn.
  `prefers-reduced-motion` turns off the opening wobble, blinking, the antenna spring and camera easing.
  Language follows `?lang=zh|en`, then a saved choice, then the browser; theme follows `?theme=light|dark`, a saved choice
  or the system setting.

### Simplifications (also listed on the page)

The cart-pole leaves out the motor's reaction torque on the body that a real two-wheeler has, motor electrical dynamics,
wheel slip and sensor fusion. The eigenvalue plot ignores delay and saturation. Far targets are approached by clipping
the position error the controller sees to ±0.6 m.

## Tests

`node --test tests/balance-bot.test.mjs`: the open loop has one right-half-plane eigenvalue, the system is controllable,
LQR makes `A − BK` Hurwitz for default and extreme parameters, the Riccati iteration satisfies the continuous equation,
the default cascade PID is stable, and the nonlinear model with LQR catches a 10° tilt.

## References

- K. J. Åström, R. M. Murray, *Feedback Systems: An Introduction for Scientists and Engineers*, 2nd ed., Princeton University Press, 2021.
- K. Ogata, *Modern Control Engineering*, 5th ed., Prentice Hall, 2010 (inverted pendulum on a cart; pole placement; Riccati equation).
- G. F. Franklin, J. D. Powell, A. Emami-Naeini, *Feedback Control of Dynamic Systems*, 8th ed., Pearson, 2019.
- R. Tedrake, *Underactuated Robotics*, MIT course notes, ch. 3 "Acrobots, Cart-Poles, and Quadrotors".
- F. Grasser, A. D'Arrigo, S. Colombi, A. Rufer, "JOE: a mobile, inverted pendulum", *IEEE Trans. Industrial Electronics* 49(1), 2002.

## Credits

Code, drawings and text are original, written for this site. No third-party code or assets.
