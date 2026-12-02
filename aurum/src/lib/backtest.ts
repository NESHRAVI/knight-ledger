// Expiry backtest for an option shape, following the structure of Vibe-Trading's options
// engine (github.com/HKUDS/Vibe-Trading, agent/backtest/engines/options_portfolio.py):
// causal historical volatility with a default during warm-up (no look-ahead), a trade list,
// an equity series seeded with the starting cash, and metrics plus explicit warnings.
//
// What it replays: the same shape (each leg's strike as a % of spot, the same days to expiry,
// the same contracts) opened on past days from real daily closes, priced with Black-Scholes at
// that day's 30-day HV scaled by today's IV / HV ratio, and settled at intrinsic value.

import { bsPrice, intrinsic, type OptionType } from "@/lib/options/blackScholes";
import { MULTIPLIER } from "@/lib/options/strategy";
import type { Bar } from "@/types/market";

export interface ShapeLeg {
  type: OptionType;
  dir: 1 | -1;
  /** strike / spot at entry */
  moneyness: number;
}

export interface BacktestInput {
  bars: Bar[]; // daily, oldest first
  legs: ShapeLeg[];
  contracts: number;
  /** trading days held, entry close to expiry close */
  dte: number;
  r: number;
  /** today's IV / today's 30-day HV, used to scale historical HV into an IV proxy */
  ivToHv: number;
  /** trader-exit bracket as a fraction of the entry debit (or credit) */
  targetFrac: number;
  stopFrac: number;
  initialCash: number;
  hvWindow?: number;
  defaultIv?: number;
}

export interface BacktestTrade {
  entryDate: string;
  exitDate: string;
  spotIn: number;
  spotOut: number;
  premium: number; // per share, + debit / - credit
  pnl: number; // dollars, with the bracket
  pnlHold: number; // dollars, held to expiry
  exit: "target" | "stop" | "expiry";
  ret: number; // pnl / capital at risk
}

export interface BacktestResult {
  trades: BacktestTrade[];
  equity: { date: string; value: number }[];
  metrics: {
    trades: number;
    winRate: number | null;
    winRateHold: number | null;
    avgReturn: number | null;
    totalPnl: number;
    maxDrawdown: number;
    profitFactor: number | null;
    from: string | null;
    to: string | null;
  };
  warnings: string[];
}

/** Rolling annualized HV per bar using only data up to that bar; default during warm-up. */
export function causalHv(closes: number[], window = 30, defaultIv = 0.3): number[] {
  const out: number[] = new Array(closes.length).fill(defaultIv);
  const rets: number[] = [NaN];
  for (let i = 1; i < closes.length; i++) rets.push(Math.log(closes[i]! / closes[i - 1]!));
  for (let i = window; i < closes.length; i++) {
    const xs = rets.slice(i - window + 1, i + 1);
    const m = xs.reduce((s, x) => s + x, 0) / xs.length;
    const v = xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1);
    out[i] = Math.sqrt(v * 252);
  }
  return out;
}

function shapeValue(legs: ShapeLeg[], strikes: number[], S: number, T: number, r: number, sigma: number): number {
  return legs.reduce(
    (s, l, i) => s + l.dir * (T <= 0 ? intrinsic(l.type, S, strikes[i]!) : bsPrice({ type: l.type, S, K: strikes[i]!, T, r, sigma })),
    0,
  );
}

