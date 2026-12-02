"use client";

/** Sidebar Activity — ECG vitals. Callers: AppShell RailLink. */
export function ActivityIcon({ className = "nav-glyph" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`vitals ${className}`} aria-hidden="true">
      <style>{`
        .vitals { overflow: visible; }
        .vitals .ecg-ghost { opacity: 0; transition: opacity .25s ease; }
        .vitals .ecg-trace { stroke-dasharray: 100 100; stroke-dashoffset: 0; }
        .vitals .ecg-dot { transform-box: fill-box; transform-origin: center; }
        .vitals:hover, :hover > .vitals, .icon-host:hover .vitals { filter: drop-shadow(0 0 2px currentColor); }
        .vitals:hover .ecg-ghost, :hover > .vitals .ecg-ghost, .icon-host:hover .vitals .ecg-ghost { opacity: .25; }
        .vitals:hover .ecg-trace, :hover > .vitals .ecg-trace, .icon-host:hover .vitals .ecg-trace { animation: vt-sweep 1.1s linear infinite; }
        .vitals:hover .ecg-dot, :hover > .vitals .ecg-dot, .icon-host:hover .vitals .ecg-dot { animation: vt-beat 1.1s ease-out infinite; }
        @keyframes vt-sweep { 0% { stroke-dashoffset: 100; opacity: 1; } 75% { stroke-dashoffset: 0; opacity: 1; } 100% { stroke-dashoffset: 0; opacity: 0; } }
        @keyframes vt-beat { 0%, 40% { transform: scale(1); } 48% { transform: scale(1.4); } 56% { transform: scale(.9); } 64%, 100% { transform: scale(1); } }
        @media (prefers-reduced-motion: reduce) { .vitals .ecg-trace, .vitals .ecg-dot { animation: none !important; } }
      `}</style>
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path className="ecg-ghost" d="M2.2 12.5h3.3l1.3-2.2 1.3 2.2h1.2l1.7-7.3 2.3 12.3 1.7-5h2.2" />
        <path className="ecg-trace" pathLength={100} d="M2.2 12.5h3.3l1.3-2.2 1.3 2.2h1.2l1.7-7.3 2.3 12.3 1.7-5h2.2" />
      </g>
      <circle className="ecg-dot" cx="19.9" cy="12.5" r="2.1" fill="currentColor" />
    </svg>
  );
}
