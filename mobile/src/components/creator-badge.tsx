import { CheckmarkBadge01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Icon } from "@/components/icon";

export const CREATOR_ORANGE = "#EC5800";

/**
 * The verified tick for creators and channels: an orange badge with a soft
 * highlight that sweeps across it every few seconds. Reduce Motion keeps the
 * badge still.
 */
export function CreatorBadge({
  size = 18,
  label = "Verified creator",
  color = CREATOR_ORANGE,
  shimmer = true,
}: {
  size?: number;
  /** Read by screen readers. */
  label?: string;
  color?: string;
  shimmer?: boolean;
}) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (reduced || !shimmer) {
      cancelAnimation(t);
      t.set(0);
      return;
    }
    t.set(
      withRepeat(
        withDelay(2600, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) })),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(t);
  }, [reduced, shimmer, t]);

  const sweep = useAnimatedStyle(() => {
    const v = t.get();
    return {
      // Fades in and out at the ends so the band never pops on or off.
      opacity: Math.min(1, Math.max(0, Math.sin(v * Math.PI))) * 0.45,
      transform: [{ translateX: -size + v * size * 2 }, { rotate: "20deg" }],
    };
  });

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden" }}
    >
      <Icon icon={CheckmarkBadge01Icon} size={size} color={color} filled strokeWidth={1.5} />
      {/* The tick itself, drawn white over the filled badge. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon icon={Tick02Icon} size={size * 0.6} color="#FFFFFF" strokeWidth={3} />
      </View>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            top: -size * 0.25,
            width: size * 0.35,
            height: size * 1.5,
            backgroundColor: "#FFFFFF",
          },
          sweep,
        ]}
      />
    </View>
  );
}
