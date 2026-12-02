import type { NextRequest } from "next/server";
import { getNews, hasFinnhub } from "@/services/research";
import { respond, symbolParam } from "@/services/respond";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return respond({ source: hasFinnhub() ? "Finnhub / Yahoo Finance" : "Yahoo Finance RSS", mode: "delayed" }, async () =>
    getNews(symbolParam(req.nextUrl.searchParams.get("symbol"))),
  );
}
