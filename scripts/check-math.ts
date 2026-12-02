/**
 * Sanity checks for the options and optimization math. Run: npm run test:math
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { bsGreeks, bsPrice, impliedVol } from "../src/lib/options/blackScholes";
import { strategyStats, type Strategy } from "../src/lib/options/strategy";
import { projectSimplex, riskContributions, riskParity } from "../src/lib/optimization/portfolio";
import { runOptionsTimeMachine } from "../src/lib/timemachine/options";
import type { YahooChartResult } from "../src/types/market";

let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}
const close = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

const S = 100, K = 105, T = 0.25, r = 0.045, v = 0.3;
const c = bsPrice("call", S, K, T, r, v);
const p = bsPrice("put", S, K, T, r, v);
check("put-call parity", close(c - p, S - K * Math.exp(-r * T), 1e-6), `${(c - p).toFixed(6)}`);
check("Hull reference: S=42 K=40 T=0.5 r=10% v=20% call = 4.76", close(bsPrice("call", 42, 40, 0.5, 0.1, 0.2), 4.7594, 2e-3));

const g = bsGreeks("call", S, K, T, r, v);
const h = 0.01;
check("delta = dV/dS", close(g.delta, (bsPrice("call", S + h, K, T, r, v) - bsPrice("call", S - h, K, T, r, v)) / (2 * h), 1e-4));
check("gamma = d2V/dS2", close(g.gamma, (bsPrice("call", S + h, K, T, r, v) - 2 * c + bsPrice("call", S - h, K, T, r, v)) / (h * h), 1e-3));
check("vega per vol point", close(g.vega, bsPrice("call", S, K, T, r, v + 0.01) - c, 2e-3));
check("theta per day", close(g.theta, bsPrice("call", S, K, T - 1 / 365, r, v) - c, 2e-3));
check("implied vol round trip", close(impliedVol("call", c, S, K, T, r) ?? 0, v, 1e-4));

const vertical: Strategy = { kind: "vertical", contracts: 1, expiryMs: Date.now() + 30 * 86400_000, legs: [
  { type: "call", strike: 100, qty: 1, premium: 4, iv: 0.3 }, { type: "call", strike: 110, qty: -1, premium: 1, iv: 0.3 }] };
const st = strategyStats(vertical, 100);
check("bull call spread max profit = (10 - 3) x 100", close(st.maxProfit ?? NaN, 700, 1e-9));
check("bull call spread max loss = 3 x 100", close(st.maxLoss ?? NaN, 300, 1e-9));
check("bull call spread breakeven = 103", close(st.breakevens[0], 103, 1e-9));

const w = projectSimplex([0.5, 0.9, -0.2]);
check("simplex projection sums to 1, non-negative", close(w.reduce((a, b) => a + b, 0), 1, 1e-12) && w.every((x) => x >= 0));
const cov = [[0.04, 0.006, 0.01], [0.006, 0.09, 0.012], [0.01, 0.012, 0.0225]];
const rc = riskContributions(riskParity(cov), cov);
check("risk parity: equal risk contributions", rc.every((x) => close(x, 1 / 3, 1e-6)), rc.map((x) => x.toFixed(4)).join(" "));

const fixture = join(".vendor", "Jakeschincariol__day-trader-skill", "tests", "fixtures", "trader-timemachine", "TSLA-60d5m.json.gz");
try {
  const doc = JSON.parse(gunzipSync(readFileSync(fixture)).toString("utf8")) as { chart: { result: YahooChartResult[] } };
  const now = Date.UTC(2026, 9, 19, 14, 50);
  const strat: Strategy = { kind: "long_call", contracts: 1, expiryMs: Date.UTC(2026, 9, 30, 20, 0), legs: [{ type: "call", strike: 365, qty: 1, premium: 12, iv: 0.5 }] };
  const run = (seed: number) => runOptionsTimeMachine({ strategy: strat, spot: 364.18, rate: 0.045, targetFrac: 0.5, stopFrac: 0.5, replays: 10000, seed, window: 2, nowMs: now, intraday: doc.chart.result[0], daily: [] });
  const a = run(19);
  const b = run(19);
  check("options engine: same seed, same numbers", a.pProfit === b.pProfit && a.expectedValue === b.expectedValue, `PoP ${(a.pProfit * 100).toFixed(2)}%, EV ${a.expectedValue.toFixed(2)}, ${a.elapsedMs.toFixed(0)} ms`);
  check("options engine: target + stop + neither = 1", close(a.pTargetFirst + a.pStopFirst + a.pNeither, 1, 1e-12));
  check("options engine: touched 50% >= target-first at the same 50% level", a.pTouch50 >= a.pTargetFirst - 1e-12);
} catch {
  console.log("SKIP  options engine checks (fixture not found; clone the skill into .vendor as in the README)");
}

console.log(fail ? `\n${fail} check(s) failed` : "\nAll checks passed");
process.exit(fail ? 1 : 0);
