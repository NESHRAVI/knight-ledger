/** Tiny in-memory TTL cache for the server routes (per server process). */

interface Entry<T> {
  value: T;
  expires: number;
  storedAt: number;
}

const store = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

export const TTL = {
  quote: 60_000,
  intraday: 60_000,
  daily: 10 * 60_000,
  bars5m: 5 * 60_000,
  summary: 15 * 60_000,
  options: 60_000,
  news: 5 * 60_000,
  search: 10 * 60_000,
  screener: 10 * 60_000,
  /** Nasdaq monthly earnings calendar (Activity → Earnings month browser). */
  earningsCalendar: 60 * 60_000,
} as const;

/** Returns the cached value, or runs `fn` once (concurrent callers share the same request). */
export async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<{ value: T; fromCache: boolean; storedAt: number }> {
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.expires > Date.now()) return { value: hit.value, fromCache: true, storedAt: hit.storedAt };
  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = fn().finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  const value = await p;
  const storedAt = Date.now();
  store.set(key, { value, expires: storedAt + ttl, storedAt });
  if (store.size > 2000) {
    const now = Date.now();
    for (const [k, e] of store) if (e.expires < now) store.delete(k);
  }
  return { value, fromCache: false, storedAt };
}
