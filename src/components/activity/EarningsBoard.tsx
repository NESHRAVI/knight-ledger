"use client";

/**
 * Callers: ActivityView.tsx when tab === "earnings".
 * Replaces the old inline EarningsCenter month UI in ActivityView.
 * Schema: EarningsCalendarMonth from /api/earnings/calendar; ResultBadge for Result column.
 * User: column headers, full dates, Today label, Q3 FY26, All/Beat/Missed/Upcoming filter, never n/a.
 */
import { TransitionLink } from "@/components/motion/TransitionLink";
import { useMemo, useState } from "react";
import { ResultBadge } from "@/components/activity/ResultBadge";
import { Button, Card, DataStamp, Segmented, Skeleton, inputClass } from "@/components/ui/primitives";
import { useApi } from "@/hooks/useApi";
import {
  fiscalQuarterLabel,
  formatEps,
  hasReported,
  reportDateLabel,
  reportTimeLabel,
  resultKind,
  todayIsoUTC,
} from "@/lib/earnings/format";
import type { EarningsCalendarMonth, EarningsCalendarRow } from "@/types/market";

type BoardFilter = "all" | "beat" | "missed" | "upcoming";

function ymNow(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function matchesFilter(row: EarningsCalendarRow, f: BoardFilter): boolean {
  const kind = resultKind(row.epsActual, row.epsEstimate, row.surprisePercent, row.date);
  if (f === "all") return true;
  if (f === "upcoming") return kind === "upcoming" || (!hasReported(row.epsActual) && row.date >= todayIsoUTC());
  if (f === "beat") return kind === "beat";
  if (f === "missed") return kind === "missed";
  return true;
}

export function EarningsBoard() {
  const [month, setMonth] = useState(ymNow);
  const [filter, setFilter] = useState<BoardFilter>("all");
  const [q, setQ] = useState("");
  const cal = useApi<EarningsCalendarMonth>(`/api/earnings/calendar?month=${month}`, 0);
  const today = todayIsoUTC();

  const rows = useMemo(() => {
    const list = cal.data?.rows ?? [];
    const needle = q.trim().toUpperCase();
    return list.filter((r) => {
      if (!matchesFilter(r, filter)) return false;
      if (!needle) return true;
      return r.symbol.includes(needle) || r.name.toUpperCase().includes(needle);
    });
  }, [cal.data?.rows, filter, q]);

  const byDay = useMemo(() => {
    const map = new Map<string, EarningsCalendarRow[]>();
    for (const r of rows) {
      const list = map.get(r.date) ?? [];
      list.push(r);
      map.set(r.date, list);
    }
    return [...map.entries()];
  }, [rows]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Earnings calendar</h2>
          <p className="text-xs text-muted">
            All listed reports for {monthLabel(month)}. Past dates include Result when Nasdaq publishes actuals.
          </p>
        </div>
        <DataStamp asOf={cal.data?.asOf} source={cal.data?.source} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month">
          Previous
        </Button>
        <span className="min-w-[10rem] text-center font-display text-base font-semibold">{monthLabel(month)}</span>
        <Button type="button" variant="ghost" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Next month">
          Next
        </Button>
        <Button type="button" variant="ghost" onClick={() => setMonth(ymNow)}>
          This month
        </Button>
        <label className="sr-only" htmlFor="earn-board-filter">
          Filter ticker or name
        </label>
        <input
          id="earn-board-filter"
          value={q}
          onChange={(e) => setQ(e.target.value.toUpperCase())}
          placeholder="Filter ticker or name"
          className={`${inputClass} ml-auto min-h-10 w-full max-w-xs`}
        />
      </div>

      <Segmented
        label="Result filter"
        value={filter}
        onChange={setFilter}
        options={
          [
            { value: "all", label: "All" },
            { value: "beat", label: "Beat" },
            { value: "missed", label: "Missed" },
            { value: "upcoming", label: "Upcoming" },
          ] as const
        }
      />

      {cal.offline ? (
        <p className="text-xs font-semibold uppercase tracking-wide text-warn">Offline. Showing last saved calendar.</p>
      ) : null}
      {cal.loading && !cal.data ? <Skeleton className="h-48 w-full" /> : null}
      {cal.error && !cal.data ? (
        <p className="text-sm text-loss" role="alert">
          {cal.error}
        </p>
      ) : null}
      {cal.data && !rows.length ? <p className="text-sm text-muted">No rows match this filter for {monthLabel(month)}.</p> : null}

      {byDay.length > 0 ? (
        <div className="flex flex-col gap-6">
          {byDay.map(([day, dayRows]) => (
            <section key={day} aria-labelledby={`earn-day-${day}`} className="flex flex-col gap-2">
              <h3 id={`earn-day-${day}`} className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                <span>{reportDateLabel(day)}</span>
                {day === today ? (
                  <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-bold text-gold">Today</span>
                ) : null}
                <span className="font-normal text-faint">{dayRows.length} names</span>
              </h3>
              <ul className="flex flex-col gap-2">
                {dayRows.map((r) => (
                  <li key={`${r.date}-${r.symbol}`}>
                    <Card className="flex flex-col gap-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-faint">Company</p>
                          <TransitionLink href={`/stock/${r.symbol}`} className="press font-semibold text-gold hover:underline">
                            {r.symbol}
                          </TransitionLink>
                          <div className="text-xs text-muted">{r.name}</div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-faint">Result</p>
                          <ResultBadge row={r} />
                        </div>
                      </div>
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-5">
                        <div>
                          <dt className="text-[10px] font-semibold uppercase tracking-wide text-faint">Report date</dt>
                          <dd>{reportDateLabel(r.date)}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] font-semibold uppercase tracking-wide text-faint">Time</dt>
                          <dd className="text-muted">{reportTimeLabel(r.time)}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] font-semibold uppercase tracking-wide text-faint">Fiscal quarter</dt>
                          <dd>{fiscalQuarterLabel(r.fiscalQuarterEnding)}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] font-semibold uppercase tracking-wide text-faint">EPS estimate</dt>
                          <dd className="num">{r.epsEstimate != null ? formatEps(r.epsEstimate) : "No estimate"}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] font-semibold uppercase tracking-wide text-faint">EPS actual</dt>
                          <dd className="num">{r.epsActual != null ? formatEps(r.epsActual) : "Not reported"}</dd>
                        </div>
                      </dl>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}

      <p className="text-[11px] text-faint">
        {cal.data ? `${cal.data.rows.length.toLocaleString()} reports in this month` : "Loading month…"}
        {q || filter !== "all" ? ` · showing ${rows.length.toLocaleString()} after filter` : ""}. Source: Nasdaq calendar.
      </p>
    </div>
  );
}
