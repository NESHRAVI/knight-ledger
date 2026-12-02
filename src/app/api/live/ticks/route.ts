/**
 * Callers: LiveFeed / useLiveTicker. Server-side Alpaca/Finnhub so webview avoids CORS.
 * User: "Make all outside requests (Reddit, Alpaca, Finnhub, Nasdaq, Yahoo) from the app's backend"
 */
import type { NextRequest } from "next/server";
import { runtimeSecret } from "@/lib/desktop/runtimeSecrets";
import { cached } from "@/services/cache";

export const dynamic = "force-dynamic";

type Tick = {
  symbol: string;
  price: number;
  at: number;
  change?: number;
  changePercent?: number;
  previousClose?: number;
};

function headerOrSecret(req: NextRequest, header: string, envKey: string): string {
  return (req.headers.get(header) || runtimeSecret(envKey)).trim();
}

async function alpacaSnapshots(req: NextRequest, symbols: string[]): Promise<Tick[] | null> {
  const key = headerOrSecret(req, "x-war-room-alpaca-key", "ALPACA_API_KEY");
  const secret = headerOrSecret(req, "x-war-room-alpaca-secret", "ALPACA_API_SECRET");
  if (!key || !secret || !symbols.length) return null;
  const url = `https://data.alpaca.markets/v2/stocks/snapshots?symbols=${encodeURIComponent(symbols.join(","))}&feed=iex`;
  const res = await fetch(url, {
    headers: { "APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json()) as Record<string, { latestTrade?: { p?: number; t?: string }; prevDailyBar?: { c?: number }; dailyBar?: { c?: number } }>;
  const out: Tick[] = [];
  for (const [sym, snap] of Object.entries(json)) {
    const price = snap.latestTrade?.p ?? snap.dailyBar?.c;
    if (typeof price !== "number") continue;
    const prev = snap.prevDailyBar?.c;
    const at = snap.latestTrade?.t ? Date.parse(snap.latestTrade.t) : Date.now();
    out.push({
      symbol: sym.toUpperCase(),
      price,
      at: Number.isFinite(at) ? at : Date.now(),
      previousClose: prev,
      change: prev != null ? price - prev : undefined,
      changePercent: prev ? ((price - prev) / prev) * 100 : undefined,
    });
  }
  return out;
}

async function finnhubQuotes(req: NextRequest, symbols: string[]): Promise<Tick[] | null> {
  const token = headerOrSecret(req, "x-war-room-finnhub-key", "FINNHUB_API_KEY");
  if (!token || !symbols.length) return null;
  const list = symbols.slice(0, 20);
  // Finnhub free allows ~60 calls/min and the client polls every second: refresh each ticker
  // at most once per (tickers x 1.2s), about 50 calls/min total. Failures are cached too.
  // shortcut: budget is per server process and per ticker list; upgrade to a global token bucket if more Finnhub endpoints are added.
  const ttlMs = Math.max(1_000, list.length * 1_200);
  const out: Tick[] = [];
  for (const sym of list) {
    const { value } = await cached(`finnhub:${sym}`, ttlMs, async (): Promise<Tick | null> => {
      const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(sym)}&token=${encodeURIComponent(token)}`, { cache: "no-store" });
      if (!res.ok) return null;
      const q = (await res.json()) as { c?: number; pc?: number; t?: number };
      if (typeof q.c !== "number" || q.c <= 0) return null;
      return {
        symbol: sym.toUpperCase(),
        price: q.c,
        at: (q.t ?? Math.floor(Date.now() / 1000)) * 1000,
        previousClose: q.pc,
        change: q.pc != null ? q.c - q.pc : undefined,
        changePercent: q.pc ? ((q.c - q.pc) / q.pc) * 100 : undefined,
      };
    });
    if (value) out.push(value);
  }
  return out;
}

export async function GET(req: NextRequest) {
  const symbols = (req.nextUrl.searchParams.get("symbols") || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 40);
  if (!symbols.length) return Response.json({ ticks: [], source: "none", asOf: Date.now() });
  try {
    const fromAlpaca = await alpacaSnapshots(req, symbols);
    if (fromAlpaca?.length) return Response.json({ ticks: fromAlpaca, source: "alpaca", asOf: Date.now(), delayed: false });
    const fromFh = await finnhubQuotes(req, symbols);
    if (fromFh?.length) return Response.json({ ticks: fromFh, source: "finnhub", asOf: Date.now(), delayed: false });
    return Response.json({ ticks: [], source: "none", asOf: Date.now(), error: "No live keys configured. Add Alpaca or Finnhub in Settings." });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Live ticks failed", ticks: [], asOf: Date.now() }, { status: 500 });
  }
}
