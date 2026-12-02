"use client";

/**
 * Callers: war-room page, search page.
 * Stylish plus + ticker typeahead dropdown. User: drop-down when typing a few letters.
 */
import { FormEvent, useEffect, useRef, useState } from "react";
import { Sparkline } from "@/components/charts/small";
import { LiveWatchPrice } from "@/components/market/LiveWatchPrice";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { Icon } from "@/components/ui/Icon";
import { DataStamp, Skeleton, inputClass } from "@/components/ui/primitives";
import { useApi } from "@/hooks/useApi";
import { useLiveFeedBootstrap } from "@/hooks/useLiveTicker";
import { useQuotes } from "@/hooks/usePortfolio";
import { actions, useStore } from "@/hooks/useStore";
import type { SearchHit } from "@/types/market";

interface SparkResponse {
  asOf: number;
  series: Record<string, { t: number[]; c: number[]; previousClose: number | null }>;
}

export function WatchList({
  symbols,
  title,
  sharesBySymbol,
  editable = false,
}: {
  symbols: string[];
  title: string;
  sharesBySymbol?: Record<string, number>;
  editable?: boolean;
}) {
  const key = symbols.join(",");
  useLiveFeedBootstrap();
  const { quotes, loading } = useQuotes(symbols);
  const spark = useApi<SparkResponse>(key ? `/api/spark?symbols=${encodeURIComponent(key)}&range=1d&interval=5m` : null, 60_000);
  const asOf = Math.max(0, ...[...quotes.values()].map((q) => q.asOf));
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [debounced, setDebounced] = useState("");
  const watched = useStore((s) => s.watchlist);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(draft.trim()), 180);
    return () => clearTimeout(t);
  }, [draft]);

  const { data: search } = useApi<{ results: SearchHit[] }>(
    editable && debounced.length >= 1 ? `/api/search?q=${encodeURIComponent(debounced)}` : null,
  );
  const hits = (search?.results ?? []).filter((r) => !watched.includes(r.symbol)).slice(0, 8);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function add(sym: string) {
    const s = sym.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,11}$/.test(s)) {
      setHint("Use a ticker like AAPL, SPY, or BRK.B");
      return;
    }
    if (watched.includes(s)) {
      setHint(`${s} is already on your list`);
      setDraft("");
      setOpen(false);
      return;
    }
    actions.addWatch(s);
    setDraft("");
    setOpen(false);
    setHint(`Added ${s}`);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (hits[0]) add(hits[0].symbol);
    else if (draft.trim()) add(draft);
  }

  return (
    <section aria-labelledby={`wl-${title}`}>
      <div className="mb-1 flex items-center justify-between">
        <h2 id={`wl-${title}`} className="text-lg font-semibold">{title}</h2>
        <DataStamp asOf={asOf || undefined} />
      </div>

      {editable ? (
        <div ref={box} className="relative mb-3">
          <form onSubmit={onSubmit} className="flex gap-2">
            <label htmlFor="wl-add" className="sr-only">Add ticker to watchlist</label>
            <input
              id="wl-add"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value.toUpperCase());
                setHint(null);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              placeholder="Type a few letters…"
              autoComplete="off"
              spellCheck={false}
              className={`${inputClass} min-h-11 flex-1`}
              role="combobox"
              aria-expanded={open && hits.length > 0}
              aria-controls="wl-suggest"
              aria-autocomplete="list"
            />
            <button
              type="submit"
              aria-label="Add ticker"
              className="press grid size-11 shrink-0 place-items-center rounded-full bg-gold text-on-gold hover:brightness-110"
            >
              <Icon name="plus" size={20} strokeWidth={2.4} />
            </button>
          </form>
          {open && hits.length > 0 ? (
            <ul
              id="wl-suggest"
              role="listbox"
              className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-2xl border border-line bg-surface-2 py-1 shadow-lg"
            >
              {hits.map((r) => (
                <li key={r.symbol} role="option">
                  <button
                    type="button"
                    className="press flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface"
                    onClick={() => add(r.symbol)}
                  >
                    <span className="w-16 font-semibold text-gold">{r.symbol}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-muted">{r.name}</span>
                    <span className="text-[10px] text-faint">{r.type}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {hint ? <p className="mb-2 text-xs text-muted" role="status">{hint}</p> : null}

      {!symbols.length && (
        <p className="py-4 text-sm text-muted">
          {editable ? "Add any stock, ETF, or index. Type a few letters for suggestions, or star one from Scout." : "Nothing here yet."}
        </p>
      )}
      <ul>
        {symbols.map((s) => {
          const q = quotes.get(s);
          const sp = spark.data?.series[s];
          const onList = watched.includes(s);
          return (
            <li key={s} className="group flex items-center gap-1">
              <TransitionLink href={`/stock/${s}`} className="press -mx-2 flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 hover:bg-surface">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{s}</div>
                  <div className="truncate text-xs text-muted">{sharesBySymbol?.[s] ? `${sharesBySymbol[s]} shares` : q?.name ?? ""}</div>
                </div>
                <div className="shrink-0">{sp ? <Sparkline values={sp.c} baseline={sp.previousClose ?? q?.previousClose} /> : <Skeleton className="h-7 w-[72px]" />}</div>
                <div className="flex w-24 shrink-0 flex-col items-end gap-1">
                  {q || loading ? (
                    loading && !q ? (
                      <Skeleton className="h-9 w-20" />
                    ) : (
                      <LiveWatchPrice
                        symbol={s}
                        seedPrice={q?.price ?? null}
                        seedPct={q?.changePercent ?? null}
                      />
                    )
                  ) : (
                    <span className="text-xs text-faint">unavailable</span>
                  )}
                </div>
              </TransitionLink>
              {editable ? (
                <button type="button" onClick={() => actions.removeWatch(s)} aria-label={`Remove ${s} from watchlist`} className="press grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-fg">
                  <Icon name="x" size={16} />
                </button>
              ) : (
                <button type="button" onClick={() => actions.toggleWatch(s)} aria-pressed={onList} aria-label={onList ? `Remove ${s}` : `Add ${s}`} className="press grid size-9 shrink-0 place-items-center rounded-full text-gold hover:bg-surface">
                  <Icon name={onList ? "star-fill" : "star"} size={18} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
