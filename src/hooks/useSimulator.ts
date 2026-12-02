"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useApi } from "./useApi";
import { useStore } from "./useStore";
import { historicalVol, impliedVol, type OptionType } from "@/lib/options/blackScholes";
import { strategyStats, yearsUntil, type Leg, type Strategy, type StrategyKind } from "@/lib/options/strategy";
import type { OptionsSimInput, OptionsSimResult } from "@/lib/timemachine/options";
import { expiryCloseMs } from "@/components/trade/OptionTicket";
import type { ChartPoint, OptionChain, OptionContract, Quote, YahooChartResult } from "@/types/market";

export interface SimForm {
  symbol: string;
  kind: StrategyKind;
  /** Option type for verticals. */
  verticalType: OptionType;
  expiry: number | null;
  strike: number | null;
  /** Second strike for verticals (the sold leg). */
  strike2: number | null;
  premium: number;
  premium2: number;
  iv: number;
  iv2: number;
  contracts: number;
  rate: number;
  targetFrac: number;
  stopFrac: number;
  seed: number;
  replays: number;
  manualPremium: boolean;
  manualIv: boolean;
  manualSpot: boolean;
  spot: number;
  detrend: boolean;
}

export const DEFAULT_FORM: SimForm = {
  symbol: "SPY", kind: "long_call", verticalType: "call", expiry: null, strike: null, strike2: null,
  premium: NaN, premium2: NaN, iv: NaN, iv2: NaN, contracts: 1, rate: 0.045, targetFrac: 0.5, stopFrac: 0.5,
  seed: 19, replays: 10000, manualPremium: false, manualIv: false, manualSpot: false, spot: NaN, detrend: false,
};

interface BarsResponse {
  symbol: string;
  intraday: YahooChartResult;
  intradayAsOf: number;
  daily: ChartPoint[];
  dailyAsOf: number;
}

const mid = (c?: OptionContract) => (!c ? NaN : c.bid > 0 && c.ask > 0 ? (c.bid + c.ask) / 2 : c.lastPrice);

export function legType(f: SimForm): OptionType {
  return f.kind === "long_put" ? "put" : f.kind === "long_call" ? "call" : f.verticalType;
}

