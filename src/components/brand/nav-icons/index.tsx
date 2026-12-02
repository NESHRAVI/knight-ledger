/**
 * Callers: AppShell RailLink; menu/page.tsx; war-room cards.
 * Animated SF-style glyphs. User: sidebar + Kit & orders icons.
 */
export { KeepIcon } from "./KeepIcon";
export { CrucibleIcon } from "./CrucibleIcon";
export { DuckIcon } from "./DuckIcon";
export { ActivityIcon } from "./ActivityIcon";
export { ArmoryIcon } from "./ArmoryIcon";
export { WarChestIcon } from "./WarChestIcon";
export { ScoutIcon } from "./ScoutIcon";
export { ScoutListIcon } from "./ScoutListIcon";

export type AppGlyphKind =
  | "keep"
  | "crucible"
  | "duck"
  | "activity"
  | "armory"
  | "warchest"
  | "scout"
  | "scoutlist";

/** @deprecated use AppGlyphKind */
export type NavGlyphKind = AppGlyphKind;

import { KeepIcon } from "./KeepIcon";
import { CrucibleIcon } from "./CrucibleIcon";
import { DuckIcon } from "./DuckIcon";
import { ActivityIcon } from "./ActivityIcon";
import { ArmoryIcon } from "./ArmoryIcon";
import { WarChestIcon } from "./WarChestIcon";
import { ScoutIcon } from "./ScoutIcon";
import { ScoutListIcon } from "./ScoutListIcon";

const MAP = {
  keep: KeepIcon,
  crucible: CrucibleIcon,
  duck: DuckIcon,
  activity: ActivityIcon,
  armory: ArmoryIcon,
  warchest: WarChestIcon,
  scout: ScoutIcon,
  scoutlist: ScoutListIcon,
} as const;

export function NavAnimatedIcon({ kind, className = "nav-glyph" }: { kind: AppGlyphKind; className?: string }) {
  const Cmp = MAP[kind];
  return <Cmp className={className} />;
}

/** Gold tile wrapper for kit rows / home cards. Add icon-host on the parent link. */
export function IconTile({ kind, className = "" }: { kind: AppGlyphKind; className?: string }) {
  return (
    <span className={`icon-tile grid size-10 shrink-0 place-items-center overflow-visible rounded-xl bg-gold/15 text-gold ${className}`}>
      <NavAnimatedIcon kind={kind} className="nav-glyph" />
    </span>
  );
}
