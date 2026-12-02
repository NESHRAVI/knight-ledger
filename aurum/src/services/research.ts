import "server-only";

// Everything Tradier does not cover: news, fundamentals, earnings and analyst ratings.
// Sources, in order: SEC EDGAR (free, needs SEC_USER_AGENT), Finnhub (optional key),
// Yahoo Finance headline RSS (free, unofficial). Nothing here is invented: a missing
// source returns an empty list and a note, never a placeholder number.

import type { AnalystRatings, EarningsInfo, EarningsQuarter, Fundamentals, NewsItem } from "@/types/market";
import { cached } from "./cache";
import { fetchJson, fetchText, MissingKeyError, UpstreamError } from "./http";
import { getQuotes, hasMarketKey } from "./marketData";
import { tagHeadline, toneOf } from "@/lib/newsTags";

const FINNHUB = "https://finnhub.io/api/v1";

export function hasFinnhub(): boolean {
  return Boolean(process.env.FINNHUB_API_KEY?.trim());
}
export function hasSec(): boolean {
  return Boolean(process.env.SEC_USER_AGENT?.trim());
}

async function finnhub<T>(path: string, params: Record<string, string>): Promise<T> {
  const token = process.env.FINNHUB_API_KEY?.trim();
  if (!token) throw new MissingKeyError("FINNHUB_API_KEY", "Add FINNHUB_API_KEY to .env for this panel.");
  const qs = new URLSearchParams({ ...params, token });
  return fetchJson<T>(`${FINNHUB}${path}?${qs}`);
}

function secHeaders(): HeadersInit {
  const ua = process.env.SEC_USER_AGENT?.trim();
  if (!ua) throw new MissingKeyError("SEC_USER_AGENT", 'Add SEC_USER_AGENT="Your Name you@example.com" to .env (SEC requires a contact).');
  return { "User-Agent": ua, Accept: "application/json" };
}

// ---------------------------------------------------------------- news

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function rssItems(xml: string): { title: string; link: string; description: string; pubDate: string; guid: string }[] {
  const out: { title: string; link: string; description: string; pubDate: string; guid: string }[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const body = m[1] ?? "";
    const get = (tag: string) => decodeXml(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(body)?.[1] ?? "");
    out.push({ title: get("title"), link: get("link"), description: get("description"), pubDate: get("pubDate"), guid: get("guid") });
  }
  return out;
}

async function yahooNews(symbol: string): Promise<NewsItem[]> {
  const url = `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`;
  const xml = await fetchText(url, { headers: { "User-Agent": "Mozilla/5.0 (aurum dashboard)" } });
  return rssItems(xml)
    .filter((i) => i.title && i.link)
    .map<NewsItem>((i) => {
      const text = `${i.title} ${i.description}`;
      return {
        id: i.guid || i.link,
        headline: i.title,
        summary: i.description,
        url: i.link,
        source: hostLabel(i.link) ?? "Yahoo Finance",
        publishedAt: Date.parse(i.pubDate) || 0,
        symbols: [symbol],
        tone: toneOf(text),
        tags: tagHeadline(text),
      };
    });
}

function hostLabel(url: string): string | null {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    if (h.endsWith("finance.yahoo.com") || h === "yahoo.com") return "Yahoo Finance";
    return h;
  } catch {
    return null;
  }
}

export async function getNews(symbol: string) {
  const sym = symbol.toUpperCase();
  return cached(`news:${sym}:${hasFinnhub() ? "fh" : "yh"}`, 5 * 60_000, async () => {
    let items: NewsItem[] = [];
    let source = "Yahoo Finance RSS";
    if (hasFinnhub()) {
      const to = new Date().toISOString().slice(0, 10);
      const from = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
      const rows = await finnhub<{ id: number; headline: string; summary: string; url: string; source: string; datetime: number; related: string }[]>(
        "/company-news",
        { symbol: sym, from, to },
      );
      items = rows.slice(0, 30).map((r) => {
        const text = `${r.headline} ${r.summary}`;
        return {
          id: String(r.id),
          headline: r.headline,
          summary: r.summary,
          url: r.url,
          source: r.source,
          publishedAt: r.datetime * 1000,
          symbols: r.related ? r.related.split(",").map((s) => s.trim()).filter(Boolean) : [sym],
          tone: toneOf(text),
          tags: tagHeadline(text),
        };
      });
      source = "Finnhub";
    }
    if (!items.length) {
      items = await yahooNews(sym);
      source = "Yahoo Finance RSS";
    }
    items.sort((a, b) => b.publishedAt - a.publishedAt);
    return { items: items.slice(0, 30), source };
  });
}

