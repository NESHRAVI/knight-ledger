import { getClock, hasMarketKey, PROVIDER } from "@/services/marketData";
import { hasFinnhub, hasSec } from "@/services/research";
import { now, respond } from "@/services/respond";
import type { MarketClock } from "@/types/market";

export const dynamic = "force-dynamic";

export async function GET() {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => {
    let clock: MarketClock | null = null;
    let clockError: string | null = null;
    if (hasMarketKey()) {
      try {
        clock = (await getClock()).value;
      } catch (e) {
        clockError = (e as Error).message;
      }
    }
    return now({
      keys: { tradier: hasMarketKey(), sec: hasSec(), finnhub: hasFinnhub() },
      provider: PROVIDER,
      clock,
      clockError,
      serverTime: Date.now(),
    });
  });
}
