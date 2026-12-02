import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-4 py-16">
      <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-gold">Off the map</p>
      <h1 className="font-display text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-muted">That route isn’t in the keep. Head home or open the crucible.</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className="press inline-flex min-h-11 items-center rounded-full bg-gold px-5 text-sm font-semibold text-on-gold">
          Keep
        </Link>
        <Link href="/simulator" className="press inline-flex min-h-11 items-center rounded-full border border-gold/40 px-5 text-sm font-semibold text-gold">
          Crucible
        </Link>
      </div>
    </div>
  );
}
