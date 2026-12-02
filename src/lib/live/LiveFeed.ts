/**
 * Callers: useLiveTicker.ts. Shared live feed; prefers backend poll (no browser CORS).
 * User: outside requests from app backend; Robinhood-style live ticker.
 */
import { createAlpacaProvider } from "./alpacaProvider";
import { createBackendPollProvider } from "./backendPollProvider";
import { createFinnhubProvider } from "./finnhubProvider";
import type {
  LiveCredentials,
  LiveFeedStatus,
  LiveQuoteProvider,
  LiveTrade,
} from "./types";

export type LiveTickState = {
  price: number;
  at: number;
  direction: "up" | "down" | "flat";
  halted: boolean;
};

type Listener = (symbol: string, tick: LiveTickState) => void;
type StatusListener = (status: LiveFeedStatus, detail?: string, provider?: string) => void;

const THROTTLE_MS = 250;
const MAX_SYMBOLS = 40;

class LiveFeedController {
  private provider: LiveQuoteProvider | null = null;
  private providerId: "alpaca" | "finnhub" | "backend" | null = null;
  private creds: LiveCredentials | null = null;
  private focusCounts = new Map<string, number>();
  private watchlist: string[] = [];
  private status: LiveFeedStatus = "idle";
  private statusDetail = "";
  private backoffMs = 1000;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;
  private preferBackend = true;

  private latest = new Map<string, LiveTickState>();
  private pending = new Map<string, LiveTrade>();
  private throttleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private tickListeners = new Set<Listener>();
  private statusListeners = new Set<StatusListener>();

  getStatus() {
    return { status: this.status, detail: this.statusDetail, provider: this.providerId };
  }

  getTick(symbol: string) {
    return this.latest.get(symbol.toUpperCase());
  }

  subscribeTicks(fn: Listener) {
    this.tickListeners.add(fn);
    return () => this.tickListeners.delete(fn);
  }

  subscribeStatus(fn: StatusListener) {
    this.statusListeners.add(fn);
    fn(this.status, this.statusDetail, this.providerId ?? undefined);
    return () => this.statusListeners.delete(fn);
  }

  setCredentials(creds: LiveCredentials) {
    const same =
      this.creds &&
      this.creds.alpacaKey === creds.alpacaKey &&
      this.creds.alpacaSecret === creds.alpacaSecret &&
      this.creds.finnhubKey === creds.finnhubKey;
    this.creds = creds;
    if (!same) this.restart();
  }

  setWatchlist(symbols: string[]) {
    this.watchlist = symbols.map((s) => s.toUpperCase());
    this.applySymbols();
    if (this.watchlist.length) this.ensureConnected();
  }

  retain(symbol: string) {
    const s = symbol.toUpperCase();
    this.focusCounts.set(s, (this.focusCounts.get(s) ?? 0) + 1);
    this.applySymbols();
    this.ensureConnected();
    return () => {
      const n = (this.focusCounts.get(s) ?? 1) - 1;
      if (n <= 0) this.focusCounts.delete(s);
      else this.focusCounts.set(s, n);
      this.applySymbols();
    };
  }

  private setStatus(s: LiveFeedStatus, detail?: string) {
    this.status = s;
    this.statusDetail = detail ?? "";
    for (const fn of this.statusListeners) fn(s, this.statusDetail, this.providerId ?? undefined);
  }

  private activeSymbols(): string[] {
    const set = new Set<string>([...this.focusCounts.keys(), ...this.watchlist]);
    return [...set].slice(0, MAX_SYMBOLS);
  }

  private applySymbols() {
    this.provider?.setSymbols(this.activeSymbols());
  }

  private ensureConnected() {
    if (this.status === "auth_error") return;
    if (this.status === "live" || this.status === "connecting" || this.status === "reconnecting") {
      return;
    }
    this.startProvider();
  }

  private pickProvider(): LiveQuoteProvider | null {
    // Always prefer server-side poll so the webview never talks to Alpaca/Finnhub directly.
    if (this.preferBackend) {
      this.providerId = "backend";
      return createBackendPollProvider();
    }
    if (!this.creds) return null;
    const hasAlpaca = Boolean(this.creds.alpacaKey && this.creds.alpacaSecret);
    const hasFinnhub = Boolean(this.creds.finnhubKey);
    if (hasAlpaca) {
      this.providerId = "alpaca";
      return createAlpacaProvider();
    }
    if (hasFinnhub) {
      this.providerId = "finnhub";
      return createFinnhubProvider();
    }
    this.providerId = null;
    return null;
  }

  private startProvider() {
    if (typeof window === "undefined") return;
    this.clearReconnect();
    this.intentionalClose = false;
    this.provider?.disconnect();
    this.provider = null;

    const p = this.pickProvider();
    if (!p) {
      this.setStatus("no_keys");
      return;
    }
    this.provider = p;
    this.setStatus(this.backoffMs > 1000 ? "reconnecting" : "connecting");

    p.connect(this.creds ?? { alpacaKey: "", alpacaSecret: "", finnhubKey: "" }, {
      onTrade: (t) => this.onTrade(t),
      onStatus: (s, detail) => {
        if (s === "live") {
          this.backoffMs = 1000;
          this.setStatus("live");
          return;
        }
        if (s === "auth_error" || s === "no_keys") {
          this.setStatus(s, detail);
          return;
        }
        if (s === "offline" && !this.intentionalClose) {
          this.setStatus("offline", detail);
          this.scheduleReconnect();
        } else {
          this.setStatus(s, detail);
        }
      },
      onError: (message) => {
        if (this.status !== "auth_error") this.statusDetail = message;
      },
    });
    p.setSymbols(this.activeSymbols());
  }

  private scheduleReconnect() {
    this.clearReconnect();
    const wait = this.backoffMs;
    this.backoffMs = Math.min(30_000, this.backoffMs * 2);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.focusCounts.size === 0 && this.watchlist.length === 0) return;
      this.startProvider();
    }, wait);
  }

  private clearReconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private onTrade(t: LiveTrade) {
    this.pending.set(t.symbol, t);
    if (this.throttleTimers.has(t.symbol)) return;
    this.throttleTimers.set(
      t.symbol,
      setTimeout(() => {
        this.throttleTimers.delete(t.symbol);
        const last = this.pending.get(t.symbol);
        if (!last) return;
        this.pending.delete(t.symbol);
        this.emitTick(last);
      }, THROTTLE_MS),
    );
  }

  private emitTick(t: LiveTrade) {
    const prev = this.latest.get(t.symbol);
    const direction =
      !prev || t.price === prev.price ? "flat" : t.price > prev.price ? "up" : "down";
    const price = t.price > 0 ? t.price : prev?.price ?? 0;
    const tick: LiveTickState = {
      price,
      at: t.at,
      direction: t.halted ? "flat" : direction,
      halted: Boolean(t.halted),
    };
    this.latest.set(t.symbol, tick);
    for (const fn of this.tickListeners) fn(t.symbol, tick);
  }

  private restart() {
    this.intentionalClose = true;
    this.clearReconnect();
    this.provider?.disconnect();
    this.provider = null;
    this.backoffMs = 1000;
    if (this.focusCounts.size || this.watchlist.length) this.startProvider();
  }
}

export const liveFeed = new LiveFeedController();
