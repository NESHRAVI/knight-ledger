import { getQuotes, getSpark } from "@/services/marketData";
import { cached, TTL } from "@/services/cache";
import { UNIVERSE } from "@/services/universe";
import { dailySetups, orbSetup } from "@/lib/trader/scanner";
import { marketSession, toEastern } from "@/lib/time/eastern";
import type { ScreenerRow } from "@/types/market";
import { handle } from "../_util";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(async () => {
    const { value, storedAt } = await cached("screener:v1", TTL.screener, async () => {
      const symbols = Object.keys(UNIVERSE);
      const [quotes, daily, intraday] = await Promise.all([
        getQuotes(symbols),
        getSpark(symbols, "3mo", "1d"),
        marketSession(Date.now()) === "regular" ? getSpark(symbols, "1d", "5m") : Promise.resolve({} as Awaited<ReturnType<typeof getSpark>>),
      ]);
      const today = toEastern(Date.now()).date;
      const rows: ScreenerRow[] = quotes.map((q) => {
        const d = daily[q.symbol];
        const closes = d ? d.c.filter((_, i) => toEastern(d.t[i]).date < today || marketSession(Date.now()) === "closed") : [];
        const setups = dailySetups(closes);
        const id = intraday[q.symbol];
        if (id) {
          const orb = orbSetup(id.t.map((t, i) => ({ t, h: id.c[i], l: id.c[i], c: id.c[i] })));
          if (orb) setups.push({ ...orb, why: `${orb.why} Closes only (trader-scanner stage 1).` });
        }
        const rating = q.averageAnalystRating ? parseFloat(q.averageAnalystRating) : NaN;
        return {
          symbol: q.symbol, name: q.name, sector: UNIVERSE[q.symbol] ?? "Other", price: q.price, changePercent: q.changePercent,
          marketCap: q.marketCap ?? null, pe: q.trailingPE ?? null, dividendYield: q.dividendYield ?? null,
          analystRating: Number.isFinite(rating) ? rating : null,
          analystLabel: q.averageAnalystRating?.split(" - ")[1] ?? null, setups,
        };
      });
      return rows;
    });
    return { asOf: storedAt, rows: value };
  });
}
