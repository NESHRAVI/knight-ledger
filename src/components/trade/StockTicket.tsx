"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Field, NumberInput, Notice, Segmented, Stepper } from "@/components/ui/primitives";
import { actions } from "@/hooks/useStore";
import { money } from "@/lib/format";
import { ConfirmBar } from "./ConfirmBar";

export function StockTicket({ open, onClose, symbol, side, price, held }: { open: boolean; onClose: () => void; symbol: string; side: "buy" | "sell"; price: number; held: number }) {
  const [qty, setQty] = useState(1);
  const [type, setType] = useState<"market" | "limit">("market");
  const [limit, setLimit] = useState(price);
  const [step, setStep] = useState<"edit" | "review" | "done">("edit");

  useEffect(() => {
    if (open) {
      setStep("edit");
      setQty(1);
      setLimit(Number(price.toFixed(2)));
    }
  }, [open, price]);

  const fill = type === "limit" ? limit : price;
  const est = qty * fill;
  const tooMany = side === "sell" && qty > held;

  return (
    <Sheet open={open} onClose={onClose} title={`${side === "buy" ? "Buy" : "Sell"} ${symbol}`}>
      {step === "edit" && (
        <div className="flex flex-col gap-5 pt-2">
          <Field label="Order type" htmlFor="st-type"><Segmented label="Order type" value={type} onChange={setType} options={[{ value: "market", label: "Market" }, { value: "limit", label: "Limit" }] as const} /></Field>
          {type === "limit" && <Field label="Limit price" htmlFor="st-limit"><NumberInput id="st-limit" value={limit} onChange={setLimit} prefix="$" step={0.01} min={0.01} /></Field>}
          <div className="flex items-center justify-between"><span className="text-sm text-muted">Shares</span><Stepper label="shares" value={qty} onChange={setQty} max={side === "sell" ? Math.max(1, Math.floor(held)) : 9999} /></div>
          <div className="flex items-center justify-between border-t border-line pt-4">
            <span className="text-sm text-muted">Estimated {side === "buy" ? "cost" : "credit"}</span>
            <span className="num text-xl font-semibold">{money(est)}</span>
          </div>
          {tooMany && <Notice tone="warn">You have {held} shares recorded.</Notice>}
          <Button variant={side === "buy" ? "primary" : "loss"} disabled={!(qty > 0 && fill > 0) || tooMany} onClick={() => setStep("review")} className="w-full">Review</Button>
        </div>
      )}
      {step === "review" && (
        <div className="flex flex-col gap-4 pt-2">
          <dl className="num divide-y divide-line rounded-2xl border border-line">
            {[["Action", `${side === "buy" ? "Buy" : "Sell"} ${qty} ${symbol}`], ["Order type", type === "limit" ? `Limit @ ${money(limit)}` : "Market"], ["Estimated", money(est)]].map(([k, v]) => (
              <div key={k} className="flex justify-between px-4 py-3 text-sm"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
          <Notice>Paper trade only. No order is sent and no money moves; this updates the positions you track here. Live order placement (trader-broker) is dormant in v1.</Notice>
          <ConfirmBar tone={side === "buy" ? "gain" : "loss"} label="Record paper trade" onConfirm={() => {
            actions.applyPaperFill(symbol, side, qty, fill);
            actions.addTicket({ kind: "stock", description: `${qty} ${symbol}`, side, quantity: qty, orderType: type, price: fill, estimate: est });
            setStep("done");
          }} />
          <Button variant="ghost" onClick={() => setStep("edit")}>Edit</Button>
        </div>
      )}
      {step === "done" && (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <div className="text-lg font-semibold">Recorded</div>
          <p className="text-sm text-muted">{side === "buy" ? "Added" : "Removed"} {qty} {symbol} at {money(fill)} in your tracked positions.</p>
          <Button variant="primary" onClick={onClose}>Done</Button>
        </div>
      )}
    </Sheet>
  );
}
