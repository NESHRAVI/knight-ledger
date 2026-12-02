/**
 * Callers: WatchList.tsx (price column). Compact live last + flash.
 * User: "Watchlist: compact live last + tiny flash on each row when feed is up."
 */
"use client";

import { useEffect, useState } from "react";
import { useLiveTicker } from "@/hooks/useLiveTicker";
import { money, pct } from "@/lib/format";

export function LiveWatchPrice({
  symbol,
  seedPrice,
  seedPct,
}: {
  symbol: string;
  seedPrice: number | null;
  seedPct: number | null;
}) {
  const { tick } = useLiveTicker(symbol);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const [reduce, setReduce] = useState(false);
  const price = tick?.price ?? seedPrice;
  const up = (seedPct ?? 0) >= 0;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(mq.matches);
  }, []);

  useEffect(() => {
    if (!tick || tick.direction === "flat" || reduce) return;
    setFlash(tick.direction);
    const id = window.setTimeout(() => setFlash(null), 400);
    return () => clearTimeout(id);
  }, [tick?.at, tick?.direction, reduce]);

  if (price == null) return <span className="text-xs text-faint">unavailable</span>;

  const flashCls =
    flash === "up" ? "live-flash-up" : flash === "down" ? "live-flash-down" : "";

  return (
    <>
      <span className={`num text-sm font-medium ${flashCls}`}>{money(price)}</span>
      <span
        className={`num rounded-md px-1.5 py-0.5 text-xs font-semibold ${
          up ? "bg-gain text-on-gold" : "bg-loss text-fg"
        }`}
      >
        {pct(seedPct, 2, true)}
      </span>
    </>
  );
}
