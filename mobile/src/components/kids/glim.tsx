import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop } from "react-native-svg";

export type GlimMood = "happy" | "cheer" | "sleepy" | "wow";

/** A five-point star, drawn once; a thick round-joined stroke rounds its tips. */
function starPath(cx: number, cy: number, outer: number, inner: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

const STAR = starPath(50, 54, 34, 17);

/**
 * Glim: the kids world's friend, a little glowing star with a face. It floats,
 * blinks, and changes expression with `mood`. Purely decorative for screen
 * readers — the words around it carry the meaning.
 */
export function Glim({ size = 120, mood = "happy", color = "#FFC93C" }: { size?: number; mood?: GlimMood; color?: string }) {
  const reduced = useReducedMotion();
  const bob = useSharedValue(0);
  const glow = useSharedValue(0);
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (reduced) return;
    const fast = mood === "cheer" || mood === "wow";
    bob.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: fast ? 380 : 1400, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: fast ? 380 : 1400, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
      ),
    );
    glow.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => {
      cancelAnimation(bob);
      cancelAnimation(glow);
    };
  }, [reduced, mood, bob, glow]);

  useEffect(() => {
    if (mood === "sleepy") return;
    let off: ReturnType<typeof setTimeout> | undefined;
    const id = setInterval(() => {
      setBlink(true);
      off = setTimeout(() => setBlink(false), 140);
    }, 3200);
    return () => {
      clearInterval(id);
      if (off) clearTimeout(off);
    };
  }, [mood]);

  const bodyStyle = useAnimatedStyle(() => {
    const t = bob.get();
    const lift = mood === "cheer" || mood === "wow" ? 12 : 6;
    return {
      transform: [
        { translateY: -t * lift },
        { rotate: `${(t - 0.5) * (mood === "cheer" ? 14 : 6)}deg` },
        { scale: 1 + t * 0.03 },
      ],
    };
  });
  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + glow.get() * 0.45,
    transform: [{ scale: 0.92 + glow.get() * 0.16 }],
  }));

  const eyesClosed = blink || mood === "sleepy";

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
    >
      <Animated.View style={[{ position: "absolute", width: size * 1.5, height: size * 1.5 }, haloStyle]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={color} stopOpacity="0.7" />
              <Stop offset="0.45" stopColor={color} stopOpacity="0.22" />
              <Stop offset="1" stopColor={color} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="50" cy="50" r="50" fill="url(#halo)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ width: size, height: size }, bodyStyle]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="body" cx="42%" cy="38%" r="65%">
              <Stop offset="0" stopColor="#FFFBEA" />
              <Stop offset="0.35" stopColor={color} />
              <Stop offset="1" stopColor="#FF9F1C" />
            </RadialGradient>
          </Defs>
          <Path d={STAR} fill="url(#body)" stroke={color} strokeWidth={11} strokeLinejoin="round" />
          {/* Cheeks */}
          <Ellipse cx="36" cy="62" rx="5" ry="3.2" fill="#FF6B9A" opacity={0.55} />
          <Ellipse cx="64" cy="62" rx="5" ry="3.2" fill="#FF6B9A" opacity={0.55} />
          {/* Eyes */}
          {mood === "cheer" ? (
            <>
              <Path d="M37 54 Q41 49 45 54" stroke="#2A1C00" strokeWidth={3} fill="none" strokeLinecap="round" />
              <Path d="M55 54 Q59 49 63 54" stroke="#2A1C00" strokeWidth={3} fill="none" strokeLinecap="round" />
            </>
          ) : eyesClosed ? (
            <>
              <Path d="M37 53 Q41 56 45 53" stroke="#2A1C00" strokeWidth={3} fill="none" strokeLinecap="round" />
              <Path d="M55 53 Q59 56 63 53" stroke="#2A1C00" strokeWidth={3} fill="none" strokeLinecap="round" />
            </>
          ) : (
            <>
              <Ellipse cx="41" cy="52" rx="3.6" ry={mood === "wow" ? 5.4 : 4.6} fill="#2A1C00" />
              <Ellipse cx="59" cy="52" rx="3.6" ry={mood === "wow" ? 5.4 : 4.6} fill="#2A1C00" />
              <Circle cx="42.2" cy="50.4" r="1.3" fill="#FFFFFF" />
              <Circle cx="60.2" cy="50.4" r="1.3" fill="#FFFFFF" />
            </>
          )}
          {/* Mouth */}
          {mood === "wow" ? (
            <Ellipse cx="50" cy="64" rx="3.4" ry="4" fill="#2A1C00" />
          ) : mood === "sleepy" ? (
            <Path d="M46 64 Q50 66 54 64" stroke="#2A1C00" strokeWidth={2.6} fill="none" strokeLinecap="round" />
          ) : (
            <Path
              d={mood === "cheer" ? "M42 61 Q50 72 58 61 Z" : "M44 61 Q50 67 56 61"}
              stroke="#2A1C00"
              strokeWidth={2.8}
              fill={mood === "cheer" ? "#7A2E12" : "none"}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </Svg>
      </Animated.View>
    </View>
  );
}
