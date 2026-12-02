"use client";

/**
 * Callers: menu/page.tsx Scout row tile; replaces ScoutMark wordmark in kit tiles.
 * User: Scout spyglass SVG for Kit & orders / home cards.
 */
import { useId } from "react";

export function ScoutIcon({ className = "nav-glyph" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const mask = `scout-mask-${uid}`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`spyglass ${className}`} aria-hidden="true">
      <style>{`
        .spyglass { overflow: visible; }
        .spyglass .sg-eye, .spyglass .sg-mid { transition: transform .35s cubic-bezier(.3,1.4,.5,1); }
        .spyglass .glint { opacity: 0; transform-box: fill-box; transform-origin: center; }
        .spyglass:hover .sg-eye, :hover > .spyglass .sg-eye, .icon-host:hover .spyglass .sg-eye { transform: translateX(-2.2px); }
        .spyglass:hover .sg-mid, :hover > .spyglass .sg-mid, .icon-host:hover .spyglass .sg-mid { transform: translateX(-1px); }
        .spyglass:hover .glint, :hover > .spyglass .glint, .icon-host:hover .spyglass .glint { animation: sg-glint 1.4s ease-in-out .3s infinite; }
        @keyframes sg-glint { 0%, 100% { opacity: 0; transform: scale(.3) rotate(0); } 30% { opacity: 1; transform: scale(1.1) rotate(45deg); } 55% { opacity: 0; transform: scale(.5) rotate(90deg); } }
        @media (prefers-reduced-motion: reduce) { .spyglass .sg-eye, .spyglass .sg-mid { transition: none; } .spyglass .glint { animation: none !important; } }
      `}</style>
      <mask id={mask}>
        <g fill="#fff">
          <g transform="rotate(-28 12 12)">
            <rect className="sg-eye" x="2" y="10.2" width="5" height="3.6" rx=".9" />
            <rect className="sg-mid" x="6.3" y="9.3" width="7" height="5.4" rx="1" />
            <rect x="13.4" y="8.2" width="8.4" height="7.6" rx="1.5" />
          </g>
        </g>
        <g fill="none" stroke="#000" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <g transform="rotate(-28 12 12)">
            <path d="M19.2 9.1v5.8" />
          </g>
        </g>
      </mask>
      <rect className="body" width="24" height="24" fill="currentColor" mask={`url(#${mask})`} />
      <path className="glint" fill="currentColor" d="M21.6 3.2l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z" />
    </svg>
  );
}
