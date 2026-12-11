"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useInView } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import { Comment01Icon, FavouriteIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { PHOTOS } from "../photos";
import { EASE } from "../motion";

/* ------------------------------------------------------------- visuals ---- */

function SpeakVisual() {
  return (
    <div className="sv sv--speak">
      <span className="sv__meta">Question · asked anonymously</span>
      <p className="sv__quote">Is it okay to doubt and still believe?</p>
      <div className="sv__stats">
        <span>
          <HugeiconsIcon icon={FavouriteIcon} size={18} strokeWidth={1.8} aria-hidden="true" /> 214
        </span>
        <span>
          <HugeiconsIcon icon={Comment01Icon} size={18} strokeWidth={1.8} aria-hidden="true" /> 63
          replies
        </span>
      </div>
    </div>
  );
}

function AnchorVisual() {
  return (
    <div className="sv sv--anchor">
      <span className="sv__meta">Psalm 119 : 105</span>
      <p className="sv__verse">
        Your word is a <em>lamp</em> to my feet and a <em>light</em> to my path.
      </p>
      <span className="sv__foot">Today&apos;s light · one verse, every morning</span>
    </div>
  );
}

function BeyondVisual() {
  return (
    <div className="sv sv--photo">
      <Image src={PHOTOS.candle.src} alt={PHOTOS.candle.alt} fill sizes="(max-width: 900px) 100vw, 50vw" />
      <span className="sv__caption">Pass it on.</span>
    </div>
  );
}

function SafetyVisual() {
  const items = [
    "Community guidelines everyone agrees to",
    "Report anything, reviewed by moderators",
    "Block members and mute topics",
    "Ask anonymously when you need to",
  ];
  return (
    <div className="sv sv--safety">
      <span className="sv__meta">How we keep it safe</span>
      <ul>
        {items.map((item) => (
          <li key={item}>
            <span className="sv__tick">
              <HugeiconsIcon icon={Tick02Icon} size={16} strokeWidth={2.4} aria-hidden="true" />
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

const CHAPTERS = [
  {
    key: "speak",
    name: "Speak",
    title: "Say what you're really thinking.",
    body: "Bring the questions you've been carrying. Share what you're learning, push back on what you've been told, and talk it through with people who take truth seriously.",
    Visual: SpeakVisual,
  },
  {
    key: "anchor",
    name: "Anchor",
    title: "Hold it up to Scripture.",
    body: "Ideas are explored with curiosity, but truth has an anchor. Read the Bible in the app, attach a verse to any post, and start each day with one short reading.",
    Visual: AnchorVisual,
  },
  {
    key: "beyond",
    name: "Beyond the walls",
    title: "Carry it out the door.",
    body: "Faith that stays inside a building isn't enough. Find people near you and join outreach at home, at school, at work and online.",
    Visual: BeyondVisual,
  },
  {
    key: "safety",
    name: "Safety",
    title: "Built to protect the young.",
    body: "Children and teens are part of SpeakUp, so safety isn't a setting. It's moderation, clear standards and tools that are always in reach.",
    Visual: SafetyVisual,
  },
];

/* --------------------------------------------------------------- story ---- */

function Chapter({
  chapter,
  index,
  onActive,
}: {
  chapter: (typeof CHAPTERS)[number];
  index: number;
  onActive: (i: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-45% 0px -45% 0px" });

  useEffect(() => {
    if (inView) onActive(index);
  }, [inView, index, onActive]);

  const { Visual } = chapter;
  return (
    <div ref={ref} className={`chapter ${inView ? "is-active" : ""}`}>
      <div className="chapter__visual-inline">
        <Visual />
      </div>
      <span className="chapter__num">0{index + 1}</span>
      <p className="label">{chapter.name}</p>
      <h3 className="h2">{chapter.title}</h3>
      <p className="body">{chapter.body}</p>
    </div>
  );
}

export function Story() {
  const [active, setActive] = useState(0);
  const { Visual, key } = CHAPTERS[active];

  return (
    <section id="how" className="story section" aria-label="What SpeakUp does">
      <div className="container story__grid">
        <div className="story__stage">
          <div className="story__frame">
            <div className="story__glow" aria-hidden="true" />
            <AnimatePresence mode="wait">
              <motion.div
                key={key}
                className="story__visual"
                initial={{ opacity: 0, y: 24, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -16, scale: 0.98 }}
                transition={{ duration: 0.55, ease: EASE }}
              >
                <Visual />
              </motion.div>
            </AnimatePresence>
          </div>
          <ol className="story__index" aria-hidden="true">
            {CHAPTERS.map((c, i) => (
              <li key={c.key} className={i === active ? "is-active" : ""}>
                {c.name}
              </li>
            ))}
          </ol>
        </div>

        <div className="story__chapters">
          {CHAPTERS.map((chapter, i) => (
            <Chapter key={chapter.key} chapter={chapter} index={i} onActive={setActive} />
          ))}
        </div>
      </div>
    </section>
  );
}
