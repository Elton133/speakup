"use client";

import { useRef } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import { useRamp } from "../motion";


const FACTS = [
  { title: "It starts early.", body: "Cartoons and media carry ideas Christians are called to stand against, every day." },
  { title: "Few notice.", body: "Most parents see it as normal. It plays in the background while values take shape." },
  { title: "Fewer speak.", body: "Much of the church, and many in authority, stay quiet about it." },
];

/**
 * The signature moment. A pinned black screen where a small light grows as you
 * scroll, until it pushes the darkness out entirely and the page is white again.
 */
export function Darkness() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });

  const lightScale = useRamp(p, [0, 0.3, 0.62, 0.92], [0.25, 0.45, 0.7, 16]);
  const introOpacity = useRamp(p, [0.02, 0.1, 0.28, 0.34], [0, 1, 1, 0]);
  const introY = useRamp(p, [0.02, 0.1], [30, 0]);
  const factsOpacity = useRamp(p, [0.34, 0.42, 0.62, 0.68], [0, 1, 1, 0]);
  const factsY = useRamp(p, [0.34, 0.42], [30, 0]);
  const outroOpacity = useRamp(p, [0.82, 0.9], [0, 1]);
  const outroY = useRamp(p, [0.82, 0.9], [30, 0]);

  // The header turns to dark glass while the section is still dark.
  useMotionValueEvent(p, "change", (v) => {
    if (ref.current) ref.current.dataset.headerDark = v < 0.7 ? "true" : "false";
  });

  if (reduce) {
    return (
      <section className="dark dark--static" data-header-dark="true">
        <div className="container">
          <h2 className="h1">Someone is already forming the next generation.</h2>
          <div className="dark__facts">
            {FACTS.map((f) => (
              <div key={f.title}>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </div>
            ))}
          </div>
          <p className="h1 dark__outro-static">Let&apos;s make sure it&apos;s the truth.</p>
        </div>
      </section>
    );
  }

  return (
    <section ref={ref} className="dark" aria-label="The problem" data-header-dark="true">
      <div className="dark__sticky">
        <motion.div
          className="dark__light"
          style={{ scale: lightScale }}
          aria-hidden="true"
        />

        <motion.div className="dark__layer" style={{ opacity: introOpacity, y: introY }}>
          <p className="label label--dim">The problem</p>
          <h2 className="h1">
            Someone is already forming
            <br />
            the next generation.
          </h2>
        </motion.div>

        <motion.div className="dark__layer dark__layer--facts" style={{ opacity: factsOpacity, y: factsY }}>
          <div className="dark__facts container">
            {FACTS.map((f) => (
              <div key={f.title}>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div className="dark__layer dark__layer--outro" style={{ opacity: outroOpacity, y: outroY }}>
          <h2 className="h1">
            Let&apos;s make sure
            <br />
            it&apos;s the <em>truth.</em>
          </h2>
        </motion.div>
      </div>
    </section>
  );
}
