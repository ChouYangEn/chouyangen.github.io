// Balance Bot: the maths, kept apart from the page so `node --test` can check it.
// Model: a cart-pole. The wheel base is the cart (mass M, with the wheels' spin inertia folded in), the body is a uniform rod
// of length L and mass m pivoting on the axle. State s = [x, ẋ, θ, θ̇]; θ = 0 is upright, θ > 0 leans toward +x.
// Input u = horizontal force the wheels push the base with (motor torque τ = u·r). Plain functions, no DOM.

export const G = 9.81;

/** Default parameters (SI units). */
export const defaults = Object.freeze({ M: 0.5, m: 0.6, L: 0.5, b: 0.1, r: 0.08, uMax: 12 });

/** Derived constants: COM distance l, inertia about the COM I, and the mass-matrix determinant at θ = 0. */
export function consts(p) {
  const l = p.L / 2, I = p.m * p.L * p.L / 12;
  const a = p.M + p.m, d = I + p.m * l * l, c = p.m * l;
  return { l, I, a, c, d, det: a * d - c * c };
}

/**
 * Nonlinear equations of motion (Lagrange):
 *   (M+m)ẍ + bẋ + ml cosθ θ̈ − ml sinθ θ̇² = u + Qx
 *   ml cosθ ẍ + (I+ml²)θ̈ − mgl sinθ = Qθ
 * Qx, Qθ: generalised forces from a push (a horizontal force F at height h along the body gives Qx = F, Qθ = F·h·cosθ).
 * Writes [ẋ, ẍ, θ̇, θ̈] into out.
 */
export function deriv(s, u, p, k, Qx, Qth, out) {
  const th = s[2], w = s[3], sn = Math.sin(th), cs = Math.cos(th);
  const c = k.c * cs;
  const r1 = u + Qx - p.b * s[1] + k.c * sn * w * w;
  const r2 = Qth + k.c * G * sn;
  const det = k.a * k.d - c * c;
  out[0] = s[1];
  out[1] = (k.d * r1 - c * r2) / det;
  out[2] = w;
  out[3] = (k.a * r2 - c * r1) / det;
  return out;
}

const k1 = new Float64Array(4), k2 = new Float64Array(4), k3 = new Float64Array(4), k4 = new Float64Array(4), tmp = new Float64Array(4);
/** One classic RK4 step of length h with the input held constant (zero-order hold). Mutates s. */
export function rk4(s, u, p, k, Qx, Qth, h) {
  deriv(s, u, p, k, Qx, Qth, k1);
  for (let i = 0; i < 4; i++) tmp[i] = s[i] + h / 2 * k1[i];
  deriv(tmp, u, p, k, Qx, Qth, k2);
  for (let i = 0; i < 4; i++) tmp[i] = s[i] + h / 2 * k2[i];
  deriv(tmp, u, p, k, Qx, Qth, k3);
  for (let i = 0; i < 4; i++) tmp[i] = s[i] + h * k3[i];
  deriv(tmp, u, p, k, Qx, Qth, k4);
  for (let i = 0; i < 4; i++) s[i] += h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  return s;
}

/** Linearised about upright (sinθ ≈ θ, cosθ ≈ 1, θ̇² ≈ 0): ṡ = A s + B u. Matrices are arrays of rows. */
export function linearize(p) {
  const k = consts(p), D = k.det;
  const A = [
    [0, 1, 0, 0],
    [0, -k.d * p.b / D, -k.c * k.c * G / D, 0],
    [0, 0, 0, 1],
    [0, k.c * p.b / D, k.a * k.c * G / D, 0],
  ];
  const B = [[0], [k.d / D], [0], [-k.c / D]];
  return { A, B };
}

// ---- small dense matrix helpers (arrays of rows) ----
export const zeros = (r, c) => Array.from({ length: r }, () => new Array(c).fill(0));
export const eye = n => zeros(n, n).map((row, i) => (row[i] = 1, row));
export const T = A => A[0].map((_, j) => A.map(row => row[j]));
export function mul(A, B) {
  const n = A.length, m = B[0].length, q = B.length, C = zeros(n, m);
  for (let i = 0; i < n; i++) for (let k = 0; k < q; k++) { const a = A[i][k]; if (a) for (let j = 0; j < m; j++) C[i][j] += a * B[k][j]; }
  return C;
}
export const add = (A, B, s = 1) => A.map((row, i) => row.map((v, j) => v + s * B[i][j]));
export const scale = (A, s) => A.map(row => row.map(v => v * s));
/** Inverse by Gauss-Jordan with partial pivoting. */
export function inv(A) {
  const n = A.length, M = A.map((row, i) => [...row, ...eye(n)[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    if (Math.abs(d) < 1e-300) throw new Error('singular');
    for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]; }
  }
  return M.map(row => row.slice(n));
}

