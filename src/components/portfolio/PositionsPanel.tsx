"use client";

import { useState } from "react";
import { Donut } from "@/components/charts/small";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Field, NumberInput, inputClass } from "@/components/ui/primitives";
import { actions } from "@/hooks/useStore";
import type { PositionRow } from "@/hooks/usePortfolio";
import { money, pct, signedMoney, tone, toneText } from "@/lib/format";

export function AllocationCard({ rows, invested }: { rows: PositionRow[]; invested: number }) {
  const slices = rows.filter((r) => r.marketValue).map((r) => ({ label: r.symbol, value: r.marketValue ?? 0 })).sort((a, b) => b.value - a.value);
  return (
    <Card className="p-5">
      <h2 className="mb-4 text-lg font-semibold">Allocation</h2>
      {slices.length ? (
        <Donut slices={slices} center={<div><div className="text-[11px] text-muted">Invested</div><div className="num text-sm font-semibold">{money(invested, 0)}</div></div>} />
      ) : <p className="text-sm text-muted">Add a position to see your allocation.</p>}
    </Card>
  );
}

export function PositionsTable({ rows }: { rows: PositionRow[] }) {
  if (!rows.length) return null;
  const cols = ["Ticker", "Shares", "Avg cost", "Price", "Market value", "Day P/L", "Total P/L", "Weight", ""];
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className="num w-full min-w-[760px] text-sm">
        <caption className="sr-only">Positions</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            {cols.map((c, i) => <th key={c || "actions"} scope="col" className={`px-4 py-2 font-medium sm:px-3 ${i > 0 && i < 8 ? "text-right" : ""}`}>{c || <span className="sr-only">Actions</span>}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol} className="border-b border-line">
              <th scope="row" className="px-4 py-3 text-left font-semibold sm:px-3"><TransitionLink href={`/stock/${r.symbol}`} className="press hover:underline">{r.symbol}</TransitionLink></th>
              <td className="px-3 text-right">{r.shares}</td>
              <td className="px-3 text-right">{money(r.avgCost)}</td>
              <td className="px-3 text-right">{money(r.price)}</td>
              <td className="px-3 text-right">{money(r.marketValue)}</td>
              <td className={`px-3 text-right ${toneText[tone(r.dayPnl)]}`}>{signedMoney(r.dayPnl)}</td>
              <td className={`px-3 text-right ${toneText[tone(r.totalPnl)]}`}>{signedMoney(r.totalPnl)} <span className="text-xs">({pct(r.totalPnlPct, 1, true)})</span></td>
              <td className="px-3 text-right">{r.weight !== null ? pct(r.weight * 100, 1) : "n/a"}</td>
              <td className="px-3 text-right">
                <button type="button" onClick={() => actions.removePosition(r.symbol)} aria-label={`Remove ${r.symbol}`}
                  className="press grid size-9 cursor-pointer place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-loss"><Icon name="trash" size={16} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Manual position entry (v1). A brokerage positions API replaces this form in v2. */
export function PositionForm() {
  const [symbol, setSymbol] = useState("");
  const [shares, setShares] = useState(NaN);
  const [cost, setCost] = useState(NaN);
  const valid = /^[A-Za-z.\-]{1,10}$/.test(symbol) && shares > 0 && cost > 0;
  return (
    <form className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        actions.upsertPosition({ symbol: symbol.toUpperCase(), shares, avgCost: cost });
        setSymbol(""); setShares(NaN); setCost(NaN);
      }}>
      <div className="col-span-2 sm:col-span-1">
        <Field label="Ticker" htmlFor="pos-symbol">
          <input id="pos-symbol" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="AAPL" autoComplete="off" className={inputClass} />
        </Field>
      </div>
      <Field label="Shares" htmlFor="pos-shares"><NumberInput id="pos-shares" value={shares} onChange={setShares} step={0.0001} min={0} placeholder="10" /></Field>
      <Field label="Avg cost" htmlFor="pos-cost"><NumberInput id="pos-cost" value={cost} onChange={setCost} step={0.01} min={0} prefix="$" placeholder="150.00" /></Field>
      <Button type="submit" variant="primary" disabled={!valid} className="col-span-2 sm:col-span-1">Save position</Button>
    </form>
  );
}

export function BuyingPowerCard({ cash }: { cash: number }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(cash);
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div>
        <div className="text-sm text-muted">War chest</div>
        {editing ? (
          <form className="mt-1 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); actions.setCash(draft || 0); setEditing(false); }}>
            <div className="w-40"><NumberInput id="cash" value={draft} onChange={setDraft} prefix="$" step={0.01} min={0} aria-label="War chest cash" /></div>
            <Button type="submit" variant="primary">Save</Button>
          </form>
        ) : <div className="num text-xl font-semibold">{money(cash)}</div>}
      </div>
      {!editing && <Button variant="ghost" onClick={() => { setDraft(cash); setEditing(true); }}>Set cash</Button>}
      <p className="w-full text-[11px] text-faint">Paper cash for option sims and risk rules. No brokerage is connected.</p>
    </Card>
  );
}
