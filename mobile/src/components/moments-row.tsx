import { router, type Href } from "expo-router";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar } from "@/components/pin-ui";
import { useFollowingRecent, type RecentPerson } from "@/api/users";
import { useAuth } from "@/auth/auth-context";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const BUBBLE = 64;
const RING = 2.5;
const INNER = BUBBLE - 10;
const SEEN_RING = "#333333";

/* ------------------------------------------------------------- seen ---- */

/** Bubbles opened this session. In memory only: a fresh launch starts fresh. */
const seenThisSession = new Set<string>();

function useSeen() {
  const [seen, setSeen] = useState(() => new Set(seenThisSession));
  const mark = (key: string) => {
    seenThisSession.add(key);
    setSeen(new Set(seenThisSession));
  };
  return [seen, mark] as const;
}

/* ------------------------------------------------------------ rings ---- */

/** A gradient circle stroke, drawn with SVG so it can be any colours. */
function GradientRing({ colors }: { colors: readonly string[] }) {
  const id = `ring${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const r = (BUBBLE - RING) / 2;
  return (
    <Svg width={BUBBLE} height={BUBBLE} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {colors.map((color, i) => (
            <Stop key={i} offset={i / Math.max(1, colors.length - 1)} stopColor={color} />
          ))}
        </LinearGradient>
      </Defs>
      <Circle cx={BUBBLE / 2} cy={BUBBLE / 2} r={r} stroke={`url(#${id})`} strokeWidth={RING} fill="none" />
    </Svg>
  );
}

function SolidRing({ color }: { color: string }) {
  return <View style={[StyleSheet.absoluteFill, styles.solidRing, { borderColor: color }]} />;
}

/* ----------------------------------------------------------- bubble ---- */

type Ring = "question" | "person";

function Bubble({
  index,
  ring,
  seen,
  label,
  accessibilityLabel,
  onPress,
  children,
}: {
  index: number;
  ring: Ring;
  seen: boolean;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const pop = useSharedValue(reduced ? 1 : 0);
  const press = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      pop.set(1);
      return;
    }
    pop.set(withDelay(Math.min(index, 8) * 60, withSpring(1, { damping: 26, stiffness: 220, mass: 0.7 })));
  }, [index, reduced, pop]);

  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.get() * 1.4),
    transform: [{ scale: (0.5 + pop.get() * 0.5) * press.get() }],
  }));

  let ringView: ReactNode;
  if (seen) ringView = <SolidRing color={SEEN_RING} />;
  else if (ring === "question") ringView = <GradientRing colors={["#FFB36B", ORANGE, "#D9485F"]} />;
  else ringView = <SolidRing color="rgba(255,255,255,0.85)" />;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={seen ? "Seen" : undefined}
      onPress={onPress}
      onPressIn={() => press.set(withTiming(0.92, { duration: 90 }))}
      onPressOut={() => press.set(withSpring(1, { damping: 26, stiffness: 300 }))}
      style={styles.item}
    >
      <Animated.View style={[styles.bubble, style]}>
        {ringView}
        <View style={styles.inner}>{children}</View>
      </Animated.View>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.label, seen && { color: pin.muted }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/* -------------------------------------------------------------- row ---- */

type Moment =
  | { kind: "question"; key: string }
  | { kind: "person"; key: string; person: RecentPerson };

/**
 * Story-style bubbles for the top of Home: today's question, then people you
 * follow who posted in the last two days. Opened
 * bubbles turn grey for the rest of the session. Hidden when there is nothing.
 */
export function MomentsRow() {
  const { user } = useAuth();
  const following = useFollowingRecent(Boolean(user));
  const [seen, markSeen] = useSeen();

  const moments = useMemo<Moment[]>(() => {
    const items: Moment[] = [{ kind: "question", key: "question:today" }];
    for (const person of following.data ?? []) {
      if (person.id === user?.id) continue;
      items.push({ kind: "person", key: `member:${person.id}:${person.postedAt}`, person });
    }
    return items;
  }, [following.data, user?.id]);

  if (moments.length === 0) return null;

  // Unseen first, keeping each group's order, so fresh things lead.
  const ordered = [
    ...moments.filter((m) => m.kind === "question"),
    ...moments.filter((m) => m.kind !== "question" && !seen.has(m.key)),
    ...moments.filter((m) => m.kind !== "question" && seen.has(m.key)),
  ];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityLabel="Moments"
    >
      {ordered.map((moment, index) => {
        const isSeen = seen.has(moment.key);
        if (moment.kind === "question") {
          return (
            <Bubble
              key={moment.key}
              index={index}
              ring="question"
              seen={isSeen}
              label="Today's question"
              accessibilityLabel="Today's question"
              onPress={() => {
                markSeen(moment.key);
                router.push("/question/today" as Href);
              }}
            >
              <View style={[styles.fill, { backgroundColor: "#2A1A12" }]}>
                <Text maxFontSizeMultiplier={1} style={styles.glyph}>
                  ?
                </Text>
              </View>
            </Bubble>
          );
        }
        const { person } = moment;
        return (
          <Bubble
            key={moment.key}
            index={index}
            ring="person"
            seen={isSeen}
            label={person.displayName.split(" ")[0] || person.displayName}
            accessibilityLabel={`${person.displayName}, new posts`}
            onPress={() => {
              markSeen(moment.key);
              router.push({ pathname: "/member/[id]", params: { id: person.id } });
            }}
          >
            <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={INNER} />
          </Bubble>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 14, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 },
  item: { width: 72, alignItems: "center", gap: 6 },
  bubble: { width: BUBBLE, height: BUBBLE, alignItems: "center", justifyContent: "center" },
  solidRing: { borderRadius: BUBBLE / 2, borderWidth: RING },
  inner: { width: INNER, height: INNER, borderRadius: INNER / 2, overflow: "hidden" },
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
  glyph: { color: ORANGE, fontSize: 28, fontWeight: "600" },
  label: { color: pin.text, fontSize: 12, fontWeight: "500", maxWidth: 72, textAlign: "center" },
});