/** Zero-order-hold discretisation: Ad = e^{A h}, Bd = ∫₀ʰ e^{A s} ds · B, by a Taylor series (h is small here). */
export function c2d(A, B, h, terms = 14) {
  const n = A.length;
  let term = eye(n), Ad = eye(n), S = scale(eye(n), h);   // S = Σ A^k h^{k+1}/(k+1)!
  for (let k = 1; k <= terms; k++) {
    term = scale(mul(term, A), h / k);         // A^k h^k / k!
    Ad = add(Ad, term);
    S = add(S, scale(term, h / (k + 1)));
  }
  return { Ad, Bd: mul(S, B) };
}

/**
 * Discrete LQR by iterating the discrete Riccati equation
 *   P ← Q + AᵀPA − AᵀPB (R + BᵀPB)⁻¹ BᵀPA   until it stops changing,
 * then K = (R + BᵀPB)⁻¹ BᵀPA. Pass P0 to warm-start from the last answer. Returns { K (1×n row), P, iters, ok }.
 */
export function dlqr(Ad, Bd, Q, R, P0 = null, maxIter = 20000, tol = 1e-10) {
  let P = P0 ?? Q.map(r => [...r]);
  const At = T(Ad), Bt = T(Bd);
  let iters = 0, ok = false;
  for (; iters < maxIter; iters++) {
    const PA = mul(P, Ad), PB = mul(P, Bd);
    const S = add(R, mul(Bt, PB)), BtPA = mul(Bt, PA);
    const next = add(add(Q, mul(At, PA)), mul(mul(At, PB), mul(inv(S), BtPA)), -1);
    let diff = 0, size = 0;
    for (let i = 0; i < P.length; i++) for (let j = 0; j < P.length; j++) { diff = Math.max(diff, Math.abs(next[i][j] - P[i][j])); size = Math.max(size, Math.abs(next[i][j])); }
    P = next;
    if (!Number.isFinite(diff)) break;
    if (diff <= tol * Math.max(1, size)) { ok = true; break; }
  }
  const K = mul(inv(add(R, mul(Bt, mul(P, Bd)))), mul(Bt, mul(P, Ad)));
  return { K: K[0], P, iters, ok };
}

/**
 * LQR for the robot at sample time h: continuous weights J = ∫ (sᵀQs + Ru²) dt become Q·h and R·h per step,
 * which makes the discrete gain match the continuous one as h → 0. q = [qx, qv, qθ, qω] (diagonal Q).
 */
export function lqr(p, q, R, h = 0.005, P0 = null) {
  const { A, B } = linearize(p);
  const { Ad, Bd } = c2d(A, B, h);
  const Q = zeros(4, 4).map((row, i) => (row[i] = q[i] * h, row));
  const res = dlqr(Ad, Bd, Q, [[R * h]], P0);
  return { ...res, A, B, Ad, Bd };   // with Q·h and R·h, P itself approximates the continuous Riccati solution
}

/** Closed loop with u = −K s: A − B K. */
export const closed = (A, B, K) => add(A, mul(B, [K]), -1);

/** Characteristic polynomial coefficients [1, c1, …, cn] of A (Faddeev–LeVerrier). */
export function charpoly(A) {
  const n = A.length, c = [1];
  let Mk = zeros(n, n);
  for (let k = 1; k <= n; k++) {
    Mk = add(mul(A, Mk), scale(eye(n), c[k - 1]));
    const AM = mul(A, Mk);
    let tr = 0; for (let i = 0; i < n; i++) tr += AM[i][i];
    c.push(-tr / k);
  }
  return c;
}