// ---------------------------------------------------------------- SEC EDGAR

interface SecTickerRow {
  cik_str: number;
  ticker: string;
  title: string;
}

async function secCik(symbol: string): Promise<{ cik: string; title: string } | null> {
  const r = await cached("sec:tickers", 24 * 3600_000, () =>
    fetchJson<Record<string, SecTickerRow>>("https://www.sec.gov/files/company_tickers.json", { headers: secHeaders() }),
  );
  const want = symbol.toUpperCase().replace(".", "-");
  for (const row of Object.values(r.value)) {
    if (row.ticker.toUpperCase() === want) return { cik: String(row.cik_str).padStart(10, "0"), title: row.title };
  }
  return null;
}

interface FactPoint {
  start?: string;
  end: string;
  val: number;
  fy?: number;
  fp?: string;
  form?: string;
  filed?: string;
  frame?: string;
}
interface CompanyFacts {
  entityName?: string;
  facts?: Record<string, Record<string, { units?: Record<string, FactPoint[]> }>>;
}

async function companyFacts(cik: string) {
  return cached(`sec:facts:${cik}`, 12 * 3600_000, () =>
    fetchJson<CompanyFacts>(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { headers: secHeaders() }, 20_000),
  );
}

async function submissions(cik: string) {
  return cached(`sec:sub:${cik}`, 24 * 3600_000, () =>
    fetchJson<{ name?: string; sic?: string; sicDescription?: string }>(`https://data.sec.gov/submissions/CIK${cik}.json`, {
      headers: secHeaders(),
    }),
  );
}

function points(f: CompanyFacts, taxonomy: string, concepts: string[], unit: string): FactPoint[] {
  for (const c of concepts) {
    const u = f.facts?.[taxonomy]?.[c]?.units?.[unit];
    if (u?.length) return u;
  }
  return [];
}

/** Quarterly values keyed by calendar frame (CY2025Q3). Q4 is derived from the annual frame when not filed. */
function quarterly(pts: FactPoint[]): { frame: string; end: string; val: number; derived: boolean }[] {
  const q = new Map<string, { frame: string; end: string; val: number; derived: boolean }>();
  const annual = new Map<string, FactPoint>();
  for (const p of pts) {
    if (!p.frame) continue;
    if (/^CY\d{4}Q\d$/.test(p.frame)) q.set(p.frame, { frame: p.frame, end: p.end, val: p.val, derived: false });
    else if (/^CY\d{4}$/.test(p.frame)) annual.set(p.frame, p);
  }
  for (const [frame, a] of annual) {
    const qs = [1, 2, 3].map((i) => q.get(`${frame}Q${i}`));
    if (!q.has(`${frame}Q4`) && qs.every(Boolean)) {
      const val = a.val - qs.reduce((s, x) => s + (x?.val ?? 0), 0);
      q.set(`${frame}Q4`, { frame: `${frame}Q4`, end: a.end, val, derived: true });
    }
  }
  return [...q.values()].sort((a, b) => a.frame.localeCompare(b.frame));
}

