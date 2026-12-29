import { CheckmarkCircle02Icon, SentIcon } from "@hugeicons/core-free-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { AppTextInput } from "@/components/app-text-input";
import { Icon } from "@/components/icon";
import { LightIgnitionCelebration } from "@/components/light-ignition-celebration";
import { PinHeader } from "@/components/pin-ui";
import { getTodaysPrompt } from "@/data/daily-prompts";
import { topicSlug } from "@/data/topics";
import { readLightStreak, useLightStreak } from "@/hooks/use-light-streak";
import { todayLightCarryKey, todayLightCompletionKey } from "@/hooks/use-todays-light";
import { pin } from "@/theme/pin";
import { syncTodayWidget } from "@/widgets/sync-today";

const ORANGE = "#EC5800";
const WEB = process.env.EXPO_PUBLIC_WEB_URL ?? "https://www.forooms.co";

/**
 * Today on forooms: one prompt a day. Think it through, then post your take
 * or keep it to yourself. Either way counts toward the streak.
 *
 * The route keeps its old name so links and notifications still land here.
 */
export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const today = getTodaysPrompt();
  const [take, setTake] = useState("");
  const [complete, setComplete] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const stored = useLightStreak();
  // Set once today is recorded, so the celebration shows the fresh count.
  const [justEarned, setJustEarned] = useState<number | null>(null);
  const streakDays = justEarned ?? stored.days;
  const done = complete || stored.doneToday;
  const endCelebration = useCallback(() => setCelebrating(false), []);

  // Coming back later in the day shows what you wrote.
  useEffect(() => {
    AsyncStorage.getItem(todayLightCarryKey())
      .then((value) => {
        if (value) setTake((current) => current || value);
      })
      .catch(() => undefined);
  }, []);

  async function finish(andPost: boolean) {
    const text = take.trim();
    setComplete(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      await AsyncStorage.multiSet([
        [todayLightCompletionKey(), "true"],
        [todayLightCarryKey(), text],
      ]);
      setJustEarned((await readLightStreak()).days);
      void syncTodayWidget();
    } catch {
      setJustEarned(stored.doneToday ? stored.days : stored.days + 1);
    }
    if (andPost) {
      router.push({ pathname: "/create", params: { topic: today.topic, body: text } });
    } else {
      setCelebrating(true);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Today on forooms" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 40,
          gap: 28,
        }}
      >
        <View style={styles.prompt}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Topic: ${today.topic}`}
            hitSlop={8}
            onPress={() =>
              router.push({ pathname: "/topic/[id]", params: { id: topicSlug(today.topic) } })
            }
          >
            <Text style={styles.topic}>{today.topic}</Text>
          </Pressable>
          <Text selectable maxFontSizeMultiplier={1.4} style={styles.promptText}>
            {today.prompt}
          </Text>
          <Text style={styles.nudge}>{today.nudge}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share today's prompt"
            onPress={() => {
              Haptics.selectionAsync();
              Share.share({ message: `Today on forooms: ${today.prompt}\n\n${WEB}` });
            }}
            style={({ pressed }) => [styles.share, pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] }]}
          >
            <Icon icon={SentIcon} size={20} color={ORANGE} strokeWidth={1.8} />
            <Text style={styles.shareLabel}>Share this question</Text>
          </Pressable>
        </View>

        {done ? (
          <View style={styles.doneCard}>
            <Icon icon={CheckmarkCircle02Icon} size={32} color={ORANGE} strokeWidth={1.6} />
            <Text style={styles.doneTitle}>Done for today.</Text>
            <StreakBadge days={streakDays} />
            {take.trim() ? (
              <Text style={[styles.body, { textAlign: "center" }]}>{take.trim()}</Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`See what people are saying in ${today.topic}`}
              onPress={() =>
                router.push({ pathname: "/topic/[id]", params: { id: topicSlug(today.topic) } })
              }
              style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.buttonLabel}>See what people are saying</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: 16 }}>
            <Text style={styles.streakHint}>
              {stored.days > 0
                ? `${stored.days}-day streak. Today adds one more.`
                : "Answer today to start a streak."}
            </Text>

            <View style={styles.takeCard}>
              <AppTextInput
                multiline
                autoCapitalize="sentences"
                accessibilityLabel="Your take"
                value={take}
                onChangeText={setTake}
                placeholder="Your take…"
                placeholderTextColor={pin.muted}
                selectionColor={ORANGE}
                keyboardAppearance="dark"
                maxLength={1200}
                style={styles.input}
              />
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Post it"
              accessibilityState={{ disabled: !take.trim() }}
              disabled={!take.trim()}
              onPress={() => finish(true)}
              style={({ pressed }) => [
                styles.primary,
                { backgroundColor: take.trim() ? ORANGE : pin.fill },
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={[styles.buttonLabel, !take.trim() && { color: pin.muted }]}>
                Post it
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Keep it to myself"
              onPress={() => finish(false)}
              style={({ pressed }) => [styles.quiet, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.quietLabel}>Keep it to myself</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
      <LightIgnitionCelebration
        visible={celebrating}
        moment="daily"
        streak={streakDays}
        onFinished={endCelebration}
      />
    </View>
  );
}

/** The streak as a glowing orange dot. Never a scold: zero reads as a start. */
function StreakBadge({ days }: { days: number }) {
  return (
    <View
      accessible
      accessibilityLabel={days > 0 ? `${days}-day streak` : "Your streak starts today"}
      style={styles.streak}
    >
      <View style={styles.streakDot} />
      <Text style={styles.streakText}>
        {days > 1 ? `${days}-day streak` : days === 1 ? "Day one. A good start." : "Your streak starts today"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  prompt: { paddingTop: 24, gap: 14 },
  topic: { color: ORANGE, fontSize: 13, fontWeight: "600" },
  promptText: {
    color: pin.text,
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  nudge: { color: pin.muted, fontSize: 16, lineHeight: 24 },
  share: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 44,
    marginTop: 4,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: "rgba(236, 88, 0, 0.55)",
    backgroundColor: "rgba(236, 88, 0, 0.12)",
  },
  shareLabel: { color: "#FFB48A", fontSize: 16, fontWeight: "600" },
  body: { color: pin.muted, fontSize: 15, lineHeight: 22 },
  takeCard: {
    minHeight: 168,
    padding: 20,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  input: {
    minHeight: 128,
    color: pin.text,
    fontFamily: "GoogleSansFlex",
    fontSize: 16,
    lineHeight: 23,
    textAlignVertical: "top",
    padding: 0,
  },
  primary: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
  },
  quiet: { height: 44, alignItems: "center", justifyContent: "center" },
  quietLabel: { color: pin.muted, fontSize: 16, fontWeight: "500" },
  secondary: {
    height: 44,
    marginTop: 8,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  buttonLabel: { color: pin.text, fontSize: 17, fontWeight: "600" },
  doneCard: {
    padding: 24,
    alignItems: "center",
    gap: 10,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  streakHint: { color: pin.muted, fontSize: 13, lineHeight: 18 },
  streak: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: "rgba(236, 88, 0, 0.14)",
  },
  streakDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#FF8A4C",
    boxShadow: "0 0 6px #EC5800",
  },
  streakText: { color: "#FFB48A", fontSize: 13, fontWeight: "600" },
  doneTitle: { color: pin.text, fontSize: 22, fontWeight: "600", textAlign: "center" },
});
