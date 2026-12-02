/**
 * Callers: EarningsBoard row Result column.
 * User: Beat (green), Missed (red), In line (gray ±1%), or Reports in N days / No estimate. Never n/a.
 */
import {
  epsVsEst,
  formatEps,
  reportsInLabel,
  resultKind,
  surpriseLabel,
  type EarningsResultKind,
} from "@/lib/earnings/format";
import type { EarningsCalendarRow } from "@/types/market";

const STYLES: Record<Exclude<EarningsResultKind, "upcoming" | "no_estimate">, string> = {
  beat: "bg-gain/15 text-gain",
  missed: "bg-loss/15 text-loss",
  inline: "bg-surface-2 text-muted",
};

const LABELS = { beat: "Beat", missed: "Missed", inline: "In line" } as const;

export function ResultBadge({ row }: { row: EarningsCalendarRow }) {
  const kind = resultKind(row.epsActual, row.epsEstimate, row.surprisePercent, row.date);

  if (kind === "upcoming") {
    return <span className="text-sm text-muted">{reportsInLabel(row.date)}</span>;
  }
  if (kind === "no_estimate") {
    return (
      <div className="flex flex-col gap-0.5">
        <span className="text-sm text-muted">No estimate</span>
        {row.epsActual != null ? <span className="num text-xs text-faint">{formatEps(row.epsActual)}</span> : null}
      </div>
    );
  }

  const sur = surpriseLabel(row.surprisePercent);
  return (
    <div className="flex flex-col gap-0.5">
      <span className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${STYLES[kind]}`}>
        {LABELS[kind]}
        {sur ? ` ${sur}` : ""}
      </span>
      <span className="num text-xs text-muted">{epsVsEst(row.epsActual, row.epsEstimate)}</span>
    </div>
  );
}
