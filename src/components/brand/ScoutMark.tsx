/**
 * Quiet Scout wordmark — Inter Tight weight, gold type, no plaque chrome.
 * Callers: AppShell, search/page, menu/page.
 */
export function ScoutMark({
  className = "",
  compact = false,
  title = "Scout",
}: {
  className?: string;
  compact?: boolean;
  title?: string;
}) {
  const size = compact ? "text-[13px] tracking-[0.14em]" : "text-[15px] tracking-[0.16em]";
  return (
    <span
      className={`inline-flex items-center font-display font-semibold uppercase text-gold ${size} ${className}`}
      aria-label={title}
      role="img"
    >
      Scout
    </span>
  );
}
