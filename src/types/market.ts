/** Shared market-data types. Every payload carries `asOf` (epoch ms) and a `source` for the UI badges. */

export type DataSource = "yahoo" | "stooq" | "nasdaq" | "cache" | "offline" | "reddit";

export interface Stamped {
  asOf: number;
  source: DataSource;
  delayed: boolean;
}

/** Raw Yahoo v8 chart `result[0]`, kept as-is so the timemachine port parses it exactly like the Python. */
export interface YahooChartResult {
  meta: {
    symbol?: string;
    currency?: string;
    regularMarketPrice?: number;
    regularMarketTime?: number;
    chartPreviousClose?: number;
    previousClose?: number;
    dataGranularity?: string;
    exchangeTimezoneName?: string;
    currentTradingPeriod?: {
      pre?: { start: number; end: number };
      regular?: { start: number; end: number };
      post?: { start: number; end: number };
    };
    [k: string]: unknown;
  };
  timestamp?: (number | null)[];
  indicators?: {
    quote?: {
      open?: (number | null)[];
      high?: (number | null)[];
      low?: (number | null)[];
      close?: (number | null)[];
      volume?: (number | null)[];
    }[];
  };
}

export interface ChartPoint {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface ChartSeries extends Stamped {
  symbol: string;
  range: string;
  interval: string;
  previousClose: number | null;
  points: ChartPoint[];
  /** Regular-session bounds (epoch ms) for extended-hours shading on 1D charts. */
  regularStart: number | null;
  regularEnd: number | null;
}

export interface Quote extends Stamped {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  previousClose: number;
  marketState: string;
  preMarketPrice?: number;
  postMarketPrice?: number;
  marketCap?: number;
  trailingPE?: number;
  dividendYield?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  volume?: number;
  avgVolume?: number;
  averageAnalystRating?: string;
  earningsTimestamp?: number;
  quoteType?: string;
}

export interface AnalystTrend {
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
}

export interface EarningsQuarter {
  quarter: string;
  date: number | null;
  epsActual: number | null;
  epsEstimate: number | null;
  surprisePercent: number | null;
}

/** One company reporting on a calendar day (Nasdaq earnings calendar). */
export interface EarningsCalendarRow {
  symbol: string;
  name: string;
  date: string;
  time: string;
  fiscalQuarterEnding: string;
  epsActual: number | null;
  epsEstimate: number | null;
  surprisePercent: number | null;
  noOfEsts: number | null;
  lastYearEps: number | null;
  marketCap: string | null;
  marketCapValue: number;
}

export interface EarningsCalendarMonth extends Stamped {
  month: string;
  rows: EarningsCalendarRow[];
}

/** Upcoming window: next ~30 days, ranked or watchlist-filtered. */
export interface EarningsUpcomingFeed extends Stamped {
  mode: "mega" | "watchlist";
  from: string;
  to: string;
  rows: EarningsCalendarRow[];
}

export interface CompanySummary extends Stamped {
  symbol: string;
  name: string;
  sector?: string;
  industry?: string;
  description?: string;
  website?: string;
  employees?: number;
  marketCap?: number;
  trailingPE?: number;
  forwardPE?: number;
  dividendYield?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  volume?: number;
  avgVolume?: number;
  beta?: number;
  analyst?: AnalystTrend;
  targetMeanPrice?: number;
  nextEarnings?: { date: number; epsEstimate: number | null; revenueEstimate: number | null } | null;
  earningsHistory: EarningsQuarter[];
}

export interface OptionContract {
  contractSymbol: string;
  strike: number;
  bid: number;
  ask: number;
  lastPrice: number;
  volume: number;
  openInterest: number;
  impliedVolatility: number;
  inTheMoney: boolean;
}

export interface OptionChain extends Stamped {
  symbol: string;
  underlyingPrice: number;
  expirations: number[];
  expiration: number;
  calls: OptionContract[];
  puts: OptionContract[];
}

export type Sentiment = "positive" | "negative" | "neutral";

export interface NewsItem {
  id: string;
  title: string;
  publisher: string;
  link: string;
  publishedAt: number;
  tickers: string[];
  sentiment: Sentiment;
  /** trader-news style topic tags (earnings, analyst, deal…). */
  topics?: string[];
  /** yahoo headlines vs Reddit posts */
  platform?: "yahoo" | "reddit";
  authorHandle?: string;
  score?: number;
  numComments?: number;
  subreddit?: string;
}

export interface NewsFeed extends Stamped {
  items: NewsItem[];
}

/** Response from GET /api/news/reddit */
export interface RedditNewsFeed extends NewsFeed {
  configured: boolean;
  setupHint?: string;
  error?: string;
  symbols?: string[];
  mentions: { symbol: string; count: number }[];
}

export interface SearchHit {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

export interface ApiError {
  error: string;
}

export interface ScreenerSetup {
  id: string;
  label: string;
  why: string;
}

export interface ScreenerRow {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  changePercent: number;
  marketCap: number | null;
  pe: number | null;
  dividendYield: number | null;
  /** Yahoo's 1 (strong buy) .. 5 (strong sell) consensus. */
  analystRating: number | null;
  analystLabel: string | null;
  setups: ScreenerSetup[];
}
