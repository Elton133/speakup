/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Bookmark02Icon,
  CheckmarkCircle02Icon,
  Share08Icon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Share, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { LightIgnitionCelebration } from "@/components/light-ignition-celebration";
import { ScreenBackground } from "@/components/screen-background";
import { getTodayKey, getTodaysLight } from "@/data/daily-lights";
import { todayLightCarryKey, todayLightCompletionKey } from "@/hooks/use-todays-light";
import { radius, spacing, type, useColors, useTheme } from "@/theme";

const SAVED_KEY = "speakup.today-light.saved";
const STEP_LABELS = ["RECEIVE", "REFLECT", "CONSIDER", "CARRY"] as const;
type Step = 0 | 1 | 2 | 3;

const STEP_ENTER = FadeIn.duration(220).reduceMotion(ReduceMotion.System);
const STEP_EXIT = FadeOut.duration(120).reduceMotion(ReduceMotion.System);

export default function TodayLightScreen() {
  const c = useColors();
  const { shadows } = useTheme();
  const light = getTodaysLight();
  const [step, setStep] = useState<Step>(0);
  const [carry, setCarry] = useState("");
  const [completed, setCompleted] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(todayLightCompletionKey()),
      AsyncStorage.getItem(todayLightCarryKey()),
      AsyncStorage.getItem(SAVED_KEY),
    ]).then(([done, storedCarry, storedSaved]) => {
      setCompleted(done === "true");
      setCarry(storedCarry || "");
      const ids = storedSaved ? (JSON.parse(storedSaved) as string[]) : [];
      setSaved(ids.includes(light.id));
    });
  }, [light.id]);

  async function complete() {
    await Promise.all([
      AsyncStorage.setItem(todayLightCompletionKey(), "true"),
      AsyncStorage.setItem(todayLightCarryKey(), carry.trim()),
    ]);
    setCelebrating(true);
  }

  function advance() {
    if (step === 3) {
      complete();
      return;
    }
    Haptics.selectionAsync();
    setStep((current) => Math.min(3, current + 1) as Step);
  }

  function goBack() {
    Haptics.selectionAsync();
    setStep((current) => Math.max(0, current - 1) as Step);
  }

  async function toggleSaved() {
    const stored = await AsyncStorage.getItem(SAVED_KEY);
    const ids = stored ? (JSON.parse(stored) as string[]) : [];
    const next = saved ? ids.filter((id) => id !== light.id) : [...new Set([...ids, light.id])];
    await AsyncStorage.setItem(SAVED_KEY, JSON.stringify(next));
    setSaved(!saved);
    Haptics.selectionAsync();
  }

  async function shareLight() {
    await Share.share({
      message: `${light.scripture}\n— ${light.reference}\n\n${light.reflection}\n\nCarry this: ${light.action}\n\nSpeakUp · Truth unscripted`,
    });
  }

  const finishCelebration = useCallback(() => {
    setCelebrating(false);
    setCompleted(true);
    setReviewing(false);
  }, []);

  const showCompletion = completed && !reviewing;

  return (
    <ScreenBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={{
          flexGrow: 1,
          padding: spacing.md,
          paddingBottom: spacing.xxl,
          gap: spacing.lg,
        }}
      >
        <View
          style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
        >
          <View style={{ gap: spacing.xs }}>
            <Text style={[type.caption, { color: c.signal, fontWeight: "700", letterSpacing: 1 }]}>
              {showCompletion ? "LIGHT RECEIVED" : `STEP ${step + 1} OF 4`}
            </Text>
            <Text selectable style={[type.caption, { color: c.grey }]}>
              {showCompletion ? getTodayKey() : "One minute. No rush."}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <IconAction
              label={saved ? "Remove from saved" : "Save today’s light"}
              icon={Bookmark02Icon}
              active={saved}
              onPress={toggleSaved}
            />
            <IconAction label="Share today’s light" icon={Share08Icon} onPress={shareLight} />
          </View>
        </View>

        <View
          style={{
            minHeight: 264,
            overflow: "hidden",
            borderRadius: radius.lg,
            borderCurve: "continuous",
            backgroundColor: c.fill,
            borderWidth: 1,
            borderColor: c.line,
            boxShadow: shadows.raised,
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              width: 220,
              height: 220,
              right: -8,
              top: 12,
              borderRadius: 110,
              backgroundColor: showCompletion
                ? "rgba(255, 168, 55, 0.2)"
                : "rgba(255, 255, 255, 0.04)",
              boxShadow: showCompletion ? "0 0 70px rgba(255, 145, 34, 0.4)" : "none",
            }}
          />
          <View style={{ width: "54%", padding: spacing.lg, gap: spacing.sm, zIndex: 2 }}>
            <Text style={[type.caption, { color: c.ember, fontWeight: "700", letterSpacing: 1 }]}>
              TODAY’S LIGHT
            </Text>
            <Text
              selectable
              style={{
                color: c.onFill,
                fontFamily: "Flexing",
                fontSize: 32,
                lineHeight: 35,
              }}
            >
              {showCompletion ? "Carry it into the world." : `${STEP_LABELS[step].toLowerCase()}.`}
            </Text>
            <Text selectable style={[type.caption, { color: c.grey }]}>
              {light.reference} · KJV
            </Text>
          </View>
          <Image
            alt={showCompletion ? "A glowing lantern held high" : "A lantern waiting to be lit"}
            source={require("@/assets/illustrations/light-streak-3d.png")}
            contentFit="contain"
            style={{
              position: "absolute",
              width: 172,
              height: 266,
              right: -2,
              bottom: -8,
              opacity: showCompletion ? 1 : 0.38 + step * 0.14,
            }}
          />
        </View>

        {showCompletion ? (
          <CompletionPanel
            carry={carry}
            onReturn={() => router.back()}
            onReadAgain={() => {
              setStep(0);
              setReviewing(true);
            }}
          />
        ) : (
          <>
            <Progress step={step} />
            <Animated.View key={step} entering={STEP_ENTER} exiting={STEP_EXIT}>
              <StepPanel step={step} carry={carry} onCarryChange={setCarry} />
            </Animated.View>

            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {step > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous step"
                  onPress={goBack}
                  style={({ pressed }) => ({
                    width: 56,
                    minHeight: 56,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: radius.full,
                    backgroundColor: c.white,
                    borderWidth: 1,
                    borderColor: c.line,
                    opacity: pressed ? 0.65 : 1,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  })}
                >
                  <Icon icon={ArrowLeft01Icon} size={20} color={c.ink} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={advance}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 56,
                  paddingHorizontal: spacing.lg,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  borderRadius: radius.full,
                  backgroundColor: c.fill,
                  opacity: pressed ? 0.75 : 1,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                })}
              >
                <Text style={{ color: c.onFill, fontSize: 15, fontWeight: "700" }}>
                  {step === 3 ? "Light today’s lamp" : "Continue"}
                </Text>
                <Icon icon={ArrowRight01Icon} size={19} color={c.onFill} />
              </Pressable>
            </View>
          </>
        )}

        <Text selectable style={[type.caption, { color: c.grey, textAlign: "center" }]}>
          SpeakUp · Truth unscripted
        </Text>
      </ScrollView>
      <LightIgnitionCelebration visible={celebrating} onFinished={finishCelebration} />
    </ScreenBackground>
  );
}

