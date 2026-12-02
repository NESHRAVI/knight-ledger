import type { NextRequest } from "next/server";
import { getQuotes } from "@/services/marketData";
import { handle, symbolsParam } from "../_util";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  return handle(async () => ({ quotes: await getQuotes(symbolsParam(req.nextUrl.searchParams.get("symbols"))) }));
}
