/**
 * Callers: LiveFeed.ts (createFinnhubProvider). No prior Finnhub WS module.
 * Schemas: LiveCredentials + Finnhub trade JSON. Spec LIVE_TICKER.md.
 * User: "Provider is a swappable module with Finnhub's free WebSocket as the backup."
 */
import type { LiveCredentials, LiveProviderHandlers, LiveQuoteProvider } from "./types";

export function createFinnhubProvider(): LiveQuoteProvider {
  let ws: WebSocket | null = null;
  let symbols: string[] = [];

  function send(obj: unknown) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
  }

  function resubscribe() {
    for (const s of symbols) send({ type: "subscribe", symbol: s });
  }

  return {
    id: "finnhub",
    connect(creds: LiveCredentials, h: LiveProviderHandlers) {
      h.onStatus("connecting");
      const url = `wss://ws.finnhub.io?token=${encodeURIComponent(creds.finnhubKey)}`;
      try {
        ws = new WebSocket(url);
      } catch {
        h.onStatus("offline");
        h.onError("Could not open Finnhub WebSocket.");
        return;
      }
      ws.onopen = () => {
        h.onStatus("live");
        resubscribe();
      };
      ws.onmessage = (ev) => {
        let msg: { type?: string; data?: { s?: string; p?: number; t?: number; v?: number }[] };
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.type === "ping") {
          send({ type: "pong" });
          return;
        }
        if (msg.type === "error") {
          h.onStatus("auth_error");
          h.onError("Finnhub rejected the connection. Check FINNHUB_API_KEY in Settings.");
          return;
        }
        if (msg.type === "trade" && Array.isArray(msg.data)) {
          for (const d of msg.data) {
            if (!d.s || typeof d.p !== "number") continue;
            h.onTrade({
              symbol: d.s.toUpperCase(),
              price: d.p,
              size: typeof d.v === "number" ? d.v : 0,
              at: typeof d.t === "number" ? d.t : Date.now(),
            });
          }
        }
      };
      ws.onerror = () => h.onError("Finnhub WebSocket error.");
      ws.onclose = () => h.onStatus("offline");
    },
    setSymbols(next: string[]) {
      const prev = new Set(symbols);
      symbols = [...new Set(next.map((s) => s.toUpperCase()).filter(Boolean))];
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      for (const s of prev) {
        if (!symbols.includes(s)) send({ type: "unsubscribe", symbol: s });
      }
      for (const s of symbols) {
        if (!prev.has(s)) send({ type: "subscribe", symbol: s });
      }
    },
    disconnect() {
      try {
        ws?.close();
      } catch {
        /* ignore */
      }
      ws = null;
    },
  };
}
