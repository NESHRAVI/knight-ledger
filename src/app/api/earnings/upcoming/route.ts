/**
 * Callers: src/components/activity/UpcomingEarnings.tsx useApi(`/api/earnings/upcoming?...`).
 * No prior /api/earnings/upcoming. getUpcomingEarnings in marketData.ts.
 * User: "NEW UPCOMING TAB… 10 largest… toggle My watchlist… next 30 days"
 */
import type { NextRequest } from "next/server";
import { getUpcomingEarnings, ProviderError } from "@/services/marketData";
import { handle, symbolsParam } from "../../_util";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const modeRaw = req.nextUrl.searchParams.get("mode") ?? "mega";
  const mode = modeRaw === "watchlist" ? "watchlist" : modeRaw === "mega" ? "mega" : null;
  if (!mode) {
    return handle(async () => {
      throw new ProviderError("mode must be mega or watchlist", 400);
    });
  }
  const syms = req.nextUrl.searchParams.get("symbols");
  const watchlist = mode === "watchlist" && syms ? symbolsParam(syms, 40) : [];
  return handle(() => getUpcomingEarnings(mode, watchlist));
}
