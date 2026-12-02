import type { NextRequest } from "next/server";
import { PROVIDER, searchSymbols } from "@/services/marketData";
import { BadRequest, respond } from "@/services/respond";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => {
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
    if (!q || q.length > 40) throw new BadRequest("Type a ticker or company name.");
    return searchSymbols(q);
  });
}
