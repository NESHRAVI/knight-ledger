"use client";

/**
 * Chrome shell. Sidebar: MARKETS / INTEL / TOOLS.
 * Setup is optional (Settings); do not force /setup — Reddit/Alpaca can be skipped.
 */
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { BrandImg } from "@/components/brand/BrandImg";
import { NavAnimatedIcon, type AppGlyphKind } from "@/components/brand/nav-icons";
import { PageTransition } from "@/components/motion/PageTransition";
import { TransitionLink } from "@/components/motion/TransitionLink";
import { transitions } from "@/motion/tokens";
import { OfflineBadge } from "@/components/ui/OfflineBadge";
import { useOfflineFlag, warmApiCache } from "@/hooks/useApi";
import { isTauriDesktop } from "@/lib/desktop/persist";
import { loadSecretsAsync } from "@/lib/desktop/secrets";
import { Disclaimer } from "./Disclaimer";
import { SectionHeader } from "./SectionHeader";

type NavItem = {
  href: string;
  label: string;
  match: (p: string) => boolean;
  glyph: AppGlyphKind;
  duck?: boolean;
};

const MARKETS: NavItem[] = [
  { href: "/war-room", label: "War room", glyph: "keep", match: (p) => p === "/war-room" || p === "/" },
  { href: "/search", label: "Scout", glyph: "scout", match: (p) => p.startsWith("/search") || p.startsWith("/screener") || p.startsWith("/stock") },
];

const INTEL: NavItem[] = [
  { href: "/news", label: "Duck", glyph: "duck", match: (p) => p.startsWith("/news"), duck: true },
  { href: "/activity", label: "Activity", glyph: "activity", match: (p) => p.startsWith("/activity") },
];

const TOOLS: NavItem[] = [
  { href: "/simulator", label: "Crucible", glyph: "crucible", match: (p) => p.startsWith("/simulator") },
  { href: "/menu", label: "Armory", glyph: "armory", match: (p) => ["/menu", "/settings", "/about"].some((x) => p.startsWith(x)) },
];

const MOBILE = [...MARKETS, INTEL[0]!, TOOLS[0]!, TOOLS[1]!];

function RailLink({ n, pathname, wide }: { n: NavItem; pathname: string; wide?: boolean }) {
  const active = n.match(pathname);
  const reduce = useReducedMotion();
  const highlightTransition = reduce ? transitions.reduced : transitions.navHighlight;

  if (wide) {
    return (
      <TransitionLink
        href={n.href}
        aria-current={active ? "page" : undefined}
        className={`nav-item press relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${
          active ? "text-gold" : "text-muted hover:text-fg"
        }`}
      >
        {active ? (
          <motion.span
            layoutId="rail-active"
            className="rail-active-pill absolute inset-0 rounded-lg"
            transition={highlightTransition}
            style={{ viewTransitionName: "rail-active" }}
          />
        ) : null}
        <NavAnimatedIcon kind={n.glyph} className="nav-glyph relative z-10" />
        <span className={`relative z-10 ${n.duck ? "font-semibold" : ""}`}>{n.label}</span>
        {n.duck ? (
          <span className="relative z-10 ml-auto rounded-full bg-gold/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gold">
            News
          </span>
        ) : null}
      </TransitionLink>
    );
  }

  return (
    <TransitionLink
      href={n.href}
      aria-current={active ? "page" : undefined}
      className={`nav-item press relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
        active || n.duck ? "text-gold" : "text-muted"
      }`}
    >
      {active ? (
        <motion.span layoutId="mobile-active" className="absolute inset-1 rounded-xl bg-gold/10" transition={highlightTransition} />
      ) : null}
      <NavAnimatedIcon kind={n.glyph} className="nav-glyph relative z-10" />
      <span className="relative z-10">{n.label}</span>
    </TransitionLink>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const offline = useOfflineFlag();
  const [ready, setReady] = useState(() => !isTauriDesktop());
  const isSetup = pathname.startsWith("/setup");

  useEffect(() => {
    warmApiCache();
    const noop = () => undefined;
    document.addEventListener("touchstart", noop, { passive: true });
    return () => document.removeEventListener("touchstart", noop);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Keys are optional. Never force /setup — Skip / empty Reddit must always work.
      try {
        if (isTauriDesktop()) await loadSecretsAsync();
      } catch {
        /* keychain optional */
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (isSetup) {
    return (
      <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6">
        {children}
      </main>
    );
  }

  if (!ready && isTauriDesktop()) {
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-muted">
        Opening the desk…
      </div>
    );
  }

  return (
    <div className="min-h-dvh md:pl-[220px]">
      <aside aria-label="Primary" className="glass-rail fixed inset-y-0 left-0 z-40 hidden w-[220px] flex-col border-r border-line md:flex">
        <TransitionLink href="/war-room" className="press flex items-center gap-3 px-3 py-4" aria-label="Knight Ledger home">
          <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-[10px]">
            <BrandImg name="knight" size={80} priority alt="" className="!h-10 !w-10 object-contain" />
          </span>
          <span className="min-w-0">
            <span className="font-display flex items-center gap-2 text-[15px] font-semibold tracking-tight text-fg">
              Knight Ledger
              <OfflineBadge show={offline} />
            </span>
            <span className="block text-[11px] text-muted">Options desk</span>
          </span>
        </TransitionLink>

        <LayoutGroup id="rail-nav">
          <nav className="flex flex-1 flex-col gap-0.5 px-2 pb-4">
            <SectionHeader>Markets</SectionHeader>
            {MARKETS.map((n) => (
              <RailLink key={n.href} n={n} pathname={pathname} wide />
            ))}
            <div className="mt-4" />
            <SectionHeader>Intel</SectionHeader>
            {INTEL.map((n) => (
              <RailLink key={n.href} n={n} pathname={pathname} wide />
            ))}
            <div className="mt-4" />
            <SectionHeader>Tools</SectionHeader>
            {TOOLS.map((n) => (
              <RailLink key={n.href} n={n} pathname={pathname} wide />
            ))}
          </nav>
        </LayoutGroup>
      </aside>

      <main className="mx-auto w-full max-w-[1600px] px-4 pb-36 pt-4 sm:px-6 md:pb-10 md:pt-6">
        <PageTransition>{children}</PageTransition>
      </main>

      <div className="mx-auto w-full max-w-[1600px] px-4 pb-28 sm:px-6 md:pb-8">
        <Disclaimer />
      </div>

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <LayoutGroup id="mobile-nav">
          <ul className="grid grid-cols-5">
            {MOBILE.map((n) => (
              <li key={n.href}>
                <RailLink n={n} pathname={pathname} />
              </li>
            ))}
          </ul>
        </LayoutGroup>
      </nav>
    </div>
  );
}
