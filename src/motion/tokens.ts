/**
 * Callers: PageTransition.tsx, TransitionLink.tsx, Stagger.tsx, Reveal.tsx,
 * AppShell.tsx, primitives.tsx (SPRING), globals.css (mirrored CSS vars).
 * No prior motion tokens file — durations were scattered. Schema: plain TS consts.
 * User: "put the durations, easing curves and distances in one motion tokens file"
 * Goal: apple.com-fluid screens; prefers-reduced-motion → 150ms crossfade.
 */

/** cubic-bezier(0.25, 0.1, 0.25, 1) — Apple move / general UI */
export const EASE_MOVE = [0.25, 0.1, 0.25, 1] as const;

/** cubic-bezier(0.32, 0.72, 0, 1) — slide-in / material arrive */
export const EASE_SLIDE = [0.32, 0.72, 0, 1] as const;

export const motionTokens = {
  ease: {
    move: EASE_MOVE,
    slide: EASE_SLIDE,
    moveCss: "cubic-bezier(0.25, 0.1, 0.25, 1)",
    slideCss: "cubic-bezier(0.32, 0.72, 0, 1)",
  },
  duration: {
    /** Snappier than marketing sites: desk nav should feel like iOS Settings. */
    routeEnter: 340,
    routeExit: 240,
    routeEnterMin: 280,
    routeEnterMax: 400,
    navIcon: 180,
    navHighlight: 320,
    stagger: 40,
    staggerMin: 32,
    staggerMax: 48,
    reveal: 320,
    reduced: 140,
    /** Soft entrance after View Transitions (avoid double rise). */
    softEnter: 180,
  },
  distance: {
    exitY: -6,
    enterY: 8,
    contentY: 6,
    revealY: 10,
  },
  scale: {
    enterFrom: 0.992,
    enterTo: 1,
  },
  staggerLimit: 6,
} as const;

export type MotionTokens = typeof motionTokens;

/** Snappy, interruptible spring (Apple layout pill / segmented control feel). */
export const SPRING_SNAP = {
  type: "spring" as const,
  stiffness: 520,
  damping: 38,
  mass: 0.85,
};

export const transitions = {
  routeEnter: {
    duration: motionTokens.duration.routeEnter / 1000,
    ease: EASE_SLIDE,
  },
  routeExit: {
    duration: motionTokens.duration.routeExit / 1000,
    ease: EASE_MOVE,
  },
  /** Prefer spring for shared-layout indicators (rail, pills). */
  navHighlight: SPRING_SNAP,
  navIcon: {
    duration: motionTokens.duration.navIcon / 1000,
    ease: EASE_MOVE,
  },
  staggerItem: {
    duration: motionTokens.duration.reveal / 1000,
    ease: EASE_SLIDE,
  },
  reveal: {
    duration: motionTokens.duration.reveal / 1000,
    ease: EASE_SLIDE,
  },
  reduced: {
    duration: motionTokens.duration.reduced / 1000,
    ease: EASE_MOVE,
  },
  softEnter: {
    duration: motionTokens.duration.softEnter / 1000,
    ease: EASE_MOVE,
  },
} as const;

/** Set while a View Transitions API navigation is in flight. */
export const viewTransitionNav = { active: false };

/** Epoch ms of last VT navigation; Stagger softens if recent. */
export const lastViewTransitionAt = { t: 0 };

export function shouldSoftEnter(windowMs = 900): boolean {
  if (viewTransitionNav.active) return true;
  return Date.now() - lastViewTransitionAt.t < windowMs;
}
