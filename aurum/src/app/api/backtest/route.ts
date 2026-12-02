import type { NextRequest } from "next/server";
import { getDailyBars, PROVIDER } from "@/services/marketData";
import { BadRequest, now, respond, symbolParam } from "@/services/respond";
import { runExpiryBacktest, type ShapeLeg } from "@/lib/backtest";
import { nyParts } from "@/lib/time";

export const dynamic = "force-dynamic";

interface Body {
  symbol: string;
  legs: ShapeLeg[];
  contracts: number;
  dte: number;
  r: number;
  ivToHv: number;
  targetFrac: number;
  stopFrac: number;
  initialCash: number;
  years?: number;
}

export async function POST(req: NextRequest) {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => {
    const b = (await req.json().catch(() => null)) as Body | null;
    if (!b) throw new BadRequest("Send the shape as JSON.");
    const symbol = symbolParam(b.symbol);
    if (!Array.isArray(b.legs) || !b.legs.length || b.legs.some((l) => !(l.moneyness > 0))) throw new BadRequest("Legs need a strike as a % of spot.");
    if (!(b.dte >= 1 && b.dte <= 400)) throw new BadRequest("Days to expiry must be 1 to 400.");
    const years = Math.min(10, Math.max(1, b.years ?? 3));
    const today = nyParts(Date.now()).date;
    const bars = await getDailyBars(symbol, nyParts(Date.now() - years * 365 * 86_400_000).date, today);
    const result = runExpiryBacktest({
      bars: bars.value,
      legs: b.legs,
      contracts: Math.max(1, Math.round(b.contracts)),
      dte: b.dte,
      r: b.r,
      ivToHv: b.ivToHv > 0 && b.ivToHv < 5 ? b.ivToHv : 1,
      targetFrac: Math.max(0.01, b.targetFrac),
      stopFrac: Math.max(0.01, b.stopFrac),
      initialCash: Math.max(100, b.initialCash),
    });
    return now(result);
  });
}
