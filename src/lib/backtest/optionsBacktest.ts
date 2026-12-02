/**
 * Strategy backtest across historical monthly expiries.
 * Pattern mirrors Vibe-Trading's backtest engine (HKUDS/Vibe-Trading, agent/backtest/metrics.py):
 * a list of round-trip trades -> an equity curve from initial capital -> calc_metrics-style stats
 * (total_return, max_drawdown on the equity curve, win_rate, profit_loss_ratio, profit_factor,
 * max_consecutive_loss, trade_count).
 *
 * Historical option prices are not available for free, so each entry is priced with Black-Scholes
 * using the 30-day historical vol at entry scaled by today's IV/HV ratio. That is a model, not a fill.
 */
import { bsPrice, historicalVol, intrinsic, type OptionType } from "@/lib/options/blackScholes";
import { MULTIPLIER } from "@/lib/options/strategy";
import type { ChartPoint } from "@/types/market";

export interface LegTemplate {
  type: OptionType;
  qty: 1 | -1;
  /** Strike / spot at entry. */
  moneyness: number;
}

export interface BacktestInput {
  daily: ChartPoint[];
  legs: LegTemplate[];
  holdingDays: number;
  contracts: number;
  rate: number;
  ivScale: number;
  initialCapital: number;
}

export interface BacktestTrade {
  entryDate: string;
  expiryDate: string;
  entrySpot: number;
  exitSpot: number;
  cost: number;
  pnl: number;
  returnPct: number;
}

export interface BacktestMetrics {
  trade_count: number;
  win_rate: number;
  avg_return: number;
  total_return: number;
  max_drawdown: number;
  profit_loss_ratio: number | null;
  profit_factor: number | null;
  max_consecutive_loss: number;
}

export interface BacktestResult {
  trades: BacktestTrade[];
  equity: { date: string; value: number }[];
  metrics: BacktestMetrics;
}

function thirdFriday(year: number, month: number): string {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const day = 1 + ((5 - first + 7) % 7) + 14;
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

export function runBacktest(input: BacktestInput): BacktestResult {
  const { daily, legs, holdingDays: H, contracts, rate, ivScale, initialCapital } = input;
  const dates = daily.map((p) => iso(p.t));
  const closes = daily.map((p) => p.c);
  const trades: BacktestTrade[] = [];
  if (daily.length < 40) return { trades, equity: [], metrics: calcMetrics([], [], initialCapital) };

  const start = new Date(daily[0].t);
  const end = new Date(daily[daily.length - 1].t);
  let lastExitIdx = -1;
  for (let y = start.getUTCFullYear(), m = start.getUTCMonth(); y < end.getUTCFullYear() || (y === end.getUTCFullYear() && m <= end.getUTCMonth()); m === 11 ? (y++, (m = 0)) : m++) {
    const exp = thirdFriday(y, m);
    let xi = -1;
    for (let i = dates.length - 1; i >= 0; i--) if (dates[i] <= exp) { xi = i; break; }
    if (xi < 0 || dates[xi] < iso(Date.parse(exp) - 4 * 86400_000)) continue;
    const ei = xi - H;
    if (ei < 31 || ei <= lastExitIdx) continue;
    const S = closes[ei];
    const hv = historicalVol(closes.slice(0, ei + 1), 30);
    if (!hv) continue;
    const sigma = hv * ivScale;
    const T = (Date.parse(exp) - Date.parse(dates[ei])) / (365 * 86400_000);
    const strikes = legs.map((l) => Math.round(l.moneyness * S * 2) / 2);
    const costPerShare = legs.reduce((a, l, j) => a + l.qty * bsPrice(l.type, S, strikes[j], T, rate, sigma), 0);
    const Sx = closes[xi];
    const valuePerShare = legs.reduce((a, l, j) => a + l.qty * intrinsic(l.type, Sx, strikes[j]), 0);
    const pnl = (valuePerShare - costPerShare) * MULTIPLIER * contracts;
    const risk = Math.abs(costPerShare) * MULTIPLIER * contracts || 1;
    trades.push({ entryDate: dates[ei], expiryDate: dates[xi], entrySpot: S, exitSpot: Sx, cost: costPerShare * MULTIPLIER * contracts, pnl, returnPct: pnl / risk });
    lastExitIdx = xi;
  }
  let eq = initialCapital;
  const equity = [{ date: trades[0]?.entryDate ?? dates[0], value: eq }];
  for (const t of trades) {
    eq += t.pnl;
    equity.push({ date: t.expiryDate, value: eq });
  }
  return { trades, equity, metrics: calcMetrics(trades, equity.map((e) => e.value), initialCapital) };
}

/** Vibe-Trading calc_metrics / win_rate_and_stats, reduced to what the backtest view shows. */
export function calcMetrics(trades: BacktestTrade[], equity: number[], initialCapital: number): BacktestMetrics {
  if (!trades.length) {
    return { trade_count: 0, win_rate: 0, avg_return: 0, total_return: 0, max_drawdown: 0, profit_loss_ratio: null, profit_factor: null, max_consecutive_loss: 0 };
  }
  const wins = trades.filter((t) => t.pnl > 0).map((t) => t.pnl);
  const losses = trades.filter((t) => t.pnl < 0).map((t) => t.pnl);
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const avgWin = wins.length ? mean(wins) : 0;
  const avgLoss = losses.length ? Math.abs(mean(losses)) : 0;
  const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
  let peak = equity[0];
  let maxDd = 0;
  for (const v of equity) {
    peak = Math.max(peak, v);
    maxDd = Math.min(maxDd, (v - peak) / (peak || 1));
  }
  let consec = 0;
  let maxConsec = 0;
  for (const t of trades) {
    consec = t.pnl < 0 ? consec + 1 : 0;
    maxConsec = Math.max(maxConsec, consec);
  }
  return {
    trade_count: trades.length,
    win_rate: wins.length / trades.length,
    avg_return: mean(trades.map((t) => t.returnPct)),
    total_return: equity[equity.length - 1] / initialCapital - 1,
    max_drawdown: maxDd,
    profit_loss_ratio: avgLoss > 1e-10 ? avgWin / avgLoss : null,
    profit_factor: grossLoss > 1e-10 ? wins.reduce((a, b) => a + b, 0) / grossLoss : null,
    max_consecutive_loss: maxConsec,
  };
}
