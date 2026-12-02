/**
 * Options mode of the trader-timemachine port: the single probability engine behind the simulator
 * (Feature 2) and the Trade Probability Panel (Feature 3).
 *
 * Same method as timemachine.py (see core.ts): every 5-minute bar of the holding period is drawn whole
 * from the underlying's own recent full sessions at the same time of day (+- window bars), using the
 * same CPython-compatible seeded RNG and draw order (slot via randint, then bar via choice). Porting
 * differences (all documented in the README):
 *   1. The holding period spans several sessions (now -> expiry close), not the rest of one day.
 *   2. Bar 0 of each new session is drawn from an extra "overnight" pool: day N open/high/low/close
 *      over day N-1's close, built from consecutive full sessions. The Python never crosses a night.
 *   3. Target/stop are option P&L levels. They are mapped to underlying price thresholds once per
 *      session with Black-Scholes at that session's close (constant IV), then checked per bar
 *      against bar highs/lows, stop first (the conservative call, as in the Python).
 *   4. The history replay uses daily bars (2y) and re-runs the same holding period from every past
 *      day, because 60 days of 5-min bars hold too few multi-day windows.
 */
import { PythonRandom } from "@/lib/random/pythonRandom";
import { CLOSE_MIN, EARLY_MIN, NYSE_EARLY_CLOSE, OPEN_MIN, easternOffset, toEastern, tradingDaysBetween, isTradingDay } from "@/lib/time/eastern";
import { SESSION_BARS, buildPool, fullSessions, parseBars, pct, splitSessions, MIN_SESSIONS, TMError, type Pool, type PoolBar, type Session } from "./core";
import { criticalSpot, isItm, payoffAtExpiry, primaryLeg, strategyStats, yearsUntil, type Strategy } from "@/lib/options/strategy";
import type { ChartPoint, YahooChartResult } from "@/types/market";

export interface OptionsSimInput {
  strategy: Strategy;
  spot: number;
  rate: number;
  /** Profit target as a fraction of max profit (or of the debit when max profit is unbounded). */
  targetFrac: number;
  /** Stop as a fraction of max loss (or of the debit). */
  stopFrac: number;
  replays: number;
  seed: number;
  window: number;
  nowMs: number;
  intraday: YahooChartResult;
  daily: ChartPoint[];
  /** Remove the pool's average drift per bar slot, so replays carry the recent volatility but not the recent trend. */
  detrend?: boolean;
}

export interface DayPlan {
  date: string;
  firstSlot: number;
  lastSlot: number;
  closeMs: number;
  sTarget: number;
  sStop: number;
  sTouch: number;
}

export interface OptionsSimResult {
  replays: number;
  seed: number;
  window: number;
  sessions: number;
  barsSimulated: number;
  poolSessions: number;
  poolFrom: string;
  poolTo: string;
  /** Average log return of one full session in the replay pool (before any detrending). */
  poolDriftPerSession: number;
  detrended: boolean;
  targetPnl: number;
  stopPnl: number;
  touchPnl: number;
  maxProfit: number | null;
  maxLoss: number | null;
  breakevens: number[];
  pProfit: number;
  pItm: number;
  pTouch50: number;
  pTargetFirst: number;
  pStopFirst: number;
  pNeither: number;
  expectedValue: number;
  pnlPercentiles: { p10: number; p25: number; p50: number; p75: number; p90: number };
  pricePercentiles: { p10: number; p25: number; p50: number; p75: number; p90: number };
  hist: { lo: number; hi: number; bins: number[] };
  cone: { date: string; q: number[] }[];
  samplePaths: number[][];
  history: OptionsHistory;
  days: DayPlan[];
  elapsedMs: number;
}

export interface OptionsHistory {
  windows: number;
  wins: number;
  winRate: number | null;
  avgPnl: number | null;
  target: number;
  stop: number;
  neither: number;
  from: string | null;
  to: string | null;
}

export const CONE_Q = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95] as const;
const HIST_BINS = 30;
const SAMPLE = 40;

/** Day N's first bar over day N-1's close, from consecutive full sessions. */
export function buildOvernightPool(sessions: Session[]): PoolBar[] {
  const out: PoolBar[] = [];
  for (let i = 1; i < sessions.length; i++) {
    const pc = sessions[i - 1][1][SESSION_BARS - 1].c;
    const b = sessions[i][1][0];
    out.push([b.o / pc, b.h / pc, b.l / pc, b.c / pc]);
  }
  return out;
}

export function sessionCloseMs(date: string): number {
  const closeMin = NYSE_EARLY_CLOSE[date] ? EARLY_MIN : CLOSE_MIN;
  const midnight = Date.parse(`${date}T00:00:00Z`);
  return midnight + closeMin * 60_000 - easternOffset(midnight + 17 * 3600_000) * 3600_000;
}

