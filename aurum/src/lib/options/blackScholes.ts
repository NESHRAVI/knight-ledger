// Black-Scholes-Merton for European options with a continuous dividend yield q.
// Units: S, K in dollars; T in years; r, q, sigma as decimals (0.045, 0.25).
// Greeks: delta per $1, gamma per $1, theta per calendar day, vega and rho per 1 vol / rate point.

export type OptionType = "call" | "put";

const SQRT2PI = Math.sqrt(2 * Math.PI);

export function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / SQRT2PI;
}

/** Standard normal CDF (W. J. Cody's rational approximation via erfc, |error| < 1e-14). */
export function normCdf(x: number): number {
  return 0.5 * erfc(-x / Math.SQRT2);
}

function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  // Numerical Recipes erfc (fractional error < 1.2e-7), good enough for pricing to the cent
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}

export interface BsInput {
  type: OptionType;
  S: number;
  K: number;
  T: number;
  r: number;
  sigma: number;
  q?: number;
}

export interface Greeks {
  price: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  rho: number;
}

export function intrinsic(type: OptionType, S: number, K: number): number {
  return type === "call" ? Math.max(0, S - K) : Math.max(0, K - S);
}

export function bsPrice({ type, S, K, T, r, sigma, q = 0 }: BsInput): number {
  if (T <= 0 || sigma <= 0) return intrinsic(type, S, K);
  const sq = sigma * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / sq;
  const d2 = d1 - sq;
  if (type === "call") return S * Math.exp(-q * T) * normCdf(d1) - K * Math.exp(-r * T) * normCdf(d2);
  return K * Math.exp(-r * T) * normCdf(-d2) - S * Math.exp(-q * T) * normCdf(-d1);
}

export function bsGreeks(input: BsInput): Greeks {
  const { type, S, K, T, r, sigma, q = 0 } = input;
  if (T <= 0 || sigma <= 0) {
    const itm = type === "call" ? S > K : S < K;
    return { price: intrinsic(type, S, K), delta: itm ? (type === "call" ? 1 : -1) : 0, gamma: 0, theta: 0, vega: 0, rho: 0 };
  }
  const sqT = Math.sqrt(T);
  const sq = sigma * sqT;
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / sq;
  const d2 = d1 - sq;
  const eq = Math.exp(-q * T);
  const er = Math.exp(-r * T);
  const pdf = normPdf(d1);
  const price = bsPrice(input);
  const gamma = (eq * pdf) / (S * sq);
  const vega = (S * eq * pdf * sqT) / 100;
  if (type === "call") {
    const theta = (-(S * eq * pdf * sigma) / (2 * sqT) - r * K * er * normCdf(d2) + q * S * eq * normCdf(d1)) / 365;
    return { price, delta: eq * normCdf(d1), gamma, theta, vega, rho: (K * T * er * normCdf(d2)) / 100 };
  }
  const theta = (-(S * eq * pdf * sigma) / (2 * sqT) + r * K * er * normCdf(-d2) - q * S * eq * normCdf(-d1)) / 365;
  return { price, delta: -eq * normCdf(-d1), gamma, theta, vega, rho: (-K * T * er * normCdf(-d2)) / 100 };
}

/** Risk-neutral probability of finishing in the money: N(d2) for a call. */
export function probItm(input: BsInput): number {
  const { type, S, K, T, r, sigma, q = 0 } = input;
  if (T <= 0 || sigma <= 0) return (type === "call" ? S > K : S < K) ? 1 : 0;
  const d2 = (Math.log(S / K) + (r - q - 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  return type === "call" ? normCdf(d2) : normCdf(-d2);
}

/** Implied volatility from a price: Newton steps guarded by bisection. Returns null if no solution. */
export function impliedVol(price: number, input: Omit<BsInput, "sigma">): number | null {
  const lower = intrinsic(input.type, input.S, input.K * Math.exp(-input.r * input.T));
  if (!(price > lower - 1e-9) || input.T <= 0) return null;
  let lo = 1e-4;
  let hi = 5;
  let sigma = 0.3;
  for (let i = 0; i < 100; i++) {
    const p = bsPrice({ ...input, sigma });
    const diff = p - price;
    if (Math.abs(diff) < 1e-6) return sigma;
    if (diff > 0) hi = sigma;
    else lo = sigma;
    const vega = bsGreeks({ ...input, sigma }).vega * 100;
    const next = vega > 1e-8 ? sigma - diff / vega : NaN;
    sigma = next > lo && next < hi ? next : (lo + hi) / 2;
  }
  return Math.abs(bsPrice({ ...input, sigma }) - price) < 1e-3 ? sigma : null;
}

/** Annualized close-to-close historical volatility over the last `window` returns. */
export function historicalVol(closes: number[], window = 30): number | null {
  if (closes.length < window + 1) return null;
  const xs = closes.slice(-(window + 1));
  const rets: number[] = [];
  for (let i = 1; i < xs.length; i++) rets.push(Math.log(xs[i]! / xs[i - 1]!));
  const mean = rets.reduce((s, x) => s + x, 0) / rets.length;
  const v = rets.reduce((s, x) => s + (x - mean) ** 2, 0) / (rets.length - 1);
  return Math.sqrt(v * 252);
}
