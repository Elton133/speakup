/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Image as RNImage, Pressable, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { LightIgnitionCelebration } from "@/components/light-ignition-celebration";
import { darkColors, radius, spacing, type } from "@/theme";

export const ONBOARDED_KEY = "speakup.onboarded";
// Keep the full onboarding available on every fresh development launch while
// retaining one-time onboarding behavior in release builds.
const REPLAY_ONBOARDING_IN_DEVELOPMENT = true;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/**
 * Five commitments, in the order someone needs them before they will speak.
 *
 * The register is the app's own — declarative, Scripture-shaped, doer-of-the-word.
 * SpeakUp is about bearing witness and living truth out, so this must not read
 * as a wellbeing app: no "you don't have to be fine", no invitations to disclose.
 */
const STEPS = [
  {
    marker: "MATTHEW 5:14–16",
    title: "You are the light.",
    body: "Jesus did not call us to hide. SpeakUp exists so truth can be seen, heard, and lived in the open.",
  },
  {
    marker: "TRUTH, UNSCRIPTED",
    title: "Remove the smokescreen.",
    body: "Bring honest questions, tested convictions, and the truth you have found—without performance or religious polish.",
  },
  {
    marker: "2 TIMOTHY 3:16",
    title: "Scripture is our ground.",
    body: "Thoughts may begin the conversation, but God’s Word anchors it. Read it, reference it, and carry it into your day.",
  },
  {
    marker: "ONE BODY",
    title: "Do not walk alone.",
    body: "Find believers willing to listen, reason, encourage, and answer with grace. You may use your name or remain anonymous.",
  },
  {
    marker: "BEYOND THE WALLS",
    title: "Let the world encounter it.",
    body: "Our faith must become visible service. Speak the truth here, then carry the love of Christ into streets, homes, and communities.",
  },
];

/**
 * Fades the foot of the photograph into the black below it. Banded rather than
 * a real gradient because no gradient library is installed, and kept to the
 * bottom of the image so it never dims the lantern itself.
 */
function EdgeFade() {
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "42%" }}
    >
      {Array.from({ length: 14 }).map((_, i) => (
        <View
          key={i}
          style={{ flex: 1, backgroundColor: `rgba(0,0,0,${((i / 13) ** 1.4).toFixed(3)})` }}
        />
      ))}
    </View>
  );
}

/**
 * Rendered INSTEAD of the navigator on first launch, so there is no routing
 * timing to get wrong and no way to land in the app behind it.
 *
 * The lantern photograph carries its own light, so brightness IS the progress:
 * the scene lifts out of the dark as each commitment is read. No synthetic glow.
 */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [igniting, setIgniting] = useState(false);
  const reducedMotion = useReducedMotion();
  const light = useSharedValue(0);
  const copy = useSharedValue(1);

  const last = step === STEPS.length - 1;
  const progress = step / (STEPS.length - 1);

  useEffect(() => {
    light.set(withTiming(progress, { duration: reducedMotion ? 0 : 780, easing: EASE_OUT }));
  }, [progress, light, reducedMotion]);

  const sceneStyle = useAnimatedStyle(() => ({
    opacity: 0.34 + light.get() * 0.66,
    transform: [{ scale: reducedMotion ? 1 : 1.08 - light.get() * 0.08 }],
  }));
  const copyStyle = useAnimatedStyle(() => ({
    opacity: copy.get(),
    transform: [{ translateY: reducedMotion ? 0 : (1 - copy.get()) * 10 }],
  }));

  const advance = useCallback(() => {
    if (last) {
      setIgniting(true);
      return;
    }
    Haptics.selectionAsync();
    // Only the words change between beats; the light does the moving.
    copy.set(
      withTiming(0, { duration: reducedMotion ? 0 : 150 }, () => {
        copy.set(withTiming(1, { duration: reducedMotion ? 0 : 280, easing: EASE_OUT }));
      }),
    );
    setStep((current) => current + 1);
  }, [last, copy, reducedMotion]);

  const current = STEPS[step];

  return (
    <View style={{ flex: 1, backgroundColor: "#000000" }}>
      <StatusBar style="light" />

      {/* The photograph gets its own upper stage: the source is landscape, so
          full-bleed on a phone crops the lantern out of view entirely. */}
      <View style={{ height: "58%", overflow: "hidden" }}>
        <Animated.View style={[{ flex: 1 }, sceneStyle]}>
          <RNImage
            accessibilityIgnoresInvertColors
            accessibilityLabel="A hand carrying a lit lantern through the dark"
            source={require("@/assets/brand/carry-the-light.png")}
            resizeMode="cover"
            style={{ width: "100%", height: "100%" }}
          />
        </Animated.View>
        <EdgeFade />
      </View>

      <View style={{ flex: 1 }} />

      <Animated.View
        style={[
          { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.md },
          copyStyle,
        ]}
      >
        <Text
          style={{
            color: darkColors.ember,
            fontSize: 11,
            lineHeight: 15,
            fontWeight: "700",
            letterSpacing: 1.4,
          }}
        >
          {current.marker}
        </Text>
        <Text
          selectable
          accessibilityRole="header"
          style={{
            fontFamily: "Flexing",
            color: darkColors.ink,
            fontSize: 34,
            lineHeight: 40,
            letterSpacing: -0.4,
          }}
        >
          {current.title}
        </Text>
        <Text selectable style={[type.body, { color: darkColors.charcoal, lineHeight: 26 }]}>
          {current.body}
        </Text>
      </Animated.View>

      <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={last ? "Light the lamp and enter SpeakUp" : "Continue"}
          onPress={advance}
          style={({ pressed }) => ({
            minHeight: 56,
            borderRadius: radius.full,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: last ? darkColors.ember : "rgba(255,255,255,.10)",
            borderWidth: 1,
            borderColor: last ? darkColors.ember : "rgba(255,255,255,.22)",
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text
            style={{
              color: last ? "#1A1409" : darkColors.ink,
              fontWeight: "800",
              fontSize: 15,
            }}
          >
            {last ? "Light the lamp" : "Continue"}
          </Text>
        </Pressable>

        {!last ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip the introduction"
            onPress={onDone}
            hitSlop={10}
            style={{ minHeight: 40, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={[type.caption, { color: darkColors.grey }]}>Skip</Text>
          </Pressable>
        ) : (
          <View style={{ minHeight: 40 }} />
        )}
      </View>

      <LightIgnitionCelebration visible={igniting} moment="onboarding" onFinished={onDone} />
    </View>
  );
}

/** null while the stored flag is still being read, so nothing flashes. */
export function useOnboarded() {
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(ONBOARDED_KEY)
      .then((value) => {
        if (!cancelled)
          setOnboarded(__DEV__ && REPLAY_ONBOARDING_IN_DEVELOPMENT ? false : value === "1");
      })
      // If storage is unreadable, do not trap the person on the intro.
      .catch(() => {
        if (!cancelled) setOnboarded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const complete = useCallback(() => {
    setOnboarded(true);
    AsyncStorage.setItem(ONBOARDED_KEY, "1").catch(() => {});
  }, []);
  return { onboarded, complete };
}
