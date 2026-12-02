"use client";

/**
 * Callers: src/app/page.tsx, src/app/menu/page.tsx, src/app/search/page.tsx.
 * Thin Stagger wrapper — no prior MotionPage. User: stagger first 6–8 items 40–60ms.
 */
import type { ReactNode } from "react";
import { Stagger } from "./Stagger";

export function MotionPage({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <Stagger className={className} limit={8}>
      {children}
    </Stagger>
  );
}
