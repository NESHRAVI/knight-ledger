import "server-only";

// Server-side TTL cache with in-flight de-duplication, so ten widgets asking for AAPL
// in the same second cost one upstream request. Lives in the Node process memory.

interface Entry<T> {
  value: T;
  expires: number;
  storedAt: number;
}

const store = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 2000;

export interface Cached<T> {
  value: T;
  cached: boolean;
  storedAt: number;
}

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<Cached<T>> {
  const now = Date.now();
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.expires > now) return { value: hit.value, cached: true, storedAt: hit.storedAt };

  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) {
    const value = await running;
    return { value, cached: true, storedAt: Date.now() };
  }

  const p = load();
  inflight.set(key, p);
  try {
    const value = await p;
    if (store.size >= MAX_ENTRIES) {
      const oldest = store.keys().next().value;
      if (oldest !== undefined) store.delete(oldest);
    }
    const storedAt = Date.now();
    store.set(key, { value, expires: storedAt + ttlMs, storedAt });
    return { value, cached: false, storedAt };
  } finally {
    inflight.delete(key);
  }
}
