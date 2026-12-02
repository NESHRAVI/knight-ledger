"use client";

/**
 * Gentle fade+rise when entering viewport. Starts visible enough for first paint
 * (opacity 1 until hydrated observer runs; only fades items below the fold).
 */
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motionTokens, shouldSoftEnter, transitions } from "@/motion/tokens";

export function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    const el = ref.current;
    if (!el || reduce) {
      setShown(true);
      return;
    }
    const rect = el.getBoundingClientRect();
    /* Already in (or near) first paint — never hide above-the-fold content. */
    if (rect.top < window.innerHeight * 0.92) {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduce]);

  const soft = shouldSoftEnter();

  return (
    <motion.div
      ref={ref}
      className={className}
      initial={false}
      animate={
        !ready || shown || reduce
          ? { opacity: 1, y: 0 }
          : soft
            ? { opacity: 0.94, y: 0 }
            : { opacity: 0, y: motionTokens.distance.revealY }
      }
      transition={reduce ? transitions.reduced : soft ? transitions.softEnter : transitions.reveal}
      style={{ willChange: soft || reduce ? "opacity" : "transform, opacity" }}
    >
      {children}
    </motion.div>
  );
}
