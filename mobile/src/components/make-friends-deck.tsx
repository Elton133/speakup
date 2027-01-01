import { UserAdd01Icon, EyeClosedIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { usePassPerson, useSuggestedPeople, useToggleFollow, type SuggestedPerson } from "@/api/users";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const FLY = 520;
const DECIDE_AT = 110;

/**
 * Make friends: suggested people one card at a time. Swipe right or tap
 * follow to follow; swipe left or tap "not now" to pass ("nah"). Used on the
 * Make friends screen and in onboarding.
 */
export function MakeFriendsDeck({ height = 440 }: { height?: number }) {
  const suggested = useSuggestedPeople(true, 20);
  const toggle = useToggleFollow();
  const pass = usePassPerson();
  const [index, setIndex] = useState(0);
  const people = suggested.data ?? [];
  const left = people.slice(index);

  if (suggested.isPending) return <ActivityIndicator color={pin.muted} style={{ marginTop: 40 }} />;
  if (!left.length) {
    return (
      <View style={styles.done}>
        <Text style={styles.doneTitle}>{people.length ? "That's everyone for now" : "You're early"}</Text>
        <Text style={styles.doneText}>
          {people.length ? "Check back soon for more people to meet." : "As more people join, you'll find them here."}
        </Text>
        {people.length ? (
          // People you followed or passed on drop out, so this brings new faces.
          <Pressable
            accessibilityRole="button"
            disabled={suggested.isFetching}
            onPress={() => {
              void suggested.refetch().then(() => setIndex(0));
            }}
            style={({ pressed }) => [styles.more, (pressed || suggested.isFetching) && { opacity: 0.7 }]}
          >
            <Text style={styles.moreText}>{suggested.isFetching ? "looking…" : "show me more"}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <SwipeCard
      key={left[0].id}
      height={height}
      person={left[0]}
      next={left[1]}
      onDecide={(follow) => {
        const person = left[0];
        if (follow) toggle.mutate({ userId: person.id, handle: person.handle, on: true });
        // "Not now" is remembered, so they don't come straight back.
        else pass.mutate(person.id);
        setIndex((i) => i + 1);
      }}
    />
  );
}

function SwipeCard({
  person,
  next,
  height,
  onDecide,
}: {
  person: SuggestedPerson;
  next?: SuggestedPerson;
  height: number;
  onDecide: (follow: boolean) => void;
}) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  function decided(follow: boolean) {
    Haptics.impactAsync(follow ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onDecide(follow);
  }
  function fling(follow: boolean) {
    x.set(
      withTiming(follow ? FLY : -FLY, { duration: 260 }, (finished) => {
        if (finished) scheduleOnRN(decided, follow);
      }),
    );
  }

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      x.set(e.translationX);
      y.set(e.translationY);
    })
    .onEnd((e) => {
      if (Math.abs(e.translationX) > DECIDE_AT || Math.abs(e.velocityX) > 900) {
        const follow = e.translationX > 0;
        x.set(
          withTiming(follow ? FLY : -FLY, { duration: 220 }, (finished) => {
            if (finished) scheduleOnRN(decided, follow);
          }),
        );
      } else {
        x.set(withSpring(0, { damping: 26, stiffness: 200 }));
        y.set(withSpring(0, { damping: 26, stiffness: 200 }));
      }
    });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() * 0.25 }, { rotate: `${x.get() / 18}deg` }],
  }));
  const followStamp = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [20, DECIDE_AT], [0, 1], Extrapolation.CLAMP) }));
  const nahStamp = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [-DECIDE_AT, -20], [1, 0], Extrapolation.CLAMP) }));
  const behind = useAnimatedStyle(() => {
    const t = interpolate(Math.abs(x.get()), [0, DECIDE_AT], [0, 1], Extrapolation.CLAMP);
    return { transform: [{ rotate: `${4 - t * 4}deg` }, { scale: 0.95 + t * 0.05 }], opacity: 0.6 + t * 0.4 };
  });

  return (
    <View style={{ height: height + 24 }}>
      {next ? (
        <Animated.View style={[styles.card, styles.cardBehind, { height }, behind]} pointerEvents="none">
          <Face person={next} />
        </Animated.View>
      ) : null}
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.card, { height }, cardStyle]}>
          <Face person={person} />
          <Animated.View style={[styles.stamp, styles.stampFollow, followStamp]} pointerEvents="none">
            <Text style={[styles.stampText, { color: ORANGE }]}>follow</Text>
          </Animated.View>
          <Animated.View style={[styles.stamp, styles.stampNah, nahStamp]} pointerEvents="none">
            <Text style={styles.stampText}>nah</Text>
          </Animated.View>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Not now, ${person.displayName}`} onPress={() => fling(false)} style={styles.action}>
              <View style={[styles.circle, { backgroundColor: "#121212" }]}>
                <Icon icon={EyeClosedIcon} size={26} color="#FFFFFF" strokeWidth={1.7} />
              </View>
              <Text style={styles.actionLabel}>not now</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Follow ${person.displayName}`} onPress={() => fling(true)} style={styles.action}>
              <View style={[styles.circle, { backgroundColor: ORANGE }]}>
                <Icon icon={UserAdd01Icon} size={26} color="#FFFFFF" strokeWidth={1.8} />
              </View>
              <Text style={styles.actionLabel}>follow</Text>
            </Pressable>
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

