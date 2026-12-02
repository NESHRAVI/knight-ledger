import type { NextRequest } from "next/server";
import { getAnalyst } from "@/services/research";
import { respond, symbolParam } from "@/services/respond";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return respond({ source: "Finnhub", mode: "delayed" }, async () => getAnalyst(symbolParam(req.nextUrl.searchParams.get("symbol"))));
}
