"use client";

import { extent, linear, linePath } from "./scale";

export function Sparkline({ values, baseline, width = 72, height = 28 }: { values: number[]; baseline?: number | null; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden="true" />;
  const vals = baseline != null ? [...values, baseline] : values;
  const [lo, hi] = extent(vals);
  const x = linear(0, values.length - 1, 1, width - 1);
  const y = linear(lo, hi, height - 2, 2);
  const up = values[values.length - 1] >= (baseline ?? values[0]);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {baseline != null && <line x1={0} x2={width} y1={y(baseline)} y2={y(baseline)} stroke="#4a4a4a" strokeDasharray="1 3" />}
      <path d={linePath(values.map((_, i) => x(i)), values.map(y))} fill="none" stroke={up ? "var(--color-gain)" : "var(--color-loss)"} strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

export const PALETTE = ["#00c805", "#5ac8fa", "#ffb020", "#bf5af2", "#ff375f", "#64d2ff", "#30d158", "#ff9f0a", "#a2845e", "#8e8e93"];

/** Allocation donut. Every slice is also listed with text in the legend (color is not the only cue). */
export function Donut({ slices, size = 180, center }: { slices: { label: string; value: number }[]; size?: number; center?: React.ReactNode }) {
  const total = slices.reduce((a, s) => a + Math.max(0, s.value), 0) || 1;
  const r = size / 2 - 12;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Allocation by position">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1f1f1f" strokeWidth={18} />
          {slices.map((s, i) => {
            const len = (Math.max(0, s.value) / total) * c;
            const el = (
              <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth={18}
                strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-acc} transform={`rotate(-90 ${size / 2} ${size / 2})`}
                style={{ transition: "stroke-dasharray 300ms var(--ease-out), stroke-dashoffset 300ms var(--ease-out)" }} />
            );
            acc += len;
            return el;
          })}
        </svg>
        {center && <div className="absolute inset-0 grid place-items-center text-center">{center}</div>}
      </div>
      <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
        {slices.map((s, i) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="font-medium">{s.label}</span>
            <span className="num ml-auto text-muted">{((Math.max(0, s.value) / total) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Percent buy / hold / sell bar for analyst ratings. */
export function RatingsBar({ buy, hold, sell }: { buy: number; hold: number; sell: number }) {
  const total = buy + hold + sell || 1;
  const rows = [
    { label: "Buy", n: buy, color: "var(--color-gain)" },
    { label: "Hold", n: hold, color: "#8e8e93" },
    { label: "Sell", n: sell, color: "var(--color-loss)" },
  ];
  const buyPct = Math.round((buy / total) * 100);
  return (
    <div className="flex items-center gap-6">
      <div className="grid size-24 shrink-0 place-items-center rounded-full border-4" style={{ borderColor: "var(--color-gain)" }}>
        <div className="text-center"><div className="num text-2xl font-semibold">{buyPct}%</div><div className="text-[11px] text-muted">rate Buy</div></div>
      </div>
      <dl className="flex w-full flex-col gap-2">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[40px_1fr_44px] items-center gap-2 text-sm">
            <dt className="text-muted">{r.label}</dt>
            <dd className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full" style={{ width: `${(r.n / total) * 100}%`, background: r.color, transition: "width 300ms var(--ease-out)" }} />
            </dd>
            <dd className="num text-right text-muted">{Math.round((r.n / total) * 100)}%</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
