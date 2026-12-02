"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiResult, ProviderInfo } from "@/types/market";

export interface ApiState<T> {
  data: T | null;
  provider: ProviderInfo | null;
  error: { code: string; message: string; key?: string } | null;
  loading: boolean;
  reload: () => void;
}

/** GET a JSON ApiResult. `url = null` skips the request. Polls every `refreshMs` while the tab is visible. */
export function useApi<T>(url: string | null, refreshMs?: number): ApiState<T> {
  const [state, setState] = useState<Omit<ApiState<T>, "reload">>({ data: null, provider: null, error: null, loading: Boolean(url) });
  const [tick, setTick] = useState(0);
  const lastUrl = useRef<string | null>(null);

  useEffect(() => {
    if (!url) {
      setState({ data: null, provider: null, error: null, loading: false });
      return;
    }
    const ctrl = new AbortController();
    const changed = lastUrl.current !== url;
    lastUrl.current = url;
    if (changed) setState((s) => ({ ...s, data: null, loading: true, error: null }));
    fetch(url, { signal: ctrl.signal })
      .then(async (res) => (await res.json()) as ApiResult<T>)
      .then((r) => {
        if (r.ok) setState({ data: r.data, provider: r.provider, error: null, loading: false });
        else setState((s) => ({ ...s, error: r.error, loading: false, data: changed ? null : s.data }));
      })
      .catch((e: unknown) => {
        if ((e as Error).name === "AbortError") return;
        setState((s) => ({ ...s, loading: false, error: { code: "network", message: "Could not reach the app server." } }));
      });
    return () => ctrl.abort();
  }, [url, tick]);

  useEffect(() => {
    if (!url || !refreshMs) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") setTick((t) => t + 1);
    }, refreshMs);
    return () => clearInterval(id);
  }, [url, refreshMs]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

/** POST JSON and keep the last result. */
export function usePost<B, T>(url: string) {
  const [state, setState] = useState<{ data: T | null; provider: ProviderInfo | null; error: { code: string; message: string; key?: string } | null; loading: boolean }>({
    data: null,
    provider: null,
    error: null,
    loading: false,
  });
  const ctrlRef = useRef<AbortController | null>(null);
  const run = useCallback(
    async (body: B) => {
      ctrlRef.current?.abort();
      const ctrl = new AbortController();
      ctrlRef.current = ctrl;
      setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
        const r = (await res.json()) as ApiResult<T>;
        if (r.ok) setState({ data: r.data, provider: r.provider, error: null, loading: false });
        else setState((s) => ({ ...s, error: r.error, loading: false }));
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setState((s) => ({ ...s, loading: false, error: { code: "network", message: "Could not reach the app server." } }));
      }
    },
    [url],
  );
  const reset = useCallback(() => setState({ data: null, provider: null, error: null, loading: false }), []);
  return { ...state, run, reset };
}
