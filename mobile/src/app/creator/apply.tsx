import { Add01Icon, ArrowLeft01Icon, Cancel01Icon, CheckmarkCircle02Icon, Link01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInLeft,
  FadeInRight,
  FadeOutLeft,
  FadeOutRight,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { CreatorBadge } from "@/components/creator-badge";
import { CRAFT_COLOR } from "@/components/creators-rail";
import { Icon } from "@/components/icon";
import { OrangeGradient } from "@/components/orange-gradient";
import { PinAvatar } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { CRAFTS, CRAFT_LABEL, useApplyAsCreator, type Craft, type CreatorLink, type CreatorProfile } from "@/api/creators";
import { goBack } from "@/lib/navigation";
import { field } from "@/theme/field";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const TAGLINE_MAX = 80;
const MAX_LINKS = 3;
const STEPS = ["what do you make?", "say it in a line", "looking good ✨"] as const;
const EASE = Easing.out(Easing.cubic);

const CRAFT_EMOJI: Record<Craft, string> = {
  music: "🎵",
  art: "🎨",
  film: "🎬",
  writing: "✍️",
  design: "📐",
  photography: "📷",
};

const CRAFT_HINT: Record<Craft, string> = {
  music: "songs, worship, beats, spoken word",
  art: "painting, drawing, illustration",
  film: "shorts, docs, video essays",
  writing: "poems, essays, stories, lyrics",
  design: "posters, type, brand, layout",
  photography: "portraits, street, everyday light",
};

/** Lines to borrow when the blank box is the hardest part. */
const TAGLINE_IDEAS: Record<Craft, string[]> = {
  music: ["songs for slow mornings and loud questions", "afrobeats from my bedroom studio"],
  art: ["painting the Accra I grew up in", "colour, chaos and a little calm"],
  film: ["short films about ordinary people", "telling our stories, one frame at a time"],
  writing: ["poems for the in-between hours", "essays on faith, family and everything else"],
  design: ["posters that make you look twice", "making brands that feel like home"],
  photography: ["everyday light in Kumasi", "portraits of the people I love"],
};

/* ----------------------------------------------------------- progress ---- */

function Segments({ step }: { step: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`} style={styles.segments}>
      {STEPS.map((_, i) => (
        <Segment key={i} on={i <= step} />
      ))}
    </View>
  );
}

function Segment({ on }: { on: boolean }) {
  const reduced = useReducedMotion();
  const fill = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    fill.set(reduced ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 360, easing: EASE }));
  }, [on, reduced, fill]);
  const style = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));
  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.segmentFill, style]} />
    </View>
  );
}

/* -------------------------------------------------------------- tiles ---- */

/** One craft: a colourful tile that pops and fills when picked. */
function CraftTile({ craft, on, width, onPress }: { craft: Craft; on: boolean; width: number; onPress: () => void }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const color = CRAFT_COLOR[craft];
  return (
    <Animated.View style={[{ width }, style]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${CRAFT_LABEL[craft]}. ${CRAFT_HINT[craft]}`}
        onPress={() => {
          if (!reduced) scale.set(withSequence(withTiming(0.94, { duration: 80 }), withSpring(1, { damping: 12, stiffness: 300 })));
          onPress();
        }}
        style={[styles.tile, { backgroundColor: on ? color : `${color}1F`, borderColor: on ? color : `${color}55` }]}
      >
        <Text maxFontSizeMultiplier={1} style={styles.tileEmoji}>
          {CRAFT_EMOJI[craft]}
        </Text>
        <View style={{ gap: 2 }}>
          <Text style={[styles.tileName, on && { color: "#000000" }]}>{CRAFT_LABEL[craft].toLowerCase()}</Text>
          <Text numberOfLines={2} style={[styles.tileHint, on && { color: "rgba(0,0,0,0.65)" }]}>
            {CRAFT_HINT[craft]}
          </Text>
        </View>
        {on ? (
          <Animated.View entering={reduced ? undefined : ZoomIn.springify().damping(14)} style={styles.tileCheck}>
            <Icon icon={CheckmarkCircle02Icon} size={22} color="#000000" strokeWidth={2} />
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/* ------------------------------------------------------------ preview ---- */

/** Your creator card, as people will see it: updates as you type. */
function CreatorCardPreview({ crafts, tagline, links }: { crafts: Craft[]; tagline: string; links: CreatorLink[] }) {
  const { user } = useAuth();
  return (
    <View style={styles.preview}>
      <OrangeGradient />
      <View style={styles.previewTop}>
        <View style={styles.previewRing}>
          <PinAvatar name={user?.displayName ?? ""} color={user?.avatarColor ?? ORANGE} url={user?.avatarUrl} size={52} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text numberOfLines={1} style={styles.previewName}>
              {user?.displayName ?? "you"}
            </Text>
            <CreatorBadge size={16} />
          </View>
          <Text style={styles.previewHandle}>@{user?.handle} · creator</Text>
        </View>
      </View>
      <Text style={[styles.previewTagline, !tagline.trim() && { opacity: 0.55 }]}>
        {tagline.trim() ? `“${tagline.trim()}”` : "your line goes here…"}
      </Text>
      <View style={styles.previewChips}>
        {crafts.map((c) => (
          <View key={c} style={styles.previewChip}>
            <Text style={styles.previewChipText}>
              {CRAFT_EMOJI[c]} {CRAFT_LABEL[c].toLowerCase()}
            </Text>
          </View>
        ))}
        {links.map((l) => (
          <View key={l.url} style={styles.previewChip}>
            <Icon icon={Link01Icon} size={12} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.previewChipText}>{l.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* --------------------------------------------------------------- done ---- */

function Done() {
  const reduced = useReducedMotion();
  const pop = useSharedValue(reduced ? 1 : 0);
  const spin = useSharedValue(0);
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    if (reduced) return;
    pop.set(withDelay(120, withSpring(1, { damping: 10, stiffness: 160 })));
    spin.set(withTiming(1, { duration: 900, easing: EASE }));
  }, [reduced, pop, spin]);
  const mark = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }, { rotate: `${(1 - spin.get()) * -30}deg` }], opacity: Math.min(1, pop.get()) }));

  return (
    <View style={styles.done}>
      <Animated.View style={[styles.doneMark, mark]}>
        <OrangeGradient />
        <Icon icon={SparklesIcon} size={54} color="#FFFFFF" strokeWidth={1.7} />
      </Animated.View>
      {["✨", "🎉", "⭐️"].map((e, i) =>
        reduced ? null : (
          <Animated.Text key={e} entering={ZoomIn.delay(350 + i * 120).springify().damping(10)} style={[styles.burst, BURST[i]]}>
            {e}
          </Animated.Text>
        ),
      )}
      <Animated.View entering={reduced ? undefined : FadeInDown.duration(420).delay(300)} style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={styles.doneTitle}>
          you&apos;re a creator ✨
        </Text>
        <Text style={styles.doneDetail}>Your channel is open, so people can follow your work. New creators get a fair share of Spotlight from day one.</Text>
        <View style={styles.doneNote}>
          <CreatorBadge size={18} />
          <Text style={[styles.doneDetail, { flex: 1, fontSize: 14, textAlign: "left" }]}>The verified tick comes after a short look at your work. Keep posting.</Text>
        </View>
      </Animated.View>
      <Animated.View entering={reduced ? undefined : FadeIn.duration(300).delay(600)} style={{ gap: 10, alignSelf: "stretch", marginTop: 12 }}>
        <Pressable accessibilityRole="button" onPress={() => router.replace("/profile")} style={({ pressed }) => [styles.primary, pressed && { opacity: 0.9 }]}>
          <Text style={styles.primaryText}>see your profile</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => goBack()} style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.75 }]}>
          <Text style={[styles.primaryText, { color: pin.text }]}>back</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const BURST = [
  { top: "24%", left: "22%" },
  { top: "20%", right: "22%" },
  { top: "36%", right: "16%" },
] as const;

