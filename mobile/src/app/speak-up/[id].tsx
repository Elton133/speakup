import { AudioWaveformIcon, Image01Icon, CircleArrowUp01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { Chip, PinHeader } from "@/components/pin-ui";
import { Avatar, authorHandle } from "@/components/avatar";
import { SkeletonList, ErrorState } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { useCreatePost, usePost } from "@/api/posts";
import { pin, pinRadius } from "@/theme/pin";

const ORANGE = "#EC5800";
const DANGER = "#FF5C70";

const modes = [
  { id: "text", label: "Text", icon: CircleArrowUp01Icon },
  { id: "voice", label: "Voice", icon: AudioWaveformIcon },
  { id: "video", label: "Video", icon: Image01Icon },
] as const;
export default function SpeakUpScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const query = usePost(id);
  const post = query.data;
  const createReply = useCreatePost();
  const [mode, setMode] = useState<(typeof modes)[number]["id"]>("text");
  const [body, setBody] = useState("");
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  function publish() {
    // Inline, next to the field — not a modal over the text they are writing.
    if (!body.trim()) {
      setError("Write a response before posting.");
      return;
    }
    if (mode !== "text") {
      setError("Voice and video replies need the upload service, which is not live yet.");
      return;
    }
    setError(null);
    createReply.mutate(
      { body: body.trim(), parentId: id },
      {
        onSuccess: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          toast({ title: "Your voice joined the conversation", tone: "success" });
          router.replace({ pathname: "/post/[id]", params: { id } });
        },
        // The server enforces the parent author's reply audience, so this is
        // where "only people they follow can reply" actually surfaces.
        onError: (err) => setError(errorText(err)),
      },
    );
  }
  if (query.isPending) {
    return (
      <View style={styles.screen}>
        <PinHeader title="Reply with your voice" />
        <SkeletonList rows={3} />
      </View>
    );
  }
  if (query.error || !post) {
    return (
      <View style={styles.screen}>
        <PinHeader title="Reply with your voice" />
        <ErrorState error={query.error} onRetry={query.refetch} title="That post is gone." />
      </View>
    );
  }

  const ready = Boolean(body.trim()) && !createReply.isPending;

  return (
    <View style={styles.screen}>
      <PinHeader title="Reply with your voice" />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          padding: 16,
          paddingTop: 4,
          paddingBottom: insets.bottom + 40,
          gap: 20,
        }}
      >
        <View style={styles.context}>
          <View style={styles.contextHead}>
            <Avatar author={post.author} size={32} />
            <Text style={[styles.meta, { flex: 1 }]}>
              Responding to <Text style={styles.metaStrong}>{authorHandle(post.author)}</Text>
            </Text>
          </View>
          <Text numberOfLines={4} style={styles.contextBody}>
            {post.body}
          </Text>
        </View>

        <View style={styles.modes}>
          {modes.map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              icon={item.icon}
              active={mode === item.id}
              onPress={() => {
                setMode(item.id);
                setRecording(false);
                Haptics.selectionAsync();
              }}
            />
          ))}
        </View>

        {mode === "text" ? (
          <View style={{ gap: 12 }}>
            <View style={styles.contextHead}>
              <Avatar author={user} size={32} />
              <Text style={styles.name}>{user?.displayName ?? "You"}</Text>
            </View>
            <TextInput
              autoFocus
              multiline
              value={body}
              onChangeText={(next) => {
                setBody(next);
                if (error) setError(null);
              }}
              maxLength={600}
              placeholder="What do you want to add to this conversation?"
              autoCapitalize="sentences"
              accessibilityLabel="Your response"
              placeholderTextColor={pin.muted}
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              style={styles.input}
            />
            <Text style={styles.counter}>{body.length}/600</Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={recording ? "Finish recording" : `Record ${mode}`}
            onPress={() => setRecording((value) => !value)}
            style={styles.recorder}
          >
            <View style={[styles.recordButton, { backgroundColor: recording ? DANGER : ORANGE }]}>
              <Icon
                icon={mode === "voice" ? AudioWaveformIcon : Image01Icon}
                size={28}
                color="#FFFFFF"
                strokeWidth={1.8}
              />
            </View>
            <Text style={styles.recordTitle}>
              {recording ? "Recording… tap to finish" : `Tap to record ${mode}`}
            </Text>
            <Text style={styles.meta}>A short, honest response works best.</Text>
          </Pressable>
        )}

        {error ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <View style={{ gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={createReply.isPending ? "Posting…" : "Speak Up"}
            onPress={createReply.isPending ? () => undefined : publish}
            style={({ pressed }) => [
              styles.submit,
              { backgroundColor: ready || mode !== "text" ? ORANGE : pin.fill },
              pressed && { opacity: 0.8 },
            ]}
          >
            {createReply.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text
                style={[
                  styles.submitLabel,
                  { color: ready || mode !== "text" ? "#FFFFFF" : pin.muted },
                ]}
              >
                Speak Up
              </Text>
            )}
          </Pressable>
          <Text style={[styles.meta, { textAlign: "center" }]}>
            Your response becomes part of the public conversation.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: pin.bg },
  context: {
    padding: 16,
    gap: 10,
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  contextHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  contextBody: { color: pin.text, fontSize: 16, lineHeight: 22 },
  meta: { color: pin.muted, fontSize: 13, lineHeight: 18 },
  metaStrong: { color: pin.text, fontWeight: "600" },
  name: { color: pin.text, fontSize: 16, fontWeight: "500" },
  modes: { flexDirection: "row", gap: 8 },
  input: {
    minHeight: 150,
    padding: 0,
    color: pin.text,
    fontFamily: "GoogleSansFlex",
    fontSize: 18,
    lineHeight: 26,
    textAlignVertical: "top",
  },
  counter: { color: pin.muted, fontSize: 12, textAlign: "right" },
  recorder: {
    minHeight: 240,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  recordButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  recordTitle: { color: pin.text, fontSize: 17, fontWeight: "600" },
  error: { color: DANGER, fontSize: 13, fontWeight: "500", lineHeight: 18 },
  submit: {
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
  },
  submitLabel: { fontSize: 17, fontWeight: "600" },
});
