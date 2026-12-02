"use client";

import { Icon } from "@/components/ui/Icon";

/** Swipe-to-submit styled confirm (a button in v1, not a swipe). Paper only: nothing is sent to a broker. */
export function ConfirmBar({ label, onConfirm, tone = "gain" }: { label: string; onConfirm: () => void; tone?: "gain" | "loss" }) {
  return (
    <button type="button" onClick={onConfirm}
      className={`press group relative flex min-h-14 w-full cursor-pointer items-center justify-center overflow-hidden rounded-full font-semibold ${tone === "gain" ? "bg-gain text-on-gold" : "bg-loss text-fg"}`}>
      <span className="absolute left-1.5 grid size-11 place-items-center rounded-full bg-black/20 transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-1 group-active:translate-x-2">
        <Icon name="chevron-right" size={22} strokeWidth={2.4} />
      </span>
      {label}
    </button>
  );
}
