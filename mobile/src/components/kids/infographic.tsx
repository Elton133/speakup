import { Tick02Icon } from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeInLeft,
  FadeInRight,
  SlideInLeft,
  SlideInRight,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { InfographicStep, KidsColor } from "@/api/ages";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { useCountUp } from "./kids-ui";
import { buzz, kids, kidsColors, kidsPalette } from "./kids-theme";

/**
 * The infographic engine. An infographic is a list of steps; each step names
 * a `visual` and carries the data for it. Every visual animates in when its
 * step appears, so tapping "Next" always reveals something moving.
 *
 *   big-number  a huge number that counts up, with a pulsing ring
 *   bars        labelled bars that grow one after another, values counting
 *   steps       a numbered path, each step popping in
 *   compare     two columns sliding in from opposite sides
 *   checklist   rows the child taps to tick off
 */
export function InfographicStepView({ step, color }: { step: InfographicStep; color: KidsColor }) {
  return (
    <View style={{ gap: 22 }}>
      <Animated.View entering={FadeInDown.duration(380)} style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={{ color: kids.text, fontSize: 30, lineHeight: 36, fontWeight: "700" }}>
          {step.title}
        </Text>
        {step.body ? (
          <Text style={{ color: kids.muted, fontSize: 19, lineHeight: 26 }}>{step.body}</Text>
        ) : null}
      </Animated.View>
      <Visual step={step} color={color} />
    </View>
  );
}

function Visual({ step, color }: { step: InfographicStep; color: KidsColor }) {
  switch (step.visual) {
    case "big-number":
      return <BigNumber {...step.data} color={color} />;
    case "bars":
      return <Bars {...step.data} />;
    case "steps":
      return <Steps items={step.data.items} />;
    case "compare":
      return <Compare {...step.data} />;
    case "checklist":
      return <Checklist items={step.data.items} color={color} />;
  }
}

/* ------------------------------------------------------------ big number ---- */

function BigNumber({
  value,
  prefix = "",
  suffix = "",
  caption,
  color,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  caption: string;
  color: KidsColor;
}) {
  const shown = useCountUp(value, { from: 0, duration: 1600 });
  const reduced = useReducedMotion();
  const ring = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    ring.set(withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1));
    return () => cancelAnimation(ring);
  }, [reduced, ring]);
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.6 * (1 - ring.get()),
    transform: [{ scale: 0.8 + ring.get() * 0.6 }],
  }));
  const c = kidsColors[color];
  return (
    <View
      accessible
      accessibilityLabel={`${prefix}${value}${suffix}. ${caption}`}
      style={{ alignItems: "center", paddingVertical: 28, gap: 18 }}
    >
      <View style={{ width: 220, height: 220, alignItems: "center", justifyContent: "center" }}>
        <Animated.View
          style={[
            { position: "absolute", width: 220, height: 220, borderRadius: 110, borderWidth: 6, borderColor: c.bg },
            ringStyle,
          ]}
        />
        <Animated.View
          entering={ZoomIn.springify().damping(8)}
          style={{
            width: 200,
            height: 200,
            borderRadius: 100,
            backgroundColor: c.bg,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 6,
            borderColor: c.soft,
          }}
        >
          <Text
            maxFontSizeMultiplier={1.2}
            style={{ color: c.fg, fontSize: 64, fontWeight: "700", fontVariant: ["tabular-nums"] }}
          >
            {prefix}
            {shown}
            {suffix}
          </Text>
        </Animated.View>
      </View>
      <Animated.View entering={FadeInDown.delay(700)}>
        <Text style={{ color: kids.text, fontSize: 21, lineHeight: 28, fontWeight: "600", textAlign: "center" }}>
          {caption}
        </Text>
      </Animated.View>
    </View>
  );
}

/* ------------------------------------------------------------------ bars ---- */

