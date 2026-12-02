"use client";

import { useEffect, useId, useRef, useState } from "react";
import { compact, money, num } from "@/lib/format";
import { extent, linear, linePath, niceTicks } from "./scale";

const M = { l: 56, r: 14, t: 14, b: 28 };

/** Charts draw in real pixels (ResizeObserver), so 11px labels stay 11px at 375px and at 1440px. */
function useFrame(height = 240) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(260, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, W, H: height, iw: W - M.l - M.r, ih: height - M.t - M.b };
}

function Axes({ yTicks, y, xTicks, x, yFmt, xFmt, W, H }: {
  yTicks: number[]; y: (v: number) => number; xTicks: number[]; x: (v: number) => number; yFmt: (v: number) => string; xFmt: (v: number) => string; W: number; H: number;
}) {
  return (
    <g fontSize={11} fill="#8a8a8a">
      {yTicks.map((t) => (
        <g key={`y${t}`}>
          <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke="#222" />
          <text x={M.l - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" className="num">{yFmt(t)}</text>
        </g>
      ))}
      {xTicks.map((t) => (
        <text key={`x${t}`} x={x(t)} y={H - 8} textAnchor="middle" className="num">{xFmt(t)}</text>
      ))}
    </g>
  );
}

/** Payoff at expiry (solid) and today's model P&L (dashed), with breakevens and the current price. */
export function PayoffChart({ curve, today, spot, breakevens, strikes }: {
  curve: { s: number; pnl: number }[]; today: { s: number; pnl: number }[]; spot: number; breakevens: number[]; strikes: number[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const { ref, W, H, iw, ih } = useFrame();
  const clip = useId().replace(/:/g, "");
  if (curve.length < 2) return <div ref={ref} />;
  const [xlo, xhi] = extent(curve.map((p) => p.s));
  const [ylo, yhi] = extent([...curve.map((p) => p.pnl), ...today.map((p) => p.pnl), 0]);
  const pad = (yhi - ylo) * 0.08;
  const x = linear(xlo, xhi, M.l, W - M.r);
  const y = linear(ylo - pad, yhi + pad, M.t + ih, M.t);
  const zero = y(0);
  const path = linePath(curve.map((p) => x(p.s)), curve.map((p) => y(p.pnl)));
  const area = `${path}L${x(xhi)},${zero}L${x(xlo)},${zero}Z`;
  const h = hover !== null ? curve[hover] : null;
  return (
    <figure ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-pan-y" role="img" aria-label="Profit and loss at expiry by underlying price"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const sx = ((e.clientX - r.left) / r.width) * W;
          const frac = Math.min(1, Math.max(0, (sx - M.l) / iw));
          setHover(Math.round(frac * (curve.length - 1)));
        }}
        onPointerLeave={() => setHover(null)}>
        <defs>
          <clipPath id={`${clip}-up`}><rect x={0} y={0} width={W} height={zero} /></clipPath>
          <clipPath id={`${clip}-dn`}><rect x={0} y={zero} width={W} height={H} /></clipPath>
        </defs>
        <Axes W={W} H={H} yTicks={niceTicks(ylo - pad, yhi + pad, 5)} y={y} xTicks={niceTicks(xlo, xhi, Math.max(3, Math.floor(W / 110)))} x={x} yFmt={(v) => compact(v)} xFmt={(v) => num(v, 0)} />
        <path d={area} fill="var(--color-gain)" opacity={0.15} clipPath={`url(#${clip}-up)`} />
        <path d={area} fill="var(--color-loss)" opacity={0.15} clipPath={`url(#${clip}-dn)`} />
        <line x1={M.l} x2={W - M.r} y1={zero} y2={zero} stroke="#555" />
        {strikes.map((k) => <line key={k} x1={x(k)} x2={x(k)} y1={M.t} y2={M.t + ih} stroke="#3a3a3a" strokeDasharray="3 4" />)}
        <path d={linePath(today.map((p) => x(p.s)), today.map((p) => y(p.pnl)))} fill="none" stroke="#5ac8fa" strokeWidth={1.5} strokeDasharray="5 4" />
        <path d={path} fill="none" stroke="#fff" strokeWidth={2} />
        {breakevens.map((b) => <circle key={b} cx={x(b)} cy={zero} r={4} fill="#ffb020" />)}
        <line x1={x(spot)} x2={x(spot)} y1={M.t} y2={M.t + ih} stroke="#fff" strokeOpacity={0.5} />
        <text x={x(spot) + 4} y={M.t + 10} fontSize={11} fill="#ccc">now</text>
        {h && (
          <g>
            <line x1={x(h.s)} x2={x(h.s)} y1={M.t} y2={M.t + ih} stroke="#777" />
            <circle cx={x(h.s)} cy={y(h.pnl)} r={4} fill={h.pnl >= 0 ? "var(--color-gain)" : "var(--color-loss)"} />
          </g>
        )}
      </svg>
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
        <span><span className="mr-1 inline-block h-0.5 w-4 bg-white align-middle" />At expiry</span>
        <span><span className="mr-1 inline-block h-0.5 w-4 border-t border-dashed border-info align-middle" />Today (Black-Scholes)</span>
        <span><span className="mr-1 inline-block size-2 rounded-full bg-warn align-middle" />Breakeven</span>
        {h && <span className="num ml-auto text-fg">At {money(h.s)}: {money(h.pnl)}</span>}
      </figcaption>
    </figure>
  );
}

/** Profit distribution of the replays at expiry. Bars left of $0 are losses. */
export function HistogramChart({ lo, hi, bins, markers }: { lo: number; hi: number; bins: number[]; markers: { label: string; value: number }[] }) {
  const { ref, W, H, ih } = useFrame();
  const n = bins.length;
  const w = (hi - lo) / n;
  const x = linear(lo, hi, M.l, W - M.r);
  const maxBin = Math.max(1, ...bins);
  const y = linear(0, maxBin, M.t + ih, M.t);
  const total = bins.reduce((a, b) => a + b, 0) || 1;
  return (
    <div ref={ref}>
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Distribution of simulated profit and loss at expiry">
      <Axes W={W} H={H} yTicks={niceTicks(0, maxBin, 4)} y={y} xTicks={niceTicks(lo, hi, Math.max(3, Math.floor(W / 110)))} x={x} yFmt={(v) => `${((v / total) * 100).toFixed(0)}%`} xFmt={(v) => compact(v)} />
      {bins.map((b, i) => {
        const x0 = lo + i * w;
        const mid = x0 + w / 2;
        return <rect key={i} x={x(x0) + 1} y={y(b)} width={Math.max(0, x(x0 + w) - x(x0) - 2)} height={M.t + ih - y(b)} rx={2}
          fill={mid >= 0 ? "var(--color-gain)" : "var(--color-loss)"} opacity={0.85} />;
      })}
      {lo < 0 && hi > 0 && <line x1={x(0)} x2={x(0)} y1={M.t} y2={M.t + ih} stroke="#fff" strokeOpacity={0.6} />}
      {markers.filter((m) => m.value >= lo && m.value <= hi).map((m, i) => (
        <g key={m.label}>
          <line x1={x(m.value)} x2={x(m.value)} y1={M.t} y2={M.t + ih} stroke="#ffb020" strokeDasharray="3 3" />
          <text x={x(m.value) + 3} y={M.t + 10 + i * 12} fontSize={10} fill="#ffb020">{m.label}</text>
        </g>
      ))}
    </svg>
    </div>
  );
}

/** Simulated price cone: 5-95, 10-90 and 25-75 percentile bands of the replays, per session close. */
export function ConeChart({ spot, cone, paths, levels }: {
  spot: number; cone: { date: string; q: number[] }[]; paths: number[][]; levels: { label: string; value: number; color: string }[];
}) {
  const { ref, W, H, ih } = useFrame();
  const n = cone.length + 1;
  const all = [spot, ...cone.flatMap((c) => [c.q[0], c.q[6]]), ...levels.map((l) => l.value)];
  const [lo, hi] = extent(all);
  const x = linear(0, n - 1, M.l, W - M.r);
  const y = linear(lo, hi, M.t + ih, M.t);
  const band = (a: number, b: number) => {
    const top = [spot, ...cone.map((c) => c.q[b])];
    const bot = [spot, ...cone.map((c) => c.q[a])];
    return `${linePath(top.map((_, i) => x(i)), top.map(y))}${bot.map((v, i) => `L${x(bot.length - 1 - i)},${y(bot[bot.length - 1 - i])}`).join("")}Z`;
  };
  const median = [spot, ...cone.map((c) => c.q[3])];
  const step = Math.max(1, Math.ceil(cone.length / Math.max(3, Math.floor(W / 110))));
  return (
    <figure ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Simulated price cone with percentile bands">
        <Axes W={W} H={H} yTicks={niceTicks(lo, hi, 5)} y={y} xTicks={cone.map((_, i) => i + 1).filter((i) => i % step === 0 || i === cone.length)} x={x}
          yFmt={(v) => num(v, 0)} xFmt={(i) => cone[i - 1]?.date.slice(5) ?? ""} />
        {paths.slice(0, 30).map((p, i) => (
          <path key={i} d={linePath(p.map((_, j) => x(j)), p.map(y))} fill="none" stroke="#fff" strokeOpacity={0.06} />
        ))}
        <path d={band(0, 6)} fill="var(--accent)" opacity={0.1} />
        <path d={band(1, 5)} fill="var(--accent)" opacity={0.14} />
        <path d={band(2, 4)} fill="var(--accent)" opacity={0.2} />
        <path d={linePath(median.map((_, i) => x(i)), median.map(y))} fill="none" stroke="var(--accent)" strokeWidth={2} />
        {levels.map((l) => (
          <g key={l.label}>
            <line x1={M.l} x2={W - M.r} y1={y(l.value)} y2={y(l.value)} stroke={l.color} strokeDasharray="4 4" />
            <text x={W - M.r - 4} y={y(l.value) - 4} textAnchor="end" fontSize={10} fill={l.color}>{l.label} {num(l.value)}</text>
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 text-[11px] text-muted">Bands: 25 to 75th, 10 to 90th and 5 to 95th percentile of the replays at each session close. Faint lines: individual replays.</figcaption>
    </figure>
  );
}

/** Greeks as signed horizontal bars, each scaled to its own magnitude (units differ), values printed. */
export function GreekBars({ greeks }: { greeks: { name: string; value: number; max: number; unit: string; explain: string }[] }) {
  return (
    <dl className="flex flex-col gap-3">
      {greeks.map((g) => {
        const width = g.max > 0 ? Math.min(50, (Math.abs(g.value) / g.max) * 50) : 0;
        return (
          <div key={g.name} className="grid grid-cols-[64px_1fr_96px] items-center gap-3 text-sm">
            <dt className="font-medium" title={g.explain}>{g.name}</dt>
            <dd className="relative h-2.5 rounded-full bg-surface-2">
              <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
              <span className="absolute inset-y-0 rounded-full" style={{
                left: g.value >= 0 ? "50%" : `${50 - width}%`, width: `${width}%`,
                background: g.value >= 0 ? "var(--color-gain)" : "var(--color-loss)", transition: "all 250ms var(--ease-out)",
              }} />
            </dd>
            <dd className="num text-right">{g.value >= 0 ? "+" : ""}{num(g.value, Math.abs(g.value) < 10 ? 3 : 1)}<span className="ml-1 text-[11px] text-muted">{g.unit}</span></dd>
          </div>
        );
      })}
    </dl>
  );
}

export function FrontierChart({ frontier, assets, marks }: {
  frontier: { vol: number; ret: number }[];
  assets: { label: string; vol: number; ret: number }[];
  marks: { label: string; vol: number; ret: number; color: string }[];
}) {
  const { ref, W, H, ih } = useFrame(280);
  const [xlo, xhi] = extent([0, ...frontier.map((p) => p.vol), ...assets.map((a) => a.vol)]);
  const [ylo, yhi] = extent([...frontier.map((p) => p.ret), ...assets.map((a) => a.ret), 0]);
  const x = linear(xlo, xhi * 1.05, M.l, W - M.r);
  const y = linear(ylo - 0.02, yhi + 0.02, M.t + ih, M.t);
  const pctf = (v: number) => `${(v * 100).toFixed(0)}%`;
  return (
    <figure ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Efficient frontier: annualized return against volatility">
        <Axes W={W} H={H} yTicks={niceTicks(ylo - 0.02, yhi + 0.02, 5)} y={y} xTicks={niceTicks(xlo, xhi * 1.05, Math.max(3, Math.floor(W / 110)))} x={x} yFmt={pctf} xFmt={pctf} />
        <path d={linePath(frontier.map((p) => x(p.vol)), frontier.map((p) => y(p.ret)))} fill="none" stroke="var(--accent)" strokeWidth={2} />
        {assets.map((a) => (
          <g key={a.label}>
            <circle cx={x(a.vol)} cy={y(a.ret)} r={3.5} fill="#8e8e93" />
            <text x={x(a.vol) + 6} y={y(a.ret) + 4} fontSize={10} fill="#aaa">{a.label}</text>
          </g>
        ))}
        {marks.map((m) => (
          <g key={m.label}>
            <rect x={x(m.vol) - 5} y={y(m.ret) - 5} width={10} height={10} rx={2} fill={m.color} transform={`rotate(45 ${x(m.vol)} ${y(m.ret)})`} />
            <text x={x(m.vol) + 9} y={y(m.ret) - 8} fontSize={11} fill={m.color} fontWeight={600}>{m.label}</text>
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 text-[11px] text-muted">x: annualized volatility · y: annualized return (historical sample means, not forecasts)</figcaption>
    </figure>
  );
}

export function EquityLine({ points, initial }: { points: { date: string; value: number }[]; initial: number }) {
  const { ref, W, H, ih } = useFrame(220);
  if (points.length < 2) return <div ref={ref} />;
  const [lo, hi] = extent([...points.map((p) => p.value), initial]);
  const x = linear(0, points.length - 1, M.l, W - M.r);
  const y = linear(lo, hi, M.t + ih, M.t);
  const last = points[points.length - 1].value;
  const step = Math.max(1, Math.ceil(points.length / Math.max(3, Math.floor(W / 110))));
  return (
    <div ref={ref}>
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Backtest equity curve">
      <Axes W={W} H={H} yTicks={niceTicks(lo, hi, 5)} y={y} xTicks={points.map((_, i) => i).filter((i) => i % step === 0)} x={x} yFmt={(v) => compact(v)} xFmt={(i) => points[i]?.date.slice(2, 7) ?? ""} />
      <line x1={M.l} x2={W - M.r} y1={y(initial)} y2={y(initial)} stroke="#555" strokeDasharray="3 4" />
      <path d={linePath(points.map((_, i) => x(i)), points.map((p) => y(p.value)))} fill="none" stroke={last >= initial ? "var(--color-gain)" : "var(--color-loss)"} strokeWidth={2} />
    </svg>
    </div>
  );
}