export function useSimulator(initial: Partial<SimForm>) {
  const [form, setForm] = useState<SimForm>({ ...DEFAULT_FORM, ...initial });
  const rules = useStore((s) => s.rules);
  const sym = form.symbol;
  const quote = useApi<{ quotes: Quote[] }>(sym ? `/api/quote?symbols=${encodeURIComponent(sym)}` : null, 60_000);
  const chain = useApi<OptionChain>(sym ? `/api/options?symbol=${encodeURIComponent(sym)}${form.expiry ? `&date=${form.expiry}` : ""}` : null, 60_000);
  const bars = useApi<BarsResponse>(sym ? `/api/bars?symbol=${encodeURIComponent(sym)}` : null, 5 * 60_000);
  const q = quote.data?.quotes[0];
  const spot = form.manualSpot && form.spot > 0 ? form.spot : q?.price ?? chain.data?.underlyingPrice ?? NaN;
  const type = legType(form);
  const contracts = chain.data ? (type === "call" ? chain.data.calls : chain.data.puts) : [];
  const strikes = contracts.map((c) => c.strike);

  // Auto-fill expiry, ATM strike, premium and IV from the live chain unless the user overrode them.
  useEffect(() => {
    const c = chain.data;
    if (!c || !(spot > 0)) return;
    setForm((f) => {
      let next = f;
      if (!f.expiry || !c.expirations.includes(f.expiry)) {
        const target = Date.now() / 1000 + 28 * 86400;
        const exp = c.expirations.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a), c.expirations[0]);
        if (exp !== c.expiration) return { ...f, expiry: exp };
        next = { ...next, expiry: exp };
      }
      const list = legType(next) === "call" ? c.calls : c.puts;
      if (!list.length) return next;
      const has = (k: number | null) => k !== null && list.some((x) => x.strike === k);
      if (!has(next.strike)) {
        const atm = list.reduce((a, b) => (Math.abs(b.strike - spot) < Math.abs(a.strike - spot) ? b : a));
        next = { ...next, strike: atm.strike };
      }
      if (next.kind === "vertical" && !has(next.strike2)) {
        const idx = list.findIndex((x) => x.strike === next.strike);
        const step = legType(next) === "call" ? 2 : -2;
        next = { ...next, strike2: list[Math.min(list.length - 1, Math.max(0, idx + step))]?.strike ?? null };
      }
      const c1 = list.find((x) => x.strike === next.strike);
      const c2 = list.find((x) => x.strike === next.strike2);
      if (!next.manualPremium) next = { ...next, premium: Number(mid(c1).toFixed(2)), premium2: Number(mid(c2).toFixed(2)) };
      if (!next.manualIv) next = { ...next, iv: c1?.impliedVolatility ?? NaN, iv2: c2?.impliedVolatility ?? c1?.impliedVolatility ?? NaN };
      return next;
    });
  }, [chain.data, spot, form.kind, form.verticalType, form.strike, form.strike2, form.manualPremium, form.manualIv]);

  const expiryMs = form.expiry ? expiryCloseMs(form.expiry) : NaN;
  const strategy: Strategy | null = useMemo(() => {
    // A typed price drives the model: back out the IV it implies; chain IV if the price is impossible.
    const ivFor = (premium: number, strike: number, fallback: number) =>
      form.manualPremium && !form.manualIv && spot > 0
        ? impliedVol(type, premium, spot, strike, yearsUntil(expiryMs, Date.now()), form.rate) ?? fallback
        : fallback;
    if (!(form.strike && form.premium >= 0 && form.iv > 0 && Number.isFinite(expiryMs))) return null;
    const legs: Leg[] = [{ type, strike: form.strike, qty: 1, premium: form.premium, iv: ivFor(form.premium, form.strike, form.iv) }];
    if (form.kind === "vertical") {
      if (!(form.strike2 && form.premium2 >= 0 && form.iv2 > 0) || form.strike2 === form.strike) return null;
      legs.push({ type, strike: form.strike2, qty: -1, premium: form.premium2, iv: ivFor(form.premium2, form.strike2, form.iv2) });
    }
    return { kind: form.kind, legs, contracts: Math.max(1, Math.floor(form.contracts)), expiryMs };
  }, [form, type, expiryMs, spot]);

  const stats = useMemo(() => (strategy && spot > 0 ? strategyStats(strategy, spot) : null), [strategy, spot]);
  const hv30 = useMemo(() => (bars.data ? historicalVol(bars.data.daily.map((p) => p.c), 30) : null), [bars.data]);

  // The engine: trader-timemachine replays in a Web Worker; a newer input cancels the running one.
  const [sim, setSim] = useState<{ result: OptionsSimResult | null; error: string | null; running: boolean }>({ result: null, error: null, running: false });
  const worker = useRef<Worker | null>(null);
  const runId = useRef(0);
  const simInput: OptionsSimInput | null = useMemo(() => {
    if (!strategy || !bars.data || !(spot > 0)) return null;
    return {
      strategy, spot, rate: form.rate, targetFrac: form.targetFrac, stopFrac: form.stopFrac,
      replays: Math.min(50000, Math.max(1000, form.replays)), seed: form.seed, window: 2, nowMs: Date.now(),
      intraday: bars.data.intraday, daily: bars.data.daily, detrend: form.detrend,
    };
    // nowMs is captured when inputs change; re-running every second would change nothing material.
  }, [strategy, bars.data, spot, form.rate, form.targetFrac, form.stopFrac, form.replays, form.seed, form.detrend]);

  useEffect(() => {
    if (!simInput) return;
    const id = ++runId.current;
    setSim((s) => ({ ...s, running: true, error: null }));
    const timer = setTimeout(() => {
      worker.current?.terminate();
      const w = new Worker(new URL("../workers/timemachine.worker.ts", import.meta.url));
      worker.current = w;
      w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; result?: OptionsSimResult; error?: string }>) => {
        if (e.data.id !== runId.current) return;
        setSim({ result: e.data.ok ? e.data.result ?? null : null, error: e.data.ok ? null : e.data.error ?? "simulation failed", running: false });
        w.terminate();
        if (worker.current === w) worker.current = null;
      };
      w.onerror = () => id === runId.current && setSim({ result: null, error: "The simulation worker crashed.", running: false });
      w.postMessage({ id, input: simInput });
    }, 350);
    return () => clearTimeout(timer);
  }, [simInput]);

  useEffect(() => () => worker.current?.terminate(), []);

  return {
    form, setForm, rules, quote: q, chain, bars, spot, strikes, contracts, type, strategy, stats, hv30, sim,
    dataAsOf: q?.asOf ?? chain.data?.asOf ?? 0,
  };
}

export type SimulatorState = ReturnType<typeof useSimulator>;
