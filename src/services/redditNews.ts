/**
 * Reddit watchlist chatter for The Duck.
 * Prefer OAuth script (app-only) credentials; fall back to public .json search at a slow rate.
 *
 * Callers: src/app/api/news/reddit/route.ts (new). Replaces deleted src/services/xNews.ts.
 * Schemas: NewsItem (+ platform reddit, score, numComments, subreddit); secrets/env Reddit keys.
 * User: "Use Reddit's official OAuth API with an app-only script token" + public JSON fallback.
 */
import { tagSentiment } from "@/lib/trader/sentiment";
import { tagTopics } from "@/lib/trader/newsTags";
import type { NewsItem, Sentiment } from "@/types/market";
import { TTL, cached } from "./cache";

export const DEFAULT_REDDIT_SUBS = [
  "wallstreetbets",
  "options",
  "stocks",
  "investing",
  "StockMarket",
  "thetagang",
] as const;

export type RedditSort = "hot" | "new" | "top";

export interface RedditCredentials {
  clientId: string;
  clientSecret: string;
  userAgent: string;
}

export interface RedditNewsResult {
  items: NewsItem[];
  mentions: { symbol: string; count: number }[];
  configured: boolean;
  setupHint?: string;
  error?: string;
  symbols: string[];
  asOf: number;
  source: "reddit" | "cache";
  delayed: true;
}

// Reddit blocks keyless JSON (HTTP 403), so the official OAuth API is the only path.
const SETUP =
  "Reddit requires API keys. Get them at reddit.com/prefs/apps, then add the client ID, secret, and user agent (like desktop:knight-ledger:v1.0 (by /u/YOURNAME)) in Settings > API keys.";
const REJECTED = "Reddit rejected these keys. Check the client ID, secret, and user agent in Settings.";

let oauthToken: { access: string; expiresAt: number; key: string } | null = null;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseSubs(raw?: string | null): string[] {
  const list = (raw ?? "")
    .split(/[,\s]+/)
    .map((s) => s.replace(/^r\//i, "").trim())
    .filter(Boolean);
  return list.length ? [...new Set(list)] : [...DEFAULT_REDDIT_SUBS];
}

/** Whole-word ticker match. 1-3 letter tickers are case-sensitive to avoid "A"/"IT" noise. */
export function textMentionsTicker(text: string, symbol: string): boolean {
  const sym = symbol.trim();
  if (!sym) return false;
  if (text.includes(`$${sym.toUpperCase()}`) || text.includes(`$${sym}`)) return true;
  const short = sym.length <= 3;
  const flags = short ? "g" : "gi";
  const body = short ? sym : sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  try {
    return new RegExp(`(^|[^A-Za-z0-9$])${body}(?![A-Za-z0-9])`, flags).test(text);
  } catch {
    return false;
  }
}

function matchTickers(text: string, symbols: string[]): string[] {
  return symbols.filter((s) => textMentionsTicker(text, s));
}

async function fetchWithBackoff(url: string, init: RequestInit, retries = 2): Promise<Response> {
  let last: Response | null = null;
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, { ...init, cache: "no-store" });
    if (res.status !== 429) return res;
    last = res;
    const wait = Number(res.headers.get("retry-after") || 0) * 1000 || 2_000 * (i + 1);
    await sleep(Math.min(wait, 15_000));
  }
  return last!;
}

async function getAppToken(creds: RedditCredentials): Promise<string | null> {
  const key = `${creds.clientId}:${creds.clientSecret}:${creds.userAgent}`;
  if (oauthToken && oauthToken.key === key && oauthToken.expiresAt > Date.now() + 60_000) {
    return oauthToken.access;
  }
  const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64");
  const res = await fetchWithBackoff("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": creds.userAgent,
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;
  oauthToken = {
    access: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    key,
  };
  return data.access_token;
}

type RedditChild = {
  data?: {
    id?: string;
    name?: string;
    title?: string;
    selftext?: string;
    author?: string;
    subreddit?: string;
    permalink?: string;
    url?: string;
    created_utc?: number;
    score?: number;
    ups?: number;
    num_comments?: number;
  };
};

type SearchBatch = { children: RedditChild[]; ok: boolean; status: number };

async function searchSubBatch(
  subs: string[],
  query: string,
  sort: RedditSort,
  hours: number,
  creds: RedditCredentials,
  token: string,
): Promise<SearchBatch> {
  const subPath = subs.join("+");
  const t = hours <= 24 ? "day" : "week";
  const qs = new URLSearchParams({
    q: query,
    restrict_sr: "1",
    sort,
    t,
    limit: "25",
    raw_json: "1",
  });

  const url = `https://oauth.reddit.com/r/${subPath}/search?${qs}`;
  const res = await fetchWithBackoff(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": creds.userAgent,
    },
  });
  if (!res.ok) return { children: [], ok: false, status: res.status };
  const json = (await res.json()) as { data?: { children?: RedditChild[] } };
  return { children: json.data?.children ?? [], ok: true, status: res.status };
}

