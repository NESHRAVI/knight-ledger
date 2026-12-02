// Chart setups ported from trader-scanner/scan.py (find_setups, rsi, orb_hit).
// A match means a chart fits a rule. It is not a forecast and not a suggestion.

export function rsi(closes: number[], n = 14): number | null {
  if (closes.length < n + 1) return null;
  const g: number[] = [];
  const lo: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    g.push(Math.max(0, closes[i]! - closes[i - 1]!));
    lo.push(Math.max(0, closes[i - 1]! - closes[i]!));
  }
  let ag = g.slice(0, n).reduce((s, x) => s + x, 0) / n;
  let al = lo.slice(0, n).reduce((s, x) => s + x, 0) / n;
  for (let i = n; i < g.length; i++) {
    ag = (ag * (n - 1) + g[i]!) / n;
    al = (al * (n - 1) + lo[i]!) / n;
  }
  return al ? 100 - 100 / (1 + ag / al) : 100;
}

export type SetupKey = "breakout_20d" | "bull_flag" | "reclaim_ma20" | "oversold" | "oversold_bounce" | "orb";

export const SETUP_LABEL: Record<SetupKey, string> = {
  breakout_20d: "20-day closing-high breakout",
  bull_flag: "Bull flag",
  reclaim_ma20: "Reclaimed 20-day average",
  oversold: "Oversold (RSI under 30)",
  oversold_bounce: "Oversold bounce",
  orb: "Opening-range breakout",
};

export interface SetupMatch {
  key: SetupKey;
  why: string;
}

/** closes oldest first, at least 30 complete daily closes. */
export function findSetups(c: number[]): { matches: SetupMatch[]; rsi: number | null } {
  if (c.length < 30) return { matches: [], rsi: null };
  const last = c[c.length - 1]!;
  const hi20 = Math.max(...c.slice(-21, -1));
  const ma20 = c.slice(-20).reduce((s, x) => s + x, 0) / 20;
  const ma20Prev = c.slice(-21, -1).reduce((s, x) => s + x, 0) / 20;
  const run = c[c.length - 6]! / c[c.length - 16]! - 1;
  const last5 = c.slice(-5);
  const rng5 = (Math.max(...last5) - Math.min(...last5)) / last;
  const r = rsi(c);
  const rPrev = rsi(c.slice(0, -1));
  const m: SetupMatch[] = [];
  const f2 = (x: number) => x.toFixed(2);
  if (last > hi20) m.push({ key: "breakout_20d", why: `Last close ${f2(last)} is above every close of the 20 sessions before it (high ${f2(hi20)}).` });
  if (run > 0.1 && rng5 < 0.05)
    m.push({ key: "bull_flag", why: `Up ${(run * 100).toFixed(1)}% over the 10 sessions before the last 5, then the last 5 closes stayed inside a ${(rng5 * 100).toFixed(1)}% range.` });
  if (c[c.length - 2]! < ma20Prev && last > ma20)
    m.push({ key: "reclaim_ma20", why: `The close before was under its 20-day average (${f2(ma20Prev)}); the last close ${f2(last)} is above it (${f2(ma20)}).` });
  if (r !== null && r < 30) m.push({ key: "oversold", why: `RSI 14 (Wilder) is ${r.toFixed(1)}, under 30.` });
  if (rPrev !== null && rPrev < 30 && last > c[c.length - 2]!)
    m.push({ key: "oversold_bounce", why: `RSI 14 was ${rPrev.toFixed(1)} yesterday and today closed up.` });
  return { matches: m, rsi: r };
}

/** The first completed 5-minute bar to close above the opening-range high (default 15 minutes). */
export function orbHit(bars: { time: string; h: number; l: number; c: number }[], nRange = 3): SetupMatch | null {
  if (bars.length <= nRange) return null;
  const rng = bars.slice(0, nRange);
  const oh = Math.max(...rng.map((b) => b.h));
  for (let k = nRange; k < bars.length; k++) {
    const b = bars[k]!;
    if (b.c > oh) {
      const [h, mi] = b.time.split(":").map(Number) as [number, number];
      const closeMin = h * 60 + mi + 5;
      const at = `${Math.floor(closeMin / 60) % 12 || 12}:${String(closeMin % 60).padStart(2, "0")}`;
      return { key: "orb", why: `The ${b.time} bar closed at ${b.c.toFixed(2)}, above the ${nRange * 5}-minute range high ${oh.toFixed(2)} (at ${at}).` };
    }
  }
  return null;
}