/* ------------------------------------------------------------- screen ---- */

/** Become a creator: what you make, your line, then a look at your card. */
export default function ApplyScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const reduced = useReducedMotion();
  const apply = useApplyAsCreator();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [crafts, setCrafts] = useState<Craft[]>([]);
  const [tagline, setTagline] = useState("");
  const [links, setLinks] = useState<CreatorLink[]>([]);
  const [created, setCreated] = useState<CreatorProfile | null>(null);
  const tileWidth = (width - 32 - 10) / 2;

  const cleanLinks = links
    .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
    .filter((l) => l.url)
    .map((l) => ({
      label: l.label || l.url.replace(/^https?:\/\//, "").split("/")[0],
      url: /^https?:\/\//.test(l.url) ? l.url : `https://${l.url}`,
    }));
  const ideas = [...new Set(crafts.flatMap((c) => TAGLINE_IDEAS[c]))].slice(0, 4);

  const canNext = step === 0 ? crafts.length > 0 : step === 1 ? tagline.trim().length >= 4 : !apply.isPending;

  function go(to: number) {
    Haptics.selectionAsync().catch(() => undefined);
    setDir(to > step ? 1 : -1);
    setStep(to);
  }

  function toggleCraft(craft: Craft) {
    Haptics.selectionAsync().catch(() => undefined);
    setCrafts((list) => (list.includes(craft) ? list.filter((c) => c !== craft) : [...list, craft]));
  }

  function next() {
    if (!canNext) return;
    if (step < 2) {
      go(step + 1);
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
        <Done />
      </View>
    );
  }

  const entering = reduced ? undefined : (dir > 0 ? FadeInRight : FadeInLeft).duration(280).easing(EASE);
  const exiting = reduced ? undefined : (dir > 0 ? FadeOutLeft : FadeOutRight).duration(180);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: pin.bg }} behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={step ? "Previous step" : "Close"}
          hitSlop={8}
          onPress={() => (step ? go(step - 1) : goBack())}
          style={styles.round}
        >
          <Icon icon={step ? ArrowLeft01Icon : Cancel01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          become a creator
        </Text>
        <Text style={styles.counter}>
          {step + 1}/{STEPS.length}
        </Text>
      </View>
      <Segments step={step} />

      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentInsetAdjustmentBehavior="never" contentContainerStyle={styles.body}>
        <Animated.View key={step} entering={entering} exiting={exiting} style={{ gap: 16 }}>
          <Text style={styles.stepTitle}>{STEPS[step]}</Text>

          {step === 0 ? (
            <>
              <Text style={styles.lead}>Pick everything you make. You&apos;ll get a creator profile, a portfolio and a room of your own.</Text>
              <View style={styles.tiles}>
                {CRAFTS.map((craft, i) => (
                  <Animated.View key={craft} entering={reduced ? undefined : FadeInDown.duration(320).delay(i * 50)}>
                    <CraftTile craft={craft} on={crafts.includes(craft)} width={tileWidth} onPress={() => toggleCraft(craft)} />
                  </Animated.View>
                ))}
              </View>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <Text style={styles.lead}>One line that tells people what your work is about. This is the first thing they&apos;ll read.</Text>
              <View>
                <TextInput
                  value={tagline}
                  onChangeText={setTagline}
                  placeholder="songs for slow mornings and loud questions"
                  placeholderTextColor={pin.muted}
                  accessibilityLabel="Tagline"
                  maxLength={TAGLINE_MAX}
                  multiline
                  keyboardAppearance="dark"
                  selectionColor={ORANGE}
                  style={[styles.input, styles.taglineInput]}
                />
                <Text style={styles.count}>
                  {tagline.length}/{TAGLINE_MAX}
                </Text>
              </View>
              {ideas.length && !tagline ? (
                <View style={{ gap: 8 }}>
                  <Text style={styles.label}>need a nudge? tap one</Text>
                  <View style={styles.ideas}>
                    {ideas.map((idea) => (
                      <Pressable
                        key={idea}
                        accessibilityRole="button"
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => undefined);
                          setTagline(idea);
                        }}
                        style={({ pressed }) => [styles.idea, pressed && { opacity: 0.75 }]}
                      >
                        <Text style={styles.ideaText}>{idea}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              <Text style={styles.label}>your card, live</Text>
              <CreatorCardPreview crafts={crafts} tagline={tagline} links={cleanLinks} />

              <Text style={styles.label}>links (optional)</Text>
              {links.map((link, i) => (
                <Animated.View key={i} entering={reduced ? undefined : FadeIn.duration(200)} style={styles.linkRow}>
                  <TextInput
                    value={link.label}
                    onChangeText={(label) => setLinks(links.map((l, n) => (n === i ? { ...l, label } : l)))}
                    placeholder="label"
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
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove link ${i + 1}`} hitSlop={8} onPress={() => setLinks(links.filter((_, n) => n !== i))}>
                    <Icon icon={Cancel01Icon} size={20} color={pin.muted} strokeWidth={2} />
                  </Pressable>
                </Animated.View>
              ))}
              {links.length < MAX_LINKS ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Add a link" onPress={() => setLinks([...links, { label: "", url: "" }])} style={styles.addLink}>
                  <Icon icon={Add01Icon} size={18} color={pin.text} strokeWidth={2} />
                  <Text style={styles.addLinkText}>add a link</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Text style={styles.lead}>Here&apos;s your card. Happy with it? Join and your room opens straight away.</Text>
              <CreatorCardPreview crafts={crafts} tagline={tagline} links={cleanLinks} />
              <Text style={styles.label}>what happens next</Text>
              {[
                { emoji: "🚪", title: "your room opens", detail: "followers get your updates, react and comment. Only you post there." },
                { emoji: "📌", title: "pin your best work", detail: "it shows on your profile as your portfolio." },
                { emoji: "🌟", title: "a shot at Spotlight", detail: "new creators get featured across Forooms." },
              ].map((s, i) => (
                <Animated.View key={s.title} entering={reduced ? undefined : FadeInDown.duration(320).delay(120 + i * 80)} style={styles.nextRow}>
                  <View style={styles.nextEmoji}>
                    <Text maxFontSizeMultiplier={1} style={{ fontSize: 20 }}>
                      {s.emoji}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nextTitle}>{s.title}</Text>
                    <Text style={styles.nextDetail}>{s.detail}</Text>
                  </View>
                </Animated.View>
              ))}
              <Text style={styles.small}>Keep it honest and kind. The community guidelines still apply.</Text>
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
          style={({ pressed }) => [styles.primary, !canNext && styles.primaryOff, pressed && canNext && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
        >
          {canNext && step === 2 ? <OrangeGradient /> : null}
          <Text style={[styles.primaryText, !canNext && { color: pin.muted }]}>
            {step === 0 ? (crafts.length ? `continue with ${crafts.length}` : "pick at least one") : step === 1 ? "continue" : apply.isPending ? "joining…" : "join as a creator ✨"}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  title: { flex: 1, color: pin.text, fontSize: 19, fontFamily: "TitanOne", lineHeight: 25 },
  counter: { color: pin.muted, fontSize: 14, fontWeight: "700" },
  segments: { flexDirection: "row", gap: 6, paddingHorizontal: 16 },
  segment: { flex: 1, height: 5, borderRadius: 3, backgroundColor: "#1C1C1C", overflow: "hidden" },
  segmentFill: { height: 5, borderRadius: 3, backgroundColor: ORANGE },
  body: { padding: 16, paddingBottom: 28 },
  stepTitle: { color: pin.text, fontSize: 32, fontFamily: "TitanOne", lineHeight: 40, marginTop: 10 },
  lead: { color: pin.muted, fontSize: 15, lineHeight: 21, marginTop: -6 },
  label: { color: pin.text, fontSize: 16, fontFamily: "TitanOne", lineHeight: 21, marginTop: 6 },

  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { minHeight: 138, padding: 14, borderRadius: 22, borderCurve: "continuous", borderWidth: 1.5, justifyContent: "space-between" },
  tileEmoji: { fontSize: 34 },
  tileName: { color: pin.text, fontSize: 19, fontFamily: "TitanOne", lineHeight: 24 },
  tileHint: { color: pin.muted, fontSize: 12, lineHeight: 16 },
  tileCheck: { position: "absolute", top: 12, right: 12 },

  input: { ...field },
  taglineInput: { minHeight: 96, fontSize: 19, lineHeight: 26, paddingTop: 14, textAlignVertical: "top" },
  count: { color: pin.muted, fontSize: 12, textAlign: "right", marginTop: 6 },
  ideas: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  idea: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, backgroundColor: "rgba(236,88,0,0.12)", borderWidth: 1, borderColor: "rgba(236,88,0,0.35)" },
  ideaText: { color: "#FFB48A", fontSize: 14, fontWeight: "600" },

  preview: { padding: 16, gap: 12, borderRadius: 24, borderCurve: "continuous", overflow: "hidden", backgroundColor: ORANGE },
  previewTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  previewRing: { padding: 2, borderRadius: 30, backgroundColor: "rgba(255,255,255,0.5)" },
  previewName: { color: "#FFFFFF", fontSize: 18, fontFamily: "TitanOne", lineHeight: 23, flexShrink: 1 },
  previewHandle: { color: "rgba(255,255,255,0.8)", fontSize: 13 },
  previewTagline: { color: "#FFFFFF", fontSize: 20, lineHeight: 27, fontWeight: "700" },
  previewChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  previewChip: { flexDirection: "row", alignItems: "center", gap: 4, height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.22)" },
  previewChipText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },

  linkRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  addLink: { height: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, borderRadius: 22, backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  addLinkText: { color: pin.text, fontSize: 15, fontWeight: "700" },

  nextRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, backgroundColor: "#121212" },
  nextEmoji: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(236,88,0,0.12)" },
  nextTitle: { color: pin.text, fontSize: 15, fontWeight: "800" },
  nextDetail: { color: pin.muted, fontSize: 13, lineHeight: 18, marginTop: 1 },
  small: { color: pin.muted, fontSize: 12, textAlign: "center", marginTop: 4 },

  footer: { paddingHorizontal: 16, paddingTop: 10 },
  primary: { height: 54, alignItems: "center", justifyContent: "center", borderRadius: 27, overflow: "hidden", backgroundColor: ORANGE },
  primaryOff: { backgroundColor: "#1A1A1A" },
  secondary: { height: 54, alignItems: "center", justifyContent: "center", borderRadius: 27, backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  primaryText: { color: "#FFFFFF", fontSize: 18, fontFamily: "TitanOne", lineHeight: 23 },

  done: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 18 },
  doneMark: { width: 120, height: 120, borderRadius: 60, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  burst: { position: "absolute", fontSize: 30 },
  doneTitle: { color: pin.text, fontSize: 32, fontFamily: "TitanOne", lineHeight: 40, textAlign: "center" },
  doneDetail: { color: pin.muted, fontSize: 15, lineHeight: 21, textAlign: "center" },
  doneNote: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: "#121212" },
});
