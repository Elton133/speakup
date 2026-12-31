import { router, type Href } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/** A soft orange light that breathes slowly. Reduce Motion holds it still. */
function Glow() {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    pulse.set(
      withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [reduced, pulse]);

  const haloStyle = useAnimatedStyle(() => {
    const t = pulse.get();
    return { opacity: 0.18 + t * 0.14, transform: [{ scale: 0.92 + t * 0.16 }] };
  });
  const innerStyle = useAnimatedStyle(() => {
    const t = pulse.get();
    return { opacity: 0.35 + t * 0.15, transform: [{ scale: 0.96 + t * 0.08 }] };
  });

  return (
    <View style={styles.glow} pointerEvents="none">
      <Animated.View style={[styles.halo, haloStyle]} />
      <Animated.View style={[styles.inner, innerStyle]} />
      <View style={styles.core} />
    </View>
  );
}

function Pill({
  label,
  primary,
  onPress,
}: {
  label: string;
  primary?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: primary ? ORANGE : pin.fill },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text style={styles.pillLabel}>{label}</Text>
    </Pressable>
  );
}

/**
 * The end of the feed: a warm, calm stop instead of an endless scroll.
 * Pass as `PinGrid`'s `footer`.
 */
export function CaughtUp({ onExplore }: { onExplore?: () => void }) {
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();

  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(520).delay(80)}
      style={[styles.wrap, { paddingBottom: insets.bottom + 120 }]}
    >
      <Glow />
      <Text accessibilityRole="header" style={styles.heading}>
        You&apos;re all caught up
      </Text>
      <Text style={styles.line}>That&apos;s everything new for now. Go carry it out the door.</Text>
      <View style={styles.pills}>
        <Pill label="Explore topics" onPress={onExplore ?? (() => router.push("/explore"))} />
        <Pill
          label="Today's question"
          primary
          onPress={() => router.push("/question/today" as Href)}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    paddingTop: 64,
    paddingHorizontal: 28,
    gap: 10,
  },
  glow: {
    width: 120,
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  halo: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: ORANGE,
  },
  inner: {
    position: "absolute",
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: ORANGE,
  },
  core: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#FFB98F",
    boxShadow: `0 0 24px 6px ${ORANGE}`,
  },
  heading: { color: pin.text, fontSize: 20, fontWeight: "600", textAlign: "center" },
  line: {
    color: pin.muted,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
    maxWidth: 300,
  },
  pills: { flexDirection: "row", gap: 10, marginTop: 14 },
  pill: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  pillLabel: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
});
