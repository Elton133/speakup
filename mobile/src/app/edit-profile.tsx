import { Add01Icon, ArrowLeft01Icon, Image01Icon, Link01Icon, Location01Icon, PaintBoardIcon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import Animated, { FadeIn, FadeOut, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PhotoEditButton, usePhotoChange } from "@/components/photo-edit";
import { PinAvatar } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { MAX_INTERESTS, interestKey, useFeedSettings, useToggleInterest } from "@/api/feed";
import { TOPICS } from "@/data/topics";
import { api } from "@/lib/api-client";
import { goBack } from "@/lib/navigation";
import { POST_CARDS, cardById, cardFor } from "@/theme/cards";
import { pin, tileColors } from "@/theme/pin";
import { fieldBox, fieldInput } from "@/theme/field";

const ORANGE = "#EC5800";
const SURFACE = "#121212";
const FIELD = "#121212";
const SWATCHES = tileColors.map((item) => item.bg);
const PRONOUNS = ["she/her", "he/him", "they/them"];
const VIBES = ["✨", "🔥", "😎", "🎧", "📚", "🙏", "⚽️", "🎨", "🌍", "💭", "😂", "❤️", "🌱", "☕️", "🎮", "🇬🇭"];
const AVATAR = 104;

/**
 * Edit profile: your card, photo and vibe up top, then who you are, where you
 * are and what you're into. Name, bio and the rest save together with Save;
 * the photo and topics save as soon as you change them.
 */
export default function EditProfileScreen() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { user, refreshUser } = useAuth();
  const client = useQueryClient();
  const [name, setName] = useState(user?.displayName ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [pronouns, setPronouns] = useState(user?.pronouns ?? "");
  const [location, setLocation] = useState(user?.location ?? "");
  const [link, setLink] = useState(user?.link ?? "");
  const [vibe, setVibe] = useState(user?.vibe ?? "");
  const [cardId, setCardId] = useState<string | null>(user?.profileCard ?? null);
  const [color, setColor] = useState(user?.avatarColor ?? SWATCHES[0]!);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const card = cardById(cardId) ?? cardFor({ id: user?.id ?? "me" });
  // Your own cover photo, if you've uploaded one; it wins over the card.
  const [cover, setCover] = useState<string | null>(user?.coverUrl ?? null);

  const settings = useFeedSettings();
  const toggleTopic = useToggleInterest();
  const mine = new Set(settings.data?.interests ?? []);

  // The photo saves on its own as soon as it's uploaded (or removed).
  const photo = usePhotoChange("avatar", Boolean(user?.avatarUrl), async (avatarUrl) => {
    await api("/users/me", { method: "PATCH", data: { avatarUrl } });
    await refreshUser();
  });

  // A cover photo saves as soon as it's uploaded, like the profile photo.
  // Removing it (or picking a card, then Save) goes back to the card.
  const coverPhoto = usePhotoChange("cover", Boolean(cover), async (coverUrl) => {
    await api("/users/me", { method: "PATCH", data: { coverUrl } });
    setCover(coverUrl);
    await refreshUser();
    void client.invalidateQueries({ queryKey: ["users"] });
  });

  async function save() {
    if (saving) return;
    if (!name.trim()) {
      toast({ title: "Add your name", tone: "error" });
      return;
    }
    setSaving(true);
    try {
      // Everything public is screened like posts on the server.
      await api("/users/me", {
        method: "PATCH",
        data: {
          displayName: name.trim(),
          bio: bio.trim(),
          avatarColor: color,
          pronouns: pronouns.trim(),
          location: location.trim(),
          link: link.trim(),
          vibe,
          profileCard: cardId,
          // Picking a card after uploading a photo swaps back to the card.
          ...(cover !== (user?.coverUrl ?? null) ? { coverUrl: cover } : {}),
        },
      });
      await refreshUser();
      // Profile pages show the new card, vibe and details straight away.
      void client.invalidateQueries({ queryKey: ["users"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      toast({ title: "Profile updated ✨", tone: "success" });
      goBack();
    } catch (e) {
      toast({ title: "Couldn't save", detail: errorText(e), tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => goBack()} style={styles.round}>
          <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.barTitle}>
          edit profile
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Save" disabled={saving} onPress={save} style={({ pressed }) => [styles.save, pressed && { opacity: 0.85 }]}>
          {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.saveText}>save</Text>}
        </Pressable>
      </View>

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}
      >
        {/* Your card, with the photo and vibe sitting on its bottom edge. */}
        <View style={styles.banner}>
          <Image source={cover ? { uri: cover } : card.image} alt="" contentFit="cover" transition={150} style={StyleSheet.absoluteFill} />
          {coverPhoto.busy ? (
            <View style={styles.coverBusy}>
              <ActivityIndicator color="#FFFFFF" />
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change your cover"
            onPress={() => {
              Haptics.selectionAsync().catch(() => undefined);
              setPicking((p) => !p);
            }}
            style={({ pressed }) => [styles.cardChip, pressed && { opacity: 0.8 }]}
          >
            <Icon icon={PaintBoardIcon} size={15} color="#FFFFFF" strokeWidth={1.9} />
            <Text style={styles.cardChipText}>{picking ? "done" : "change cover"}</Text>
          </Pressable>
        </View>

        {picking ? (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(200)} exiting={reduced ? undefined : FadeOut.duration(150)}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
              {/* Your own photo first: tap to upload; tap again to change or remove it. */}
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={cover ? "Your cover photo. Tap to change or remove it" : "Use your own photo"}
                accessibilityState={{ checked: Boolean(cover), busy: coverPhoto.busy }}
                disabled={coverPhoto.busy}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  if (cover) coverPhoto.open();
                  else void coverPhoto.pick();
                }}
                style={[styles.cardThumb, styles.photoThumb, cover ? styles.cardThumbOn : null]}
              >
                {cover ? (
                  <>
                    <Image source={{ uri: cover }} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
                    <View style={styles.photoThumbBadge}>
                      <Icon icon={Image01Icon} size={11} color="#FFFFFF" strokeWidth={2} />
                    </View>
                  </>
                ) : (
                  <Icon icon={Add01Icon} size={20} color={pin.text} strokeWidth={2} />
                )}
              </Pressable>
              {POST_CARDS.map((c) => {
                const on = !cover && c.id === card.id;
                return (
                  <Pressable
                    key={c.id}
                    accessibilityRole="radio"
                    accessibilityLabel={`${c.name} card`}
                    accessibilityState={{ checked: on }}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => undefined);
                      setCardId(c.id);
                      setCover(null);
                    }}
                    style={[styles.cardThumb, on && styles.cardThumbOn]}
                  >
                    <Image source={c.image} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
                  </Pressable>
                );
              })}
            </ScrollView>
          </Animated.View>
        ) : null}

        <View style={styles.identity}>
          <Pressable accessibilityRole="button" accessibilityLabel={user?.avatarUrl ? "Change profile photo" : "Add profile photo"} onPress={photo.open} style={styles.avatarRing}>
            <PinAvatar name={name || user?.displayName || ""} color={color} url={user?.avatarUrl} size={AVATAR} />
            <PhotoEditButton
              label={user?.avatarUrl ? "Change profile photo" : "Add profile photo"}
              busy={photo.busy}
              onPress={photo.open}
              style={{ right: -2, bottom: -2 }}
            />
            {vibe ? (
              <View style={styles.vibeBadge}>
                <Text maxFontSizeMultiplier={1} style={styles.vibeBadgeText}>
                  {vibe}
                </Text>
              </View>
            ) : null}
          </Pressable>
          <Text numberOfLines={1} style={styles.previewName}>
            {name || "your name"}
          </Text>
          <Text numberOfLines={1} style={styles.previewHandle}>
            @{user?.handle}
            {pronouns ? `  ·  ${pronouns}` : ""}
            {location ? `  ·  📍 ${location}` : ""}
          </Text>
        </View>

        {!user?.avatarUrl ? (
          <View style={styles.swatches}>
            {SWATCHES.map((item) => {
              const selected = color === item;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="radio"
                  accessibilityLabel={`Photo colour ${item}`}
                  accessibilityState={{ checked: selected }}
                  hitSlop={4}
                  onPress={() => setColor(item)}
                  style={[styles.swatchRing, selected && { borderColor: pin.text }]}
                >
                  <View style={[styles.swatch, { backgroundColor: item }]} />
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <Section title="about you">
          <Field label="name" value={name} onChangeText={setName} maxLength={40} textContentType="name" autoComplete="name" autoCapitalize="words" />
          <View style={{ gap: 8 }}>
            <Field label="pronouns" value={pronouns} onChangeText={setPronouns} maxLength={24} autoCapitalize="none" placeholder="optional" />
            <View style={styles.chips}>
              {PRONOUNS.map((p) => (
                <Chip key={p} label={p} on={pronouns === p} onPress={() => setPronouns(pronouns === p ? "" : p)} />
              ))}
            </View>
          </View>
          <Field label="bio" value={bio} onChangeText={setBio} maxLength={160} multiline autoCapitalize="sentences" placeholder="a line or two about you" counter />
        </Section>

        <Section title="your vibe" hint="shows on your photo">
          <View style={styles.vibes}>
            {VIBES.map((v) => {
              const on = vibe === v;
              return (
                <Pressable
                  key={v}
                  accessibilityRole="radio"
                  accessibilityLabel={`Vibe ${v}`}
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => undefined);
                    setVibe(on ? "" : v);
                  }}
                  style={[styles.vibe, on && styles.vibeOn]}
                >
                  <Text maxFontSizeMultiplier={1} style={styles.vibeText}>
                    {v}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Section>

        <Section title="around">
          <Field label="location" icon={Location01Icon} value={location} onChangeText={setLocation} maxLength={40} placeholder="e.g. Accra" autoCapitalize="words" />
          <Field
            label="link"
            icon={Link01Icon}
            value={link}
            onChangeText={setLink}
            maxLength={120}
            placeholder="your site, portfolio, anything"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
        </Section>

        <Section title="your topics" hint={`${mine.size}/${MAX_INTERESTS} · shapes your feed`}>
          <View style={styles.chips}>
            {TOPICS.map((t) => {
              const on = mine.has(interestKey(t));
              return (
                <Chip
                  key={t}
                  label={t}
                  on={on}
                  onPress={() => {
                    if (!on && mine.size >= MAX_INTERESTS) {
                      toast({ title: `Up to ${MAX_INTERESTS} topics`, detail: "Take one off to add another." });
                      return;
                    }
                    toggleTopic.mutate({ topic: t, on: !on });
                  }}
                />
              );
            })}
          </View>
        </Section>

        <Text style={styles.note}>
          Your card, photo, name, bio and the rest are public. Your username can&apos;t be changed yet. You can still post anonymously whenever you need to.
        </Text>
      </ScrollView>
    </View>
  );
}

/* -------------------------------------------------------------- parts ---- */

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && { color: "#FFFFFF" }]}>{label}</Text>
    </Pressable>
  );
}

function Field({
  label,
  icon,
  multiline,
  counter,
  ...props
}: TextInputProps & {
  label: string;
  icon?: typeof Link01Icon;
  multiline?: boolean;
  counter?: boolean;
  value: string;
  onChangeText: (value: string) => void;
  maxLength: number;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.field, multiline ? { minHeight: 110, alignItems: "flex-start", paddingVertical: 14 } : null]}>
        {icon ? <Icon icon={icon} size={18} color={pin.muted} strokeWidth={1.8} /> : null}
        <TextInput
          accessibilityLabel={label}
          {...props}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          placeholderTextColor={pin.muted}
          keyboardAppearance="dark"
          selectionColor={ORANGE}
          style={[styles.input, multiline && { minHeight: 80 }]}
        />
      </View>
      {counter ? (
        <Text style={styles.counter}>
          {props.value.length}/{props.maxLength}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 12 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  barTitle: { color: pin.text, fontSize: 21, fontFamily: "TitanOne", lineHeight: 27 },
  save: { minWidth: 72, height: 40, paddingHorizontal: 18, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  saveText: { color: "#FFFFFF", fontSize: 16, fontFamily: "TitanOne", lineHeight: 21 },

  banner: { height: 150, marginHorizontal: 16, borderRadius: 28, borderCurve: "continuous", overflow: "hidden", backgroundColor: SURFACE },
  cardChip: {
    position: "absolute",
    right: 12,
    top: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  cardChipText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  cards: { gap: 8, paddingHorizontal: 16, paddingTop: 10 },
  cardThumb: { width: 44, height: 64, borderRadius: 12, borderCurve: "continuous", overflow: "hidden", borderWidth: 2, borderColor: "transparent" },
  cardThumbOn: { borderColor: pin.text, borderStyle: "solid" },
  photoThumb: { alignItems: "center", justifyContent: "center", backgroundColor: SURFACE, borderColor: "#262626", borderStyle: "dashed" },
  photoThumbBadge: { position: "absolute", right: 3, bottom: 3, width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.6)" },
  coverBusy: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.35)" },

  identity: { alignItems: "center", marginTop: -AVATAR / 2, gap: 4 },
  avatarRing: { padding: 4, borderRadius: AVATAR / 2 + 4, backgroundColor: pin.bg },
  vibeBadge: {
    position: "absolute",
    left: -2,
    bottom: 2,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: SURFACE,
    borderWidth: 3,
    borderColor: pin.bg,
  },
  vibeBadgeText: { fontSize: 18 },
  previewName: { color: pin.text, fontSize: 24, fontFamily: "TitanOne", lineHeight: 30, marginTop: 6, paddingHorizontal: 24 },
  previewHandle: { color: pin.muted, fontSize: 14, paddingHorizontal: 24 },

  swatches: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6, marginTop: 14, paddingHorizontal: 16 },
  swatchRing: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  swatch: { width: 26, height: 26, borderRadius: 13 },

  // Sections sit on black, so the fields (the app-wide field style) stand out.
  section: { marginHorizontal: 16, marginTop: 26, gap: 14 },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  sectionTitle: { color: pin.text, fontSize: 18, fontFamily: "TitanOne", lineHeight: 23 },
  sectionHint: { color: pin.muted, fontSize: 12, fontWeight: "600" },
  label: { color: pin.muted, fontSize: 13, fontWeight: "600", marginLeft: 4 },
  field: { ...fieldBox },
  input: { ...fieldInput },
  counter: { alignSelf: "flex-end", color: pin.muted, fontSize: 12, marginRight: 4 },

  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 17, justifyContent: "center", backgroundColor: FIELD, borderWidth: 1, borderColor: "#262626" },
  chipOn: { backgroundColor: ORANGE, borderColor: ORANGE },
  chipText: { color: "#D8D8D2", fontSize: 13, fontWeight: "600" },

  vibes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  vibe: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: FIELD, borderWidth: 2, borderColor: "transparent" },
  vibeOn: { borderColor: ORANGE, backgroundColor: "rgba(236,88,0,0.15)" },
  vibeText: { fontSize: 22 },

  note: { color: pin.muted, fontSize: 13, lineHeight: 18, textAlign: "center", paddingHorizontal: 28, marginTop: 20 },
});
