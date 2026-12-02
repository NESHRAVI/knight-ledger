"use client";

/**
 * Callers: MotionPage. Softens after View Transitions so route morph + content rise do not stack.
 * User: smooth Apple feel clicking through screens.
 */
import { motion, useReducedMotion } from "motion/react";
import { Children, type ReactNode } from "react";
import { motionTokens, shouldSoftEnter, transitions } from "@/motion/tokens";

export function Stagger({
  children,
  className = "",
  limit = motionTokens.staggerLimit,
}: {
  children: ReactNode;
  className?: string;
  limit?: number;
}) {
  const reduce = useReducedMotion();
  const soft = !reduce && shouldSoftEnter();
  const items = Children.toArray(children);

  return (
    <div className={className}>
      {items.map((child, i) => {
        if (reduce) {
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ ...transitions.reduced, delay: 0 }}
            >
              {child}
            </motion.div>
          );
        }
        if (soft) {
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0.92 }}
              animate={{ opacity: 1 }}
              transition={transitions.softEnter}
              style={{ willChange: "opacity" }}
            >
              {child}
            </motion.div>
          );
        }
        const delay = i >= limit ? 0 : (i * motionTokens.duration.stagger) / 1000;
        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: motionTokens.distance.contentY }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...transitions.staggerItem, delay }}
            style={{ willChange: "transform, opacity" }}
          >
            {child}
          </motion.div>
        );
      })}
    </div>
  );
}
