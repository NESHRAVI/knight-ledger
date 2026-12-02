"use client";

import { useEffect, useMemo, useState } from "react";
import { FrontierChart } from "@/components/charts/analysis";
import { Card, ModelLabel, Notice, Skeleton } from "@/components/ui/primitives";
import { fetchJson } from "@/hooks/useApi";
import { estimateMoments, frontier, maxSharpe, portfolioReturn, portfolioVol, riskContributions, riskParity } from "@/lib/optimization/portfolio";
import { pct } from "@/lib/format";
import type { ChartSeries } from "@/types/market";

const RF = 0.045;

/** Optimization tab: efficient frontier, maximum Sharpe and risk parity (skfolio formulas, see lib). */
export function OptimizePanel({ symbols, currentWeights, source }: { symbols: string[]; currentWeights: Record<string, number> | null; source: string }) {
  const [series, setSeries] = useState<{ symbols: string[]; returns: number[][]; asOf: number; days: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = symbols.join(",");

  useEffect(() => {
    let cancelled = false;
    setSeries(null);
    setError(null);
    if (symbols.length < 2) return;
    Promise.allSettled(symbols.map((s) => fetchJson<ChartSeries>(`/api/chart?symbol=${s}&range=1y&interval=1d`, 10 * 60_000))).then((res) => {
      if (cancelled) return;
      const ok = res.map((r, i) => (r.status === "fulfilled" ? { s: symbols[i], pts: r.value.points, asOf: r.value.asOf } : null)).filter((x): x is { s: string; pts: ChartSeries["points"]; asOf: number } => !!x && x.pts.length > 60);
      if (ok.length < 2) {
        setError("Need at least two symbols with a year of daily prices.");
        return;
      }
      const day = (t: number) => new Date(t).toISOString().slice(0, 10);
      const maps = ok.map((x) => new Map(x.pts.map((p) => [day(p.t), p.c])));
      const dates = [...maps[0].keys()].filter((d) => maps.every((m) => m.has(d))).sort();
      const returns: number[][] = [];
      for (let i = 1; i < dates.length; i++) returns.push(maps.map((m) => m.get(dates[i])! / m.get(dates[i - 1])! - 1));
      setSeries({ symbols: ok.map((x) => x.s), returns, asOf: Math.max(...ok.map((x) => x.asOf)), days: returns.length });
    });
    return () => {
      cancelled = true;
    };
    // `key` encodes `symbols`.
  }, [key]);

  const model = useMemo(() => {
    if (!series) return null;
    const m = estimateMoments(series.returns);
    const fr = frontier(m, RF, 30);
    const ms = maxSharpe(m, RF);
    const rp = riskParity(m.cov);
    const cur = currentWeights ? series.symbols.map((s) => currentWeights[s] ?? 0) : null;
    const curSum = cur?.reduce((a, b) => a + b, 0) ?? 0;
    const curW = cur && curSum > 0 ? cur.map((w) => w / curSum) : null;
    const stat = (w: number[]) => ({ ret: portfolioReturn(w, m.mu), vol: portfolioVol(w, m.cov) });
    return { m, fr, ms, rp, rpStats: stat(rp), rc: riskContributions(rp, m.cov), curW, curStats: curW ? stat(curW) : null };
  }, [series, currentWeights]);

  if (symbols.length < 2) return <Notice>Add at least two positions (or two watchlist symbols) to run the optimizer.</Notice>;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!series || !model) return <Skeleton className="h-80 w-full" />;

  const sharpe = (r: number, v: number) => (v > 0 ? ((r - RF) / v).toFixed(2) : "n/a");
  const rows = [
    { name: "Maximum Sharpe", color: "#ffb020", w: model.ms.weights, ret: model.ms.ret, vol: model.ms.vol },
    { name: "Risk parity", color: "#5ac8fa", w: model.rp, ret: model.rpStats.ret, vol: model.rpStats.vol },
    ...(model.curW && model.curStats ? [{ name: "Your current weights", color: "#ffffff", w: model.curW, ret: model.curStats.ret, vol: model.curStats.vol }] : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <ModelLabel>Model output, not a recommendation</ModelLabel>
        <span className="text-xs text-muted">Universe: {source} ({series.symbols.join(", ")})</span>
      </div>
      <Card className="p-4 sm:p-5">
        <h3 className="mb-3 font-semibold">Efficient frontier</h3>
        <FrontierChart
          frontier={model.fr}
          assets={series.symbols.map((s, i) => ({ label: s, vol: Math.sqrt(model.m.cov[i][i]), ret: model.m.mu[i] }))}
          marks={rows.map((r) => ({ label: r.name, vol: r.vol, ret: r.ret, color: r.color }))}
        />
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {rows.map((r) => (
          <Card key={r.name} className="p-5">
            <div className="flex items-center gap-2"><span className="size-2.5 rotate-45 rounded-sm" style={{ background: r.color }} /><h3 className="font-semibold">{r.name}</h3></div>
            <dl className="num mt-3 grid grid-cols-3 gap-2 text-sm">
              <div><dt className="text-xs text-muted">Return</dt><dd>{pct(r.ret * 100, 1)}</dd></div>
              <div><dt className="text-xs text-muted">Volatility</dt><dd>{pct(r.vol * 100, 1)}</dd></div>
              <div><dt className="text-xs text-muted">Sharpe</dt><dd>{sharpe(r.ret, r.vol)}</dd></div>
            </dl>
            <ul className="mt-4 flex flex-col gap-1.5">
              {series.symbols.map((s, i) => (
                <li key={s} className="grid grid-cols-[52px_1fr_52px] items-center gap-2 text-sm">
                  <span className="font-medium">{s}</span>
                  <span className="h-1.5 rounded-full bg-surface-2"><span className="block h-full rounded-full" style={{ width: `${r.w[i] * 100}%`, background: r.color, transition: "width 300ms var(--ease-out)" }} /></span>
                  <span className="num text-right text-muted">{pct(r.w[i] * 100, 1)}</span>
                </li>
              ))}
            </ul>
            {r.name === "Risk parity" && <p className="mt-3 text-[11px] text-faint">Each holding contributes {pct((1 / series.symbols.length) * 100, 1)} of portfolio variance (largest deviation {pct(Math.max(...model.rc.map((c) => Math.abs(c - 1 / series.symbols.length))) * 100, 2)}).</p>}
          </Card>
        ))}
      </div>
      <Card className="p-5 text-sm text-muted">
        <h3 className="mb-2 font-semibold text-fg">Assumptions</h3>
        <ul className="list-disc space-y-1 pl-5">
          <li>Expected returns and covariance are the sample mean and covariance of {series.days} daily returns over the past year, annualized ×252 (skfolio EmpiricalPrior). Past returns are a poor forecast of future returns.</li>
          <li>Long-only, fully invested, no leverage, no transaction costs or taxes. Risk-free rate {pct(RF * 100, 1)}.</li>
          <li>Maximum Sharpe = skfolio MeanRisk(MAXIMIZE_RATIO, VARIANCE). Risk parity = skfolio RiskBudgeting(VARIANCE) with equal budgets. Solved in the browser by projected gradient / fixed-point iteration instead of a convex solver.</li>
          <li>Data: Yahoo Finance daily closes, delayed, as of {new Date(series.asOf).toLocaleString()}.</li>
        </ul>
      </Card>
    </div>
  );
}
