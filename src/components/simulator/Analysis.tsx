"use client";

import { useMemo } from "react";
import { ConeChart, EquityLine, GreekBars, HistogramChart, PayoffChart } from "@/components/charts/analysis";
import { Button, Card, ModelLabel } from "@/components/ui/primitives";
import { MULTIPLIER, netPremium, payoffAtExpiry, pnlAt, positionGreeks, yearsUntil, type Strategy, type StrategyStats } from "@/lib/options/strategy";
import { optionBracket, sizeContracts, type UserRules } from "@/lib/trader/rules";
import type { OptionsSimResult } from "@/lib/timemachine/options";
import type { BacktestResult } from "@/lib/backtest/optionsBacktest";
import { money, num, pct, prob, signedMoney, tone, toneText } from "@/lib/format";

export function AnalysisCharts({ strategy, stats, spot, rate, result }: { strategy: Strategy; stats: StrategyStats; spot: number; rate: number; result: OptionsSimResult | null }) {
  const T = yearsUntil(strategy.expiryMs, Date.now());
  const { curve, today } = useMemo(() => {
    const strikes = strategy.legs.map((l) => l.strike);
    const lo = Math.min(spot * 0.75, ...strikes.map((k) => k * 0.9));
    const hi = Math.max(spot * 1.25, ...strikes.map((k) => k * 1.1));
    const xs = Array.from({ length: 121 }, (_, i) => lo + ((hi - lo) * i) / 120);
    return { curve: xs.map((s) => ({ s, pnl: payoffAtExpiry(strategy, s) })), today: xs.map((s) => ({ s, pnl: pnlAt(strategy, s, T, rate) })) };
  }, [strategy, spot, T, rate]);
  const g = positionGreeks(strategy, spot, T, rate);
  const scale = MULTIPLIER * strategy.contracts;
  const greeks = [
    { name: "Delta", value: g.delta, max: scale, unit: "sh", explain: "Share-equivalent exposure: P&L per $1 move in the underlying." },
    { name: "Gamma", value: g.gamma, max: Math.max(Math.abs(g.gamma), scale * 0.05), unit: "Δ/$", explain: "How fast delta changes per $1 move." },
    { name: "Theta", value: g.theta, max: Math.max(Math.abs(g.theta), Math.abs(netPremium(strategy)) * scale * 0.05), unit: "$/day", explain: "Dollar change per calendar day, all else equal." },
    { name: "Vega", value: g.vega, max: Math.max(Math.abs(g.vega), Math.abs(netPremium(strategy)) * scale * 0.2), unit: "$/vol pt", explain: "Dollar change per 1 point of implied volatility." },
    { name: "Rho", value: g.rho, max: Math.max(Math.abs(g.rho), Math.abs(netPremium(strategy)) * scale * 0.1), unit: "$/1%", explain: "Dollar change per 1% change in interest rates." },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card className="p-4 sm:p-5">
        <h3 className="mb-1 font-semibold">Payoff at expiry</h3>
        <p className="mb-3 text-xs text-muted">Max profit {stats.maxProfit === null ? "unlimited" : money(stats.maxProfit, 0)} · max loss {stats.maxLoss === null ? "unlimited" : money(stats.maxLoss, 0)} · breakeven {stats.breakevens.map((b) => money(b)).join(", ") || "n/a"}</p>
        <PayoffChart curve={curve} today={today} spot={spot} breakevens={stats.breakevens} strikes={strategy.legs.map((l) => l.strike)} />
      </Card>
      <Card className="p-4 sm:p-5">
        <h3 className="mb-1 font-semibold">Profit distribution at expiry</h3>
        <p className="mb-3 text-xs text-muted">{result ? `${result.replays.toLocaleString()} replays · median ${signedMoney(result.pnlPercentiles.p50, 0)} · EV ${signedMoney(result.expectedValue, 0)}` : "Waiting for the replays…"}</p>
        {result && <HistogramChart lo={result.hist.lo} hi={result.hist.hi} bins={result.hist.bins} markers={[{ label: "EV", value: result.expectedValue }, { label: "P50", value: result.pnlPercentiles.p50 }]} />}
      </Card>
      <Card className="p-4 sm:p-5">
        <h3 className="mb-1 font-semibold">Simulated price cone</h3>
        <p className="mb-3 text-xs text-muted">{result ? `Price at expiry: 10th ${money(result.pricePercentiles.p10)} · median ${money(result.pricePercentiles.p50)} · 90th ${money(result.pricePercentiles.p90)}` : "Waiting for the replays…"}</p>
        {result && <ConeChart spot={spot} cone={result.cone} paths={result.samplePaths}
          levels={[...strategy.legs.map((l, i) => ({ label: i === 0 ? "K" : "K2", value: l.strike, color: "#8e8e93" })), ...stats.breakevens.map((b) => ({ label: "BE", value: b, color: "#ffb020" }))]} />}
      </Card>
      <Card className="p-4 sm:p-5">
        <h3 className="mb-1 font-semibold">Greeks (position)</h3>
        <p className="mb-4 text-xs text-muted">Black-Scholes at today&apos;s price, {strategy.contracts} contract{strategy.contracts > 1 ? "s" : ""}. Bars are scaled per Greek; units differ.</p>
        <GreekBars greeks={greeks} />
      </Card>
    </div>
  );
}

