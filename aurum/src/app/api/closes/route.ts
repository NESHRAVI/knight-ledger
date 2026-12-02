import type { NextRequest } from "next/server";
import { getDailyBars, PROVIDER } from "@/services/marketData";
import { mapLimit } from "@/services/http";
import { BadRequest, now, respond } from "@/services/respond";
import { nyParts } from "@/lib/time";

export const dynamic = "force-dynamic";

/** Aligned daily closes for several symbols (dates every symbol traded), for the optimizer and the equity curve. */
export async function GET(req: NextRequest) {
  return respond({ source: PROVIDER.name, mode: PROVIDER.mode }, async () => {
    const syms = (req.nextUrl.searchParams.get("symbols") ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
    const days = Math.min(3650, Math.max(30, Number(req.nextUrl.searchParams.get("days") ?? 365)));
    if (!syms.length || syms.length > 30 || syms.some((s) => !/^[A-Z][A-Z0-9.\-]{0,9}$/.test(s))) throw new BadRequest("Give 1 to 30 ticker symbols.");
    const end = nyParts(Date.now()).date;
    const start = nyParts(Date.now() - days * 86_400_000).date;
    const series = await mapLimit(syms, 4, async (s) => (await getDailyBars(s, start, end)).value);
    const sets = series.map((bars) => new Map(bars.map((b) => [b.date, b.c])));
    const dates = [...(sets[0]?.keys() ?? [])].filter((d) => sets.every((m) => m.has(d))).sort();
    return now({ symbols: syms, dates, closes: dates.map((d) => sets.map((m) => m.get(d)!)) });
  });
}
