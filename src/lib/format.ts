const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function money(x: number | null | undefined, digits: 0 | 2 = 2): string {
  if (x == null || !Number.isFinite(x)) return "n/a";
  return (digits === 0 ? usd0 : usd2).format(x);
}

export function signedMoney(x: number | null | undefined, digits: 0 | 2 = 2): string {
  if (x == null || !Number.isFinite(x)) return "n/a";
  return `${x >= 0 ? "+" : "-"}${money(Math.abs(x), digits)}`;
}

export function pct(x: number | null | undefined, digits = 2, signed = false): string {
  if (x == null || !Number.isFinite(x)) return "n/a";
  const s = `${Math.abs(x).toFixed(digits)}%`;
  if (!signed) return x < 0 ? `-${s}` : s;
  return `${x >= 0 ? "+" : "-"}${s}`;
}

/** Probability (0..1) as a percent string. */
export function prob(x: number | null | undefined, digits = 1): string {
  if (x == null || !Number.isFinite(x)) return "n/a";
  return `${(x * 100).toFixed(digits)}%`;
}

export function compact(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return "n/a";
  const a = Math.abs(x);
  if (a >= 1e12) return `${(x / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `${(x / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(x / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(x / 1e3).toFixed(1)}K`;
  return x.toFixed(0);
}

export function num(x: number | null | undefined, digits = 2): string {
  if (x == null || !Number.isFinite(x)) return "n/a";
  return x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function clockET(ms: number): string {
  return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET";
}

export function dateShort(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
}

/** Option expirations arrive as midnight UTC of the expiry date; format them in UTC so the day never shifts. */
export function expiryLabel(sec: number): string {
  return new Date(sec * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function dateLong(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
}

export function tone(x: number | null | undefined): "gain" | "loss" | "flat" {
  if (x == null || !Number.isFinite(x) || x === 0) return "flat";
  return x > 0 ? "gain" : "loss";
}

export const toneText = { gain: "text-gain", loss: "text-loss", flat: "text-muted" } as const;
