import { FavouriteIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Icon } from "@/components/icon";
import { pin } from "@/theme/pin";

/** The liked heart's colour, everywhere. */
export const LIKE_RED = "#FF3040";

/**
 * A heart that pops when it is liked: a quick squeeze, a springy overshoot, a
 * ring bursting outward, and a light haptic tap. Unliking just switches back.
 * Reduce Motion keeps only the colour change.
 */
export function LikeHeart({
  liked,
  size = 24,
  color = pin.text,
}: {
  liked: boolean;
  size?: number;
  /** Colour when not liked. */
  color?: string;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const ring = useSharedValue(1);
  const previous = useRef(liked);

  useEffect(() => {
    if (liked && !previous.current) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      if (!reduced) {
        scale.set(
          withSequence(
            withTiming(0.7, { duration: 90 }),
            withSpring(1, { damping: 26, stiffness: 320, mass: 0.6 }),
          ),
        );
        ring.set(0);
        ring.set(withTiming(1, { duration: 480 }));
      }
    }
    previous.current = liked;
  }, [liked, reduced, scale, ring]);

  const heartStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const ringStyle = useAnimatedStyle(() => {
    const t = ring.get();
    return {
      opacity: t >= 1 ? 0 : 0.9 * (1 - t),
      transform: [{ scale: 0.4 + t * 0.9 }],
    };
  });

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            width: size * 1.9,
            height: size * 1.9,
            borderRadius: size,
            borderWidth: 2,
            borderColor: LIKE_RED,
          },
          ringStyle,
        ]}
      />
      <Animated.View style={heartStyle}>
        <Icon
          icon={FavouriteIcon}
          size={size}
          color={liked ? LIKE_RED : color}
          filled={liked}
          strokeWidth={1.7}
        />
      </Animated.View>
    </View>
  );
}