function childToItem(
  child: RedditChild,
  symbols: string[],
  hours: number,
  now: number,
): NewsItem | null {
  const d = child.data;
  if (!d?.id || !d.title) return null;
  const publishedAt = Math.round((d.created_utc ?? 0) * 1000);
  if (!publishedAt || now - publishedAt > hours * 3_600_000) return null;
  const blob = `${d.title}\n${d.selftext ?? ""}`;
  const tickers = matchTickers(blob, symbols);
  if (!tickers.length) return null;
  const permalink = d.permalink?.startsWith("http")
    ? d.permalink
    : `https://www.reddit.com${d.permalink ?? ""}`;
  const sub = d.subreddit ?? "reddit";
  return {
    id: `reddit-${d.name ?? d.id}`,
    title: d.title,
    publisher: `r/${sub}`,
    link: permalink,
    publishedAt,
    tickers,
    sentiment: tagSentiment(d.title) as Sentiment,
    topics: tagTopics(d.title),
    platform: "reddit",
    authorHandle: d.author ? `u/${d.author}` : undefined,
    score: d.score ?? d.ups ?? 0,
    numComments: d.num_comments ?? 0,
    subreddit: sub,
  };
}

export async function getRedditNews(opts: {
  symbols: string[];
  hours: number;
  sort: RedditSort;
  creds: RedditCredentials | null;
  subreddits?: string | null;
}): Promise<RedditNewsResult> {
  const symbols = [...new Set(opts.symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))].slice(0, 40);
  const hours = Math.min(168, Math.max(1, opts.hours || 36));
  const sort = opts.sort;
  const subs = parseSubs(opts.subreddits);
  const creds = opts.creds?.clientId && opts.creds.clientSecret && opts.creds.userAgent ? opts.creds : null;
  const configured = Boolean(creds);
  const now = Date.now();

  if (!symbols.length || !creds) {
    return {
      items: [],
      mentions: [],
      configured,
      setupHint: configured ? undefined : SETUP,
      symbols,
      asOf: now,
      source: "reddit",
      delayed: true,
    };
  }

  const cacheKey = `reddit:${symbols.join(",")}:${hours}:${sort}:${subs.join("+")}`;
  try {
    // Token outside the cache so fixed keys work at once instead of after the cached failure expires.
    const token = await getAppToken(creds);
    if (!token) {
      return { items: [], mentions: [], configured: false, setupHint: SETUP, error: REJECTED, symbols, asOf: now, source: "reddit", delayed: true };
    }
    const { value, fromCache, storedAt } = await cached(cacheKey, TTL.news, async () => {
      const byId = new Map<string, NewsItem>();
      const delayMs = 200;
      let attempts = 0;
      let failures = 0;
      let lastStatus = 0;

      for (let i = 0; i < symbols.length; i++) {
        if (i > 0) await sleep(delayMs);
        const sym = symbols[i];
        const query = `$${sym} OR ${sym}`;
        const batch = await searchSubBatch(subs, query, sort, hours, creds, token);
        attempts++;
        if (!batch.ok) {
          failures++;
          lastStatus = batch.status;
        }
        for (const child of batch.children) {
          const item = childToItem(child, symbols, hours, now);
          if (!item) continue;
          const prev = byId.get(item.id);
          if (!prev || (item.score ?? 0) > (prev.score ?? 0)) byId.set(item.id, item);
        }
      }

      const items = [...byId.values()].sort((a, b) => {
        if (sort === "new") return b.publishedAt - a.publishedAt;
        if (sort === "top") return (b.score ?? 0) - (a.score ?? 0);
        const hot = (x: NewsItem) =>
          (x.score ?? 0) + Math.max(0, 48 - (now - x.publishedAt) / 3_600_000) * 2;
        return hot(b) - hot(a);
      });

      const counts = new Map<string, number>();
      for (const it of items) {
        for (const t of it.tickers) counts.set(t, (counts.get(t) ?? 0) + 1);
      }
      const mentions = symbols
        .map((s) => ({ symbol: s, count: counts.get(s) ?? 0 }))
        .filter((m) => m.count > 0)
        .sort((a, b) => b.count - a.count || a.symbol.localeCompare(b.symbol));

      let error: string | undefined;
      if (attempts > 0 && failures === attempts && items.length === 0) {
        error =
          lastStatus === 429
            ? "Reddit rate limited this request. Try again in a minute."
            : `Reddit search failed (HTTP ${lastStatus || "error"}).`;
      }

      return { items, mentions, error };
    });

    return {
      items: value.items,
      mentions: value.mentions,
      configured: true,
      error: value.error,
      symbols,
      asOf: fromCache ? storedAt : now,
      source: fromCache ? "cache" : "reddit",
      delayed: true,
    };
  } catch (e) {
    return {
      items: [],
      mentions: [],
      configured,
      setupHint: configured ? undefined : SETUP,
      error: e instanceof Error ? e.message : "Reddit fetch failed",
      symbols,
      asOf: now,
      source: "reddit",
      delayed: true,
    };
  }
}
