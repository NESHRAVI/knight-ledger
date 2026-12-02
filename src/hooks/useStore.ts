/**
 * Local persistence for v1. Cash is the war chest for options sims and risk rules.
 * Desktop: app data folder via persist.ts. Browser: the local server's .data folder via the same persist.ts,
 * because the browser clears site data on close. Old localStorage state is migrated on first load.
 * User: Store all data in the app's data folder so it survives restarts and updates.
 */
"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_RULES, type UserRules } from "@/lib/trader/rules";
import { readAppJson, writeAppJson } from "@/lib/desktop/persist";

export interface Position {
  symbol: string;
  shares: number;
  avgCost: number;
}

export interface PaperTicket {
  id: string;
  createdAt: number;
  kind: "stock" | "option";
  description: string;
  side: "buy" | "sell";
  quantity: number;
  orderType: "market" | "limit";
  price: number;
  estimate: number;
}

export interface AppState {
  positions: Position[];
  watchlist: string[];
  cash: number;
  rules: UserRules;
  tickets: PaperTicket[];
}

const KEY = "knight-ledger:v1";
const LEGACY_KEY = "ledger:v1";
const FILE = "app-state.json";
const DEFAULT_STATE: AppState = {
  positions: [],
  watchlist: ["SPY", "QQQ", "AAPL", "NVDA", "TSLA", "MSFT"],
  cash: 10_000,
  rules: { ...DEFAULT_RULES, accountSize: 10_000 },
  tickets: [],
};

let state: AppState = DEFAULT_STATE;
let hydrated = false;
let hydratePromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function mergeParsed(parsed: Partial<AppState>): AppState {
  return {
    ...DEFAULT_STATE,
    ...parsed,
    rules: { ...DEFAULT_RULES, accountSize: DEFAULT_STATE.cash, ...(parsed.rules ?? {}) },
  };
}

function hydrate() {
  if (hydrated || typeof window === "undefined") return;
  if (!hydratePromise) {
    hydratePromise = (async () => {
      try {
        const fromDisk = await readAppJson<Partial<AppState>>(FILE);
        if (fromDisk) {
          state = mergeParsed(fromDisk);
        } else {
          try {
            const raw = window.localStorage.getItem(KEY) ?? window.localStorage.getItem(LEGACY_KEY);
            if (raw) {
              state = mergeParsed(JSON.parse(raw) as Partial<AppState>);
              await writeAppJson(FILE, state);
            }
          } catch { /* */ }
        }
      } catch {
        state = DEFAULT_STATE;
      } finally {
        hydrated = true;
        listeners.forEach((l) => l());
      }
    })();
  }
}

function persist(next: AppState) {
  writeAppJson(FILE, next).catch((e) => console.error("Knight Ledger could not save app data:", e));
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  hydrate();
  // writeAppJson mirrors to localStorage under FILE, so other open tabs reload on change.
  const onStorage = (e: StorageEvent) => {
    if (e.key === FILE) {
      hydrated = false;
      hydratePromise = null;
      hydrate();
      listeners.forEach((l) => l());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function updateStore(fn: (s: AppState) => AppState) {
  hydrate();
  // Apply only on top of the saved state, never on defaults, or the save would overwrite it.
  if (!hydrated) {
    void hydratePromise?.then(() => updateStore(fn));
    return;
  }
  state = fn(state);
  persist(state);
  listeners.forEach((l) => l());
}

const getSnapshot = () => {
  hydrate();
  return state;
};
const getServerSnapshot = () => DEFAULT_STATE;

export function useStore<T>(select: (s: AppState) => T): T {
  return select(useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot));
}

export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => hydrated,
    () => false,
  );
}

export const actions = {
  upsertPosition(p: Position) {
    updateStore((s) => {
      const symbol = p.symbol.toUpperCase();
      const rest = s.positions.filter((x) => x.symbol !== symbol);
      return { ...s, positions: p.shares > 0 ? [...rest, { ...p, symbol }].sort((a, b) => a.symbol.localeCompare(b.symbol)) : rest };
    });
  },
  removePosition(symbol: string) {
    updateStore((s) => ({ ...s, positions: s.positions.filter((x) => x.symbol !== symbol) }));
  },
  applyPaperFill(symbol: string, side: "buy" | "sell", shares: number, price: number) {
    updateStore((s) => {
      const cur = s.positions.find((p) => p.symbol === symbol);
      const have = cur?.shares ?? 0;
      let next: Position | null;
      if (side === "buy") {
        const total = have + shares;
        next = { symbol, shares: total, avgCost: ((cur?.avgCost ?? 0) * have + price * shares) / total };
      } else {
        const left = Math.max(0, have - shares);
        next = left > 0 && cur ? { ...cur, shares: left } : null;
      }
      const rest = s.positions.filter((p) => p.symbol !== symbol);
      return { ...s, positions: next ? [...rest, next].sort((a, b) => a.symbol.localeCompare(b.symbol)) : rest };
    });
  },
  addWatch(symbol: string) {
    const sym = symbol.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,11}$/.test(sym)) return;
    updateStore((s) => (s.watchlist.includes(sym) ? s : { ...s, watchlist: [...s.watchlist, sym] }));
  },
  removeWatch(symbol: string) {
    const sym = symbol.trim().toUpperCase();
    updateStore((s) => ({ ...s, watchlist: s.watchlist.filter((x) => x !== sym) }));
  },
  toggleWatch(symbol: string) {
    const sym = symbol.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,11}$/.test(sym)) return;
    updateStore((s) => ({
      ...s,
      watchlist: s.watchlist.includes(sym) ? s.watchlist.filter((x) => x !== sym) : [...s.watchlist, sym],
    }));
  },
  setCash(cash: number) {
    const next = Math.max(0, cash);
    updateStore((s) => ({ ...s, cash: next, rules: { ...s.rules, accountSize: next } }));
  },
  setRules(rules: Partial<UserRules>) {
    updateStore((s) => ({ ...s, rules: { ...s.rules, ...rules } }));
  },
  addTicket(t: Omit<PaperTicket, "id" | "createdAt">) {
    updateStore((s) => ({ ...s, tickets: [{ ...t, id: crypto.randomUUID(), createdAt: Date.now() }, ...s.tickets].slice(0, 100) }));
  },
  clearTickets() {
    updateStore((s) => ({ ...s, tickets: [] }));
  },
};
