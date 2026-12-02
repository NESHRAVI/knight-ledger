/**
 * v1 strategies: a single call or put (long), or one vertical spread (buy one strike, sell another).
 * All money values are per position (premium x 100 x contracts) unless noted "per share".
 */
import { bsGreeks, bsPrice, intrinsic, type Greeks, type OptionType } from "./blackScholes";

export const MULTIPLIER = 100;

export interface Leg {
  type: OptionType;
  strike: number;
  /** +1 bought, -1 sold. */
  qty: 1 | -1;
  /** Per-share premium paid (qty +1) or received (qty -1). */
  premium: number;
  iv: number;
}

export type StrategyKind = "long_call" | "long_put" | "vertical";

export interface Strategy {
  kind: StrategyKind;
  legs: Leg[];
  contracts: number;
  /** Expiry as epoch ms at the 4:00 PM ET close. */
  expiryMs: number;
}

/** Net per-share cost: positive = debit paid, negative = credit received. */
export function netPremium(s: Strategy): number {
  return s.legs.reduce((a, l) => a + l.qty * l.premium, 0);
}

export function payoffAtExpiry(s: Strategy, S: number): number {
  const perShare = s.legs.reduce((a, l) => a + l.qty * intrinsic(l.type, S, l.strike), 0) - netPremium(s);
  return perShare * MULTIPLIER * s.contracts;
}

export function valueAt(s: Strategy, S: number, T: number, r: number): number {
  return s.legs.reduce((a, l) => a + l.qty * bsPrice(l.type, S, l.strike, T, r, l.iv), 0);
}

export function pnlAt(s: Strategy, S: number, T: number, r: number): number {
  return (valueAt(s, S, T, r) - netPremium(s)) * MULTIPLIER * s.contracts;
}

export function positionGreeks(s: Strategy, S: number, T: number, r: number): Greeks {
  const g: Greeks = { delta: 0, gamma: 0, theta: 0, vega: 0, rho: 0 };
  for (const l of s.legs) {
    const x = bsGreeks(l.type, S, l.strike, T, r, l.iv);
    const m = l.qty * MULTIPLIER * s.contracts;
    g.delta += x.delta * m;
    g.gamma += x.gamma * m;
    g.theta += x.theta * m;
    g.vega += x.vega * m;
    g.rho += x.rho * m;
  }
  return g;
}

export interface StrategyStats {
  /** Dollars; null when unbounded. */
  maxProfit: number | null;
  /** Dollars, as a positive number; null when unbounded. */
  maxLoss: number | null;
  breakevens: number[];
  /** +1 when P&L rises with the underlying, -1 when it falls. */
  direction: 1 | -1;
}

/** Max profit / loss / breakevens from the piecewise-linear expiry payoff (exact at the kinks). */
export function strategyStats(s: Strategy, spot: number): StrategyStats {
  const strikes = [...new Set(s.legs.map((l) => l.strike))].sort((a, b) => a - b);
  const xs = [0, ...strikes, Math.max(spot, strikes[strikes.length - 1]) * 10];
  const ys = xs.map((x) => payoffAtExpiry(s, x));
  const slopeHigh = ys[ys.length - 1] - ys[ys.length - 2];
  const unboundedUp = slopeHigh > 1e-9;
  const unboundedDown = slopeHigh < -1e-9;
  const maxProfit = unboundedUp ? null : Math.max(...ys);
  const minY = Math.min(...ys);
  const maxLoss = unboundedDown ? null : Math.max(0, -minY);
  const breakevens: number[] = [];
  for (let i = 1; i < xs.length; i++) {
    const [y0, y1] = [ys[i - 1], ys[i]];
    if ((y0 < 0 && y1 >= 0) || (y0 >= 0 && y1 < 0)) {
      if (y1 !== y0) breakevens.push(xs[i - 1] + ((0 - y0) * (xs[i] - xs[i - 1])) / (y1 - y0));
    }
  }
  const direction: 1 | -1 = payoffAtExpiry(s, spot * 3) >= payoffAtExpiry(s, spot / 3) ? 1 : -1;
  return { maxProfit, maxLoss, breakevens, direction };
}

/** Whether the bought leg finishes in the money (the "ITM at expiry" definition for v1 strategies). */
export function primaryLeg(s: Strategy): Leg {
  return s.legs.find((l) => l.qty === 1) ?? s.legs[0];
}

export function isItm(leg: Leg, S: number): boolean {
  return leg.type === "call" ? S > leg.strike : S < leg.strike;
}

export function yearsUntil(expiryMs: number, nowMs: number): number {
  return Math.max(0, (expiryMs - nowMs) / (365 * 86400_000));
}

/**
 * Smallest/largest underlying price at which the position P&L reaches `pnlTarget` at time-to-expiry T.
 * The v1 strategies are monotonic in S, so a bisection between the bounds is exact enough.
 * Returns Infinity / -Infinity / 0 when the level is unreachable in [lo, hi].
 */
export function criticalSpot(s: Strategy, pnlTarget: number, T: number, r: number, direction: 1 | -1, lo: number, hi: number): number {
  const f = (S: number) => (T > 0 ? pnlAt(s, S, T, r) : payoffAtExpiry(s, S)) - pnlTarget;
  const flo = f(lo);
  const fhi = f(hi);
  if (direction === 1) {
    if (fhi < 0) return Infinity;
    if (flo >= 0) return lo;
  } else {
    if (flo < 0) return 0;
    if (fhi >= 0) return hi;
  }
  let a = lo;
  let b = hi;
  for (let i = 0; i < 60; i++) {
    const m = 0.5 * (a + b);
    const fm = f(m);
    if ((direction === 1 && fm >= 0) || (direction === -1 && fm < 0)) b = m;
    else a = m;
  }
  return 0.5 * (a + b);
}