function sectorFromSic(sic: number | null): string | null {
  if (sic == null || !Number.isFinite(sic)) return null;
  if (sic < 1000) return "Agriculture";
  if (sic < 1500) return "Energy & Mining";
  if (sic < 1800) return "Construction";
  if (sic >= 2830 && sic <= 2836) return "Healthcare";
  if (sic >= 3570 && sic <= 3579) return "Technology";
  if (sic >= 3600 && sic <= 3699) return "Technology";
  if (sic >= 2900 && sic <= 2999) return "Energy & Mining";
  if (sic >= 3710 && sic <= 3716) return "Consumer Discretionary";
  if (sic < 4000) return "Industrials & Materials";
  if (sic >= 4800 && sic <= 4899) return "Communication";
  if (sic >= 4900 && sic <= 4999) return "Utilities";
  if (sic < 5000) return "Transportation";
  if (sic < 5200) return "Wholesale";
  if (sic < 6000) return "Consumer Discretionary";
  if (sic >= 6798 && sic <= 6798) return "Real Estate";
  if (sic < 6800) return "Financials";
  if (sic >= 7370 && sic <= 7379) return "Technology";
  if (sic >= 8000 && sic <= 8099) return "Healthcare";
  if (sic < 9000) return "Services";
  return "Other";
}

export async function getFundamentals(symbol: string) {
  const sym = symbol.toUpperCase();
  return cached(`fund:${sym}`, 30 * 60_000, async () => {
    const out: Fundamentals = {
      symbol: sym,
      name: null,
      marketCap: null,
      peRatio: null,
      dividendYield: null,
      epsTtm: null,
      sharesOutstanding: null,
      sector: null,
      sources: [],
      asOf: Date.now(),
    };
    let price: number | null = null;
    if (hasMarketKey()) {
      const q = await getQuotes([sym]).catch(() => null);
      price = q?.value[0]?.last ?? null;
      if (q?.value[0]) out.name = q.value[0].name;
    }
    if (hasFinnhub()) {
      try {
        const m = await finnhub<{ metric?: Record<string, number | null> }>("/stock/metric", { symbol: sym, metric: "all" });
        const mc = m.metric?.marketCapitalization;
        if (typeof mc === "number") out.marketCap = mc * 1e6;
        const pe = m.metric?.peTTM ?? m.metric?.peBasicExclExtraTTM;
        if (typeof pe === "number") out.peRatio = pe;
        const dy = m.metric?.dividendYieldIndicatedAnnual ?? m.metric?.currentDividendYieldTTM;
        if (typeof dy === "number") out.dividendYield = dy / 100;
        const prof = await finnhub<{ finnhubIndustry?: string; name?: string }>("/stock/profile2", { symbol: sym });
        if (prof.finnhubIndustry) out.sector = prof.finnhubIndustry;
        if (prof.name) out.name = out.name ?? prof.name;
        out.sources.push("Finnhub");
      } catch {
        /* fall through to SEC */
      }
    }
    if (hasSec()) {
      try {
        const c = await secCik(sym);
        if (c) {
          const [facts, sub] = await Promise.all([companyFacts(c.cik), submissions(c.cik)]);
          const f = facts.value;
          out.name = out.name ?? f.entityName ?? c.title;
          const shares = points(f, "dei", ["EntityCommonStockSharesOutstanding"], "shares");
          const lastShares = shares.length ? shares.reduce((a, b) => (b.end > a.end ? b : a)) : null;
          if (lastShares) out.sharesOutstanding = lastShares.val;
          const eps = quarterly(points(f, "us-gaap", ["EarningsPerShareDiluted", "EarningsPerShareBasic"], "USD/shares"));
          if (eps.length >= 4) out.epsTtm = eps.slice(-4).reduce((s, x) => s + x.val, 0);
          const div = quarterly(points(f, "us-gaap", ["CommonStockDividendsPerShareDeclared", "CommonStockDividendsPerShareCashPaid"], "USD/shares"));
          const recentDiv = div.slice(-4).reduce((s, x) => s + x.val, 0);
          if (price) {
            if (out.marketCap == null && out.sharesOutstanding) out.marketCap = out.sharesOutstanding * price;
            if (out.peRatio == null && out.epsTtm && out.epsTtm > 0) out.peRatio = price / out.epsTtm;
            if (out.dividendYield == null) out.dividendYield = div.length ? recentDiv / price : 0;
          }
          out.sector = out.sector ?? sectorFromSic(sub.value.sic ? Number(sub.value.sic) : null);
          out.sources.push("SEC EDGAR");
        }
      } catch {
        /* leave fields empty */
      }
    }
    return out;
  });
}

// ---------------------------------------------------------------- earnings

