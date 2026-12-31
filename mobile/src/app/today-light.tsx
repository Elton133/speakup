import { ArrowLeft01Icon, CheckmarkCircle02Icon, Fire02Icon, SentIcon } from "@hugeicons/core-free-icons";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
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
import { SERIF as SERIF_FACE } from "@/components/pin-grid";
import { goBack } from "@/lib/navigation";
import { fieldBox } from "@/theme/field";
import { getTodaysPrompt } from "@/data/daily-prompts";
import { topicSlug } from "@/data/topics";
import { readLightStreak, useLightStreak } from "@/hooks/use-light-streak";
import { todayLightCarryKey, todayLightCompletionKey } from "@/hooks/use-todays-light";
import { pin } from "@/theme/pin";
import { buttonLabel as BUTTON_LABEL } from "@/theme/type";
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
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => goBack()} style={styles.round}>
          <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <Text style={styles.barTitle}>today on forooms</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share today's prompt"
          hitSlop={8}
          onPress={() => {
            Haptics.selectionAsync();
            Share.share({ message: `Today on forooms: ${today.prompt}\n\n${WEB}` });
          }}
          style={styles.round}
        >
          <Icon icon={SentIcon} size={19} color={pin.text} strokeWidth={1.9} />
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 40,
          gap: 28,
        }}
      >
        {/* The day's prompt on the same warm gold as its card on Home. */}
        <View style={styles.prompt}>
          <Gold />
          <Text style={styles.sun} accessibilityElementsHidden importantForAccessibility="no">
            ☀️
          </Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Topic: ${today.topic}`}
            hitSlop={8}
            onPress={() => router.push({ pathname: "/topic/[id]", params: { id: topicSlug(today.topic) } })}
            style={styles.topicChip}
          >
            <Text style={styles.topic}>{today.topic.toLowerCase()}</Text>
          </Pressable>
          <Text selectable maxFontSizeMultiplier={1.4} style={styles.promptText}>
            {today.prompt}
          </Text>
          <Text style={styles.nudge}>{today.nudge}</Text>
          <View style={styles.streakChip}>
            <Icon icon={Fire02Icon} size={15} color={INK} strokeWidth={2} />
            <Text style={styles.streakChipText}>
              {streakDays > 0 ? `${streakDays}-day streak` : "start your streak today"}
            </Text>
          </View>
        </View>

        {done ? (
          <View style={styles.doneCard}>
            <View style={styles.doneMark}>
              <Icon icon={CheckmarkCircle02Icon} size={34} color="#FFFFFF" strokeWidth={1.8} />
            </View>
            <Text style={styles.doneTitle}>done for today ✨</Text>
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
              <Text style={[styles.buttonLabel, { color: "#000000" }]}>see what people are saying</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: 16 }}>
            <Text style={styles.label}>your take</Text>

            <View style={styles.takeCard}>
              <AppTextInput
                multiline
                autoCapitalize="sentences"
                accessibilityLabel="Your take"
                value={take}
                onChangeText={setTake}
                placeholder="think it through. a line or a page, both count."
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
                post it
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Keep it to myself"
              onPress={() => finish(false)}
              style={({ pressed }) => [styles.quiet, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.quietLabel}>keep it to myself</Text>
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

const INK = "#1A1205";

/** The warm gold gradient the Today card wears. */
function Gold() {
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="todayGoldHero" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFE58A" />
          <Stop offset="0.55" stopColor="#FFC94A" />
          <Stop offset="1" stopColor="#F59E1B" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#todayGoldHero)" />
    </Svg>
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
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  barTitle: { color: pin.text, fontSize: 19, fontFamily: "TitanOne", lineHeight: 25 },
  prompt: { marginTop: 8, padding: 22, gap: 14, borderRadius: 28, borderCurve: "continuous", overflow: "hidden", backgroundColor: "#FFC94A" },
  sun: { position: "absolute", right: -18, top: -22, fontSize: 120, opacity: 0.3 },
  topicChip: { alignSelf: "flex-start", height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: "center", backgroundColor: "rgba(26,18,5,0.12)" },
  topic: { color: INK, fontSize: 13, fontFamily: "TitanOne", lineHeight: 17 },
  promptText: { color: INK, fontSize: 28, lineHeight: 36, fontFamily: SERIF_FACE },
  nudge: { color: "rgba(26,18,5,0.72)", fontSize: 16, lineHeight: 23 },
  streakChip: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: "rgba(255,255,255,0.45)" },
  streakChipText: { color: INK, fontSize: 13, fontWeight: "800" },
  label: { color: pin.text, fontSize: 18, fontFamily: "TitanOne", lineHeight: 23 },
  body: { color: pin.muted, fontSize: 15, lineHeight: 22 },
  takeCard: { ...fieldBox, minHeight: 168, paddingVertical: 16, flexDirection: "column", alignItems: "stretch" },
  input: {
    minHeight: 128,
    color: pin.text,
    fontFamily: "GoogleSansFlex",
    fontSize: 17,
    lineHeight: 24,
    textAlignVertical: "top",
    padding: 0,
  },
  primary: { height: 52, alignItems: "center", justifyContent: "center", borderRadius: 26 },
  quiet: { height: 44, alignItems: "center", justifyContent: "center" },
  quietLabel: { color: pin.muted, fontSize: 16, fontWeight: "600" },
  secondary: {
    height: 44,
    marginTop: 8,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: "#FFFFFF",
  },
  buttonLabel: { ...BUTTON_LABEL, color: pin.text },
  doneCard: { padding: 24, alignItems: "center", gap: 12, borderRadius: 28, borderCurve: "continuous", backgroundColor: "#121212", borderWidth: 1, borderColor: "rgba(236,88,0,0.35)" },
  doneMark: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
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
  doneTitle: { color: pin.text, fontSize: 24, fontFamily: "TitanOne", lineHeight: 30, textAlign: "center" },
});
