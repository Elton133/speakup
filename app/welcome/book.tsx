"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { Brand } from "../components/brand";

/**
 * The welcome page is a three-page deck. Scrolling moves you *into* it: the
 * page you are on grows and fades past you while the next rises from behind.
 * Pages two and three then play a short piece of motion type when you land.
 */

const PAGES = [
  { key: "cover", name: "Forooms" },
  { key: "why", name: "Why Forooms" },
  { key: "how", name: "How it works" },
] as const;

const PARTS = [
  { name: "Topics", line: "See what everyone is talking about, in twenty topics." },
  { name: "Forums", line: "Spaces led by the creators and brands you trust." },
  { name: "Circles", line: "Small private groups of up to twenty-five people." },
  { name: "Rooms", line: "One-on-one, only with people who follow you." },
];

const ease = [0.22, 1, 0.36, 1] as const;

export function Book() {
  const scroller = useRef<HTMLDivElement>(null);
  const reduce = Boolean(useReducedMotion());
  const { scrollYProgress } = useScroll({ container: scroller });
  const last = PAGES.length - 1;
  // Position in the deck: 0 on the cover, 1 on the next page, and so on.
  const at = useTransform(scrollYProgress, [0, 1], [0, last]);
  const [current, setCurrent] = useState(0);
  useMotionValueEvent(at, "change", (v) => setCurrent(Math.round(v)));

  // Arrow keys and space work straight away, like a slideshow.
  useEffect(() => scroller.current?.focus({ preventScroll: true }), []);

  const go = (i: number) => scroller.current?.scrollTo({ top: i * scroller.current.clientHeight, behavior: reduce ? "auto" : "smooth" });

  return (
    <div className="wl">
      <header className="wl-head">
        <Link href="/" className="wl-brand" aria-label="Forooms, a product of SpeakUp">
          <span className="wl-wordmark">forooms</span>
          <span className="wl-maker">a product of SpeakUp</span>
        </Link>
        <Link href="/" className="wl-btn wl-btn--ghost">Open <Brand /></Link>
      </header>

      <div ref={scroller} className="wl-scroll" tabIndex={-1}>
        <div className="wl-track" style={{ height: `${PAGES.length * 100}%` }}>
          {PAGES.map((p, i) => (
            <div key={p.key} className="wl-snap" style={{ top: `${(i / PAGES.length) * 100}%` }} aria-hidden />
          ))}
          <div className="wl-stage">
            <Sheet index={0} at={at} active={current === 0} still={reduce} className="wl-page--cover">
              <p className="wl-label">A product of SpeakUp</p>
              <h1 className="wl-cover">forooms</h1>
              <p className="wl-title wl-title--sub">Rooms for real conversation.</p>
            </Sheet>
            <Sheet index={1} at={at} active={current === 1} still={reduce}>
              <Why play={current === 1} still={reduce} />
            </Sheet>
            <Sheet index={2} at={at} active={current === 2} still={reduce}>
              <How play={current === 2} still={reduce} />
            </Sheet>
          </div>
        </div>
      </div>

      <nav className="wl-dots" aria-label="Pages">
        {PAGES.map((p, i) => (
          <button key={p.key} className={current === i ? "is-on" : ""} onClick={() => go(i)} aria-label={`Page ${i + 1}: ${p.name}`} aria-current={current === i} />
        ))}
      </nav>
      <p className="wl-folio" aria-hidden>
        {String(current + 1).padStart(2, "0")} / {String(PAGES.length).padStart(2, "0")}
      </p>
      {current === 0 ? <p className="wl-hint">Scroll to turn the page</p> : null}
    </div>
  );
}

function Sheet({ index, at, active, still, className = "", children }: { index: number; at: MotionValue<number>; active: boolean; still: boolean; className?: string; children: React.ReactNode }) {
  // Behind you → here → past you. Small numbers on purpose: depth, not a ride.
  const scale = useTransform(at, [index - 1, index, index + 1], still ? [1, 1, 1] : [0.86, 1, 1.18]);
  // The old page is gone before the new one arrives, so two pages never blur together.
  const opacity = useTransform(at, [index - 0.55, index - 0.08, index + 0.04, index + 0.45], [0, 1, 1, 0]);
  return (
    <motion.section className={`wl-page ${className}`} style={{ scale, opacity, zIndex: PAGES.length - index, pointerEvents: active ? "auto" : "none" }} aria-hidden={!active}>
      <div className="wl-page__inner">{children}</div>
    </motion.section>
  );
}

