import { useEffect } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";

export const LIVE_ORANGE = "#EC5800";

/**
 * A small orange dot with a soft glow that breathes outward, for "people are
 * here right now". Reduce Motion keeps a still glow.
 */
export function LiveDot({ size = 8, color = LIVE_ORANGE }: { size?: number; color?: string }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      t.set(0.35);
      return;
    }
    t.set(0);
    t.set(withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false));
    return () => cancelAnimation(t);
  }, [reduced, t]);

  const glow = useAnimatedStyle(() => {
    const v = t.get();
    return { opacity: 0.55 * (1 - v), transform: [{ scale: 1 + v * 1.6 }] };
  });

  const box = size * 2.6;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: box, height: box, alignItems: "center", justifyContent: "center", margin: -(box - size) / 2 }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          { position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: color },
          glow,
        ]}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          boxShadow: `0 0 ${size}px ${color}`,
        }}
      />
    </View>
  );
}

/** Dot plus "12 talking now" (or any suffix). Renders nothing at zero. */
export function LiveCount({
  count,
  suffix = "talking now",
  style,
}: {
  count: number;
  suffix?: string;
  style?: StyleProp<ViewStyle>;
}) {
  if (count <= 0) return null;
  const label = `${formatCount(count)} ${suffix}`;
  return (
    <View accessible accessibilityLabel={label} style={[styles.row, style]}>
      <LiveDot />
      <Text numberOfLines={1} style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 7 },
  label: { color: pin.text, fontSize: 13, fontWeight: "500" },
});
