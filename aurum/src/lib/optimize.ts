// Portfolio optimization, ported to TypeScript from the models in skfolio
// (https://skfolio.org, BSD-3-Clause; Delatte & Nicolini). No Python service.
//
//   meanVariance / efficientFrontier  ~ skfolio.optimization.MeanRisk(risk_measure=VARIANCE,
//                                        objective_function=MINIMIZE_RISK, efficient_frontier_size=n)
//   maxSharpe                         ~ MeanRisk(objective_function=MAXIMIZE_RATIO)
//   riskParity                        ~ skfolio.optimization.RiskBudgeting(risk_measure=VARIANCE)
//
// skfolio solves these as convex programs with CVXPY. Here they are solved with projected
// gradient steps on the long-only, fully invested simplex (min weight 0, sum 1) and, for risk
// parity, the cyclical coordinate descent of Griveau-Billion, Richard & Roncalli (2013).
// Estimates use plain sample mean and covariance of daily returns, annualized by 252.

export type Matrix = number[][];

export interface Estimates {
  mu: number[]; // annualized expected returns
  cov: Matrix; // annualized covariance
}

export function returnsFromPrices(prices: number[][]): number[][] {
  // prices[t][i] -> simple returns[t-1][i]
  const out: number[][] = [];
  for (let t = 1; t < prices.length; t++) out.push(prices[t]!.map((p, i) => p / prices[t - 1]![i]! - 1));
  return out;
}

export function estimate(returns: number[][], periods = 252): Estimates {
  const n = returns[0]?.length ?? 0;
  const T = returns.length;
  const mean = new Array(n).fill(0);
  for (const r of returns) r.forEach((x, i) => (mean[i] += x / T));
  const cov: Matrix = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const r of returns) {
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) cov[i]![j]! += ((r[i]! - mean[i]) * (r[j]! - mean[j])) / (T - 1);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) cov[i]![j] = cov[j]![i]!;
  return { mu: mean.map((m) => m * periods), cov: cov.map((row) => row.map((x) => x * periods)) };
}

function matVec(A: Matrix, w: number[]): number[] {
  return A.map((row) => row.reduce((s, a, j) => s + a * w[j]!, 0));
}

function dot(a: number[], b: number[]): number {
  return a.reduce((s, x, i) => s + x * b[i]!, 0);
}

export function portfolioStats(w: number[], e: Estimates, rf = 0) {
  const ret = dot(w, e.mu);
  const vol = Math.sqrt(Math.max(0, dot(w, matVec(e.cov, w))));
  return { ret, vol, sharpe: vol > 0 ? (ret - rf) / vol : 0 };
}

/** Euclidean projection onto {w >= 0, sum w = 1} (Duchi et al. 2008). */
export function projectSimplex(v: number[]): number[] {
  const u = [...v].sort((a, b) => b - a);
  let css = 0;
  let theta = 0;
  for (let i = 0; i < u.length; i++) {
    css += u[i]!;
    const t = (css - 1) / (i + 1);
    if (u[i]! - t > 0) theta = t;
  }
  return v.map((x) => Math.max(0, x - theta));
}

function lipschitz(cov: Matrix): number {
  // power iteration for the largest eigenvalue of cov
  let v = cov.map(() => 1);
  let lambda = 1;
  for (let k = 0; k < 50; k++) {
    const w = matVec(cov, v);
    lambda = Math.sqrt(dot(w, w)) || 1;
    v = w.map((x) => x / lambda);
  }
  return 2 * lambda;
}

/** min w'Σw - γ μ'w on the simplex. γ = 0 is the minimum-variance portfolio. */
export function meanVariance(e: Estimates, gamma: number, iters = 3000): number[] {
  const n = e.mu.length;
  let w = new Array(n).fill(1 / n);
  const step = 1 / lipschitz(e.cov);
  for (let k = 0; k < iters; k++) {
    const g = matVec(e.cov, w).map((x, i) => 2 * x - gamma * e.mu[i]!);
    const next = projectSimplex(w.map((x, i) => x - step * g[i]!));
    const diff = next.reduce((s, x, i) => s + Math.abs(x - w[i]!), 0);
    w = next;
    if (diff < 1e-10) break;
  }
  return w;
}

