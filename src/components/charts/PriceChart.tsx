"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { extent, linear, linePath } from "./scale";

export interface PricePoint {
  t: number;
  v: number;
}

const W = 800;
const H = 260;
const PAD = 12;

/**
 * Robinhood-style line chart. Scrubbing tracks the pointer 1:1 (pointer capture, no easing on the
 * crosshair), reports the scrubbed point to the header, and releases instantly on pointer-up.
 */
export function PriceChart({ points, baseline, color, regular, onScrub, label, height = H }: {
  points: PricePoint[];
  baseline?: number | null;
  color: string;
  /** Regular session bounds; points outside get extended-hours shading. */
  regular?: { start: number; end: number } | null;
  onScrub?: (p: PricePoint | null) => void;
  label: string;
  height?: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const geo = useMemo(() => {
    if (points.length < 2) return null;
    const vals = points.map((p) => p.v);
    if (baseline != null) vals.push(baseline);
    const [lo, hi] = extent(vals);
    const pad = (hi - lo) * 0.08;
    const x = linear(0, points.length - 1, 0, W);
    const y = linear(lo - pad, hi + pad, height - PAD, PAD);
    const xs = points.map((_, i) => x(i));
    const ys = points.map((p) => y(p.v));
    const shade: { x0: number; x1: number }[] = [];
    if (regular) {
      let start: number | null = null;
      points.forEach((p, i) => {
        const ext = p.t < regular.start || p.t >= regular.end;
        if (ext && start === null) start = i;
        if ((!ext || i === points.length - 1) && start !== null) {
          shade.push({ x0: xs[start], x1: xs[ext ? i : i - 1] ?? xs[i] });
          start = null;
        }
      });
    }
    return { xs, ys, path: linePath(xs, ys), baseY: baseline != null ? y(baseline) : null, shade };
  }, [points, baseline, regular, height]);

  const locate = useCallback(
    (clientX: number) => {
      const el = ref.current;
      if (!el || !geo) return;
      const r = el.getBoundingClientRect();
      const frac = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      const i = Math.round(frac * (points.length - 1));
      setHover(i);
      onScrub?.(points[i]);
    },
    [geo, points, onScrub],
  );

  const end = useCallback(() => {
    setHover(null);
    onScrub?.(null);
  }, [onScrub]);

  if (!geo) return <div className="grid place-items-center text-sm text-muted" style={{ height }}>Not enough data for this range</div>;

  const hx = hover !== null ? geo.xs[hover] : null;
  const hy = hover !== null ? geo.ys[hover] : null;
  const hoverTime = hover !== null ? new Date(points[hover].t) : null;

  return (
    <div className="relative select-none">
      <svg ref={ref} viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" role="img" aria-label={label}
        className="block w-full cursor-crosshair touch-pan-y" style={{ height }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); locate(e.clientX); }}
        onPointerMove={(e) => { if (e.pointerType === "mouse" || e.buttons) locate(e.clientX); }}
        onPointerUp={(e) => { if (e.pointerType !== "mouse") end(); }}
        onPointerLeave={end} onPointerCancel={end}>
        {geo.shade.map((s, i) => (
          <rect key={i} x={s.x0} y={0} width={Math.max(0, s.x1 - s.x0)} height={height} fill="#ffffff" opacity={0.04} />
        ))}
        {geo.baseY !== null && (
          <line x1={0} x2={W} y1={geo.baseY} y2={geo.baseY} stroke="#5a5a5a" strokeWidth={1.5} strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />
        )}
        <path d={geo.path} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round"
          style={{ transition: "stroke 200ms var(--ease-out)" }} />
        {hx !== null && hy !== null && (
          <>
            <line x1={hx} x2={hx} y1={0} y2={height} stroke="#6b6b6b" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <circle cx={hx} cy={hy} r={5} fill={color} stroke="#0e0e0e" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
      {hoverTime && hx !== null && (
        <div className="pointer-events-none absolute -top-5 text-[11px] text-muted" style={{ left: `clamp(0px, calc(${(hx / W) * 100}% - 40px), calc(100% - 80px))` }}>
          {hoverTime.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}
        </div>
      )}
    </div>
  );
}
