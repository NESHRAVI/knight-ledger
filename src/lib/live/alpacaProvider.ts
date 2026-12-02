/**
 * Callers: LiveFeed.ts (createAlpacaProvider). No prior Alpaca WS module.
 * Schemas: LiveCredentials + Alpaca IEX JSON (T=t/q/success/error). Spec LIVE_TICKER.md.
 * User: "Alpaca's free real-time WebSocket (IEX feed) for trades and quotes".
 */
import type { LiveCredentials, LiveProviderHandlers, LiveQuoteProvider } from "./types";

const URL = "wss://stream.data.alpaca.markets/v2/iex";

export function createAlpacaProvider(): LiveQuoteProvider {
  let ws: WebSocket | null = null;
  let handlers: LiveProviderHandlers | null = null;
  let symbols: string[] = [];
  let authenticated = false;

  function send(obj: unknown) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
  }

  function subscribe() {
    if (!authenticated || !symbols.length) return;
    send({ action: "subscribe", trades: symbols, quotes: symbols });
  }

  return {
    id: "alpaca",
    connect(creds: LiveCredentials, h: LiveProviderHandlers) {
      handlers = h;
      authenticated = false;
      h.onStatus("connecting");
      try {
        ws = new WebSocket(URL);
      } catch {
        h.onStatus("offline");
        h.onError("Could not open Alpaca WebSocket.");
        return;
      }
      ws.onopen = () => {
        send({ action: "auth", key: creds.alpacaKey, secret: creds.alpacaSecret });
      };
      ws.onmessage = (ev) => {
        let msgs: unknown;
        try {
          msgs = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        const list = Array.isArray(msgs) ? msgs : [msgs];
        for (const raw of list) {
          const m = raw as Record<string, unknown>;
          const T = m.T;
          if (T === "success" && m.msg === "authenticated") {
            authenticated = true;
            h.onStatus("live");
            subscribe();
            continue;
          }
          if (T === "success" && m.msg === "connected") continue;
          if (T === "error") {
            const msg = String(m.msg ?? "Alpaca auth failed");
            h.onStatus("auth_error", msg);
            h.onError(msg);
            continue;
          }
          if (T === "t" && typeof m.S === "string" && typeof m.p === "number") {
            const t =
              typeof m.t === "string" ? Date.parse(m.t) : typeof m.t === "number" ? m.t : Date.now();
            h.onTrade({
              symbol: m.S.toUpperCase(),
              price: m.p,
              size: typeof m.s === "number" ? m.s : 0,
              at: Number.isFinite(t) ? t : Date.now(),
            });
            continue;
          }
          if (T === "q" && typeof m.S === "string") {
            h.onQuote?.({
              symbol: m.S.toUpperCase(),
              bid: typeof m.bp === "number" ? m.bp : 0,
              ask: typeof m.ap === "number" ? m.ap : 0,
              at: Date.now(),
            });
            continue;
          }
          if (T === "s" && typeof m.S === "string") {
            const status = String(m.sc ?? m.status ?? "").toLowerCase();
            if (status.includes("halt")) {
              h.onTrade({
                symbol: m.S.toUpperCase(),
                price: typeof m.p === "number" ? m.p : 0,
                size: 0,
                at: Date.now(),
                halted: true,
              });
            }
          }
        }
      };
      ws.onerror = () => {
        h.onError("Alpaca WebSocket error.");
      };
      ws.onclose = () => {
        authenticated = false;
        h.onStatus("offline");
      };
    },
    setSymbols(next: string[]) {
      const prev = symbols;
      symbols = [...new Set(next.map((s) => s.toUpperCase()).filter(Boolean))];
      if (!authenticated) return;
      const unsub = prev.filter((s) => !symbols.includes(s));
      if (unsub.length) send({ action: "unsubscribe", trades: unsub, quotes: unsub });
      subscribe();
    },
    disconnect() {
      authenticated = false;
      try {
        ws?.close();
      } catch {
        /* ignore */
      }
      ws = null;
      handlers = null;
    },
  };
}
