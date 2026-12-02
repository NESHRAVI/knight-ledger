/**
 * Heraldic / nav icons for Knight Ledger — original SVGs on a 24px grid.
 * Callers: AppShell, menu, pages. User: "for armory make it two swords" + rename Annals.
 */
export type IconName =
  | "home" | "search" | "activity" | "menu" | "logo" | "plus" | "minus" | "x" | "chevron-right" | "chevron-left"
  | "star" | "star-fill" | "trash" | "info" | "flask" | "sliders" | "filter" | "pie" | "calendar" | "newspaper" | "shield" | "layers"
  | "keep" | "scout" | "annals" | "armory" | "crest" | "chest" | "lance" | "duck" | "swords";

const PATHS: Record<IconName, React.ReactNode> = {
  keep: (
    <>
      <path d="M6 21V9l2-2V5l2 1.5L12 5l2 1.5L16 5v2l2 2v12" />
      <path d="M6 21h12" />
      <path d="M10 21v-5h4v5" />
      <path d="M9 12h1.5M13.5 12H15" />
    </>
  ),
  home: (
    <>
      <path d="M6 21V9l2-2V5l2 1.5L12 5l2 1.5L16 5v2l2 2v12" />
      <path d="M6 21h12" />
      <path d="M10 21v-5h4v5" />
      <path d="M9 12h1.5M13.5 12H15" />
    </>
  ),
  scout: (
    <>
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13 13 7.5 7.5" />
      <path d="M18.5 18.5l2 1-1 2" />
      <path d="M7.5 7.5h.01" />
    </>
  ),
  search: (
    <>
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13 13 7.5 7.5" />
      <path d="M18.5 18.5l2 1-1 2" />
    </>
  ),
  /* Activity — pulse / timeline (was "Annals") */
  activity: (
    <>
      <path d="M3 12h4l2.5-7 3 14L16 12h5" />
    </>
  ),
  annals: (
    <>
      <path d="M3 12h4l2.5-7 3 14L16 12h5" />
    </>
  ),
  /* Armory — two crossed scimitars */
  swords: (
    <>
      {/* blade NE */}
      <path d="M8.5 20.5c2.5-3.5 6-9 11.5-14.5" />
      <path d="M19.2 5.2 21 3.8" />
      {/* guard + grip SW */}
      <circle cx="8.2" cy="18.2" r="1.35" />
      <path d="M7.4 19.1c-1.2 1.4-2.4 2.6-3.6 3.4" />
      <path d="M6.2 20.2c-.35.4-.7.75-1 .95" />
      {/* blade NW */}
      <path d="M15.5 20.5c-2.5-3.5-6-9-11.5-14.5" />
      <path d="M4.8 5.2 3 3.8" />
      {/* guard + grip SE */}
      <circle cx="15.8" cy="18.2" r="1.35" />
      <path d="M16.6 19.1c1.2 1.4 2.4 2.6 3.6 3.4" />
      <path d="M17.8 20.2c.35.4.7.75 1 .95" />
    </>
  ),
  armory: (
    <>
      <path d="M8.5 20.5c2.5-3.5 6-9 11.5-14.5" />
      <path d="M19.2 5.2 21 3.8" />
      <circle cx="8.2" cy="18.2" r="1.35" />
      <path d="M7.4 19.1c-1.2 1.4-2.4 2.6-3.6 3.4" />
      <path d="M6.2 20.2c-.35.4-.7.75-1 .95" />
      <path d="M15.5 20.5c-2.5-3.5-6-9-11.5-14.5" />
      <path d="M4.8 5.2 3 3.8" />
      <circle cx="15.8" cy="18.2" r="1.35" />
      <path d="M16.6 19.1c1.2 1.4 2.4 2.6 3.6 3.4" />
      <path d="M17.8 20.2c.35.4.7.75 1 .95" />
    </>
  ),
  menu: (
    <>
      <path d="M8.5 20.5c2.5-3.5 6-9 11.5-14.5" />
      <path d="M19.2 5.2 21 3.8" />
      <circle cx="8.2" cy="18.2" r="1.35" />
      <path d="M7.4 19.1c-1.2 1.4-2.4 2.6-3.6 3.4" />
      <path d="M6.2 20.2c-.35.4-.7.75-1 .95" />
      <path d="M15.5 20.5c-2.5-3.5-6-9-11.5-14.5" />
      <path d="M4.8 5.2 3 3.8" />
      <circle cx="15.8" cy="18.2" r="1.35" />
      <path d="M16.6 19.1c1.2 1.4 2.4 2.6 3.6 3.4" />
      <path d="M17.8 20.2c.35.4.7.75 1 .95" />
    </>
  ),
  crest: (
    <>
      <path d="M12 2.5 4.5 5.5v6c0 4.8 3.3 8.7 7.5 9.8 4.2-1.1 7.5-5 7.5-9.8v-6z" />
      <path d="M8 11.5 12 8l4 3.5" />
      <path d="M12 8v8" />
    </>
  ),
  logo: (
    <>
      <path d="M12 2.5 4.5 5.5v6c0 4.8 3.3 8.7 7.5 9.8 4.2-1.1 7.5-5 7.5-9.8v-6z" />
      <path d="M8 11.5 12 8l4 3.5" />
      <path d="M12 8v8" />
    </>
  ),
  shield: (
    <>
      <path d="M12 2.5 4.5 5.5v6c0 4.8 3.3 8.7 7.5 9.8 4.2-1.1 7.5-5 7.5-9.8v-6z" />
      <path d="M8 11.5 12 8l4 3.5" />
    </>
  ),
  chest: (
    <>
      <rect x="3.5" y="9" width="17" height="11" rx="1.5" />
      <path d="M3.5 13h17" />
      <path d="M12 13v3" />
      <path d="M8 9V7.5A2.5 2.5 0 0 1 10.5 5h3A2.5 2.5 0 0 1 16 7.5V9" />
    </>
  ),
  lance: (
    <>
      <path d="M4 20 18.5 5.5" />
      <path d="M16 5h3.5V8.5" />
      <path d="M4 20l-1-3 3 1z" />
    </>
  ),
  duck: (
    <>
      <ellipse cx="11" cy="14" rx="7" ry="5.5" />
      <circle cx="15.5" cy="9" r="3.2" />
      <path d="M18.2 8.2 22 7.2l-3.5 2.2" />
      <circle cx="16.6" cy="8.2" r="0.6" fill="currentColor" />
      <path d="M5.5 14.5c-1.5.2-3 .8-3.5 2" />
      <path d="M8 19.5v1.5M12 19.5v1.5M15.5 19v1.5" />
    </>
  ),
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  minus: <path d="M5 12h14" />,
  x: <><path d="M6 6l12 12" /><path d="M18 6 6 18" /></>,
  "chevron-right": <path d="m9 6 6 6-6 6" />,
  "chevron-left": <path d="m15 6-6 6 6 6" />,
  star: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      <path d="m5.6 5.6 2.1 2.1M16.3 16.3l2.1 2.1M16.3 7.7l2.1-2.1M5.6 18.4l2.1-2.1" />
    </>
  ),
  "star-fill": (
    <>
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      <path d="m5.6 5.6 2.1 2.1M16.3 16.3l2.1 2.1M16.3 7.7l2.1-2.1M5.6 18.4l2.1-2.1" />
    </>
  ),
  trash: <><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" /></>,
  flask: (
    <>
      <path d="M9 3h6" />
      <path d="M10 3v5.5L5 18.5A2 2 0 0 0 6.7 21.5h10.6A2 2 0 0 0 19 18.5L14 8.5V3" />
      <path d="M8 15.5h8" />
      <path d="M12 11v4" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 6h10" /><path d="M18 6h2" /><circle cx="16" cy="6" r="2" />
      <path d="M4 18h4" /><path d="M12 18h8" /><circle cx="10" cy="18" r="2" />
      <path d="M4 12h2" /><path d="M10 12h10" /><circle cx="8" cy="12" r="2" />
    </>
  ),
  filter: <path d="M4 5h16l-6 8v6l-4-2v-4z" />,
  pie: <><path d="M12 3a9 9 0 1 0 9 9h-9z" /><path d="M15 3.5A9 9 0 0 1 20.5 9H15z" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17" /><path d="M8 3v4" /><path d="M16 3v4" /></>,
  newspaper: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M7 9h10" /><path d="M7 13h10" /><path d="M7 17h6" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
};

export function Icon({ name, size = 20, strokeWidth = 1.8, className }: { name: IconName; size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {PATHS[name]}
    </svg>
  );
}
