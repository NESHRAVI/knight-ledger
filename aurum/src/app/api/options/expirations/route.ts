import type { NextRequest } from "next/server";
import { getExpirations, PROVIDER } from "@/services/marketData";
import { respond, symbolParam } from "@/services/respond";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => getExpirations(symbolParam(req.nextUrl.searchParams.get("symbol"))));
}
