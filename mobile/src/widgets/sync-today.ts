import { Platform } from "react-native";
import { getTodaysPrompt } from "@/data/daily-prompts";
import { readLightStreak } from "@/hooks/use-light-streak";

const DAYS_AHEAD = 14;

/**
 * Hands the home-screen widget today's question and the next fortnight's,
 * each timed for midnight, plus the current streak. Called when the app opens
 * and when today's question is answered. Best effort: builds without the
 * widget (or Android) simply skip it.
 */
export async function syncTodayWidget() {
  if (Platform.OS !== "ios") return;
  try {
    // Loaded lazily: an app build without the widget extension has no native
    // module to load, and must not crash at start-up because of it.
    const { default: widget } = await import("./today-widget");
    const { days, doneToday } = await readLightStreak();
    const now = new Date();
    const entries = Array.from({ length: DAYS_AHEAD }, (_, i) => {
      const date = new Date(now);
      if (i > 0) {
        date.setDate(now.getDate() + i);
        date.setHours(0, 0, 0, 0);
      }
      const today = getTodaysPrompt(date);
      // Tomorrow the streak is still alive only if today was answered.
      const streak = i === 0 ? days : i === 1 && doneToday ? days : 0;
      return { date, props: { prompt: today.prompt, topic: today.topic, streak } };
    });
    widget.updateTimeline(entries);
  } catch {
    // No widget in this build.
  }
}