function Bar({
  label,
  value,
  max,
  unit,
  color,
  index,
}: {
  label: string;
  value: number;
  max: number;
  unit: string;
  color: KidsColor;
  index: number;
}) {
  const reduced = useReducedMotion();
  const w = useSharedValue(reduced ? value / max : 0);
  const [go, setGo] = useState(reduced);
  useEffect(() => {
    if (reduced) return;
    const id = setTimeout(() => setGo(true), 250 + index * 260);
    w.set(withDelay(250 + index * 260, withSpring(value / max, { damping: 14, stiffness: 90 })));
    return () => clearTimeout(id);
  }, [reduced, value, max, index, w]);
  const shown = useCountUp(go ? value : 0, { from: 0, duration: 900 });
  const style = useAnimatedStyle(() => ({ width: `${Math.max(0.08, w.get()) * 100}%` }));
  const c = kidsColors[color];
  return (
    <View accessible accessibilityLabel={`${label}: ${value}${unit}`} style={{ gap: 6 }}>
      <Text style={{ color: kids.text, fontSize: 18, fontWeight: "600" }}>{label}</Text>
      <View style={{ height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
        <Animated.View
          style={[
            {
              height: 44,
              borderRadius: 22,
              backgroundColor: c.bg,
              alignItems: "flex-end",
              justifyContent: "center",
              paddingRight: 14,
            },
            style,
          ]}
        >
          <Text style={{ color: c.fg, fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
            {shown}
            {unit}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

function Bars({
  items,
  max,
  unit = "",
}: {
  items: { label: string; value: number; color?: KidsColor }[];
  max?: number;
  unit?: string;
}) {
  const top = max ?? Math.max(...items.map((i) => i.value), 1);
  return (
    <View style={{ gap: 16 }}>
      {items.map((it, i) => (
        <Bar
          key={it.label}
          label={it.label}
          value={it.value}
          max={top}
          unit={unit}
          color={it.color ?? kidsPalette[i % kidsPalette.length]}
          index={i}
        />
      ))}
    </View>
  );
}

/* ----------------------------------------------------------------- steps ---- */

function Steps({ items }: { items: string[] }) {
  return (
    <View style={{ gap: 0 }}>
      {items.map((text, i) => {
        const c = kidsColors[kidsPalette[(i + 2) % kidsPalette.length]];
        return (
          <Animated.View
            key={text}
            entering={FadeInRight.delay(200 + i * 420).springify().damping(12)}
            style={{ flexDirection: "row", gap: 14 }}
          >
            <View style={{ alignItems: "center" }}>
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 26,
                  backgroundColor: c.bg,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: c.fg, fontSize: 24, fontWeight: "700" }}>{i + 1}</Text>
              </View>
              {i < items.length - 1 ? (
                <View style={{ width: 4, flex: 1, minHeight: 18, backgroundColor: "rgba(255,255,255,0.18)", borderRadius: 2 }} />
              ) : null}
            </View>
            <Text style={{ flex: 1, color: kids.text, fontSize: 20, lineHeight: 27, fontWeight: "600", paddingTop: 11, paddingBottom: 18 }}>
              {text}
            </Text>
          </Animated.View>
        );
      })}
    </View>
  );
}

/* --------------------------------------------------------------- compare ---- */

function Column({
  label,
  points,
  color,
  side,
}: {
  label: string;
  points: string[];
  color: KidsColor;
  side: "left" | "right";
}) {
  const c = kidsColors[color];
  return (
    <Animated.View
      entering={(side === "left" ? SlideInLeft : SlideInRight).delay(side === "left" ? 100 : 500).springify().damping(14)}
      style={{ flex: 1, borderRadius: 24, backgroundColor: c.bg, padding: 14, gap: 10 }}
    >
      <Text style={{ color: c.fg, fontSize: 19, fontWeight: "700" }}>{label}</Text>
      {points.map((p, i) => (
        <Animated.View
          key={p}
          entering={(side === "left" ? FadeInLeft : FadeInRight).delay((side === "left" ? 400 : 800) + i * 250)}
          style={{ borderRadius: 16, backgroundColor: "rgba(255,255,255,0.35)", padding: 10 }}
        >
          <Text style={{ color: c.fg, fontSize: 16, lineHeight: 21, fontWeight: "600" }}>{p}</Text>
        </Animated.View>
      ))}
    </Animated.View>
  );
}

function Compare({
  left,
  right,
}: {
  left: { label: string; points: string[] };
  right: { label: string; points: string[] };
}) {
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Column {...left} color="coral" side="left" />
      <Column {...right} color="mint" side="right" />
    </View>
  );
}

/* ------------------------------------------------------------- checklist ---- */

function CheckRow({ text, color, index, onChange }: { text: string; color: KidsColor; index: number; onChange: (on: boolean) => void }) {
  const [on, setOn] = useState(false);
  const reduced = useReducedMotion();
  const pop = useSharedValue(1);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  const c = kidsColors[color];
  return (
    <Animated.View entering={FadeInDown.delay(150 + index * 160)}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={text}
        onPress={() => {
          const next = !on;
          setOn(next);
          onChange(next);
          if (next) {
            buzz.pop();
            if (!reduced) pop.set(withSequence(withTiming(1.3, { duration: 110 }), withSpring(1, { damping: 6 })));
          } else buzz.tap();
        }}
        style={{
          minHeight: 64,
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
          paddingHorizontal: 16,
          borderRadius: 22,
          backgroundColor: on ? "rgba(61,220,151,0.18)" : kids.card,
          borderWidth: 2,
          borderColor: on ? kids.good : "transparent",
        }}
      >
        <Animated.View
          style={[
            {
              width: 36,
              height: 36,
              borderRadius: 18,
              borderWidth: 3,
              borderColor: on ? kids.good : c.bg,
              backgroundColor: on ? kids.good : "transparent",
              alignItems: "center",
              justifyContent: "center",
            },
            popStyle,
          ]}
        >
          {on ? <Icon icon={Tick02Icon} size={22} color={kids.ink} strokeWidth={3} /> : null}
        </Animated.View>
        <Text style={{ flex: 1, color: kids.text, fontSize: 19, lineHeight: 25, fontWeight: "600" }}>{text}</Text>
      </Pressable>
    </Animated.View>
  );
}

function Checklist({ items, color }: { items: string[]; color: KidsColor }) {
  const [count, setCount] = useState(0);
  return (
    <View style={{ gap: 10 }}>
      {items.map((t, i) => (
        <CheckRow key={t} text={t} color={color} index={i} onChange={(on) => setCount((n) => n + (on ? 1 : -1))} />
      ))}
      {count === items.length ? (
        <Animated.View entering={ZoomIn.springify()} style={{ alignItems: "center", paddingTop: 6 }}>
          <Text accessibilityLiveRegion="polite" style={{ color: "#FFE7A3", fontSize: 22, fontWeight: "700" }}>
            Super detective!
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}
