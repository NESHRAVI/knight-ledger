"use client";

/**
 * Route /search. Callers: AppShell Scout nav.
 * User: "i also want an option of an add to my watchlist and i can add any stock/etf/etc"
 */
import { useEffect, useState } from "react";
import { ScoutMark } from "@/components/brand/ScoutMark";
import { WatchList } from "@/components/market/WatchList";
import { MotionPage } from "@/components/motion/MotionPage";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { Icon } from "@/components/ui/Icon";
import { Notice, inputClass } from "@/components/ui/primitives";
import { useApi } from "@/hooks/useApi";
import { actions, useHydrated, useStore } from "@/hooks/useStore";
import type { SearchHit } from "@/types/market";

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const watchlist = useStore((s) => s.watchlist);
  const hydrated = useHydrated();
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);
  const { data, error, loading } = useApi<{ results: SearchHit[] }>(debounced ? `/api/search?q=${encodeURIComponent(debounced)}` : null);

  return (
    <MotionPage className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex items-center gap-3">
        <ScoutMark />
      </div>
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gold" size={18} />
        <label htmlFor="q" className="sr-only">Search companies or tickers</label>
        <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Company or ticker" autoComplete="off" autoFocus className={`${inputClass} pl-10`} />
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {debounced ? (
        <ul aria-busy={loading}>
          {(data?.results ?? []).map((r) => {
            const on = watchlist.includes(r.symbol);
            return (
              <li key={r.symbol} className="flex items-center gap-1">
                <TransitionLink href={`/stock/${r.symbol}`} className="press -mx-2 flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 hover:bg-surface">
                  <span className="w-20 font-semibold">{r.symbol}</span>
                  <span className="flex-1 truncate text-sm text-muted">{r.name}</span>
                  <span className="text-xs text-faint">{r.exchange} · {r.type}</span>
                </TransitionLink>
                <button
                  type="button"
                  onClick={() => actions.toggleWatch(r.symbol)}
                  aria-pressed={on}
                  aria-label={on ? `Remove ${r.symbol} from watchlist` : `Add ${r.symbol} to watchlist`}
                  className="press grid size-10 shrink-0 place-items-center rounded-full text-gold hover:bg-surface"
                >
                  <Icon name={on ? "star-fill" : "star"} size={18} />
                </button>
              </li>
            );
          })}
          {data && !data.results.length ? <li className="py-3 text-sm text-muted">No matches.</li> : null}
        </ul>
      ) : null}
      <TransitionLink href="/screener" className="press flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 hover:bg-surface-2">
        <span className="grid size-10 place-items-center rounded-xl bg-surface-2 text-[var(--accent)]"><Icon name="filter" /></span>
        <span className="flex-1"><span className="block font-semibold">Idea screener</span><span className="text-xs text-muted">Your filters + chart setup scans (educational)</span></span>
        <Icon name="chevron-right" className="text-muted" />
      </TransitionLink>
      <WatchList title="Your watchlist" symbols={hydrated ? watchlist : []} editable />
      <WatchList title="Market" symbols={["SPY", "QQQ", "DIA", "IWM"]} />
    </MotionPage>
  );
}