function Progress({ step }: { step: Step }) {
  const c = useColors();
  return (
    <View
      accessibilityLabel={`Step ${step + 1} of 4`}
      style={{ flexDirection: "row", gap: spacing.sm }}
    >
      {STEP_LABELS.map((label, index) => (
        <View key={label} style={{ flex: 1, gap: spacing.xs }}>
          <View
            style={{
              height: 4,
              borderRadius: radius.full,
              backgroundColor: index <= step ? c.signal : c.line,
            }}
          />
          <Text
            numberOfLines={1}
            style={[
              type.caption,
              { color: index === step ? c.ink : c.grey, fontSize: 10, textAlign: "center" },
            ]}
          >
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

function StepPanel({
  step,
  carry,
  onCarryChange,
}: {
  step: Step;
  carry: string;
  onCarryChange: (value: string) => void;
}) {
  const c = useColors();
  const { shadows } = useTheme();
  const light = getTodaysLight();
  const labels = ["A WORD FOR TODAY", "SIT WITH THIS", "ASK YOURSELF", "TAKE IT WITH YOU"];

  return (
    <View
      style={{
        minHeight: 280,
        padding: spacing.lg,
        justifyContent: "space-between",
        gap: spacing.xl,
        borderRadius: radius.lg,
        borderCurve: "continuous",
        backgroundColor: step === 2 ? c.noticeHighlight : c.white,
        borderWidth: 1,
        borderColor: c.line,
        boxShadow: shadows.card,
      }}
    >
      <View style={{ gap: spacing.lg }}>
        <Text style={[type.caption, { color: c.signal, fontWeight: "700", letterSpacing: 1 }]}>
          {String(step + 1).padStart(2, "0")} · {labels[step]}
        </Text>

        {step === 0 ? (
          <>
            <Text
              selectable
              style={{
                color: c.ink,
                fontFamily: "GoogleSansFlex",
                fontSize: 27,
                lineHeight: 37,
                fontWeight: "600",
              }}
            >
              “{light.scripture}”
            </Text>
            <Text selectable style={[type.caption, { color: c.grey, fontWeight: "700" }]}>
              {light.reference.toUpperCase()} · KJV
            </Text>
          </>
        ) : null}

        {step === 1 ? (
          <Text selectable style={[type.body, { color: c.charcoal, fontSize: 20, lineHeight: 31 }]}>
            {light.reflection}
          </Text>
        ) : null}

        {step === 2 ? (
          <Text
            selectable
            style={{
              color: c.ink,
              fontFamily: "GoogleSansFlex",
              fontSize: 25,
              lineHeight: 35,
              fontWeight: "600",
            }}
          >
            {light.question}
          </Text>
        ) : null}

        {step === 3 ? (
          <>
            <Text
              selectable
              style={[type.body, { color: c.ink, fontSize: 19, lineHeight: 29, fontWeight: "600" }]}
            >
              {light.action}
            </Text>
            <TextInput
              value={carry}
              onChangeText={onCarryChange}
              maxLength={180}
              multiline
              placeholder="One sentence you want to carry today…"
              placeholderTextColor={c.grey}
              style={[
                type.input,
                {
                  minHeight: 112,
                  padding: spacing.md,
                  color: c.ink,
                  textAlignVertical: "top",
                  borderRadius: radius.md,
                  borderCurve: "continuous",
                  backgroundColor: c.surfaceMuted,
                  borderWidth: 1,
                  borderColor: c.line,
                },
              ]}
            />
          </>
        ) : null}
      </View>
      <Text style={[type.caption, { color: c.grey }]}>
        Take your time. There is nothing to perform.
      </Text>
    </View>
  );
}

function CompletionPanel({
  carry,
  onReturn,
  onReadAgain,
}: {
  carry: string;
  onReturn: () => void;
  onReadAgain: () => void;
}) {
  const c = useColors();
  return (
    <View
      style={{
        padding: spacing.lg,
        gap: spacing.lg,
        borderRadius: radius.lg,
        borderCurve: "continuous",
        backgroundColor: c.noticeHighlight,
        borderWidth: 1,
        borderColor: c.line,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon icon={CheckmarkCircle02Icon} size={26} color={c.signal} />
        <Text selectable style={{ flex: 1, color: c.ink, fontSize: 20, fontWeight: "600" }}>
          Today’s light is with you.
        </Text>
      </View>
      {carry ? (
        <View
          style={{
            padding: spacing.md,
            gap: spacing.sm,
            borderRadius: radius.md,
            borderCurve: "continuous",
            backgroundColor: c.white,
            borderWidth: 1,
            borderColor: c.line,
          }}
        >
          <Text style={[type.caption, { color: c.signal, fontWeight: "700", letterSpacing: 1 }]}>
            WHAT YOU’RE CARRYING
          </Text>
          <Text selectable style={[type.body, { color: c.ink, fontSize: 18, lineHeight: 27 }]}>
            {carry}
          </Text>
        </View>
      ) : null}
      <Text selectable style={[type.body, { color: c.charcoal }]}>
        You do not need to keep scrolling. Let the truth become visible in how you live today.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onReturn}
        style={({ pressed }) => ({
          minHeight: 54,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: radius.full,
          backgroundColor: c.fill,
          opacity: pressed ? 0.72 : 1,
        })}
      >
        <Text style={{ color: c.onFill, fontWeight: "700" }}>Return home</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onReadAgain} style={{ padding: spacing.sm }}>
        <Text style={{ color: c.ink, fontWeight: "700", textAlign: "center" }}>Read it again</Text>
      </Pressable>
    </View>
  );
}

function IconAction({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: Parameters<typeof Icon>[0]["icon"];
  active?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.full,
        backgroundColor: active ? c.highlight : c.white,
        borderWidth: 1,
        borderColor: active ? c.ember : c.line,
        opacity: pressed ? 0.65 : 1,
        transform: [{ scale: pressed ? 0.95 : 1 }],
      })}
    >
      <Icon icon={icon} size={18} color={active ? c.ember : c.charcoal} />
    </Pressable>
  );
}
