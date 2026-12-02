"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Field, NumberInput, Notice, Segmented, Stepper } from "@/components/ui/primitives";
import { actions } from "@/hooks/useStore";
import { bsGreeks, type OptionType } from "@/lib/options/blackScholes";
import { sessionCloseMs } from "@/lib/timemachine/options";
import { yearsUntil } from "@/lib/options/strategy";
import { dateShort, money, num } from "@/lib/format";
import type { OptionContract } from "@/types/market";
import { ConfirmBar } from "./ConfirmBar";

export function expiryCloseMs(expirationSec: number): number {
  return sessionCloseMs(new Date(expirationSec * 1000).toISOString().slice(0, 10));
}

export function OptionTicket({ open, onClose, symbol, type, contract, expiration, spot }: {
  open: boolean; onClose: () => void; symbol: string; type: OptionType; contract: OptionContract | null; expiration: number; spot: number;
}) {
  const mid = contract ? (contract.bid > 0 && contract.ask > 0 ? (contract.bid + contract.ask) / 2 : contract.lastPrice) : 0;
  const [qty, setQty] = useState(1);
  const [orderType, setOrderType] = useState<"market" | "limit">("limit");
  const [limit, setLimit] = useState(mid);
  const [step, setStep] = useState<"edit" | "review" | "done">("edit");

  useEffect(() => {
    if (open) {
      setStep("edit");
      setQty(1);
      setLimit(Number(mid.toFixed(2)));
    }
  }, [open, mid]);

  const expiryMs = expiryCloseMs(expiration);
  const T = yearsUntil(expiryMs, Date.now());
  const greeks = useMemo(() => (contract ? bsGreeks(type, spot, contract.strike, T, 0.045, contract.impliedVolatility || 0.3) : null), [contract, type, spot, T]);
  if (!contract) return null;
  const price = orderType === "limit" ? limit : contract.ask || mid;
  const est = price * 100 * qty;
  const label = `${symbol} ${num(contract.strike)} ${type === "call" ? "Call" : "Put"} ${dateShort(expiryMs)}`;
  const simHref = `/simulator?symbol=${symbol}&type=${type}&strike=${contract.strike}&expiry=${expiration}&premium=${price.toFixed(2)}&iv=${(contract.impliedVolatility * 100).toFixed(1)}&contracts=${qty}`;

  return (
    <Sheet open={open} onClose={onClose} title={`Buy ${label}`}>
      {step === "edit" && (
        <div className="flex flex-col gap-5 pt-2">
          <div className="num grid grid-cols-3 gap-2 rounded-2xl bg-bg p-3 text-center text-sm">
            <div><div className="text-xs text-muted">Bid</div>{money(contract.bid)}</div>
            <div><div className="text-xs text-muted">Mid</div>{money(mid)}</div>
            <div><div className="text-xs text-muted">Ask</div>{money(contract.ask)}</div>
          </div>
          <Field label="Order type" htmlFor="ot-type"><Segmented label="Order type" value={orderType} onChange={setOrderType} options={[{ value: "limit", label: "Limit" }, { value: "market", label: "Market" }] as const} /></Field>
          {orderType === "limit" && <Field label="Limit price (per share)" htmlFor="ot-limit"><NumberInput id="ot-limit" value={limit} onChange={setLimit} prefix="$" step={0.01} min={0.01} /></Field>}
          <div className="flex items-center justify-between"><span className="text-sm text-muted">Contracts</span><Stepper label="contracts" value={qty} onChange={setQty} max={500} /></div>
          {greeks && (
            <div>
              <div className="mb-2 text-xs font-medium text-muted">Greeks preview (per contract, Black-Scholes, IV {num(contract.impliedVolatility * 100, 1)}%)</div>
              <dl className="num grid grid-cols-5 gap-1 text-center text-sm">
                {([["Δ", greeks.delta * 100], ["Γ", greeks.gamma * 100], ["Θ/day", greeks.theta * 100], ["Vega", greeks.vega * 100], ["Rho", greeks.rho * 100]] as const).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-bg py-2"><dt className="text-[11px] text-muted">{k}</dt><dd>{num(v, Math.abs(v) < 10 ? 2 : 1)}</dd></div>
                ))}
              </dl>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-line pt-4">
            <span className="text-sm text-muted">Estimated cost</span>
            <span className="num text-xl font-semibold">{money(est)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Link href={simHref} className="press flex min-h-11 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold hover:bg-line">Simulate</Link>
            <Button variant="primary" disabled={!(price > 0)} onClick={() => setStep("review")}>Review</Button>
          </div>
        </div>
      )}
      {step === "review" && (
        <div className="flex flex-col gap-4 pt-2">
          <dl className="num divide-y divide-line rounded-2xl border border-line">
            {[["Contract", label], ["Quantity", `${qty} contract${qty > 1 ? "s" : ""}`], ["Order", orderType === "limit" ? `Limit @ ${money(limit)}` : "Market"], ["Estimated cost", money(est)], ["Max loss", money(est)]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
          </dl>
          <Notice>Paper ticket only. Nothing is sent to a broker in v1 (trader-broker is dormant); this saves the ticket to Activity.</Notice>
          <ConfirmBar label="Save paper ticket" onConfirm={() => {
            actions.addTicket({ kind: "option", description: label, side: "buy", quantity: qty, orderType, price, estimate: est });
            setStep("done");
          }} />
          <Button variant="ghost" onClick={() => setStep("edit")}>Edit</Button>
        </div>
      )}
      {step === "done" && (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <div className="text-lg font-semibold">Saved to Activity</div>
          <p className="text-sm text-muted">{qty} × {label} at {money(price)}. No order was placed.</p>
          <Button variant="primary" onClick={onClose}>Done</Button>
        </div>
      )}
    </Sheet>
  );
}
