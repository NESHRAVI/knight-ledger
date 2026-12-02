"use client";

/**
 * Callers: AppShell.tsx wraps <main> children (~line with PageTransition).
 * No prior route transition wrapper. Reads pathname; no persistence schema.
 * User: "Route transitions… View Transitions API… Otherwise… AnimatePresence"
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { motionTokens, transitions, viewTransitionNav } from "@/motion/tokens";
import { useSupportsViewTransition } from "@/motion/useSupportsViewTransition";

export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const reduce = useReducedMotion();
  const supportsVT = useSupportsViewTransition();
  const cache = useRef(new Map<string, ReactNode>());
  cache.current.set(pathname, children);

  useEffect(() => {
    const stale = [...cache.current.keys()].filter((k) => k !== pathname);
    const t = window.setTimeout(() => {
      for (const k of stale) cache.current.delete(k);
    }, motionTokens.duration.routeEnterMax + 50);
    return () => window.clearTimeout(t);
  }, [pathname]);

  // Instant scroll reset after paint so it does not fight View Transitions
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    });
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  if (supportsVT && !reduce) {
    return (
      <div className="page-vt-root" style={{ viewTransitionName: "page-main" }}>
        {children}
      </div>
    );
  }

  const enter = reduce
    ? { opacity: 0 }
    : { opacity: 0, y: motionTokens.distance.enterY, scale: motionTokens.scale.enterFrom };
  const center = reduce
    ? { opacity: 1 }
    : { opacity: 1, y: 0, scale: motionTokens.scale.enterTo };
  const leave = reduce
    ? { opacity: 0, transition: transitions.reduced }
    : {
        opacity: 0,
        y: motionTokens.distance.exitY,
        scale: 1,
        transition: transitions.routeExit,
      };

  // sync (not wait): keep input interruptible while the previous page exits
  return (
    <AnimatePresence mode="sync" initial={false}>
      <motion.div
        key={pathname}
        className="page-motion-root"
        initial={viewTransitionNav.active ? false : enter}
        animate={center}
        exit={leave}
        transition={reduce ? transitions.reduced : transitions.routeEnter}
        style={{ willChange: "transform, opacity" }}
      >
        {cache.current.get(pathname)}
      </motion.div>
    </AnimatePresence>
  );
}