export function ScenarioTable({ strategy, spot, rate }: { strategy: Strategy; spot: number; rate: number }) {
  const T = yearsUntil(strategy.expiryMs, Date.now());
  const moves = [-0.2, -0.1, -0.05, 0, 0.05, 0.1, 0.2];
  return (
    <Card className="p-4 sm:p-5">
      <h3 className="mb-3 font-semibold">Scenarios</h3>
      <div className="-mx-1 overflow-x-auto">
        <table className="num w-full min-w-[460px] text-sm">
          <caption className="sr-only">Profit and loss for underlying moves</caption>
          <thead><tr className="border-b border-line text-xs text-muted">{["Move", "Price", "P&L now", "P&L halfway", "P&L at expiry"].map((h) => <th key={h} scope="col" className="px-2 py-2 text-right font-medium first:text-left">{h}</th>)}</tr></thead>
          <tbody>
            {moves.map((m) => {
              const s = spot * (1 + m);
              const cells = [pnlAt(strategy, s, T, rate), pnlAt(strategy, s, T / 2, rate), payoffAtExpiry(strategy, s)];
              return (
                <tr key={m} className={`border-b border-line ${m === 0 ? "bg-surface-2" : ""}`}>
                  <th scope="row" className="px-2 py-2.5 text-left font-medium">{m === 0 ? "Flat" : pct(m * 100, 0, true)}</th>
                  <td className="px-2 text-right">{money(s)}</td>
                  {cells.map((v, i) => <td key={i} className={`px-2 text-right ${toneText[tone(v)]}`}>{signedMoney(v, 0)}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-faint">“Now” and “halfway” are Black-Scholes marks with constant IV; real option prices also move with IV and spreads.</p>
    </Card>
  );
}

export function SizingCard({ strategy, stats, result, rules, onUse }: { strategy: Strategy; stats: StrategyStats; result: OptionsSimResult | null; rules: UserRules; onUse: (n: number) => void }) {
  const n = strategy.contracts;
  const debitPerContract = netPremium(strategy) * MULTIPLIER;
  const maxLossPer = (stats.maxLoss ?? Infinity) / n;
  const stopPer = result ? Math.abs(result.stopPnl) / n : maxLossPer;
  const size = sizeContracts({ rules, maxLossPerContract: maxLossPer, stopLossPerContract: stopPer, capitalPerContract: debitPerContract > 0 ? debitPerContract : maxLossPer });
  const bracket = result ? optionBracket(netPremium(strategy), result.stopPnl / n / MULTIPLIER, result.targetPnl / n / MULTIPLIER) : null;
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-semibold">Contract sizing</h3><span className="text-[11px] text-muted">trader-budget logic</span></div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="num text-3xl font-semibold">{size.contracts}</div>
          <div className="text-xs text-muted">contracts fit your limits (binding: {size.binding})</div>
        </div>
        <Button variant="secondary" disabled={!size.contracts || size.contracts === n} onClick={() => onUse(size.contracts)}>Use {size.contracts}</Button>
      </div>
      {size.refusal && <p className="mt-2 text-sm text-warn">{size.refusal}</p>}
      <ul className="num mt-3 grid grid-cols-3 gap-2 text-center text-xs">
        {size.limits.map((l) => <li key={l.name} className="rounded-xl bg-bg p-2"><div className="text-muted">{l.name}</div><div className="text-sm">{Number.isFinite(l.contracts) ? l.contracts : "∞"}</div></li>)}
      </ul>
      {bracket && (
        <>
          <h4 className="mb-2 mt-4 text-sm font-medium">Bracket (per share, trader-exit shape)</h4>
          <dl className="num grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-xl bg-bg p-2"><dt className="text-xs text-muted">Entry</dt><dd>{money(bracket.entry)}</dd></div>
            <div className="rounded-xl bg-bg p-2"><dt className="text-xs text-loss">Stop</dt><dd>{money(bracket.stop)}</dd></div>
            <div className="rounded-xl bg-bg p-2"><dt className="text-xs text-gain">Target</dt><dd>{money(bracket.target)}</dd></div>
          </dl>
          <p className="mt-2 text-[11px] text-faint">Net {debitPerContract >= 0 ? "debit" : "credit"} per share. Stop/target are model option values; fills can be worse, especially on gaps.</p>
        </>
      )}
    </Card>
  );
}

export function BacktestView({ bt, initial, ivScale }: { bt: BacktestResult | null; initial: number; ivScale: number | null }) {
  if (!bt) return null;
  const m = bt.metrics;
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Backtest across past monthly expiries</h3>
        <ModelLabel>Model-priced</ModelLabel>
      </div>
      {!m.trade_count ? <p className="text-sm text-muted">Not enough history to backtest this holding period.</p> : (
        <>
          <dl className="num grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[["Win rate", prob(m.win_rate, 0)], ["Avg return / trade", pct(m.avg_return * 100, 1, true)], ["Max drawdown", pct(m.max_drawdown * 100, 1)], ["Trades", String(m.trade_count)],
              ["Total return", pct(m.total_return * 100, 1, true)], ["Profit factor", m.profit_factor !== null ? num(m.profit_factor) : "n/a"], ["Win/loss ratio", m.profit_loss_ratio !== null ? num(m.profit_loss_ratio) : "n/a"], ["Max losing streak", String(m.max_consecutive_loss)]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-bg p-3"><dt className="text-xs text-muted">{k}</dt><dd className="mt-0.5 text-lg font-semibold">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-4"><EquityLine points={bt.equity} initial={initial} /></div>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-[var(--accent)]">Trades ({bt.trades.length})</summary>
            <div className="mt-2 max-h-64 overflow-auto">
              <table className="num w-full text-xs">
                <thead><tr className="text-muted">{["Entry", "Expiry", "Spot in", "Spot out", "P&L", "Return"].map((h) => <th key={h} scope="col" className="px-2 py-1 text-right font-medium first:text-left">{h}</th>)}</tr></thead>
                <tbody>
                  {bt.trades.slice().reverse().map((t) => (
                    <tr key={t.entryDate} className="border-t border-line">
                      <td className="px-2 py-1.5">{t.entryDate}</td><td className="px-2 text-right">{t.expiryDate}</td>
                      <td className="px-2 text-right">{num(t.entrySpot)}</td><td className="px-2 text-right">{num(t.exitSpot)}</td>
                      <td className={`px-2 text-right ${toneText[tone(t.pnl)]}`}>{signedMoney(t.pnl, 0)}</td>
                      <td className={`px-2 text-right ${toneText[tone(t.returnPct)]}`}>{pct(t.returnPct * 100, 0, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <p className="mt-3 text-[11px] leading-relaxed text-faint">Vibe-Trading metric pattern. One trade per monthly expiry (third Friday), entered the same number of sessions before expiry as this trade, at the same moneyness. Entry premiums are Black-Scholes with that day&apos;s 30-day historical vol × today&apos;s IV/HV ratio{ivScale ? ` (${num(ivScale)}×)` : ""}, because free historical option quotes do not exist. A ratio inflated by an upcoming earnings date makes every past entry look expensive. Equity starts at your account size.</p>
        </>
      )}
    </Card>
  );
}
