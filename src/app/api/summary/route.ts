import type { NextRequest } from "next/server";
import { getSummary } from "@/services/marketData";
import { handle, symbolParam } from "../_util";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  return handle(() => getSummary(symbolParam(req.nextUrl.searchParams.get("symbol"))));
}
