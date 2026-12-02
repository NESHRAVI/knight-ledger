import type { NextRequest } from "next/server";
import { getQuotes, PROVIDER } from "@/services/marketData";
import { BadRequest, respond } from "@/services/respond";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => {
    const syms = (req.nextUrl.searchParams.get("symbols") ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (!syms.length || syms.length > 200 || syms.some((s) => !/^[A-Z][A-Z0-9.\-]{0,9}$/.test(s))) throw new BadRequest("Give 1 to 200 ticker symbols.");
    return getQuotes(syms);
  });
}
