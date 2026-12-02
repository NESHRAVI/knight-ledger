// Shared shapes between the API routes, the services and the UI.
// Every price-bearing object carries `asOf` (ms epoch) so the UI can always show a timestamp.

export type DataMode = "realtime" | "delayed";

export interface ProviderInfo {
  /** Which upstream answered, e.g. "Tradier (sandbox)". */
  source: string;
  mode: DataMode;
  /** When the server fetched it (ms epoch). */
  fetchedAt: number;
  /** True when the server answered from its cache. */
  cached: boolean;
}

export interface Quote {
  symbol: string;
  name: string;
  last: number | null;
  change: number | null;
  changePct: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  prevClose: number | null;
  bid: number | null;
  ask: number | null;
  volume: number | null;
  avgVolume: number | null;
  week52High: number | null;
  week52Low: number | null;
  type: string;
  /** Last trade time (ms epoch). */
  asOf: number | null;
}

export interface Bar {
  /** ms epoch of the bar start */
  t: number;
  /** New York wall-clock "YYYY-MM-DD" */
  date: string;
  /** New York wall-clock "HH:MM" */
  time: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  /** "pre" | "regular" | "post" for intraday, "regular" for daily bars */
  session: "pre" | "regular" | "post";
}

export type Range = "1D" | "1W" | "1M" | "3M" | "1Y" | "ALL";

export interface MarketClock {
  state: "open" | "closed" | "premarket" | "postmarket";
  description: string;
  /** ms epoch */
  timestamp: number;
  nextChange: string | null;
  nextState: string | null;
}

export interface OptionGreeks {
  delta: number | null;
  gamma: number | null;
  theta: number | null;
  vega: number | null;
  rho: number | null;
  midIv: number | null;
  bidIv: number | null;
  askIv: number | null;
  updatedAt: string | null;
}

export interface OptionContract {
  symbol: string;
  underlying: string;
  type: "call" | "put";
  strike: number;
  expiration: string;
  bid: number | null;
  ask: number | null;
  last: number | null;
  volume: number | null;
  openInterest: number | null;
  greeks: OptionGreeks | null;
}

export interface OptionChain {
  symbol: string;
  expiration: string;
  calls: OptionContract[];
  puts: OptionContract[];
  asOf: number;
}

export interface SearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

export interface NewsItem {
  id: string;
  headline: string;
  summary: string;
  url: string;
  source: string;
  /** ms epoch */
  publishedAt: number;
  symbols: string[];
  /** Keyword-based informational tag, not a forecast. */
  tone: "positive" | "negative" | "neutral";
  tags: string[];
}

export interface Fundamentals {
  symbol: string;
  name: string | null;
  marketCap: number | null;
  peRatio: number | null;
  dividendYield: number | null;
  epsTtm: number | null;
  sharesOutstanding: number | null;
  sector: string | null;
  sources: string[];
  asOf: number;
}

export interface EarningsQuarter {
  period: string;
  fiscal: string;
  epsActual: number | null;
  epsEstimate: number | null;
  surprisePct: number | null;
  revenue: number | null;
  derived: boolean;
}

export interface EarningsInfo {
  symbol: string;
  nextDate: string | null;
  nextDateSource: string | null;
  quarters: EarningsQuarter[];
  transcripts: { title: string; url: string; summary: string }[];
  sources: string[];
  notes: string[];
}

export interface AnalystRatings {
  symbol: string;
  period: string | null;
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
  source: string;
}

/** Wrapper every API route returns. `error.code === "missing_key"` drives the connect-key state. */
export type ApiResult<T> =
  | { ok: true; data: T; provider: ProviderInfo }
  | { ok: false; error: { code: "missing_key" | "upstream" | "bad_request" | "not_found"; message: string; key?: string } };
