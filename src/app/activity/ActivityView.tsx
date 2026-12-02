"use client";

/**
 * Callers: activity/page.tsx.
 * Tabs: Upcoming (first), Earnings, Market news, Paper tickets.
 * User: Rework Earnings + new Upcoming tab. No em dashes in UI text.
 */
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { EarningsBoard } from "@/components/activity/EarningsBoard";
import { UpcomingEarnings } from "@/components/activity/UpcomingEarnings";
import { NewsList } from "@/components/market/NewsList";
import { MotionPage } from "@/components/motion/MotionPage";
import { Reveal } from "@/components/motion/Reveal";
import { Button, Card, Segmented } from "@/components/ui/primitives";
import { actions, useHydrated, useStore } from "@/hooks/useStore";
import { money, timeAgo } from "@/lib/format";

type Tab = "upcoming" | "earnings" | "news" | "tickets";

function Tickets() {
  const hydrated = useHydrated();
  const tickets = useStore((s) => s.tickets);
  if (!hydrated) return null;
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Paper tickets</h2>
        {tickets.length > 0 && (
          <Button variant="ghost" onClick={actions.clearTickets}>
            Clear
          </Button>
        )}
      </div>
      {!tickets.length ? (
        <p className="text-sm text-muted">
          Tickets you confirm in the stock or options flow appear here. Nothing is ever sent to a broker in v1.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {tickets.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-3 text-sm">
              <span
                className={`w-12 rounded-md py-0.5 text-center text-[11px] font-bold uppercase ${
                  t.side === "buy" ? "bg-gain/15 text-gain" : "bg-loss/15 text-loss"
                }`}
              >
                {t.side}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{t.description}</div>
                <div className="text-xs text-muted">
                  {t.orderType} @ {money(t.price)} · paper · {timeAgo(t.createdAt)}
                </div>
              </div>
              <span className="num">{money(t.estimate)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ActivityView() {
  const params = useSearchParams();
  const focus = params?.get("symbol")?.toUpperCase() ?? null;
  const [tab, setTab] = useState<Tab>(focus ? "earnings" : "upcoming");

  return (
    <MotionPage className="flex w-full max-w-none flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">Activity</h1>
      <Segmented
        label="Activity section"
        value={tab}
        onChange={setTab}
        options={
          [
            { value: "upcoming", label: "Upcoming" },
            { value: "earnings", label: "Earnings" },
            { value: "news", label: "Market news" },
            { value: "tickets", label: "Paper tickets" },
          ] as const
        }
      />
      <Reveal>
        {tab === "upcoming" ? <UpcomingEarnings /> : null}
        {tab === "earnings" ? <EarningsBoard /> : null}
        {tab === "news" ? <NewsList title="Market news (Yahoo)" limit={12} /> : null}
        {tab === "tickets" ? <Tickets /> : null}
      </Reveal>
    </MotionPage>
  );
}
