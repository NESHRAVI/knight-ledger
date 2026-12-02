import type { NextRequest } from "next/server";
import { getNews } from "@/services/marketData";
import { handle, symbolParam } from "../_util";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const s = req.nextUrl.searchParams.get("symbol");
  return handle(() => getNews(s ? symbolParam(s) : "SPY", 12));
}
