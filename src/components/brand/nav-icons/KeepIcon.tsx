"use client";

/**
 * Callers: AppShell.tsx RailLink — direct child of TransitionLink for Keep.
 * No prior Keep SVG; Icon "keep" was a castle outline. User paste: Keep cash-bag SVG with kh-swing hover.
 */
import { useId } from "react";

export function KeepIcon({ className = "nav-glyph" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const mask = `keep-mask-${uid}`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`keep-heft ${className}`} aria-hidden="true">
      <style>{`
        .keep-heft .body { transform-box: fill-box; transform-origin: 50% 14%; }
        .keep-heft:hover .body, :hover > .keep-heft .body, .icon-host:hover .keep-heft .body { animation: kh-swing 1.2s cubic-bezier(.4,0,.3,1) 1 both; }
        @keyframes kh-swing { 0% { transform: none; } 18% { transform: translateY(-1.6px) rotate(9deg); } 40% { transform: translateY(-1.6px) rotate(-7deg); } 60% { transform: translateY(-1.2px) rotate(4deg); } 78% { transform: translateY(-.6px) rotate(-1.5deg); } 100% { transform: none; } }
        @media (prefers-reduced-motion: reduce) { .keep-heft .body { animation: none !important; } }
      `}</style>
      <mask id={mask}>
        <g fill="#fff">
          <path d="M8.2 3.3c.3-.6 1-.8 1.6-.5.7.3 1.4.5 2.2.5s1.5-.2 2.2-.5c.6-.3 1.3-.1 1.6.5l-1.5 3.1H9.7z" />
          <rect x="9.2" y="6.9" width="5.6" height="1.3" rx=".65" />
          <path d="M9.7 8.7C6.2 10.3 3.8 13.4 3.8 16.4c0 2.8 2.1 4.6 4.9 4.6h6.6c2.8 0 4.9-1.8 4.9-4.6 0-3-2.4-6.1-5.9-7.7z" />
        </g>
        <g fill="none" stroke="#000" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 13.3c-.4-.6-1.1-.9-2-.9-1.2 0-2 .6-2 1.5 0 2 4 1.1 4 3.1 0 .9-.9 1.5-2 1.5-.9 0-1.7-.3-2.1-.9M12 11.3v1.1M12 18.5v1.1" />
        </g>
      </mask>
      <rect className="body" width="24" height="24" fill="currentColor" mask={`url(#${mask})`} />
    </svg>
  );
}
