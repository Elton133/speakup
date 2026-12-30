import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar } from "@/components/pin-ui";
import { useFollowingRecent, type RecentPerson } from "@/api/users";
import { useAuth } from "@/auth/auth-context";
import { cardById, cardFor } from "@/theme/cards";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
/** Tall rounded ovals, after the third design in new1.png. */
const W = 80;
const H = 108;
const RING = 2.5;
const GAP = 3;
const FACE = 34;

/* ------------------------------------------------------------- seen ---- */

/** Ovals opened this session. In memory only: a fresh launch starts fresh. */
const seenThisSession = new Set<string>();

function useSeen() {
  const [seen, setSeen] = useState(() => new Set(seenThisSession));
  const mark = (key: string) => {
    seenThisSession.add(key);
    setSeen(new Set(seenThisSession));
  };
  return [seen, mark] as const;
}

/* ------------------------------------------------------------- ring ---- */

/** The oval's outline: a warm gradient until opened, then a quiet gray. */
function OvalRing({ seen }: { seen: boolean }) {
  const id = `oval${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFB36B" />
          <Stop offset="0.5" stopColor={ORANGE} />
          <Stop offset="1" stopColor="#D9485F" />
        </LinearGradient>
      </Defs>
      <Rect
        x={RING / 2}
        y={RING / 2}
        width={W - RING}
        height={H - RING}
        rx={(W - RING) / 2}
        ry={(W - RING) / 2}
        stroke={seen ? "#333333" : `url(#${id})`}
        strokeWidth={RING}
        fill="none"
      />
    </Svg>
  );
}

/* ------------------------------------------------------------- oval ---- */

function Oval({
  index,
  seen,
  label,
  accessibilityLabel,
  onPress,
  children,
  face,
}: {
  index: number;
  seen: boolean;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  /** What fills the oval. */
  children: ReactNode;
  /** The small round photo on the bottom edge. */
  face?: ReactNode;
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
    transform: [{ scale: (0.6 + pop.get() * 0.4) * press.get() }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={seen ? "Seen" : undefined}
      onPress={onPress}
      onPressIn={() => press.set(withTiming(0.94, { duration: 90 }))}
      onPressOut={() => press.set(withSpring(1, { damping: 26, stiffness: 300 }))}
      style={styles.item}
    >
      <Animated.View style={[styles.oval, style]}>
        <OvalRing seen={seen} />
        <View style={styles.inner}>{children}</View>
        {face ? <View style={styles.face}>{face}</View> : null}
      </Animated.View>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.label, seen && { color: pin.muted }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/* -------------------------------------------------------------- row ---- */

type Moment = { kind: "question"; key: string } | { kind: "person"; key: string; person: RecentPerson };

/**
 * The status row at the top of Home: today's question, then people you
 * follow who posted in the last two days. Each is a tall oval: a person's
 * profile card fills theirs (one of the Forooms cards if they haven't set
 * one), with their photo on the bottom edge. Opened ovals turn gray for the
 * rest of the session.
 */
export function MomentsRow() {
  const { user } = useAuth();
  const following = useFollowingRecent(Boolean(user));
  const [seen, markSeen] = useSeen();
  const questionCard = cardFor({ id: `question:${new Date().toDateString()}` });

  const moments = useMemo<Moment[]>(() => {
    const items: Moment[] = [{ kind: "question", key: "question:today" }];
    for (const person of following.data ?? []) {
      if (person.id === user?.id) continue;
      items.push({ kind: "person", key: `member:${person.id}:${person.postedAt}`, person });
    }
    return items;
  }, [following.data, user?.id]);

  // Unseen first, keeping each group's order, so fresh things lead.
  const ordered = [
    ...moments.filter((m) => m.kind === "question"),
    ...moments.filter((m) => m.kind !== "question" && !seen.has(m.key)),
    ...moments.filter((m) => m.kind !== "question" && seen.has(m.key)),
  ];

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityLabel="Moments">
      {ordered.map((moment, index) => {
        const isSeen = seen.has(moment.key);
        if (moment.kind === "question") {
          return (
            <Oval
              key={moment.key}
              index={index}
              seen={isSeen}
              label="today's question"
              accessibilityLabel="Today's question"
              onPress={() => {
                markSeen(moment.key);
                router.push("/question/today" as Href);
              }}
            >
              <Image source={questionCard.image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
              <View style={[StyleSheet.absoluteFill, styles.wash]} />
              <View style={styles.question}>
                <Text maxFontSizeMultiplier={1} style={styles.questionMark}>
                  ?
                </Text>
                <Text maxFontSizeMultiplier={1} style={styles.questionText}>
                  today&apos;s{"\n"}question
                </Text>
              </View>
            </Oval>
          );
        }
        const { person } = moment;
        // Their own card as the cover when they've picked one, else one of ours.
        const cover = cardById(person.profileCard) ?? cardFor({ id: person.id });
        return (
          <Oval
            key={moment.key}
            index={index}
            seen={isSeen}
            label={person.displayName.split(" ")[0] || person.displayName}
            accessibilityLabel={`${person.displayName}, new posts`}
            onPress={() => {
              markSeen(moment.key);
              router.push({ pathname: "/member/[id]", params: { id: person.id } });
            }}
            face={<PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={FACE} />}
          >
            <Image source={cover.image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
            {/* A big, soft version of their photo over the card, when they have one. */}
            {person.avatarUrl ? <Image source={{ uri: person.avatarUrl }} alt="" contentFit="cover" style={[StyleSheet.absoluteFill, { opacity: 0.92 }]} /> : null}
          </Oval>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 14 },
  item: { width: W, alignItems: "center", gap: 8 },
  oval: { width: W, height: H, alignItems: "center", justifyContent: "center" },
  inner: {
    width: W - (RING + GAP) * 2,
    height: H - (RING + GAP) * 2,
    borderRadius: (W - (RING + GAP) * 2) / 2,
    overflow: "hidden",
    backgroundColor: "#121212",
  },
  // Inside the oval, at its bottom, as in the reference.
  face: { position: "absolute", bottom: RING + GAP + 6, padding: 2, borderRadius: FACE / 2 + 2, backgroundColor: "#FFFFFF" },
  wash: { backgroundColor: "rgba(0,0,0,0.28)" },
  question: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  questionMark: { color: "#FFFFFF", fontSize: 30, fontFamily: "TitanOne", lineHeight: 34 },
  questionText: { color: "#FFFFFF", fontSize: 12, fontFamily: "TitanOne", lineHeight: 14, textAlign: "center" },
  label: { color: pin.text, fontSize: 12, fontWeight: "600", maxWidth: W, textAlign: "center", marginTop: 4 },
});
