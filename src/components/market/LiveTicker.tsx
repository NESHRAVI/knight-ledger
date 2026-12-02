/**
 * Callers: src/app/stock/[symbol]/page.tsx (replaces HeroChart for live prices).
 * No prior LiveTicker. Schemas: LiveFeed ticks + Yahoo seed Quote/ChartSeries.
 * User: Robinhood-style rolling digits, ~400ms flash, day change, live chart, LIVE pulse.
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { PriceChart, type PricePoint } from "@/components/charts/PriceChart";
import { RollingPrice } from "@/components/market/RollingPrice";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { OfflineBadge } from "@/components/ui/OfflineBadge";
import { DataStamp, Notice, Pills, Skeleton } from "@/components/ui/primitives";
import { useLiveTicker } from "@/hooks/useLiveTicker";
import { TIMEFRAMES, type Timeframe } from "@/hooks/usePortfolio";
import { money, pct, signedMoney } from "@/lib/format";
import { marketSession } from "@/lib/time/eastern";

const TF_LABEL: Record<Timeframe, string> = {
  "1D": "Today",
  "1W": "Past week",
  "1M": "Past month",
  "3M": "Past 3 months",
  "1Y": "Past year",
  ALL: "Past 5 years",
};

const FLASH_MS = 400;

export function LiveTicker({
  symbol,
  eyebrow,
  seedPrice,
  previousClose,
  dayChange,
  dayPct,
  points: seedPoints,
  regular,
  tf,
  onTf,
  asOf,
  source,
  loading,
  note,
  yahooMarketState,
}: {
  symbol: string;
  eyebrow: React.ReactNode;
  seedPrice: number | null;
  previousClose: number | null;
  dayChange: number | null;
  dayPct: number | null;
  points: PricePoint[];
  regular: { start: number; end: number } | null;
  tf: Timeframe;
  onTf: (t: Timeframe) => void;
  asOf?: number;
  source?: string;
  loading: boolean;
  note?: React.ReactNode;
  yahooMarketState?: string;
}) {
  const { tick, status, detail } = useLiveTicker(symbol);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const [livePoints, setLivePoints] = useState<PricePoint[]>(seedPoints);
  const [scrub, setScrub] = useState<PricePoint | null>(null);
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setLivePoints(seedPoints);
  }, [seedPoints]);

  const price = tick?.price ?? seedPrice;
  const prevClose = previousClose;
  const liveDayChange =
    price != null && prevClose != null ? price - prevClose : dayChange;
  const liveDayPct =
    price != null && prevClose != null && prevClose !== 0
      ? ((price - prevClose) / prevClose) * 100
      : dayPct;

  useEffect(() => {
    if (!tick || tick.direction === "flat" || tick.halted) return;
    if (reduce) return;
    setFlash(tick.direction);
    const id = window.setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(id);
  }, [tick?.at, tick?.direction, tick?.halted, reduce]);

  useEffect(() => {
    if (tf !== "1D" || !tick?.price || tick.halted) return;
    setLivePoints((prev) => {
      const next = [...prev, { t: tick.at, v: tick.price }];
      return next.length > 800 ? next.slice(next.length - 800) : next;
    });
  }, [tick?.at, tick?.price, tick?.halted, tf]);

  const session = marketSession(Date.now());
  const isLive = status === "live" && session === "regular" && !tick?.halted;
  const offline =
    status === "offline" || (typeof navigator !== "undefined" && !navigator.onLine);

  const chartPoints = tf === "1D" ? livePoints : seedPoints;
  const baseline = tf === "1D" ? prevClose : chartPoints[0]?.v ?? null;
  const tfChange =
    chartPoints.length > 1 && baseline != null
      ? chartPoints[chartPoints.length - 1].v - baseline
      : null;
  const shownChange =
    scrub && baseline != null
      ? scrub.v - baseline
      : tf === "1D"
        ? liveDayChange
        : tfChange;
  const shownPct =
    scrub && baseline
      ? ((scrub.v - baseline) / baseline) * 100
      : tf === "1D"
        ? liveDayPct
        : tfChange !== null && baseline
          ? (tfChange / baseline) * 100
          : null;
  const up = (shownChange ?? 0) >= 0;
  const color = up ? "var(--color-gain)" : "var(--color-loss)";

  const sessionLabel = useMemo(() => {
    if (tick?.halted || yahooMarketState === "HALTED") return "Halted";
    if (session === "closed") return "Market closed";
    if (session === "post") return "After hours";
    if (session === "pre") return "Pre-market";
    return null;
  }, [tick?.halted, yahooMarketState, session]);

  const showKeysHint = status === "no_keys" || status === "auth_error";

  return (
    <section aria-label="Value and chart" style={{ ["--accent" as string]: color }}>
      <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted">
        <span className="min-w-0 flex-1">{eyebrow}</span>
        {isLive ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-gain">
            <span
              className={`live-dot size-2 rounded-full bg-gain ${reduce ? "" : "live-dot-pulse"}`}
              aria-hidden
            />
            LIVE
          </span>
        ) : null}
        {sessionLabel ? (
          <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-muted">
            {sessionLabel}
          </span>
        ) : null}
        <OfflineBadge show={Boolean(offline && price != null)} />
      </div>

      <div className="mt-1 text-[40px] font-semibold leading-none tracking-tight sm:text-5xl">
        {price != null ? (
          <RollingPrice value={price} flash={reduce ? null : flash} />
        ) : (
          <Skeleton className="h-11 w-56" />
        )}
      </div>

      <div
        className="num mt-2 flex flex-wrap items-center gap-x-2 text-sm font-medium"
        style={{ color }}
      >
        <span>
          {signedMoney(shownChange)} ({pct(shownPct, 2, true)})
        </span>
        <span className="text-muted">{scrub ? "" : TF_LABEL[tf]}</span>
      </div>

      <div className="mt-1 flex min-h-4 flex-wrap items-center gap-2">
        {isLive ? (
          <span className="text-[11px] text-faint">
            Real-time · {money(price)} · {new Date(tick?.at ?? Date.now()).toLocaleTimeString()}
          </span>
        ) : (
          <DataStamp asOf={tick?.at ?? asOf} source={source} />
        )}
      </div>

      {showKeysHint ? (
        <div className="mt-3">
          <Notice tone="info">
            {status === "auth_error"
              ? detail || "Live keys were rejected."
              : "Add Alpaca or Finnhub keys for real-time prices."}{" "}
            <TransitionLink href="/settings" className="font-semibold text-gold underline-offset-2 hover:underline">
              Open Settings
            </TransitionLink>
          </Notice>
        </div>
      ) : null}

      <div className="mt-6">
        {loading && !chartPoints.length ? (
          <Skeleton className="h-[260px] w-full" />
        ) : (
          <PriceChart
            points={chartPoints}
            baseline={baseline}
            color={color}
            regular={tf === "1D" ? regular : null}
            onScrub={setScrub}
            label={`Value chart, ${TF_LABEL[tf]}`}
          />
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-b border-line pb-3">
        <Pills label="Chart timeframe" options={TIMEFRAMES} value={tf} onChange={onTf} />
        {tf === "1D" && regular ? (
          <span className="hidden text-[11px] text-faint sm:inline">Shaded: pre-market / after-hours</span>
        ) : null}
      </div>
      {note ? <div className="mt-2 text-[11px] text-faint">{note}</div> : null}
    </section>
  );
}
