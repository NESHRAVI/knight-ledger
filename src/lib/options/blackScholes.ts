/** Black-Scholes-Merton (no dividends) price and Greeks for European options. */

export type OptionType = "call" | "put";

export interface Greeks {
  delta: number;
  gamma: number;
  /** Per calendar day. */
  theta: number;
  /** Per 1 vol point (1%). */
  vega: number;
  /** Per 1% change in rates. */
  rho: number;
}

/** Standard normal CDF (Zelen & Severo 26.2.17 via erf, |error| < 1.5e-7). */
export function normCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + sign * y);
}

export function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function d1d2(S: number, K: number, T: number, r: number, sigma: number): [number, number] {
  const vt = sigma * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / vt;
  return [d1, d1 - vt];
}

export function intrinsic(type: OptionType, S: number, K: number): number {
  return type === "call" ? Math.max(0, S - K) : Math.max(0, K - S);
}

/** Price per share. T in years; at or past expiry returns intrinsic value. */
export function bsPrice(type: OptionType, S: number, K: number, T: number, r: number, sigma: number): number {
  if (T <= 0 || sigma <= 0) return intrinsic(type, S, K);
  const [d1, d2] = d1d2(S, K, T, r, sigma);
  const df = Math.exp(-r * T);
  return type === "call" ? S * normCdf(d1) - K * df * normCdf(d2) : K * df * normCdf(-d2) - S * normCdf(-d1);
}

export function bsGreeks(type: OptionType, S: number, K: number, T: number, r: number, sigma: number): Greeks {
  if (T <= 0 || sigma <= 0) {
    const itm = type === "call" ? S > K : S < K;
    return { delta: itm ? (type === "call" ? 1 : -1) : 0, gamma: 0, theta: 0, vega: 0, rho: 0 };
  }
  const [d1, d2] = d1d2(S, K, T, r, sigma);
  const df = Math.exp(-r * T);
  const pdf = normPdf(d1);
  const sqrtT = Math.sqrt(T);
  const gamma = pdf / (S * sigma * sqrtT);
  const vega = (S * pdf * sqrtT) / 100;
  if (type === "call") {
    const theta = (-(S * pdf * sigma) / (2 * sqrtT) - r * K * df * normCdf(d2)) / 365;
    return { delta: normCdf(d1), gamma, theta, vega, rho: (K * T * df * normCdf(d2)) / 100 };
  }
  const theta = (-(S * pdf * sigma) / (2 * sqrtT) + r * K * df * normCdf(-d2)) / 365;
  return { delta: normCdf(d1) - 1, gamma, theta, vega, rho: (-K * T * df * normCdf(-d2)) / 100 };
}

/** Implied volatility from a market price by bisection (robust, monotonic in sigma). */
export function impliedVol(type: OptionType, price: number, S: number, K: number, T: number, r: number): number | null {
  if (!(price > 0) || T <= 0) return null;
  let lo = 0.001;
  let hi = 5;
  if (bsPrice(type, S, K, T, r, hi) < price) return null;
  for (let i = 0; i < 100; i++) {
    const mid = 0.5 * (lo + hi);
    if (bsPrice(type, S, K, T, r, mid) > price) hi = mid;
    else lo = mid;
    if (hi - lo < 1e-6) break;
  }
  return 0.5 * (lo + hi);
}

/** Annualized close-to-close historical volatility over the last `days` returns. */
export function historicalVol(closes: number[], days = 30): number | null {
  if (closes.length < days + 1) return null;
  const slice = closes.slice(-(days + 1));
  const rets: number[] = [];
  for (let i = 1; i < slice.length; i++) rets.push(Math.log(slice[i] / slice[i - 1]));
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const v = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
  return Math.sqrt(v * 252);
}
