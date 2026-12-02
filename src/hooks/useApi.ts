"use client";

/**
 * Callers: WatchList, NewsList, useQuotes, screener, stock pages, simulator.
 * Existing useApi extended. Schema: memory Map + localStorage war-room-api-cache:v1:.
 * User: "When I'm offline, show the last saved data with a clear Offline label instead of an error."
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { isTauriDesktop, readAppJson, writeAppJson } from "@/lib/desktop/persist";

interface CacheEntry {
  data: unknown;
  at: number;
}

const memory = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const DISK_PREFIX = "war-room-api-cache:v1:";
const CACHE_FILE = "api-cache.json";

type DiskMap = Record<string, CacheEntry>;
let fileCache: DiskMap | null = null;
let fileCacheLoaded = false;

function cacheFileKey(url: string): string {
  return url.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 180);
}

function readDisk(url: string): CacheEntry | undefined {
  if (typeof window === "undefined") return undefined;
  if (isTauriDesktop()) {
    if (fileCache) return fileCache[cacheFileKey(url)];
    return undefined;
  }
  try {
    const raw = localStorage.getItem(DISK_PREFIX + url);
    if (!raw) return undefined;
    return JSON.parse(raw) as CacheEntry;
  } catch {
    return undefined;
  }
}

function writeDisk(url: string, entry: CacheEntry) {
  if (typeof window === "undefined") return;
  if (isTauriDesktop()) {
    const map = fileCache ?? {};
    map[cacheFileKey(url)] = entry;
    fileCache = map;
    void writeAppJson(CACHE_FILE, map);
    return;
  }
  try {
    localStorage.setItem(DISK_PREFIX + url, JSON.stringify(entry));
  } catch {
    /* quota */
  }
}

/** Warm desktop API cache from app data (call once from a client root). */
export function warmApiCache(): void {
  if (typeof window === "undefined" || fileCacheLoaded || !isTauriDesktop()) return;
  fileCacheLoaded = true;
  void readAppJson<DiskMap>(CACHE_FILE).then((data) => {
    if (data && typeof data === "object") {
      fileCache = data;
      for (const [k, v] of Object.entries(data)) {
        if (v?.data != null) memory.set(k, v);
      }
    }
  });
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export type FetchJsonOpts = {
  headers?: Record<string, string>;
  /** Separate cache bucket when request auth differs (never put secrets in the suffix). */
  cacheKeySuffix?: string;
};

function storageKey(url: string, suffix?: string): string {
  return suffix ? `${url}::${suffix}` : url;
}

export async function fetchJson<T>(url: string, maxAgeMs = 0, opts?: FetchJsonOpts): Promise<T> {
  const key = storageKey(url, opts?.cacheKeySuffix);
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.data as T;
  let p = inflight.get(key);
  if (!p) {
    p = fetch(url, opts?.headers ? { headers: opts.headers } : undefined)
      .then(async (res) => {
        const body = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as { error?: string };
        if (!res.ok) throw new ApiError(body.error ?? `HTTP ${res.status}`, res.status);
        const entry = { data: body, at: Date.now() };
        memory.set(key, entry);
        writeDisk(key, entry);
        return body;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p as Promise<T>;
}

export interface ApiState<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  offline: boolean;
  refresh: () => void;
}

function seedData<T>(url: string | null, cacheKeySuffix?: string): T | undefined {
  if (!url) return undefined;
  const key = storageKey(url, cacheKeySuffix);
  const mem = memory.get(key)?.data as T | undefined;
  if (mem !== undefined) return mem;
  const disk = readDisk(key);
  if (disk) {
    memory.set(key, disk);
    return disk.data as T;
  }
  return undefined;
}

export function useApi<T>(url: string | null, refreshMs = 0, fetchOpts?: FetchJsonOpts): ApiState<T> {
  const cacheSuffix = fetchOpts?.cacheKeySuffix;
  const [state, setState] = useState<{
    data: T | undefined;
    error: string | null;
    loading: boolean;
    offline: boolean;
    key: string | null;
  }>(() => ({
    // Saved data is browser-only, so the first render stays empty like the server's; load() seeds it after mount.
    data: undefined,
    error: null,
    loading: Boolean(url),
    // Must match the server render (no navigator there); load() sets the real value right after mount.
    offline: false,
    key: url,
  }));
  const tick = useRef(0);

  const load = useCallback(
    (force: boolean) => {
      if (!url) return;
      const id = ++tick.current;
      const offlineNow = typeof navigator !== "undefined" && !navigator.onLine;
      setState((s) => ({
        ...s,
        loading: true,
        key: url,
        offline: offlineNow,
        data: (s.key === url ? s.data : undefined) ?? seedData<T>(url, cacheSuffix),
      }));
      fetchJson<T>(url, force ? 0 : refreshMs || 30_000, fetchOpts)
        .then((data) => id === tick.current && setState({ data, error: null, loading: false, offline: false, key: url }))
        .catch((e: unknown) => {
          if (id !== tick.current) return;
          setState((s) => {
            const cached = s.key === url ? s.data : seedData<T>(url, cacheSuffix);
            const netDown = typeof navigator !== "undefined" && !navigator.onLine;
            if (cached !== undefined && (netDown || e instanceof TypeError)) {
              return { ...s, data: cached, error: null, loading: false, offline: true, key: url };
            }
            return {
              ...s,
              error: e instanceof Error ? e.message : "Request failed",
              loading: false,
              offline: netDown,
              key: url,
            };
          });
        });
    },
    [url, refreshMs, cacheSuffix, fetchOpts],
  );

  useEffect(() => {
    load(false);
    if (!url || !refreshMs) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load(true);
    }, refreshMs);
    return () => clearInterval(timer);
  }, [url, refreshMs, load]);

  useEffect(() => {
    const onOff = () => setState((s) => ({ ...s, offline: true }));
    const onOn = () => {
      setState((s) => ({ ...s, offline: false }));
      load(true);
    };
    window.addEventListener("offline", onOff);
    window.addEventListener("online", onOn);
    return () => {
      window.removeEventListener("offline", onOff);
      window.removeEventListener("online", onOn);
    };
  }, [load]);

  const refresh = useCallback(() => load(true), [load]);
  const sameKey = state.key === url;
  return {
    data: sameKey ? state.data : seedData<T>(url, cacheSuffix),
    error: sameKey ? state.error : null,
    loading: url ? state.loading || !sameKey : false,
    offline: sameKey ? state.offline : false,
    refresh,
  };
}

export function useOfflineFlag(): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return offline;
}
