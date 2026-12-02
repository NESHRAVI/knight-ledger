import type { NextRequest } from "next/server";
import { getEarnings } from "@/services/research";
import { respond, symbolParam } from "@/services/respond";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return respond({ source: "SEC EDGAR / Finnhub", mode: "delayed" }, async () => getEarnings(symbolParam(req.nextUrl.searchParams.get("symbol"))));
}
