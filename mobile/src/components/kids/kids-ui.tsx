import { Cancel01Icon, StarIcon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { goBack } from "@/lib/navigation";
import { buzz, kids, kidsColors, kidsPalette } from "./kids-theme";

/* ------------------------------------------------------------ background ---- */

const BLOBS = [
  { x: 0.1, y: 0.08, r: 140, c: "#9B5DE5" },
  { x: 0.85, y: 0.18, r: 120, c: "#F15BB5" },
  { x: 0.2, y: 0.55, r: 160, c: "#4CC9F0" },
  { x: 0.9, y: 0.7, r: 150, c: "#3DDC97" },
  { x: 0.45, y: 0.95, r: 170, c: "#FFC93C" },
];

const TWINKLES = Array.from({ length: 22 }, (_, i) => ({
  x: ((i * 37) % 100) / 100,
  y: ((i * 61) % 100) / 100,
  s: 2 + (i % 3),
}));

function Blob({ x, y, r, c, i }: { x: number; y: number; r: number; c: string; i: number }) {
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.set(withDelay(i * 400, withRepeat(withTiming(1, { duration: 5200 + i * 700, easing: Easing.inOut(Easing.sin) }), -1, true)));
    return () => cancelAnimation(t);
  }, [reduced, t, i]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: (t.get() - 0.5) * 40 }, { translateX: (t.get() - 0.5) * (i % 2 ? 24 : -24) }],
  }));
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: x * width - r,
          top: y * height - r,
          width: r * 2,
          height: r * 2,
          borderRadius: r,
          backgroundColor: c,
          opacity: 0.16,
        },
        style,
      ]}
    />
  );
}

/** Deep night sky with soft drifting colour and a scatter of tiny stars. */
export function KidsBackground() {
  const { width, height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: kids.bg, overflow: "hidden" }]}>
      {BLOBS.map((b, i) => (
        <Blob key={i} {...b} i={i} />
      ))}
      {TWINKLES.map((s, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            left: s.x * width,
            top: s.y * height,
            width: s.s,
            height: s.s,
            borderRadius: s.s,
            backgroundColor: "#FFFFFF",
            opacity: 0.35 + (i % 4) * 0.12,
          }}
        />
      ))}
    </View>
  );
}

/* --------------------------------------------------------------- buttons ---- */

/**
 * The big, bouncy button of the kids world. Squishes on press, springs back,
 * and gives a little haptic tap. Never smaller than 64pt.
 */
export function KidButton({
  label,
  onPress,
  color = "sun",
  icon,
  style,
  disabled,
  hint,
}: {
  label: string;
  onPress: () => void;
  color?: keyof typeof kidsColors;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  hint?: string;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const c = kidsColors[color];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => {
        if (!reduced) scale.set(withTiming(0.92, { duration: 90 }));
      }}
      onPressOut={() => {
        if (!reduced) scale.set(withSpring(1, { damping: 8, stiffness: 300 }));
      }}
      onPress={() => {
        buzz.tap();
        onPress();
      }}
      style={style}
    >
      <Animated.View
        style={[
          {
            minHeight: kids.target,
            paddingHorizontal: 24,
            borderRadius: 999,
            backgroundColor: c.bg,
            opacity: disabled ? 0.5 : 1,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            borderBottomWidth: 5,
            borderBottomColor: "rgba(0,0,0,0.22)",
          },
          anim,
        ]}
      >
        {icon}
        <Text style={{ color: c.fg, fontSize: 21, fontWeight: "700" }}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

/** Round close/back button for kids screens, top-left. */
export function KidsClose({ label = "Back to home" }: { label?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        buzz.tap();
        goBack();
      }}
      style={({ pressed }) => ({
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: "rgba(255,255,255,0.14)",
        alignItems: "center",
        justifyContent: "center",
        transform: [{ scale: pressed ? 0.9 : 1 }],
      })}
    >
      <Icon icon={Cancel01Icon} size={28} color="#FFFFFF" strokeWidth={2.4} />
    </Pressable>
  );
}

/** A screen frame: background, safe areas, optional top bar row. */
export function KidsScreen({ children, top }: { children: ReactNode; top?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: kids.bg }}>
      <KidsBackground />
      {top ? (
        <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
          {top}
        </View>
      ) : null}
      <View style={{ flex: 1, paddingTop: top ? 0 : insets.top }}>{children}</View>
    </View>
  );
}

/* --------------------------------------------------------------- numbers ---- */

/**
 * A number that counts up to `value`, easing out, the satisfying way. Starts
 * from `from` (or the last value it showed). Reduce Motion jumps straight
 * there.
 */
export function useCountUp(value: number, { duration = 1100, from }: { duration?: number; from?: number } = {}) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(from ?? value);
  const last = useRef(from ?? value);
  useEffect(() => {
    const start = last.current;
    last.current = value;
    if (reduced || start === value) {
      setShown(value);
      return;
    }
    const t0 = Date.now();
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduced]);
  return shown;
}

