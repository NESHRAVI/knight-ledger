"use client";

/**
 * Callers: UpcomingEarnings.tsx company cards.
 * No prior ticker logo component. IEX CDN + letter fallback.
 * User: "logo if available"
 */
import { useState } from "react";
import { logoUrl } from "@/lib/earnings/format";

export function TickerLogo({ symbol, name }: { symbol: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold/15 text-sm font-bold text-gold" aria-hidden>
        {symbol.slice(0, 2)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logoUrl(symbol)}
      alt=""
      width={40}
      height={40}
      className="size-10 shrink-0 rounded-xl bg-surface-2 object-contain"
      onError={() => setFailed(true)}
      title={name}
    />
  );
}
