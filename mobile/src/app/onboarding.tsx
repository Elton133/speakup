import { ArrowLeft01Icon, Notification01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { SlideInLeft, SlideInRight, SlideOutLeft, SlideOutRight, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PhotoEditButton, usePhotoChange } from "@/components/photo-edit";
import { PinAvatar } from "@/components/pin-ui";
import { MakeFriendsDeck } from "@/components/make-friends-deck";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { MAX_INTERESTS } from "@/api/feed";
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
            { backgroundColor: canNext ? ORANGE : "#1A1A1A" },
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
  return (
    <>
      <Heading title="People worth hearing" detail="Swipe right to follow, left to pass. Their conversations show up in your feed." />
      <MakeFriendsDeck height={380} />
    </>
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
      {["Someone replies to you or mentions you", "A new follower", "A conversation in your forooms gets going"].map((line) => (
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
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#121212" },
  progress: { flex: 1, flexDirection: "row", gap: 6 },
  progressBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: "#1C1C1C" },
  skip: { height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#121212" },
  skipLabel: { color: pin.text, fontSize: 15, fontWeight: "600", lineHeight: 18 },
  title: { color: pin.text, fontFamily: "TitanOne", fontSize: 30, lineHeight: 36 },
  detail: { color: pin.muted, fontSize: 16, lineHeight: 23 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 16, height: 42, borderRadius: 21, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1.5, borderColor: "#1C1C1C" },
  chipOn: { backgroundColor: ORANGE, borderColor: ORANGE },
  chipLabel: { color: "#D8D8D2", fontSize: 15, fontWeight: "600" },
  bubble: { marginTop: 6, padding: 18, paddingBottom: 12, borderRadius: 26, borderCurve: "continuous", backgroundColor: "#121212", minHeight: 150 },
  bubbleInput: { minHeight: 96, color: pin.text, fontFamily: "GoogleSansFlex", fontSize: 17, lineHeight: 24, padding: 0, textAlignVertical: "top" },
  counter: { alignSelf: "flex-end", color: pin.muted, fontSize: 12 },
  bubbleTail: {
    position: "absolute",
    bottom: -12,
    left: "50%",
    marginLeft: -12,
    width: 24,
    height: 24,
    backgroundColor: "#121212",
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
    backgroundColor: "#1A1A1A",
    justifyContent: "space-between",
  },
  cardBehind: { backgroundColor: "#161616" },
  cardTop: { flexDirection: "row", gap: 16, alignItems: "flex-start" },
  cardName: { color: pin.text, fontSize: 22, fontWeight: "700", lineHeight: 27 },
  cardActions: { flexDirection: "row", justifyContent: "center", gap: 48 },
  cardAction: { alignItems: "center", gap: 8 },
  cardActionCircle: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center" },
  cardActionLabel: { color: pin.text, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  stamp: { position: "absolute", top: 120, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 12, borderWidth: 4 },
  stampFollow: { left: 26, borderColor: ORANGE, transform: [{ rotate: "-14deg" }] },
  stampNah: { right: 26, borderColor: "#FFFFFF", transform: [{ rotate: "14deg" }] },
  stampText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 40, lineHeight: 48 },
  deckDone: { alignItems: "center", gap: 8, paddingVertical: 40 },
  deckDoneTitle: { color: pin.text, fontSize: 20, fontWeight: "700" },
  follow: { height: 36, paddingHorizontal: 16, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  following: { backgroundColor: "#1A1A1A" },
  followLabel: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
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
