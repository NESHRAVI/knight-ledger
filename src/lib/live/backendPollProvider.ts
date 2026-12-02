/**
 * Callers: LiveFeed.ts. Polls /api/live/ticks so Alpaca/Finnhub stay server-side (no CORS).
 * User: "Make all outside requests … from the app's backend, not the browser view"
 */
import type { LiveCredentials, LiveProviderHandlers, LiveQuoteProvider } from "./types";

const INTERVAL_MS = 1000;

export function createBackendPollProvider(): LiveQuoteProvider {
  let timer: ReturnType<typeof setInterval> | null = null;
  let handlers: LiveProviderHandlers | null = null;
  let symbols: string[] = [];
  let stopped = true;
  let creds: LiveCredentials | null = null;

  async function tick() {
    if (stopped || !handlers || !symbols.length) return;
    try {
      const url = `/api/live/ticks?symbols=${encodeURIComponent(symbols.join(","))}`;
      // Browser keys (Settings / localStorage) ride along; the route falls back to env / desktop keychain.
      const res = await fetch(url, {
        cache: "no-store",
        headers: {
          "x-war-room-alpaca-key": creds?.alpacaKey || "",
          "x-war-room-alpaca-secret": creds?.alpacaSecret || "",
          "x-war-room-finnhub-key": creds?.finnhubKey || "",
        },
      });
      const body = (await res.json()) as {
        ticks?: { symbol: string; price: number; at: number }[];
        error?: string;
        source?: string;
      };
      if (!res.ok) {
        handlers.onStatus("offline", body.error || `HTTP ${res.status}`);
        return;
      }
      if (body.error && (!body.ticks || !body.ticks.length)) {
        if (/key/i.test(body.error)) handlers.onStatus("no_keys", body.error);
        else handlers.onStatus("offline", body.error);
        return;
      }
      handlers.onStatus("live");
      for (const t of body.ticks || []) {
        if (typeof t.price === "number" && t.price > 0) {
          handlers.onTrade({
            symbol: t.symbol.toUpperCase(),
            price: t.price,
            size: 0,
            at: t.at || Date.now(),
          });
        }
      }
    } catch (e) {
      handlers?.onStatus("offline", e instanceof Error ? e.message : "Live poll failed");
    }
  }

  return {
    id: "backend",
    connect(c: LiveCredentials, h: LiveProviderHandlers) {
      creds = c;
      handlers = h;
      stopped = false;
      h.onStatus("connecting");
      void tick();
      timer = setInterval(() => void tick(), INTERVAL_MS);
    },
    setSymbols(next: string[]) {
      symbols = next.map((s) => s.toUpperCase()).filter(Boolean);
      void tick();
    },
    disconnect() {
      stopped = true;
      if (timer) clearInterval(timer);
      timer = null;
      handlers = null;
    },
  };
}
