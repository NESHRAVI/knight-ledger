/**
 * The single swappable market-data provider (server only).
 * Primary: Yahoo Finance public endpoints (unofficial, free, no key, can lag or rate-limit).
 *   - v8 chart / spark need no auth; v7 quote, v7 options and v10 quoteSummary need the
 *     cookie + crumb handshake (fc.yahoo.com -> /v1/test/getcrumb).
 *   - query2 first, query1 on 429 or 5xx, one retry after a pause on 429
 *     (same pattern as the day-trader-skill tools).
 * Fallback: Stooq daily CSV for daily charts when Yahoo fails.
 * To swap providers, keep these exported function signatures and replace the bodies.
 */
import "server-only";
import { cached, TTL } from "./cache";
import { tagTopics } from "@/lib/trader/newsTags";
import { tagSentiment } from "@/lib/trader/sentiment";
import type {
  ChartPoint, ChartSeries, CompanySummary, DataSource, EarningsCalendarMonth, EarningsCalendarRow,
  EarningsQuarter, EarningsUpcomingFeed, NewsFeed, NewsItem, OptionChain, OptionContract, Quote, SearchHit,
  YahooChartResult,
} from "@/types/market";
import { addDaysIso, parseMarketCap, todayIsoUTC } from "@/lib/earnings/format";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const HOSTS = ["query2", "query1"] as const;
const BACKOFF_MS = 1500;

export class ProviderError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ cookie + crumb

let auth: { cookie: string; crumb: string; at: number } | null = null;

async function getAuth(force = false): Promise<{ cookie: string; crumb: string }> {
  if (auth && !force && Date.now() - auth.at < 30 * 60_000) return auth;
  const fc = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual", cache: "no-store" });
  const cookie = (fc.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const res = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie }, cache: "no-store" });
  const crumb = (await res.text()).trim();
  if (!res.ok || !crumb || crumb.includes("<")) throw new ProviderError("Yahoo did not issue a session crumb (rate limited?)", 503);
  auth = { cookie, crumb, at: Date.now() };
  return auth;
}

async function yahoo<T>(path: string, needsAuth = false): Promise<T> {
  let last = 0;
  for (const host of HOSTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const headers: Record<string, string> = { "User-Agent": UA, Accept: "application/json" };
      let url = `https://${host}.finance.yahoo.com${path}`;
      if (needsAuth) {
        const a = await getAuth(attempt > 0 && last === 401);
        headers.Cookie = a.cookie;
        url += `${path.includes("?") ? "&" : "?"}crumb=${encodeURIComponent(a.crumb)}`;
      }
      const res = await fetch(url, { headers, cache: "no-store" });
      if (res.ok) return (await res.json()) as T;
      last = res.status;
      if (res.status === 404) throw new ProviderError("Yahoo has no data for that symbol", 404);
      if ((res.status === 429 || res.status === 401) && attempt === 0) {
        await sleep(res.status === 429 ? BACKOFF_MS : 0);
        continue;
      }
      if (res.status === 429 || res.status >= 500) break;
      throw new ProviderError(`Yahoo answered HTTP ${res.status}`);
    }
  }
  throw new ProviderError(last === 429 ? "Yahoo is rate limiting (HTTP 429). Try again in a minute." : `Yahoo answered HTTP ${last}`, last === 429 ? 429 : 502);
}

const sym = (s: string) => encodeURIComponent(s.trim().toUpperCase().replace(/\./g, "-"));
const num = (x: unknown): number | undefined => (typeof x === "number" && Number.isFinite(x) ? x : typeof x === "object" && x !== null && "raw" in x ? num((x as { raw: unknown }).raw) : undefined);

// ------------------------------------------------------------------ charts

interface ChartResponse {
  chart: { result: YahooChartResult[] | null; error: { description?: string } | null };
}

