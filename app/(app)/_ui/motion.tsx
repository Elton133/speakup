"use client";

import { AnimatePresence, motion } from "framer-motion";
import { createContext, use, useCallback, useRef, useState } from "react";
import { HeartIcon } from "./icons";

/**
 * Shared motion pieces for the web app. Springs rather than fixed durations,
 * so movement settles naturally and can be interrupted. Everything honours
 * "reduce motion" through the MotionConfig in providers.tsx.
 */
export const spring = { type: "spring", stiffness: 420, damping: 32 } as const;
export const softSpring = { type: "spring", stiffness: 260, damping: 26 } as const;

/* -------------------------------------------------------------- toasts ---- */

type Toast = { id: number; text: string };
const ToastContext = createContext<(text: string) => void>(() => undefined);
export const useToast = () => use(ToastContext);

/** Small confirmations ("Saved", "Link copied") that rise, rest, and leave. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const show = useCallback((text: string) => {
    const id = ++next.current;
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2200);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div className="fx-toasts" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              className="fx-toast"
              initial={{ opacity: 0, y: 24, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={spring}
            >
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext>
  );
}

/* --------------------------------------------------------- heart burst ---- */

type Burst = { id: number; x: number; y: number; tilt: number };

/**
 * Double-click a post to like it: a heart blooms where you clicked, tilts,
 * and floats away. Returns the layer to render and a trigger.
 */
export function useHeartBurst() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const seq = useRef(0);
  const trigger = useCallback((x: number, y: number) => {
    const id = ++seq.current;
    setBursts((b) => [...b, { id, x, y, tilt: Math.random() * 40 - 20 }]);
    setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 900);
  }, []);
  const layer = (
    <div className="fx-burstlayer" aria-hidden="true">
      <AnimatePresence>
        {bursts.map((b) => (
          <motion.span
            key={b.id}
            className="fx-burst"
            style={{ left: b.x, top: b.y }}
            initial={{ scale: 0, opacity: 0, rotate: b.tilt, x: "-50%", y: "-50%" }}
            animate={{ scale: [0, 1.25, 1], opacity: [0, 1, 1], y: ["-50%", "-50%", "-140%"] }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.8, times: [0, 0.3, 1], ease: "easeOut" }}
          >
            <HeartIcon size={96} filled />
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
  return { layer, trigger };
}

/** The small ring of sparks around the like button when it turns on. */
export function Sparks({ on }: { on: boolean }) {
  return (
    <AnimatePresence>
      {on ? (
        <motion.span className="fx-sparks" aria-hidden="true" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.6, delay: 0.15 }}>
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <motion.i
                key={i}
                initial={{ x: 0, y: 0, scale: 1 }}
                animate={{ x: Math.cos(a) * 30, y: Math.sin(a) * 30, scale: 0 }}
                transition={{ duration: 0.55, ease: "easeOut" }}
              />
            );
          })}
        </motion.span>
      ) : null}
    </AnimatePresence>
  );
}
