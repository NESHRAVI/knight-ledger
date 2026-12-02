"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { OptionTicket } from "@/components/trade/OptionTicket";
import { DataStamp, Notice, Pills, Segmented, Skeleton } from "@/components/ui/primitives";
import { Icon } from "@/components/ui/Icon";
import { useApi } from "@/hooks/useApi";
import { compact, expiryLabel, money, num } from "@/lib/format";
import type { OptionChain, OptionContract } from "@/types/market";

export default function OptionsPage({ params }: { params: Promise<{ symbol: string }> }) {
  const symbol = decodeURIComponent(use(params).symbol).toUpperCase();
  const [expiry, setExpiry] = useState<number | null>(null);
  const [side, setSide] = useState<"call" | "put">("call");
  const [selected, setSelected] = useState<OptionContract | null>(null);
  const [ticketOpen, setTicketOpen] = useState(false);
  const { data, error, loading } = useApi<OptionChain>(`/api/options?symbol=${encodeURIComponent(symbol)}${expiry ? `&date=${expiry}` : ""}`, 60_000);
  const spotRow = useRef<HTMLTableRowElement>(null);

  const rows = useMemo(() => (data ? (side === "call" ? data.calls : data.puts) : []), [data, side]);
  const spotIndex = data ? rows.findIndex((r) => r.strike >= data.underlyingPrice) : -1;

  useEffect(() => {
    spotRow.current?.scrollIntoView({ block: "center", behavior: "auto" });
  }, [data?.expiration, side]);

  const expOptions = (data?.expirations ?? []).slice(0, 24).map((e) => ({ value: String(e), label: expiryLabel(e) }));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex items-center gap-2">
        <Link href={`/stock/${symbol}`} className="press -ml-2 grid size-10 place-items-center rounded-full hover:bg-surface" aria-label={`Back to ${symbol}`}><Icon name="chevron-left" /></Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{symbol} options</h1>
          <div className="num text-sm text-muted">{data ? `Underlying ${money(data.underlyingPrice)}` : " "}</div>
        </div>
        <div className="ml-auto"><DataStamp asOf={data?.asOf} /></div>
      </div>

      {expOptions.length > 0 && <Pills size="sm" label="Expiration date" options={expOptions} value={String(data?.expiration ?? "")} onChange={(v) => { setExpiry(Number(v)); setSelected(null); }} />}
      <Segmented label="Option type" value={side} onChange={(v) => { setSide(v); setSelected(null); }} options={[{ value: "call", label: "Call" }, { value: "put", label: "Put" }] as const} />

      {error && <Notice tone="error">Option chain unavailable: {error}. Yahoo's chain endpoint occasionally returns gaps; try another expiry.</Notice>}
      {loading && !data && <Skeleton className="h-96 w-full" />}
      {data && !rows.length && <Notice>No {side}s listed for this expiry.</Notice>}

      {rows.length > 0 && (
        <div className="max-h-[60dvh] overflow-auto rounded-2xl border border-line">
          <table className="num w-full text-sm">
            <caption className="sr-only">{symbol} {side} options expiring {expiryLabel(data?.expiration ?? 0)}</caption>
            <thead className="sticky top-0 z-10 bg-surface text-xs text-muted">
              <tr>{["Strike", "Bid", "Ask", "Volume", "Open int.", "IV"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium first:text-left">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const isSel = selected?.contractSymbol === r.contractSymbol;
                return (
                  <FragmentRow key={r.contractSymbol} showSpot={i === spotIndex} spot={data!.underlyingPrice} spotRef={spotRow}>
                    <tr aria-selected={isSel} tabIndex={0}
                      onClick={() => { setSelected(r); setTicketOpen(true); }}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(r); setTicketOpen(true); } }}
                      className={`cursor-pointer border-t border-line transition-colors duration-150 ${isSel ? "bg-[var(--accent)]/15" : r.inTheMoney ? "bg-surface" : "hover:bg-surface"} active:bg-surface-2`}>
                      <th scope="row" className={`px-3 py-3 text-left font-semibold ${isSel ? "text-[var(--accent)]" : ""}`}>{num(r.strike)}</th>
                      <td className="px-3 text-right">{money(r.bid)}</td>
                      <td className="px-3 text-right">{money(r.ask)}</td>
                      <td className="px-3 text-right text-muted">{compact(r.volume)}</td>
                      <td className="px-3 text-right text-muted">{compact(r.openInterest)}</td>
                      <td className="px-3 text-right text-muted">{num(r.impliedVolatility * 100, 1)}%</td>
                    </tr>
                  </FragmentRow>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] text-faint">Shaded rows are in the money. Tap a strike to open a ticket. Quotes are delayed; bid/ask can be stale outside market hours.</p>

      {data && (
        <OptionTicket open={ticketOpen} onClose={() => setTicketOpen(false)} symbol={symbol} type={side} contract={selected} expiration={data.expiration} spot={data.underlyingPrice} />
      )}
    </div>
  );
}

function FragmentRow({ showSpot, spot, spotRef, children }: { showSpot: boolean; spot: number; spotRef: React.RefObject<HTMLTableRowElement | null>; children: React.ReactNode }) {
  return (
    <>
      {showSpot && (
        <tr ref={spotRef} aria-hidden="true">
          <td colSpan={6} className="bg-[var(--accent)] px-3 py-1 text-center text-xs font-semibold text-on-gold">Share price {money(spot)}</td>
        </tr>
      )}
      {children}
    </>
  );
}
