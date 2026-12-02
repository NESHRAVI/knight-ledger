import type { NextRequest } from "next/server";
import { getChart } from "@/services/marketData";
import { handle, oneOf, symbolParam } from "../_util";

export const dynamic = "force-dynamic";

const RANGES = ["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "max"] as const;
const INTERVALS = ["1m", "2m", "5m", "15m", "30m", "60m", "1d", "1wk", "1mo"] as const;

export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  return handle(() => getChart(symbolParam(p.get("symbol")), oneOf(p.get("range"), RANGES, "1d"), oneOf(p.get("interval"), INTERVALS, "5m"), p.get("prepost") === "1"));
}
