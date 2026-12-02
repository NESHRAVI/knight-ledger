import { getClock, getDailyBars, getIntradayBars, getQuotes, hasMarketKey, PROVIDER } from "@/services/marketData";
import { getAnalyst, getFundamentals, hasFinnhub } from "@/services/research";
import { cached } from "@/services/cache";
import { mapLimit } from "@/services/http";
import { respond } from "@/services/respond";
import { findSetups, orbHit, type SetupMatch } from "@/lib/scanner";
import { nyParts } from "@/lib/time";
import { MissingKeyError } from "@/services/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// A starting universe of widely held US large caps and ETFs. Override with SCREENER_UNIVERSE.
const DEFAULT_UNIVERSE =
  "AAPL,MSFT,NVDA,AMZN,GOOGL,META,TSLA,AVGO,JPM,V,MA,UNH,XOM,JNJ,PG,HD,COST,ABBV,MRK,KO,PEP,BAC,WMT,CVX,ADBE,CRM,NFLX,AMD,INTC,ORCL,CSCO,DIS,NKE,MCD,T,VZ,PFE,BA,CAT,GS,SPY,QQQ,IWM";

export interface ScreenRow {
  symbol: string;
  name: string;
  price: number | null;
  changePct: number | null;
  volume: number | null;
  marketCap: number | null;
  pe: number | null;
  dividendYield: number | null;
  sector: string | null;
  rating: { label: string; score: number } | null;
  rsi: number | null;
  setups: SetupMatch[];
  asOf: number | null;
}

function ratingOf(a: { strongBuy: number; buy: number; hold: number; sell: number; strongSell: number }) {
  const n = a.strongBuy + a.buy + a.hold + a.sell + a.strongSell;
  if (!n) return null;
  // 1 = most positive analyst consensus, 5 = most negative (Finnhub's buckets)
  const score = (a.strongBuy * 1 + a.buy * 2 + a.hold * 3 + a.sell * 4 + a.strongSell * 5) / n;
  const label = score <= 1.8 ? "Strong positive" : score <= 2.5 ? "Positive" : score <= 3.4 ? "Neutral" : "Negative";
  return { label, score };
}

export async function GET() {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => {
    if (!hasMarketKey()) throw new MissingKeyError("TRADIER_API_KEY", "Add TRADIER_API_KEY to .env to run the screener.");
    const universe = (process.env.SCREENER_UNIVERSE?.trim() || DEFAULT_UNIVERSE).split(",").map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 80);
    return cached(`screener:${universe.join(",")}`, 10 * 60_000, async () => {
      const today = nyParts(Date.now()).date;
      const start = nyParts(Date.now() - 70 * 86_400_000).date;
      const [quotes, clock] = await Promise.all([getQuotes(universe), getClock()]);
      const qBy = new Map(quotes.value.map((q) => [q.symbol, q]));
      const intradayOk = clock.value.state === "open" || clock.value.state === "postmarket";
      const rows = await mapLimit(universe, 4, async (sym): Promise<ScreenRow> => {
        const q = qBy.get(sym);
        const [daily, fund, analyst, intraday] = await Promise.all([
          getDailyBars(sym, start, today).then((r) => r.value).catch(() => []),
          getFundamentals(sym).then((r) => r.value).catch(() => null),
          hasFinnhub() ? getAnalyst(sym).then((r) => r.value).catch(() => null) : Promise.resolve(null),
          intradayOk ? getIntradayBars(sym, "5min", today, today, "open").then((r) => r.value).catch(() => []) : Promise.resolve([]),
        ]);
        // complete daily closes only: drop today's bar until the close
        const closes = daily.filter((d) => d.date < today || clock.value.state === "postmarket" || clock.value.state === "closed").map((d) => d.c);
        const { matches, rsi } = findSetups(closes);
        const orb = intraday.length ? orbHit(intraday.filter((b) => b.t + 300_000 <= Date.now())) : null;
        return {
          symbol: sym,
          name: q?.name ?? fund?.name ?? sym,
          price: q?.last ?? null,
          changePct: q?.changePct ?? null,
          volume: q?.volume ?? null,
          marketCap: fund?.marketCap ?? null,
          pe: fund?.peRatio ?? null,
          dividendYield: fund?.dividendYield ?? null,
          sector: fund?.sector ?? (q?.type === "etf" ? "ETF" : null),
          rating: analyst ? ratingOf(analyst) : null,
          rsi,
          setups: orb ? [...matches, orb] : matches,
          asOf: q?.asOf ?? null,
        };
      });
      return { rows, universe: universe.length, marketState: clock.value.state };
    });
  });
}
