/**
 * Portfolio optimization, long-only, fully invested.
 * Formula reference: skfolio (https://github.com/skfolio/skfolio)
 *   - MeanRisk(objective=MINIMIZE_RISK / MAXIMIZE_RATIO, risk_measure=VARIANCE): mean-variance
 *     efficient frontier and maximum Sharpe ratio portfolio.
 *   - RiskBudgeting(risk_measure=VARIANCE) with equal budgets: risk parity, where every asset's risk
 *     contribution RC_i = w_i (Sigma w)_i / sqrt(w' Sigma w) is equal.
 *   - EmpiricalPrior: expected returns = sample mean, covariance = sample covariance, annualized x252.
 * skfolio solves these as convex programs (CVXPY). Without a solver in the browser, v1 uses projected
 * gradient descent on the simplex (frontier, max Sharpe) and the Spinu (2013) fixed-point iteration
 * for risk parity. Results match a solver to a few basis points for small universes.
 */

export type Vec = number[];
export type Mat = number[][];

export interface Moments {
  mu: Vec;
  cov: Mat;
}

export function dot(a: Vec, b: Vec): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function matVec(m: Mat, v: Vec): Vec {
  return m.map((row) => dot(row, v));
}

export function portfolioReturn(w: Vec, mu: Vec): number {
  return dot(w, mu);
}

export function portfolioVol(w: Vec, cov: Mat): number {
  return Math.sqrt(Math.max(0, dot(w, matVec(cov, w))));
}

/** Annualized sample mean and covariance of simple daily returns (skfolio EmpiricalPrior). */
export function estimateMoments(returns: Mat, periods = 252): Moments {
  const n = returns.length;
  const k = returns[0]?.length ?? 0;
  const mu = Array.from({ length: k }, (_, j) => (returns.reduce((a, r) => a + r[j], 0) / n) * periods);
  const means = mu.map((m) => m / periods);
  const cov: Mat = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < k; i++) {
    for (let j = i; j < k; j++) {
      let s = 0;
      for (const r of returns) s += (r[i] - means[i]) * (r[j] - means[j]);
      const v = (s / (n - 1)) * periods;
      cov[i][j] = v;
      cov[j][i] = v;
    }
  }
  return { mu, cov };
}

/** Euclidean projection onto the probability simplex (Duchi et al. 2008). */
export function projectSimplex(v: Vec): Vec {
  const u = [...v].sort((a, b) => b - a);
  let css = 0;
  let theta = 0;
  for (let i = 0; i < u.length; i++) {
    css += u[i];
    const t = (css - 1) / (i + 1);
    if (u[i] - t > 0) theta = t;
  }
  return v.map((x) => Math.max(0, x - theta));
}

/** min  w'Σw - λ·μ'w  on the simplex. λ = 0 gives the minimum-variance portfolio. */
function meanVariance(m: Moments, lambda: number, iters = 3000): Vec {
  const k = m.mu.length;
  let w = new Array<number>(k).fill(1 / k);
  const trace = m.cov.reduce((a, row, i) => a + row[i], 0);
  const step = 0.5 / Math.max(trace, 1e-6);
  for (let it = 0; it < iters; it++) {
    const g = matVec(m.cov, w).map((x, i) => 2 * x - lambda * m.mu[i]);
    w = projectSimplex(w.map((x, i) => x - step * g[i]));
  }
  return w;
}

export interface FrontierPoint {
  weights: Vec;
  ret: number;
  vol: number;
  sharpe: number;
}

export function frontier(m: Moments, rf: number, points = 30): FrontierPoint[] {
  const out: FrontierPoint[] = [];
  const maxLambda = 20;
  for (let i = 0; i < points; i++) {
    const lambda = (maxLambda * i * i) / ((points - 1) * (points - 1));
    const w = meanVariance(m, lambda, 1500);
    const ret = portfolioReturn(w, m.mu);
    const vol = portfolioVol(w, m.cov);
    out.push({ weights: w, ret, vol, sharpe: vol > 0 ? (ret - rf) / vol : 0 });
  }
  return out.sort((a, b) => a.vol - b.vol);
}

/** Maximum Sharpe ratio (skfolio MeanRisk MAXIMIZE_RATIO): best Sharpe along a dense frontier, then refined. */
export function maxSharpe(m: Moments, rf: number): FrontierPoint {
  const pts = frontier(m, rf, 60);
  let best = pts.reduce((a, b) => (b.sharpe > a.sharpe ? b : a));
  let w = best.weights;
  for (let it = 0; it < 2000; it++) {
    const sv = matVec(m.cov, w);
    const vol = Math.sqrt(Math.max(1e-12, dot(w, sv)));
    const ex = dot(w, m.mu) - rf;
    const g = m.mu.map((mu, i) => mu / vol - (ex * sv[i]) / (vol * vol * vol));
    const nw = projectSimplex(w.map((x, i) => x + 0.002 * g[i]));
    const ret = portfolioReturn(nw, m.mu);
    const nvol = portfolioVol(nw, m.cov);
    const s = nvol > 0 ? (ret - rf) / nvol : -Infinity;
    if (s >= best.sharpe) {
      w = nw;
      best = { weights: nw, ret, vol: nvol, sharpe: s };
    } else break;
  }
  return best;
}

/** Equal risk contribution (skfolio RiskBudgeting, variance, equal budgets). */
export function riskParity(cov: Mat, iters = 500): Vec {
  const k = cov.length;
  let w = cov.map((row, i) => 1 / Math.sqrt(Math.max(row[i], 1e-12)));
  const s0 = w.reduce((a, b) => a + b, 0);
  w = w.map((x) => x / s0);
  for (let it = 0; it < iters; it++) {
    const sv = matVec(cov, w);
    const vol = Math.sqrt(Math.max(1e-12, dot(w, sv)));
    const next = w.map((x, i) => {
      const mrc = sv[i] / vol;
      return mrc > 0 ? (vol / k) / mrc : x;
    });
    const s = next.reduce((a, b) => a + b, 0);
    const nw = next.map((x, i) => 0.5 * w[i] + (0.5 * x) / s);
    const diff = nw.reduce((a, x, i) => a + Math.abs(x - w[i]), 0);
    w = nw;
    if (diff < 1e-10) break;
  }
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / s);
}

export function riskContributions(w: Vec, cov: Mat): Vec {
  const sv = matVec(cov, w);
  const v = dot(w, sv);
  return w.map((x, i) => (v > 0 ? (x * sv[i]) / v : 0));
}
