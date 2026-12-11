import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  ReduceMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { MockAvatar } from "@/components/social-ui";
import { people } from "@/data/mock-social";
import { pin } from "@/theme/pin";

export const ONBOARDED_KEY = "speakup.onboarded.v2";
const REPLAY_ONBOARDING_IN_DEVELOPMENT = true;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ORANGE = "#EC5800";

/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
const STEP_INTO_LIGHT = require("@/assets/brand/step-into-light.png");
const SHARE_THE_LIGHT = require("@/assets/brand/share-the-light.png");
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * The first three steps are introductions and carry a photo; the last two are
 * choices, and give the photo's room to the chips and the people list.
 */
const steps = [
  {
    eyebrow: "Welcome to SpeakUp",
    title: "Faith without pretending.",
    body: "A Christian social space for honest questions, Scripture, prayer and conversations that go somewhere.",
    photo: STEP_INTO_LIGHT,
  },
  {
    eyebrow: "Join the conversation",
    title: "Your voice belongs here.",
    body: "Respond with a thought, testimony, prayer, audio or video and help faith-filled conversations grow.",
    photo: SHARE_THE_LIGHT,
  },
  {
    eyebrow: "Beyond the feed",
    title: "Faith should move.",
    body: "Find people and Circles carrying conviction into service, work and ordinary life.",
    photo: STEP_INTO_LIGHT,
  },
  {
    eyebrow: "Make it yours",
    title: "What strengthens your faith?",
    body: "Choose a few so your first feed already feels meaningful.",
    photo: null,
  },
  {
    eyebrow: "People worth hearing",
    title: "Start with honest voices.",
    body: "Follow people who make room for truth, grace and thoughtful faith.",
    photo: null,
  },
] as const;

const interests = [
  "Scripture",
  "Prayer",
  "Purpose",
  "Testimonies",
  "Honest questions",
  "Faith × culture",
  "Church life",
  "Relationships",
  "Serving others",
  "Worship",
];

export function Onboarding({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<string[]>(["Scripture", "Purpose", "Honest questions"]);
  const [followed, setFollowed] = useState<string[]>([people[0].id]);
  const current = steps[step];
  const last = step === steps.length - 1;
  const entering = useMemo(
    () => FadeInDown.duration(280).easing(EASE_OUT).reduceMotion(ReduceMotion.System),
    // A fresh animation per step, so each step's copy animates in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step],
  );

  function next() {
    Haptics.selectionAsync();
    if (last) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone();
    } else setStep((value) => value + 1);
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar style="light" />
      <View style={styles.topBar}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={styles.wordmark}>
          Speak<Text style={{ color: ORANGE }}>Up</Text>
        </Text>
        {!last ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip"
            onPress={onDone}
            hitSlop={10}
          >
            <Text style={styles.skip}>Skip</Text>
          </Pressable>
        ) : null}
      </View>

      {current.photo ? (
        <Animated.View
          key={`photo-${step}`}
          entering={FadeIn.duration(320).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(120)}
          style={[styles.photo, { height: Math.min(360, screen * 0.4) }]}
        >
          <Image
            source={current.photo}
            alt=""
            contentFit="cover"
            contentPosition={step === 2 ? "bottom" : "center"}
            transition={200}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}

      <Animated.View
        key={step}
        entering={entering}
        exiting={FadeOut.duration(120)}
        style={styles.copy}
      >
        <Text style={styles.eyebrow}>{current.eyebrow}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {current.title}
        </Text>
        <Text style={styles.body}>{current.body}</Text>
        {step === 3 ? (
          <View style={styles.interests}>
            {interests.map((interest) => {
              const active = selected.includes(interest);
              return (
                <Pressable
                  key={interest}
                  accessibilityRole="button"
                  accessibilityLabel={interest}
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelected((items) =>
                      active ? items.filter((item) => item !== interest) : [...items, interest],
                    );
                  }}
                  style={({ pressed }) => [
                    styles.interest,
                    { backgroundColor: active ? ORANGE : pin.fill },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text style={styles.interestLabel}>{interest}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : last ? (
          <View style={{ gap: 8, paddingTop: 8 }}>
            {people.slice(0, 3).map((person) => {
              const active = followed.includes(person.id);
              return (
                <Pressable
                  key={person.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${active ? "Unfollow" : "Follow"} ${person.name}`}
                  accessibilityState={{ selected: active }}
                  onPress={() =>
                    setFollowed((items) =>
                      active ? items.filter((item) => item !== person.id) : [...items, person.id],
                    )
                  }
                  style={styles.person}
                >
                  <MockAvatar person={person} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={styles.personName}>
                      {person.name}
                    </Text>
                    <Text numberOfLines={1} style={styles.personMeta}>
                      @{person.handle} · {person.bio}
                    </Text>
                  </View>
                  <View style={[styles.follow, { backgroundColor: active ? pin.fill : ORANGE }]}>
                    <Text style={styles.followLabel}>{active ? "Following" : "Follow"}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Animated.View>

      <View style={{ gap: 18, paddingTop: 24 }}>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {steps.map((_, index) => (
            <View
              key={index}
              style={[styles.progress, { backgroundColor: index <= step ? ORANGE : pin.fill }]}
            />
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={last ? "Enter SpeakUp" : "Continue"}
          onPress={next}
          style={({ pressed }) => [styles.primary, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.primaryLabel}>{last ? "Enter SpeakUp" : "Continue"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: pin.bg, paddingHorizontal: 20 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 36,
  },
  wordmark: { color: pin.text, fontSize: 24, fontWeight: "600", letterSpacing: -0.6 },
  skip: { color: pin.muted, fontSize: 16, fontWeight: "500" },
  photo: {
    marginTop: 20,
    borderRadius: 28,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.card,
  },
  copy: { flex: 1, justifyContent: "flex-end", gap: 12 },
  eyebrow: { color: ORANGE, fontSize: 13, fontWeight: "600" },
  title: { color: pin.text, fontSize: 28, lineHeight: 34, fontWeight: "600", letterSpacing: -0.4 },
  body: { color: pin.muted, fontSize: 16, lineHeight: 24 },
  interests: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 8 },
  interest: {
    height: 38,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderCurve: "continuous",
  },
  interestLabel: { color: pin.text, fontSize: 15, fontWeight: "500" },
  person: {
    minHeight: 64,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  personName: { color: pin.text, fontSize: 16, fontWeight: "600" },
  personMeta: { color: pin.muted, fontSize: 13 },
  follow: {
    height: 34,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderCurve: "continuous",
  },
  followLabel: { color: pin.text, fontSize: 14, fontWeight: "600" },
  progress: { flex: 1, height: 3, borderRadius: 2 },
  primary: {
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: ORANGE,
  },
  primaryLabel: { color: pin.text, fontSize: 17, fontWeight: "600" },
});

export function useOnboarded() {
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(ONBOARDED_KEY)
      .then((value) => {
        if (!cancelled)
          setOnboarded(__DEV__ && REPLAY_ONBOARDING_IN_DEVELOPMENT ? false : value === "1");
      })
      .catch(() => {
        if (!cancelled) setOnboarded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const complete = useCallback(() => {
    setOnboarded(true);
    AsyncStorage.setItem(ONBOARDED_KEY, "1").catch(() => undefined);
  }, []);
  return { onboarded, complete };
}