/** Photo (a rounded square), name, @handle, and their followers and friends. */
function Face({ person }: { person: SuggestedPerson }) {
  return (
    <View style={styles.face}>
      <View style={[styles.photo, { backgroundColor: person.avatarColor }]}>
        {person.avatarUrl ? (
          <Image source={{ uri: person.avatarUrl }} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
        ) : (
          <Text style={styles.initial}>{person.displayName.trim().charAt(0).toUpperCase()}</Text>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={styles.name}>
          {person.displayName}
        </Text>
        <Text numberOfLines={1} style={styles.handle}>
          @{person.handle}
        </Text>
        {person.reason ? (
          <Text numberOfLines={1} style={styles.reason}>
            {person.reason}
          </Text>
        ) : null}
        <View style={styles.counts}>
          <View>
            <Text style={styles.count}>{formatCount(person.followers ?? 0)}</Text>
            <Text style={styles.countLabel}>followers</Text>
          </View>
          <View>
            <Text style={styles.count}>{formatCount(person.friends ?? 0)}</Text>
            <Text style={styles.countLabel}>friends</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    padding: 22,
    borderRadius: 34,
    borderCurve: "continuous",
    backgroundColor: "#141414",
    justifyContent: "space-between",
  },
  cardBehind: { backgroundColor: "#161616" },
  face: { flexDirection: "row", gap: 16, alignItems: "flex-start" },
  photo: { width: 112, height: 112, borderRadius: 34, borderCurve: "continuous", overflow: "hidden", alignItems: "center", justifyContent: "center" },
  initial: { color: "#FFFFFF", fontSize: 44, fontWeight: "800" },
  name: { color: pin.text, fontSize: 21, fontWeight: "800", lineHeight: 26 },
  handle: { color: pin.muted, fontSize: 14 },
  reason: { color: "#EC5800", fontSize: 13, fontWeight: "600", marginTop: 2 },
  more: { marginTop: 16, alignSelf: "center", height: 44, paddingHorizontal: 22, borderRadius: 22, justifyContent: "center", backgroundColor: "#EC5800" },
  moreText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 16, lineHeight: 21 },
  counts: { flexDirection: "row", gap: 22, marginTop: 10 },
  count: { color: pin.text, fontSize: 18, fontWeight: "800" },
  countLabel: { color: pin.muted, fontSize: 13 },
  actions: { flexDirection: "row", justifyContent: "center", gap: 44, paddingBottom: 6 },
  action: { alignItems: "center", gap: 10 },
  circle: { width: 66, height: 66, borderRadius: 33, alignItems: "center", justifyContent: "center" },
  actionLabel: { color: pin.text, fontFamily: "TitanOne", fontSize: 16, lineHeight: 21 },
  stamp: { position: "absolute", top: 160, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 12, borderWidth: 4 },
  stampFollow: { left: 26, borderColor: ORANGE, transform: [{ rotate: "-14deg" }] },
  stampNah: { right: 26, borderColor: "#FFFFFF", transform: [{ rotate: "14deg" }] },
  stampText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 44, lineHeight: 52 },
  done: { alignItems: "center", gap: 8, paddingVertical: 48 },
  doneTitle: { color: pin.text, fontSize: 20, fontWeight: "800" },
  doneText: { color: pin.muted, fontSize: 15, textAlign: "center" },
});
