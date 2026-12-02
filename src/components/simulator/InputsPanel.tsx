"use client";

import { useState } from "react";
import { Button, Card, DataStamp, Field, NumberInput, Segmented, inputClass } from "@/components/ui/primitives";
import type { SimulatorState, SimForm } from "@/hooks/useSimulator";
import { expiryLabel, money, num } from "@/lib/format";
import { MULTIPLIER } from "@/lib/options/strategy";
import { expiryCloseMs } from "@/components/trade/OptionTicket";

export function InputsPanel({ s }: { s: SimulatorState }) {
  const { form, setForm, chain, spot, strikes, contracts, strategy } = s;
  const [symbolDraft, setSymbolDraft] = useState(form.symbol);
  const set = (patch: Partial<SimForm>) => setForm((f) => ({ ...f, ...patch }));
  const expirations = chain.data?.expirations ?? [];
  const c1 = contracts.find((c) => c.strike === form.strike);
  const c2 = contracts.find((c) => c.strike === form.strike2);
  const vertical = form.kind === "vertical";
  // IV the model actually uses: backed out of a typed price unless the user set IV by hand.
  const iv1 = form.manualIv ? form.iv : strategy?.legs[0]?.iv ?? form.iv;
  const iv2 = form.manualIv ? form.iv2 : strategy?.legs[1]?.iv ?? form.iv2;
  const perContract = (form.premium - (vertical ? form.premium2 : 0)) * MULTIPLIER;
  const n = Math.max(1, Math.floor(form.contracts));

  return (
    <Card className="flex flex-col gap-5 p-5">
      <form className="flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        const v = symbolDraft.trim().toUpperCase();
        if (/^[A-Z.\-]{1,10}$/.test(v)) setForm((f) => ({ ...f, symbol: v, expiry: null, strike: null, strike2: null, manualPremium: false, manualIv: false, manualSpot: false }));
      }}>
        <div className="flex-1">
          <label htmlFor="sim-symbol" className="sr-only">Underlying ticker</label>
          <input id="sim-symbol" value={symbolDraft} onChange={(e) => setSymbolDraft(e.target.value.toUpperCase())} className={`${inputClass} font-semibold`} placeholder="Ticker" autoComplete="off" />
        </div>
        <Button type="submit" variant="secondary">Load</Button>
      </form>
      <p className="-mt-3 text-sm text-muted">{form.symbol} {Number.isFinite(spot) ? money(spot) : ""}</p>

      <Field label="Strategy" htmlFor="sim-kind">
        <Segmented label="Strategy" value={form.kind} onChange={(k) => set({ kind: k, strike2: null })}
          options={[{ value: "long_call", label: "Call" }, { value: "long_put", label: "Put" }, { value: "vertical", label: "Vertical" }] as const}
          tones={{ long_put: "var(--color-loss)" }} />
      </Field>
      {vertical && (
        <Segmented label="Vertical type" value={form.verticalType} onChange={(t) => set({ verticalType: t, strike: null, strike2: null })}
          options={[{ value: "call", label: "Call spread" }, { value: "put", label: "Put spread" }] as const} />
      )}

      <Field label="Expiration" htmlFor="sim-expiry">
        <select id="sim-expiry" className={inputClass} value={form.expiry ?? ""} onChange={(e) => set({ expiry: Number(e.target.value), manualPremium: false, manualIv: false })}>
          {!expirations.length && <option value="">Loading…</option>}
          {expirations.map((e) => {
            const dte = Math.max(0, Math.ceil((expiryCloseMs(e) - Date.now()) / 86400_000));
            return <option key={e} value={e}>{expiryLabel(e)} · {dte} {dte === 1 ? "day" : "days"}</option>;
          })}
        </select>
      </Field>

      <div className={`grid gap-3 ${vertical ? "grid-cols-2" : "grid-cols-1"}`}>
        <Field label={vertical ? "Strike bought" : "Strike"} htmlFor="sim-strike">
          <select id="sim-strike" className={inputClass} value={form.strike ?? ""} onChange={(e) => set({ strike: Number(e.target.value), manualPremium: false, manualIv: false })}>
            {strikes.map((k) => <option key={k} value={k}>{num(k)}</option>)}
          </select>
        </Field>
        {vertical && (
          <Field label="Strike sold" htmlFor="sim-strike2">
            <select id="sim-strike2" className={inputClass} value={form.strike2 ?? ""} onChange={(e) => set({ strike2: Number(e.target.value), manualPremium: false, manualIv: false })}>
              {strikes.map((k) => <option key={k} value={k}>{num(k)}</option>)}
            </select>
          </Field>
        )}
      </div>

      <div className={`grid gap-3 ${vertical ? "grid-cols-2" : "grid-cols-1"}`}>
        <Field label={vertical ? "Price paid" : "Option price"} htmlFor="sim-prem" hint={c1 ? `bid ${money(c1.bid)} · ask ${money(c1.ask)}` : undefined}>
          <NumberInput id="sim-prem" value={form.premium} prefix="$" step={0.01} min={0} onChange={(v) => set({ premium: v, manualPremium: true })} />
        </Field>
        {vertical && (
          <Field label="Price received" htmlFor="sim-prem2" hint={c2 ? `bid ${money(c2.bid)} · ask ${money(c2.ask)}` : undefined}>
            <NumberInput id="sim-prem2" value={form.premium2} prefix="$" step={0.01} min={0} onChange={(v) => set({ premium2: v, manualPremium: true })} />
          </Field>
        )}
      </div>

      <Field label="Contracts" htmlFor="sim-n"><NumberInput id="sim-n" value={form.contracts} step={1} min={1} onChange={(v) => set({ contracts: Math.max(1, Math.floor(v || 1)) })} /></Field>
      {Number.isFinite(perContract) && (
        <p className="-mt-2 text-sm">
          <span className="font-semibold">{money(perContract)}</span> <span className="text-muted">per contract · </span>
          <span className="font-semibold">{money(perContract * n)}</span> <span className="text-muted">total cost</span>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Take profit" htmlFor="sim-t" hint="of max profit"><NumberInput id="sim-t" value={Math.round(form.targetFrac * 100)} suffix="%" step={5} min={5} max={100} onChange={(v) => set({ targetFrac: Math.min(1, Math.max(0.05, (v || 50) / 100)) })} /></Field>
        <Field label="Stop loss" htmlFor="sim-s" hint="of max loss"><NumberInput id="sim-s" value={Math.round(form.stopFrac * 100)} suffix="%" step={5} min={5} max={100} onChange={(v) => set({ stopFrac: Math.min(1, Math.max(0.05, (v || 50) / 100)) })} /></Field>
      </div>
      {(form.manualPremium || form.manualIv || form.manualSpot) && (
        <Button variant="ghost" onClick={() => set({ manualPremium: false, manualIv: false, manualSpot: false })}>Reset to market prices</Button>
      )}
      <p className="text-[11px] leading-relaxed text-faint">For a single call or put, take profit is a percent of the price you paid (max profit has no ceiling).</p>

      <details>
        <summary className="cursor-pointer text-sm font-medium text-[var(--accent)]">Model settings (optional, auto-filled)</summary>
        <div className="mt-4 flex flex-col gap-4">
          <Field label="Current price" htmlFor="sim-spot" hint={form.manualSpot ? "Manual override" : "Auto-filled (delayed)"}>
            <NumberInput id="sim-spot" value={Number.isFinite(spot) ? Number(spot.toFixed(2)) : NaN} prefix="$" step={0.01}
              onChange={(v) => set({ spot: v, manualSpot: true })} />
          </Field>
          <DataStamp asOf={s.dataAsOf || undefined} />
          <div className={`grid gap-3 ${vertical ? "grid-cols-2" : "grid-cols-1"}`}>
            <Field label={vertical ? "Volatility, bought" : "Volatility (IV)"} htmlFor="sim-iv" hint={form.manualIv ? "Manual override" : form.manualPremium ? "Worked out from your price" : "From the chain"}>
              <NumberInput id="sim-iv" value={Number((iv1 * 100).toFixed(1))} suffix="%" step={0.5} min={1} onChange={(v) => set({ iv: v / 100, manualIv: true })} />
            </Field>
            {vertical && (
              <Field label="Volatility, sold" htmlFor="sim-iv2"><NumberInput id="sim-iv2" value={Number((iv2 * 100).toFixed(1))} suffix="%" step={0.5} onChange={(v) => set({ iv2: v / 100, manualIv: true })} /></Field>
            )}
          </div>
          <Field label="Interest rate" htmlFor="sim-rate" hint="Cash yield used in option pricing. Leave at 4.5%.">
            <NumberInput id="sim-rate" value={Number((form.rate * 100).toFixed(2))} suffix="%" step={0.05} onChange={(v) => set({ rate: (v || 0) / 100 })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Replays" htmlFor="sim-r"><NumberInput id="sim-r" value={form.replays} step={1000} min={1000} max={50000} onChange={(v) => set({ replays: Math.min(50000, Math.max(1000, Math.floor(v || 10000))) })} /></Field>
            <Field label="Seed" htmlFor="sim-seed" hint="Picks which random replays run. Leave it."><NumberInput id="sim-seed" value={form.seed} step={1} min={0} onChange={(v) => set({ seed: Math.max(0, Math.floor(v || 0)) })} /></Field>
          </div>
          <Field label="Replay pool" htmlFor="sim-trend" hint="As recorded = the skill's method. Trend removed keeps the recent volatility but drops the recent drift.">
            <Segmented label="Replay pool trend" value={form.detrend ? "removed" : "recorded"} onChange={(v) => set({ detrend: v === "removed" })}
              options={[{ value: "recorded", label: "As recorded" }, { value: "removed", label: "Trend removed" }] as const} />
          </Field>
        </div>
      </details>
    </Card>
  );
}
