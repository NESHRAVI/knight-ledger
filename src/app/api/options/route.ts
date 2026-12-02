import type { NextRequest } from "next/server";
import { getOptions } from "@/services/marketData";
import { handle, symbolParam } from "../_util";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const date = Number(p.get("date"));
  return handle(() => getOptions(symbolParam(p.get("symbol")), Number.isFinite(date) && date > 0 ? date : undefined));
}
