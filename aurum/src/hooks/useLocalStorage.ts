"use client";

import { useCallback, useSyncExternalStore } from "react";

// Per-browser storage for manual positions, the watchlist and settings. Every access is
// wrapped in try/catch: private windows and blocked storage fall back to the default value.

const listeners = new Set<() => void>();
const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memory.set(key, value);
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = () => cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

const parsedCache = new Map<string, { raw: string | null; value: unknown }>();

export function useLocalStorage<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void, boolean] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => "__server__",
  );
  const hydrated = raw !== "__server__";
  let value: T = fallback;
  if (hydrated && raw !== null) {
    const hit = parsedCache.get(key);
    if (hit && hit.raw === raw) value = hit.value as T;
    else {
      try {
        value = JSON.parse(raw) as T;
      } catch {
        value = fallback;
      }
      parsedCache.set(key, { raw, value });
    }
  }
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const currentRaw = read(key);
      let prev = fallback;
      try {
        if (currentRaw !== null) prev = JSON.parse(currentRaw) as T;
      } catch {
        /* keep fallback */
      }
      const v = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      write(key, JSON.stringify(v));
    },
    // fallback is a stable literal at every call site
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set, hydrated];
}
