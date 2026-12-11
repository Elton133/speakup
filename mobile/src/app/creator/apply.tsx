import { Add01Icon, ArrowLeft01Icon, Cancel01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { CreatorBadge } from "@/components/creator-badge";
import { CRAFT_COLOR } from "@/components/creators-rail";
import { Icon } from "@/components/icon";
import { errorText, useToast } from "@/components/toast";
import { CRAFTS, CRAFT_LABEL, useApplyAsCreator, type Craft, type CreatorLink, type CreatorProfile } from "@/api/creators";
import { goBack } from "@/lib/navigation";
import { EASE_OUT } from "@/theme/motion";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const TAGLINE_MAX = 80;
const MAX_LINKS = 3;
const STEPS = ["What you make", "How you'd say it", "Ready"] as const;

const CRAFT_HINT: Record<Craft, string> = {
  music: "Songs, worship, beats, spoken word",
  art: "Painting, drawing, illustration",
  film: "Shorts, docs, video essays",
  writing: "Poems, essays, stories, lyrics",
  design: "Posters, type, brand, layout",
  photography: "Portraits, street, everyday light",
};

function Progress({ step }: { step: number }) {
  const reduced = useReducedMotion();
  const fill = useSharedValue((step + 1) / STEPS.length);
  useEffect(() => {
    const to = (step + 1) / STEPS.length;
    fill.set(reduced ? to : withTiming(to, { duration: 320, easing: EASE_OUT }));
  }, [step, reduced, fill]);
  const style = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`}
      style={styles.progress}
    >
      <Animated.View style={[styles.progressFill, style]} />
    </View>
  );
}

function Done({ creator }: { creator: CreatorProfile }) {
  const reduced = useReducedMotion();
  const pop = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    if (!reduced) pop.set(withDelay(120, withSpring(1, { damping: 9, stiffness: 180 })));
  }, [reduced, pop]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }], opacity: Math.min(1, pop.get()) }));

  return (
    <View style={styles.done}>
      <Animated.View style={[styles.doneMark, style]}>
        <Icon icon={SparklesIcon} size={44} color={ORANGE} strokeWidth={1.6} />
      </Animated.View>
      <Animated.View entering={reduced ? undefined : FadeInDown.duration(420).delay(260)} style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={styles.doneTitle}>
          You’re a creator now
        </Text>
        <Text style={styles.doneDetail}>
          Your channel is open, so people can follow your work. New creators get a fair share of
          Spotlight and discovery from day one.
        </Text>
        <View style={styles.doneNote}>
          <CreatorBadge size={18} />
          <Text style={[styles.doneDetail, { flex: 1, fontSize: 14 }]}>
            The verified tick comes after a short review of your work. Keep posting.
          </Text>
        </View>
      </Animated.View>
      <View style={{ gap: 10, alignSelf: "stretch", marginTop: 12 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace({ pathname: "/channel/[id]", params: { id: creator.channelId } })}
          style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.primaryText}>Open your channel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => goBack()}
          style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.75 }]}
        >
          <Text style={styles.primaryText}>Back to profile</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Become a creator: crafts, a one-line tagline and links, then done. */
export default function ApplyScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const reduced = useReducedMotion();
  const apply = useApplyAsCreator();
  const [step, setStep] = useState(0);
  const [crafts, setCrafts] = useState<Craft[]>([]);
  const [tagline, setTagline] = useState("");
  const [links, setLinks] = useState<CreatorLink[]>([]);
  const [created, setCreated] = useState<CreatorProfile | null>(null);

  const cleanLinks = links
    .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
    .filter((l) => l.url)
    .map((l) => ({
      label: l.label || l.url.replace(/^https?:\/\//, "").split("/")[0],
      url: /^https?:\/\//.test(l.url) ? l.url : `https://${l.url}`,
    }));

  const canNext = step === 0 ? crafts.length > 0 : step === 1 ? tagline.trim().length >= 4 : !apply.isPending;

  function toggleCraft(craft: Craft) {
    Haptics.selectionAsync().catch(() => undefined);
    setCrafts((list) => (list.includes(craft) ? list.filter((c) => c !== craft) : [...list, craft]));
  }

  function next() {
    if (!canNext) return;
    if (step < 2) {
      setStep(step + 1);
      return;
    }
    apply.mutate(
      { crafts, tagline: tagline.trim(), links: cleanLinks },
      {
        onSuccess: ({ creator }) => setCreated(creator),
        onError: (error) => toast({ title: "Not sent", detail: errorText(error), tone: "error" }),
      },
    );
  }

  if (created) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}>
        <Done creator={created} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: pin.bg }}
      behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={step ? "Previous step" : "Close"}
          hitSlop={12}
          onPress={() => (step ? setStep(step - 1) : goBack())}
          style={styles.side}
        >
          <Icon icon={step ? ArrowLeft01Icon : Cancel01Icon} size={26} color={pin.text} strokeWidth={1.6} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          Become a creator
        </Text>
        <View style={styles.side} />
      </View>
      <Progress step={step} />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 16 }}
      >
        <Animated.View key={step} entering={reduced ? undefined : FadeIn.duration(260)} style={{ gap: 16 }}>
          <Text style={styles.stepTitle}>{STEPS[step]}</Text>

          {step === 0 ? (
            <>
              <Text style={styles.lead}>
                Pick what you make. You’ll get a creator profile, a portfolio and your own channel.
              </Text>
              <View style={{ gap: 10 }}>
                {CRAFTS.map((craft) => {
                  const on = crafts.includes(craft);
                  return (
                    <Pressable
                      key={craft}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`${CRAFT_LABEL[craft]}. ${CRAFT_HINT[craft]}`}
                      onPress={() => toggleCraft(craft)}
                      style={[styles.craft, on && { borderColor: CRAFT_COLOR[craft] }]}
                    >
                      <View style={[styles.craftDot, { backgroundColor: CRAFT_COLOR[craft] }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.craftName}>{CRAFT_LABEL[craft]}</Text>
                        <Text style={styles.craftHint}>{CRAFT_HINT[craft]}</Text>
                      </View>
                      <View style={[styles.check, on && { backgroundColor: CRAFT_COLOR[craft], borderColor: CRAFT_COLOR[craft] }]} />
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <Text style={styles.lead}>One line that tells people what your work is about.</Text>
              <View>
                <TextInput
                  value={tagline}
                  onChangeText={setTagline}
                  placeholder="Songs for slow mornings and loud questions"
                  placeholderTextColor={pin.muted}
                  accessibilityLabel="Tagline"
                  maxLength={TAGLINE_MAX}
                  keyboardAppearance="dark"
                  selectionColor={ORANGE}
                  style={styles.input}
                />
                <Text style={[styles.craftHint, { marginTop: 6, textAlign: "right" }]}>
                  {tagline.length}/{TAGLINE_MAX}
                </Text>
              </View>
              <Text style={styles.label}>Links (optional)</Text>
              {links.map((link, i) => (
                <View key={i} style={styles.linkRow}>
                  <TextInput
                    value={link.label}
                    onChangeText={(label) => setLinks(links.map((l, n) => (n === i ? { ...l, label } : l)))}
                    placeholder="Label"
                    placeholderTextColor={pin.muted}
                    accessibilityLabel={`Link ${i + 1} label`}
                    maxLength={20}
                    keyboardAppearance="dark"
                    selectionColor={ORANGE}
                    style={[styles.input, { width: 110 }]}
                  />
                  <TextInput
                    value={link.url}
                    onChangeText={(url) => setLinks(links.map((l, n) => (n === i ? { ...l, url } : l)))}
                    placeholder="yoursite.com"
                    placeholderTextColor={pin.muted}
                    accessibilityLabel={`Link ${i + 1} address`}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    keyboardAppearance="dark"
                    selectionColor={ORANGE}
                    style={[styles.input, { flex: 1 }]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove link ${i + 1}`}
                    hitSlop={8}
                    onPress={() => setLinks(links.filter((_, n) => n !== i))}
                  >
                    <Icon icon={Cancel01Icon} size={20} color={pin.muted} strokeWidth={2} />
                  </Pressable>
                </View>
              ))}
              {links.length < MAX_LINKS ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add a link"
                  onPress={() => setLinks([...links, { label: "", url: "" }])}
                  style={styles.addLink}
                >
                  <Icon icon={Add01Icon} size={18} color={pin.text} strokeWidth={2} />
                  <Text style={styles.craftName}>Add a link</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}

          {step === 2 ? (
            <>
              <View style={styles.review}>
                <Text style={styles.craftHint}>You make</Text>
                <Text style={styles.craftName}>{crafts.map((c) => CRAFT_LABEL[c]).join(", ")}</Text>
                <Text style={[styles.craftHint, { marginTop: 10 }]}>Tagline</Text>
                <Text style={styles.craftName}>{tagline.trim()}</Text>
                {cleanLinks.length ? (
                  <>
                    <Text style={[styles.craftHint, { marginTop: 10 }]}>Links</Text>
                    <Text style={styles.craftName}>{cleanLinks.map((l) => l.label).join(" · ")}</Text>
                  </>
                ) : null}
              </View>
              <Text style={styles.lead}>
                When you join, your channel opens automatically. Followers get your updates, react
                and comment — only you post there. Keep it honest and kind; the community guidelines
                still apply.
              </Text>
            </>
          ) : null}
        </Animated.View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !canNext }}
          disabled={!canNext}
          onPress={next}
          style={[styles.primary, !canNext && { backgroundColor: pin.fill }]}
        >
          <Text style={[styles.primaryText, !canNext && { color: pin.muted }]}>
            {step < 2 ? "Continue" : apply.isPending ? "Joining" : "Join as a creator"}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12 },
  side: { width: 56, justifyContent: "center" },
  title: { flex: 1, textAlign: "center", color: pin.text, fontSize: 17, fontWeight: "500" },
  progress: { height: 4, marginHorizontal: 16, borderRadius: 2, backgroundColor: pin.fill, overflow: "hidden" },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: ORANGE },
  stepTitle: { color: pin.text, fontSize: 26, fontWeight: "600", letterSpacing: -0.5, marginTop: 8 },
  lead: { color: pin.muted, fontSize: 15, lineHeight: 21 },
  label: { color: pin.text, fontSize: 17, fontWeight: "500" },
  craft: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.card,
    backgroundColor: pin.card,
  },
  craftDot: { width: 10, height: 10, borderRadius: 5 },
  craftName: { color: pin.text, fontSize: 16, fontWeight: "500" },
  craftHint: { color: pin.muted, fontSize: 13, marginTop: 2 },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: pin.hairline },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
    color: pin.text,
    fontSize: 16,
    fontFamily: "GoogleSansFlex",
  },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  addLink: {
    height: 44,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: pin.fill,
  },
  review: { padding: 16, borderRadius: 18, borderCurve: "continuous", backgroundColor: pin.card },
  footer: { paddingHorizontal: 16, paddingTop: 10 },
  primary: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    borderCurve: "continuous",
    backgroundColor: ORANGE,
  },
  secondary: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  primaryText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  done: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 18 },
  doneMark: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(236,88,0,0.14)",
  },
  doneTitle: { color: pin.text, fontSize: 28, fontWeight: "600", textAlign: "center", letterSpacing: -0.5 },
  doneDetail: { color: pin.muted, fontSize: 15, lineHeight: 21, textAlign: "center" },
  doneNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: pin.card,
  },
});
