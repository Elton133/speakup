"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { PHOTOS } from "../photos";
import { ScrollWords, useRamp } from "../motion";

const ease = [0.22, 1, 0.36, 1] as const;

/* ------------------------------------------------------------- helpers ---- */

function ProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return <motion.div className="about-progress" style={{ scaleX }} aria-hidden="true" />;
}


/* ---------------------------------------------------------------- hero ---- */

function AboutHero() {
  const imageRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: imageRef, offset: ["start end", "start 0.15"] });
  const scale = useRamp(scrollYProgress, [0, 1], [0.82, 1]);
  const radius = useRamp(scrollYProgress, [0, 1], [56, 24]);
  const imgYNum = useRamp(scrollYProgress, [0, 1], [-8, 0]);
  const imgY = useTransform(imgYNum, (v) => `${v}%`);

  const title = "Truth was never meant to be hidden.";

  return (
    <section className="about-hero">
      <motion.p
        className="label"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease }}
      >
        About SpeakUp
      </motion.p>
      <h1 aria-label={title}>
        {title.split(" ").map((word, i) => (
          <span key={i} className="about-hero__word" aria-hidden="true">
            <motion.span
              initial={{ y: "110%" }}
              animate={{ y: "0%" }}
              transition={{ duration: 0.9, delay: 0.1 + i * 0.07, ease }}
            >
              {word === "hidden." ? <em>{word}</em> : word}
            </motion.span>
          </span>
        ))}
      </h1>
      <motion.p
        className="about-hero__lede"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.7, ease }}
      >
        A Christian movement for every generation, and an app that gives it a place to start.
      </motion.p>
      <motion.div
        ref={imageRef}
        className="about-hero__image"
        style={reduce ? undefined : { scale, borderRadius: radius }}
      >
        <motion.img
          src={PHOTOS.door.src}
          alt={PHOTOS.door.alt}
          style={reduce ? undefined : { y: imgY }}
        />
      </motion.div>
    </section>
  );
}

/* ------------------------------------------------------------- problem ---- */

const PROBLEMS = [
  {
    title: "The culture starts early.",
    body: "Children's cartoons and media carry ideas Christians are called to stand against, and they do it every day.",
  },
  {
    title: "Most parents don't notice.",
    body: "Or they see it as normal. It plays in the background while values quietly take shape.",
  },
  {
    title: "Much of the church stays quiet.",
    body: "Many people in authority do nothing about it. Values get set long before anyone teaches the alternative.",
  },
];

function Problem() {
  return (
    <section className="about-problem">
      <div className="about-problem__sticky">
        <p className="label">The problem</p>
        <h2>
          Someone is already forming the next generation.
          <span> The question is who.</span>
        </h2>
      </div>
      <div className="about-problem__list">
        {PROBLEMS.map((p, i) => (
          <motion.article
            key={p.title}
            initial={{ opacity: 0.15, x: 40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ amount: 0.8, margin: "0px 0px -10% 0px" }}
            transition={{ duration: 0.7, ease }}
          >
            <span className="about-problem__num">0{i + 1}</span>
            <h3>{p.title}</h3>
            <p>{p.body}</p>
          </motion.article>
        ))}
      </div>
    </section>
  );
}

/* ----------------------------------------------------- who it is for ---- */

const PEOPLE = [
  { who: "Children", line: "Reached first and earliest.", color: "#EC5800", tint: "#ffe9dc", r: -2 },
  { who: "Teens", line: "Forming their own convictions.", color: "#d9485f", tint: "#fde5e9", r: 1.5 },
  { who: "Young adults", line: "Deciding what they'll stand for.", color: "#0f7a6c", tint: "#dcf2ee", r: -1.5 },
  { who: "Parents & elders", line: "Seeing it, and carrying the next generation.", color: "#c2690a", tint: "#fdf0d8", r: 2 },
];

function People() {
  return (
    <section className="about-people">
      <motion.div
        className="about-people__head"
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 0.8, ease }}
      >
        <p className="label">Who it&apos;s for</p>
        <h2>Everyone. No one is excluded.</h2>
      </motion.div>
      <div className="about-people__fan">
        {PEOPLE.map((p, i) => (
          <motion.article
            key={p.who}
            initial={{ opacity: 0, y: 120, rotate: 0 }}
            whileInView={{ opacity: 1, y: 0, rotate: p.r }}
            whileHover={{ rotate: 0, y: -12, scale: 1.03 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.9, delay: i * 0.1, ease }}
          >
            <h3>{p.who}</h3>
            <p>{p.line}</p>
          </motion.article>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ pillars ---- */

const PILLARS = [
  {
    name: "Speak",
    line: "Honest conversation.",
    body: "People share what they're learning, ask real questions and talk through what the culture is saying.",
    color: "#EC5800",
  },
  {
    name: "Anchor",
    line: "Scripture is the foundation.",
    body: "Ideas are explored with curiosity, but truth has an anchor.",
    color: "#c2690a",
  },
  {
    name: "Beyond the walls",
    line: "Faith that acts.",
    body: "Conviction turns into outreach at home, at school, at work, online and in the community.",
    color: "#0f7a6c",
  },
  {
    name: "Safety",
    line: "Protection for the people in it.",
    body: "Especially the young, through moderation and clear community standards.",
    color: "#d9485f",
  },
];

/** The section pins while scrolling down moves the pillars sideways. */
function Pillars() {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [distance, setDistance] = useState(0);
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, (v) => -v * distance);

  useEffect(() => {
    const measure = () => {
      const track = trackRef.current;
      if (track) setDistance(Math.max(track.scrollWidth - window.innerWidth, 0));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  return (
    <section ref={sectionRef} className={`about-pillars ${reduce ? "about-pillars--static" : ""}`}>
      <div className="about-pillars__sticky">
        <div className="about-pillars__head">
          <p className="label">What we stand on</p>
          <h2>Four pillars.</h2>
        </div>
        <motion.div ref={trackRef} className="about-pillars__track" style={reduce ? undefined : { x }}>
          {PILLARS.map((p, i) => (
            <article key={p.name}>
              <span>0{i + 1}</span>
              <div>
                <h3>{p.name}</h3>
                <strong>{p.line}</strong>
                <p>{p.body}</p>
              </div>
            </article>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ closing ---- */

function Closing() {
  return (
    <section className="about-closing">
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.9, ease }}
      >
        <p className="label">Where it stands</p>
        <h2>
          The app is the first step,
          <br />
          <span>not the whole system.</span>
        </h2>
        <p>
          The SpeakUp app is in development. It will be the first visible part of a wider system that
          equips families, churches and young people to stand against what the culture is teaching.
        </p>
        <div className="about-closing__actions">
          <Link href="/welcome#app" className="pill pill--accent pill--lg">
            Get the app
          </Link>
          <Link href="/community-guidelines" className="pill pill--ghost pill--lg">
            How we keep it safe
          </Link>
        </div>
      </motion.div>
    </section>
  );
}

export function AboutStory() {
  return (
    <>
      <ProgressBar />
      <AboutHero />
      <section className="about-mission">
        <p className="label">What SpeakUp is</p>
        <ScrollWords
          className="about-mission__text"
          text="SpeakUp is a Christian counter-cultural movement that helps every generation see what the culture is teaching them, and answer it with truth."
        />
      </section>
      <Problem />
      <People />
      <Pillars />
      <Closing />
    </>
  );
}
