import "server-only";

// THE market data file. Every quote, bar, chain and clock in the app comes through the
// functions exported here, so swapping Tradier for another provider means rewriting this
// one file and nothing else. Keys are read from the server environment only.
//
// Tradier API reference: https://documentation.tradier.com/brokerage-api/markets/
// Sandbox data is delayed 15 minutes; production data is real-time for account holders.

import type { Bar, MarketClock, OptionChain, OptionContract, Quote, Range, SearchResult } from "@/types/market";
import { cached } from "./cache";
import { fetchJson, MissingKeyError, UpstreamError } from "./http";
import { nyParts, nyWallToUtc, sessionOf } from "@/lib/time";

const ENV = (process.env.TRADIER_ENV ?? "sandbox").toLowerCase() === "production" ? "production" : "sandbox";
const BASE = ENV === "production" ? "https://api.tradier.com/v1" : "https://sandbox.tradier.com/v1";

export const PROVIDER = {
  name: `Tradier (${ENV})`,
  mode: ENV === "production" ? ("realtime" as const) : ("delayed" as const),
  env: ENV,
};

export function hasMarketKey(): boolean {
  return Boolean(process.env.TRADIER_API_KEY?.trim());
}

function key(): string {
  const k = process.env.TRADIER_API_KEY?.trim();
  if (!k) {
    throw new MissingKeyError(
      "TRADIER_API_KEY",
      "Add TRADIER_API_KEY to .env to load market data. See README: Tradier setup.",
    );
  }
  return k;
}

async function tradier<T>(path: string, params: Record<string, string | undefined>): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") qs.set(k, v);
  const url = `${BASE}${path}?${qs.toString()}`;
  try {
    return await fetchJson<T>(url, { headers: { Authorization: `Bearer ${key()}`, Accept: "application/json" } });
  } catch (e) {
    if (e instanceof UpstreamError && (e.status === 401 || e.status === 403)) {
      throw new UpstreamError(e.status, "Tradier rejected the key (HTTP " + e.status + "). Check TRADIER_API_KEY and TRADIER_ENV.");
    }
    throw e;
  }
}

/** Tradier returns a single object instead of a one-element array; normalize both. */
function list<T>(x: T | T[] | null | undefined): T[] {
  if (x == null) return [];
  return Array.isArray(x) ? x : [x];
}

function num(x: unknown): number | null {
  return typeof x === "number" && Number.isFinite(x) ? x : null;
}

// ---------------------------------------------------------------- quotes

interface TQuote {
  symbol: string;
  description?: string;
  type?: string;
  last?: number | null;
  change?: number | null;
  change_percentage?: number | null;
  volume?: number | null;
  average_volume?: number | null;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  close?: number | null;
  prevclose?: number | null;
  bid?: number | null;
  ask?: number | null;
  week_52_high?: number | null;
  week_52_low?: number | null;
  trade_date?: number | null;
}

function toQuote(q: TQuote): Quote {
  return {
    symbol: q.symbol,
    name: q.description ?? q.symbol,
    last: num(q.last),
    change: num(q.change),
    changePct: num(q.change_percentage),
    open: num(q.open),
    high: num(q.high),
    low: num(q.low),
    prevClose: num(q.prevclose),
    bid: num(q.bid),
    ask: num(q.ask),
    volume: num(q.volume),
    avgVolume: num(q.average_volume),
    week52High: num(q.week_52_high),
    week52Low: num(q.week_52_low),
    type: q.type ?? "stock",
    asOf: num(q.trade_date) && q.trade_date ? q.trade_date : null,
  };
}

const QUOTE_TTL = ENV === "production" ? 3_000 : 15_000;

export async function getQuotes(symbols: string[]) {
  const syms = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))].sort();
  if (!syms.length) return { value: [] as Quote[], cached: false, storedAt: Date.now() };
  return cached(`quotes:${syms.join(",")}`, QUOTE_TTL, async () => {
    const out: Quote[] = [];
    for (let i = 0; i < syms.length; i += 100) {
      const chunk = syms.slice(i, i + 100);
      const r = await tradier<{ quotes?: { quote?: TQuote | TQuote[]; unmatched_symbols?: unknown } }>(
        "/markets/quotes",
        { symbols: chunk.join(","), greeks: "false" },
      );
      out.push(...list(r.quotes?.quote).map(toQuote));
    }
    return out;
  });
}

