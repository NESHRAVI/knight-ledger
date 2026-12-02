// Time Machine: the app's only probability engine.
//
// Part 1 is a line-for-line TypeScript port of trader-timemachine/timemachine.py
// (github.com/Jakeschincariol/day-trader-skill, MIT). Same pool, same slot window, same
// stop-before-target rule, same verdict thresholds, and the same random draws: PyRandom is
// CPython's Mersenne Twister, so a seed gives the numbers the Python tool gives on the same bars.
//
// Part 2 extends the same replay idea to option positions held for more than one session.
// Porting differences are listed in README "Time Machine port notes" and at each function.

import { PyRandom } from "@/lib/random";
import type { Bar } from "@/types/market";
import { MULTIPLIER, extremes, directionOf, pnl as positionPnl, type Position } from "@/lib/options/strategy";
import { intrinsic } from "@/lib/options/blackScholes";

export const SESSION_BARS = 78; // 9:30 to 16:00 in 5-minute bars
export const OPEN_MIN = 9 * 60 + 30;
export const MIN_SESSIONS = 20;
export const SAMPLE_PATHS = 160;
export const BAND_PATHS = 2000;
export const BAND_Q = [0.05, 0.25, 0.5, 0.75, 0.95] as const;
export const HIST_BINS = 24;
export const COIN_FLIP = 0.05;
export const STRONG = 0.15;
export const MANY_NEITHER = 0.4;

export class TMError extends Error {}

