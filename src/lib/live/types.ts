/**
 * Callers: src/lib/live/LiveFeed.ts, alpacaProvider.ts, finnhubProvider.ts, useLiveTicker.ts.
 * No prior live-quote types (Yahoo Quote is REST/delayed). Spec: LIVE_TICKER.md.
 * User: "Provider is a swappable module with Finnhub's free WebSocket as the backup."
 */
export type LiveFeedStatus =
  | "idle"
  | "connecting"
  | "live"
  | "reconnecting"
  | "offline"
  | "auth_error"
  | "no_keys";

export type LiveTrade = {
  symbol: string;
  price: number;
  size: number;
  at: number;
  halted?: boolean;
};

export type LiveQuoteTick = {
  symbol: string;
  bid: number;
  ask: number;
  at: number;
};

export type LiveProviderHandlers = {
  onTrade: (t: LiveTrade) => void;
  onQuote?: (q: LiveQuoteTick) => void;
  onStatus: (s: LiveFeedStatus, detail?: string) => void;
  onError: (message: string) => void;
};

export type LiveCredentials = {
  alpacaKey: string;
  alpacaSecret: string;
  finnhubKey: string;
};

export interface LiveQuoteProvider {
  readonly id: "alpaca" | "finnhub" | "backend";
  connect(creds: LiveCredentials, handlers: LiveProviderHandlers): void;
  setSymbols(symbols: string[]): void;
  disconnect(): void;
}