/** All roots of a monic polynomial (Durand–Kerner). Returns [{ re, im }] sorted by real part, largest first. */
export function roots(coef) {
  const n = coef.length - 1;
  if (n < 1) return [];
  const scaleR = 1 + Math.max(...coef.slice(1).map(Math.abs));
  let zr = [], zi = [];
  for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n + 0.4; zr.push(scaleR * Math.cos(a)); zi.push(scaleR * Math.sin(a)); }
  for (let it = 0; it < 800; it++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      // p(z) by Horner
      let pr = 1, pi = 0;
      for (let k = 1; k <= n; k++) { const r = pr * zr[i] - pi * zi[i] + coef[k], m = pr * zi[i] + pi * zr[i]; pr = r; pi = m; }
      let dr = 1, di = 0;
      for (let j = 0; j < n; j++) if (j !== i) { const a = zr[i] - zr[j], b = zi[i] - zi[j]; const r = dr * a - di * b, m = dr * b + di * a; dr = r; di = m; }
      const den = dr * dr + di * di || 1e-300;
      const qr = (pr * dr + pi * di) / den, qi = (pi * dr - pr * di) / den;
      zr[i] -= qr; zi[i] -= qi;
      moved = Math.max(moved, Math.hypot(qr, qi));
    }
    if (moved < 1e-13 * scaleR) break;
  }
  return zr.map((re, i) => ({ re, im: Math.abs(zi[i]) < 1e-9 * scaleR ? 0 : zi[i] })).sort((a, b) => b.re - a.re || b.im - a.im);
}
export const eig = A => roots(charpoly(A));

/** Controllability matrix [B, AB, A²B, …] and its rank (by Gaussian elimination with a relative tolerance). */
export function ctrb(A, B) {
  const n = A.length, cols = [];
  let v = B;
  for (let i = 0; i < n; i++) { cols.push(v.map(r => r[0])); v = mul(A, v); }
  const C = T(cols);
  return { C, rank: rank(C) };
}
export function rank(M, tol = 1e-9) {
  const A = M.map(r => [...r]), n = A.length, m = A[0].length;
  const big = Math.max(...A.flat().map(Math.abs)) || 1;
  let rk = 0;
  for (let c = 0; c < m && rk < n; c++) {
    let piv = rk;
    for (let r = rk + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) <= tol * big) continue;
    [A[rk], A[piv]] = [A[piv], A[rk]];
    for (let r = rk + 1; r < n; r++) { const f = A[r][c] / A[rk][c]; for (let j = c; j < m; j++) A[r][j] -= f * A[rk][j]; }
    rk++;
  }
  return rk;
}

/**
 * PID on θ (derivative on the measured θ̇), optionally inside an outer position loop that asks for a lean:
 *   θref = px·(xref − x) − dx·ẋ          (outer loop; px = dx = 0 turns it off)
 *   u    = Kp(θ − θref) + Ki ∫(θ − θref) dt + Kd θ̇
 * Leaning toward the target makes the wheels chase the lean, so the robot drives there.
 * Returns the closed-loop matrix for [x, ẋ, θ, θ̇, z], z = ∫(θ − θref), taken with xref = 0 (4×4 without z when Ki = 0).
 */
export function pidClosed(A, B, g) {
  const { ki, px = 0, dx = 0 } = g;
  // u = −F·[x, ẋ, θ, θ̇, z]
  const F = pidGain(g);
  if (!ki) return closed(A, B, F.slice(0, 4));   // no integral: z does not feed back, so leave it out (it would only add a fake eigenvalue at 0)
  const M = zeros(5, 5);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) M[i][j] = A[i][j] - B[i][0] * F[j];
    M[i][4] = -B[i][0] * F[4];
  }
  M[4] = [px, dx, 1, 0, 0];   // ż = θ − θref = θ + px·x + dx·ẋ
  return M;
}

/** The PID law written as state feedback u = −F·[x, ẋ, θ, θ̇, z], to compare with an LQR gain. */
export const pidGain = ({ kp, ki, kd, px = 0, dx = 0 }) => [-kp * px, -kp * dx, -kp, -kd, -ki];

/** Stability label for a set of eigenvalues: 'stable' (all Re < −eps), 'marginal' (largest within eps of 0) or 'unstable'. */
export function stability(ev, eps = 1e-5) {
  const top = Math.max(...ev.map(e => e.re));
  return top < -eps ? 'stable' : top <= eps ? 'marginal' : 'unstable';
}
