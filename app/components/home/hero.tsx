"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EASE } from "../motion";

const PHRASES = [
  "ask the hard question.",
  "stand on the Word.",
  "guard the next generation.",
  "carry the light.",
];
const CYCLE_MS = 3800;

const letter = {
  in: { y: "0.6em", opacity: 0, filter: "blur(6px)" },
  show: { y: 0, opacity: 1, filter: "blur(0px)", transition: { duration: 0.6, ease: EASE } },
  out: { y: "-0.4em", opacity: 0, filter: "blur(6px)", transition: { duration: 0.3 } },
};

/** One phrase, letters rising in a quick stagger. Words never break apart. */
function Phrase({ text }: { text: string }) {
  return (
    <motion.span
      className="hero__phrase"
      initial="in"
      animate="show"
      exit="out"
      variants={{ show: { transition: { staggerChildren: 0.018 } }, out: { transition: { staggerChildren: 0.01 } } }}
      aria-hidden="true"
    >
      {text.split(" ").map((word, w, words) => (
        <Fragment key={w}>
          <span className="hero__word">
            {word.split("").map((ch, i) => (
              <motion.span key={i} variants={letter}>
                {ch}
              </motion.span>
            ))}
          </span>
          {w < words.length - 1 && " "}
        </Fragment>
      ))}
    </motion.span>
  );
}

export function Hero() {
  const [index, setIndex] = useState(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % PHRASES.length), CYCLE_MS);
    return () => window.clearTimeout(id);
  }, [index, reduce]);

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__light" aria-hidden="true" />

      <div className="hero__inner container">
        <motion.p
          className="label"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          A Christian movement for every generation
        </motion.p>

        <h1 id="hero-title" className="display">
          <motion.span
            className="hero__lead"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.05, ease: EASE }}
          >
            Find the courage to
          </motion.span>
          <span className="hero__rotator">
            <span className="sr-only">{PHRASES[index]}</span>
            <AnimatePresence mode="wait" initial={false}>
              <Phrase key={PHRASES[index]} text={PHRASES[index]} />
            </AnimatePresence>
          </span>
        </h1>

        <motion.p
          className="hero__sub"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.25, ease: EASE }}
        >
          SpeakUp helps children, teens, young adults and parents see what the culture is teaching,
          and answer it with truth.
        </motion.p>

        <motion.div
          className="hero__actions"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.35, ease: EASE }}
        >
          <Link href="#join" className="pill pill--accent pill--lg">
            Get early access
          </Link>
          <Link href="/about" className="pill pill--ghost pill--lg">
            Read our story
          </Link>
        </motion.div>
      </div>

      <div className="hero__progress" aria-hidden="true">
        {PHRASES.map((p, i) => (
          <span key={p} className={i === index ? "is-active" : ""}>
            {i === index && !reduce && (
              <motion.i
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: CYCLE_MS / 1000, ease: "linear" }}
              />
            )}
          </span>
        ))}
      </div>
    </section>
  );
}
