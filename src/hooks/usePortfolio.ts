"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchJson, useApi } from "./useApi";
import { useStore, type Position } from "./useStore";
import type { ChartSeries, Quote } from "@/types/market";

export const TIMEFRAMES = [
  { value: "1D", label: "1D", range: "1d", interval: "5m", prepost: true },
  { value: "1W", label: "1W", range: "5d", interval: "15m", prepost: false },
  { value: "1M", label: "1M", range: "1mo", interval: "60m", prepost: false },
  { value: "3M", label: "3M", range: "3mo", interval: "1d", prepost: false },
  { value: "1Y", label: "1Y", range: "1y", interval: "1d", prepost: false },
  { value: "ALL", label: "ALL", range: "5y", interval: "1wk", prepost: false },
] as const;
export type Timeframe = (typeof TIMEFRAMES)[number]["value"];

export function chartUrl(symbol: string, tf: Timeframe): string {
  const c = TIMEFRAMES.find((t) => t.value === tf)!;
  return `/api/chart?symbol=${encodeURIComponent(symbol)}&range=${c.range}&interval=${c.interval}${c.prepost ? "&prepost=1" : ""}`;
}

export interface PositionRow extends Position {
  quote?: Quote;
  price: number | null;
  marketValue: number | null;
  dayPnl: number | null;
  totalPnl: number | null;
  totalPnlPct: number | null;
  weight: number | null;
}

export function useQuotes(symbols: string[]) {
  const key = [...new Set(symbols)].sort().join(",");
  const { data, error, loading, refresh } = useApi<{ quotes: Quote[] }>(key ? `/api/quote?symbols=${encodeURIComponent(key)}` : null, 60_000);
  const map = useMemo(() => new Map((data?.quotes ?? []).map((q) => [q.symbol, q])), [data]);
  return { quotes: map, error, loading, refresh };
}

export function usePortfolio() {
  const positions = useStore((s) => s.positions);
  const cash = useStore((s) => s.cash);
  const { quotes, error, loading } = useQuotes(positions.map((p) => p.symbol));

  return useMemo(() => {
    const rows: PositionRow[] = positions.map((p) => {
      const q = quotes.get(p.symbol);
      const price = q?.price ?? null;
      const mv = price !== null ? price * p.shares : null;
      return {
        ...p, quote: q, price, marketValue: mv,
        dayPnl: q ? q.change * p.shares : null,
        totalPnl: mv !== null ? mv - p.avgCost * p.shares : null,
        totalPnlPct: mv !== null && p.avgCost > 0 ? (mv / (p.avgCost * p.shares) - 1) * 100 : null,
        weight: null,
      };
    });
    const invested = rows.reduce((a, r) => a + (r.marketValue ?? 0), 0);
    rows.forEach((r) => (r.weight = invested > 0 && r.marketValue !== null ? r.marketValue / invested : null));
    const dayPnl = rows.reduce((a, r) => a + (r.dayPnl ?? 0), 0);
    const prevValue = invested - dayPnl;
    const asOf = Math.max(0, ...rows.map((r) => r.quote?.asOf ?? 0));
    return { rows, invested, cash, total: invested + cash, dayPnl, dayPct: prevValue > 0 ? (dayPnl / prevValue) * 100 : 0, asOf, error, loading };
  }, [positions, cash, quotes, error, loading]);
}

/**
 * Equity curve of the CURRENT holdings over the timeframe (shares x historical close, summed).
 * Without a brokerage connection there is no transaction history, so this is "what today's
 * positions were worth", not your realized account history. The UI says so.
 */
export function useEquityCurve(positions: Position[], tf: Timeframe) {
  const [state, setState] = useState<{ points: { t: number; v: number }[]; baseline: number | null; regular: { start: number; end: number } | null; asOf: number; error: string | null; loading: boolean }>(
    { points: [], baseline: null, regular: null, asOf: 0, error: null, loading: true });
  const key = positions.map((p) => `${p.symbol}:${p.shares}`).join("|");

  useEffect(() => {
    let cancelled = false;
    if (!positions.length) {
      setState((s) => ({ ...s, points: [], loading: false }));
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    Promise.allSettled(positions.map((p) => fetchJson<ChartSeries>(chartUrl(p.symbol, tf), 60_000))).then((res) => {
      if (cancelled) return;
      const series = res.map((r, i) => (r.status === "fulfilled" ? { s: r.value, shares: positions[i].shares } : null)).filter((x): x is { s: ChartSeries; shares: number } => x !== null);
      if (!series.length) {
        setState({ points: [], baseline: null, regular: null, asOf: 0, error: "Chart data unavailable", loading: false });
        return;
      }
      const times = [...new Set(series.flatMap((x) => x.s.points.map((p) => p.t)))].sort((a, b) => a - b);
      const last = series.map(() => NaN);
      const idx = series.map(() => 0);
      const points: { t: number; v: number }[] = [];
      for (const t of times) {
        series.forEach((x, j) => {
          const pts = x.s.points;
          while (idx[j] < pts.length && pts[idx[j]].t <= t) last[j] = pts[idx[j]++].c;
        });
        if (last.every(Number.isFinite)) points.push({ t, v: series.reduce((a, x, j) => a + x.shares * last[j], 0) });
      }
      const baseline = tf === "1D" && series.every((x) => x.s.previousClose != null) ? series.reduce((a, x) => a + x.shares * (x.s.previousClose ?? 0), 0) : points[0]?.v ?? null;
      const first = series[0].s;
      setState({
        points, baseline,
        regular: tf === "1D" && first.regularStart && first.regularEnd ? { start: first.regularStart, end: first.regularEnd } : null,
        asOf: Math.max(...series.map((x) => x.s.asOf)), error: null, loading: false,
      });
    });
    return () => {
      cancelled = true;
    };
    // `key` encodes `positions`; depending on the array identity would refetch on every store write.
  }, [key, tf]);

  return state;
}