export async function getChartRaw(symbol: string, range: string, interval: string, prePost = false): Promise<{ result: YahooChartResult; asOf: number; fromCache: boolean }> {
  const ttl = interval === "1d" || interval === "1wk" ? TTL.daily : interval === "5m" && range === "60d" ? TTL.bars5m : TTL.intraday;
  const { value, fromCache, storedAt } = await cached(`chart:${symbol}:${range}:${interval}:${prePost}`, ttl, async () => {
    const data = await yahoo<ChartResponse>(`/v8/finance/chart/${sym(symbol)}?range=${range}&interval=${interval}&includePrePost=${prePost}`);
    const r = data.chart.result?.[0];
    if (!r) throw new ProviderError(data.chart.error?.description ?? "unknown ticker", 404);
    return r;
  });
  return { result: value, asOf: storedAt, fromCache };
}

export function toPoints(r: YahooChartResult): ChartPoint[] {
  const ts = r.timestamp ?? [];
  const q = r.indicators?.quote?.[0] ?? {};
  const out: ChartPoint[] = [];
  ts.forEach((t, i) => {
    const c = q.close?.[i];
    if (t == null || c == null) return;
    out.push({ t: t * 1000, o: q.open?.[i] ?? c, h: q.high?.[i] ?? c, l: q.low?.[i] ?? c, c, v: q.volume?.[i] ?? 0 });
  });
  return out;
}

export async function getChart(symbol: string, range: string, interval: string, prePost = false): Promise<ChartSeries> {
  try {
    const { result, asOf, fromCache } = await getChartRaw(symbol, range, interval, prePost);
    const reg = result.meta.currentTradingPeriod?.regular;
    return {
      symbol: symbol.toUpperCase(), range, interval, asOf, source: fromCache ? "cache" : "yahoo", delayed: true,
      previousClose: result.meta.chartPreviousClose ?? result.meta.previousClose ?? null,
      points: toPoints(result),
      regularStart: reg ? reg.start * 1000 : null, regularEnd: reg ? reg.end * 1000 : null,
    };
  } catch (e) {
    if (interval !== "1d" && interval !== "1wk") throw e;
    const points = await stooqDaily(symbol, range);
    return { symbol: symbol.toUpperCase(), range, interval, asOf: Date.now(), source: "stooq", delayed: true, previousClose: points.at(-2)?.c ?? null, points, regularStart: null, regularEnd: null };
  }
}

const RANGE_DAYS: Record<string, number> = { "5d": 7, "1mo": 31, "3mo": 92, "6mo": 183, "1y": 366, "2y": 731, "5y": 1827, max: 36500 };

