"use client";

/**
 * Callers: AppShell.tsx RailLink — Duck nav glyph (direct child).
 * Replaces DuckMark PNG in sidebar only. User paste: duck-flap sunglasses SVG.
 */
import { useId } from "react";

export function DuckIcon({ className = "nav-glyph" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const mask = `duck-mask-${uid}`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`duck-flap ${className}`} aria-hidden="true">
      <style>{`
        .duck-flap .duck-wing { transform-box: fill-box; transform-origin: 95% 20%; }
        .duck-flap .duck-beak { transform-box: fill-box; transform-origin: 0% 60%; transition: transform .2s ease; }
        .duck-flap .duck-smile { opacity: 0; transition: opacity .2s ease; }
        .duck-flap:hover .duck-wing, :hover > .duck-flap .duck-wing, .icon-host:hover .duck-flap .duck-wing { animation: df-flap .55s cubic-bezier(.3,.7,.4,1) 1; }
        .duck-flap:hover .duck-beak, :hover > .duck-flap .duck-beak, .icon-host:hover .duck-flap .duck-beak { transform: rotate(-8deg); }
        .duck-flap:hover .duck-smile, :hover > .duck-flap .duck-smile, .icon-host:hover .duck-flap .duck-smile { opacity: 1; }
        @keyframes df-flap { 0%, 100% { transform: none; } 25% { transform: rotate(-30deg); } 50% { transform: rotate(4deg); } 72% { transform: rotate(-20deg); } }
        @media (prefers-reduced-motion: reduce) { .duck-flap .duck-wing { animation: none !important; } }
      `}</style>
      <mask id={mask}>
        <g fill="#fff">
          <circle cx="13" cy="8.2" r="5.2" />
          <g className="duck-beak">
            <path d="M16.8 6.5c2.1-1.1 4.5-1.2 5.5-.2.6.6.4 1.7-.4 2.3-1.4 1-3.4 1.3-5.1 1z" />
          </g>
          <path d="M3 12.1c.3-.9 1.3-1.2 2-.6 1.4 1.1 3 1.6 4.8 1.5h7.4c3 0 5.3 2.1 5.3 4.7 0 2.8-2.5 4.8-6 4.8H9.8c-4.2 0-7.2-2.9-7.2-6.9 0-1.2.1-2.4.4-3.5z" />
        </g>
        <g fill="none" stroke="#000" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16.9 4.8a5.2 5.2 0 0 1 1.2 4.4" strokeWidth="1.1" />
          <path d="M7.9 7.1h4.6" />
          <path d="M12.4 6.4h5.5l-.4 2a2.1 2.1 0 0 1-2.1 1.7h-.6a2.3 2.3 0 0 1-2.3-2z" fill="#000" strokeWidth="1" />
          <path className="duck-smile" d="M14.7 11.3c.9.6 1.9.5 2.6-.3" strokeWidth="1.1" />
          <path className="duck-wing" d="M15.2 15.6c-2.2-1-4.9-.9-6.9.4.7.3 1.1.7 1.3 1.2-.6.2-1 .6-1.2 1.1.8.1 1.4.4 1.8.9 2 .2 3.8-.5 5-1.8z" strokeWidth="1.2" />
        </g>
        <path d="M13.9 8.8l1.4-1.6" fill="none" stroke="#fff" strokeWidth=".9" strokeLinecap="round" />
      </mask>
      <rect className="body" width="24" height="24" fill="currentColor" mask={`url(#${mask})`} />
    </svg>
  );
}
