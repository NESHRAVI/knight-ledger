"use client";

import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { Icon } from "./Icon";

/**
 * Bottom sheet (mobile) / centered panel (desktop).
 * Drag-to-dismiss stays glued to the finger (1:1 with the grab offset), hands the release velocity to
 * a critically damped spring, and can be grabbed again mid-animation (apple-design §2-5).
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const y = useMotionValue(0);
  const controls = useDragControls();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("button, input, select, [tabindex]")?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);

  const spring = reduce ? { duration: 0 } : { type: "spring" as const, bounce: 0, duration: 0.4 };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
          <motion.div className="absolute inset-0 bg-black" initial={{ opacity: 0 }} animate={{ opacity: 0.6 }} exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }} onClick={onClose} aria-hidden="true" />
          <motion.div ref={panel} role="dialog" aria-modal="true" aria-label={title}
            className="relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl border border-line bg-surface md:rounded-3xl"
            style={{ y }}
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={spring}
            drag="y" dragListener={false} dragControls={controls} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.05, bottom: 1 }}
            dragMomentum={false}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) onClose();
              else animate(y, 0, { ...spring, velocity: info.velocity.y });
            }}>
            <div className="flex cursor-grab touch-none items-center justify-between px-5 pb-2 pt-3 active:cursor-grabbing" onPointerDown={(e) => controls.start(e)}>
              <span className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-line-strong md:hidden" aria-hidden="true" />
              <h2 className="mt-3 text-lg font-semibold">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Close" className="press mt-2 grid size-10 cursor-pointer place-items-center rounded-full hover:bg-surface-2"><Icon name="x" /></button>
            </div>
            <div className="overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