export function runExpiryBacktest(input: BacktestInput): BacktestResult {
  const { bars, legs, contracts, r } = input;
  const dte = Math.max(1, Math.round(input.dte));
  const warnings: string[] = [
    "Premiums are modeled with Black-Scholes from historical volatility scaled by today's IV / HV ratio, not from historical option quotes.",
    "No commissions, bid/ask spread, early assignment or dividends.",
    "The bracket is checked once a day on the daily high and low, stop first.",
  ];
  const closes = bars.map((b) => b.c);
  const hv = causalHv(closes, input.hvWindow ?? 30, input.defaultIv ?? 0.3);
  const trades: BacktestTrade[] = [];
  const equity: { date: string; value: number }[] = [];
  let cash = input.initialCash;
  const start = (input.hvWindow ?? 30) + 1;
  if (bars.length < start + dte + 1) {
    warnings.push(`Needs at least ${start + dte + 1} daily bars; got ${bars.length}.`);
  }
  if (bars[start]) equity.push({ date: bars[start - 1]!.date, value: cash });
  const dirSign = (() => {
    const hiS = 3;
    const v = (S: number) => legs.reduce((s, l) => s + l.dir * intrinsic(l.type, S, l.moneyness), 0);
    return v(hiS) >= v(0.01) ? 1 : -1;
  })();

  for (let i = start; i + dte < bars.length; i += dte) {
    const S = closes[i]!;
    const sigma = Math.max(0.05, hv[i]! * input.ivToHv);
    const strikes = legs.map((l) => Math.round(S * l.moneyness * 2) / 2);
    const T0 = dte / 252;
    const premium = shapeValue(legs, strikes, S, T0, r, sigma);
    const basis = Math.abs(premium) * MULTIPLIER * contracts;
    if (basis <= 0) continue;
    // capital at risk: the debit for a debit position, the width minus credit for a credit spread
    const width = legs.length === 2 ? Math.abs(strikes[0]! - strikes[1]!) : 0;
    const atRisk = premium > 0 ? basis : width > 0 ? (width + premium) * MULTIPLIER * contracts : S * MULTIPLIER * contracts * 0.2;
    const target = input.targetFrac * basis;
    const stop = -input.stopFrac * basis;

    let exit: BacktestTrade["exit"] = "expiry";
    let pnl = 0;
    for (let j = i + 1; j <= i + dte; j++) {
      const T = (i + dte - j) / 252;
      const b = bars[j]!;
      const fav = dirSign === 1 ? b.h : b.l;
      const unfav = dirSign === 1 ? b.l : b.h;
      const plUnfav = (shapeValue(legs, strikes, unfav, T, r, sigma) - premium) * MULTIPLIER * contracts;
      const plFav = (shapeValue(legs, strikes, fav, T, r, sigma) - premium) * MULTIPLIER * contracts;
      if (plUnfav <= stop) {
        exit = "stop";
        pnl = stop;
        break;
      }
      if (plFav >= target) {
        exit = "target";
        pnl = target;
        break;
      }
    }
    const Sout = closes[i + dte]!;
    const pnlHold = (shapeValue(legs, strikes, Sout, 0, r, sigma) - premium) * MULTIPLIER * contracts;
    if (exit === "expiry") pnl = pnlHold;
    cash += pnl;
    trades.push({
      entryDate: bars[i]!.date,
      exitDate: bars[i + dte]!.date,
      spotIn: S,
      spotOut: Sout,
      premium,
      pnl,
      pnlHold,
      exit,
      ret: atRisk > 0 ? pnl / atRisk : 0,
    });
    equity.push({ date: bars[i + dte]!.date, value: cash });
  }

  let peak = -Infinity;
  let maxDd = 0;
  for (const e of equity) {
    peak = Math.max(peak, e.value);
    if (peak > 0) maxDd = Math.max(maxDd, (peak - e.value) / peak);
  }
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = -losses.reduce((s, t) => s + t.pnl, 0);
  if (trades.length < 20) warnings.push(`Only ${trades.length} trades: too few for a stable win rate.`);
  return {
    trades,
    equity,
    metrics: {
      trades: trades.length,
      winRate: trades.length ? wins.length / trades.length : null,
      winRateHold: trades.length ? trades.filter((t) => t.pnlHold > 0).length / trades.length : null,
      avgReturn: trades.length ? trades.reduce((s, t) => s + t.ret, 0) / trades.length : null,
      totalPnl: cash - input.initialCash,
      maxDrawdown: maxDd,
      profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
      from: trades[0]?.entryDate ?? null,
      to: trades[trades.length - 1]?.exitDate ?? null,
    },
    warnings,
  };
}