export async function getEarnings(symbol: string) {
  const sym = symbol.toUpperCase();
  return cached(`earn:${sym}`, 60 * 60_000, async () => {
    const info: EarningsInfo = { symbol: sym, nextDate: null, nextDateSource: null, quarters: [], transcripts: [], sources: [], notes: [] };
    const byPeriod = new Map<string, EarningsQuarter>();

    if (hasSec()) {
      try {
        const c = await secCik(sym);
        if (c) {
          const f = (await companyFacts(c.cik)).value;
          const eps = quarterly(points(f, "us-gaap", ["EarningsPerShareDiluted", "EarningsPerShareBasic"], "USD/shares"));
          const rev = quarterly(
            points(f, "us-gaap", ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"], "USD"),
          );
          const revBy = new Map(rev.map((r) => [r.frame, r.val]));
          for (const e of eps.slice(-8)) {
            byPeriod.set(e.end.slice(0, 7), {
              period: e.end,
              fiscal: e.frame.replace("CY", ""),
              epsActual: e.val,
              epsEstimate: null,
              surprisePct: null,
              revenue: revBy.get(e.frame) ?? null,
              derived: e.derived,
            });
          }
          info.sources.push("SEC EDGAR (filed EPS, revenue)");
          if (eps.some((e) => e.derived)) info.notes.push("Q4 figures marked derived are the 10-K year minus the three filed quarters.");
        }
      } catch (e) {
        info.notes.push(`SEC EDGAR: ${(e as Error).message}`);
      }
    } else {
      info.notes.push("Add SEC_USER_AGENT to load filed EPS and revenue from SEC EDGAR.");
    }

    if (hasFinnhub()) {
      try {
        const rows = await finnhub<{ actual: number | null; estimate: number | null; period: string; surprisePercent: number | null; quarter: number; year: number }[]>(
          "/stock/earnings",
          { symbol: sym, limit: "8" },
        );
        for (const r of rows) {
          const k = r.period.slice(0, 7);
          const existing = byPeriod.get(k);
          if (existing) {
            existing.epsEstimate = r.estimate;
            existing.surprisePct = r.surprisePercent;
          } else {
            byPeriod.set(k, {
              period: r.period,
              fiscal: `${r.year}Q${r.quarter}`,
              epsActual: r.actual,
              epsEstimate: r.estimate,
              surprisePct: r.surprisePercent,
              revenue: null,
              derived: false,
            });
          }
        }
        const from = new Date().toISOString().slice(0, 10);
        const to = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10);
        const cal = await finnhub<{ earningsCalendar?: { date: string; hour?: string }[] }>("/calendar/earnings", { symbol: sym, from, to });
        const next = (cal.earningsCalendar ?? []).map((x) => x.date).sort()[0];
        if (next) {
          info.nextDate = next;
          info.nextDateSource = "Finnhub earnings calendar";
        }
        info.sources.push("Finnhub (estimates, surprise, calendar)");
      } catch (e) {
        info.notes.push(`Finnhub: ${(e as Error).message}`);
      }
    } else {
      info.notes.push("Add FINNHUB_API_KEY for EPS estimates, surprises and the next report date. SEC filings carry no estimates.");
    }
    info.notes.push("No free earnings-call transcript source is wired in, so transcript summaries are empty.");

    info.quarters = [...byPeriod.values()].sort((a, b) => b.period.localeCompare(a.period)).slice(0, 8);
    return info;
  });
}

// ---------------------------------------------------------------- analyst ratings

export async function getAnalyst(symbol: string) {
  const sym = symbol.toUpperCase();
  return cached(`analyst:${sym}`, 6 * 3600_000, async () => {
    const rows = await finnhub<{ period: string; strongBuy: number; buy: number; hold: number; sell: number; strongSell: number }[]>(
      "/stock/recommendation",
      { symbol: sym },
    );
    const r = rows[0];
    if (!r) throw new UpstreamError(404, `Finnhub has no analyst ratings for ${sym}`);
    const out: AnalystRatings = { symbol: sym, period: r.period, strongBuy: r.strongBuy, buy: r.buy, hold: r.hold, sell: r.sell, strongSell: r.strongSell, source: "Finnhub" };
    return out;
  });
}
