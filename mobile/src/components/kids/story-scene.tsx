import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import type { StoryScene } from "@/api/ages";
import { Glim, type GlimMood } from "./glim";

/** A friendly "bean" person: round head, rounded body. */
function Bean({ x, y, color, s = 1 }: { x: number; y: number; color: string; s?: number }) {
  return (
    <>
      <Rect x={x - 13 * s} y={y} width={26 * s} height={40 * s} rx={13 * s} fill={color} />
      <Circle cx={x} cy={y - 10 * s} r={12 * s} fill="#FFD9B8" />
      <Circle cx={x - 4 * s} cy={y - 11 * s} r={1.8 * s} fill="#2A1C00" />
      <Circle cx={x + 4 * s} cy={y - 11 * s} r={1.8 * s} fill="#2A1C00" />
      <Path d={`M${x - 4 * s} ${y - 5 * s} Q${x} ${y - 1 * s} ${x + 4 * s} ${y - 5 * s}`} stroke="#2A1C00" strokeWidth={1.6 * s} fill="none" strokeLinecap="round" />
    </>
  );
}

const SKIES: Record<StoryScene, [string, string]> = {
  sunrise: ["#FF9A8B", "#FFD36E"],
  rain: ["#4A5A8C", "#8AA2D6"],
  friends: ["#4CC9F0", "#B4F3D7"],
  screen: ["#1B1446", "#3A2A7A"],
  night: ["#0B0730", "#2B1E6B"],
  heart: ["#F15BB5", "#FFC2E2"],
};

const MOODS: Record<StoryScene, GlimMood> = {
  sunrise: "happy",
  rain: "sleepy",
  friends: "cheer",
  screen: "wow",
  night: "sleepy",
  heart: "cheer",
};

function Drawing({ scene }: { scene: StoryScene }) {
  const [top, bottom] = SKIES[scene];
  return (
    <Svg width="100%" height="100%" viewBox="0 0 300 300" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id={`sky-${scene}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={top} />
          <Stop offset="1" stopColor={bottom} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="300" height="300" fill={`url(#sky-${scene})`} />
      {scene === "sunrise" ? (
        <>
          <Circle cx="150" cy="190" r="70" fill="#FFF3B0" opacity={0.9} />
          <Path d="M0 210 Q80 160 160 210 T300 200 V300 H0 Z" fill="#3DDC97" />
          <Path d="M0 240 Q100 200 200 240 T300 235 V300 H0 Z" fill="#1FAF74" />
          <Rect x="190" y="170" width="70" height="60" rx="10" fill="#9B5DE5" />
          <Path d="M182 175 L225 140 L268 175 Z" fill="#EC5800" />
          <Bean x={110} y={222} color="#F15BB5" />
        </>
      ) : null}
      {scene === "rain" ? (
        <>
          <Ellipse cx="90" cy="70" rx="60" ry="30" fill="#D7E0F5" />
          <Ellipse cx="200" cy="60" rx="70" ry="34" fill="#C3CEEA" />
          {Array.from({ length: 14 }, (_, i) => (
            <Path key={i} d={`M${20 + i * 20} ${110 + (i % 3) * 18} l-6 16`} stroke="#E8F0FF" strokeWidth={3} strokeLinecap="round" />
          ))}
          <Rect x="0" y="230" width="300" height="70" fill="#5B4A9E" />
          <Rect x="30" y="200" width="110" height="20" rx="8" fill="#FFC93C" />
          <Rect x="170" y="200" width="110" height="20" rx="8" fill="#FFC93C" />
          <Bean x={60} y={170} color="#4CC9F0" />
          <Bean x={95} y={170} color="#3DDC97" />
          <Bean x={205} y={170} color="#FF6B6B" />
          <Bean x={150} y={240} color="#F15BB5" s={0.9} />
        </>
      ) : null}
      {scene === "friends" ? (
        <>
          <Circle cx="250" cy="55" r="28" fill="#FFF3B0" />
          <Path d="M0 220 Q150 170 300 220 V300 H0 Z" fill="#3DDC97" />
          <Rect x="40" y="215" width="220" height="22" rx="10" fill="#EC5800" />
          <Bean x={95} y={175} color="#F15BB5" />
          <Bean x={150} y={175} color="#9B5DE5" />
          <Bean x={205} y={175} color="#FFC93C" />
        </>
      ) : null}
      {scene === "screen" ? (
        <>
          <Rect x="70" y="60" width="160" height="100" rx="14" fill="#4CC9F0" opacity={0.95} />
          <Rect x="80" y="70" width="140" height="80" rx="8" fill="#BDEBFA" />
          <Path d="M135 95 L170 110 L135 125 Z" fill="#1B1446" />
          <Path d="M70 160 L20 300 H280 L230 160 Z" fill="#4CC9F0" opacity={0.18} />
          <Bean x={110} y={220} color="#FF6B6B" />
          <Bean x={160} y={220} color="#3DDC97" />
          <Bean x={250} y={235} color="#F15BB5" s={0.9} />
        </>
      ) : null}
      {scene === "night" ? (
        <>
          <Circle cx="220" cy="70" r="30" fill="#FFF3B0" />
          <Circle cx="232" cy="62" r="26" fill={top} />
          {Array.from({ length: 16 }, (_, i) => (
            <Circle key={i} cx={(i * 53) % 300} cy={(i * 37) % 150} r={1.5 + (i % 3)} fill="#FFFFFF" opacity={0.8} />
          ))}
          <Path d="M0 240 Q150 200 300 240 V300 H0 Z" fill="#1A1250" />
        </>
      ) : null}
      {scene === "heart" ? (
        <>
          {Array.from({ length: 10 }, (_, i) => (
            <Circle key={i} cx={(i * 71) % 300} cy={(i * 43) % 300} r={6 + (i % 4) * 3} fill="#FFFFFF" opacity={0.25} />
          ))}
          <Path d="M0 250 Q150 220 300 250 V300 H0 Z" fill="#9B5DE5" />
          <Bean x={120} y={215} color="#4CC9F0" />
          <Bean x={180} y={215} color="#FFC93C" />
        </>
      ) : null}
    </Svg>
  );
}

function BigHeart() {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.set(withRepeat(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(t);
  }, [reduced, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + t.get() * 0.12 }] }));
  return (
    <Animated.View style={[{ position: "absolute", top: "14%", alignSelf: "center", width: 120, height: 110 }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 24 22">
        <Path
          d="M12 21s-8.5-5.3-10.6-10C-0.2 7.3 2 2 6.6 2 9 2 10.9 3.4 12 5.3 13.1 3.4 15 2 17.4 2 22 2 24.2 7.3 22.6 11 20.5 15.7 12 21 12 21z"
          fill="#FF3D7F"
          stroke="#FFFFFF"
          strokeWidth={1}
        />
      </Svg>
    </Animated.View>
  );
}

/** One picture-book illustration, with Glim watching from a corner. */
export function StoryIllustration({ scene }: { scene: StoryScene }) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: "100%", aspectRatio: 1, borderRadius: 32, overflow: "hidden", backgroundColor: "#000" }}
    >
      <Drawing scene={scene} />
      {scene === "heart" ? <BigHeart /> : null}
      <View style={{ position: "absolute", top: 10, left: 10 }}>
        <Glim size={64} mood={MOODS[scene]} />
      </View>
    </View>
  );
}
