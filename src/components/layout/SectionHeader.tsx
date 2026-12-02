/**
 * Callers: AppShell.tsx (Markets / Intel / Tools labels).
 * No prior shared header. User: every section header uses one shared component and style.
 */
export function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
      {children}
    </p>
  );
}
