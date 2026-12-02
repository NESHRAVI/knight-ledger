"use client";

/**
 * Armory kit list. Standing orders / Layout variants removed from kit UI per user;
 * settings route kept because Crucible still reads risk rules.
 */
import { ArmoryIcon, IconTile, type AppGlyphKind } from "@/components/brand/nav-icons";
import { MotionPage } from "@/components/motion/MotionPage";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { Icon } from "@/components/ui/Icon";

const ITEMS: { href: string; label: string; sub: string; glyph?: AppGlyphKind; shield?: boolean }[] = [
  { href: "/simulator", label: "Crucible", sub: "Payoff, 10,000 replays, probability panel, backtest", glyph: "crucible" },
  { href: "/news", label: "Duck briefing", sub: "Watchlist headlines before you size a trade", glyph: "duck" },
  { href: "/screener", label: "Scout list", sub: "Your filters and chart setup scans", glyph: "scoutlist" },
  { href: "/search", label: "Scout", sub: "Find a ticker or company", glyph: "scout" },
  { href: "/activity", label: "Activity", sub: "Upcoming reports, earnings results, news, paper tickets", glyph: "activity" },
  { href: "/settings", label: "Risk rules and keys", sub: "Account size, risk caps, and local API keys", glyph: "warchest" },
  { href: "/about", label: "Oath and disclosures", sub: "Data sources, limits, educational use", shield: true },
];

export default function MenuPage() {
  return (
    <MotionPage className="mx-auto flex max-w-2xl flex-col gap-6">
      <header className="flex items-center gap-3">
        <span className="icon-tile grid size-10 place-items-center text-gold">
          <ArmoryIcon className="nav-glyph" />
        </span>
        <div>
          <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-gold">Armory</p>
          <h1 className="font-display mt-0.5 text-3xl font-semibold tracking-tight">Kit and orders</h1>
        </div>
      </header>
      {ITEMS.map((i) => (
        <TransitionLink
          key={i.href}
          href={i.href}
          className="icon-host press flex min-h-16 items-center gap-4 rounded-2xl border border-line bg-surface px-4 hover:bg-surface-2"
        >
          {i.glyph ? (
            <IconTile kind={i.glyph} />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold">
              <Icon name="shield" />
            </span>
          )}
          <span className="flex-1">
            <span className="block font-semibold">{i.label}</span>
            <span className="text-xs text-muted">{i.sub}</span>
          </span>
          <Icon name="chevron-right" className="text-muted" />
        </TransitionLink>
      ))}
    </MotionPage>
  );
}
