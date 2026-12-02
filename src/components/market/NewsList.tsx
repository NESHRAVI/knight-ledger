"use client";

import { DataStamp, Notice, Skeleton } from "@/components/ui/primitives";
import { useApi } from "@/hooks/useApi";
import { timeAgo } from "@/lib/format";
import { TOPIC_LABEL, type NewsTopic } from "@/lib/trader/newsTags";
import type { NewsFeed, Sentiment } from "@/types/market";

const TAG: Record<Sentiment, { label: string; cls: string }> = {
  positive: { label: "Positive tone", cls: "text-gold border-gold/30" },
  negative: { label: "Negative tone", cls: "text-loss border-loss/30" },
  neutral: { label: "Neutral tone", cls: "text-muted border-line-strong" },
};

/** News cards (trader-news pattern): headline, source and timestamp, plus an informational tone tag. */
export function NewsList({ symbol, title = "News", limit = 6, layout = "list" }: { symbol?: string; title?: string; limit?: number; layout?: "list" | "cards" }) {
  const { data, error, loading } = useApi<NewsFeed>(`/api/news${symbol ? `?symbol=${encodeURIComponent(symbol)}` : ""}`, 5 * 60_000);
  const items = (data?.items ?? []).slice(0, limit);
  return (
    <section aria-labelledby={`news-${symbol ?? "market"}`}>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <h2 id={`news-${symbol ?? "market"}`} className="text-xl font-semibold tracking-tight">{title}</h2>
        <DataStamp asOf={data?.asOf} />
      </div>
      <p className="mb-3 text-[11px] text-faint">Tone tags come from a simple keyword lexicon. They are informational only and are often wrong.</p>
      {error && <Notice tone="error">News is unavailable right now: {error}</Notice>}
      {loading && !data && <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>}
      {data && !items.length && <p className="text-sm text-muted">No recent headlines.</p>}
      <ul className={layout === "cards" ? "grid gap-3 sm:grid-cols-2" : "flex flex-col"}>
        {items.map((n) => (
          <li key={n.id}>
            <a href={n.link} target="_blank" rel="noopener noreferrer"
              className={`press block ${layout === "cards" ? "h-full rounded-2xl border border-line bg-surface p-4 hover:bg-surface-2" : "-mx-2 rounded-xl border-b border-line px-2 py-3 hover:bg-surface"}`}>
              <div className="text-[15px] font-medium leading-snug">{n.title}</div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="font-medium text-fg/80">{n.publisher}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={new Date(n.publishedAt).toISOString()}>{timeAgo(n.publishedAt)}</time>
                {[...new Set(n.tickers)].slice(0, 3).map((t) => <span key={t} className="rounded bg-gold/10 px-1.5 py-0.5 font-medium text-gold">{t}</span>)}
                {(n.topics ?? []).slice(0, 2).map((topic) => (
                  <span key={topic} className="rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-wide">{TOPIC_LABEL[topic as NewsTopic] ?? topic}</span>
                ))}
                <span className={`ml-auto rounded-full border px-2 py-0.5 text-[10px] font-medium ${TAG[n.sentiment].cls}`}>{TAG[n.sentiment].label}</span>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
