import type { NextRequest } from "next/server";
import { getChart, getChartRaw } from "@/services/marketData";
import { handle, symbolParam } from "../_util";

export const dynamic = "force-dynamic";

/** Inputs for the timemachine engine: 60 days of raw 5-minute bars (the Python's exact request) + 2y daily bars. */
export function GET(req: NextRequest) {
  return handle(async () => {
    const symbol = symbolParam(req.nextUrl.searchParams.get("symbol"));
    const [intraday, daily] = await Promise.all([getChartRaw(symbol, "60d", "5m"), getChart(symbol, "2y", "1d")]);
    return { symbol, intraday: intraday.result, intradayAsOf: intraday.asOf, daily: daily.points, dailyAsOf: daily.asOf, dailySource: daily.source };
  });
}
