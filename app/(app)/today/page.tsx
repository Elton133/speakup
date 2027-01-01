"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { topicSlug } from "../../lib/explore";
import { completeToday, useLightStreak, useTodaysPrompt, useTodaysTake } from "../../lib/home";
import { ChevronLeftIcon, ShareIcon } from "../_ui/icons";
import { softSpring, useToast } from "../_ui/motion";
import { DoneIcon, FireIcon } from "../_ui/home/home-icons";
import "../_ui/home/home.css";

const MAX_TAKE = 1200;

/**
 * Today on forooms (the app's today-light.tsx): one prompt a day. Think it
 * through, then post your take (the composer opens with it filled in) or
 * keep it to yourself. Either way counts toward the streak, which this
 * browser keeps.
 */
export default function TodayPage() {
  const router = useRouter();
  const toast = useToast();
  const reduced = useReducedMotion();
  const today = useTodaysPrompt();
  const streak = useLightStreak();
  // What you wrote earlier today comes back until you change it.
  const saved = useTodaysTake();
  const [edited, setTake] = useState<string | null>(null);
  const take = edited ?? saved;
  const [justDone, setJustDone] = useState(false);
  const done = justDone || streak.doneToday;

  if (!today) {
    return (
      <div className="hm-page">
        <div className="fx-spinner" />
      </div>
    );
  }
  // As in the app, the topic opens its own page.
  const topicHref = `/topic/${topicSlug(today.topic)}`;

  function finish(andPost: boolean) {
    const text = take.trim();
    completeToday(text);
    if (andPost) {
      router.push(`/create?topic=${encodeURIComponent(today!.topic)}&body=${encodeURIComponent(text)}`);
    } else {
      setJustDone(true);
    }
  }

  async function share() {
    const url = `${location.origin}/today`;
    const text = `Today on forooms: ${today!.prompt}`;
    if (navigator.share) {
      await navigator.share({ text, url }).catch(() => undefined);
    } else {
      await navigator.clipboard.writeText(`${text}\n\n${url}`).catch(() => undefined);
      toast("Copied");
    }
  }

  function back() {
    if (window.history.length > 1) router.back();
    else router.push("/");
  }

  return (
    <div className="hm-page">
      <div className="hm-bar">
        <button type="button" className="hm-round" aria-label="Back" onClick={back}>
          <ChevronLeftIcon size={22} />
        </button>
        <h1 className="hm-title">today on forooms</h1>
        <button type="button" className="hm-round" aria-label="Share today's prompt" onClick={share}>
          <ShareIcon size={19} />
        </button>
      </div>

      <motion.section
        className="hm-gold hm-gold--hero"
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={softSpring}
      >
        <span className="hm-gold__sun" aria-hidden="true">☀️</span>
        <Link href={topicHref} className="hm-gold__chip">{today.topic.toLowerCase()}</Link>
        <h2 className="hm-gold__prompt" style={{ fontWeight: 400 }}>{today.prompt}</h2>
        <p className="hm-gold__nudge">{today.nudge}</p>
        <span className="hm-gold__streak">
          <FireIcon size={15} strokeWidth={2} />
          {streak.days > 0 ? `${streak.days}-day streak` : "start your streak today"}
        </span>
      </motion.section>

      <AnimatePresence mode="wait" initial={false}>
        {done ? (
          <motion.div
            key="done"
            className="hm-done"
            initial={reduced ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={softSpring}
          >
            <span className="hm-done__mark"><DoneIcon size={34} /></span>
            <h2 className="hm-title">done for today ✨</h2>
            <span className="hm-done__days">{streak.days}</span>
            <span className="fx-muted">{streak.days === 1 ? "day in a row" : "days in a row"}. Come back tomorrow for a new one.</span>
            {take.trim() ? <p>{take.trim()}</p> : null}
            <div className="fx-row" style={{ justifyContent: "center", gap: 8, marginTop: 6 }}>
              <Link className="hm-pill hm-pill--white" href={topicHref}>see what people are saying</Link>
              <Link className="hm-pill hm-pill--ghost" href="/question/today">today&apos;s question</Link>
            </div>
          </motion.div>
        ) : (
          <motion.form
            key="write"
            className="hm-composer"
            onSubmit={(e) => {
              e.preventDefault();
              if (take.trim()) finish(true);
            }}
            exit={{ opacity: 0, y: -8 }}
          >
            <h2 className="hm-h2 hm-title">your take</h2>
            <label className="hm-field">
              <textarea
                aria-label="Your take"
                value={take}
                maxLength={MAX_TAKE}
                rows={5}
                placeholder="think it through. a line or a page, both count."
                onChange={(e) => setTake(e.target.value)}
              />
            </label>
            <button type="submit" className="hm-pill hm-pill--big" disabled={!take.trim()}>write it</button>
            <button type="button" className="hm-quiet" onClick={() => finish(false)}>keep it to myself</button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
