"use client";

import Link from "next/link";
import { useLightStreak, useTodaysPrompt } from "../../../lib/home";
import "./home.css";

/**
 * Today on forooms as a card (the app's today-light-card.tsx): warm gold,
 * dark ink, the day's prompt in serif and the streak. Nothing in the feed
 * looks like it.
 */
export function TodayLightCard() {
  const today = useTodaysPrompt();
  const streak = useLightStreak();
  if (!today) return <div className="hm-gold" aria-label="Loading today on forooms" />;
  const label = streak.doneToday ? `done · ${streak.days}-day streak` : streak.days > 0 ? `${streak.days}-day streak` : "start your streak";
  return (
    <Link href="/today" className="hm-gold" aria-label={`Today on forooms: ${today.prompt} ${label}`}>
      <span className="hm-gold__sun" aria-hidden="true">☀️</span>
      <span className="hm-label">
        <span className="hm-gold__dot" aria-hidden="true" />
        today on forooms
      </span>
      <p className="hm-gold__prompt">{today.prompt}</p>
      <span className="hm-gold__foot">
        <span className="hm-gold__topic">{today.topic}</span>
        <span className={`hm-streak ${streak.days === 0 ? "is-idle" : ""}`}>
          <i aria-hidden="true" />
          {label}
        </span>
      </span>
    </Link>
  );
}
