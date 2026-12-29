import { ArrowLeft01Icon, Notification01Icon, UserAdd01Icon, ViewOffSlashIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  SlideInLeft,
  SlideInRight,
  SlideOutLeft,
  SlideOutRight,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PhotoEditButton, usePhotoChange } from "@/components/photo-edit";
import { PinAvatar } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { MAX_INTERESTS } from "@/api/feed";
import { useSuggestedPeople, useToggleFollow, type SuggestedPerson } from "@/api/users";
import { TOPICS } from "@/data/topics";
import { api } from "@/lib/api-client";
import { registerForPushNotificationsAsync } from "@/services/notifications";
import { EASE_OUT } from "@/theme/motion";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const STEPS = ["topics", "story", "people", "alerts"] as const;
type Step = (typeof STEPS)[number];
const MIN_TOPICS = 3;

/**
 * First run for a new member, once: what they want to talk about, who they
 * are, who to follow, and whether to hear about replies. Every step saves
 * something real, and every step can be skipped. Finishing (or skipping the
 * last step) marks the account onboarded, which opens the app.
 */
export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const toast = useToast();
  const { user, refreshUser } = useAuth();

  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [busy, setBusy] = useState(false);
  const step: Step = STEPS[index];

  const [topics, setTopics] = useState<string[]>([]);
  const [bio, setBio] = useState(user?.bio ?? "");

  const entering = useMemo(() => (reduced ? undefined : (dir > 0 ? SlideInRight : SlideInLeft).duration(300).easing(EASE_OUT)), [dir, reduced]);
  const exiting = useMemo(() => (reduced ? undefined : (dir > 0 ? SlideOutLeft : SlideOutRight).duration(240).easing(EASE_OUT)), [dir, reduced]);

  function go(to: number) {
    setDir(to > index ? 1 : -1);
    setIndex(to);
  }

  async function finish() {
    setBusy(true);
    try {
      await api("/users/me", { method: "PATCH", data: { onboarded: true } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // The refreshed account no longer needs onboarding, so the root
      // navigator swaps this screen for the app.
      await refreshUser();
    } catch (e) {
      toast({ title: "Couldn't finish setting up", detail: errorText(e), tone: "error" });
      setBusy(false);
    }
  }

  /** Saves this step's answer (if any), then moves on. */
  async function next(skip = false) {
    if (busy) return;
    if (!skip) {
      setBusy(true);
      try {
        if (step === "topics" && topics.length) {
          await api("/feed/interests", { method: "PUT", data: { topics } });
        }
        if (step === "story" && bio.trim() !== (user?.bio ?? "")) {
          await api("/users/me", { method: "PATCH", data: { bio: bio.trim() } });
        }
        if (step === "alerts") {
          // Asks iOS for permission and registers this phone. A refusal (or a
          // simulator) is fine: they can turn it on later in Settings.
          await registerForPushNotificationsAsync().catch(() => undefined);
        }
      } catch (e) {
        toast({ title: "Couldn't save that", detail: errorText(e), tone: "error" });
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    Haptics.selectionAsync();
    if (index === STEPS.length - 1) await finish();
    else go(index + 1);
  }

  const canNext = step !== "topics" || topics.length >= MIN_TOPICS;
  const label =
    step === "topics"
      ? topics.length >= MIN_TOPICS
        ? "Next"
        : `Pick ${MIN_TOPICS - topics.length} more`
      : step === "alerts"
        ? "Turn on notifications"
        : "Next";

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.topbar}>
        {index > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => go(index - 1)} style={styles.round}>
            <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} />
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
        <View style={styles.progress} accessible accessibilityLabel={`Step ${index + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <View key={s} style={[styles.progressBar, i <= index && { backgroundColor: ORANGE }]} />
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Skip this step" hitSlop={10} onPress={() => next(true)} style={styles.skip}>
          <Text style={styles.skipLabel}>Skip</Text>
        </Pressable>
      </View>

      <View style={{ flex: 1, overflow: "hidden" }}>
        <Animated.View key={step} entering={entering} exiting={exiting} style={StyleSheet.absoluteFill}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 24, gap: 10 }}
          >
            {step === "topics" ? <TopicsStep selected={topics} onChange={setTopics} /> : null}
            {step === "story" ? <StoryStep bio={bio} onBio={setBio} /> : null}
            {step === "people" ? <PeopleStep /> : null}
            {step === "alerts" ? <AlertsStep /> : null}
          </ScrollView>
        </Animated.View>
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: !canNext, busy }}
          disabled={!canNext || busy}
          onPress={() => next()}
          style={({ pressed }) => [
            styles.next,
            { backgroundColor: canNext ? ORANGE : "#2A2A28" },
            pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
          ]}
        >
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.nextLabel, !canNext && { color: "#8B8B8B" }]}>{label}</Text>}
        </Pressable>
        {step === "alerts" ? (
          <Pressable accessibilityRole="button" onPress={() => next(true)} hitSlop={8} style={styles.later}>
            <Text style={styles.laterLabel}>Not now</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------- steps ---- */

function Heading({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={{ gap: 8, marginBottom: 14 }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.25} style={styles.title}>
        {title}
      </Text>
      <Text style={styles.detail}>{detail}</Text>
    </View>
  );
}

function TopicsStep({ selected, onChange }: { selected: string[]; onChange: (t: string[]) => void }) {
  const toast = useToast();
  function toggle(topic: string) {
    if (selected.includes(topic)) return onChange(selected.filter((t) => t !== topic));
    if (selected.length >= MAX_INTERESTS) {
      toast({ title: `Up to ${MAX_INTERESTS} for now`, detail: "You can change these any time." });
      return;
    }
    Haptics.selectionAsync();
    onChange([...selected, topic]);
  }
  return (
    <>
      <Heading title="What do you love talking about?" detail={`Pick at least ${MIN_TOPICS}. Your feed starts with these, and you can change them any time.`} />
      <View style={styles.chips}>
        {TOPICS.map((topic) => {
          const on = selected.includes(topic);
          return (
            <Pressable
              key={topic}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(topic)}
              style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && { opacity: 0.8 }]}
            >
              <Text style={[styles.chipLabel, on && { color: "#FFFFFF" }]}>{topic}</Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

function StoryStep({ bio, onBio }: { bio: string; onBio: (b: string) => void }) {
  const { user, refreshUser } = useAuth();
  const photo = usePhotoChange("avatar", Boolean(user?.avatarUrl), async (avatarUrl) => {
    await api("/users/me", { method: "PATCH", data: { avatarUrl } });
    await refreshUser();
  });
  return (
    <>
      <Heading title="What's your story?" detail="A photo and a line about you make it easier for people to say hi." />
      {/* The bio sits in a speech bubble that points at your photo. */}
      <View style={styles.bubble}>
        <TextInput
          value={bio}
          onChangeText={onBio}
          multiline
          maxLength={160}
          placeholder="Introduce yourself. What do you care about? What are you curious about?"
          placeholderTextColor="#8B8B8B"
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          accessibilityLabel="Your bio"
          style={styles.bubbleInput}
        />
        <Text style={styles.counter}>{bio.length}/160</Text>
        <View style={styles.bubbleTail} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={user?.avatarUrl ? "Change profile photo" : "Add profile photo"}
        onPress={photo.open}
        style={styles.avatarWrap}
      >
        <View style={styles.avatarRing}>
          <PinAvatar name={user?.displayName ?? ""} color={user?.avatarColor ?? ORANGE} url={user?.avatarUrl} size={96} />
        </View>
        <PhotoEditButton label="Add profile photo" busy={photo.busy} onPress={photo.open} style={{ right: 0, bottom: 0 }} />
      </Pressable>
      <Text style={[styles.detail, { textAlign: "center", fontSize: 13 }]}>
        {user?.avatarUrl ? "Looking good." : "Tap to add a photo"}
      </Text>
    </>
  );
}

function PeopleStep() {
  const suggested = useSuggestedPeople();
  const toggle = useToggleFollow();
  const [index, setIndex] = useState(0);
  const people = suggested.data ?? [];
  const left = people.slice(index);
  return (
    <>
      <Heading title="People worth hearing" detail="Swipe right to follow, left to pass. Their conversations show up in your feed." />
      {suggested.isPending ? <ActivityIndicator color={pin.muted} style={{ marginTop: 24 }} /> : null}
      {!suggested.isPending && !left.length ? (
        <View style={styles.deckDone}>
          <Text style={styles.deckDoneTitle}>{people.length ? "That's everyone for now" : "You're early"}</Text>
          <Text style={[styles.detail, { textAlign: "center" }]}>
            {people.length ? "Find more people any time in Explore." : "As more people join, you'll find them in Explore."}
          </Text>
        </View>
      ) : null}
      {left.length ? (
        <SwipeDeck
          key={left[0].id}
          person={left[0]}
          next={left[1]}
          onDecide={(follow) => {
            const person = left[0];
            if (follow) toggle.mutate({ userId: person.id, handle: person.handle, on: true });
            setIndex((i) => i + 1);
          }}
        />
      ) : null}
    </>
  );
}

const FLY = 520;
const DECIDE_AT = 110;

/**
 * One person at a time, like a hand of cards. Drag right to follow, left to
 * pass ("nah"), or use the buttons; the card flies off and the next one,
 * waiting just behind, steps up.
 */
function SwipeDeck({ person, next, onDecide }: { person: SuggestedPerson; next?: SuggestedPerson; onDecide: (follow: boolean) => void }) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  function decided(follow: boolean) {
    Haptics.impactAsync(follow ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onDecide(follow);
  }
  function fling(follow: boolean) {
    x.set(withTiming(follow ? FLY : -FLY, { duration: 260 }, (finished) => {
      if (finished) scheduleOnRN(decided, follow);
    }));
  }

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      x.set(e.translationX);
      y.set(e.translationY);
    })
    .onEnd((e) => {
      const far = Math.abs(e.translationX) > DECIDE_AT || Math.abs(e.velocityX) > 900;
      if (far) {
        const follow = e.translationX > 0;
        x.set(withTiming(follow ? FLY : -FLY, { duration: 220 }, (finished) => {
          if (finished) scheduleOnRN(decided, follow);
        }));
      } else {
        x.set(withSpring(0, { damping: 16, stiffness: 180 }));
        y.set(withSpring(0, { damping: 16, stiffness: 180 }));
      }
    });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() * 0.25 }, { rotate: `${x.get() / 18}deg` }],
  }));
  const followStamp = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [20, DECIDE_AT], [0, 1], Extrapolation.CLAMP) }));
  const nahStamp = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [-DECIDE_AT, -20], [1, 0], Extrapolation.CLAMP) }));
  const behind = useAnimatedStyle(() => {
    const t = interpolate(Math.abs(x.get()), [0, DECIDE_AT], [0, 1], Extrapolation.CLAMP);
    return { transform: [{ scale: 0.93 + t * 0.07 }, { translateY: 16 - t * 16 }], opacity: 0.6 + t * 0.4 };
  });

  return (
    <View style={styles.deck}>
      {next ? (
        <Animated.View style={[styles.card, styles.cardBehind, behind]} pointerEvents="none">
          <PersonCard person={next} />
        </Animated.View>
      ) : null}
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.card, cardStyle]}>
          <PersonCard person={person} />
          <Animated.View style={[styles.stamp, styles.stampFollow, followStamp]} pointerEvents="none">
            <Text style={[styles.stampText, { color: ORANGE }]}>follow</Text>
          </Animated.View>
          <Animated.View style={[styles.stamp, styles.stampNah, nahStamp]} pointerEvents="none">
            <Text style={styles.stampText}>nah</Text>
          </Animated.View>
          <View style={styles.cardActions}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Not now, ${person.displayName}`} onPress={() => fling(false)} style={styles.cardAction}>
              <View style={[styles.cardActionCircle, { backgroundColor: "#141413" }]}>
                <Icon icon={ViewOffSlashIcon} size={24} color="#FFFFFF" strokeWidth={1.7} />
              </View>
              <Text style={styles.cardActionLabel}>not now</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Follow ${person.displayName}`} onPress={() => fling(true)} style={styles.cardAction}>
              <View style={[styles.cardActionCircle, { backgroundColor: ORANGE }]}>
                <Icon icon={UserAdd01Icon} size={24} color="#FFFFFF" strokeWidth={1.8} />
              </View>
              <Text style={styles.cardActionLabel}>follow</Text>
            </Pressable>
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function PersonCard({ person }: { person: SuggestedPerson }) {
  return (
    <View style={styles.cardTop}>
      <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={104} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={2} style={styles.cardName}>
          {person.displayName}
        </Text>
        <Text numberOfLines={1} style={styles.personMeta}>
          @{person.handle}
        </Text>
        <Text numberOfLines={3} style={[styles.personMeta, { color: "#C8C8C2", marginTop: 6 }]}>
          {person.followedByYourFollows > 0 ? `Followed by ${person.followedByYourFollows} you follow` : person.bio || "New voice on Forooms"}
        </Text>
      </View>
    </View>
  );
}

function AlertsStep() {
  return (
    <>
      <View style={styles.bell}>
        <View style={styles.bellGlow} />
        <Icon icon={Notification01Icon} size={44} color="#FFFFFF" strokeWidth={1.6} />
      </View>
      <Heading title="Don't miss a reply" detail="We'll only tell you about things that matter:" />
      {["Someone replies to you or mentions you", "A new follower", "A conversation in your forums gets going"].map((line) => (
        <View key={line} style={styles.point}>
          <View style={styles.pointDot} />
          <Text style={styles.pointText}>{line}</Text>
        </View>
      ))}
      <Text style={[styles.detail, { marginTop: 10, fontSize: 13 }]}>You can change what you get in Settings, any time.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: pin.bg },
  topbar: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, height: 48 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#1E1E1C" },
  progress: { flex: 1, flexDirection: "row", gap: 6 },
  progressBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: "#2E2E2B" },
  skip: { height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#1E1E1C" },
  skipLabel: { color: pin.text, fontSize: 15, fontWeight: "600", lineHeight: 18 },
  title: { color: pin.text, fontFamily: "TitanOne", fontSize: 30, lineHeight: 36 },
  detail: { color: pin.muted, fontSize: 16, lineHeight: 23 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 16, height: 42, borderRadius: 21, justifyContent: "center", backgroundColor: "#1E1E1C", borderWidth: 1.5, borderColor: "#2E2E2B" },
  chipOn: { backgroundColor: ORANGE, borderColor: ORANGE },
  chipLabel: { color: "#D8D8D2", fontSize: 15, fontWeight: "600" },
  bubble: { marginTop: 6, padding: 18, paddingBottom: 12, borderRadius: 26, borderCurve: "continuous", backgroundColor: "#1E1E1C", minHeight: 150 },
  bubbleInput: { minHeight: 96, color: pin.text, fontFamily: "GoogleSansFlex", fontSize: 17, lineHeight: 24, padding: 0, textAlignVertical: "top" },
  counter: { alignSelf: "flex-end", color: pin.muted, fontSize: 12 },
  bubbleTail: {
    position: "absolute",
    bottom: -12,
    left: "50%",
    marginLeft: -12,
    width: 24,
    height: 24,
    backgroundColor: "#1E1E1C",
    transform: [{ rotate: "45deg" }],
    borderRadius: 4,
  },
  avatarWrap: { alignSelf: "center", marginTop: 22 },
  avatarRing: { padding: 4, borderRadius: 60, borderWidth: 2, borderColor: ORANGE },
  person: { flexDirection: "row", alignItems: "center", gap: 12 },
  personName: { color: pin.text, fontSize: 16, fontWeight: "600" },
  personMeta: { color: pin.muted, fontSize: 13, marginTop: 2 },
  deck: { height: 360, marginTop: 6 },
  card: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 340,
    padding: 22,
    borderRadius: 32,
    borderCurve: "continuous",
    backgroundColor: "#2A2A28",
    justifyContent: "space-between",
  },
  cardBehind: { backgroundColor: "#222220" },
  cardTop: { flexDirection: "row", gap: 16, alignItems: "flex-start" },
  cardName: { color: pin.text, fontSize: 22, fontWeight: "700", lineHeight: 27 },
  cardActions: { flexDirection: "row", justifyContent: "center", gap: 48 },
  cardAction: { alignItems: "center", gap: 8 },
  cardActionCircle: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center" },
  cardActionLabel: { color: pin.text, fontSize: 15, fontWeight: "700" },
  stamp: { position: "absolute", top: 120, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 12, borderWidth: 4 },
  stampFollow: { left: 26, borderColor: ORANGE, transform: [{ rotate: "-14deg" }] },
  stampNah: { right: 26, borderColor: "#FFFFFF", transform: [{ rotate: "14deg" }] },
  stampText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 40, lineHeight: 48 },
  deckDone: { alignItems: "center", gap: 8, paddingVertical: 40 },
  deckDoneTitle: { color: pin.text, fontSize: 20, fontWeight: "700" },
  follow: { height: 36, paddingHorizontal: 16, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  following: { backgroundColor: "#2A2A28" },
  followLabel: { color: "#FFFFFF", fontSize: 15, fontWeight: "600", lineHeight: 18 },
  bell: { alignSelf: "flex-start", width: 96, height: 96, borderRadius: 30, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: ORANGE, marginBottom: 22, overflow: "hidden" },
  bellGlow: { position: "absolute", top: -30, right: -30, width: 90, height: 90, borderRadius: 45, backgroundColor: "rgba(255,255,255,0.22)" },
  point: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
  pointDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  pointText: { flex: 1, color: pin.text, fontSize: 16, lineHeight: 22 },
  footer: { paddingHorizontal: 24, paddingTop: 8, gap: 6 },
  next: { height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  nextLabel: { color: "#FFFFFF", fontSize: 17, fontWeight: "700", lineHeight: 20 },
  later: { height: 40, alignItems: "center", justifyContent: "center" },
  laterLabel: { color: pin.muted, fontSize: 15, fontWeight: "600" },
});
