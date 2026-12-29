import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { getTodayKey } from "@/data/daily-prompts";

const COMPLETION_PREFIX = "speakup.today-light.completed";
const CARRY_PREFIX = "speakup.today-light.carry";

export function todayLightCompletionKey() {
  return `${COMPLETION_PREFIX}.${getTodayKey()}`;
}

export function todayLightCarryKey() {
  return `${CARRY_PREFIX}.${getTodayKey()}`;
}

export function useTodayLightStatus() {
  const [completed, setCompleted] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      AsyncStorage.getItem(todayLightCompletionKey()).then((value) => {
        if (active) setCompleted(value === "true");
      });
      return () => {
        active = false;
      };
    }, []),
  );

  return completed;
}
