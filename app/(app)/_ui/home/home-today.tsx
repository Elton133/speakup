"use client";

import { motion } from "framer-motion";
import { LiveStrip } from "../live/live-strip";
import { ChevronDownIcon } from "../icons";
import { softSpring } from "../motion";
import { MomentsRow } from "./moments-row";
import { TodayQuestionCard } from "./today-question-card";
import { TodayLightCard } from "./today-light-card";
import { BusyRooms } from "./busy-rooms";
import { RefreshIcon } from "./home-icons";
import "./home.css";

/**
 * The first screen of the For you feed: what's on today. Moments, today's
 * question and Today on forooms side by side, then who's live and which
 * foroom rooms are busy. One snap down and the posts begin.
 */
export function HomeToday({ onNext }: { onNext: () => void }) {
  return (
    <div className="hm-lead">
      <div className="hm-lead__inner">
        <MomentsRow />
        <div className="hm-cards">
          <TodayQuestionCard />
          <TodayLightCard />
        </div>
        <div className="hm-live">
          <LiveStrip title="live now" />
        </div>
        <BusyRooms />
        <button type="button" className="hm-next" onClick={onNext}>
          posts <ChevronDownIcon size={18} />
        </button>
      </div>
    </div>
  );
}

/** "new posts": shown when something newer than the feed exists. */
export function RefreshPill({ onClick }: { onClick: () => void }) {
  return (
    <motion.button
      type="button"
      className="hm-refresh"
      onClick={onClick}
      aria-label="New posts. Refresh the feed"
      style={{ x: "-50%" }}
      initial={{ y: -14, opacity: 0, scale: 0.9 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: -14, opacity: 0, scale: 0.9 }}
      transition={softSpring}
      whileTap={{ scale: 0.95 }}
    >
      <RefreshIcon size={18} />
      new posts
    </motion.button>
  );
}