// ---------------------------------------------------------------- bars

interface TDay {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface TTimesale {
  time: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function isoDay(ms: number): string {
  return nyParts(ms).date;
}

/** Daily (or weekly) bars between two dates, oldest first. */
export async function getDailyBars(symbol: string, start: string, end: string, interval: "daily" | "weekly" = "daily") {
  const sym = symbol.toUpperCase();
  return cached(`daily:${sym}:${interval}:${start}:${end}`, 10 * 60_000, async () => {
    const r = await tradier<{ history?: { day?: TDay | TDay[] } | null }>("/markets/history", {
      symbol: sym,
      interval,
      start,
      end,
    });
    return list(r.history?.day)
      .filter((d) => [d.open, d.high, d.low, d.close].every((x) => typeof x === "number"))
      .map<Bar>((d) => ({
        t: nyWallToUtc(`${d.date}T09:30:00`),
        date: d.date,
        time: "16:00",
        o: d.open,
        h: d.high,
        l: d.low,
        c: d.close,
        v: d.volume ?? 0,
        session: "regular",
      }));
  });
}

/**
 * Intraday bars from Tradier time & sales. Tradier keeps about 40 days of 5-minute bars.
 * `session: "all"` includes pre-market and after-hours bars (used for extended-hours shading).
 */
export async function getIntradayBars(
  symbol: string,
  interval: "1min" | "5min" | "15min",
  startDay: string,
  endDay: string,
  session: "all" | "open" = "open",
) {
  const sym = symbol.toUpperCase();
  const ttl = endDay >= isoDay(Date.now()) ? 60_000 : 30 * 60_000;
  return cached(`ts:${sym}:${interval}:${startDay}:${endDay}:${session}`, ttl, async () => {
    const r = await tradier<{ series?: { data?: TTimesale | TTimesale[] } | null }>("/markets/timesales", {
      symbol: sym,
      interval,
      start: `${startDay} ${session === "all" ? "04:00" : "09:30"}`,
      end: `${endDay} ${session === "all" ? "20:00" : "16:00"}`,
      session_filter: session,
    });
    return list(r.series?.data)
      .filter((d) => [d.open, d.high, d.low, d.close].every((x) => typeof x === "number"))
      .map<Bar>((d) => {
        const date = d.time.slice(0, 10);
        const time = d.time.slice(11, 16);
        const minutes = +time.slice(0, 2) * 60 + +time.slice(3, 5);
        return {
          t: nyWallToUtc(d.time),
          date,
          time,
          o: d.open,
          h: d.high,
          l: d.low,
          c: d.close,
          v: d.volume ?? 0,
          session: sessionOf(minutes),
        };
      });
  });
}

function addDays(day: string, n: number): string {
  const t = Date.parse(day + "T12:00:00Z") + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Chart bars for a range pill. 1D uses 5-minute bars with extended hours. */
export async function getRangeBars(symbol: string, range: Range) {
  const today = isoDay(Date.now());
  switch (range) {
    case "1D": {
      // Walk back to the most recent day that has bars (weekends, holidays, pre-open).
      const r = await getIntradayBars(symbol, "5min", addDays(today, -6), today, "all");
      const days = [...new Set(r.value.map((b) => b.date))].sort();
      const last = days[days.length - 1];
      return { ...r, value: r.value.filter((b) => b.date === last) };
    }
    case "1W":
      return getIntradayBars(symbol, "15min", addDays(today, -7), today, "open");
    case "1M":
      return getDailyBars(symbol, addDays(today, -31), today);
    case "3M":
      return getDailyBars(symbol, addDays(today, -92), today);
    case "1Y":
      return getDailyBars(symbol, addDays(today, -366), today);
    case "ALL":
      return getDailyBars(symbol, addDays(today, -365 * 10), today, "weekly");
  }
}

// ---------------------------------------------------------------- options

export async function getExpirations(symbol: string) {
  const sym = symbol.toUpperCase();
  return cached(`exp:${sym}`, 30 * 60_000, async () => {
    const r = await tradier<{ expirations?: { date?: string | string[] } | null }>("/markets/options/expirations", {
      symbol: sym,
      includeAllRoots: "true",
    });
    return list(r.expirations?.date).sort();
  });
}

interface TOption {
  symbol: string;
  underlying: string;
  strike: number;
  option_type: "call" | "put";
  expiration_date: string;
  bid: number | null;
  ask: number | null;
  last: number | null;
  volume: number | null;
  open_interest: number | null;
  greeks?: {
    delta?: number;
    gamma?: number;
    theta?: number;
    vega?: number;
    rho?: number;
    mid_iv?: number;
    bid_iv?: number;
    ask_iv?: number;
    updated_at?: string;
  } | null;
}

export async function getChain(symbol: string, expiration: string) {
  const sym = symbol.toUpperCase();
  return cached(`chain:${sym}:${expiration}`, ENV === "production" ? 10_000 : 30_000, async () => {
    const r = await tradier<{ options?: { option?: TOption | TOption[] } | null }>("/markets/options/chains", {
      symbol: sym,
      expiration,
      greeks: "true",
    });
    const rows = list(r.options?.option).map<OptionContract>((o) => ({
      symbol: o.symbol,
      underlying: o.underlying,
      type: o.option_type,
      strike: o.strike,
      expiration: o.expiration_date,
      bid: num(o.bid),
      ask: num(o.ask),
      last: num(o.last),
      volume: num(o.volume),
      openInterest: num(o.open_interest),
      greeks: o.greeks
        ? {
            delta: num(o.greeks.delta),
            gamma: num(o.greeks.gamma),
            theta: num(o.greeks.theta),
            vega: num(o.greeks.vega),
            rho: num(o.greeks.rho),
            midIv: num(o.greeks.mid_iv),
            bidIv: num(o.greeks.bid_iv),
            askIv: num(o.greeks.ask_iv),
            updatedAt: o.greeks.updated_at ?? null,
          }
        : null,
    }));
    const chain: OptionChain = {
      symbol: sym,
      expiration,
      calls: rows.filter((o) => o.type === "call").sort((a, b) => a.strike - b.strike),
      puts: rows.filter((o) => o.type === "put").sort((a, b) => a.strike - b.strike),
      asOf: Date.now(),
    };
    return chain;
  });
}

// ---------------------------------------------------------------- clock and search

export async function getClock() {
  return cached("clock", 30_000, async () => {
    const r = await tradier<{
      clock?: { state?: string; description?: string; timestamp?: number; next_change?: string; next_state?: string };
    }>("/markets/clock", {});
    const c = r.clock ?? {};
    const state = (["open", "closed", "premarket", "postmarket"].includes(c.state ?? "") ? c.state : "closed") as MarketClock["state"];
    const clock: MarketClock = {
      state,
      description: c.description ?? "",
      timestamp: (c.timestamp ?? Date.now() / 1000) * 1000,
      nextChange: c.next_change ?? null,
      nextState: c.next_state ?? null,
    };
    return clock;
  });
}

export async function searchSymbols(q: string) {
  const query = q.trim();
  return cached(`lookup:${query.toLowerCase()}`, 60 * 60_000, async () => {
    const r = await tradier<{ securities?: { security?: { symbol: string; exchange: string; type: string; description: string } | { symbol: string; exchange: string; type: string; description: string }[] } | null }>(
      "/markets/lookup",
      { q: query, types: "stock,etf,index" },
    );
    return list(r.securities?.security)
      .slice(0, 25)
      .map<SearchResult>((s) => ({ symbol: s.symbol, name: s.description, exchange: s.exchange, type: s.type }));
  });
}
