import type { NextRequest } from "next/server";
import { getClock, getDailyBars, getIntradayBars, getQuotes, PROVIDER } from "@/services/marketData";
import { BadRequest, now, respond, symbolParam } from "@/services/respond";
import { runOptionPlan } from "@/lib/timemachine/engine";
import { historicalVol } from "@/lib/options/blackScholes";
import type { Leg } from "@/lib/options/strategy";
import { nyParts, tradingDaysBetween } from "@/lib/time";

export const dynamic = "force-dynamic";

interface Body {
  symbol: string;
  legs: Leg[];
  contracts: number;
  expiration: string;
  r: number;
  targetPnl: number;
  stopPnl: number;
  seed?: number;
  replays?: number;
  primaryLeg?: number;
}

function validLeg(l: Leg): boolean {
  return (l.type === "call" || l.type === "put") && (l.dir === 1 || l.dir === -1) && l.strike > 0 && l.premium >= 0 && l.iv > 0 && l.iv < 5;
}

export async function POST(req: NextRequest) {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => {
    const b = (await req.json().catch(() => null)) as Body | null;
    if (!b) throw new BadRequest("Send the position as JSON.");
    const symbol = symbolParam(b.symbol);
    if (!Array.isArray(b.legs) || b.legs.length < 1 || b.legs.length > 2 || !b.legs.every(validLeg)) throw new BadRequest("One or two valid legs are needed.");
    if (!(b.contracts >= 1 && b.contracts <= 1000)) throw new BadRequest("Contracts must be 1 to 1,000.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.expiration)) throw new BadRequest("Pick an expiration.");
    if (!(b.targetPnl > 0) || !(b.stopPnl < 0)) throw new BadRequest("The target must be a gain and the stop a loss.");
    const replays = Math.min(50_000, Math.max(1000, Math.round(b.replays ?? 10_000)));
    const seed = Number.isInteger(b.seed) ? (b.seed as number) : 19;

    const today = nyParts(Date.now()).date;
    if (b.expiration < today) throw new BadRequest("That expiration has passed.");
    const startDay = nyParts(Date.now() - 60 * 86_400_000).date;
    const [quotes, clock, bars, daily] = await Promise.all([
      getQuotes([symbol]),
      getClock(),
      getIntradayBars(symbol, "5min", startDay, today, "open"),
      getDailyBars(symbol, nyParts(Date.now() - 80 * 86_400_000).date, today),
    ]);
    const S0 = quotes.value[0]?.last;
    if (!S0) throw new BadRequest(`No last price for ${symbol}.`);
    const marketOpen = clock.value.state === "open";
    const sessionsToExpiry = tradingDaysBetween(today, b.expiration);
    const result = runOptionPlan({
      bars: bars.value,
      asOf: Date.now(),
      today,
      marketOpen,
      S0,
      position: { legs: b.legs, contracts: b.contracts },
      r: b.r,
      sessionsToExpiry,
      targetPnl: b.targetPnl,
      stopPnl: b.stopPnl,
      replays,
      seed,
      primaryLeg: b.primaryLeg ?? 0,
    });
    const hv30 = historicalVol(daily.value.map((d) => d.c), 30);
    return now({ ...result, S0, quoteAsOf: quotes.value[0]?.asOf ?? null, marketState: clock.value.state, sessionsToExpiry, hv30 });
  });
}
