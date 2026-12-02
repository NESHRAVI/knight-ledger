/**
 * Callers: src/app/activity/ActivityView.tsx EarningsCenter → useApi(`/api/earnings/calendar?month=`).
 * No prior /api/earnings/calendar (glob found only aurum SEC/Finnhub earnings).
 * User verbatim: "allow me to find earnings for all months for every stock"
 */
import type { NextRequest } from "next/server";
import { getEarningsCalendar, ProviderError } from "@/services/marketData";
import { handle } from "../../_util";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const month = req.nextUrl.searchParams.get("month");
  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return handle(async () => {
      throw new ProviderError("month query must be YYYY-MM", 400);
    });
  }
  return handle(() => getEarningsCalendar(month));
}
