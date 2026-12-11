"use client";

import { motion } from "framer-motion";
import { EASE, Reveal } from "../motion";

const PEOPLE = [
  { who: "Children", line: "Reached first and earliest. Truth they can hold onto, told in a way they understand." },
  { who: "Teens", line: "Forming their own convictions, and learning to keep them when it costs something." },
  { who: "Young adults", line: "Deciding what they will stand for, at school, at work and online." },
  { who: "Parents & elders", line: "Seeing what's happening, and helping carry the next generation." },
];

export function Generations() {
  return (
    <section id="generations" className="section generations">
      <div className="container">
        <div className="generations__head">
          <Reveal as="p" className="label">
            Who it&apos;s for
          </Reveal>
          <Reveal as="h2" className="h1" delay={0.05}>
            Everyone. <span className="muted">No one is left out.</span>
          </Reveal>
        </div>

        <ul className="generations__list">
          {PEOPLE.map((p, i) => (
            <motion.li
              key={p.who}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.8, delay: i * 0.06, ease: EASE }}
            >
              <span className="generations__num">0{i + 1}</span>
              <h3>{p.who}</h3>
              <p>{p.line}</p>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}
