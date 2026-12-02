// Parity: the TypeScript Time Machine must give the same numbers as the original
// trader-timemachine/timemachine.py on the same bars and seed. expected-python.jsonl was
// produced by running the Python tool with --offline on fixtures/synthetic-60d5m.json
// (synthetic random-walk bars, generated for this test only).
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { runStockPlan, type StockPlan } from "@/lib/timemachine/engine";
import { nyParts, sessionOf } from "@/lib/time";
import type { Bar } from "@/types/market";

const dir = path.join(__dirname, "fixtures");
const chart = JSON.parse(readFileSync(path.join(dir, "synthetic-60d5m.json"), "utf8"));
const res = chart.chart.result[0];
const q = res.indicators.quote[0];
const bars: Bar[] = res.timestamp.map((ts: number, i: number) => {
  const p = nyParts(ts * 1000);
  return { t: ts * 1000, date: p.date, time: p.time, o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i], v: q.volume[i], session: sessionOf(p.minutes) };
});
const asOf = (res.meta.regularMarketTime as number) * 1000;
const expected = readFileSync(path.join(dir, "expected-python.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

const base: StockPlan = { symbol: "TEST", side: "buy", date: "2026-10-13", entry: 124.61, stop: 123.8, target: 126.23, entry_bar: 8, setup: "orb", or_minutes: 15, stop_rule: "auto" };
const cases: [StockPlan, { seed: number; window?: number; untilMin?: number }][] = [
  [base, { seed: 19 }],
  [{ ...base, target: 125.42 }, { seed: 7, window: 1, untilMin: 15 * 60 }],
  [{ ...base, side: "sell", stop: 125.4, target: 123.03 }, { seed: 19 }],
];

describe("timemachine parity with timemachine.py", () => {
  cases.forEach(([plan, opts], i) => {
    test(`case ${i + 1}: ${plan.side} seed ${opts.seed}`, () => {
      const out = runStockPlan(bars, plan, asOf, opts);
      const e = expected[i];
      for (const k of ["p_target", "p_stop", "p_neither", "p_green", "median_close", "p5_close", "p95_close", "avg_R", "r_at_target", "pool_sessions"]) {
        expect((out.mc as unknown as Record<string, number>)[k], k).toBe(e[k]);
      }
      expect(out.mc.hist).toEqual(e.hist);
      expect(out.mc.bands[5]).toEqual(e.band0);
      expect(out.verdict).toBe(e.verdict);
      expect(out.verdict_notes).toEqual(e.notes);
      expect(out.history?.triggered).toBe(e.history.triggered);
      expect(out.history?.target).toBe(e.history.target);
      expect(out.history?.stop).toBe(e.history.stop);
      expect(out.history?.avg_R).toBe(e.history.avg_R);
    });
  });
});
