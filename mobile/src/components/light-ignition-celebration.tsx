import * as Haptics from "expo-haptics";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { socialSpacing } from "@/theme/social";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ORANGE = "#EC5800";
const RAYS = 12;

/** One short beam flying out from the centre. */
function Ray({ index, burst }: { index: number; burst: SharedValue<number> }) {
  const angle = (360 / RAYS) * index;
  const style = useAnimatedStyle(() => {
    const t = burst.get();
    return {
      opacity: t <= 0 || t >= 1 ? 0 : 1 - t,
      transform: [
        { rotate: `${angle}deg` },
        { translateY: -(46 + t * 74) },
        { scaleY: 0.6 + (1 - t) * 0.6 },
      ],
    };
  });
  return <Animated.View style={[styles.ray, style]} />;
}

/**
 * The moment a day's light is received: a small spark swells into a warm
 * orange light, a ring and rays burst outward, then the copy (and the streak,
 * when given) rises in. Reduce Motion fades it all in instead.
 */
export function LightIgnitionCelebration({
  visible,
  onFinished,
  moment = "daily",
  streak,
}: {
  visible: boolean;
  onFinished: () => void;
  moment?: "daily" | "onboarding";
  /** Consecutive days, shown under the copy on the daily moment. */
  streak?: number;
}) {
  const reducedMotion = useReducedMotion();
  const backdrop = useSharedValue(0);
  const core = useSharedValue(0);
  const glow = useSharedValue(0);
  const ring = useSharedValue(0);
  const burst = useSharedValue(0);
  const message = useSharedValue(0);

  useEffect(() => {
    if (!visible) return;

    if (reducedMotion) {
      backdrop.set(withTiming(1, { duration: 180 }));
      core.set(withTiming(1, { duration: 240 }));
      glow.set(withTiming(1, { duration: 300 }));
      message.set(withDelay(180, withTiming(1, { duration: 200 })));
    } else {
      backdrop.set(withTiming(1, { duration: 180, easing: EASE_OUT }));
      core.set(
        withDelay(
          160,
          withSequence(
            withTiming(0.35, { duration: 260, easing: EASE_OUT }),
            withSpring(1, { damping: 9, stiffness: 180, mass: 0.7 }),
          ),
        ),
      );
      glow.set(withDelay(420, withTiming(1, { duration: 720, easing: EASE_OUT })));
      ring.set(withDelay(430, withTiming(1, { duration: 700, easing: EASE_OUT })));
      burst.set(withDelay(430, withTiming(1, { duration: 620, easing: EASE_OUT })));
      message.set(withDelay(900, withTiming(1, { duration: 380, easing: EASE_OUT })));
    }

    const hapticTimer = setTimeout(
      () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
      reducedMotion ? 180 : 440,
    );
    const finishTimer = setTimeout(onFinished, reducedMotion ? 1600 : 2900);

    return () => {
      clearTimeout(hapticTimer);
      clearTimeout(finishTimer);
    };
  }, [backdrop, burst, core, glow, message, onFinished, reducedMotion, ring, visible]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.get() }));
  const coreStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, core.get() * 2),
    transform: [{ scale: 0.2 + core.get() * 0.8 }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.get(),
    transform: [{ scale: 0.6 + glow.get() * 0.5 }],
  }));
  const ringStyle = useAnimatedStyle(() => {
    const t = ring.get();
    return {
      opacity: t <= 0 || t >= 1 ? 0 : 0.8 * (1 - t),
      transform: [{ scale: 0.5 + t * 1.6 }],
    };
  });
  const messageStyle = useAnimatedStyle(() => ({
    opacity: message.get(),
    transform: [{ translateY: reducedMotion ? 0 : 12 - message.get() * 12 }],
  }));

  if (!visible) return null;

  const daily = moment === "daily";
  const streakLine =
    streak && streak > 1
      ? `${streak}-day streak. Nicely done.`
      : streak === 1
        ? "Day one of your streak."
        : null;

  return (
    <Animated.View
      accessibilityViewIsModal
      accessibilityLabel={
        daily
          ? `Today’s light has been received.${streakLine ? ` ${streakLine}` : ""}`
          : "Let your light shine."
      }
      style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}
    >
      <View style={styles.stage}>
        <Animated.View style={[styles.glow, glowStyle]} />
        <Animated.View style={[styles.ring, ringStyle]} />
        {!reducedMotion
          ? Array.from({ length: RAYS }, (_, i) => <Ray key={i} index={i} burst={burst} />)
          : null}
        <Animated.View style={[styles.core, coreStyle]}>
          <View style={styles.coreHot} />
        </Animated.View>
      </View>

      <Animated.View style={[styles.copy, messageStyle]}>
        <Text style={styles.eyebrow}>{daily ? "TODAY’S LIGHT" : "MATTHEW 5:16"}</Text>
        <Text selectable style={styles.title}>
          {daily ? "Carry it into the world." : "Now, let your light shine."}
        </Text>
        <Text selectable style={styles.body}>
          {daily
            ? "What you received becomes light when you live it."
            : "Speak the truth. Stand on Scripture. Carry the love of Christ beyond the walls."}
        </Text>
        {daily && streakLine ? (
          <View style={styles.streak}>
            <View style={styles.streakDot} />
            <Text style={styles.streakText}>{streakLine}</Text>
          </View>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    zIndex: 100,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: socialSpacing.xl,
    backgroundColor: "rgba(12, 10, 8, 0.96)",
  },
  stage: {
    width: 300,
    height: 300,
    alignItems: "center",
    justifyContent: "center",
  },
  glow: {
    position: "absolute",
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: "rgba(236, 88, 0, 0.28)",
    boxShadow: "0 0 90px rgba(236, 88, 0, 0.7)",
  },
  ring: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: "#FF9A5C",
  },
  ray: {
    position: "absolute",
    width: 4,
    height: 22,
    borderRadius: 2,
    backgroundColor: "#FFB48A",
    boxShadow: "0 0 10px #EC5800",
  },
  core: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ORANGE,
    boxShadow: "0 0 48px rgba(255, 138, 76, 0.95)",
  },
  coreHot: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFD2B0",
    boxShadow: "0 0 24px #FFE6D2",
  },
  copy: {
    alignItems: "center",
    gap: socialSpacing.sm,
  },
  eyebrow: {
    color: "#FFB48A",
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 1.2,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "600",
    textAlign: "center",
  },
  body: {
    maxWidth: 280,
    color: "rgba(255,255,255,0.68)",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  streak: {
    marginTop: socialSpacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: "rgba(236, 88, 0, 0.16)",
  },
  streakDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#FF8A4C",
    boxShadow: "0 0 6px #EC5800",
  },
  streakText: { color: "#FFB48A", fontSize: 13, fontWeight: "600" },
});
