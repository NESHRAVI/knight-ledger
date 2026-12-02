"use client";

/**
 * Callers: simulator/page.tsx. Existing SimulatorView — MotionPage + Reveal.
 * User: fluid content entrance; stagger first blocks only.
 */
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { InputsPanel } from "@/components/simulator/InputsPanel";
import { ProbabilityPanel } from "@/components/simulator/ProbabilityPanel";
import { AnalysisCharts, BacktestView, ScenarioTable, SizingCard } from "@/components/simulator/Analysis";
import { DuckMark } from "@/components/brand/DuckMark";
import { NewsList } from "@/components/market/NewsList";
import { MotionPage } from "@/components/motion/MotionPage";
import { Reveal } from "@/components/motion/Reveal";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { Notice } from "@/components/ui/primitives";
import { useSimulator, type SimForm } from "@/hooks/useSimulator";
import { useApi } from "@/hooks/useApi";
import { dateLong, pct } from "@/lib/format";
import type { CompanySummary } from "@/types/market";
import { runBacktest } from "@/lib/backtest/optionsBacktest";
import { checkRules, verdictScore } from "@/lib/trader/rules";
import { MULTIPLIER, netPremium } from "@/lib/options/strategy";

function initialFromQuery(p: URLSearchParams): Partial<SimForm> {
  const n = (k: string) => (p.get(k) !== null && Number.isFinite(Number(p.get(k))) ? Number(p.get(k)) : undefined);
  const out: Partial<SimForm> = {};
  const symbol = p.get("symbol");
  if (symbol && /^[A-Za-z.\-]{1,10}$/.test(symbol)) out.symbol = symbol.toUpperCase();
  const type = p.get("type");
  if (type === "put") out.kind = "long_put";
  if (n("expiry")) out.expiry = n("expiry")!;
  if (n("strike")) out.strike = n("strike")!;
  if (n("premium") !== undefined) { out.premium = n("premium")!; out.manualPremium = true; }
  if (n("iv")) { out.iv = n("iv")! / 100; out.manualIv = true; }
  if (n("contracts")) out.contracts = Math.max(1, Math.floor(n("contracts")!));
  return out;
}

export function SimulatorView() {
  const params = useSearchParams();
  const initial = useMemo(() => initialFromQuery(new URLSearchParams(params?.toString() ?? "")), [params]);
  const s = useSimulator(initial);
  const { strategy, stats, sim, rules, spot, form, bars, hv30 } = s;
  const result = sim.result;
  const summary = useApi<CompanySummary>(`/api/summary?symbol=${encodeURIComponent(form.symbol)}`);

  const warnings = useMemo(() => {
    const out: string[] = [];
    const next = summary.data?.nextEarnings?.date;
    if (next && strategy && next > Date.now() && next < strategy.expiryMs) {
      out.push(`Earnings (${dateLong(next)}) fall inside this holding period. The replay pool holds only the last ~60 sessions and contains no earnings day, so the replays understate the size of an earnings move.`);
    }
    if (result && !result.detrended && result.sessions > 1) {
      const total = result.poolDriftPerSession * result.sessions;
      if (Math.abs(total) >= 0.03) {
        out.push(`The replay pool trended ${pct(result.poolDriftPerSession * 100, 2, true)} per session recently; over ${result.sessions} sessions that alone moves the median about ${pct(total * 100, 1, true)}. Switch “Replay pool” to “Trend removed” to see the odds without it.`);
      }
    }
    if (s.quote && Date.now() - s.quote.asOf > 3 * 86400_000) out.push("The latest quote is more than 3 days old.");
    return out;
  }, [summary.data, strategy, result, s.quote]);

  const backtest = useMemo(() => {
    if (!strategy || !bars.data || !result || !hv30 || !(spot > 0)) return null;
    return runBacktest({
      daily: bars.data.daily,
      legs: strategy.legs.map((l) => ({ type: l.type, qty: l.qty, moneyness: l.strike / spot })),
      holdingDays: Math.max(1, result.sessions), contracts: strategy.contracts, rate: form.rate,
      ivScale: strategy.legs[0].iv / hv30, initialCapital: rules.accountSize,
    });
  }, [strategy, bars.data, result, hv30, spot, form.rate, rules.accountSize]);

  const checks = useMemo(() => {
    if (!result || !stats || !strategy) return [];
    const debit = netPremium(strategy) * MULTIPLIER * strategy.contracts;
    const reward = stats.maxProfit ?? result.targetPnl;
    return checkRules(rules, {
      pop: result.pProfit, ev: result.expectedValue, maxLoss: stats.maxLoss,
      rewardRisk: stats.maxLoss ? (stats.maxProfit === null ? null : reward / stats.maxLoss) : null,
      capital: debit > 0 ? debit : stats.maxLoss ?? Infinity,
    });
  }, [result, stats, strategy, rules]);

  return (
    <MotionPage className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Crucible</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Options simulator</h1>
          <p className="text-sm text-muted">{form.symbol} · payoff, 10,000-replay probabilities, backtest. Risk rules still apply from your account settings.</p>
        </div>
        <TransitionLink href="/news" className="press inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold text-fg hover:bg-surface-2">
          <span className="inline-grid size-7 place-items-center rounded-full bg-white">
            <DuckMark size={22} />
          </span>
          Duck briefing
        </TransitionLink>
      </header>

      <Reveal>
        <NewsList symbol={form.symbol} title={`Headlines on ${form.symbol}. Read before you size.`} limit={4} layout="list" />
      </Reveal>

      {(s.chain.error || s.bars.error) ? (
        <Notice tone="error">{s.chain.error ? `Option chain: ${s.chain.error}. ` : ""}{s.bars.error ? `Price history: ${s.bars.error}.` : ""} The simulator needs both; Yahoo sometimes rate-limits, so try again shortly.</Notice>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-8 lg:self-start"><InputsPanel s={s} /></div>
        <div className="flex min-w-0 flex-col gap-6">
          <ProbabilityPanel result={result} running={sim.running} error={sim.error}
            backtestWinRate={backtest?.metrics.trade_count ? backtest.metrics.win_rate : null} backtestTrades={backtest?.metrics.trade_count ?? 0}
            checks={checks} score={checks.length ? verdictScore(checks) : null}
            rewardRisk={stats?.maxLoss && stats.maxProfit !== null ? stats.maxProfit / stats.maxLoss : null}
            maxLossPct={stats?.maxLoss != null ? stats.maxLoss / rules.accountSize : null}
            iv={strategy?.legs[0].iv ?? null} hv30={hv30} warnings={warnings} />
          {strategy && stats && spot > 0 ? (
            <>
              <Reveal><AnalysisCharts strategy={strategy} stats={stats} spot={spot} rate={form.rate} result={result} /></Reveal>
              <Reveal>
                <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
                  <ScenarioTable strategy={strategy} spot={spot} rate={form.rate} />
                  <SizingCard strategy={strategy} stats={stats} result={result} rules={rules} onUse={(n) => s.setForm((f) => ({ ...f, contracts: n }))} />
                </div>
              </Reveal>
              <Reveal>
                <BacktestView bt={backtest} initial={rules.accountSize} ivScale={hv30 ? strategy.legs[0].iv / hv30 : null} />
              </Reveal>
            </>
          ) : !s.chain.error ? <Notice>Loading the option chain and price history for {form.symbol}…</Notice> : null}
        </div>
      </div>
    </MotionPage>
  );
}
