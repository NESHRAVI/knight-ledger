"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import { clockET, timeAgo } from "@/lib/format";
import { SPRING_SNAP } from "@/motion/tokens";
import { Icon } from "./Icon";

/** Interruptible spring for shared-layout pills (Apple segmented feel). */
export const SPRING = SPRING_SNAP;

type ButtonVariant = "primary" | "secondary" | "ghost" | "loss";

export function Button({ variant = "secondary", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  const styles: Record<ButtonVariant, string> = {
    primary: "bg-[var(--accent)] text-on-gold hover:brightness-110",
    secondary: "bg-surface-2 text-fg hover:bg-line",
    ghost: "text-[var(--accent)] hover:bg-surface-2",
    loss: "bg-loss text-fg hover:brightness-110",
  };
  return (
    <button type="button" {...props}
      className={`press inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${className}`} />
  );
}

export function Card({ className = "", children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={`rounded-2xl border border-line bg-surface ${className}`}>{children}</div>;
}

export function SectionTitle({ children, right, id }: { children: React.ReactNode; right?: React.ReactNode; id?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 id={id} className="text-xl font-semibold tracking-tight">{children}</h2>
      {right}
    </div>
  );
}

/** Sliding-indicator pills (timeframes, expiries). The indicator is a shared-layout spring. */
export function Pills<T extends string>({ options, value, onChange, label, size = "md" }: {
  options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; size?: "sm" | "md";
}) {
  const id = useId();
  const reduce = useReducedMotion();
  return (
    <div role="tablist" aria-label={label} className="scrollbar-none flex gap-1 overflow-x-auto">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} role="tab" type="button" aria-selected={active} onClick={() => onChange(o.value)}
            className={`press relative shrink-0 cursor-pointer rounded-full font-semibold after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] ${size === "sm" ? "px-3 py-1.5 text-xs" : "min-h-9 px-3.5 text-sm"} ${active ? "text-on-gold" : "text-[var(--accent)] hover:bg-surface-2"}`}>
            {active && (
              <motion.span layoutId={`pill-${id}`} transition={reduce ? { duration: 0 } : SPRING}
                className="absolute inset-0 rounded-full bg-[var(--accent)]" />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label, tones }: {
  options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; tones?: Partial<Record<T, string>>;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  return (
    <div role="radiogroup" aria-label={label} className="flex w-full flex-wrap gap-1 rounded-full bg-surface-2 p-1 sm:flex-nowrap">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={active} onClick={() => onChange(o.value)}
            className={`press relative min-h-9 min-w-0 flex-1 cursor-pointer rounded-full px-2 text-sm font-semibold after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] sm:px-3 ${active ? "text-on-gold" : "text-muted hover:text-fg"}`}>
            {active && (
              <motion.span layoutId={`seg-${id}`} transition={reduce ? { duration: 0 } : SPRING}
                className="absolute inset-0 rounded-full" style={{ background: tones?.[o.value] ?? "var(--accent)" }} />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Timestamp + "Delayed" badge carried by every price on screen. */
export function DataStamp({ asOf, source, className = "" }: { asOf?: number; source?: string; className?: string }) {
  if (!asOf) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] text-faint ${className}`}>
      <span className="rounded border border-line-strong px-1 py-px font-medium uppercase tracking-wide text-muted">Delayed</span>
      <time dateTime={new Date(asOf).toISOString()} title={new Date(asOf).toString()}>
        {clockET(asOf)} · {timeAgo(asOf)}{source ? ` · ${source === "cache" ? "cached" : source}` : ""}
      </time>
    </span>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-line py-3">
      <dt className="text-xs text-muted" title={hint}>{label}</dt>
      <dd className="num text-[15px] font-medium">{value}</dd>
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: React.ReactNode; children: React.ReactNode; htmlFor: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-faint">{hint}</p>}
    </div>
  );
}

export const inputClass =
  "num min-h-11 w-full rounded-xl border border-line bg-bg px-3 text-[15px] text-fg placeholder:text-faint outline-none transition-colors focus:border-[var(--accent)]";

/** `step` is accepted for call-site readability but typed values are never rejected for step granularity. */
export function NumberInput({ id, value, onChange, min, max, prefix, suffix, step: _step, ...inputProps }: {
  id: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; prefix?: string; suffix?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "prefix" | "step">) {
  return (
    <div className="relative">
      {prefix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">{prefix}</span>}
      <input id={id} type="number" inputMode="decimal" step="any" min={min} max={max}
        value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))}
        className={`${inputClass} ${prefix ? "pl-7" : ""} ${suffix ? "pr-9" : ""}`} {...inputProps} />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">{suffix}</span>}
    </div>
  );
}

export function Stepper({ value, onChange, min = 1, max = 999, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}
        className="press grid size-11 cursor-pointer place-items-center rounded-full bg-surface-2 disabled:opacity-40"><Icon name="minus" /></button>
      <output className="num w-12 text-center text-2xl font-semibold" aria-live="polite">{value}</output>
      <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}
        className="press grid size-11 cursor-pointer place-items-center rounded-full bg-surface-2 disabled:opacity-40"><Icon name="plus" /></button>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "error"; children: React.ReactNode }) {
  const c = { info: "border-line text-muted", warn: "border-warn/40 text-warn", error: "border-loss/40 text-loss" }[tone];
  return (
    <div role={tone === "error" ? "alert" : "note"} className={`flex items-start gap-2 rounded-xl border bg-surface px-3 py-2.5 text-sm ${c}`}>
      <Icon name="info" size={16} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function ModelLabel({ children }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-info/40 px-2 py-0.5 text-[11px] font-medium text-info">
      <Icon name="flask" size={12} /> {children ?? "Model output"}
    </span>
  );
}