/** Stooq daily CSV fallback. Stooq sometimes blocks automated requests (HTTP 403); then this throws. */
export async function stooqDaily(symbol: string, range: string): Promise<ChartPoint[]> {
  const s = `${symbol.toLowerCase().replace(/-/g, ".")}.us`;
  const res = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(s)}&i=d`, { headers: { "User-Agent": UA }, cache: "no-store" });
  const text = await res.text();
  if (!res.ok || !text.startsWith("Date")) throw new ProviderError("Yahoo failed and the Stooq fallback is unavailable", 502);
  const cutoff = Date.now() - (RANGE_DAYS[range] ?? 366) * 86400_000;
  return text.trim().split("\n").slice(1).map((line) => {
    const [d, o, h, l, c, v] = line.split(",");
    return { t: Date.parse(`${d}T21:00:00Z`), o: +o, h: +h, l: +l, c: +c, v: +(v ?? 0) };
  }).filter((p) => p.t >= cutoff && Number.isFinite(p.c));
}

interface SparkResponse {
  [symbol: string]: { timestamp?: number[]; close?: (number | null)[]; chartPreviousClose?: number };
}

/** Closes for many symbols at once (20 per request, like trader-scanner). */
export async function getSpark(symbols: string[], range: string, interval: string): Promise<Record<string, { t: number[]; c: number[]; previousClose: number | null }>> {
  const out: Record<string, { t: number[]; c: number[]; previousClose: number | null }> = {};
  const uniq = [...new Set(symbols.map((s) => s.toUpperCase()))];
  for (let i = 0; i < uniq.length; i += 20) {
    const batch = uniq.slice(i, i + 20);
    const { value } = await cached(`spark:${batch.join(",")}:${range}:${interval}`, interval === "1d" ? TTL.daily : TTL.intraday, () =>
      yahoo<SparkResponse>(`/v8/finance/spark?symbols=${batch.map(sym).join(",")}&range=${range}&interval=${interval}`));
    for (const [k, v] of Object.entries(value)) {
      const t: number[] = [];
      const c: number[] = [];
      (v.timestamp ?? []).forEach((ts, j) => {
        const x = v.close?.[j];
        if (x != null) {
          t.push(ts * 1000);
          c.push(x);
        }
      });
      out[k.toUpperCase()] = { t, c, previousClose: v.chartPreviousClose ?? null };
    }
  }
  return out;
}

// ------------------------------------------------------------------ quotes

interface QuoteResponse {
  quoteResponse: { result: Record<string, unknown>[] };
}

function mapQuote(q: Record<string, unknown>, asOf: number, source: DataSource): Quote {
  const price = num(q.regularMarketPrice) ?? 0;
  const prev = num(q.regularMarketPreviousClose) ?? price;
  return {
    symbol: String(q.symbol), name: String(q.shortName ?? q.longName ?? q.symbol),
    price, change: num(q.regularMarketChange) ?? price - prev, changePercent: num(q.regularMarketChangePercent) ?? (prev ? ((price - prev) / prev) * 100 : 0),
    previousClose: prev, marketState: String(q.marketState ?? "REGULAR"),
    preMarketPrice: num(q.preMarketPrice), postMarketPrice: num(q.postMarketPrice),
    marketCap: num(q.marketCap), trailingPE: num(q.trailingPE),
    // v7 quote reports dividendYield in percent; quoteSummary and trailingAnnualDividendYield use fractions.
    dividendYield: num(q.dividendYield) !== undefined ? num(q.dividendYield)! / 100 : num(q.trailingAnnualDividendYield),
    fiftyTwoWeekHigh: num(q.fiftyTwoWeekHigh), fiftyTwoWeekLow: num(q.fiftyTwoWeekLow),
    volume: num(q.regularMarketVolume), avgVolume: num(q.averageDailyVolume3Month),
    averageAnalystRating: typeof q.averageAnalystRating === "string" ? q.averageAnalystRating : undefined,
    earningsTimestamp: num(q.earningsTimestamp), quoteType: typeof q.quoteType === "string" ? q.quoteType : undefined,
    asOf: (num(q.regularMarketTime) ?? asOf / 1000) * 1000, source, delayed: true,
  };
}

export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  const uniq = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))].sort();
  if (!uniq.length) return [];
  const out: Quote[] = [];
  for (let i = 0; i < uniq.length; i += 50) {
    const batch = uniq.slice(i, i + 50);
    try {
      const { value, fromCache, storedAt } = await cached(`quote:${batch.join(",")}`, TTL.quote, () =>
        yahoo<QuoteResponse>(`/v7/finance/quote?symbols=${batch.map(sym).join(",")}`, true));
      out.push(...value.quoteResponse.result.map((q) => mapQuote(q, storedAt, fromCache ? "cache" : "yahoo")));
    } catch {
      for (const s of batch) {
        try {
          const { result, asOf } = await getChartRaw(s, "1d", "5m");
          const m = result.meta;
          const price = m.regularMarketPrice ?? 0;
          const prev = m.chartPreviousClose ?? m.previousClose ?? price;
          out.push({ symbol: s, name: s, price, change: price - prev, changePercent: prev ? ((price - prev) / prev) * 100 : 0, previousClose: prev, marketState: "UNKNOWN", asOf: (m.regularMarketTime ?? asOf / 1000) * 1000, source: "yahoo", delayed: true });
        } catch {
          /* symbol left out; the UI shows it as unavailable */
        }
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------ company summary

type Raw = Record<string, unknown>;
interface SummaryResponse {
  quoteSummary: { result: Raw[] | null; error: { description?: string } | null };
}

export async function getSummary(symbol: string): Promise<CompanySummary> {
  const modules = "price,summaryDetail,defaultKeyStatistics,assetProfile,recommendationTrend,calendarEvents,earningsHistory,financialData";
  const { value, fromCache, storedAt } = await cached(`summary:${symbol}`, TTL.summary, async () => {
    const data = await yahoo<SummaryResponse>(`/v10/finance/quoteSummary/${sym(symbol)}?modules=${modules}`, true);
    const r = data.quoteSummary.result?.[0];
    if (!r) throw new ProviderError(data.quoteSummary.error?.description ?? "no summary", 404);
    return r;
  });
  const g = (m: string) => (value[m] ?? {}) as Raw;
  const price = g("price");
  const sd = g("summaryDetail");
  const ks = g("defaultKeyStatistics");
  const ap = g("assetProfile");
  const fd = g("financialData");
  const trend = ((g("recommendationTrend").trend as Raw[] | undefined) ?? []).find((t) => t.period === "0m");
  const earnings = (g("calendarEvents").earnings ?? {}) as Raw;
  const nextDates = ((earnings.earningsDate as unknown[]) ?? []).map(num).filter((x): x is number => x !== undefined);
  const hist = ((g("earningsHistory").history as Raw[] | undefined) ?? []).map<EarningsQuarter>((h) => ({
    quarter: String((h.period as string) ?? ""), date: num(h.quarter) ? num(h.quarter)! * 1000 : null,
    epsActual: num(h.epsActual) ?? null, epsEstimate: num(h.epsEstimate) ?? null,
    surprisePercent: num(h.surprisePercent) !== undefined ? num(h.surprisePercent)! * 100 : null,
  }));
  return {
    symbol: symbol.toUpperCase(), name: String(price.longName ?? price.shortName ?? symbol.toUpperCase()),
    sector: ap.sector as string | undefined, industry: ap.industry as string | undefined,
    description: ap.longBusinessSummary as string | undefined, website: ap.website as string | undefined,
    employees: num(ap.fullTimeEmployees),
    marketCap: num(price.marketCap) ?? num(sd.marketCap), trailingPE: num(sd.trailingPE), forwardPE: num(sd.forwardPE),
    dividendYield: num(sd.dividendYield), fiftyTwoWeekHigh: num(sd.fiftyTwoWeekHigh), fiftyTwoWeekLow: num(sd.fiftyTwoWeekLow),
    volume: num(sd.volume) ?? num(price.regularMarketVolume), avgVolume: num(sd.averageVolume), beta: num(sd.beta) ?? num(ks.beta),
    analyst: trend ? { strongBuy: num(trend.strongBuy) ?? 0, buy: num(trend.buy) ?? 0, hold: num(trend.hold) ?? 0, sell: num(trend.sell) ?? 0, strongSell: num(trend.strongSell) ?? 0 } : undefined,
    targetMeanPrice: num(fd.targetMeanPrice),
    nextEarnings: nextDates.length ? { date: nextDates[0] * 1000, epsEstimate: num(earnings.earningsAverage) ?? null, revenueEstimate: num(earnings.revenueAverage) ?? null } : null,
    earningsHistory: hist,
    asOf: storedAt, source: fromCache ? "cache" : "yahoo", delayed: true,
  };
}

// ------------------------------------------------------------------ options

interface OptionsResponse {
  optionChain: { result: { expirationDates: number[]; quote: Raw; options: { expirationDate: number; calls: Raw[]; puts: Raw[] }[] }[] | null };
}

function mapContract(c: Raw): OptionContract {
  return {
    contractSymbol: String(c.contractSymbol), strike: num(c.strike) ?? 0, bid: num(c.bid) ?? 0, ask: num(c.ask) ?? 0,
    lastPrice: num(c.lastPrice) ?? 0, volume: num(c.volume) ?? 0, openInterest: num(c.openInterest) ?? 0,
    impliedVolatility: num(c.impliedVolatility) ?? 0, inTheMoney: Boolean(c.inTheMoney),
  };
}

export async function getOptions(symbol: string, date?: number): Promise<OptionChain> {
  const { value, fromCache, storedAt } = await cached(`options:${symbol}:${date ?? "front"}`, TTL.options, async () => {
    const data = await yahoo<OptionsResponse>(`/v7/finance/options/${sym(symbol)}${date ? `?date=${date}` : ""}`, true);
    const r = data.optionChain.result?.[0];
    if (!r) throw new ProviderError("no option chain for that symbol", 404);
    return r;
  });
  const o = value.options[0] ?? { expirationDate: date ?? 0, calls: [], puts: [] };
  return {
    symbol: symbol.toUpperCase(), underlyingPrice: num(value.quote.regularMarketPrice) ?? 0,
    expirations: value.expirationDates, expiration: o.expirationDate,
    calls: o.calls.map(mapContract), puts: o.puts.map(mapContract),
    asOf: storedAt, source: fromCache ? "cache" : "yahoo", delayed: true,
  };
}

// ------------------------------------------------------------------ news + search

interface SearchResponse {
  quotes?: Raw[];
  news?: Raw[];
}

export async function getNews(query: string, count = 12): Promise<NewsFeed> {
  const { value, fromCache, storedAt } = await cached(`news:${query}:${count}`, TTL.news, () =>
    yahoo<SearchResponse>(`/v1/finance/search?q=${encodeURIComponent(query)}&newsCount=${count}&quotesCount=0`));
  const items: NewsItem[] = (value.news ?? []).map((n) => {
    const title = String(n.title);
    return {
      id: String(n.uuid), title, publisher: String(n.publisher ?? "Unknown"), link: String(n.link),
      publishedAt: (num(n.providerPublishTime) ?? 0) * 1000, tickers: (n.relatedTickers as string[] | undefined) ?? [],
      sentiment: tagSentiment(title),
      topics: tagTopics(title),
    };
  });
  return { items, asOf: storedAt, source: fromCache ? "cache" : "yahoo", delayed: true };
}

/** Watchlist briefing: merge headlines across tickers, newest first, deduped (trader-news pattern). */
export async function getNewsBriefing(symbols: string[], perSymbol = 6, hours = 48): Promise<NewsFeed & { symbols: string[] }> {
  const uniq = [...new Set(symbols.map((s) => s.toUpperCase()))].slice(0, 12);
  const feeds = await Promise.all(uniq.map((s) => getNews(s, perSymbol)));
  const cutoff = Date.now() - hours * 3600_000;
  const seen = new Set<string>();
  const items: NewsItem[] = [];
  for (const f of feeds) {
    for (const n of f.items) {
      if (n.publishedAt && n.publishedAt < cutoff) continue;
      const key = n.id || n.link || n.title;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(n);
    }
  }
  items.sort((a, b) => b.publishedAt - a.publishedAt);
  const asOf = Math.max(0, ...feeds.map((f) => f.asOf));
  return { items, symbols: uniq, asOf, source: "yahoo", delayed: true };
}

export async function search(q: string): Promise<SearchHit[]> {
  const { value } = await cached(`search:${q.toLowerCase()}`, TTL.search, () =>
    yahoo<SearchResponse>(`/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`));
  return (value.quotes ?? [])
    .filter((x) => x.symbol && (x.quoteType === "EQUITY" || x.quoteType === "ETF"))
    .map((x) => ({ symbol: String(x.symbol), name: String(x.shortname ?? x.longname ?? x.symbol), exchange: String(x.exchDisp ?? x.exchange ?? ""), type: String(x.quoteType) }));
}

// ------------------------------------------------------------------ earnings calendar (Nasdaq)

function parseMoneyish(s: unknown): number | null {
  if (typeof s === "number" && Number.isFinite(s)) return s;
  if (typeof s !== "string" || !s.trim() || s === "N/A" || s === "n/a") return null;
  const n = Number(s.replace(/[$,()]/g, "").trim());
  if (!Number.isFinite(n)) return null;
  // Parentheses in Nasdaq strings mean negative EPS, e.g. "($0.02)"
  if (typeof s === "string" && s.includes("(") && s.includes(")")) return -Math.abs(n);
  return n;
}

function weekdaysBetween(fromIso: string, toIso: string): string[] {
  const out: string[] = [];
  const d = new Date(`${fromIso}T12:00:00Z`);
  const end = new Date(`${toIso}T12:00:00Z`);
  while (d.getTime() <= end.getTime()) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function weekdaysInMonth(year: number, monthIndex0: number): string[] {
  const start = new Date(Date.UTC(year, monthIndex0, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(year, monthIndex0 + 1, 0)).toISOString().slice(0, 10);
  return weekdaysBetween(start, end);
}

interface NasdaqEarnDay {
  data?: { rows?: {
    symbol?: string; name?: string; time?: string; marketCap?: string;
    fiscalQuarterEnding?: string; eps?: string; epsForecast?: string; surprise?: string;
    noOfEsts?: string | number; lastYearEPS?: string; lastYearEps?: string;
  }[] };
}

function mapNasdaqRow(date: string, r: NonNullable<NasdaqEarnDay["data"]>["rows"] extends (infer U)[] | undefined ? U : never): EarningsCalendarRow | null {
  const symbol = (r?.symbol ?? "").trim().toUpperCase();
  if (!symbol || !r) return null;
  const marketCap = r.marketCap ? String(r.marketCap) : null;
  const noRaw = r.noOfEsts;
  const noOfEsts = typeof noRaw === "number" ? noRaw : parseMoneyish(noRaw);
  return {
    symbol,
    name: String(r.name ?? symbol),
    date,
    time: String(r.time ?? "time-not-supplied"),
    fiscalQuarterEnding: String(r.fiscalQuarterEnding ?? ""),
    epsActual: parseMoneyish(r.eps),
    epsEstimate: parseMoneyish(r.epsForecast),
    surprisePercent: parseMoneyish(r.surprise),
    noOfEsts: noOfEsts != null ? Math.round(noOfEsts) : null,
    lastYearEps: parseMoneyish(r.lastYearEPS ?? r.lastYearEps),
    marketCap,
    marketCapValue: parseMarketCap(marketCap),
  };
}

async function nasdaqEarningsDayFetch(date: string): Promise<EarningsCalendarRow[]> {
  const res = await fetch(`https://api.nasdaq.com/api/calendar/earnings?date=${date}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) return [];
  const body = (await res.json()) as NasdaqEarnDay;
  return (body.data?.rows ?? []).flatMap((r) => {
    const mapped = mapNasdaqRow(date, r);
    return mapped ? [mapped] : [];
  });
}

