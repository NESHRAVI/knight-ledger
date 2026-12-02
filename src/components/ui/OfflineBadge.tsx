/**
 * Callers: AppShell.tsx chrome row (will import OfflineBadge).
 * No prior OfflineBadge component (grep found none).
 * User verbatim: "When I'm offline, show the last saved data with a clear Offline label instead of an error."
 */
export function OfflineBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span
      role="status"
      className="rounded-md border border-warn/40 bg-warn/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warn"
    >
      Offline
    </span>
  );
}