/** The sessions and bar slots the replay walks: the rest of today (if open) plus every session to expiry. */
export function holdingPlan(nowMs: number, expiryDate: string): { date: string; firstSlot: number; lastSlot: number; closeMs: number }[] {
  const now = toEastern(nowMs);
  const out: { date: string; firstSlot: number; lastSlot: number; closeMs: number }[] = [];
  const lastSlotOf = (d: string) => ((NYSE_EARLY_CLOSE[d] ? EARLY_MIN : CLOSE_MIN) - OPEN_MIN) / 5 - 1;
  if (isTradingDay(now.date) && now.date <= expiryDate) {
    const mins = now.hour * 60 + now.minute;
    const lastSlot = lastSlotOf(now.date);
    const completed = Math.floor((mins - OPEN_MIN) / 5);
    if (mins >= OPEN_MIN && completed <= lastSlot) {
      out.push({ date: now.date, firstSlot: Math.max(1, completed), lastSlot, closeMs: sessionCloseMs(now.date) });
    } else if (mins < OPEN_MIN) {
      out.push({ date: now.date, firstSlot: 0, lastSlot, closeMs: sessionCloseMs(now.date) });
    }
  }
  for (const d of tradingDaysBetween(now.date, expiryDate)) {
    out.push({ date: d, firstSlot: 0, lastSlot: lastSlotOf(d), closeMs: sessionCloseMs(d) });
  }
  return out.filter((d) => d.firstSlot <= d.lastSlot);
}

export function runOptionsTimeMachine(input: OptionsSimInput): OptionsSimResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { strategy: s, spot, rate: r, replays, seed, window, nowMs } = input;
  const expiryDate = toEastern(s.expiryMs).date;
  const { bars } = parseBars(input.intraday, nowMs);
  if (!bars.length) throw new TMError("no complete 5-minute bars in the data");
  const today = toEastern(nowMs).date;
  const { full: sessions } = fullSessions(splitSessions(bars), today);
  if (sessions.length < MIN_SESSIONS) throw new TMError(`only ${sessions.length} full sessions in the last 60 days; the time machine needs at least ${MIN_SESSIONS}`);
  let pool: Pool = buildPool(sessions);
  pool[0] = buildOvernightPool(sessions);
  const slotDrift = pool.map((entries) => (entries.length ? entries.reduce((a, b) => a + Math.log(b[3]), 0) / entries.length : 0));
  const poolDriftPerSession = slotDrift.reduce((a, b) => a + b, 0);
  if (input.detrend) {
    pool = pool.map((entries, i) => {
      const k = Math.exp(-slotDrift[i]);
      return entries.map(([o, h, l, c]) => [o * k, h * k, l * k, c * k] as const);
    });
  }

  const stats = strategyStats(s, spot);
  const debit = Math.abs(netPremiumDollars(s));
  const touchPnl = stats.maxProfit !== null ? 0.5 * stats.maxProfit : 0.5 * debit;
  const targetPnl = stats.maxProfit !== null ? input.targetFrac * stats.maxProfit : input.targetFrac * debit;
  const stopPnl = -(stats.maxLoss !== null ? input.stopFrac * stats.maxLoss : input.stopFrac * debit);
  const dir = stats.direction;
  const lo = spot * 0.05;
  const hi = spot * 5;

  const plan = holdingPlan(nowMs, expiryDate);
  if (!plan.length) throw new TMError("the expiry has passed or there is no session left before it");
  const days: DayPlan[] = plan.map((d) => {
    const T = yearsUntil(s.expiryMs, d.closeMs);
    return {
      ...d,
      sTarget: criticalSpot(s, targetPnl, T, r, dir, lo, hi),
      sStop: criticalSpot(s, stopPnl, T, r, dir, lo, hi),
      sTouch: criticalSpot(s, touchPnl, T, r, dir, lo, hi),
    };
  });

  const rng = new PythonRandom(seed);
  const slotOf = (i: number) =>
    window === 0 || i === 0 ? i : Math.min(SESSION_BARS - 1, Math.max(1, i + rng.randint(-window, window)));
  const finals = new Float64Array(replays);
  const pnls = new Float64Array(replays);
  const closesByDay: Float64Array[] = days.map(() => new Float64Array(replays));
  const sample: number[][] = [];
  let nTarget = 0;
  let nStop = 0;
  let nTouch = 0;
  let nItm = 0;
  let barsSimulated = 0;
  const leg = primaryLeg(s);

  for (let n = 0; n < replays; n++) {
    let p = spot;
    let outcome: 0 | 1 | 2 = 0;
    let touched = false;
    const path = n < SAMPLE ? [spot] : null;
    for (let d = 0; d < days.length; d++) {
      const day = days[d];
      for (let i = day.firstSlot; i <= day.lastSlot; i++) {
        const src = pool[slotOf(i)];
        const [, h, l, c] = src[rng.randbelow(src.length)];
        const bh = p * h;
        const bl = p * l;
        if (dir === 1) {
          if (outcome === 0) {
            if (bl <= day.sStop) outcome = 2;
            else if (bh >= day.sTarget) outcome = 1;
          }
          if (!touched && bh >= day.sTouch) touched = true;
        } else {
          if (outcome === 0) {
            if (bh >= day.sStop) outcome = 2;
            else if (bl <= day.sTarget) outcome = 1;
          }
          if (!touched && bl <= day.sTouch) touched = true;
        }
        p *= c;
      }
      closesByDay[d][n] = p;
      if (path) path.push(p);
    }
    if (n === 0) barsSimulated = days.reduce((a, d) => a + d.lastSlot - d.firstSlot + 1, 0);
    finals[n] = p;
    pnls[n] = payoffAtExpiry(s, p);
    if (outcome === 1) nTarget++;
    else if (outcome === 2) nStop++;
    if (touched) nTouch++;
    if (isItm(leg, p)) nItm++;
    if (path) sample.push(path);
  }

  let wins = 0;
  let sum = 0;
  for (let n = 0; n < replays; n++) {
    if (pnls[n] > 0) wins++;
    sum += pnls[n];
  }
  const sp = Float64Array.from(pnls).sort();
  const sf = Float64Array.from(finals).sort();
  const hlo = pct(sp, 0.01);
  const hhi = pct(sp, 0.99);
  const W = (hhi - hlo) / HIST_BINS;
  const bins = new Array<number>(HIST_BINS).fill(0);
  for (const v of sp) {
    const b = W > 0 ? Math.min(HIST_BINS - 1, Math.trunc((v - hlo) / W)) : 0;
    if (b >= 0 && v <= hhi) bins[b]++;
  }
  const q5 = (a: Float64Array) => ({ p10: pct(a, 0.1), p25: pct(a, 0.25), p50: pct(a, 0.5), p75: pct(a, 0.75), p90: pct(a, 0.9) });
  const cone = days.map((d, i) => {
    const col = closesByDay[i].sort();
    return { date: d.date, q: CONE_Q.map((q) => pct(col, q)) };
  });

  return {
    replays, seed, window, sessions: days.length, barsSimulated,
    poolSessions: sessions.length, poolFrom: sessions[0][0], poolTo: sessions[sessions.length - 1][0],
    poolDriftPerSession, detrended: Boolean(input.detrend),
    targetPnl, stopPnl, touchPnl,
    maxProfit: stats.maxProfit, maxLoss: stats.maxLoss, breakevens: stats.breakevens,
    pProfit: wins / replays, pItm: nItm / replays, pTouch50: nTouch / replays,
    pTargetFirst: nTarget / replays, pStopFirst: nStop / replays, pNeither: (replays - nTarget - nStop) / replays,
    expectedValue: sum / replays,
    pnlPercentiles: q5(sp), pricePercentiles: q5(sf),
    hist: { lo: hlo, hi: hhi, bins },
    cone, samplePaths: sample,
    history: historyReplayDaily(input.daily, s, spot, r, days.length, dir, targetPnl, stopPnl, lo, hi, nowMs),
    days,
    elapsedMs: (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0,
  };
}