/** The stars pill: a spinning star and a count that rolls up when it grows. */
export function StarCounter({ stars, big }: { stars: number; big?: boolean }) {
  const shown = useCountUp(stars, { from: 0 });
  const reduced = useReducedMotion();
  const spin = useSharedValue(0);
  const pop = useSharedValue(1);
  const prev = useRef(stars);
  useEffect(() => {
    if (stars > prev.current) buzz.pop();
    prev.current = stars;
    if (reduced) return;
    spin.set(0);
    spin.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
    pop.set(withSequence(withTiming(1.25, { duration: 160 }), withSpring(1, { damping: 6, stiffness: 260 })));
  }, [stars, reduced, spin, pop]);
  const starStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.get() * 360}deg` }, { scale: pop.get() }],
  }));
  const size = big ? 34 : 24;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${stars} stars`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: big ? 20 : 14,
        minHeight: big ? 64 : 48,
        borderRadius: 999,
        backgroundColor: "rgba(255,201,60,0.18)",
        borderWidth: 2,
        borderColor: "rgba(255,201,60,0.55)",
      }}
    >
      <Animated.View style={starStyle}>
        <Icon icon={StarIcon} size={size} color="#FFC93C" filled strokeWidth={1.5} />
      </Animated.View>
      <Text style={{ color: "#FFE7A3", fontSize: big ? 30 : 20, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
        {shown}
      </Text>
    </View>
  );
}

/* -------------------------------------------------------------- confetti ---- */

type Piece = { angle: number; dist: number; spin: number; color: string; w: number; h: number; delay: number };

function makePieces(count: number): Piece[] {
  return Array.from({ length: count }, (_, i) => ({
    angle: -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5,
    dist: 120 + Math.random() * 180,
    spin: (Math.random() - 0.5) * 900,
    color: kidsColors[kidsPalette[i % kidsPalette.length]].bg,
    w: 8 + Math.random() * 8,
    h: 6 + Math.random() * 10,
    delay: Math.random() * 120,
  }));
}

function ConfettiPiece({ p, t }: { p: Piece; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const v = t.get();
    return {
      opacity: v <= 0 || v >= 1 ? 0 : 1 - Math.max(0, v - 0.7) / 0.3,
      transform: [
        { translateX: Math.cos(p.angle) * p.dist * v },
        { translateY: Math.sin(p.angle) * p.dist * v + 260 * v * v },
        { rotate: `${p.spin * v}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[{ position: "absolute", width: p.w, height: p.h, borderRadius: 3, backgroundColor: p.color }, style]}
    />
  );
}

/**
 * A burst of confetti from the centre of its box. Change `fire` (a counter)
 * to set it off again. Reduce Motion draws nothing; the haptic still lands.
 */
export function Confetti({ fire, count = 36 }: { fire: number; count?: number }) {
  const reduced = useReducedMotion();
  const [pieces] = useState(() => makePieces(count));
  const t = useSharedValue(0);
  useEffect(() => {
    if (fire <= 0 || reduced) return;
    t.set(0);
    t.set(withTiming(1, { duration: 1300, easing: Easing.out(Easing.quad) }));
  }, [fire, reduced, t]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
      {pieces.map((p, i) => (
        <ConfettiPiece key={i} p={p} t={t} />
      ))}
    </View>
  );
}

/* --------------------------------------------------------- hold to confirm ---- */

/**
 * A grown-up gate: press and hold for `ms`. A ring of colour fills while held
 * and drains if let go early. Small fingers tapping around will not trip it.
 */
export function HoldToConfirm({
  label,
  onConfirm,
  ms = 3000,
}: {
  label: string;
  onConfirm: () => void;
  ms?: number;
}) {
  const progress = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [holding, setHolding] = useState(false);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const fill = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={`For grown-ups. Press and hold for ${Math.round(ms / 1000)} seconds.`}
      onPressIn={() => {
        setHolding(true);
        buzz.tap();
        progress.set(withTiming(1, { duration: ms, easing: Easing.linear }));
        timer.current = setTimeout(() => {
          timer.current = null;
          buzz.win();
          setHolding(false);
          progress.set(0);
          onConfirm();
        }, ms);
      }}
      onPressOut={() => {
        setHolding(false);
        if (timer.current) {
          clearTimeout(timer.current);
          timer.current = null;
        }
        progress.set(withTiming(0, { duration: 220 }));
      }}
      style={{
        minHeight: 56,
        minWidth: 150,
        borderRadius: 999,
        overflow: "hidden",
        backgroundColor: "rgba(255,255,255,0.12)",
        borderWidth: 1.5,
        borderColor: "rgba(255,255,255,0.28)",
        justifyContent: "center",
      }}
    >
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "rgba(255,255,255,0.32)" }, fill]} />
      <Text style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "600", textAlign: "center", paddingHorizontal: 18 }}>
        {holding ? "Keep holding…" : label}
      </Text>
    </Pressable>
  );
}

/* ------------------------------------------------------------- progress ---- */

/** Stories-style segmented bars. The current one fills when it is reached. */
export function SegmentBars({ count, index, color = "#FFFFFF" }: { count: number; index: number; color?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 6, flex: 1 }} accessibilityLabel={`Page ${index + 1} of ${count}`} accessible>
      {Array.from({ length: count }, (_, i) => (
        <Segment key={i} state={i < index ? "done" : i === index ? "now" : "todo"} color={color} />
      ))}
    </View>
  );
}

function Segment({ state, color }: { state: "done" | "now" | "todo"; color: string }) {
  const reduced = useReducedMotion();
  const w = useSharedValue(state === "todo" ? 0 : 1);
  useEffect(() => {
    if (state === "todo") w.set(0);
    else if (state === "done" || reduced) w.set(1);
    else {
      w.set(0);
      w.set(withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) }));
    }
  }, [state, reduced, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.get() * 100}%` }));
  return (
    <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.25)", overflow: "hidden" }}>
      <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: color }, style]} />
    </View>
  );
}

export const kidsText = StyleSheet.create({
  h1: { color: kids.text, fontSize: 34, lineHeight: 40, fontWeight: "700", letterSpacing: -0.5 },
  h2: { color: kids.text, fontSize: 26, lineHeight: 32, fontWeight: "700" },
  body: { color: kids.muted, fontSize: 19, lineHeight: 27 },
});
