"use client";

import { useState } from "react";
import { PriceChart, type PricePoint } from "@/components/charts/PriceChart";
import { DataStamp, Pills, Skeleton } from "@/components/ui/primitives";
import { pct, signedMoney, money } from "@/lib/format";
import { TIMEFRAMES, type Timeframe } from "@/hooks/usePortfolio";

const TF_LABEL: Record<Timeframe, string> = { "1D": "Today", "1W": "Past week", "1M": "Past month", "3M": "Past 3 months", "1Y": "Past year", ALL: "Past 5 years" };

/** Oversized value header + scrubbable chart + timeframe pills, shared by Home and Stock detail. */
export function HeroChart({ eyebrow, value, dayChange, dayPct, points, baseline, regular, tf, onTf, asOf, source, loading, note }: {
  eyebrow: React.ReactNode; value: number | null; dayChange: number | null; dayPct: number | null;
  points: PricePoint[]; baseline: number | null; regular: { start: number; end: number } | null;
  tf: Timeframe; onTf: (t: Timeframe) => void; asOf?: number; source?: string; loading: boolean; note?: React.ReactNode;
}) {
  const [scrub, setScrub] = useState<PricePoint | null>(null);
  const tfChange = points.length > 1 && baseline != null ? points[points.length - 1].v - baseline : null;
  const shownChange = scrub && baseline != null ? scrub.v - baseline : tf === "1D" ? dayChange : tfChange;
  const shownPct = scrub && baseline ? ((scrub.v - baseline) / baseline) * 100 : tf === "1D" ? dayPct : tfChange !== null && baseline ? (tfChange / baseline) * 100 : null;
  const up = (shownChange ?? 0) >= 0;
  const color = up ? "var(--color-gain)" : "var(--color-loss)";

  return (
    <section aria-label="Value and chart" style={{ ["--accent" as string]: color }}>
      <div className="text-sm font-medium text-muted">{eyebrow}</div>
      <div className="num mt-1 text-[40px] font-semibold leading-none tracking-tight sm:text-5xl" aria-live="polite">
        {scrub ? money(scrub.v) : value !== null ? money(value) : <Skeleton className="h-11 w-56" />}
      </div>
      <div className="num mt-2 flex flex-wrap items-center gap-x-2 text-sm font-medium" style={{ color }}>
        <span>{signedMoney(shownChange)} ({pct(shownPct, 2, true)})</span>
        <span className="text-muted">{scrub ? "" : TF_LABEL[tf]}</span>
      </div>
      <div className="mt-1 min-h-4"><DataStamp asOf={asOf} source={source} /></div>
      <div className="mt-6">
        {loading && !points.length ? <Skeleton className="h-[260px] w-full" /> : (
          <PriceChart points={points} baseline={baseline} color={color} regular={tf === "1D" ? regular : null} onScrub={setScrub} label={`Value chart, ${TF_LABEL[tf]}`} />
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-b border-line pb-3">
        <Pills label="Chart timeframe" options={TIMEFRAMES} value={tf} onChange={onTf} />
        {tf === "1D" && regular && <span className="hidden text-[11px] text-faint sm:inline">Shaded: pre-market / after-hours</span>}
      </div>
      {note && <div className="mt-2 text-[11px] text-faint">{note}</div>}
    </section>
  );
}
