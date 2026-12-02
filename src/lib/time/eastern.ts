/** New York time helpers, ported from day-trader-skill (trader-alerts / trader-timemachine). */

export const OPEN_MIN = 9 * 60 + 30;
export const CLOSE_MIN = 16 * 60;
export const EARLY_MIN = 13 * 60;

/** NYSE 1:00 p.m. early closes, from the trader-timemachine reference. */
export const NYSE_EARLY_CLOSE: Record<string, string> = {
  "2026-11-27": "day after Thanksgiving",
  "2026-12-24": "Christmas Eve",
  "2027-11-26": "day after Thanksgiving",
};

/** NYSE full-day holidays 2026-2027 (nyse.com/markets/hours-calendars). */
export const NYSE_HOLIDAYS = new Set<string>([
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19",
  "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18",
  "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
]);

function nthSundayUtc(year: number, month: number, n: number): number {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (7 - first.getUTCDay()) % 7;
  return Date.UTC(year, month - 1, 1 + offset + 7 * (n - 1));
}

/** Hours from UTC for New York: -4 in daylight time, -5 otherwise (US rule since 2007). */
export function easternOffset(utcMs: number): number {
  const y = new Date(utcMs).getUTCFullYear();
  const start = nthSundayUtc(y, 3, 2) + 7 * 3600_000;
  const end = nthSundayUtc(y, 11, 1) + 6 * 3600_000;
  return utcMs >= start && utcMs < end ? -4 : -5;
}

export interface EasternParts {
  date: string;
  hour: number;
  minute: number;
  weekday: number;
}

export function toEastern(utcMs: number): EasternParts {
  const local = new Date(utcMs + easternOffset(utcMs) * 3600_000);
  return {
    date: local.toISOString().slice(0, 10),
    hour: local.getUTCHours(),
    minute: local.getUTCMinutes(),
    weekday: local.getUTCDay(),
  };
}

export function clock12(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function clock24(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function isTradingDay(isoDate: string): boolean {
  const d = new Date(`${isoDate}T12:00:00Z`).getUTCDay();
  return d !== 0 && d !== 6 && !NYSE_HOLIDAYS.has(isoDate);
}

/** Trading days strictly after `fromIso` up to and including `toIso`. */
export function tradingDaysBetween(fromIso: string, toIso: string): string[] {
  const out: string[] = [];
  const cur = new Date(`${fromIso}T12:00:00Z`);
  const end = new Date(`${toIso}T12:00:00Z`).getTime();
  for (;;) {
    cur.setUTCDate(cur.getUTCDate() + 1);
    if (cur.getTime() > end) break;
    const iso = cur.toISOString().slice(0, 10);
    if (isTradingDay(iso)) out.push(iso);
  }
  return out;
}

export type MarketSession = "pre" | "regular" | "post" | "closed";

export function marketSession(utcMs: number): MarketSession {
  const e = toEastern(utcMs);
  if (!isTradingDay(e.date)) return "closed";
  const mins = e.hour * 60 + e.minute;
  const close = NYSE_EARLY_CLOSE[e.date] ? EARLY_MIN : CLOSE_MIN;
  if (mins >= 4 * 60 && mins < OPEN_MIN) return "pre";
  if (mins >= OPEN_MIN && mins < close) return "regular";
  if (mins >= close && mins < 20 * 60) return "post";
  return "closed";
}
