import type { NextRequest } from "next/server";
import { getRangeBars, PROVIDER } from "@/services/marketData";
import { BadRequest, respond, symbolParam } from "@/services/respond";
import type { Range } from "@/types/market";

export const dynamic = "force-dynamic";
const RANGES: Range[] = ["1D", "1W", "1M", "3M", "1Y", "ALL"];

export async function GET(req: NextRequest) {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => {
    const symbol = symbolParam(req.nextUrl.searchParams.get("symbol"));
    const range = (req.nextUrl.searchParams.get("range") ?? "1D") as Range;
    if (!RANGES.includes(range)) throw new BadRequest("range must be one of " + RANGES.join(", "));
    return getRangeBars(symbol, range);
  });
}
