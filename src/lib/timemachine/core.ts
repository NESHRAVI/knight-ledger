/**
 * trader-timemachine, ported to TypeScript.
 * Reference implementation: day-trader-skill/trader-timemachine/timemachine.py
 * (https://github.com/Jakeschincariol/day-trader-skill). Same algorithm, same random draws:
 * with the same chart data, plan and seed this module returns the same numbers as the Python
 * (verified by `npm run test:parity` against the skill's own TSLA fixture).
 */
import { PythonRandom } from "@/lib/random/pythonRandom";
import { CLOSE_MIN, EARLY_MIN, NYSE_EARLY_CLOSE, OPEN_MIN, clock12, clock24, toEastern } from "@/lib/time/eastern";
import type { YahooChartResult } from "@/types/market";

export const INTERVAL = 300;
export const SESSION_BARS = 78;
export const MIN_SESSIONS = 20;
export const SAMPLE_PATHS = 160;
export const BAND_PATHS = 2000;
export const BAND_Q = [0.05, 0.25, 0.5, 0.75, 0.95] as const;
export const HIST_BINS = 24;
const COIN_FLIP = 0.05;
const STRONG = 0.15;
const MANY_NEITHER = 0.4;

export class TMError extends Error {}

export interface Bar {
  date: string;
  slot: number;
  start: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type Session = [date: string, bars: Bar[]];
export type PoolBar = readonly [o: number, h: number, l: number, c: number];
export type Pool = PoolBar[][];
export type Side = "buy" | "sell";

/** Python `round(x, n)` on the exact binary value (ties are vanishingly rare for prices). */
export function pyRound(x: number, n: number): number {
  return Number(x.toFixed(n));
}

/** `pct(a, q)` = sorted a at index int(q * n). */
export function pct(sorted: ArrayLike<number>, q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}

export interface ParsedBars {
  bars: Bar[];
  dropped: { no_price: number; off_grid: number; not_complete: number; outside_hours: number };
}

/** Regular-session 5-min bars only, oldest first; same drop rules as `parse_bars`. */
export function parseBars(result: YahooChartResult, nowUtcMs: number): ParsedBars {
  const meta = result.meta ?? {};
  const stamps = result.timestamp ?? [];
  const q = result.indicators?.quote?.[0] ?? {};
  const cols = [q.open ?? [], q.high ?? [], q.low ?? [], q.close ?? [], q.volume ?? []];
  let asOf = nowUtcMs;
  const rmt = meta.regularMarketTime;
  if (typeof rmt === "number" && rmt * 1000 < asOf) asOf = rmt * 1000;
  const dropped = { no_price: 0, off_grid: 0, not_complete: 0, outside_hours: 0 };
  const byTs = new Map<number, Bar>();
  stamps.forEach((ts, i) => {
    const [o, h, l, c, v] = cols.map((col) => (i < col.length ? col[i] : null));
    if (ts == null || o == null || h == null || l == null || c == null) {
      dropped.no_price++;
      return;
    }
    const t = Math.trunc(ts);
    if (t % INTERVAL) {
      dropped.off_grid++;
      return;
    }
    const local = toEastern(t * 1000);
    const mins = local.hour * 60 + local.minute - OPEN_MIN;
    if (mins < 0 || mins >= SESSION_BARS * 5) {
      dropped.outside_hours++;
      return;
    }
    if ((t + INTERVAL) * 1000 > asOf) {
      dropped.not_complete++;
      return;
    }
    byTs.set(t, {
      date: local.date,
      slot: Math.floor(mins / 5),
      start: `${String(local.hour).padStart(2, "0")}:${String(local.minute).padStart(2, "0")}`,
      o, h, l, c, v: v ?? 0,
    });
  });
  const bars = [...byTs.keys()].sort((a, b) => a - b).map((t) => byTs.get(t)!);
  return { bars, dropped };
}

export function splitSessions(bars: Bar[]): Map<string, Map<number, Bar>> {
  const days = new Map<string, Map<number, Bar>>();
  for (const b of bars) {
    if (!days.has(b.date)) days.set(b.date, new Map());
    days.get(b.date)!.set(b.slot, b);
  }
  return days;
}

/** Full sessions (all 78 bars) strictly before `before`, oldest first, plus the short ones left out. */
export function fullSessions(days: Map<string, Map<number, Bar>>, before: string) {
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

/** pool[i] = every past session's bar i as (o, h, l, c) / bar i-1's close, in date order. */
export function buildPool(sessions: Session[]): Pool {
  const pool: Pool = Array.from({ length: SESSION_BARS }, () => []);
  for (const [, D] of sessions) {
    for (let i = 1; i < SESSION_BARS; i++) {
      const pc = D[i - 1].c;
      pool[i].push([D[i].o / pc, D[i].h / pc, D[i].l / pc, D[i].c / pc]);
    }
  }
  return pool;
}

export interface SimResult {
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
}

/** Monte Carlo replays of bars k+1..last. Same draws and order as the reel's sim.py. */
export function simulate(
  pool: Pool, entry: number, stop: number, target: number, k: number, last: number,
  replays = 10000, seed = 19, window = 2, side: Side = "buy",
): SimResult {
  const long = side === "buy";
  const risk = long ? entry - stop : stop - entry;
  const rTarget = pyRound((long ? target - entry : entry - target) / risk, 4);
  const slot = (rng: PythonRandom, i: number) =>
    window === 0 ? i : Math.min(SESSION_BARS - 1, Math.max(1, i + rng.randint(-window, window)));

  let rng = new PythonRandom(seed);
  const outcomes: ("target" | "stop" | "close")[] = new Array(replays);
  const closes = new Float64Array(replays);
  const paths: number[][] = [];
  for (let n = 0; n < replays; n++) {
    let p = entry;
    let outcome: "target" | "stop" | null = null;
    const keep = n < SAMPLE_PATHS;
    const path = keep ? [entry] : null;
    for (let i = k + 1; i <= last; i++) {
      const [, h, l, c] = rng.choice(pool[slot(rng, i)]);
      const hi = p * h;
      const lo = p * l;
      const cl = p * c;
      if (outcome === null) {
        if (long) {
          if (lo <= stop) outcome = "stop";
          else if (hi >= target) outcome = "target";
        } else if (hi >= stop) outcome = "stop";
        else if (lo <= target) outcome = "target";
      }
      p = cl;
      if (path) path.push(pyRound(p, 2));
    }
    outcomes[n] = outcome ?? "close";
    closes[n] = p;
    if (path) paths.push(path);
  }
  let cTarget = 0;
  let cStop = 0;
  let cClose = 0;
  let green = 0;
  let sumR = 0;
  for (let n = 0; n < replays; n++) {
    const o = outcomes[n];
    const p = closes[n];
    if (o === "target") cTarget++;
    else if (o === "stop") cStop++;
    else cClose++;
    if (o === "target" || (o === "close" && (long ? p > entry : p < entry))) green++;
    sumR += o === "target" ? rTarget : o === "stop" ? -1 : (long ? p - entry : entry - p) / risk;
  }
  const srt = Float64Array.from(closes).sort();

  rng = new PythonRandom(seed);
  const steps = last - k + 1;
  const cols: Float64Array[] = Array.from({ length: steps }, () => new Float64Array(BAND_PATHS));
  for (let n = 0; n < BAND_PATHS; n++) {
    let p = entry;
    cols[0][n] = entry;
    for (let i = k + 1, j = 1; i <= last; i++, j++) {
      const [, , , c] = rng.choice(pool[slot(rng, i)]);
      p = p * c;
      cols[j][n] = p;
    }
  }
  const bands = cols.map((col) => {
    const s = col.sort();
    return BAND_Q.map((qq) => pyRound(pct(s, qq), 2));
  });
  const lo = pct(srt, 0.01);
  const hi = pct(srt, 0.99);
  const W = (hi - lo) / HIST_BINS;
  const bins = new Array<number>(HIST_BINS).fill(0);
  for (const c of srt) {
    const b = W > 0 ? Math.trunc((c - lo) / W) : 0;
    if (b >= 0 && b < HIST_BINS) bins[b]++;
  }
  return {
    replays, seed, window, bars_left: last - k,
    p_target: pyRound(cTarget / replays, 4), p_stop: pyRound(cStop / replays, 4),
    p_neither: pyRound(cClose / replays, 4), p_green: pyRound(green / replays, 4),
    median_close: pyRound(pct(srt, 0.5), 2), p5_close: pyRound(pct(srt, 0.05), 2),
    p95_close: pyRound(pct(srt, 0.95), 2), avg_R: pyRound(sumR / replays, 3),
    r_at_target: rTarget, band_paths: BAND_PATHS, bands, sample_paths: paths,
    hist: { lo: pyRound(lo, 2), hi: pyRound(hi, 2), bins },
  };
}

// ------------------------------------------------------------------ stop rules and history replay

export type StopRule = "or_mid" | "or_low" | "or_high" | "pct";

export interface Rule {
  setup: "orb";
  or_minutes: number;
  stop_rule: StopRule;
  target_r: number;
  stop_pct?: number;
}

/** Round a stop to the cent, away from the entry: down for a buy, up for a sell. */
export function centsAway(x: number, long: boolean): number {
  const c = pyRound(x * 100, 4);
  return (long ? Math.floor(c) : Math.ceil(c)) / 100;
}

export function openingRange(D: Bar[] | Map<number, Bar>, n: number): [number, number] {
  const rows = Array.from({ length: n }, (_, i) => (D instanceof Map ? D.get(i)! : D[i]));
  return [Math.max(...rows.map((b) => b.h)), Math.min(...rows.map((b) => b.l))];
}

function ruleStop(rule: Rule, oh: number, ol: number, entry: number, long: boolean): number {
  if (rule.stop_rule === "or_mid") return centsAway((oh + ol) / 2, long);
  if (rule.stop_rule === "or_low" || rule.stop_rule === "or_high") return centsAway(long ? ol : oh, long);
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

export interface HistoryResult {
  sessions: number;
  triggered: number;
  target: number;
  stop: number;
  close: number;
  green: number;
  avg_R: number | null;
  rule: Rule | null;
  trades: HistoryTrade[];
  note?: string;
}

/** The plan's rule on every past full session (first close beyond the opening range = entry). */
export function historyReplay(sessions: Session[], rule: Rule, last: number, side: Side = "buy"): HistoryResult {
  const long = side === "buy";
  const n = rule.or_minutes / 5;
  const trades: HistoryTrade[] = [];
  for (const [d, D] of sessions) {
    const [oh, ol] = openingRange(D, n);
    let kk: number | null = null;
    for (let i = n; i <= last; i++) {
      if (long ? D[i].c > oh : D[i].c < ol) {
        kk = i;
        break;
      }
    }
    if (kk === null) continue;
    const e = pyRound(D[kk].c, 2);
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
    const cl = D[last].c;
    const R = oc === "target" ? (long ? t - e : e - t) / risk : oc === "stop" ? -1 : (long ? cl - e : e - cl) / risk;
    trades.push({ date: d, time: clock12(OPEN_MIN + 5 * (kk + 1)), entry: e, stop: s, target: t, outcome: oc ?? "close", R: pyRound(R, 2) });
  }
  const mean = trades.length ? trades.reduce((a, x) => a + x.R, 0) / trades.length : null;
  return {
    sessions: sessions.length, triggered: trades.length,
    target: trades.filter((x) => x.outcome === "target").length,
    stop: trades.filter((x) => x.outcome === "stop").length,
    close: trades.filter((x) => x.outcome === "close").length,
    green: trades.filter((x) => x.R > 0).length,
    avg_R: mean === null ? null : pyRound(mean, 3),
    rule, trades,
  };
}

// ------------------------------------------------------------------ plan, verdict, run

export interface Plan {
  symbol: string;
  side: Side;
  date: string;
  setup: string;
  entry: number;
  entry_bar: number;
  entry_time: string;
  stop: number;
  target: number;
  risk_per_share: number;
  target_r: number;
  or_minutes: number;
  stop_rule: "auto" | StopRule;
}

export interface PlanInput {
  symbol: string;
  side?: Side;
  date: string;
  entry: number;
  stop: number;
  target: number;
  entryBar: number;
  setup?: string;
  orMinutes?: number;
  stopRule?: "auto" | StopRule;
}

export function normalizePlan(raw: PlanInput): Plan {
  const side = raw.side ?? "buy";
  const long = side === "buy";
  const { entry, stop, target } = raw;
  if (![entry, stop, target].every((x) => Number.isFinite(x) && x > 0)) throw new TMError("entry, stop and target must be positive prices");
  if (long && !(stop < entry && entry < target)) throw new TMError(`a buy needs stop < entry < target (got stop ${stop}, entry ${entry}, target ${target})`);
  if (!long && !(target < entry && entry < stop)) throw new TMError(`a sell needs target < entry < stop (got target ${target}, entry ${entry}, stop ${stop})`);
  const k = raw.entryBar;
  if (!(k >= 0 && k <= SESSION_BARS - 2)) throw new TMError("the entry must close between 9:35 AM and 3:55 PM to leave bars to replay");
  const risk = long ? entry - stop : stop - entry;
  return {
    symbol: raw.symbol.toUpperCase(), side, date: raw.date, setup: raw.setup ?? "orb",
    entry, entry_bar: k, entry_time: clock12(OPEN_MIN + 5 * (k + 1)), stop, target,
    risk_per_share: pyRound(risk, 2),
    target_r: pyRound((long ? target - entry : entry - target) / risk, 2),
    or_minutes: raw.orMinutes ?? 15, stop_rule: raw.stopRule ?? "auto",
  };
}

export function resolveRule(plan: Plan, entryDay: Map<number, Bar>): Rule | null {
  if (plan.setup.toLowerCase() !== "orb") return null;
  const long = plan.side === "buy";
  const n = plan.or_minutes / 5;
  const rule: Rule = {
    setup: "orb", or_minutes: plan.or_minutes, stop_rule: plan.stop_rule === "auto" ? "pct" : plan.stop_rule,
    target_r: plan.target_r, stop_pct: pyRound((100 * plan.risk_per_share) / plan.entry, 4),
  };
  const far: StopRule = long ? "or_low" : "or_high";
  if (plan.stop_rule === "auto") {
    rule.stop_rule = "pct";
    if (Array.from({ length: n }, (_, i) => i).every((i) => entryDay.has(i))) {
      const [oh, ol] = openingRange(entryDay, n);
      if (Math.abs(centsAway((oh + ol) / 2, long) - plan.stop) < 0.005) rule.stop_rule = "or_mid";
      else if (Math.abs(centsAway(long ? ol : oh, long) - plan.stop) < 0.005) rule.stop_rule = far;
    }
  } else if ((rule.stop_rule === "or_low" || rule.stop_rule === "or_high") && rule.stop_rule !== far) {
    rule.stop_rule = "pct";
  } else if (rule.stop_rule !== "or_mid" && rule.stop_rule !== far) {
    rule.stop_rule = "pct";
  }
  if (rule.stop_rule !== "pct") delete rule.stop_pct;
  return rule;
}

export function lean(mc: Pick<SimResult, "p_target" | "p_stop" | "r_at_target">): [number, number, number] | null {
  const { p_target: pt, p_stop: ps } = mc;
  if (pt + ps <= 0) return null;
  const r = mc.r_at_target || 1;
  const share = pt / (pt + ps);
  const even = 1 / (1 + r);
  return [share - even, share, even];
}

export function verdict(mc: Pick<SimResult, "p_target" | "p_stop" | "r_at_target">, until = "4:00 PM"): string {
  const lv = lean(mc);
  if (!lv) return `No replay reached the target or the stop by ${until}: the price at ${until} decides every one.`;
  const [d, share, even] = lv;
  const r = mc.r_at_target || 1;
  const oneR = Math.abs(r - 1) < 0.005;
  let head: string;
  if (Math.abs(d) < COIN_FLIP) head = oneR ? "Close to a coin flip" : "Close to break-even";
  else if (Math.abs(d) < STRONG) head = d > 0 ? "Leans toward the target" : "Leans toward the stop";
  else head = d > 0 ? "Strongly toward the target" : "Strongly toward the stop";
  const odds = `target first ${(100 * mc.p_target).toFixed(1)} % vs stop first ${(100 * mc.p_stop).toFixed(1)} %`;
  if (oneR) return `${head}: ${odds}.`;
  return `${head}: at ${pyRound(r, 2)}R the target has to come first in ${(100 * even).toFixed(0)} % of the replays that hit one side; it did in ${(100 * share).toFixed(0)} % (${odds}).`;
}

export function verdictNotes(mc: SimResult, until = "4:00 PM"): string[] {
  const notes: string[] = [];
  const lv = lean(mc);
  if (mc.p_neither > MANY_NEITHER && lv) notes.push(`${(100 * mc.p_neither).toFixed(1)} % of the replays hit neither by ${until}; the price at ${until} decides those.`);
  if (lv && Math.abs(lv[0]) >= COIN_FLIP && mc.avg_R !== 0 && mc.avg_R > 0 !== lv[0] > 0) {
    notes.push(`Average R is ${mc.avg_R >= 0 ? "+" : ""}${mc.avg_R.toFixed(3)} all the same: the replays that hit neither pull it the other way.`);
  }
  return notes;
}

export interface TimeMachineDoc {
  plan: Plan;
  mc: SimResult & { until: string; pool_sessions: number; pool_from: string; pool_to: string; band_times: string[] };
  history: HistoryResult;
  verdict: string;
  verdict_notes: string[];
  warnings: string[];
  short_sessions_left_out: { date: string; bars: number }[];
  last_bar: string;
}

/** Chart result + plan -> the timemachine.json document (equity day-trade mode, exact port). */
export function timeMachine(result: YahooChartResult, plan: Plan, nowUtcMs: number, replays = 10000, seed = 19, window = 2): TimeMachineDoc {
  if (!(replays >= 1 && replays <= 1_000_000)) throw new TMError("replays must be between 1 and 1,000,000");
  const gran = result.meta?.dataGranularity;
  if (gran && gran !== "5m") throw new TMError(`the data has ${gran} bars; the time machine needs 5-minute bars`);
  const { bars } = parseBars(result, nowUtcMs);
  if (!bars.length) throw new TMError(`no complete 5-minute bars for ${plan.symbol} in the data`);
  const k = plan.entry_bar;
  const endMin = NYSE_EARLY_CLOSE[plan.date] ? EARLY_MIN : CLOSE_MIN;
  const last = (endMin - OPEN_MIN) / 5 - 1;
  const days = splitSessions(bars);
  const entryDay = days.get(plan.date) ?? new Map<number, Bar>();
  if (!entryDay.has(k)) throw new TMError(`the entry is not in the data: no complete bar closing ${plan.entry_time} on ${plan.date}`);
  const eb = entryDay.get(k)!;
  const warnings: string[] = [];
  if (!(eb.l - 0.01 <= plan.entry && plan.entry <= eb.h + 0.01)) warnings.push(`the plan's entry ${plan.entry.toFixed(2)} is outside that bar's range ${eb.l.toFixed(2)} to ${eb.h.toFixed(2)}`);
  const { full: sessions, short } = fullSessions(days, plan.date);
  if (sessions.length < MIN_SESSIONS) throw new TMError(`only ${sessions.length} full session(s) before ${plan.date}; the time machine needs at least ${MIN_SESSIONS}`);
  const pool = buildPool(sessions);
  const sim = simulate(pool, plan.entry, plan.stop, plan.target, k, last, replays, seed, window, plan.side);
  const rule = resolveRule(plan, entryDay);
  const history: HistoryResult = rule
    ? historyReplay(sessions, rule, last, plan.side)
    : { sessions: sessions.length, triggered: 0, target: 0, stop: 0, close: 0, green: 0, avg_R: null, rule: null, trades: [], note: `skipped: the history replay knows the opening-range breakout (orb) only` };
  const mc = {
    ...sim, until: clock24(endMin), pool_sessions: sessions.length, pool_from: sessions[0][0], pool_to: sessions[sessions.length - 1][0],
    band_times: Array.from({ length: last - k + 1 }, (_, j) => clock24(OPEN_MIN + 5 * (k + j + 1))),
  };
  const lb = bars[bars.length - 1];
  const until = clock12(endMin);
  return {
    plan: rule ? { ...plan, stop_rule: rule.stop_rule } : plan,
    mc, history, verdict: verdict(sim, until), verdict_notes: verdictNotes(sim, until), warnings,
    short_sessions_left_out: short, last_bar: `${lb.date} ${lb.start} ET`,
  };
}
