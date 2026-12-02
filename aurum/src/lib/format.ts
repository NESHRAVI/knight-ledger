export function usd(x: number | null | undefined, opts: { cents?: boolean; sign?: boolean } = {}): string {
  if (x == null || !Number.isFinite(x)) return "—";
  const cents = opts.cents ?? true;
  const s = Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  const sign = x < 0 ? "-" : opts.sign ? "+" : "";
  return `${sign}$${s}`;
}

export function pct(x: number | null | undefined, opts: { sign?: boolean; digits?: number; fraction?: boolean } = {}): string {
  if (x == null || !Number.isFinite(x)) return "—";
  const v = opts.fraction === false ? x : x * 100;
  const d = opts.digits ?? 2;
  const sign = v < 0 ? "-" : opts.sign ? "+" : "";
  return `${sign}${Math.abs(v).toFixed(d)}%`;
}

export function compact(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return "—";
  const a = Math.abs(x);
  const f = (v: number, s: string) => `${x < 0 ? "-" : ""}${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)}${s}`;
  if (a >= 1e12) return f(a / 1e12, "T");
  if (a >= 1e9) return f(a / 1e9, "B");
  if (a >= 1e6) return f(a / 1e6, "M");
  if (a >= 1e3) return f(a / 1e3, "K");
  return x.toFixed(0);
}

export function num(x: number | null | undefined, digits = 2): string {
  if (x == null || !Number.isFinite(x)) return "—";
  return x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function toneClass(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x) || x === 0) return "text-muted";
  return x > 0 ? "text-gain" : "text-loss";
}
