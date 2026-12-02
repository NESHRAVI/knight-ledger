import type { NextRequest } from "next/server";
import { getNewsBriefing } from "@/services/marketData";
import { handle, symbolsParam } from "../../_util";

export const dynamic = "force-dynamic";

/** Pre-trade news briefing for a watchlist (trader-news skill pattern). */
export function GET(req: NextRequest) {
  const symbols = symbolsParam(req.nextUrl.searchParams.get("symbols") ?? "SPY,QQQ", 12);
  const hours = Math.min(72, Math.max(6, Number(req.nextUrl.searchParams.get("hours")) || 36));
  return handle(() => getNewsBriefing(symbols, 6, hours));
}