export interface FrontierPoint {
  weights: number[];
  ret: number;
  vol: number;
  sharpe: number;
}

export function efficientFrontier(e: Estimates, size = 30, rf = 0): FrontierPoint[] {
  const muSpread = Math.max(...e.mu.map(Math.abs), 1e-6);
  const varScale = Math.max(...e.cov.map((r, i) => r[i]!), 1e-8);
  const gammas = Array.from({ length: size }, (_, k) => (k === 0 ? 0 : (varScale / muSpread) * 0.02 * Math.pow(1.35, k)));
  const pts = gammas.map((g) => {
    const w = meanVariance(e, g);
    return { weights: w, ...portfolioStats(w, e, rf) };
  });
  // keep the efficient (non-dominated) part, sorted by risk
  pts.sort((a, b) => a.vol - b.vol);
  const out: FrontierPoint[] = [];
  let best = -Infinity;
  for (const p of pts) {
    if (p.ret > best + 1e-9) {
      out.push(p);
      best = p.ret;
    }
  }
  return out;
}

/** Maximum Sharpe ratio: best point of a dense frontier, then refined by projected gradient ascent. */
export function maxSharpe(e: Estimates, rf = 0): FrontierPoint {
  const frontier = efficientFrontier(e, 40, rf);
  let w = [...frontier.reduce((a, b) => (b.sharpe > a.sharpe ? b : a)).weights];
  let s = portfolioStats(w, e, rf).sharpe;
  let step = 0.05;
  for (let k = 0; k < 2000 && step > 1e-6; k++) {
    const sigmaW = matVec(e.cov, w);
    const vol = Math.sqrt(dot(w, sigmaW));
    const ret = dot(w, e.mu) - rf;
    if (vol <= 0) break;
    const g = e.mu.map((m, i) => m / vol - (ret * sigmaW[i]!) / vol ** 3);
    const cand = projectSimplex(w.map((x, i) => x + step * g[i]!));
    const cs = portfolioStats(cand, e, rf).sharpe;
    if (cs > s + 1e-12) {
      w = cand;
      s = cs;
      step *= 1.2;
    } else step *= 0.5;
  }
  return { weights: w, ...portfolioStats(w, e, rf) };
}

/** Equal risk contribution (risk parity) by cyclical coordinate descent. */
export function riskParity(e: Estimates, budgets?: number[], iters = 500): number[] {
  const n = e.mu.length;
  const b = budgets ?? new Array(n).fill(1 / n);
  const S = e.cov;
  const w: number[] = new Array<number>(n).fill(1 / n).map((x, i) => x / Math.sqrt(S[i]![i]! || 1));
  for (let k = 0; k < iters; k++) {
    let maxChange = 0;
    for (let i = 0; i < n; i++) {
      const sii = S[i]![i]!;
      let cross = 0;
      for (let j = 0; j < n; j++) if (j !== i) cross += S[i]![j]! * w[j]!;
      const vol = Math.sqrt(Math.max(1e-16, dot(w, matVec(S, w))));
      const wi = (-cross + Math.sqrt(cross * cross + 4 * sii * b[i]! * vol)) / (2 * sii);
      maxChange = Math.max(maxChange, Math.abs(wi - w[i]!));
      w[i] = wi;
    }
    if (maxChange < 1e-12) break;
  }
  const sum = w.reduce((s, x) => s + x, 0);
  return w.map((x) => x / sum);
}

/** Each asset's share of portfolio variance. */
export function riskContributions(w: number[], e: Estimates): number[] {
  const sw = matVec(e.cov, w);
  const total = dot(w, sw);
  return w.map((x, i) => (total > 0 ? (x * sw[i]!) / total : 0));
}