async function earningsDayCached(date: string): Promise<EarningsCalendarRow[]> {
  const { value } = await cached(`earn-day:${date}`, TTL.earningsCalendar, () => nasdaqEarningsDayFetch(date));
  return value;
}

async function fetchDays(days: string[]): Promise<EarningsCalendarRow[]> {
  const rows: EarningsCalendarRow[] = [];
  const concurrency = 4;
  for (let i = 0; i < days.length; i += concurrency) {
    const chunk = days.slice(i, i + concurrency);
    const parts = await Promise.all(chunk.map((d) => earningsDayCached(d)));
    for (const p of parts) rows.push(...p);
  }
  return rows;
}

/** Attach last-year same-quarter EPS by matching symbol + fiscal month from the prior-year window. */
async function enrichLastYearEps(rows: EarningsCalendarRow[], fromIso: string, toIso: string): Promise<EarningsCalendarRow[]> {
  const need = rows.filter((r) => r.lastYearEps == null && r.fiscalQuarterEnding.includes("/"));
  if (!need.length) return rows;
  const priorFrom = addDaysIso(fromIso, -370);
  const priorTo = addDaysIso(toIso, -360);
  const prior = await fetchDays(weekdaysBetween(priorFrom, priorTo));
  const byKey = new Map<string, number>();
  for (const p of prior) {
    if (p.epsActual == null || !p.fiscalQuarterEnding.includes("/")) continue;
    const [mon, y] = p.fiscalQuarterEnding.split("/");
    byKey.set(`${p.symbol}|${mon}|${y}`, p.epsActual);
  }
  return rows.map((r) => {
    if (r.lastYearEps != null || !r.fiscalQuarterEnding.includes("/")) return r;
    const [mon, yStr] = r.fiscalQuarterEnding.split("/");
    const y = Number(yStr);
    if (!Number.isFinite(y)) return r;
    const hit = byKey.get(`${r.symbol}|${mon}|${y - 1}`);
    return hit != null ? { ...r, lastYearEps: hit } : r;
  });
}

