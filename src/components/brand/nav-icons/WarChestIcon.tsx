"use client";

/**
 * Callers: src/app/page.tsx WarChest tile; menu/home icon-host cards.
 * No prior animated chest — Icon "chest" was static. User: War chest treasure-chest SVG.
 */
import { useId } from "react";

export function WarChestIcon({ className = "nav-glyph" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const mask = `warchest-mask-${uid}`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`chest-open ${className}`} aria-hidden="true">
      <style>{`
        .chest-open { overflow: visible; }
        .chest-open .lid { transform-box: view-box; transform-origin: 3.2px 10.2px; transition: transform .35s cubic-bezier(.3,1.5,.5,1); }
        .chest-open .rays { opacity: 0; transform-box: fill-box; transform-origin: 50% 100%; transform: scale(.4); transition: opacity .25s ease .08s, transform .35s cubic-bezier(.3,1.5,.5,1) .08s; }
        .chest-open:hover .lid, :hover > .chest-open .lid, .icon-host:hover .chest-open .lid { transform: translateY(-1.8px) rotate(-12deg); }
        .chest-open:hover .rays, :hover > .chest-open .rays, .icon-host:hover .chest-open .rays { opacity: 1; transform: scale(1); animation: co-shine 1.2s ease-in-out .45s infinite; }
        @keyframes co-shine { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }
        @media (prefers-reduced-motion: reduce) { .chest-open .lid, .chest-open .rays { transition: none; animation: none !important; } }
      `}</style>
      <mask id={mask}>
        <g fill="#fff">
          <path className="lid" d="M3.2 10.2C3.2 6.9 5.6 4.8 8.8 4.8h6.4c3.2 0 5.6 2.1 5.6 5.4z" />
          <rect x="3.2" y="10.9" width="17.6" height="9" rx="1.4" />
        </g>
        <g fill="none" stroke="#000" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path className="lid" d="M7.6 5.3v4.9M16.4 5.3v4.9" />
          <path d="M7.6 10.9v9M16.4 10.9v9" />
          <rect x="10.3" y="9.6" width="3.4" height="4.6" rx=".9" fill="#000" strokeWidth="1" />
        </g>
        <circle cx="12" cy="11.6" r=".6" fill="#fff" />
        <path d="M12 11.9v1.1" stroke="#fff" strokeWidth=".8" strokeLinecap="round" />
      </mask>
      <rect className="body" width="24" height="24" fill="currentColor" mask={`url(#${mask})`} />
      <g className="rays" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M12 3.6V1.2" />
        <path d="M8 4.4L6.6 2.4" />
        <path d="M16 4.4l1.4-2" />
        <path d="M4.9 6.6L3 5.6" />
        <path d="M19.1 6.6l1.9-1" />
      </g>
    </svg>
  );
}
