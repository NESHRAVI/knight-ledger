"use client";

/**
 * Callers: AppShell.tsx RailLink — Crucible nav glyph (direct child).
 * Replaces Icon "flask". User paste: Crucible mountain-of-cash + cash-rain hover.
 */
import { useId } from "react";

export function CrucibleIcon({ className = "nav-glyph" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const mask = `crucible-mask-${uid}`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`cash-rain ${className}`} aria-hidden="true">
      <style>{`
        .cash-rain { overflow: visible; }
        .cash-rain .bill { fill: currentColor; opacity: 0; transform-box: fill-box; transform-origin: center; }
        .cash-rain:hover .bill, :hover > .cash-rain .bill, .icon-host:hover .cash-rain .bill { animation: cr-fall 1.35s cubic-bezier(.45,.05,.55,.95) infinite; }
        @keyframes cr-fall {
          0% { opacity: 0; transform: translate(0,-4px) rotate(var(--r0)); }
          20% { opacity: 1; }
          45% { transform: translate(calc(var(--sx) * -2), calc(var(--dy) * .45)) rotate(calc(var(--r0) * -.6)); }
          80% { opacity: 1; transform: translate(var(--sx), var(--dy)) rotate(var(--r1)); }
          100% { opacity: 0; transform: translate(var(--sx), var(--dy)) rotate(var(--r1)); }
        }
        @media (prefers-reduced-motion: reduce) { .cash-rain .bill { animation: none !important; } }
      `}</style>
      <mask id={mask}>
        <g fill="#fff">
          <path d="M2.4 20.5c.6-3.3 2.4-5.8 4.7-7.1.9-4 3-6.6 4.9-6.6s4 2.6 4.9 6.6c2.3 1.3 4.1 3.8 4.7 7.1.1.6-.3 1-.9 1H3.3c-.6 0-1-.4-.9-1z" />
        </g>
        <g fill="none" stroke="#000" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10.4 10.2l2.6-.8M8.9 13.6l3.1-.9M13 15.3l3.1.8M5.7 18.3l3.3-1.1M14.4 18.8l3.7.5M9.7 20.2l2.7-.4" />
        </g>
      </mask>
      <rect className="body" width="24" height="24" fill="currentColor" mask={`url(#${mask})`} />
      <g className="bills">
        <rect className="bill" x="10" y="0" width="4" height="2.2" rx=".5" style={{ ["--sx" as string]: ".5px", ["--dy" as string]: "4.4px", ["--r0" as string]: "-25deg", ["--r1" as string]: "0deg", animationDelay: "0s" }} />
        <rect className="bill" x="4" y="0" width="4" height="2.2" rx=".5" style={{ ["--sx" as string]: "1px", ["--dy" as string]: "11.8px", ["--r0" as string]: "30deg", ["--r1" as string]: "-4deg", animationDelay: ".45s" }} />
        <rect className="bill" x="15.5" y="0" width="4" height="2.2" rx=".5" style={{ ["--sx" as string]: "-.8px", ["--dy" as string]: "11.4px", ["--r0" as string]: "-35deg", ["--r1" as string]: "5deg", animationDelay: ".9s" }} />
      </g>
    </svg>
  );
}
