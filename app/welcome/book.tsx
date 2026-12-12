"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";

/**
 * The welcome page reads like a short deck: one idea per page. Scrolling moves
 * you *into* the deck — the page you are on grows and fades past you while the
 * next one rises from behind. That is the only motion on the page.
 */

type Page = { label: string; title: string; body?: string; art?: React.ReactNode };

const TOPICS = ["Religion & Spirituality", "Relationships & Love", "Money & Finance", "Human Behaviour", "Philosophy & Morality", "Work & Career"];

const PAGES: Page[] = [
  { label: "A product of SpeakUp", title: "Rooms for real conversation." },
  {
    label: "The idea",
    title: "Every good conversation needs the right room.",
    body: "Feeds are loud and built to keep you scrolling. Forooms gives each conversation a place that fits it: wide open, gathered around a voice you trust, small and private, or just the two of you.",
  },
  {
    label: "01 · Topics",
    title: "Start anywhere.",
    body: "Twenty topics, from faith and family to money, work and the news. Your feed learns what you care about and favours posts that start good conversations, not angry ones.",
    art: (
      <div className="wl-chips">
        {TOPICS.map((t, i) => (
          <span key={t} className={i === 0 ? "is-on" : ""}>{t}</span>
        ))}
      </div>
    ),
  },
  {
    label: "02 · Forums",
    title: "Gather around a voice worth hearing.",
    body: "Forums are spaces run by creators and brands, with channels you can talk in live. Find the people who think about the things you think about.",
    art: (
      <div className="wl-forum">
        <span className="wl-forum__swatch">P</span>
        <div>
          <strong>Parents talking screens</strong>
          <small><i /> 12 here now · # general</small>
        </div>
      </div>
    ),
  },
  {
    label: "03 · Circles",
    title: "Keep your people close.",
    body: "Circles are small private groups, up to twenty-five people you know. Start one with friends, or inside a forum you help run.",
    art: (
      <div className="wl-circle" aria-hidden>
        {["#EC5800", "#f2c14e", "#7cc6b6", "#e98a9b", "#9db4ff"].map((c) => (
          <span key={c} style={{ background: c }} />
        ))}
      </div>
    ),
  },
  {
    label: "04 · Rooms",
    title: "Talk one-on-one.",
    body: "Rooms are private messages. You can only message people who follow you, so nobody slides in uninvited.",
    art: (
      <div className="wl-bubbles" aria-hidden>
        <span>Loved your post today.</span>
        <span className="is-me">Thanks! Coffee this week?</span>
      </div>
    ),
  },
  { label: "Your seat is ready", title: "Pull up a chair." },
];

export function Book() {
  const scroller = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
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
        <Link href="/" className="wl-btn wl-btn--ghost">Open Forooms</Link>
      </header>

      <div ref={scroller} className="wl-scroll" tabIndex={-1}>
        <div className="wl-track" style={{ height: `${PAGES.length * 100}%` }}>
          {PAGES.map((p, i) => (
            <div key={p.label} className="wl-snap" style={{ top: `${(i / PAGES.length) * 100}%` }} aria-hidden />
          ))}
          <div className="wl-stage">
            {PAGES.map((p, i) => (
              <Sheet key={p.label} page={p} index={i} total={PAGES.length} at={at} active={current === i} still={Boolean(reduce)} />
            ))}
          </div>
        </div>
      </div>

      <nav className="wl-dots" aria-label="Pages">
        {PAGES.map((p, i) => (
          <button key={p.label} className={current === i ? "is-on" : ""} onClick={() => go(i)} aria-label={`Page ${i + 1}: ${p.title}`} aria-current={current === i} />
        ))}
      </nav>
      <p className="wl-folio" aria-hidden>
        {String(current + 1).padStart(2, "0")} / {String(PAGES.length).padStart(2, "0")}
      </p>
      {current === 0 ? <p className="wl-hint">Scroll to turn the page</p> : null}
    </div>
  );
}

function Sheet({ page, index, total, at, active, still }: { page: Page; index: number; total: number; at: MotionValue<number>; active: boolean; still: boolean }) {
  // Behind you → here → past you. Small numbers on purpose: it should feel like depth, not a ride.
  const range = [index - 1, index, index + 1];
  const scale = useTransform(at, range, still ? [1, 1, 1] : [0.86, 1, 1.18]);
  // The old page is gone before the new one arrives, so two pages never blur together.
  const opacity = useTransform(at, [index - 0.55, index - 0.08, index + 0.04, index + 0.45], [0, 1, 1, 0]);
  const cover = index === 0;
  const end = index === total - 1;

  return (
    <motion.section className={`wl-page ${cover ? "wl-page--cover" : ""} ${end ? "wl-page--end" : ""}`} style={{ scale, opacity, zIndex: total - index, pointerEvents: active ? "auto" : "none" }} aria-hidden={!active}>
      <div className="wl-page__inner">
        <p className="wl-label">{page.label}</p>
        {cover ? <h1 className="wl-cover">forooms</h1> : null}
        {cover ? <p className="wl-title wl-title--sub">{page.title}</p> : <h2 className="wl-title">{page.title}</h2>}
        {page.body ? <p className="wl-body">{page.body}</p> : null}
        {page.art ? <div className="wl-art">{page.art}</div> : null}
        {end ? (
          <>
            <p className="wl-body">Honest questions, good answers, and the right room for each.</p>
            <div className="wl-actions">
              <Link href="/signup" className="wl-btn">Join Forooms</Link>
              <Link href="/" className="wl-btn wl-btn--ghost">Look around first</Link>
            </div>
            <p className="wl-credit">Forooms is a product of SpeakUp.</p>
          </>
        ) : null}
      </div>
    </motion.section>
  );
}
