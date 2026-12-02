/**
 * Parity check: the TypeScript timemachine port vs. the numbers the skill's own Python tests assert
 * (day-trader-skill/tests/test_timemachine.py, TSLA 2026-10-19 fixture, seed 19, 10,000 replays).
 * Run: npm run test:parity  (needs .vendor/ from the README setup, or pass a fixture path)
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { normalizePlan, timeMachine } from "../src/lib/timemachine/core";
import type { YahooChartResult } from "../src/types/market";

const fixture = process.argv[2] ?? join(".vendor", "Jakeschincariol__day-trader-skill", "tests", "fixtures", "trader-timemachine", "TSLA-60d5m.json.gz");
const doc = JSON.parse(gunzipSync(readFileSync(fixture)).toString("utf8")) as { chart: { result: YahooChartResult[] } };
const now = Date.UTC(2026, 9, 19, 14, 50);
const plan = normalizePlan({ symbol: "TSLA", date: "2026-10-19", entry: 364.18, stop: 358.32, target: 370.04, entryBar: 8, stopRule: "or_mid" });

const t0 = performance.now();
const out = timeMachine(doc.chart.result[0], plan, now);
const ms = performance.now() - t0;
const m = out.mc;
const h = out.history;

const expected: [string, unknown, unknown][] = [
  ["pool_sessions", m.pool_sessions, 59],
  ["bars_left", m.bars_left, 69],
  ["pool_from", m.pool_from, "2026-07-27"],
  ["pool_to", m.pool_to, "2026-10-16"],
  ["p_target", m.p_target, 0.2938],
  ["p_stop", m.p_stop, 0.2548],
  ["p_neither", m.p_neither, 0.4514],
  ["p_green", m.p_green, 0.5168],
  ["median_close", m.median_close, 364.36],
  ["p5_close", m.p5_close, 355.54],
  ["p95_close", m.p95_close, 373.54],
  ["avg_R", m.avg_R, 0.034],
  ["hist", JSON.stringify(m.hist), JSON.stringify({ lo: 351.75, hi: 377.39, bins: [107, 109, 128, 199, 252, 331, 465, 571, 689, 694, 757, 811, 761, 732, 686, 558, 503, 452, 327, 244, 160, 125, 102, 78] })],
  ["last band", JSON.stringify(m.bands[m.bands.length - 1]), JSON.stringify([355.42, 360.91, 364.46, 368.12, 373.65])],
  ["history sessions/triggered", `${h.sessions}/${h.triggered}`, "59/33"],
  ["history t/s/c/g", `${h.target}/${h.stop}/${h.close}/${h.green}`, "13/15/5/15"],
  ["history avg_R", h.avg_R, -0.062],
];

let fail = 0;
for (const [name, got, want] of expected) {
  const ok = got === want;
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(28)} got ${String(got)}${ok ? "" : `  want ${String(want)}`}`);
}
console.log(`\n${out.verdict}\n${out.verdict_notes.join("\n")}`);
console.log(`\n${expected.length - fail}/${expected.length} match the Python reference. 10,000 replays in ${ms.toFixed(0)} ms.`);
process.exit(fail ? 1 : 0);
