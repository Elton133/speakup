import { Add01Icon, Cancel01Icon, HashtagIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { Chip } from "@/components/pin-ui";
import { Skeleton } from "@/components/screen-state";
import { useCreateForum, useForumCategories } from "@/api/forums";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const NAME_MAX = 40;
const DESCRIPTION_MAX = 160;
const EXTRA_CHANNELS = 5;

/** "Book Club!" → "book-club". */
function channelSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 30);
}

function Label({ children, count }: { children: string; count?: string }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{children}</Text>
      {count ? <Text style={styles.count}>{count}</Text> : null}
    </View>
  );
}

export default function NewForumScreen() {
  const insets = useSafeAreaInsets();
  const categories = useForumCategories();
  const create = useCreateForum();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [channels, setChannels] = useState<string[]>(["general"]);
  const [channelDraft, setChannelDraft] = useState("");

  const ready = Boolean(name.trim() && categoryId) && !create.isPending;
  const canAddChannel = channels.length < EXTRA_CHANNELS + 1;
  const draftSlug = channelSlug(channelDraft);

  function addChannel() {
    if (!draftSlug || !canAddChannel) return;
    if (!channels.includes(draftSlug)) setChannels([...channels, draftSlug]);
    setChannelDraft("");
  }

  function submit() {
    if (!ready || !categoryId) return;
    create.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        categoryId,
        channels: channels.length ? channels : ["general"],
      },
      {
        onSuccess: ({ forum }) => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          if (forum.status === "pending") {
            // New forooms open once the team has had a quick look.
            Alert.alert("Sent to the team ✨", `We'll take a quick look at “${forum.name}” and let you know, usually within a day.`, [
              { text: "Got it", onPress: () => router.back() },
            ]);
            return;
          }
          router.replace({ pathname: "/forum/[id]", params: { id: forum.id } });
        },
        onError: (error) => Alert.alert("That foroom was not created.", error.message),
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
          New foroom
        </Text>
        <View style={[styles.side, { alignItems: "flex-end" }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create foroom"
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
        <View>
          <Label count={`${name.length}/${NAME_MAX}`}>Name</Label>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="What should people call it?"
            placeholderTextColor={pin.muted}
            accessibilityLabel="Foroom name"
            maxLength={NAME_MAX}
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            style={styles.input}
          />
        </View>

        <View>
          <Label count={`${description.length}/${DESCRIPTION_MAX}`}>Description</Label>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Who is it for, and what will you talk about?"
            placeholderTextColor={pin.muted}
            accessibilityLabel="Foroom description"
            maxLength={DESCRIPTION_MAX}
            multiline
            keyboardAppearance="dark"
            selectionColor={ORANGE}
            style={[styles.input, styles.multiline]}
          />
        </View>

        <View>
          <Label>Category</Label>
          <View style={styles.wrap}>
            {categories.isPending
              ? [0, 1, 2].map((i) => <Skeleton key={i} width={120} height={36} radius={12} />)
              : (categories.data ?? []).map((c) => (
                  <Chip
                    key={c.id}
                    label={c.name}
                    active={categoryId === c.id}
                    onPress={() => setCategoryId(c.id)}
                  />
                ))}
          </View>
        </View>

        <View>
          <Label count={`${channels.length}/${EXTRA_CHANNELS + 1}`}>Starting channels</Label>
          <View style={styles.wrap}>
            {channels.map((ch) => (
              <View key={ch} style={styles.channelChip}>
                <Text style={styles.channelChipLabel}># {ch}</Text>
                {channels.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${ch}`}
                    hitSlop={10}
                    onPress={() => setChannels(channels.filter((x) => x !== ch))}
                  >
                    <Icon icon={Cancel01Icon} size={16} color={pin.muted} strokeWidth={2} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
          {canAddChannel ? (
            <View style={[styles.addRow, { marginTop: 12 }]}>
              <View style={styles.channelField}>
                <Icon icon={HashtagIcon} size={18} color={pin.muted} strokeWidth={1.8} />
                <TextInput
                  value={channelDraft}
                  onChangeText={setChannelDraft}
                  onSubmitEditing={addChannel}
                  placeholder="Add a room"
                  placeholderTextColor={pin.muted}
                  accessibilityLabel="New room name"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  submitBehavior="submit"
                  maxLength={30}
                  keyboardAppearance="dark"
                  selectionColor={ORANGE}
                  style={styles.channelInput}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add room"
                accessibilityState={{ disabled: !draftSlug }}
                disabled={!draftSlug}
                onPress={addChannel}
                style={[styles.addButton, !draftSlug && { opacity: 0.5 }]}
              >
                <Icon icon={Add01Icon} size={22} color={pin.text} strokeWidth={1.8} />
              </Pressable>
            </View>
          ) : null}
          <Text style={[styles.count, { marginTop: 16, lineHeight: 18 }]}>
            You’ll lead this forum. You can invite moderators to help.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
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
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 8,
  },
  label: { color: pin.text, fontSize: 17, fontWeight: "600" },
  count: { color: pin.muted, fontSize: 13 },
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
  multiline: { minHeight: 96, textAlignVertical: "top" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  channelChip: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  channelChipLabel: { color: pin.text, fontSize: 15, fontWeight: "500" },
  addRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  channelField: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
  },
  channelInput: {
    flex: 1,
    color: pin.text,
    fontSize: 16,
    fontFamily: "GoogleSansFlex",
    paddingVertical: 12,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
});
