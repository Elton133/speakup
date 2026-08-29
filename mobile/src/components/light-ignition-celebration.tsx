/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { radius, spacing } from "@/theme";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function LightIgnitionCelebration({
  visible,
  onFinished,
  moment = "daily",
}: {
  visible: boolean;
  onFinished: () => void;
  moment?: "daily" | "onboarding";
}) {
  const reducedMotion = useReducedMotion();
  const backdrop = useSharedValue(0);
  const matchProgress = useSharedValue(0);
  const spark = useSharedValue(0);
  const lamp = useSharedValue(0);
  const glow = useSharedValue(0);
  const message = useSharedValue(0);

  useEffect(() => {
    if (!visible) return;

    if (reducedMotion) {
      backdrop.set(withTiming(1, { duration: 180 }));
      lamp.set(withTiming(1, { duration: 240 }));
      glow.set(withTiming(1, { duration: 300 }));
      message.set(withDelay(180, withTiming(1, { duration: 200 })));
    } else {
      backdrop.set(withTiming(1, { duration: 180, easing: EASE_OUT }));
      matchProgress.set(withDelay(130, withTiming(1, { duration: 520, easing: EASE_OUT })));
      spark.set(
        withDelay(
          580,
          withSequence(
            withTiming(1, { duration: 90, easing: EASE_OUT }),
            withTiming(0, { duration: 260 }),
          ),
        ),
      );
      glow.set(withDelay(620, withTiming(1, { duration: 720, easing: EASE_OUT })));
      lamp.set(withDelay(650, withTiming(1, { duration: 520, easing: EASE_OUT })));
      message.set(withDelay(1180, withTiming(1, { duration: 380, easing: EASE_OUT })));
    }

    const hapticTimer = setTimeout(
      () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
      reducedMotion ? 180 : 650,
    );
    const finishTimer = setTimeout(onFinished, reducedMotion ? 1400 : 2700);

    return () => {
      clearTimeout(hapticTimer);
      clearTimeout(finishTimer);
    };
  }, [backdrop, glow, lamp, matchProgress, message, onFinished, reducedMotion, spark, visible]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.get() }));
  const matchStyle = useAnimatedStyle(() => ({
    opacity: 1 - matchProgress.get() * 0.2,
    transform: [
      { translateX: -190 + matchProgress.get() * 188 },
      { translateY: 54 - matchProgress.get() * 32 },
      { rotate: `${-16 + matchProgress.get() * 25}deg` },
    ],
  }));
  const sparkStyle = useAnimatedStyle(() => ({
    opacity: spark.get(),
    transform: [{ scale: 0.9 + spark.get() * 0.55 }],
  }));
  const lampStyle = useAnimatedStyle(() => ({
    opacity: 0.2 + lamp.get() * 0.8,
    transform: [{ translateY: 8 - lamp.get() * 8 }, { scale: 0.96 + lamp.get() * 0.04 }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.get(),
    transform: [{ scale: 0.9 + glow.get() * 0.28 }],
  }));
  const messageStyle = useAnimatedStyle(() => ({
    opacity: message.get(),
    transform: [{ translateY: reducedMotion ? 0 : 12 - message.get() * 12 }],
  }));

  if (!visible) return null;

  return (
    <Animated.View
      accessibilityViewIsModal
      accessibilityLabel="Today’s light has been received"
      style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}
    >
      <View style={styles.stage}>
        <Animated.View style={[styles.glow, glowStyle]} />
        {!reducedMotion ? (
          <Animated.View style={[styles.match, matchStyle]}>
            <Animated.View style={[styles.matchFlame, sparkStyle]} />
            <View style={styles.matchHead} />
            <View style={styles.matchStem} />
          </Animated.View>
        ) : null}
        <Animated.View style={[styles.spark, sparkStyle]} />
        <Animated.View style={[styles.lamp, lampStyle]}>
          <Image
            alt="A glowing lantern held high"
            source={require("@/assets/illustrations/light-streak-3d.png")}
            contentFit="contain"
            style={styles.lampImage}
          />
        </Animated.View>
      </View>

      <Animated.View style={[styles.copy, messageStyle]}>
        <Text style={styles.eyebrow}>
          {moment === "onboarding" ? "MATTHEW 5:16" : "TODAY’S LIGHT"}
        </Text>
        <Text selectable style={styles.title}>
          {moment === "onboarding" ? "Now, let your light shine." : "Carry it into the world."}
        </Text>
        <Text selectable style={styles.body}>
          {moment === "onboarding"
            ? "Speak the truth. Stand on Scripture. Carry the love of Christ beyond the walls."
            : "What you received becomes light when you live it."}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    zIndex: 100,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    backgroundColor: "rgba(12, 10, 8, 0.96)",
  },
  stage: {
    width: 300,
    height: 390,
    alignItems: "center",
    justifyContent: "center",
  },
  glow: {
    position: "absolute",
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: "rgba(255, 169, 53, 0.32)",
    boxShadow: "0 0 80px rgba(255, 142, 31, 0.65)",
  },
  lamp: {
    width: 230,
    height: 380,
  },
  lampImage: {
    width: "100%",
    height: "100%",
  },
  match: {
    position: "absolute",
    left: 128,
    top: 184,
    zIndex: 4,
    width: 130,
    height: 18,
    flexDirection: "row",
    alignItems: "center",
  },
  matchHead: {
    width: 18,
    height: 13,
    borderRadius: 9,
    backgroundColor: "#7A251A",
    boxShadow: "0 0 12px rgba(242, 99, 38, 0.8)",
  },
  matchFlame: {
    position: "absolute",
    zIndex: 2,
    left: -3,
    top: -13,
    width: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: "#FFD45C",
    boxShadow: "0 0 24px rgba(255, 155, 35, 0.95)",
  },
  matchStem: {
    flex: 1,
    height: 5,
    marginLeft: -2,
    borderRadius: radius.full,
    backgroundColor: "#E4B777",
  },
  spark: {
    position: "absolute",
    zIndex: 5,
    top: 178,
    left: 146,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#FFF2A8",
    boxShadow: "0 0 28px #FFB22E",
  },
  copy: {
    alignItems: "center",
    gap: spacing.sm,
    marginTop: -30,
  },
  eyebrow: {
    color: "#F0A23B",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  title: {
    color: "#FFFFFF",
    fontFamily: "Flexing",
    fontSize: 30,
    lineHeight: 35,
    textAlign: "center",
  },
  body: {
    maxWidth: 280,
    color: "rgba(255,255,255,0.68)",
    fontFamily: "GoogleSansFlex",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
});
