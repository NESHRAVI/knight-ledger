"use client";

import { use, useMemo, useState } from "react";
import { LiveTicker } from "@/components/market/LiveTicker";
import { NewsList } from "@/components/market/NewsList";
import { RatingsBar } from "@/components/charts/small";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { StockTicket } from "@/components/trade/StockTicket";
import { Button, Card, DataStamp, Notice, SectionTitle, Skeleton, Stat } from "@/components/ui/primitives";
import { Icon } from "@/components/ui/Icon";
import { useApi } from "@/hooks/useApi";
import { chartUrl, useQuotes, type Timeframe } from "@/hooks/usePortfolio";
import { actions, useStore } from "@/hooks/useStore";
import { compact, dateLong, money, num, pct } from "@/lib/format";
import type { ChartSeries, CompanySummary } from "@/types/market";

function Countdown({ at }: { at: number }) {
  const days = Math.ceil((at - Date.now()) / 86400_000);
  return <span className="num">{days > 1 ? `in ${days} days` : days === 1 ? "tomorrow" : days === 0 ? "today" : `${-days} days ago`}</span>;
}

export default function StockPage({ params }: { params: Promise<{ symbol: string }> }) {
  const symbol = decodeURIComponent(use(params).symbol).toUpperCase();
  const [tf, setTf] = useState<Timeframe>("1D");
  const [ticket, setTicket] = useState<"buy" | "sell" | null>(null);
  const { quotes, error: qErr } = useQuotes([symbol]);
  const q = quotes.get(symbol);
  const chart = useApi<ChartSeries>(chartUrl(symbol, tf), tf === "1D" ? 60_000 : 0);
  const summary = useApi<CompanySummary>(`/api/summary?symbol=${encodeURIComponent(symbol)}`);
  const watch = useStore((s) => s.watchlist.includes(symbol));
  const held = useStore((s) => s.positions.find((p) => p.symbol === symbol)?.shares ?? 0);
  const s = summary.data;

  const points = useMemo(() => (chart.data?.points ?? []).map((p) => ({ t: p.t, v: p.c })), [chart.data]);
  const baseline = tf === "1D" ? chart.data?.previousClose ?? null : points[0]?.v ?? null;
  const regular = chart.data?.regularStart && chart.data.regularEnd ? { start: chart.data.regularStart, end: chart.data.regularEnd } : null;
  const a = s?.analyst;

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-8">
        <div className="flex items-center justify-between gap-2">
          <TransitionLink href="/search" className="press -ml-2 grid size-10 place-items-center rounded-full hover:bg-surface" aria-label="Back to scout"><Icon name="chevron-left" /></TransitionLink>
          <button
            type="button"
            onClick={() => actions.toggleWatch(symbol)}
            aria-pressed={watch}
            className={`press flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-surface ${watch ? "bg-gold/15 text-gold" : "text-gold"}`}
          >
            <Icon name={watch ? "star-fill" : "star"} size={18} />
            {watch ? "On watchlist" : "Add to watchlist"}
          </button>
        </div>

        {qErr && <Notice tone="error">{qErr}</Notice>}
        <LiveTicker
          symbol={symbol}
          eyebrow={<span><span className="font-semibold text-fg">{symbol}</span> · {q?.name ?? s?.name ?? ""}</span>}
          seedPrice={q?.price ?? null}
          previousClose={q?.previousClose ?? baseline}
          dayChange={q?.change ?? null}
          dayPct={q?.changePercent ?? null}
          points={points}
          regular={regular}
          tf={tf}
          onTf={setTf}
          asOf={q?.asOf}
          source={q?.source}
          loading={chart.loading}
          yahooMarketState={q?.marketState}
          note={
            q?.postMarketPrice && q.marketState !== "REGULAR"
              ? `After hours: ${money(q.postMarketPrice)}`
              : q?.preMarketPrice && q.marketState === "PRE"
                ? `Pre-market: ${money(q.preMarketPrice)}`
                : undefined
          }
        />

        <div className="grid grid-cols-2 gap-3">
          <TransitionLink href={`/simulator?symbol=${symbol}`} className="press flex min-h-12 items-center justify-center gap-2 rounded-full bg-gold text-sm font-semibold text-on-gold hover:brightness-110"><Icon name="flask" size={18} />Simulate</TransitionLink>
          <TransitionLink href={`/stock/${symbol}/options`} className="press flex min-h-12 items-center justify-center gap-2 rounded-full border border-gold/40 text-sm font-semibold text-gold hover:bg-gold/10"><Icon name="layers" size={18} />Options chain</TransitionLink>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" className="min-h-11 text-sm" disabled={!q} onClick={() => setTicket("buy")}>Paper buy</Button>
          <Button variant="secondary" className="min-h-11 text-sm" disabled={!q || held <= 0} onClick={() => setTicket("sell")}>Paper sell</Button>
        </div>

        <section aria-labelledby="stats-h">
          <SectionTitle id="stats-h" right={<DataStamp asOf={s?.asOf} />}>Key statistics</SectionTitle>
          {summary.error && <Notice tone="error">{summary.error}</Notice>}
          {!s && summary.loading ? <Skeleton className="h-40 w-full" /> : (
            <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-4">
              <Stat label="Market cap" value={compact(s?.marketCap ?? q?.marketCap)} />
              <Stat label="P/E ratio" value={num(s?.trailingPE ?? q?.trailingPE)} />
              <Stat label="Div yield" value={s?.dividendYield != null ? pct(s.dividendYield * 100) : "n/a"} />
              <Stat label="52W high" value={money(s?.fiftyTwoWeekHigh ?? q?.fiftyTwoWeekHigh)} />
              <Stat label="52W low" value={money(s?.fiftyTwoWeekLow ?? q?.fiftyTwoWeekLow)} />
              <Stat label="Volume" value={compact(q?.volume ?? s?.volume)} />
              <Stat label="Avg volume" value={compact(s?.avgVolume ?? q?.avgVolume)} />
              <Stat label="Beta" value={num(s?.beta)} />
            </dl>
          )}
        </section>

        {s?.description && (
          <section aria-labelledby="about-h">
            <SectionTitle id="about-h">About</SectionTitle>
            <p className="line-clamp-5 text-[15px] leading-relaxed text-fg/85">{s.description}</p>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
              <Stat label="Sector" value={s.sector ?? "n/a"} />
              <Stat label="Industry" value={<span className="text-sm">{s.industry ?? "n/a"}</span>} />
              <Stat label="Employees" value={s.employees ? s.employees.toLocaleString() : "n/a"} />
              <Stat label="Website" value={s.website ? <a className="text-sm text-[var(--accent)] hover:underline" href={s.website} target="_blank" rel="noopener noreferrer">{s.website.replace(/^https?:\/\/(www\.)?/, "")}</a> : "n/a"} />
            </dl>
          </section>
        )}

        <NewsList symbol={symbol} title="News" limit={8} />
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-8 lg:self-start">
        <Card className="p-5">
          <h2 className="mb-4 text-lg font-semibold">Analyst ratings</h2>
          {a ? <RatingsBar buy={a.strongBuy + a.buy} hold={a.hold} sell={a.sell + a.strongSell} /> : <p className="text-sm text-muted">{summary.loading ? "Loading…" : "No analyst coverage data."}</p>}
          {s?.targetMeanPrice && <p className="mt-3 text-xs text-muted">Mean price target {money(s.targetMeanPrice)} (third-party opinion, shown for context only).</p>}
        </Card>
        <Card className="p-5">
          <h2 className="mb-2 text-lg font-semibold">Earnings</h2>
          {s?.nextEarnings ? (
            <>
              <div className="text-sm text-muted">Next report</div>
              <div className="text-lg font-semibold">{dateLong(s.nextEarnings.date)}</div>
              <div className="text-sm text-[var(--accent)]"><Countdown at={s.nextEarnings.date} /></div>
              {s.nextEarnings.epsEstimate != null && <div className="mt-2 text-sm text-muted">EPS estimate <span className="num text-fg">{num(s.nextEarnings.epsEstimate)}</span></div>}
            </>
          ) : <p className="text-sm text-muted">{summary.loading ? "Loading…" : "No upcoming date published."}</p>}
          <TransitionLink href={`/activity?symbol=${symbol}`} className="press mt-3 inline-block text-sm font-semibold text-[var(--accent)] hover:underline">Earnings history</TransitionLink>
        </Card>
        {held > 0 && q && (
          <Card className="p-5">
            <h2 className="mb-1 text-lg font-semibold">Your position</h2>
            <div className="num text-sm text-muted">{held} shares · {money(held * q.price)}</div>
          </Card>
        )}
      </aside>

      {q && <StockTicket open={ticket !== null} onClose={() => setTicket(null)} symbol={symbol} side={ticket ?? "buy"} price={q.price} held={held} />}
    </div>
  );
}
