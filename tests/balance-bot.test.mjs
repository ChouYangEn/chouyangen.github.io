import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, consts, linearize, lqr, closed, eig, charpoly, roots, ctrb, pidClosed, stability, c2d, rk4 } from '../playground/balance-bot/model.js';

const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} vs ${b}`);

test('upright is unstable: one real eigenvalue in the right half-plane', () => {
  const { A } = linearize(defaults);
  const ev = eig(A);
  assert.equal(ev.filter(e => e.re > 1e-6).length, 1);
  assert.equal(stability(ev), 'unstable');
  // without friction the fast pair is ±sqrt((M+m)mgl/p)
  const k = consts(defaults), { A: A0 } = linearize({ ...defaults, b: 0 });
  close(eig(A0)[0].re, Math.sqrt(k.a * k.c * 9.81 / k.det), 1e-8);
});

test('eigenvalue solver handles complex pairs', () => {
  const r = roots([1, 2, 5]);   // s² + 2s + 5 → −1 ± 2i
  close(r[0].re, -1); close(Math.abs(r[0].im), 2);
  close(charpoly([[0, 1], [-5, -2]])[2], 5);
});

test('the system is controllable from the one motor input', () => {
  const { A, B } = linearize(defaults);
  assert.equal(ctrb(A, B).rank, 4);
});

test('LQR gain makes A − BK Hurwitz for default and extreme parameters', () => {
  for (const p of [defaults, { ...defaults, m: 2, L: 0.2 }, { ...defaults, m: 0.2, L: 1.2 }]) {
    const res = lqr(p, [10, 1, 100, 1], 0.1);
    assert.ok(res.ok, 'Riccati iteration converged');
    const { A, B } = linearize(p);
    assert.equal(stability(eig(closed(A, B, res.K))), 'stable');
  }
});

test('the discrete Riccati solution satisfies the continuous Riccati equation as Δt → 0', () => {
  const p = defaults, R = 0.1, q = [10, 1, 100, 1];
  const { A, B, P: Pc, ok } = lqr(p, q, R, 0.001);
  assert.ok(ok);
  // residual of AᵀP + PA − PBR⁻¹BᵀP + Q, relative to the size of P
  let worst = 0, size = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let v = (i === j ? q[i] : 0);
    for (let k = 0; k < 4; k++) v += A[k][i] * Pc[k][j] + Pc[i][k] * A[k][j];
    let pb_i = 0, pb_j = 0; for (let k = 0; k < 4; k++) { pb_i += Pc[i][k] * B[k][0]; pb_j += Pc[j][k] * B[k][0]; }
    v -= pb_i * pb_j / R;
    worst = Math.max(worst, Math.abs(v)); size = Math.max(size, Math.abs(Pc[i][j]));
  }
  assert.ok(worst < 0.02 * size, `residual ${worst} vs |P| ${size}`);
});

test('zero-order hold of a double integrator is exact', () => {
  const { Ad, Bd } = c2d([[0, 1], [0, 0]], [[0], [1]], 0.1);
  close(Ad[0][1], 0.1); close(Bd[0][0], 0.005); close(Bd[1][0], 0.1);
});

test('default cascade PID is stable; angle-only PID lets the position drift', () => {
  const { A, B } = linearize(defaults);
  assert.equal(stability(eig(pidClosed(A, B, { kp: 50, ki: 0, kd: 8, px: 0.15, dx: 0.2 }))), 'stable');
  assert.notEqual(stability(eig(pidClosed(A, B, { kp: 50, ki: 0, kd: 8 }))), 'stable');
  assert.equal(stability(eig(pidClosed(A, B, { kp: 5, ki: 0, kd: 8, px: 0.15, dx: 0.2 }))), 'unstable', 'Kp too weak to beat gravity');
});

test('nonlinear model: LQR catches a 10° tilt and returns to the target', () => {
  const p = defaults, k = consts(p), { K } = lqr(p, [10, 1, 100, 1], 0.1);
  const s = new Float64Array([0, 0, 10 * Math.PI / 180, 0]);
  let u = 0;
  for (let i = 0; i < 8000; i++) {
    if (i % 5 === 0) u = Math.max(-p.uMax, Math.min(p.uMax, -(K[0] * (s[0] - 0.5) + K[1] * s[1] + K[2] * s[2] + K[3] * s[3])));
    rk4(s, u, p, k, 0, 0, 0.001);
  }
  assert.ok(Math.abs(s[0] - 0.5) < 0.01 && Math.abs(s[2]) < 1e-3, [...s].join(', '));
  // with no input it falls
  const f = new Float64Array([0, 0, 0.01, 0]);
  for (let i = 0; i < 1000; i++) rk4(f, 0, p, k, 0, 0, 0.001);
  assert.ok(Math.abs(f[2]) > 0.5);
});
