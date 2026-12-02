/**
 * Duck news briefing: watchlist headlines. Alert bar, watchlist symbols.
 * User: remove Last 12h/24h/36h/48h pills (they did not match the feed). No em dashes.
 * Reddit tab removed until Reddit approves API access; RedditFeed + /api/news/reddit are kept for then.
 */
"use client";

import Link from "next/link";
import { useMemo } from "react";
import { DuckMark } from "@/components/brand/DuckMark";
import { NewsList } from "@/components/market/NewsList";
import { MotionPage } from "@/components/motion/MotionPage";
import { Reveal } from "@/components/motion/Reveal";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { Card, DataStamp, Notice, Skeleton } from "@/components/ui/primitives";
import { Icon } from "@/components/ui/Icon";
import { useApi } from "@/hooks/useApi";
import { useHydrated, useStore } from "@/hooks/useStore";
import { timeAgo } from "@/lib/format";
import { TOPIC_LABEL, type NewsTopic } from "@/lib/trader/newsTags";
import type { NewsFeed, NewsItem } from "@/types/market";

type Briefing = NewsFeed & { symbols: string[] };

/** Fixed lookback for the briefing; no user-facing hour pills. */
const FEED_HOURS = 36;

const TAG: Record<string, string> = {
  positive: "text-gold border-gold/30 bg-gold/10",
  negative: "text-loss border-loss/30 bg-loss/10",
  neutral: "text-muted border-line-strong bg-surface-2",
};

function ItemRow({ n }: { n: NewsItem }) {
  return (
    <li className="market-card rounded-2xl p-4">
      <a
        href={n.link}
        target="_blank"
        rel="noopener noreferrer"
        className="press font-display block text-[15px] font-semibold leading-snug tracking-tight hover:text-gold"
      >
        {n.title}
      </a>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="font-medium text-fg/80">{n.publisher}</span>
        <span aria-hidden>·</span>
        <time dateTime={new Date(n.publishedAt).toISOString()}>{timeAgo(n.publishedAt)}</time>
        {[...new Set(n.tickers)].slice(0, 4).map((t) => (
          <TransitionLink
            key={t}
            href={`/simulator?symbol=${encodeURIComponent(t)}`}
            className="rounded bg-gold/15 px-1.5 py-0.5 font-semibold text-gold hover:bg-gold/25"
          >
            {t} → sim
          </TransitionLink>
        ))}
        {(n.topics ?? []).map((topic) => (
          <span
            key={topic}
            className="rounded-full border border-line px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted"
          >
            {TOPIC_LABEL[topic as NewsTopic] ?? topic}
          </span>
        ))}
        <span className={`ml-auto rounded-full border px-2 py-0.5 text-[10px] font-medium ${TAG[n.sentiment]}`}>
          {n.sentiment}
        </span>
      </div>
    </li>
  );
}

export function NewsBriefing() {
  const hydrated = useHydrated();
  const watchlist = useStore((s) => s.watchlist);

  const symbols = useMemo(
    () => (hydrated ? watchlist.slice(0, 10) : ["SPY", "QQQ", "AAPL"]),
    [hydrated, watchlist],
  );
  const qs = `symbols=${encodeURIComponent(symbols.join(","))}&hours=${FEED_HOURS}`;
  const { data, error, loading, offline, refresh } = useApi<Briefing>(
    hydrated ? `/api/news/briefing?${qs}` : null,
    3 * 60_000,
  );

  const movingHint =
    data?.items.filter((n) => (n.topics ?? []).includes("earnings") || (n.topics ?? []).includes("halt"))
      .length ?? 0;

  return (
    <MotionPage className="flex flex-col gap-8">
      <header className="knight-atmosphere relative -mx-4 overflow-hidden border-b border-line px-4 py-8 sm:-mx-6 sm:px-6 md:rounded-3xl md:border">
        <div className="flex flex-wrap items-start gap-4">
          <span className="grid size-14 place-items-center rounded-2xl bg-white">
            <DuckMark size={48} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Duck · news briefing</p>
            <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
              Brief <span className="text-gold">before</span> you trade
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              Headlines across your watchlist, newest first. Read the story before you size a crucible run. Tone
              tags come from a keyword lexicon and are often wrong.
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {offline ? (
            <span className="rounded-md border border-warn/40 bg-warn/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warn">
              Offline
            </span>
          ) : null}
          <DataStamp asOf={data?.asOf} className="ml-auto" />
          <button
            type="button"
            onClick={() => refresh()}
            className="press rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-fg"
          >
            Refresh
          </button>
        </div>
      </header>

      <Card className="flex flex-wrap items-center gap-3 border-gold/25 bg-gold/5 px-4 py-3 text-sm">
        <Icon name="info" className="text-gold" size={18} />
        <span className="text-muted">
          {movingHint > 0
            ? `${movingHint} item${movingHint === 1 ? "" : "s"} tagged earnings/halt. Open them before simulating.`
            : "Scan the feed, then jump a ticker into the crucible. This does not predict price."}
        </span>
        <TransitionLink href="/simulator" className="ml-auto press inline-flex items-center gap-1 text-sm font-semibold text-gold">
          Open crucible <Icon name="chevron-right" size={16} />
        </TransitionLink>
      </Card>

      <p className="text-xs text-faint">{symbols.join(" · ")}</p>

      <Reveal>
        <section aria-labelledby="brief-h">
          <h2 id="brief-h" className="sr-only">
            Watchlist feed
          </h2>
          {error ? <Notice tone="error">Briefing unavailable: {error}</Notice> : null}
          {loading && !data ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24 w-full" />
              ))}
            </div>
          ) : null}
          {data && !data.items.length ? (
            <p className="text-sm text-muted">
              No headlines right now. Add tickers to your watchlist or try Refresh.
            </p>
          ) : null}
          {data && data.items.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {data.items.slice(0, 40).map((n) => (
                <ItemRow key={n.id} n={n} />
              ))}
            </ul>
          ) : null}
        </section>
      </Reveal>

      <Reveal>
        <NewsList title="Broad market (SPY)" symbol="SPY" layout="cards" limit={8} />
      </Reveal>
    </MotionPage>
  );
}