/**
 * Every reported / expected earnings date in a calendar month (all listed stocks).
 * Also pulls a short prior window so Result / lastYearEps can fill for past dates.
 * Source: Nasdaq public calendar API (no key). month format YYYY-MM.
 */
export async function getEarningsCalendar(month: string): Promise<EarningsCalendarMonth> {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new ProviderError("month must be YYYY-MM", 400);
  const [ys, ms] = month.split("-");
  const year = Number(ys);
  const monthIndex0 = Number(ms) - 1;
  if (!Number.isFinite(year) || monthIndex0 < 0 || monthIndex0 > 11) throw new ProviderError("invalid month", 400);

  const { value, fromCache, storedAt } = await cached(`earn-cal-v2:${month}`, TTL.earningsCalendar, async () => {
    const days = weekdaysInMonth(year, monthIndex0);
    let rows = await fetchDays(days);
    const from = days[0] ?? `${month}-01`;
    const to = days[days.length - 1] ?? from;
    rows = await enrichLastYearEps(rows, from, to);
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.symbol.localeCompare(b.symbol));
    return rows;
  });

  return {
    month,
    rows: value,
    asOf: storedAt,
    source: fromCache ? "cache" : "nasdaq",
    delayed: true,
  };
}

/**
 * Upcoming: companies reporting in the next 30 days.
 * mode=mega → 10 largest by market cap; mode=watchlist → watchlist symbols only, soonest first.
 */
