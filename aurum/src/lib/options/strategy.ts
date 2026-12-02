// Option positions: a single leg or one vertical spread. Dollar figures are per position
// (contracts x 100 shares). Premiums are per share, as quoted.

import { bsGreeks, bsPrice, intrinsic, type OptionType } from "./blackScholes";

export const MULTIPLIER = 100;

export interface Leg {
  type: OptionType;
  strike: number;
  /** +1 long (bought), -1 short (written) */
  dir: 1 | -1;
  /** per-share premium paid (long) or received (short) */
  premium: number;
  /** IV used to mark this leg, decimal */
  iv: number;
}

export interface Position {
  legs: Leg[];
  contracts: number;
}

export type StrategyKind = "long_call" | "long_put" | "short_call" | "short_put" | "call_debit" | "put_debit" | "call_credit" | "put_credit";

export const STRATEGY_LABEL: Record<StrategyKind, string> = {
  long_call: "Long call",
  long_put: "Long put",
  short_call: "Short call",
  short_put: "Short put",
  call_debit: "Call debit spread",
  put_debit: "Put debit spread",
  call_credit: "Call credit spread",
  put_credit: "Put credit spread",
};

export function isSpread(kind: StrategyKind): boolean {
  return kind.endsWith("_debit") || kind.endsWith("_credit");
}

/** Build legs for a strategy. For spreads, `strike` is the long leg and `strike2` the short leg. */
export function buildLegs(
  kind: StrategyKind,
  strike: number,
  premium: number,
  iv: number,
  strike2?: number,
  premium2?: number,
  iv2?: number,
): Leg[] {
  switch (kind) {
    case "long_call":
      return [{ type: "call", strike, dir: 1, premium, iv }];
    case "long_put":
      return [{ type: "put", strike, dir: 1, premium, iv }];
    case "short_call":
      return [{ type: "call", strike, dir: -1, premium, iv }];
    case "short_put":
      return [{ type: "put", strike, dir: -1, premium, iv }];
    default: {
      const type: OptionType = kind.startsWith("call") ? "call" : "put";
      const s2 = strike2 ?? strike;
      return [
        { type, strike, dir: 1, premium, iv },
        { type, strike: s2, dir: -1, premium: premium2 ?? 0, iv: iv2 ?? iv },
      ];
    }
  }
}

/** Net premium per share: positive = debit paid, negative = credit received. */
export function netPremium(p: Position): number {
  return p.legs.reduce((s, l) => s + l.dir * l.premium, 0);
}

export function costBasis(p: Position): number {
  return netPremium(p) * MULTIPLIER * p.contracts;
}

/** Position value per share at underlying S with T years left (T = 0 is expiry). */
export function valuePerShare(p: Position, S: number, T: number, r: number, q = 0): number {
  return p.legs.reduce(
    (s, l) => s + l.dir * (T <= 0 ? intrinsic(l.type, S, l.strike) : bsPrice({ type: l.type, S, K: l.strike, T, r, sigma: l.iv, q })),
    0,
  );
}

/** Profit and loss in dollars for the whole position. */
export function pnl(p: Position, S: number, T: number, r: number, q = 0): number {
  return (valuePerShare(p, S, T, r, q) - netPremium(p)) * MULTIPLIER * p.contracts;
}

export function positionGreeks(p: Position, S: number, T: number, r: number, q = 0) {
  const g = { delta: 0, gamma: 0, theta: 0, vega: 0, rho: 0 };
  for (const l of p.legs) {
    const x = bsGreeks({ type: l.type, S, K: l.strike, T, r, sigma: l.iv, q });
    const m = l.dir * MULTIPLIER * p.contracts;
    g.delta += x.delta * m;
    g.gamma += x.gamma * m;
    g.theta += x.theta * m;
    g.vega += x.vega * m;
    g.rho += x.rho * m;
  }
  return g;
}

/** Max profit / max loss at expiry in dollars; null = unlimited. */
export function extremes(p: Position): { maxProfit: number | null; maxLoss: number | null } {
  const strikes = p.legs.map((l) => l.strike);
  const pts = [0, ...strikes];
  const vals = pts.map((S) => pnl(p, S, 0, 0));
  // slope beyond the highest strike: + for net long calls
  const slopeUp = p.legs.reduce((s, l) => s + (l.type === "call" ? l.dir : 0), 0);
  let maxProfit: number | null = Math.max(...vals);
  let maxLoss: number | null = Math.min(...vals);
  if (slopeUp > 0) maxProfit = null;
  if (slopeUp < 0) maxLoss = null;
  return { maxProfit, maxLoss: maxLoss === null ? null : -Math.min(0, maxLoss) };
}

/** Underlying prices where the expiry P/L crosses zero. */
export function breakevens(p: Position): number[] {
  const strikes = p.legs.map((l) => l.strike).sort((a, b) => a - b);
  const hiS = (strikes[strikes.length - 1] ?? 1) * 3;
  const out: number[] = [];
  const f = (S: number) => pnl(p, S, 0, 0);
  const grid = [0.01, ...strikes, hiS];
  for (let i = 0; i < grid.length - 1; i++) {
    let a = grid[i]!;
    let b = grid[i + 1]!;
    let fa = f(a);
    const fb = f(b);
    if (fa === 0) out.push(a);
    if (fa * fb < 0) {
      for (let k = 0; k < 60; k++) {
        const m = (a + b) / 2;
        const fm = f(m);
        if (fa * fm <= 0) b = m;
        else {
          a = m;
          fa = fm;
        }
      }
      out.push((a + b) / 2);
    }
  }
  return [...new Set(out.map((x) => Math.round(x * 100) / 100))];
}

/** +1 when the position gains as the underlying rises, -1 when it gains as it falls. */
export function directionOf(p: Position): 1 | -1 {
  const hi = Math.max(...p.legs.map((l) => l.strike)) * 3;
  return pnl(p, hi, 0, 0) >= pnl(p, 0.01, 0, 0) ? 1 : -1;
}
