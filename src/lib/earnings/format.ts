/**
 * Callers: src/components/activity/UpcomingEarnings.tsx, EarningsBoard.tsx.
 * No prior earnings format helpers. Pure functions over Nasdaq calendar fields.
 * Schema in: fiscalQuarterEnding "Mon/YYYY", time "time-pre-market"|..., eps/surprise numbers.
 * User: "Rework the Earnings tab… No em dashes… Before open / After close… Q3 FY26… Beat/Missed"
 */

export type EarningsResultKind = "beat" | "missed" | "inline" | "upcoming" | "no_estimate";

export function parseMarketCap(raw: string | null | undefined): number {
  if (!raw) return 0;
  const n = Number(String(raw).replace(/[$,]/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

export function reportTimeLabel(time: string | null | undefined): string {
  const t = (time ?? "").toLowerCase();
  if (t.includes("pre-market") || t.includes("premarket") || t === "time-pre-market") return "Before open";
  if (t.includes("after-hours") || t.includes("afterhours") || t === "time-after-hours") return "After close";
  return "Time not announced";
}

/** "Sep/2026" → "Q3 FY26". */
export function fiscalQuarterLabel(fiscalQuarterEnding: string | null | undefined): string {
  if (!fiscalQuarterEnding || !fiscalQuarterEnding.includes("/")) return "Unknown quarter";
  const [mon, yearStr] = fiscalQuarterEnding.split("/");
  const year = Number(yearStr);
  if (!Number.isFinite(year)) return fiscalQuarterEnding;
  const monthMap: Record<string, number> = {
    Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
    Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12,
  };
  const m = monthMap[mon?.slice(0, 3) ?? ""] ?? 0;
  if (!m) return fiscalQuarterEnding;
  const q = Math.ceil(m / 3);
  return `Q${q} FY${String(year).slice(-2)}`;
}

export function reportDateLabel(isoDate: string): string {
  const ms = new Date(`${isoDate}T12:00:00Z`).getTime();
  return new Date(ms).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function todayIsoUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysUntilReport(isoDate: string, today = todayIsoUTC()): number {
  const a = new Date(`${today}T12:00:00Z`).getTime();
  const b = new Date(`${isoDate}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86400_000);
}

export function dayCounterLabel(isoDate: string, today = todayIsoUTC()): string {
  const d = daysUntilReport(isoDate, today);
  if (d < 0) return "Reported";
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  return `In ${d} days`;
}

export function reportsInLabel(isoDate: string, today = todayIsoUTC()): string {
  const d = daysUntilReport(isoDate, today);
  if (d < 0) return "Reported";
  if (d === 0) return "Reports today";
  if (d === 1) return "Reports tomorrow";
  return `Reports in ${d} days`;
}

export function hasReported(epsActual: number | null | undefined): boolean {
  return epsActual != null && Number.isFinite(epsActual);
}

export function resultKind(
  epsActual: number | null | undefined,
  epsEstimate: number | null | undefined,
  surprisePercent: number | null | undefined,
  isoDate: string,
  today = todayIsoUTC(),
): EarningsResultKind {
  if (!hasReported(epsActual)) return "upcoming";
  if (epsEstimate == null && surprisePercent == null) return "no_estimate";
  const sur =
    surprisePercent != null && Number.isFinite(surprisePercent)
      ? surprisePercent
      : epsEstimate != null && epsEstimate !== 0 && epsActual != null
        ? ((epsActual - epsEstimate) / Math.abs(epsEstimate)) * 100
        : null;
  if (sur == null) return "no_estimate";
  if (Math.abs(sur) <= 1) return "inline";
  return sur > 0 ? "beat" : "missed";
}

export function formatEps(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "No estimate";
  const sign = n < 0 ? "-" : "";
  return `${sign}$${Math.abs(n).toFixed(2)}`;
}

export function epsVsEst(actual: number | null, estimate: number | null): string {
  if (actual == null) return estimate != null ? `${formatEps(estimate)} est` : "No estimate";
  if (estimate == null) return formatEps(actual);
  return `${formatEps(actual)} vs ${formatEps(estimate)} est`;
}

export function surpriseLabel(surprisePercent: number | null | undefined): string {
  if (surprisePercent == null || !Number.isFinite(surprisePercent)) return "";
  const sign = surprisePercent > 0 ? "+" : "";
  return `${sign}${surprisePercent.toFixed(1)}%`;
}

export function logoUrl(symbol: string): string {
  return `https://storage.googleapis.com/iexcloud-hl37po/api/logos/${encodeURIComponent(symbol.toUpperCase())}.png`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
