/** Full heraldic crest for the home hero — original SVG, not a stock chart. */
export function KnightCrest({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 360"
      className={className}
      role="img"
      aria-label="Knight Ledger crest: shield, helm, and crossed lances"
    >
      <defs>
        <linearGradient id="gold-face" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffe566" />
          <stop offset="45%" stopColor="#ffc904" />
          <stop offset="100%" stopColor="#a87b00" />
        </linearGradient>
        <linearGradient id="gold-edge" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffd84a" />
          <stop offset="100%" stopColor="#8a6800" />
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="35%" r="55%">
          <stop offset="0%" stopColor="#ffc904" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ffc904" stopOpacity="0" />
        </radialGradient>
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
      </defs>

      <ellipse cx="160" cy="300" rx="110" ry="18" fill="#000" opacity="0.45" />
      <circle cx="160" cy="150" r="140" fill="url(#glow)" />

      {/* Crossed lances */}
      <g stroke="url(#gold-edge)" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.85">
        <path d="M55 295 L150 55" />
        <path d="M265 295 L170 55" />
        <path d="M145 48 L155 62 L140 58 Z" fill="url(#gold-face)" stroke="none" />
        <path d="M175 48 L165 62 L180 58 Z" fill="url(#gold-face)" stroke="none" />
      </g>

      {/* Heater shield */}
      <path
        d="M160 48 L70 82 V168 C70 248 118 292 160 312 C202 292 250 248 250 168 V82 Z"
        fill="#0a0906"
        stroke="url(#gold-edge)"
        strokeWidth="6"
      />
      <path
        d="M160 62 L84 92 V168 C84 238 124 275 160 292 C196 275 236 238 236 168 V92 Z"
        fill="#12100c"
        stroke="url(#gold-face)"
        strokeWidth="1.5"
        opacity="0.95"
      />

      {/* Chevron + pale */}
      <path d="M105 155 L160 112 L215 155" fill="none" stroke="url(#gold-face)" strokeWidth="10" strokeLinejoin="round" />
      <path d="M160 118 V250" stroke="url(#gold-face)" strokeWidth="8" strokeLinecap="round" />

      {/* Knight helm silhouette on shield */}
      <g transform="translate(160 188)" fill="none" stroke="url(#gold-face)" strokeWidth="3.2" strokeLinejoin="round">
        <path d="M0 -42 C-28 -42 -40 -22 -40 0 V18 C-40 36 -22 48 0 52 C22 48 40 36 40 18 V0 C40 -22 28 -42 0 -42 Z" />
        <path d="M-40 4 H40" />
        <path d="M-16 22 H16" />
        <path d="M0 4 V28" />
        <path d="M-8 -18 H8" opacity="0.7" />
      </g>

      {/* Mantling flourish */}
      <g fill="none" stroke="url(#gold-face)" strokeWidth="2" opacity="0.55" filter="url(#soft)">
        <path d="M78 100 C40 120 36 170 58 190" />
        <path d="M242 100 C280 120 284 170 262 190" />
      </g>
    </svg>
  );
}
