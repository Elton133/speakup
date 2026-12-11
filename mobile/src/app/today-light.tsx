import { Bookmark02Icon, CheckmarkCircle02Icon, SentIcon } from "@hugeicons/core-free-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { AppTextInput } from "@/components/app-text-input";
import { Icon } from "@/components/icon";
import { LightIgnitionCelebration } from "@/components/light-ignition-celebration";
import { PinHeader } from "@/components/pin-ui";
import { useToast } from "@/components/toast";
import { readLightStreak, useLightStreak } from "@/hooks/use-light-streak";
import { todayLightCarryKey, todayLightCompletionKey } from "@/hooks/use-todays-light";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const steps = ["Receive", "Reflect", "Carry"] as const;

export default function TodayLightScreen() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [reflection, setReflection] = useState("");
  const [saved, setSaved] = useState(false);
  const [complete, setComplete] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const stored = useLightStreak();
  // Set once today is recorded, so the celebration shows the fresh count.
  const [justEarned, setJustEarned] = useState<number | null>(null);
  const streakDays = justEarned ?? stored.days;
  const endCelebration = useCallback(() => setCelebrating(false), []);

  function next() {
    if (step === 2) {
      setComplete(true);
      setCelebrating(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // `use-todays-light` has defined these keys since it was written and
      // nothing ever wrote them, so the completion state it reads was always
      // false. Without this the celebration fires over nothing being recorded.
      AsyncStorage.multiSet([
        [todayLightCompletionKey(), "true"],
        [todayLightCarryKey(), reflection.trim()],
      ])
        .then(readLightStreak)
        .then((value) => setJustEarned(value.days))
        .catch(() => setJustEarned(stored.doneToday ? stored.days : stored.days + 1));
    } else {
      setStep((value) => value + 1);
      Haptics.selectionAsync();
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="Today’s light" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 40,
          gap: 28,
        }}
      >
        {/* The verse */}
        <View style={styles.verse}>
          <Text style={styles.reference}>Matthew 5:16</Text>
          <Text selectable maxFontSizeMultiplier={1.4} style={styles.verseText}>
            “Let your light shine before others.”
          </Text>
          <Text style={styles.gloss}>
            Not for applause. So that something good becomes visible and someone else remembers what
            is possible.
          </Text>
          <View style={styles.verseActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={saved ? "Remove from saved" : "Save this light"}
              hitSlop={8}
              onPress={() => {
                setSaved((value) => !value);
                Haptics.selectionAsync();
              }}
            >
              <Icon
                icon={Bookmark02Icon}
                size={24}
                color={pin.text}
                strokeWidth={1.6}
                filled={saved}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Share this light"
              hitSlop={8}
              onPress={() =>
                Share.share({
                  message:
                    "Let your light shine before others. — Matthew 5:16\n\nShared from SpeakUp",
                })
              }
            >
              <Icon icon={SentIcon} size={24} color={pin.text} strokeWidth={1.6} />
            </Pressable>
          </View>
        </View>

        {complete ? (
          <View style={styles.doneCard}>
            <Icon icon={CheckmarkCircle02Icon} size={32} color={ORANGE} strokeWidth={1.6} />
            <Text style={styles.doneTitle}>Carry it gently.</Text>
            <StreakBadge days={streakDays} />
            <Text style={[styles.body, { textAlign: "center" }]}>
              {reflection || "Let one useful act make the light visible today."}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Done for today"
              onPress={() =>
                toast({
                  title: "Light received",
                  detail: "Your reflection is saved.",
                  tone: "success",
                })
              }
              style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.75 }]}
            >
              <Text style={styles.buttonLabel}>Done for today</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: 16 }}>
            <Text style={styles.streakHint}>
              {stored.doneToday
                ? `${stored.days}-day streak. You’re all set for today.`
                : stored.days > 0
                  ? `${stored.days}-day streak. Today adds one more.`
                  : "Finish today to start a streak. One day is a good start."}
            </Text>
            <View style={styles.segments} accessibilityRole="tablist">
              {steps.map((item, index) => {
                const on = step === index;
                return (
                  <Pressable
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={item}
                    key={item}
                    onPress={() => setStep(index)}
                    style={[styles.segment, on && { backgroundColor: pin.fill }]}
                  >
                    <Text style={[styles.segmentLabel, { color: on ? pin.text : pin.muted }]}>
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.stepCard}>
              {step === 0 ? (
                <>
                  <Text style={styles.stepTitle}>Notice the invitation.</Text>
                  <Text style={styles.body}>
                    Your light is not a performance. It is the good you make visible in ordinary
                    places.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.stepTitle}>
                    {step === 1 ? "What feels alive here?" : "What will you carry?"}
                  </Text>
                  <AppTextInput
                    multiline
                    autoCapitalize="sentences"
                    accessibilityLabel="Your reflection"
                    value={reflection}
                    onChangeText={setReflection}
                    placeholder={
                      step === 1
                        ? "A thought, tension or honest question…"
                        : "One small action for today…"
                    }
                    placeholderTextColor={pin.muted}
                    selectionColor={ORANGE}
                    keyboardAppearance="dark"
                    style={styles.input}
                  />
                </>
              )}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={step === 2 ? "Carry this light" : "Continue"}
              onPress={next}
              style={({ pressed }) => [styles.primary, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.buttonLabel}>{step === 2 ? "Carry this light" : "Continue"}</Text>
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

/** The streak as a glowing orange light. Never a scold: zero reads as a start. */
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
  verse: { paddingTop: 24, gap: 14 },
  reference: { color: ORANGE, fontSize: 13, fontWeight: "600" },
  verseText: {
    color: pin.text,
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  verseActions: { flexDirection: "row", gap: 24, paddingTop: 4 },
  gloss: { color: pin.muted, fontSize: 16, lineHeight: 24 },
  body: { color: pin.muted, fontSize: 15, lineHeight: 22 },
  segments: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  segment: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderCurve: "continuous",
  },
  segmentLabel: { fontSize: 15, fontWeight: "500" },
  stepCard: {
    minHeight: 168,
    padding: 20,
    gap: 10,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  stepTitle: { color: pin.text, fontSize: 20, lineHeight: 26, fontWeight: "600" },
  input: {
    minHeight: 96,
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
    backgroundColor: ORANGE,
  },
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
