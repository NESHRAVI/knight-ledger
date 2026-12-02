"use client";

/**
 * Callers: menu/page.tsx Scout list; page.tsx home card. Replaces Icon filter.
 * User: Scout list funnel SVG for Kit & orders / home.
 */
import { useId } from "react";

export function ScoutListIcon({ className = "nav-glyph" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const mask = `scoutlist-mask-${uid}`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`sift ${className}`} aria-hidden="true">
      <style>{`
        .sift { overflow: visible; }
        .sift .grain, .sift .drip { opacity: 0; }
        .sift:hover .grain, :hover > .sift .grain, .icon-host:hover .sift .grain { animation: sf-fall 1.05s cubic-bezier(.55,0,.8,.4) infinite; }
        .sift:hover .drip, :hover > .sift .drip, .icon-host:hover .sift .drip { animation: sf-drip 1.05s ease-in .5s infinite; }
        @keyframes sf-fall { 0% { opacity: 0; transform: translateY(-3px); } 20% { opacity: 1; } 60% { opacity: 1; transform: translateY(3.6px); } 70%, 100% { opacity: 0; transform: translateY(4.4px); } }
        @keyframes sf-drip { 0%, 30% { opacity: 0; transform: translateY(-1px); } 45% { opacity: 1; } 100% { opacity: 0; transform: translateY(3px); } }
        @media (prefers-reduced-motion: reduce) { .sift .grain, .sift .drip { animation: none !important; } }
      `}</style>
      <mask id={mask}>
        <g fill="#fff">
          <path d="M3.6 4.4h16.8c.9 0 1.3 1 .8 1.7l-6.6 7.7v5.4c0 .4-.2.8-.6 1l-2.8 1.6c-.6.3-1.2-.1-1.2-.7v-7.3L2.8 6.1c-.5-.7-.1-1.7.8-1.7z" />
        </g>
        <g fill="none" stroke="#000" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.6 7.6h10.8" />
        </g>
      </mask>
      <rect className="body" width="24" height="24" fill="currentColor" mask={`url(#${mask})`} />
      <g fill="currentColor">
        <circle className="grain" cx="8.5" cy="0" r="1.1" style={{ animationDelay: "0s" }} />
        <circle className="grain" cx="12" cy="0" r="1.1" style={{ animationDelay: ".35s" }} />
        <circle className="grain" cx="15.5" cy="0" r="1.1" style={{ animationDelay: ".7s" }} />
        <circle className="drip" cx="12" cy="22.6" r="1" />
      </g>
    </svg>
  );
}
