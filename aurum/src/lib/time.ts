// New York (ET) wall-clock helpers. Ported from trader-alerts / trader-timemachine so
// session math never depends on the machine's own time zone.

function nthSunday(year: number, month: number, n: number): number {
  // month is 1-based; returns the day of month
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const firstSunday = 1 + ((7 - first) % 7);
  return firstSunday + 7 * (n - 1);
}

/** Hours from UTC for New York: -4 in daylight time, -5 otherwise (US rule since 2007). */
export function easternOffset(utcMs: number): -4 | -5 {
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const start = Date.UTC(y, 2, nthSunday(y, 3, 2), 7, 0); // 2:00 EST
  const end = Date.UTC(y, 10, nthSunday(y, 11, 1), 6, 0); // 2:00 EDT
  return utcMs >= start && utcMs < end ? -4 : -5;
}

export interface NyParts {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  minutes: number; // minutes after midnight
  weekday: number; // 0 = Sunday
}

export function nyParts(utcMs: number): NyParts {
  const local = new Date(utcMs + easternOffset(utcMs) * 3600_000);
  const y = local.getUTCFullYear();
  const mo = local.getUTCMonth() + 1;
  const da = local.getUTCDate();
  const h = local.getUTCHours();
  const mi = local.getUTCMinutes();
  return {
    date: `${y}-${String(mo).padStart(2, "0")}-${String(da).padStart(2, "0")}`,
    time: `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`,
    minutes: h * 60 + mi,
    weekday: local.getUTCDay(),
  };
}

/** "2026-10-19T09:30:00" (New York wall clock) -> UTC ms. */
export function nyWallToUtc(wall: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(wall);
  if (!m) return NaN;
  const [, y, mo, d, h, mi, s] = m;
  const naive = Date.UTC(+y!, +mo! - 1, +d!, +h!, +mi!, +(s ?? 0));
  for (const off of [-4, -5] as const) {
    const utc = naive - off * 3600_000;
    if (easternOffset(utc) === off) return utc;
  }
  return naive + 5 * 3600_000;
}

export const OPEN_MIN = 9 * 60 + 30;
export const CLOSE_MIN = 16 * 60;

export function sessionOf(minutes: number): "pre" | "regular" | "post" {
  if (minutes < OPEN_MIN) return "pre";
  if (minutes >= CLOSE_MIN) return "post";
  return "regular";
}

const timeFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});
const dateTimeFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const dateFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** "10:42:13 AM ET" for today, "Oct 23, 4:00 PM ET" otherwise. */
export function stamp(ms: number | null | undefined, now: number = Date.now()): string {
  if (ms == null || !Number.isFinite(ms)) return "time unknown";
  const sameDay = nyParts(ms).date === nyParts(now).date;
  return `${sameDay ? timeFmt.format(ms) : dateTimeFmt.format(ms)} ET`;
}

export function shortDate(ms: number): string {
  return dateFmt.format(ms);
}

/** Calendar days between two YYYY-MM-DD strings (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}

/** Weekdays strictly after `from` up to and including `to` (YYYY-MM-DD). Holidays are not removed. */
export function tradingDaysBetween(from: string, to: string): number {
  let n = 0;
  const end = Date.parse(to + "T00:00:00Z");
  for (let t = Date.parse(from + "T00:00:00Z") + 86_400_000; t <= end; t += 86_400_000) {
    const wd = new Date(t).getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}
