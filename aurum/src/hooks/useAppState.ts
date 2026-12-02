"use client";

import { useLocalStorage } from "./useLocalStorage";
import { DEFAULT_SETTINGS, type RiskSettings } from "@/lib/rules";

export interface ManualPosition {
  id: string;
  symbol: string;
  shares: number;
  avgCost: number;
  addedAt: number;
}

const DEFAULT_WATCHLIST = ["SPY", "QQQ", "AAPL", "NVDA", "MSFT", "TSLA"];

/**
 * Manual positions live in this browser only. Brokerage plug-in point: replace this hook's
 * storage with positions read from a broker API (for example Tradier /accounts/{id}/positions
 * or the Robinhood MCP) and every screen that reads positions picks them up.
 */
export function usePositions() {
  return useLocalStorage<ManualPosition[]>("aurum.positions.v1", []);
}

export function useWatchlist() {
  return useLocalStorage<string[]>("aurum.watchlist.v1", DEFAULT_WATCHLIST);
}

export function useCash() {
  return useLocalStorage<number>("aurum.cash.v1", 0);
}

export function useSettings() {
  const [s, set, hydrated] = useLocalStorage<RiskSettings>("aurum.settings.v1", DEFAULT_SETTINGS);
  return [{ ...DEFAULT_SETTINGS, ...s }, set, hydrated] as const;
}
