/**
 * Callers: AppShell, WatchList, PositionsPanel, stock/menu CTAs, screener, activity.
 * Prefetch on hover/focus/pointer-down; View Transitions when supported.
 * Bugfix: same-path noop must include search params so ?symbol=… navigations work.
 */
"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { flushSync } from "react-dom";
import { Suspense, type ComponentProps, type MouseEvent } from "react";
import { lastViewTransitionAt, viewTransitionNav } from "@/motion/tokens";

type Props = ComponentProps<typeof Link> & {
  skipTransition?: boolean;
};

function normalizePath(href: string): string {
  const q = href.split("?")[0] ?? href;
  const h = q.split("#")[0] ?? q;
  if (h.length > 1 && h.endsWith("/")) return h.slice(0, -1);
  return h || "/";
}

function splitHref(href: string): { path: string; search: string } {
  const noHash = href.split("#")[0] ?? href;
  const qi = noHash.indexOf("?");
  if (qi < 0) return { path: normalizePath(noHash), search: "" };
  return {
    path: normalizePath(noHash.slice(0, qi)),
    search: noHash.slice(qi + 1),
  };
}

function TransitionLinkInner({ href, onClick, onMouseEnter, skipTransition, children, ...rest }: Props) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const reduce = useReducedMotion();
  const path = typeof href === "string" ? href : href.pathname ?? "";

  function prefetch() {
    if (path.startsWith("/")) router.prefetch(path);
  }

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (e.defaultPrevented || skipTransition) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (typeof href !== "string" || !href.startsWith("/")) return;

    const target = splitHref(href);
    const currentSearch = searchParams?.toString() ?? "";
    if (target.path === normalizePath(pathname) && target.search === currentSearch) {
      e.preventDefault();
      return;
    }

    // Reduced motion: still navigate instantly via Next, skip VT chrome
    if (reduce) return;
    if (typeof document === "undefined" || !("startViewTransition" in document)) return;

    e.preventDefault();
    viewTransitionNav.active = true;
    lastViewTransitionAt.t = Date.now();
    const go = () => {
      flushSync(() => {
        router.push(href);
      });
    };
    try {
      const vt = document.startViewTransition(go);
      void vt.finished.finally(() => {
        viewTransitionNav.active = false;
        lastViewTransitionAt.t = Date.now();
      });
    } catch {
      viewTransitionNav.active = false;
      router.push(href);
    }
  }

  return (
    <Link
      href={href}
      prefetch
      onMouseEnter={(e) => {
        prefetch();
        onMouseEnter?.(e);
      }}
      onFocus={prefetch}
      onPointerDown={(e) => {
        if (e.button === 0) prefetch();
      }}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </Link>
  );
}

/** Suspense boundary required for useSearchParams in App Router client trees. */
export function TransitionLink(props: Props) {
  const { skipTransition: _skip, ...linkProps } = props;
  return (
    <Suspense fallback={<Link prefetch {...linkProps} />}>
      <TransitionLinkInner {...props} />
    </Suspense>
  );
}
