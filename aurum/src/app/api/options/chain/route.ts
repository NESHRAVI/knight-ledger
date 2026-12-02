import type { NextRequest } from "next/server";
import { getChain, PROVIDER } from "@/services/marketData";
import { BadRequest, respond, symbolParam } from "@/services/respond";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => {
    const symbol = symbolParam(req.nextUrl.searchParams.get("symbol"));
    const exp = req.nextUrl.searchParams.get("expiration") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exp)) throw new BadRequest("expiration must look like 2026-11-20");
    return getChain(symbol, exp);
  });
}
