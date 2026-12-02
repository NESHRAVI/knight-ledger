import "server-only";

export class MissingKeyError extends Error {
  constructor(public key: string, message: string) {
    super(message);
  }
}

export class UpstreamError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function fetchText(url: string, init: RequestInit = {}, timeoutMs = 12_000): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" });
    const body = await res.text();
    if (!res.ok) {
      throw new UpstreamError(res.status, `${new URL(url).host} answered HTTP ${res.status}`);
    }
    return body;
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    const reason = e instanceof Error ? (e.name === "AbortError" ? "timed out" : e.message) : String(e);
    throw new UpstreamError(0, `could not reach ${new URL(url).host}: ${reason}`);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJson<T>(url: string, init: RequestInit = {}, timeoutMs?: number): Promise<T> {
  const text = await fetchText(url, init, timeoutMs);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new UpstreamError(0, `${new URL(url).host} returned something that is not JSON`);
  }
}

/** Run async jobs with a small concurrency limit (polite to free endpoints). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
