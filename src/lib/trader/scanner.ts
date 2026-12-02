/**
 * Setup scans ported from day-trader-skill trader-scanner (scan.py), daily mode and ORB mode.
 * A scan is a list of charts that match a rule, not a list of stocks to buy.
 */

export type SetupId = "breakout_20d" | "bull_flag" | "reclaim_ma20" | "oversold" | "oversold_bounce" | "orb";

export interface SetupHit {
  id: SetupId;
  label: string;
  why: string;
}

export const SETUP_LABELS: Record<SetupId, string> = {
  breakout_20d: "20-day breakout",
  bull_flag: "Bull flag",
  reclaim_ma20: "Reclaimed 20-day average",
  oversold: "Oversold (RSI < 30)",
  oversold_bounce: "Oversold bounce",
  orb: "Opening-range breakout",
};

/** RSI 14 (Wilder), as in scan.py. Returns the series aligned to closes (NaN until warm). */
export function rsiWilder(closes: number[], n = 14): number[] {
  const out = new Array<number>(closes.length).fill(Number.NaN);
  if (closes.length <= n) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = closes[i] - closes[i - 1];
    gain += Math.max(d, 0);
    loss += Math.max(-d, 0);
  }
  gain /= n;
  loss /= n;
  out[n] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

const sma = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

/** Daily setups from closes only (oldest first, completed sessions only). */
export function dailySetups(closes: number[]): SetupHit[] {
  const hits: SetupHit[] = [];
  const n = closes.length;
  if (n < 22) return hits;
  const last = closes[n - 1];
  const prev20 = closes.slice(n - 21, n - 1);
  if (last > Math.max(...prev20)) {
    hits.push({ id: "breakout_20d", label: SETUP_LABELS.breakout_20d, why: `Closed at ${last.toFixed(2)}, above every close of the prior 20 sessions (high ${Math.max(...prev20).toFixed(2)}).` });
  }
  if (n >= 16) {
    const before = closes[n - 16];
    const atFlag = closes[n - 6];
    const flag = closes.slice(n - 5);
    const run = atFlag / before - 1;
    const range = Math.max(...flag) / Math.min(...flag) - 1;
    if (run > 0.1 && range <= 0.05) {
      hits.push({ id: "bull_flag", label: SETUP_LABELS.bull_flag, why: `Up ${(run * 100).toFixed(1)}% over 10 sessions, then the last 5 closes stayed inside a ${(range * 100).toFixed(1)}% range.` });
    }
  }
  const ma = sma(closes.slice(n - 20));
  const maPrev = sma(closes.slice(n - 21, n - 1));
  if (closes[n - 2] < maPrev && last > ma) {
    hits.push({ id: "reclaim_ma20", label: SETUP_LABELS.reclaim_ma20, why: `Closed under the 20-day average (${maPrev.toFixed(2)}), then back above it (${ma.toFixed(2)}).` });
  }
  const rsi = rsiWilder(closes);
  const r = rsi[n - 1];
  const rPrev = rsi[n - 2];
  if (r < 30) hits.push({ id: "oversold", label: SETUP_LABELS.oversold, why: `RSI 14 is ${r.toFixed(1)}, under 30.` });
  if (rPrev < 30 && last > closes[n - 2]) {
    hits.push({ id: "oversold_bounce", label: SETUP_LABELS.oversold_bounce, why: `RSI 14 was ${rPrev.toFixed(1)} yesterday and today closed up.` });
  }
  return hits;
}

/** Opening-range breakout on today's 5-minute bars: the first completed bar to close above the range high. */
export function orbSetup(bars: { t: number; h: number; l: number; c: number }[], orMinutes = 15): SetupHit | null {
  const n = orMinutes / 5;
  if (bars.length <= n) return null;
  const rangeHigh = Math.max(...bars.slice(0, n).map((b) => b.h));
  const hit = bars.slice(n).find((b) => b.c > rangeHigh);
  if (!hit) return null;
  const time = new Date(hit.t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
  return { id: "orb", label: SETUP_LABELS.orb, why: `A 5-minute bar closed at ${hit.c.toFixed(2)} above the ${orMinutes}-minute range high ${rangeHigh.toFixed(2)} (${time} ET).` };
}