export async function getUpcomingEarnings(
  mode: "mega" | "watchlist",
  watchlist: string[] = [],
): Promise<EarningsUpcomingFeed> {
  const from = todayIsoUTC();
  const to = addDaysIso(from, 30);
  const cacheKey = `earn-upcoming-v2:${mode}:${watchlist.slice(0, 40).join(",") || "-"}`;

  const { value, fromCache, storedAt } = await cached(cacheKey, TTL.earningsCalendar, async () => {
    // Include a few past weekdays so freshly reported names drop out of "upcoming" once eps fills in.
    const lookback = addDaysIso(from, -5);
    let rows = await fetchDays(weekdaysBetween(lookback, to));
    rows = await enrichLastYearEps(rows, from, to);

    const upcoming = rows.filter((r) => r.date >= from && r.date <= to && r.epsActual == null);

    if (mode === "watchlist") {
      const set = new Set(watchlist.map((s) => s.toUpperCase()));
      return upcoming
        .filter((r) => set.has(r.symbol))
        .sort((a, b) => a.date.localeCompare(b.date) || b.marketCapValue - a.marketCapValue);
    }

    // Dedupe by symbol (first = soonest date), then take top 10 by market cap among soonest...
    // User: "10 largest companies by market cap that report in the next 30 days" sorted by soonest first.
    const bestBySym = new Map<string, EarningsCalendarRow>();
    for (const r of upcoming) {
      const prev = bestBySym.get(r.symbol);
      if (!prev || r.date < prev.date) bestBySym.set(r.symbol, r);
    }
    const mega = [...bestBySym.values()]
      .sort((a, b) => b.marketCapValue - a.marketCapValue)
      .slice(0, 10)
      .sort((a, b) => a.date.localeCompare(b.date) || b.marketCapValue - a.marketCapValue);
    return mega;
  });

  return {
    mode,
    from,
    to,
    rows: value,
    asOf: storedAt,
    source: fromCache ? "cache" : "nasdaq",
    delayed: true,
  };
}
