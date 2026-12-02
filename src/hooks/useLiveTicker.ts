/**
 * Callers: LiveTicker.tsx, WatchList.tsx. Shared feed via /api/live/ticks backend poll.
 * User: live ticker; keys from keychain/settings.
 */
"use client";

import { useEffect, useState } from "react";
import { loadSecrets, loadSecretsAsync } from "@/lib/desktop/secrets";
import { liveFeed, type LiveTickState } from "@/lib/live/LiveFeed";
import type { LiveFeedStatus } from "@/lib/live/types";
import { useStore } from "./useStore";

function applyCreds() {
  const s = loadSecrets();
  liveFeed.setCredentials({
    alpacaKey: s.alpacaApiKey || "",
    alpacaSecret: s.alpacaApiSecret || "",
    finnhubKey: s.finnhubApiKey || "",
  });
}

export function useLiveFeedBootstrap() {
  const watchlist = useStore((s) => s.watchlist);
  useEffect(() => {
    void loadSecretsAsync().then(() => {
      applyCreds();
      liveFeed.setWatchlist(watchlist);
    });
    const refresh = () => {
      void loadSecretsAsync().then(applyCreds);
    };
    const onVis = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [watchlist]);
}

export function useLiveTicker(symbol: string) {
  useLiveFeedBootstrap();
  const sym = symbol.toUpperCase();
  const [tick, setTick] = useState<LiveTickState | undefined>(() => liveFeed.getTick(sym));
  const [status, setStatus] = useState<LiveFeedStatus>(() => liveFeed.getStatus().status);
  const [detail, setDetail] = useState(() => liveFeed.getStatus().detail);
  const [provider, setProvider] = useState<string | null>(() => liveFeed.getStatus().provider ?? null);

  useEffect(() => {
    void loadSecretsAsync().then(applyCreds);
    const release = liveFeed.retain(sym);
    const offTick = liveFeed.subscribeTicks((s, t) => {
      if (s === sym) setTick({ ...t });
    });
    const offStatus = liveFeed.subscribeStatus((st, d, p) => {
      setStatus(st);
      setDetail(d ?? "");
      setProvider(p ?? null);
    });
    return () => {
      release();
      offTick();
      offStatus();
    };
  }, [sym]);

  return { tick, status, detail, provider };
}