export interface Bar5 {
  date: string;
  slot: number;
  start: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type Session = [date: string, bars: Bar5[]];
type Ratio = readonly [number, number, number, number];

/** CPython round(x, nd): correctly rounded, ties to even. */
export function pyRound(x: number, nd = 0): number {
  const m = 10 ** nd;
  const s = x * m;
  if (Number.isInteger(s * 2) && !Number.isInteger(s)) {
    const f = Math.floor(s);
    return (f % 2 === 0 ? f : f + 1) / m;
  }
  return Number(x.toFixed(nd));
}

function mean(xs: number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

export function clock12(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function clock24(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- data (parse_bars, split_sessions, full_sessions)

/** Regular-session 5-minute bars only, on the 5-minute grid, completed before `asOf`. */
export function toBar5(bars: Bar[], asOf: number): Bar5[] {
  const out = new Map<number, Bar5>();
  for (const b of bars) {
    if (![b.o, b.h, b.l, b.c].every((x) => Number.isFinite(x))) continue;
    const mins = +b.time.slice(0, 2) * 60 + +b.time.slice(3, 5) - OPEN_MIN;
    if (mins < 0 || mins >= SESSION_BARS * 5 || mins % 5) continue;
    if (b.t + 300_000 > asOf) continue; // not complete yet: a live bar is never used
    out.set(b.t, { date: b.date, slot: mins / 5, start: b.time, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v });
  }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

export function splitSessions(bars: Bar5[]): Map<string, Map<number, Bar5>> {
  const days = new Map<string, Map<number, Bar5>>();
  for (const b of bars) {
    if (!days.has(b.date)) days.set(b.date, new Map());
    days.get(b.date)!.set(b.slot, b);
  }
  return days;
}

export function fullSessions(days: Map<string, Map<number, Bar5>>, before: string) {
  const full: Session[] = [];
  const short: { date: string; bars: number }[] = [];
  for (const d of [...days.keys()].sort()) {
    if (d >= before) continue;
    const s = days.get(d)!;
    if (s.size === SESSION_BARS) full.push([d, Array.from({ length: SESSION_BARS }, (_, i) => s.get(i)!)]);
    else short.push({ date: d, bars: s.size });
  }
  return { full, short };
}

// ---------------------------------------------------------------- the simulation (sim.py)

/** pool[i] = every past session's bar i as (o, h, l, c) / bar i-1's close, in date order. */
export function buildPool(sessions: Session[]): Ratio[][] {
  const pool: Ratio[][] = Array.from({ length: SESSION_BARS }, () => []);
  for (const [, D] of sessions) {
    for (let i = 1; i < SESSION_BARS; i++) {
      const pc = D[i - 1]!.c;
      const b = D[i]!;
      pool[i]!.push([b.o / pc, b.h / pc, b.l / pc, b.c / pc]);
    }
  }
  return pool;
}

export function pct(a: number[], q: number): number {
  return a[Math.min(a.length - 1, Math.trunc(q * a.length))]!;
}

export interface StockMC {
  replays: number;
  seed: number;
  window: number;
  bars_left: number;
  p_target: number;
  p_stop: number;
  p_neither: number;
  p_green: number;
  median_close: number;
  p5_close: number;
  p95_close: number;
  avg_R: number;
  r_at_target: number;
  band_paths: number;
  bands: number[][];
  sample_paths: number[][];
  hist: { lo: number; hi: number; bins: number[] };
  until?: string;
}

/** Monte Carlo replays of bars k+1..last. Same draws and order as the reel's sim.py. */
export function simulate(
  pool: Ratio[][],
  entry: number,
  stop: number,
  target: number,
  k: number,
  last: number,
  replays = 10000,
  seed = 19,
  window = 2,
  side: "buy" | "sell" = "buy",
): StockMC {
  const long = side === "buy";
  const risk = long ? entry - stop : stop - entry;
  const rTarget = pyRound((long ? target - entry : entry - target) / risk, 4);
  const slot = (rng: PyRandom, i: number) =>
    window === 0 ? i : Math.min(SESSION_BARS - 1, Math.max(1, i + rng.randint(-window, window)));

  let rng = new PyRandom(seed);
  const outcomes: ("target" | "stop" | "close")[] = [];
  const closes: number[] = [];
  const paths: number[][] = [];
  for (let n = 0; n < replays; n++) {
    let p = entry;
    let outcome: "target" | "stop" | null = null;
    const keep = n < SAMPLE_PATHS;
    const path = [entry];
    for (let i = k + 1; i <= last; i++) {
      const [, h, l, c] = rng.choice(pool[slot(rng, i)]!);
      const hi = p * h;
      const lo = p * l;
      const cl = p * c;
      if (outcome === null) {
        if (long) {
          if (lo <= stop) outcome = "stop"; // both inside one bar: count the loss (conservative)
          else if (hi >= target) outcome = "target";
        } else {
          if (hi >= stop) outcome = "stop";
          else if (lo <= target) outcome = "target";
        }
      }
      p = cl;
      if (keep) path.push(pyRound(p, 2));
    }
    outcomes.push(outcome ?? "close");
    closes.push(p);
    if (keep) paths.push(path);
  }
  const cnt = { target: 0, stop: 0, close: 0 };
  for (const o of outcomes) cnt[o]++;
  let green = 0;
  const Rs: number[] = [];
  outcomes.forEach((o, idx) => {
    const p = closes[idx]!;
    if (o === "target" || (o === "close" && (long ? p > entry : p < entry))) green++;
    Rs.push(o === "target" ? rTarget : o === "stop" ? -1 : (long ? p - entry : entry - p) / risk);
  });
  const srt = [...closes].sort((a, b) => a - b);
  // percentile bands per bar for the fan chart: a second run of 2,000 paths, same seed
  rng = new PyRandom(seed);
  const allp: number[][] = [];
  for (let n = 0; n < BAND_PATHS; n++) {
    let p = entry;
    const path = [entry];
    for (let i = k + 1; i <= last; i++) {
      const [, , , c] = rng.choice(pool[slot(rng, i)]!);
      p = p * c;
      path.push(p);
    }
    allp.push(path);
  }
  const bands: number[][] = [];
  for (let j = 0; j < last - k + 1; j++) {
    const col = allp.map((pp) => pp[j]!).sort((a, b) => a - b);
    bands.push(BAND_Q.map((q) => pyRound(pct(col, q), 2)));
  }
  const lo_ = pct(srt, 0.01);
  const hi_ = pct(srt, 0.99);
  const W = (hi_ - lo_) / HIST_BINS;
  const bins = new Array<number>(HIST_BINS).fill(0);
  for (const c of srt) {
    const b = W > 0 ? Math.trunc((c - lo_) / W) : 0;
    if (b >= 0 && b < HIST_BINS) bins[b]!++;
  }
  return {
    replays,
    seed,
    window,
    bars_left: last - k,
    p_target: pyRound(cnt.target / replays, 4),
    p_stop: pyRound(cnt.stop / replays, 4),
    p_neither: pyRound(cnt.close / replays, 4),
    p_green: pyRound(green / replays, 4),
    median_close: pyRound(pct(srt, 0.5), 2),
    p5_close: pyRound(pct(srt, 0.05), 2),
    p95_close: pyRound(pct(srt, 0.95), 2),
    avg_R: pyRound(mean(Rs), 3),
    r_at_target: rTarget,
    band_paths: BAND_PATHS,
    bands,
    sample_paths: paths,
    hist: { lo: pyRound(lo_, 2), hi: pyRound(hi_, 2), bins },
  };
}

// ---------------------------------------------------------------- stop rules and the history replay

export function centsAway(x: number, long: boolean): number {
  const c = pyRound(x * 100, 4);
  return (long ? Math.floor(c) : Math.ceil(c)) / 100;
}

export function openingRange(D: Bar5[] | Map<number, Bar5>, n: number): [number, number] {
  const rows = Array.from({ length: n }, (_, i) => (D instanceof Map ? D.get(i)! : D[i]!));
  return [Math.max(...rows.map((b) => b.h)), Math.min(...rows.map((b) => b.l))];
}

export interface Rule {
  setup: "orb";
  or_minutes: number;
  stop_rule: "or_mid" | "or_low" | "or_high" | "pct";
  target_r: number;
  stop_pct?: number;
}

export function ruleStop(rule: Rule, oh: number, ol: number, entry: number, long: boolean): number {
  const r = rule.stop_rule;
  if (r === "or_mid") return centsAway((oh + ol) / 2, long);
  if (r === "or_low" || r === "or_high") return centsAway(long ? ol : oh, long);
  const frac = (rule.stop_pct ?? 0) / 100;
  return centsAway(long ? entry * (1 - frac) : entry * (1 + frac), long);
}

export interface HistoryTrade {
  date: string;
  time: string;
  entry: number;
  stop: number;
  target: number;
  outcome: "target" | "stop" | "close";
  R: number;
}

export function historyReplay(sessions: Session[], rule: Rule, last: number, side: "buy" | "sell" = "buy") {
  const long = side === "buy";
  const n = rule.or_minutes / 5;
  const trades: HistoryTrade[] = [];
  for (const [d, D] of sessions) {
    const [oh, ol] = openingRange(D, n);
    let kk: number | null = null;
    for (let i = n; i <= last; i++) {
      if (long ? D[i]!.c > oh : D[i]!.c < ol) {
        kk = i;
        break;
      }
    }
    if (kk === null) continue;
    const e = pyRound(D[kk]!.c, 2);
    const s = ruleStop(rule, oh, ol, e, long);
    const risk = long ? e - s : s - e;
    if (risk <= 0) continue;
    const t = long ? pyRound(e + rule.target_r * risk, 2) : pyRound(e - rule.target_r * risk, 2);
    let oc: "target" | "stop" | null = null;
    for (const b of D.slice(kk + 1, last + 1)) {
      if (long ? b.l <= s : b.h >= s) {
        oc = "stop";
        break;
      }
      if (long ? b.h >= t : b.l <= t) {
        oc = "target";
        break;
      }
    }
    const cl = D[last]!.c;
    const R = oc === "target" ? (long ? t - e : e - t) / risk : oc === "stop" ? -1 : (long ? cl - e : e - cl) / risk;
    trades.push({ date: d, time: clock12(OPEN_MIN + 5 * (kk + 1)), entry: e, stop: s, target: t, outcome: oc ?? "close", R: pyRound(R, 2) });
  }
  return {
    sessions: sessions.length,
    triggered: trades.length,
    target: trades.filter((x) => x.outcome === "target").length,
    stop: trades.filter((x) => x.outcome === "stop").length,
    close: trades.filter((x) => x.outcome === "close").length,
    green: trades.filter((x) => x.R > 0).length,
    avg_R: trades.length ? pyRound(mean(trades.map((x) => x.R)), 3) : null,
    rule,
    trades,
  };
}

// ---------------------------------------------------------------- verdict

export function lean(mc: { p_target: number; p_stop: number; r_at_target?: number }): [number, number, number] | null {
  const pt = mc.p_target;
  const ps = mc.p_stop;
  if (pt + ps <= 0) return null;
  const r = mc.r_at_target || 1.0;
  const share = pt / (pt + ps);
  const even = 1 / (1 + r);
  return [share - even, share, even];
}

function fmtG(x: number): string {
  return String(Number(x.toPrecision(6)));
}

export function verdict(mc: { p_target: number; p_stop: number; r_at_target?: number }, untilLabel = "4:00 PM"): string {
  const pt = mc.p_target;
  const ps = mc.p_stop;
  const lv = lean(mc);
  if (lv === null) return `No replay reached the target or the stop by ${untilLabel}: the price at ${untilLabel} decides every one.`;
  const [d, share, even] = lv;
  const r = mc.r_at_target || 1.0;
  const oneR = Math.abs(r - 1.0) < 0.005;
  let head: string;
  if (Math.abs(d) < COIN_FLIP) head = oneR ? "Close to a coin flip" : "Close to break-even";
  else if (Math.abs(d) < STRONG) head = d > 0 ? "Leans toward the target" : "Leans toward the stop";
  else head = d > 0 ? "Strongly toward the target" : "Strongly toward the stop";
  const odds = `target first ${(100 * pt).toFixed(1)} % vs stop first ${(100 * ps).toFixed(1)} %`;
  if (oneR) return `${head}: ${odds}.`;
  return `${head}: at ${fmtG(pyRound(r, 2))}R the target has to come first in ${(100 * even).toFixed(0)} % of the replays that hit one side; it did in ${(100 * share).toFixed(0)} % (${odds}).`;
}

export function verdictNotes(mc: { p_target: number; p_stop: number; p_neither: number; avg_R: number; r_at_target?: number }, untilLabel = "4:00 PM"): string[] {
  const notes: string[] = [];
  const lv = lean(mc);
  if (mc.p_neither > MANY_NEITHER && lv !== null) {
    notes.push(`${(100 * mc.p_neither).toFixed(1)} % of the replays hit neither by ${untilLabel}; the price at ${untilLabel} decides those.`);
  }
  const avg = mc.avg_R;
  if (lv && Math.abs(lv[0]) >= COIN_FLIP && avg !== 0 && avg > 0 !== lv[0] > 0) {
    notes.push(`Average R is ${avg >= 0 ? "+" : ""}${avg.toFixed(3)} all the same: the replays that hit neither pull it the other way.`);
  }
  return notes;
}

// ---------------------------------------------------------------- the stock-plan run (time_machine)

export interface StockPlan {
  symbol: string;
  side: "buy" | "sell";
  date: string;
  entry: number;
  stop: number;
  target: number;
  /** index of the entry bar (the bar whose close is the entry) */
  entry_bar: number;
  setup: string;
  or_minutes: number;
  stop_rule: "auto" | "or_mid" | "or_low" | "or_high" | "pct";
}

export function resolveRule(plan: StockPlan, entryDay: Map<number, Bar5>): Rule | null {
  if (plan.setup.toLowerCase() !== "orb") return null;
  const long = plan.side === "buy";
  const n = plan.or_minutes / 5;
  const risk = long ? plan.entry - plan.stop : plan.stop - plan.entry;
  const targetR = pyRound((long ? plan.target - plan.entry : plan.entry - plan.target) / risk, 2);
  const rule: Rule = {
    setup: "orb",
    or_minutes: plan.or_minutes,
    stop_rule: "pct",
    target_r: targetR,
    stop_pct: pyRound((100 * pyRound(risk, 2)) / plan.entry, 4),
  };
  const far = long ? "or_low" : "or_high";
  if (plan.stop_rule === "auto") {
    if (Array.from({ length: n }, (_, i) => entryDay.has(i)).every(Boolean)) {
      const [oh, ol] = openingRange(entryDay, n);
      if (Math.abs(centsAway((oh + ol) / 2, long) - plan.stop) < 0.005) rule.stop_rule = "or_mid";
      else if (Math.abs(centsAway(long ? ol : oh, long) - plan.stop) < 0.005) rule.stop_rule = far;
    }
  } else if (plan.stop_rule === "or_mid" || plan.stop_rule === far) {
    rule.stop_rule = plan.stop_rule;
  }
  if (rule.stop_rule !== "pct") delete rule.stop_pct;
  return rule;
}

export function runStockPlan(bars: Bar[], plan: StockPlan, asOf: number, opts: { replays?: number; seed?: number; window?: number; untilMin?: number } = {}) {
  const replays = opts.replays ?? 10000;
  const seed = opts.seed ?? 19;
  const window = opts.window ?? 2;
  const b5 = toBar5(bars, asOf);
  if (!b5.length) throw new TMError(`no complete 5-minute bars for ${plan.symbol} in the data`);
  const k = plan.entry_bar;
  const untilMin = opts.untilMin ?? 16 * 60;
  const last = (untilMin - OPEN_MIN) / 5 - 1;
  if (last <= k) throw new TMError("the until time leaves nothing to replay after the entry");
  const days = splitSessions(b5);
  const entryDay = days.get(plan.date) ?? new Map<number, Bar5>();
  if (!entryDay.has(k)) throw new TMError(`the entry is not in the data: no complete bar ${k} on ${plan.date} for ${plan.symbol}`);
  const { full: sessions, short } = fullSessions(days, plan.date);
  if (sessions.length < MIN_SESSIONS) {
    throw new TMError(`only ${sessions.length} full session(s) of ${plan.symbol} before ${plan.date} in the data; the time machine needs at least ${MIN_SESSIONS}`);
  }
  const pool = buildPool(sessions);
  const mc = simulate(pool, plan.entry, plan.stop, plan.target, k, last, replays, seed, window, plan.side);
  const rule = resolveRule(plan, entryDay);
  const history = rule ? historyReplay(sessions, rule, last, plan.side) : null;
  const until = clock12(untilMin);
  return {
    mc: { ...mc, until: clock24(untilMin), pool_sessions: sessions.length, pool_from: sessions[0]![0], pool_to: sessions[sessions.length - 1]![0] },
    history,
    verdict: verdict(mc, until),
    verdict_notes: verdictNotes(mc, until),
    short_sessions_left_out: short,
  };
}

// ================================================================ Part 2: option positions

export interface OptionRunInput {
  bars: Bar[]; // 5-minute bars (Tradier time & sales), several weeks
  asOf: number;
  today: string; // New York date
  marketOpen: boolean;
  S0: number;
  position: Position;
  r: number;
  q?: number;
  /** trading sessions after today until expiry (0 = expires today) */
  sessionsToExpiry: number;
  /** trader-exit bracket on the position P/L in dollars */
  targetPnl: number;
  stopPnl: number;
  replays?: number;
  seed?: number;
  window?: number;
  /** sessions simulated bar by bar before switching to whole-session draws */
  intradaySessions?: number;
  /** which leg P(ITM) refers to */
  primaryLeg?: number;
}

type Step = { kind: "bar"; slot: number } | { kind: "day" };

export interface OptionRunResult {
  replays: number;
  seed: number;
  window: number;
  poolSessions: number;
  poolFrom: string;
  poolTo: string;
  steps: number;
  barSteps: number;
  daySteps: number;
  pop: number;
  pItm: number;
  pTouch: number;
  touchLevel: number;
  touchLabel: string;
  ev: number;
  evManaged: number;
  pnlPct: { p10: number; p25: number; p50: number; p75: number; p90: number };
  pTarget: number;
  pStop: number;
  pNeither: number;
  targetPnl: number;
  stopPnl: number;
  rAtTarget: number;
  verdict: string;
  verdictNotes: string[];
  priceAtExpiry: { p5: number; p10: number; p25: number; p50: number; p75: number; p90: number; p95: number };
  /** underlying percentile bands per step: [p5, p10, p25, p50, p75, p90, p95] */
  cone: number[][];
  coneLabels: string[];
  hist: { lo: number; hi: number; bins: number[] };
  history: OptionHistory;
  notes: string[];
}

export interface OptionHistory {
  needed: number;
  available: number;
  replayed: number;
  wins: number;
  target: number;
  stop: number;
  neither: number;
  avgPnl: number | null;
  rows: { date: string; pnl: number; outcome: "target" | "stop" | "neither" }[];
  note: string | null;
}

/** Underlying price where the position P/L crosses `level` at T years left, or +/-Infinity if never. */
function threshold(pos: Position, dir: 1 | -1, level: number, T: number, r: number, q: number, S0: number): number {
  const f = (S: number) => positionPnl(pos, S, T, r, q) - level;
  let lo = S0 * 0.02;
  let hi = S0 * 6;
  // P/L rises with S when dir = +1; find the crossing
  const flo = f(lo);
  const fhi = f(hi);
  if (dir === 1) {
    if (flo >= 0) return -Infinity; // already at or beyond the level everywhere
    if (fhi < 0) return Infinity;
  } else {
    if (fhi >= 0) return Infinity;
    if (flo < 0) return -Infinity;
  }
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    const fm = f(m);
    if (dir === 1 ? fm >= 0 : fm < 0) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
}

export function runOptionPlan(input: OptionRunInput): OptionRunResult {
  const replays = input.replays ?? 10000;
  const seed = input.seed ?? 19;
  const window = input.window ?? 2;
  const q = input.q ?? 0;
  const r = input.r;
  const pos = input.position;
  const notes: string[] = [];

  const b5 = toBar5(input.bars, input.asOf);
  const days = splitSessions(b5);
  const { full: sessions } = fullSessions(days, input.today);
  if (sessions.length < MIN_SESSIONS) {
    throw new TMError(`only ${sessions.length} full 5-minute sessions before ${input.today}; the time machine needs at least ${MIN_SESSIONS}`);
  }
  const pool = buildPool(sessions);
  // Extension: slot 0 as (o, h, l, c) / the previous full session's close, so replays can cross the overnight gap.
  const pool0: Ratio[] = [];
  const dayPool: Ratio[] = [];
  for (let i = 1; i < sessions.length; i++) {
    const pc = sessions[i - 1]![1][SESSION_BARS - 1]!.c;
    const D = sessions[i]![1];
    const b = D[0]!;
    pool0.push([b.o / pc, b.h / pc, b.l / pc, b.c / pc]);
    dayPool.push([D[0]!.o / pc, Math.max(...D.map((x) => x.h)) / pc, Math.min(...D.map((x) => x.l)) / pc, D[SESSION_BARS - 1]!.c / pc]);
  }

  // The steps from now to the expiry close.
  const todayDay = days.get(input.today);
  let k = -1; // last completed bar today; -1 = start at the next open
  if (input.marketOpen && todayDay?.size) k = Math.max(...todayDay.keys());
  const intradaySessions = input.intradaySessions ?? 5;
  const steps: Step[] = [];
  const labels: string[] = [];
  let futureSessions = input.sessionsToExpiry;
  if (k >= 0) {
    for (let i = k + 1; i < SESSION_BARS; i++) {
      steps.push({ kind: "bar", slot: i });
      labels.push(`Today ${clock12(OPEN_MIN + 5 * (i + 1))}`);
    }
  } else if (!input.marketOpen && futureSessions === 0) {
    throw new TMError("this contract has no session left before it expires");
  }
  // When the market is closed, today's session is over (or never ran): the first future session is the next one.
  let barSessionsLeft = intradaySessions - (k >= 0 ? 1 : 0);
  for (let d = 1; d <= futureSessions; d++) {
    if (barSessionsLeft > 0) {
      for (let i = 0; i < SESSION_BARS; i++) {
        steps.push({ kind: "bar", slot: i });
        labels.push(`Day ${d} ${clock12(OPEN_MIN + 5 * (i + 1))}`);
      }
      barSessionsLeft--;
    } else {
      steps.push({ kind: "day" });
      labels.push(`Day ${d} close`);
    }
  }
  if (!steps.length) throw new TMError("nothing left to replay before expiry");
  if (steps.some((s) => s.kind === "day")) {
    notes.push(`Sessions after the first ${intradaySessions} are drawn as whole real sessions (open, high, low, close of one past day) to keep 10,000 replays fast.`);
  }

  // Bars left until the expiry close after each step, in 5-minute units; T in trading years.
  const barsAfter: number[] = new Array(steps.length);
  let acc = 0;
  for (let i = steps.length - 1; i >= 0; i--) {
    barsAfter[i] = acc;
    acc += steps[i]!.kind === "bar" ? 1 : SESSION_BARS;
  }
  const Tof = (bars: number) => bars / (SESSION_BARS * 252);

  const dir = directionOf(pos);
  const { maxProfit } = extremes(pos);
  const cost = pos.legs.reduce((s, l) => s + l.dir * l.premium, 0) * MULTIPLIER * pos.contracts;
  const touchLevel = maxProfit !== null ? 0.5 * maxProfit : 0.5 * Math.abs(cost);
  const touchLabel = maxProfit !== null ? "50% of max profit" : "+50% of the premium paid";
  const target = input.targetPnl;
  const stop = input.stopPnl;
  const thrTarget = barsAfter.map((b) => threshold(pos, dir, target, Tof(b), r, q, input.S0));
  const thrStop = barsAfter.map((b) => threshold(pos, dir, stop, Tof(b), r, q, input.S0));
  const thrTouch = barsAfter.map((b) => threshold(pos, dir, touchLevel, Tof(b), r, q, input.S0));

  const slotOf = (rng: PyRandom, i: number) =>
    window === 0 ? i : Math.min(SESSION_BARS - 1, Math.max(1, i + rng.randint(-window, window)));

  const rng = new PyRandom(seed);
  const finalS: number[] = new Array(replays);
  const finalPnl: number[] = new Array(replays);
  const managedPnl: number[] = new Array(replays);
  let nTarget = 0;
  let nStop = 0;
  let nTouch = 0;
  const bandEvery = Math.max(1, Math.floor(steps.length / 120));
  const bandIdx: number[] = [];
  for (let s = 0; s < steps.length; s += bandEvery) bandIdx.push(s);
  if (bandIdx[bandIdx.length - 1] !== steps.length - 1) bandIdx.push(steps.length - 1);
  const bandCols: number[][] = bandIdx.map(() => []);
  const primary = pos.legs[input.primaryLeg ?? 0]!;
  let itm = 0;

  for (let n = 0; n < replays; n++) {
    let p = input.S0;
    let outcome: "target" | "stop" | null = null;
    let touched = false;
    let bi = 0;
    const keep = n < BAND_PATHS;
    for (let s = 0; s < steps.length; s++) {
      const st = steps[s]!;
      let rt: Ratio;
      if (st.kind === "day") rt = rng.choice(dayPool);
      else if (st.slot === 0) rt = rng.choice(pool0);
      else rt = rng.choice(pool[slotOf(rng, st.slot)]!);
      const hi = p * rt[1];
      const lo = p * rt[2];
      const fav = dir === 1 ? hi : lo;
      const unfav = dir === 1 ? lo : hi;
      if (outcome === null) {
        if (dir === 1 ? unfav <= thrStop[s]! : unfav >= thrStop[s]!) outcome = "stop";
        else if (dir === 1 ? fav >= thrTarget[s]! : fav <= thrTarget[s]!) outcome = "target";
      }
      if (!touched && (dir === 1 ? fav >= thrTouch[s]! : fav <= thrTouch[s]!)) touched = true;
      p = p * rt[3];
      if (keep && s === bandIdx[bi]) {
        bandCols[bi]!.push(p);
        bi++;
      }
    }
    const pl = positionPnl(pos, p, 0, r, q);
    finalS[n] = p;
    finalPnl[n] = pl;
    managedPnl[n] = outcome === "target" ? target : outcome === "stop" ? stop : pl;
    if (outcome === "target") nTarget++;
    else if (outcome === "stop") nStop++;
    if (touched) nTouch++;
    if (intrinsic(primary.type, p, primary.strike) > 0) itm++;
  }

  const sortedPnl = [...finalPnl].sort((a, b) => a - b);
  const sortedS = [...finalS].sort((a, b) => a - b);
  const pop = finalPnl.filter((x) => x > 0).length / replays;
  const lo_ = pct(sortedPnl, 0.01);
  const hi_ = pct(sortedPnl, 0.99);
  const W = (hi_ - lo_) / HIST_BINS;
  const bins = new Array<number>(HIST_BINS).fill(0);
  for (const x of sortedPnl) {
    const b = W > 0 ? Math.trunc((x - lo_) / W) : 0;
    if (b >= 0 && b < HIST_BINS) bins[b]!++;
    else if (b === HIST_BINS) bins[HIST_BINS - 1]!++;
  }
  const cone = bandCols.map((col) => {
    const c = col.sort((a, b) => a - b);
    return [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95].map((qq) => pyRound(pct(c, qq), 2));
  });
  const rAtTarget = pyRound(target / Math.abs(stop), 4);
  const mcLike = {
    p_target: nTarget / replays,
    p_stop: nStop / replays,
    p_neither: (replays - nTarget - nStop) / replays,
    avg_R: mean(managedPnl) / Math.abs(stop),
    r_at_target: rAtTarget,
  };

  const history = optionHistory(sessions, k, steps.length, futureSessions, input, pos, dir, target, stop);
  if (futureSessions > 0 && k < 0 && input.marketOpen) notes.push("Today's bars were not available, so replays start at the next open.");
  notes.push("Implied volatility is held constant along each replay. Holidays are not removed from the session count.");

  return {
    replays,
    seed,
    window,
    poolSessions: sessions.length,
    poolFrom: sessions[0]![0],
    poolTo: sessions[sessions.length - 1]![0],
    steps: steps.length,
    barSteps: steps.filter((s) => s.kind === "bar").length,
    daySteps: steps.filter((s) => s.kind === "day").length,
    pop,
    pItm: itm / replays,
    pTouch: nTouch / replays,
    touchLevel,
    touchLabel,
    ev: mean(finalPnl),
    evManaged: mean(managedPnl),
    pnlPct: { p10: pct(sortedPnl, 0.1), p25: pct(sortedPnl, 0.25), p50: pct(sortedPnl, 0.5), p75: pct(sortedPnl, 0.75), p90: pct(sortedPnl, 0.9) },
    pTarget: mcLike.p_target,
    pStop: mcLike.p_stop,
    pNeither: mcLike.p_neither,
    targetPnl: target,
    stopPnl: stop,
    rAtTarget,
    verdict: verdict(mcLike, "expiry"),
    verdictNotes: verdictNotes(mcLike, "expiry"),
    priceAtExpiry: {
      p5: pct(sortedS, 0.05),
      p10: pct(sortedS, 0.1),
      p25: pct(sortedS, 0.25),
      p50: pct(sortedS, 0.5),
      p75: pct(sortedS, 0.75),
      p90: pct(sortedS, 0.9),
      p95: pct(sortedS, 0.95),
    },
    cone,
    coneLabels: bandIdx.map((i) => labels[i]!),
    hist: { lo: lo_, hi: hi_, bins },
    history,
    notes,
  };
}

/**
 * Every past occurrence of the same entry: start at the same bar of the day in each past
 * session, scale that real path to today's price, and hold it through the same number of
 * sessions to expiry. Only sessions with enough real bars after them can be replayed.
 */
function optionHistory(
  sessions: Session[],
  k: number,
  _steps: number,
  futureSessions: number,
  input: OptionRunInput,
  pos: Position,
  dir: 1 | -1,
  target: number,
  stop: number,
): OptionHistory {
  const needed = futureSessions + (k >= 0 ? 1 : 0);
  const out: OptionHistory = { needed, available: sessions.length, replayed: 0, wins: 0, target: 0, stop: 0, neither: 0, avgPnl: null, rows: [], note: null };
  const r = input.r;
  const q = input.q ?? 0;
  const totalBars = (k >= 0 ? SESSION_BARS - 1 - k : 0) + futureSessions * SESSION_BARS;
  for (let i = 0; i + needed <= sessions.length; i++) {
    // the path: rest of session i from bar k+1 (if starting intraday), then the next sessions in full
    const bars: Bar5[] = [];
    let anchor: number;
    if (k >= 0) {
      const D = sessions[i]![1];
      anchor = D[k]!.c;
      bars.push(...D.slice(k + 1));
      for (let j = 1; j <= futureSessions; j++) bars.push(...sessions[i + j]![1]);
    } else {
      if (i === 0) continue; // need the previous close as the anchor
      anchor = sessions[i - 1]![1][SESSION_BARS - 1]!.c;
      for (let j = 0; j < futureSessions; j++) bars.push(...sessions[i + j]![1]);
    }
    if (!bars.length) continue;
    const scale = input.S0 / anchor;
    let outcome: "target" | "stop" | null = null;
    for (let b = 0; b < bars.length && outcome === null; b++) {
      const T = (totalBars - b - 1) / (SESSION_BARS * 252);
      const hi = bars[b]!.h * scale;
      const lo = bars[b]!.l * scale;
      const plFav = positionPnl(pos, dir === 1 ? hi : lo, T, r, q);
      const plUnfav = positionPnl(pos, dir === 1 ? lo : hi, T, r, q);
      if (plUnfav <= stop) outcome = "stop";
      else if (plFav >= target) outcome = "target";
    }
    const finalS = bars[bars.length - 1]!.c * scale;
    const pl = positionPnl(pos, finalS, 0, r, q);
    out.replayed++;
    if (pl > 0) out.wins++;
    if (outcome === "target") out.target++;
    else if (outcome === "stop") out.stop++;
    else out.neither++;
    out.rows.push({ date: sessions[i]![0], pnl: pl, outcome: outcome ?? "neither" });
  }
  if (out.replayed) out.avgPnl = mean(out.rows.map((x) => x.pnl));
  else out.note = `This contract needs ${needed} consecutive sessions of 5-minute bars after each start; the lookback holds ${sessions.length}. See the expiry backtest for longer holds.`;
  return out;
}
