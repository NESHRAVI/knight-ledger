"use client";

import { Card, ModelLabel, Skeleton } from "@/components/ui/primitives";
import type { RuleCheck } from "@/lib/trader/rules";
import type { OptionsSimResult } from "@/lib/timemachine/options";
import { pct, prob, signedMoney } from "@/lib/format";

/**
 * Feature 3: the decision screen. Probabilities are the verdict, scored against the user's own rules.
 * Wording rule: never "buy", "sell", "take this trade" or "recommend" in this panel.
 */
export function ProbabilityPanel({ result, running, error, backtestWinRate, backtestTrades, checks, score, rewardRisk, maxLossPct, iv, hv30, warnings }: {
  result: OptionsSimResult | null; running: boolean; error: string | null;
  backtestWinRate: number | null; backtestTrades: number;
  checks: RuleCheck[]; score: number | null; rewardRisk: number | null; maxLossPct: number | null; iv: number | null; hv30: number | null;
  warnings: string[];
}) {
  const passed = checks.filter((c) => c.pass).length;
  const hero = result ? [
    { label: "Probability of profit", value: prob(result.pProfit), explain: `Share of the ${result.replays.toLocaleString()} replays that finish above breakeven at expiry.` },
    { label: "Expires in the money", value: prob(result.pItm), explain: "Share of replays where the bought strike ends in the money." },
    { label: "Touches 50% of max profit", value: prob(result.pTouch50), explain: "Share of replays that reach half the max profit at any 5-minute bar before expiry." },
    { label: "Expected value", value: signedMoney(result.expectedValue, 0), explain: "Average dollar outcome across all replays, held to expiry.", tone: result.expectedValue >= 0 ? "text-gain" : "text-loss" },
    { label: "Backtested win rate", value: backtestWinRate !== null ? prob(backtestWinRate, 0) : "n/a", explain: backtestTrades ? `Same setup on ${backtestTrades} past monthly expiries (model-priced).` : "Not enough history for a backtest." },
  ] : [];

  return (
    <Card className="overflow-hidden" aria-busy={running}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h2 className="text-lg font-semibold">Trade probability panel</h2>
        <div className="flex items-center gap-2">
          {running && <span className="text-xs text-muted" role="status">Running replays…</span>}
          <ModelLabel>Model estimate</ModelLabel>
        </div>
      </div>

      {error && <div role="alert" className="px-5 py-4 text-sm text-loss">{error}</div>}
      {!result && !error && <div className="grid gap-3 p-5 sm:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}</div>}

      {result && (
        <div className={`transition-opacity duration-200 ${running ? "opacity-60" : "opacity-100"}`}>
          <div className="px-5 pt-5">
            <p className="text-[17px] font-medium leading-snug sm:text-xl">
              {prob(result.pProfit, 0)} probability of profit, expected value {signedMoney(result.expectedValue, 0)}, passes {passed} of {checks.length} of your rules.
            </p>
            {score !== null && (
              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-label="Score against your rules">
                  <div className="h-full rounded-full" style={{ width: `${score}%`, background: score >= 70 ? "var(--color-gain)" : score >= 45 ? "var(--color-warn)" : "var(--color-loss)", transition: "width 300ms var(--ease-out)" }} />
                </div>
                <span className="num w-20 text-right text-sm"><strong className="text-lg">{score}</strong><span className="text-muted">/100</span></span>
              </div>
            )}
            <p className="mt-1 text-[11px] text-faint">Score: each rule you pass counts fully; a missed rule counts at most half, by how close it came. Averaged over your 5 rules.</p>
            {warnings.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1.5">
                {warnings.map((w) => <li key={w} className="rounded-lg border border-warn/30 bg-warn/5 px-3 py-2 text-xs leading-snug text-warn">{w}</li>)}
              </ul>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-px bg-line p-px sm:grid-cols-3 xl:grid-cols-5">
            {hero.map((h) => (
              <div key={h.label} className="bg-surface p-4">
                <dt className="text-xs text-muted">{h.label}</dt>
                <dd className={`num mt-1 text-2xl font-semibold ${h.tone ?? ""}`}>{h.value}</dd>
                <dd className="mt-1 text-[11px] leading-snug text-faint">{h.explain}</dd>
              </div>
            ))}
          </dl>

          <div className="grid gap-6 p-5 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold">Context</h3>
              <dl className="num divide-y divide-line text-sm">
                {[
                  ["Reward to risk", rewardRisk !== null ? `${rewardRisk.toFixed(2)} : 1` : "unbounded"],
                  ["Max loss vs account", maxLossPct !== null ? pct(maxLossPct * 100, 2) : "unlimited"],
                  ["Implied vol vs 30-day historical", iv && hv30 ? `${pct(iv * 100, 1)} vs ${pct(hv30 * 100, 1)} (${iv > hv30 ? "IV richer" : "IV cheaper"})` : "n/a"],
                  ["Recent drift in the replay pool", `${pct(result.poolDriftPerSession * 100, 2, true)} per session${result.detrended ? " (removed for this run)" : " (replays inherit it)"}`],
                  ["Target first / stop first / neither", `${prob(result.pTargetFirst)} / ${prob(result.pStopFirst)} / ${prob(result.pNeither)}`],
                  ["P&L percentiles 10 / 25 / 50 / 75 / 90", [result.pnlPercentiles.p10, result.pnlPercentiles.p25, result.pnlPercentiles.p50, result.pnlPercentiles.p75, result.pnlPercentiles.p90].map((v) => signedMoney(v, 0)).join(" / ")],
                  ["History: same holding period, every past day", result.history.windows ? `${prob(result.history.winRate, 0)} profitable over ${result.history.windows} windows (${result.history.from} → ${result.history.to}, overlapping)` : "n/a"],
                ].map(([k, v]) => (
                  <div key={k} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:justify-between sm:gap-4"><dt className="text-muted">{k}</dt><dd className="sm:text-right">{v}</dd></div>
                ))}
              </dl>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold">Your rules · trader-risk check</h3>
              <ul className="flex flex-col gap-2">
                {checks.map((c) => (
                  <li key={c.id} className="flex items-start gap-3 rounded-xl bg-bg px-3 py-2.5 text-sm">
                    <span className={`mt-0.5 w-12 shrink-0 rounded-md py-0.5 text-center text-[11px] font-bold ${c.pass ? "bg-gain/15 text-gain" : "bg-loss/15 text-loss"}`}>{c.pass ? "PASS" : "BLOCK"}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap justify-between gap-x-2"><span className="font-medium">{c.label}</span><span className="num text-muted">{c.value} <span className="text-faint">({c.threshold})</span></span></div>
                      <div className="text-[11px] text-faint">{c.reason}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="border-t border-line px-5 py-3 text-[11px] leading-relaxed text-faint">
            Probability estimates from a mathematical model (trader-timemachine method: {result.replays.toLocaleString()} seeded replays, seed {result.seed}, of {result.barsSimulated.toLocaleString()} five-minute bars across {result.sessions} session{result.sessions === 1 ? "" : "s"}, drawn from {result.poolSessions} recent full sessions {result.poolFrom} → {result.poolTo}). They are not predictions of what will happen and not financial advice. Earnings, news and halts can do what the last 60 days never did. Computed in {Math.round(result.elapsedMs)} ms.
          </p>
        </div>
      )}
    </Card>
  );
}
