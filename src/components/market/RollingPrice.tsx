/**
 * Callers: LiveTicker.tsx (hero price). No prior digit-roll component.
 * User: "big price that rolls digit by digit on every change"; reduced motion disables roll.
 */
"use client";

import { useEffect, useState } from "react";
import { money } from "@/lib/format";

const DIGITS = "0123456789";

function DigitColumn({ char, reduce }: { char: string; reduce: boolean }) {
  if (!/[0-9]/.test(char)) {
    return <span className="inline-block">{char}</span>;
  }
  const idx = DIGITS.indexOf(char);
  return (
    <span className="live-digit relative inline-block h-[1em] w-[0.62em] overflow-hidden align-baseline">
      <span
        className="live-digit-strip absolute left-0 top-0 flex flex-col"
        style={{
          transform: `translateY(${-idx}em)`,
          transition: reduce ? "none" : "transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        {DIGITS.split("").map((d) => (
          <span key={d} className="flex h-[1em] items-center justify-center">
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

export function RollingPrice({
  value,
  flash,
  className = "",
}: {
  value: number | null;
  flash: "up" | "down" | null;
  className?: string;
}) {
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  if (value == null || !Number.isFinite(value)) {
    return <span className={className}>…</span>;
  }

  const text = money(value);
  const flashCls =
    flash === "up" ? "live-flash-up" : flash === "down" ? "live-flash-down" : "";

  return (
    <span
      className={`num inline-flex items-baseline tabular-nums ${flashCls} ${className}`}
      aria-live="polite"
    >
      {text.split("").map((c, i) => (
        <DigitColumn key={i} char={c} reduce={reduce} />
      ))}
    </span>
  );
}
