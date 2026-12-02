"use client";

import { useMemo, useState } from "react";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { Card, DataStamp, Field, NumberInput, Notice, Skeleton, inputClass } from "@/components/ui/primitives";
import { useApi } from "@/hooks/useApi";
import { compact, money, num, pct, tone, toneText } from "@/lib/format";
import { SETUP_LABELS, type SetupId } from "@/lib/trader/scanner";
import type { ScreenerRow } from "@/types/market";

interface Filters {
  minCap: number;
  maxPe: number;
  minPrice: number;
  maxPrice: number;
  sector: string;
  minYield: number;
  maxRating: number;
  setup: "" | SetupId;
}

const NONE: Filters = { minCap: NaN, maxPe: NaN, minPrice: NaN, maxPrice: NaN, sector: "", minYield: NaN, maxRating: NaN, setup: "" };

function reasons(r: ScreenerRow, f: Filters): string[] {
  const out: string[] = [];
  if (f.minCap > 0) out.push(`Market cap ${compact(r.marketCap)} ≥ ${compact(f.minCap * 1e9)}`);
  if (f.maxPe > 0) out.push(`P/E ${num(r.pe, 1)} ≤ ${f.maxPe}`);
  if (f.minPrice > 0 || f.maxPrice > 0) out.push(`Price ${money(r.price)} in your range`);
  if (f.sector) out.push(`Sector is ${r.sector}`);
  if (f.minYield > 0) out.push(`Dividend yield ${pct((r.dividendYield ?? 0) * 100, 2)} ≥ ${f.minYield}%`);
  if (f.maxRating > 0) out.push(`Analyst consensus ${num(r.analystRating, 1)} ≤ ${f.maxRating} (1 = strongest)`);
  return out;
}

export default function ScreenerPage() {
  const { data, error, loading } = useApi<{ asOf: number; rows: ScreenerRow[] }>("/api/screener", 10 * 60_000);
  const [f, setF] = useState<Filters>(NONE);
  const set = (p: Partial<Filters>) => setF((x) => ({ ...x, ...p }));
  const sectors = useMemo(() => [...new Set((data?.rows ?? []).map((r) => r.sector))].sort(), [data]);

  const rows = useMemo(() => (data?.rows ?? []).filter((r) => {
    const yieldPct = (r.dividendYield ?? 0) * 100;
    if (f.minCap > 0 && !((r.marketCap ?? 0) >= f.minCap * 1e9)) return false;
    if (f.maxPe > 0 && !(r.pe !== null && r.pe > 0 && r.pe <= f.maxPe)) return false;
    if (f.minPrice > 0 && r.price < f.minPrice) return false;
    if (f.maxPrice > 0 && r.price > f.maxPrice) return false;
    if (f.sector && r.sector !== f.sector) return false;
    if (f.minYield > 0 && yieldPct < f.minYield) return false;
    if (f.maxRating > 0 && !(r.analystRating !== null && r.analystRating <= f.maxRating)) return false;
    if (f.setup && !r.setups.some((s) => s.id === f.setup)) return false;
    return true;
  }), [data, f]);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Idea screener</h1>
        <p className="mt-1 max-w-prose text-sm text-muted">Screening on your own filters plus trader-scanner chart setups. Results are matches to rules you chose, not recommendations. Universe: {data?.rows.length ?? "…"} large US stocks.</p>
      </header>
      <Card className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-8">
        <Field label="Min mkt cap ($B)" htmlFor="f-cap"><NumberInput id="f-cap" value={f.minCap} onChange={(v) => set({ minCap: v })} min={0} placeholder="any" /></Field>
        <Field label="Max P/E" htmlFor="f-pe"><NumberInput id="f-pe" value={f.maxPe} onChange={(v) => set({ maxPe: v })} min={0} placeholder="any" /></Field>
        <Field label="Min price" htmlFor="f-pmin"><NumberInput id="f-pmin" value={f.minPrice} onChange={(v) => set({ minPrice: v })} min={0} placeholder="any" /></Field>
        <Field label="Max price" htmlFor="f-pmax"><NumberInput id="f-pmax" value={f.maxPrice} onChange={(v) => set({ maxPrice: v })} min={0} placeholder="any" /></Field>
        <Field label="Sector" htmlFor="f-sector">
          <select id="f-sector" className={inputClass} value={f.sector} onChange={(e) => set({ sector: e.target.value })}>
            <option value="">Any</option>{sectors.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Min div yield %" htmlFor="f-yield"><NumberInput id="f-yield" value={f.minYield} onChange={(v) => set({ minYield: v })} min={0} step={0.1} placeholder="any" /></Field>
        <Field label="Analyst ≤ (1 to 5)" htmlFor="f-rating"><NumberInput id="f-rating" value={f.maxRating} onChange={(v) => set({ maxRating: v })} min={1} max={5} step={0.1} placeholder="any" /></Field>
        <Field label="Setup scan" htmlFor="f-setup">
          <select id="f-setup" className={inputClass} value={f.setup} onChange={(e) => set({ setup: e.target.value as Filters["setup"] })}>
            <option value="">Any / none</option>{(Object.keys(SETUP_LABELS) as SetupId[]).map((k) => <option key={k} value={k}>{SETUP_LABELS[k]}</option>)}
          </select>
        </Field>
      </Card>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted">{rows.length} match{rows.length === 1 ? "" : "es"}</span>
        <DataStamp asOf={data?.asOf} />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {loading && !data && <Skeleton className="h-96 w-full" />}
      <ul className="flex flex-col gap-2">
        {rows.map((r) => {
          const why = [...reasons(r, f), ...r.setups.filter((s) => !f.setup || s.id === f.setup).map((s) => `${s.label}: ${s.why}`)];
          return (
            <li key={r.symbol}>
              <TransitionLink href={`/stock/${r.symbol}`} className="press block rounded-2xl border border-line bg-surface p-4 hover:bg-surface-2">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-semibold">{r.symbol}</span>
                  <span className="truncate text-sm text-muted">{r.name}</span>
                  <span className="num ml-auto text-sm">{money(r.price)} <span className={toneText[tone(r.changePercent)]}>{pct(r.changePercent, 2, true)}</span></span>
                </div>
                <div className="num mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
                  <span>{r.sector}</span><span>Cap {compact(r.marketCap)}</span><span>P/E {num(r.pe, 1)}</span>
                  {r.analystLabel && <span>Analysts: {r.analystLabel} ({num(r.analystRating, 1)})</span>}
                </div>
                {why.length > 0 && (
                  <ul className="mt-2 flex flex-col gap-0.5 text-xs text-fg/80">
                    {why.map((w) => <li key={w}>· Matched because {w.charAt(0).toLowerCase() + w.slice(1)}</li>)}
                  </ul>
                )}
              </TransitionLink>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
