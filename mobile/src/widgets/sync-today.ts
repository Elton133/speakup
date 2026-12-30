import { cardFor } from "@/theme/cards";
import { Asset } from "expo-asset";
import { File } from "expo-file-system";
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
    const background = await widgetBackground();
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
      return { date, props: { prompt: today.prompt, topic: today.topic, streak, background } };
    });
    widget.updateTimeline(entries);
  } catch {
    // No widget in this build.
  }
}

/**
 * The widget can only read files in the app group it shares with the app, so
 * today's card (a different one of the Forooms cards each day) is copied
 * there. Returns its file:// address, or null if that isn't possible (the
 * widget then shows a plain dark background).
 */
async function widgetBackground() {
  try {
    const { widgetsDirectory } = await import("expo-widgets");
    const card = cardFor({ id: new Date().toDateString() });
    const target = new File(`${widgetsDirectory.replace(/\/$/, "")}/forooms-card-${card.id}.jpg`);
    if (!target.exists) {
      const asset = Asset.fromModule(card.image as number);
      await asset.downloadAsync();
      if (!asset.localUri) return null;
      new File(asset.localUri).copy(target);
    }
    return target.uri;
  } catch {
    return null;
  }
}
