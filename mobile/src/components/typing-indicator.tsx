import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { typingLabel } from "@/api/forums";
import { pin } from "@/theme/pin";

function Dot({ t }: { t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + t.get() * 0.65,
    transform: [{ translateY: -t.get() * 3 }],
  }));
  return <Animated.View style={[styles.dot, style]} />;
}

/** Three dots hopping in turn. Reduce Motion shows them still. */
export function TypingDots() {
  const reduced = useReducedMotion();
  const a = useSharedValue(0);
  const b = useSharedValue(0);
  const c = useSharedValue(0);

  useEffect(() => {
    const values = [a, b, c];
    if (reduced) {
      values.forEach((v) => v.set(0.6));
      return;
    }
    values.forEach((v, i) =>
      v.set(
        withDelay(
          i * 140,
          withRepeat(
            withSequence(
              withTiming(1, { duration: 280 }),
              withTiming(0, { duration: 280 }),
              withTiming(0, { duration: 340 }),
            ),
            -1,
            false,
          ),
        ),
      ),
    );
    return () => values.forEach((v) => cancelAnimation(v));
  }, [reduced, a, b, c]);

  return (
    <View style={styles.dots}>
      <Dot t={a} />
      <Dot t={b} />
      <Dot t={c} />
    </View>
  );
}

/** "Ama is typing" with hopping dots. Renders nothing when nobody is. */
export function TypingIndicator({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  const label = typingLabel(names);
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(160)}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={label}
      style={styles.row}
    >
      <TypingDots />
      <Text numberOfLines={1} style={styles.label}>
        {label}…
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: 8,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: "rgba(25,25,23,0.92)",
  },
  label: { color: pin.muted, fontSize: 13, flexShrink: 1 },
  dots: { flexDirection: "row", alignItems: "center", gap: 3, height: 12 },
  dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: pin.text },
});
