import { Cancel01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { Chip } from "@/components/pin-ui";
import { errorText, useToast } from "@/components/toast";
import { CHANNEL_KIND_LABEL, useCreateBroadcastChannel, type CreateChannelInput } from "@/api/channels";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";
import { ChannelAvatar } from "./[id]";

const ORANGE = "#EC5800";
const NAME_MAX = 40;
const DESCRIPTION_MAX = 180;
const COLORS = ["#EC5800", "#D9485F", "#C2690A", "#2B6CB0", "#2B2B6B", "#0F7A6C", "#1F3B2D", "#7A2E4A"];
const KINDS: CreateChannelInput["kind"][] = ["leader", "ministry", "movement"];
const KIND_HINT: Record<CreateChannelInput["kind"], string> = {
  leader: "You, sharing with the people you lead.",
  ministry: "An organisation, team or group and its people.",
  movement: "A cause or community moving together.",
};

/** "Table Talk!" → "TableTalk". */
function handleFrom(name: string) {
  return name
    .replace(/[^A-Za-z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join("")
    .slice(0, 24);
}

function Label({ children, count }: { children: string; count?: string }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{children}</Text>
      {count ? <Text style={styles.count}>{count}</Text> : null}
    </View>
  );
}

export default function NewChannelScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const create = useCreateBroadcastChannel();
  const [name, setName] = useState("");
  const [handle, setHandle] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<CreateChannelInput["kind"]>("leader");
  const [color, setColor] = useState(COLORS[0]);

  const finalHandle = (handle ?? handleFrom(name)).replace(/[^A-Za-z0-9_]/g, "");
  const ready = Boolean(name.trim() && finalHandle.length >= 3) && !create.isPending;

  function submit() {
    if (!ready) return;
    create.mutate(
      { name: name.trim(), handle: finalHandle, description: description.trim(), color, kind },
      {
        onSuccess: ({ channel }) => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
          router.replace({ pathname: "/channel/[id]", params: { id: channel.id } });
        },
        onError: (error) =>
          toast({ title: "That channel was not created", detail: errorText(error), tone: "error" }),
      },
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
          accessibilityLabel="Close"
          hitSlop={12}
          onPress={() => goBack()}
          style={styles.side}
        >
          <Icon icon={Cancel01Icon} size={26} color={pin.text} strokeWidth={1.6} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          New channel
        </Text>
        <View style={[styles.side, { alignItems: "flex-end" }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create channel"
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            onPress={submit}
            style={[styles.create, { backgroundColor: ready ? ORANGE : pin.fill }]}
          >
            <Text style={[styles.createLabel, !ready && { color: pin.muted }]}>
              {create.isPending ? "Creating" : "Create"}
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 32, gap: 24 }}
      >
        {/* A live preview, so people see what followers will see. */}
        <View style={styles.preview} accessibilityLabel="Preview">
          <View style={[styles.previewCover, { backgroundColor: color }]}>
            <View style={styles.previewGlow} />
          </View>
          <View style={styles.previewBody}>
            <View style={styles.previewAvatar}>
              <ChannelAvatar channel={{ name: name || "?", color, avatarUrl: null }} size={52} />
            </View>
            <Text numberOfLines={1} style={styles.previewName}>
              {name.trim() || "Your channel"}
            </Text>
            <Text numberOfLines={1} style={styles.count}>
              @{finalHandle || "handle"} · {CHANNEL_KIND_LABEL[kind]} channel
            </Text>
            {description.trim() ? (
              <Text numberOfLines={2} style={styles.previewDescription}>
                {description.trim()}
              </Text>
            ) : null}
          </View>
        </View>

        <Text style={styles.explain}>
          A channel is one-way: you post updates, people follow, react and comment. For group
          conversation, start a forum instead.
        </Text>

        <View>
          <Label count={`${name.length}/${NAME_MAX}`}>Name</Label>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="What should people call it?"
            placeholderTextColor={pin.muted}
            accessibilityLabel="Channel name"
            maxLength={NAME_MAX}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            style={styles.input}
          />
        </View>

        <View>
          <Label>Handle</Label>
          <View style={[styles.input, styles.handleRow]}>
            <Text style={{ color: pin.muted, fontSize: 16 }}>@</Text>
            <TextInput
              value={handle ?? handleFrom(name)}
              onChangeText={(v) => setHandle(v.replace(/[^A-Za-z0-9_]/g, ""))}
              placeholder="handle"
              placeholderTextColor={pin.muted}
              accessibilityLabel="Channel handle"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={24}
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              style={styles.handleInput}
            />
          </View>
        </View>

        <View>
          <Label count={`${description.length}/${DESCRIPTION_MAX}`}>About</Label>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="What will followers get from you?"
            placeholderTextColor={pin.muted}
            accessibilityLabel="Channel description"
            maxLength={DESCRIPTION_MAX}
            multiline
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            style={[styles.input, styles.multiline]}
          />
        </View>

        <View>
          <Label>Kind</Label>
          <View style={styles.wrap}>
            {KINDS.map((k) => (
              <Chip key={k} label={CHANNEL_KIND_LABEL[k]} active={kind === k} onPress={() => setKind(k)} />
            ))}
          </View>
          <Text style={[styles.count, { marginTop: 10 }]}>{KIND_HINT[kind]}</Text>
          <Text style={[styles.count, { marginTop: 4 }]}>
            Creators get a channel automatically when they join as a creator.
          </Text>
        </View>

        <View>
          <Label>Colour</Label>
          <View style={styles.wrap}>
            {COLORS.map((c) => (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityLabel={`Colour ${c}`}
                accessibilityState={{ selected: color === c }}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  setColor(c);
                }}
                style={[styles.swatchRing, color === c && { borderColor: pin.text }]}
              >
                <View style={[styles.swatch, { backgroundColor: c }]} />
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 16 },
  side: { width: 84, justifyContent: "center" },
  title: { flex: 1, textAlign: "center", color: pin.text, fontSize: 17, fontWeight: "500" },
  create: {
    height: 36,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 12,
    borderCurve: "continuous",
  },
  createLabel: { color: pin.text, fontSize: 15, fontWeight: "600" },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 },
  label: { color: pin.text, fontSize: 17, fontWeight: "500" },
  count: { color: pin.muted, fontSize: 13 },
  explain: { color: pin.muted, fontSize: 15, lineHeight: 21 },
  input: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
    color: pin.text,
    fontSize: 16,
    fontFamily: "GoogleSansFlex",
  },
  handleRow: { flexDirection: "row", alignItems: "center", gap: 2, paddingVertical: 0 },
  handleInput: { flex: 1, color: pin.text, fontSize: 16, fontFamily: "GoogleSansFlex", paddingVertical: 12 },
  multiline: { minHeight: 96, textAlignVertical: "top" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatchRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  swatch: { width: 32, height: 32, borderRadius: 16 },
  preview: {
    borderRadius: 22,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.card,
  },
  previewCover: { height: 72, overflow: "hidden" },
  previewGlow: {
    position: "absolute",
    top: -60,
    right: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  previewBody: { paddingHorizontal: 14, paddingBottom: 14, gap: 4 },
  previewAvatar: {
    marginTop: -28,
    marginBottom: 4,
    alignSelf: "flex-start",
    padding: 3,
    borderRadius: 20,
    backgroundColor: pin.card,
  },
  previewName: { color: pin.text, fontSize: 17, fontWeight: "500" },
  previewDescription: { color: pin.text, fontSize: 15, lineHeight: 20, marginTop: 4 },
});
