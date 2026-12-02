/**
 * Callers: src/app/news/NewsBriefing.tsx (Reddit tab). ActivityView no longer embeds X.
 * No existing Reddit feed component (XNewsList deleted). Schemas: RedditNewsFeed / NewsItem;
 * reads war-room-secrets:v1 via loadSecrets for OAuth headers.
 * User: "ADD TABS… Reddit tab" with Most mentioned, cards, Hot/New/Top, Offline, DELAYED.
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { OfflineBadge } from "@/components/ui/OfflineBadge";
import { DataStamp, Notice, Skeleton } from "@/components/ui/primitives";
import { useApi } from "@/hooks/useApi";
import { loadSecrets } from "@/lib/desktop/secrets";
import { timeAgo } from "@/lib/format";
import { marketSession } from "@/lib/time/eastern";
import type { NewsItem, RedditNewsFeed } from "@/types/market";

const TAG: Record<string, string> = {
  positive: "text-gold border-gold/30 bg-gold/10",
  negative: "text-loss border-loss/30 bg-loss/10",
  neutral: "text-muted border-line-strong bg-surface-2",
};

type Sort = "hot" | "new" | "top";

function PostCard({ n }: { n: NewsItem }) {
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
        <span aria-hidden>·</span>
        <span>{n.score ?? 0} ups</span>
        <span aria-hidden>·</span>
        <span>{n.numComments ?? 0} comments</span>
        {[...new Set(n.tickers)].slice(0, 4).map((t) => (
          <TransitionLink
            key={t}
            href={`/simulator?symbol=${encodeURIComponent(t)}`}
            className="rounded bg-gold/15 px-1.5 py-0.5 font-semibold text-gold hover:bg-gold/25"
            onClick={(e) => e.stopPropagation()}
          >
            {t} → sim
          </TransitionLink>
        ))}
        <span className={`ml-auto rounded-full border px-2 py-0.5 text-[10px] font-medium ${TAG[n.sentiment]}`}>
          {n.sentiment}
        </span>
      </div>
    </li>
  );
}

export function RedditFeed({
  symbols,
  hours,
  limit = 40,
}: {
  symbols: string[];
  hours: number;
  limit?: number;
}) {
  const [sort, setSort] = useState<Sort>("new");
  const [creds, setCreds] = useState(() => ({
    id: "",
    secret: "",
    ua: "",
    subs: "",
  }));

  useEffect(() => {
    const sync = () => {
      const s = loadSecrets();
      setCreds({
        id: s.redditClientId,
        secret: s.redditClientSecret,
        ua: s.redditUserAgent,
        subs: s.redditSubreddits,
      });
    };
    sync();
    const onVis = () => {
      if (document.visibilityState === "visible") sync();
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const inSession = marketSession(Date.now());
  const refreshMs =
    inSession === "regular" || inSession === "pre" || inSession === "post" ? 10 * 60_000 : 0;

  const qs = useMemo(() => {
    const p = new URLSearchParams({
      symbols: symbols.join(","),
      hours: String(hours),
      sort,
    });
    return p.toString();
  }, [symbols, hours, sort]);

  const configured = Boolean(creds.id && creds.secret && creds.ua);
  const fetchOpts = useMemo(
    () => ({
      headers: {
        ...(creds.id ? { "x-war-room-reddit-id": creds.id } : {}),
        ...(creds.secret ? { "x-war-room-reddit-secret": creds.secret } : {}),
        ...(creds.ua ? { "x-war-room-reddit-ua": creds.ua } : {}),
        ...(creds.subs ? { "x-war-room-reddit-subs": creds.subs } : {}),
      },
      cacheKeySuffix: configured ? "oauth" : "public",
    }),
    [creds, configured],
  );

  const { data, error, loading, offline, refresh } = useApi<RedditNewsFeed>(
    symbols.length ? `/api/news/reddit?${qs}` : null,
    refreshMs,
    fetchOpts,
  );

  const items = (data?.items ?? []).slice(0, limit);
  const mentions = data?.mentions ?? [];
  const showKeyNote = data ? !data.configured : !configured;

  return (
    <section aria-labelledby="reddit-feed-h" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="reddit-feed-h" className="font-display text-xl font-bold tracking-tight">
            Reddit
          </h2>
          {showKeyNote ? (
            <p className="mt-1 text-[11px] text-faint">
              Reddit requires API keys.{" "}
              <a href="/settings" className="text-gold underline-offset-2 hover:underline">Add them in Settings</a>.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OfflineBadge show={offline} />
          <DataStamp asOf={data?.asOf} source={data?.source} />
          <button
            type="button"
            onClick={() => refresh()}
            className="press rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-fg"
          >
            Refresh
          </button>
        </div>
      </div>

      <div role="radiogroup" aria-label="Reddit sort" className="flex flex-wrap gap-1">
        {(["hot", "new", "top"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={sort === s}
            onClick={() => setSort(s)}
            className={`press rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
              sort === s ? "bg-gold text-on-gold" : "border border-line text-muted hover:text-fg"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {mentions.length > 0 ? (
        <div className="overflow-x-auto">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Most mentioned</p>
          <ul className="flex gap-2 pb-1">
            {mentions.map((m) => (
              <li
                key={m.symbol}
                className="shrink-0 rounded-full border border-gold/30 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-gold"
              >
                {m.symbol} <span className="text-gold/70">{m.count}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {error ? <Notice tone="error">Reddit unavailable: {error}</Notice> : null}
      {!error && data?.error ? <Notice tone="error">Reddit unavailable: {data.error}</Notice> : null}
      {loading && !data ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : null}
      {data && !items.length && !showKeyNote ? (
        <p className="text-sm text-muted">No Reddit posts about your watchlist in this window.</p>
      ) : null}
      {items.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {items.map((n) => (
            <PostCard key={n.id} n={n} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
