"use client";

import { useApi } from "./useApi";
import type { MarketClock } from "@/types/market";

export interface AppStatus {
  keys: { tradier: boolean; sec: boolean; finnhub: boolean };
  provider: { name: string; mode: "realtime" | "delayed"; env: string };
  clock: MarketClock | null;
  clockError: string | null;
  serverTime: number;
}

export function useStatus() {
  return useApi<AppStatus>("/api/status", 60_000);
}
