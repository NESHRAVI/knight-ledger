/** Screener universe for v1: liquid US large caps and ETFs with a static sector map (kept small for the free endpoints). */
export const UNIVERSE: Record<string, string> = {
  AAPL: "Technology", MSFT: "Technology", NVDA: "Technology", AVGO: "Technology", ORCL: "Technology", CRM: "Technology",
  AMD: "Technology", ADBE: "Technology", INTC: "Technology", CSCO: "Technology", QCOM: "Technology", IBM: "Technology", MU: "Technology",
  GOOGL: "Communication Services", META: "Communication Services", NFLX: "Communication Services", DIS: "Communication Services", T: "Communication Services", VZ: "Communication Services",
  AMZN: "Consumer Cyclical", TSLA: "Consumer Cyclical", HD: "Consumer Cyclical", MCD: "Consumer Cyclical", NKE: "Consumer Cyclical", SBUX: "Consumer Cyclical", LOW: "Consumer Cyclical",
  WMT: "Consumer Defensive", COST: "Consumer Defensive", PG: "Consumer Defensive", KO: "Consumer Defensive", PEP: "Consumer Defensive",
  JPM: "Financial Services", BAC: "Financial Services", WFC: "Financial Services", GS: "Financial Services", MS: "Financial Services", V: "Financial Services", MA: "Financial Services", AXP: "Financial Services",
  UNH: "Healthcare", JNJ: "Healthcare", LLY: "Healthcare", PFE: "Healthcare", MRK: "Healthcare", ABBV: "Healthcare", TMO: "Healthcare",
  XOM: "Energy", CVX: "Energy", COP: "Energy",
  CAT: "Industrials", BA: "Industrials", GE: "Industrials", UPS: "Industrials", HON: "Industrials",
  NEE: "Utilities", DUK: "Utilities",
  LIN: "Basic Materials", AMT: "Real Estate", PLD: "Real Estate",
};

export const SECTORS = [...new Set(Object.values(UNIVERSE))].sort();
