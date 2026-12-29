import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { getTodayKey } from "@/data/daily-prompts";

const COMPLETION_PREFIX = "speakup.today-light.completed";
/** How far back to look. A year is plenty and keeps the read to one multiGet. */
const LOOKBACK_DAYS = 366;

export type LightStreak = {
  /** Consecutive completed days ending today, or yesterday if today is still open. */
  days: number;
  doneToday: boolean;
};

function keyFor(daysAgo: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return `${COMPLETION_PREFIX}.${getTodayKey(date)}`;
}

/**
 * Reads the per-day completion flags `today-light.tsx` writes and counts the
 * unbroken run. Today not being done yet does not break it — the day is not over.
 */
export async function readLightStreak(): Promise<LightStreak> {
  const keys = Array.from({ length: LOOKBACK_DAYS }, (_, i) => keyFor(i));
  const rows = await AsyncStorage.multiGet(keys);
  const done = rows.map(([, value]) => value === "true");
  const doneToday = done[0];
  let days = 0;
  for (let i = doneToday ? 0 : 1; i < done.length && done[i]; i++) days++;
  return { days, doneToday };
}

/** The Light streak, refreshed whenever the screen regains focus. */
export function useLightStreak(refreshKey?: unknown): LightStreak {
  const [streak, setStreak] = useState<LightStreak>({ days: 0, doneToday: false });

  useFocusEffect(
    useCallback(() => {
      void refreshKey;
      let active = true;
      readLightStreak()
        .then((value) => {
          if (active) setStreak(value);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [refreshKey]),
  );

  return streak;
}