/** A line of type that rises out of a mask, the classic title-sequence reveal. */
function Rise({ show, delay, still, children, className = "" }: { show: boolean; delay: number; still: boolean; children: React.ReactNode; className?: string }) {
  return (
    <span className={`wl-mask ${className}`}>
      <motion.span className="wl-mask__line" initial={false} animate={still || show ? { y: "0%", opacity: 1 } : { y: "105%", opacity: 0 }} transition={still ? { duration: 0 } : { duration: 0.7, ease, delay: show ? delay : 0 }}>
        {children}
      </motion.span>
    </span>
  );
}

/** Page two: the problem gets struck out and replaced by the promise. */
function Why({ play, still }: { play: boolean; still: boolean }) {
  const on = still || play;
  return (
    <>
      <Rise show={play} still={still} delay={0.2}>
        <span className="wl-label">Why <Brand /></span>
      </Rise>
      <h2 className="wl-title wl-why">
        <Rise show={play} still={still} delay={0.35}>
          Most apps keep you{" "}
          <span className="wl-strike">
            <motion.span initial={false} animate={{ color: on ? "#6f6f6a" : "#ffffff" }} transition={{ duration: 0.3, delay: still ? 0 : play ? 1.45 : 0 }}>
              scrolling.
            </motion.span>
            <motion.i initial={false} animate={{ scaleX: on ? 1 : 0 }} transition={still ? { duration: 0 } : { duration: 0.45, ease, delay: play ? 1.2 : 0 }} />
          </span>
        </Rise>
        <Rise show={play} still={still} delay={1.85}>
          <Brand /> keeps you <em>talking.</em>
        </Rise>
      </h2>
      <Rise show={play} still={still} delay={2.4} className="wl-body-wrap">
        <span className="wl-body">Ask honest questions. Get thoughtful answers. Meet people who think about the things you think about.</span>
      </Rise>
    </>
  );
}

/** Page three: the four parts arrive one by one, then a highlight keeps cycling through them. */
function How({ play, still }: { play: boolean; still: boolean }) {
  const [hot, setHot] = useState(0);
  useEffect(() => {
    if (!play || still) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    // Start cycling once the list has landed.
    const start = setTimeout(() => {
      setHot(0);
      interval = setInterval(() => setHot((h) => (h + 1) % PARTS.length), 2400);
    }, 1500);
    return () => {
      clearTimeout(start);
      if (interval) clearInterval(interval);
    };
  }, [play, still]);

  return (
    <>
      <Rise show={play} still={still} delay={0.2}>
        <span className="wl-label">How it works</span>
      </Rise>
      <h2 className="wl-title">
        <Rise show={play} still={still} delay={0.3}>
          Every conversation
        </Rise>
        <Rise show={play} still={still} delay={0.42}>
          has a place.
        </Rise>
      </h2>
      <ul className="wl-parts">
        {PARTS.map((p, i) => (
          <motion.li
            key={p.name}
            className={`wl-part ${!still && play && hot === i ? "is-hot" : ""}`}
            initial={false}
            animate={still || play ? { opacity: 1, x: 0 } : { opacity: 0, x: -16 }}
            transition={still ? { duration: 0 } : { duration: 0.5, ease, delay: play ? 0.7 + i * 0.12 : 0 }}
          >
            <strong>{p.name}</strong>
            <span>{p.line}</span>
            {/* A bar that fills while this part is highlighted, like a story progress bar. */}
            <i className="wl-part__bar" key={!still && play && hot === i ? `on-${hot}` : "off"} />
          </motion.li>
        ))}
      </ul>
      <motion.div className="wl-actions wl-actions--start" initial={false} animate={still || play ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }} transition={still ? { duration: 0 } : { duration: 0.5, ease, delay: play ? 1.3 : 0 }}>
        <Link href="/signup" className="wl-btn">Join <Brand /></Link>
        <Link href="/" className="wl-btn wl-btn--ghost">Look around first</Link>
      </motion.div>
    </>
  );
}
