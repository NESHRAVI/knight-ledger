"use client";

/**
 * Callers: ActivityView.tsx tab value "upcoming" (first Segmented option).
 * No prior UpcomingEarnings. Schema: EarningsUpcomingFeed from /api/earnings/upcoming.
 * User: "NEW UPCOMING TAB… 10 largest… My watchlist toggle… cards… day counter…"
 */
import { TransitionLink } from "@/components/motion/TransitionLink";
import { useMemo, useState } from "react";
import { TickerLogo } from "@/components/activity/TickerLogo";
import { Card, DataStamp, Notice, Segmented, Skeleton } from "@/components/ui/primitives";
import { useApi } from "@/hooks/useApi";
import { useHydrated, useStore } from "@/hooks/useStore";
import {
  dayCounterLabel,
  fiscalQuarterLabel,
  formatEps,
  reportDateLabel,
  reportTimeLabel,
} from "@/lib/earnings/format";
import type { EarningsUpcomingFeed } from "@/types/market";

type Mode = "mega" | "watchlist";

export function UpcomingEarnings() {
  const hydrated = useHydrated();
  const watchlist = useStore((s) => s.watchlist);
  const [mode, setMode] = useState<Mode>("mega");

  const deskSyms = useMemo(
    () => watchlist.filter((s) => !["SPY", "QQQ", "DIA", "IWM"].includes(s)).slice(0, 40),
    [watchlist],
  );

  const qs = useMemo(() => {
    if (mode === "watchlist") {
      if (!deskSyms.length) return null;
      return `/api/earnings/upcoming?mode=watchlist&symbols=${encodeURIComponent(deskSyms.join(","))}`;
    }
    return "/api/earnings/upcoming?mode=mega";
  }, [mode, deskSyms]);

  const feed = useApi<EarningsUpcomingFeed>(hydrated ? qs : null, 5 * 60_000);

  if (!hydrated) return null;

  const emptyWatch = mode === "watchlist" && !deskSyms.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Upcoming reports</h2>
          <p className="text-xs text-muted">
            Next 30 days. Sorted soonest first. After they report, they move to Earnings with a Result.
          </p>
        </div>
        <DataStamp asOf={feed.data?.asOf} source={feed.data?.source} />
      </div>

      <Segmented
        label="Upcoming list"
        value={mode}
        onChange={setMode}
        options={
          [
            { value: "mega", label: "Largest 10" },
            { value: "watchlist", label: "My watchlist" },
          ] as const
        }
      />

      {feed.offline ? (
        <p className="text-xs font-semibold uppercase tracking-wide text-warn">Offline. Showing last saved data.</p>
      ) : null}
      {feed.loading && !feed.data ? <Skeleton className="h-64 w-full" /> : null}
      {feed.error && !feed.data ? (
        <p className="text-sm text-loss" role="alert">
          {feed.error}
        </p>
      ) : null}
      {emptyWatch ? <Notice>Add stocks to your watchlist to see their upcoming reports here.</Notice> : null}
      {feed.data && !feed.data.rows.length && !emptyWatch ? (
        <p className="text-sm text-muted">No upcoming reports in this window.</p>
      ) : null}

      <ul className="flex flex-col gap-3">
        {(feed.data?.rows ?? []).map((r) => (
          <li key={`${r.symbol}-${r.date}`}>
            <Card className="p-4">
              <div className="flex flex-wrap items-start gap-3">
                <TickerLogo symbol={r.symbol} name={r.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <TransitionLink href={`/stock/${r.symbol}`} className="press font-semibold text-gold hover:underline">
                      {r.symbol}
                    </TransitionLink>
                    <span className="truncate text-sm text-muted">{r.name}</span>
                  </div>
                  <p className="mt-1 text-sm text-fg">
                    {reportDateLabel(r.date)}
                    <span className="text-muted"> · {reportTimeLabel(r.time)}</span>
                    <span className="text-muted"> · {fiscalQuarterLabel(r.fiscalQuarterEnding)}</span>
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-[11px] text-muted">EPS estimate</dt>
                      <dd className="num font-medium">{formatEps(r.epsEstimate)}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-muted">Analyst estimates</dt>
                      <dd className="num font-medium">{r.noOfEsts != null ? r.noOfEsts : "None listed"}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-muted">Last year EPS (same quarter)</dt>
                      <dd className="num font-medium">
                        {r.lastYearEps != null ? formatEps(r.lastYearEps) : "Not in calendar"}
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="ml-auto text-right">
                  <p className="font-display text-2xl font-semibold tracking-tight text-gold">{dayCounterLabel(r.date)}</p>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
