"use client";

/** Sidebar Armory — crossed scimitars. Callers: AppShell RailLink. */
export function ArmoryIcon({ className = "nav-glyph" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`sword-clash ${className}`} aria-hidden="true">
      <style>{`
        .sword-clash { overflow: visible; }
        .sword-clash .sword { transform-box: fill-box; transform-origin: 50% 86%; }
        .sword-clash .spark { opacity: 0; transform-box: fill-box; transform-origin: center; }
        .sword-clash:hover .sword-a, :hover > .sword-clash .sword-a, .icon-host:hover .sword-clash .sword-a { animation: sc-a .9s cubic-bezier(.5,0,.3,1) infinite; }
        .sword-clash:hover .spark, :hover > .sword-clash .spark, .icon-host:hover .sword-clash .spark { animation: sc-spark .9s ease-out infinite; }
        @keyframes sc-a { 0%, 100% { transform: rotate(0); } 40% { transform: rotate(16deg); } 58% { transform: rotate(-4deg); } 70% { transform: rotate(0); } }
        @keyframes sc-spark { 0%, 54% { opacity: 0; transform: scale(.3); } 60% { opacity: 1; transform: scale(1.25) rotate(20deg); } 80%, 100% { opacity: 0; transform: scale(.6) rotate(45deg); } }
        @media (prefers-reduced-motion: reduce) { .sword-clash .sword, .sword-clash .spark { animation: none !important; } }
      `}</style>
      <g fill="currentColor">
        <g transform="translate(0 1.4) rotate(42 12 9)">
          <g className="sword sword-a">
            <path d="M13.1 14.5C13.5 9 12.7 3.4 9.5-1.6c.8 5 1.2 10.6 1.4 16.1z" />
            <rect x="8.6" y="14.4" width="5.6" height="1.6" rx=".8" />
            <circle cx="8.6" cy="16.4" r="1" />
            <path d="M13 16.3h-2l-.3 3c-.1 1-.6 1.9-1.4 2.5 1 .4 2.1.1 2.8-.6.6-.6.9-1.5.9-2.4z" />
          </g>
        </g>
        <g transform="translate(24 1.4) scale(-1 1) rotate(42 12 9)">
          <g className="sword sword-a">
            <path d="M13.1 14.5C13.5 9 12.7 3.4 9.5-1.6c.8 5 1.2 10.6 1.4 16.1z" />
            <rect x="8.6" y="14.4" width="5.6" height="1.6" rx=".8" />
            <circle cx="8.6" cy="16.4" r="1" />
            <path d="M13 16.3h-2l-.3 3c-.1 1-.6 1.9-1.4 2.5 1 .4 2.1.1 2.8-.6.6-.6.9-1.5.9-2.4z" />
          </g>
        </g>
        <path className="spark" d="M12 5.4l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" />
      </g>
    </svg>
  );
}