function netPremiumDollars(s: Strategy): number {
  return s.legs.reduce((a, l) => a + l.qty * l.premium, 0) * 100 * s.contracts;
}

/**
 * Every historical occurrence of the same holding period: from each past day, scale the next H daily
 * bars to today's spot, check target/stop each day (stop first), and settle at expiry.
 * Windows overlap, so they are not independent trials (stated in the UI).
 */
function historyReplayDaily(daily: ChartPoint[], s: Strategy, spot: number, r: number, H: number, dir: 1 | -1,
  targetPnl: number, stopPnl: number, lo: number, hi: number, nowMs: number): OptionsHistory {
  const empty: OptionsHistory = { windows: 0, wins: 0, winRate: null, avgPnl: null, target: 0, stop: 0, neither: 0, from: null, to: null };
  if (daily.length < H + 2 || H < 1) return empty;
  const totalT = yearsUntil(s.expiryMs, nowMs);
  const levels = Array.from({ length: H }, (_, j) => {
    const T = Math.max(0, totalT * (1 - (j + 1) / H));
    return { t: criticalSpot(s, targetPnl, T, r, dir, lo, hi), st: criticalSpot(s, stopPnl, T, r, dir, lo, hi) };
  });
  let wins = 0;
  let sum = 0;
  let target = 0;
  let stop = 0;
  let windows = 0;
  for (let i = 0; i + H < daily.length; i++) {
    const base = daily[i].c;
    let outcome = 0;
    for (let j = 1; j <= H && outcome === 0; j++) {
      const b = daily[i + j];
      const bh = (spot * b.h) / base;
      const bl = (spot * b.l) / base;
      const L = levels[j - 1];
      if (dir === 1) outcome = bl <= L.st ? 2 : bh >= L.t ? 1 : 0;
      else outcome = bh >= L.st ? 2 : bl <= L.t ? 1 : 0;
    }
    const pnl = payoffAtExpiry(s, (spot * daily[i + H].c) / base);
    windows++;
    sum += pnl;
    if (pnl > 0) wins++;
    if (outcome === 1) target++;
    else if (outcome === 2) stop++;
  }
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  return {
    windows, wins, winRate: windows ? wins / windows : null, avgPnl: windows ? sum / windows : null,
    target, stop, neither: windows - target - stop,
    from: iso(daily[0].t), to: iso(daily[daily.length - 1 - H].t),
  };
}