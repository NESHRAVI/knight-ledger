import type { NextRequest } from "next/server";
import { getSpark } from "@/services/marketData";
import { handle, oneOf, symbolsParam } from "../_util";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  return handle(async () => ({
    asOf: Date.now(),
    series: await getSpark(symbolsParam(p.get("symbols")), oneOf(p.get("range"), ["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y"] as const, "1d"), oneOf(p.get("interval"), ["5m", "15m", "1h", "1d"] as const, "5m")),
  }));
}
