import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { PinSheet } from "@/components/pin-sheet";
import { errorText, useToast } from "@/components/toast";
import { useCreateForum, useForumCategories } from "@/api/forums";
import { pin } from "@/theme/pin";
import { field, fieldMultiline } from "@/theme/field";

const ORANGE = "#EC5800";

/**
 * Start a foroom: a name, what it's about and a category. New forooms go to
 * the Forooms team for a quick look before they open, so this ends on a
 * "sent to the team" note rather than inside the foroom.
 */
export function StartForoomSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const reduced = useReducedMotion();
  const categories = useForumCategories();
  const create = useCreateForum();
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [sent, setSent] = useState<{ name: string; live: boolean } | null>(null);
  const ready = name.trim().length >= 3 && Boolean(category) && !create.isPending;

  function close() {
    onClose();
    if (sent) {
      // Reset once the sheet has slid away, so the empty form never flashes up.
      setTimeout(() => {
        setSent(null);
        setName("");
        setAbout("");
        setCategory(null);
      }, 350);
    }
  }

  function start() {
    if (!ready || !category) return;
    create.mutate(
      { name: name.trim(), description: about.trim(), categoryId: category },
      {
        onSuccess: ({ forum }) => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          setSent({ name: forum.name, live: forum.status === "live" });
        },
        onError: (e) => toast({ title: "Couldn't start the foroom", detail: errorText(e), tone: "error" }),
      },
    );
  }

  return (
    <PinSheet visible={visible} onClose={close} grabber round heightRatio={0.9} title={sent ? undefined : "start a foroom"}>
      {sent ? (
        <Animated.View entering={reduced ? undefined : FadeIn.duration(220)} style={styles.sent}>
          <Text style={styles.sentEmoji}>✨</Text>
          <Text style={styles.sentTitle}>{sent.live ? "Your foroom is live" : "Sent to the team"}</Text>
          <Text style={styles.sentText}>
            {sent.live
              ? `“${sent.name}” is open. Find it under Your forooms and host the first room.`
              : `We'll take a quick look at “${sent.name}” and let you know, usually within a day. You'll find it under Your forooms meanwhile.`}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              Haptics.selectionAsync().catch(() => undefined);
              close();
            }}
            style={({ pressed }) => [styles.go, styles.gotIt, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}
          >
            <Text style={styles.goText}>got it</Text>
          </Pressable>
        </Animated.View>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={styles.body}>
            <Text style={styles.lede}>A home for a topic and its people. You&apos;ll be its super moderator, and you choose who helps run it.</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="name your foroom"
              placeholderTextColor={pin.muted}
              maxLength={60}
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              accessibilityLabel="Foroom name"
              style={styles.input}
            />
            <TextInput
              value={about}
              onChangeText={setAbout}
              placeholder="what's it about?"
              placeholderTextColor={pin.muted}
              maxLength={280}
              multiline
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              accessibilityLabel="What it's about"
              style={[styles.input, styles.about]}
            />
            <Text style={styles.label}>category</Text>
            <View style={styles.chips}>
              {(categories.data ?? []).map((c) => {
                const on = category === c.id;
                return (
                  <Pressable
                    key={c.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => undefined);
                      setCategory(c.id);
                    }}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, on && { color: "#FFFFFF" }]}>{c.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.note}>The Forooms team approves new forooms, to keep them welcoming.</Text>
          </ScrollView>
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !ready, busy: create.isPending }}
              disabled={!ready}
              onPress={start}
              style={({ pressed }) => [styles.go, !ready && { backgroundColor: "#1A1A1A" }, pressed && { opacity: 0.85 }]}
            >
              {create.isPending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[styles.goText, !ready && { color: pin.muted }]}>start a foroom</Text>}
            </Pressable>
          </View>
        </View>
      )}
    </PinSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 0, paddingBottom: 16, gap: 12 },
  footer: { paddingHorizontal: 16, paddingTop: 8 },
  lede: {
    color: pin.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  input: { ...field },
  about: { ...fieldMultiline },
  label: {
    color: pin.muted,
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 4,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    backgroundColor: "#141414",
    borderWidth: 1,
    borderColor: "#262626",
  },
  chipOn: { backgroundColor: ORANGE, borderColor: ORANGE },
  chipText: { color: "#D8D8D2", fontSize: 14, fontWeight: "600" },
  go: {
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ORANGE,
  },
  gotIt: { alignSelf: "stretch", marginTop: 12 },
  goText: { color: "#FFFFFF", fontSize: 20, fontFamily: "TitanOne", lineHeight: 26 },
  note: { color: pin.muted, fontSize: 12, textAlign: "center" },
  sent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  sentEmoji: { fontSize: 44 },
  sentTitle: { color: pin.text, fontSize: 24, fontFamily: "TitanOne" },
  sentText: {
    color: "#D8D8D2",
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
    marginBottom: 8,
  },
});
