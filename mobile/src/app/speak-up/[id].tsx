import {
  AudioWaveformIcon,
  Camera01Icon,
  Cancel01Icon,
  CircleArrowUp01Icon,
  Image01Icon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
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
import { uploadPostVideo, type LocalMedia } from "@/api/media";
import type { PostMediaInput } from "@/api/types";
import { useVoiceRecorder, VoiceBubble } from "@/components/chat-media";
import { pin, pinRadius } from "@/theme/pin";

const ORANGE = "#EC5800";
const DANGER = "#FF5C70";

const modes = [
  { id: "text", label: "Text", icon: CircleArrowUp01Icon },
  { id: "voice", label: "Voice", icon: AudioWaveformIcon },
  { id: "video", label: "Video", icon: Video01Icon },
] as const;
type Mode = (typeof modes)[number]["id"];

/** The same limits as a video post (create.tsx). */
const VIDEO_MAX_S = 600;
const VIDEO_MAX_BYTES = 200 * 1024 * 1024;

const clockOf = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export default function SpeakUpScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const query = usePost(id);
  const post = query.data;
  const createReply = useCreatePost();
  const [mode, setMode] = useState<Mode>("text");
  const [body, setBody] = useState("");
  const voice = useVoiceRecorder();
  // A finished voice note, already uploaded by the recorder.
  const [voiceNote, setVoiceNote] = useState<{ url: string; durationMs: number } | null>(null);
  // A picked or recorded video, uploaded when posting.
  const [video, setVideo] = useState<LocalMedia | null>(null);
  // 0…1 while the video goes up; null otherwise.
  const [progress, setProgress] = useState<number | null>(null);
  const uploading = progress !== null;
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function toggleRecording() {
    if (voice.busy) return;
    if (error) setError(null);
    if (voice.recording) {
      const note = await voice.finish();
      if (note?.url) setVoiceNote({ url: note.url, durationMs: note.durationMs ?? 0 });
      return;
    }
    setVoiceNote(null);
    await voice.start();
  }

  async function pickVideo(source: "library" | "camera") {
    if (error) setError(null);
    if (source === "camera") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        toast({ title: "Camera is off for Forooms", detail: "Turn it on in Settings.", tone: "error" });
        if (!perm.canAskAgain) void Linking.openSettings();
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["videos"],
      quality: 1,
      videoMaxDuration: VIDEO_MAX_S,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    if ((asset.duration ?? 0) > VIDEO_MAX_S * 1000 + 500) {
      toast({ title: "That video is too long", detail: "Videos can be up to 10 minutes.", tone: "error" });
      return;
    }
    if ((asset.fileSize ?? 0) > VIDEO_MAX_BYTES) {
      toast({ title: "That video is too big", detail: "Videos can be up to 200 MB. Try a shorter clip.", tone: "error" });
      return;
    }
    Haptics.selectionAsync().catch(() => undefined);
    setVideo({
      id: asset.uri,
      kind: "video",
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
      durationMs: asset.duration ?? null,
      mimeType: asset.mimeType ?? null,
    });
  }

  async function publish() {
    const trimmed = body.trim();
    // Inline, next to the field — not a modal over the text they are writing.
    if (mode === "text" && !trimmed) {
      setError("Write a response before posting.");
      return;
    }
    if (mode === "voice" && (voice.recording || voice.busy)) {
      setError("Finish your voice note first: tap to stop.");
      return;
    }
    if (mode === "voice" && !voiceNote) {
      setError("Record a voice note before posting.");
      return;
    }
    if (mode === "video" && !video) {
      setError("Pick or record a video before posting.");
      return;
    }
    setError(null);
    const media: PostMediaInput[] = [];
    if (mode === "voice" && voiceNote) {
      media.push({ kind: "voice", url: voiceNote.url, durationMs: voiceNote.durationMs || null });
    }
    if (mode === "video" && video) {
      setProgress(0);
      try {
        media.push(await uploadPostVideo(video, (f) => setProgress(f)));
      } catch (err) {
        setError(errorText(err));
        return;
      } finally {
        setProgress(null);
      }
    }
    createReply.mutate(
      { body: trimmed, parentId: id, media },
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
        <PinHeader title="reply with your voice" />
        <SkeletonList rows={3} />
      </View>
    );
  }
  if (query.error || !post) {
    return (
      <View style={styles.screen}>
        <PinHeader title="reply with your voice" />
        <ErrorState error={query.error} onRetry={query.refetch} title="That post is gone." />
      </View>
    );
  }

  const hasContent =
    mode === "text" ? Boolean(body.trim()) : mode === "voice" ? Boolean(voiceNote) : Boolean(video);
  const busy = createReply.isPending || uploading || voice.busy;
  const ready = hasContent && !busy && !voice.recording;

  return (
    <View style={styles.screen}>
      <PinHeader title="reply with your voice" />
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
                if (voice.recording) void voice.cancel();
                setMode(item.id);
                setError(null);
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
          <View style={{ gap: 12 }}>
            {mode === "voice" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  voice.recording ? "Stop recording" : voiceNote ? "Record again" : "Record a voice reply"
                }
                accessibilityState={{ busy: voice.busy }}
                onPress={toggleRecording}
                style={styles.recorder}
              >
                <View style={[styles.recordButton, { backgroundColor: voice.recording ? DANGER : ORANGE }]}>
                  {voice.busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Icon icon={AudioWaveformIcon} size={28} color="#FFFFFF" strokeWidth={1.8} />
                  )}
                </View>
                <Text style={styles.recordTitle}>
                  {voice.busy
                    ? "Saving your voice note…"
                    : voice.recording
                      ? `Recording ${clockOf(voice.durationMs)} · tap to stop`
                      : voiceNote
                        ? "Tap to record again"
                        : "Tap to record"}
                </Text>
                <Text style={styles.meta}>Up to five minutes. A short, honest response works best.</Text>
              </Pressable>
            ) : (
              <View style={styles.recorder}>
                {video ? (
                  <VideoPreview uri={video.uri} onRemove={() => setVideo(null)} />
                ) : (
                  <>
                    <View style={[styles.recordButton, { backgroundColor: ORANGE }]}>
                      <Icon icon={Video01Icon} size={28} color="#FFFFFF" strokeWidth={1.8} />
                    </View>
                    <Text style={styles.recordTitle}>Reply with a video</Text>
                    <Text style={styles.meta}>Up to 10 minutes.</Text>
                  </>
                )}
                <View style={styles.videoActions}>
                  <Chip label="record" icon={Camera01Icon} onPress={() => pickVideo("camera")} />
                  <Chip label="choose" icon={Image01Icon} onPress={() => pickVideo("library")} />
                </View>
              </View>
            )}
            {mode === "voice" && voiceNote && !voice.recording ? (
              <View style={styles.voicePreview}>
                <View style={{ flex: 1 }}>
                  <VoiceBubble media={{ kind: "voice", url: voiceNote.url, width: null, height: null, durationMs: voiceNote.durationMs }} mine={false} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove voice note"
                  hitSlop={10}
                  onPress={() => setVoiceNote(null)}
                >
                  <Icon icon={Cancel01Icon} size={18} color={pin.muted} strokeWidth={2} />
                </Pressable>
              </View>
            ) : null}
            <TextInput
              multiline
              value={body}
              onChangeText={(next) => {
                setBody(next);
                if (error) setError(null);
              }}
              maxLength={600}
              placeholder="Add a few words (optional)"
              autoCapitalize="sentences"
              accessibilityLabel="Words to go with your reply"
              placeholderTextColor={pin.muted}
              keyboardAppearance="dark"
              selectionColor={ORANGE}
              style={styles.caption}
            />
          </View>
        )}

        {error ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <View style={{ gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uploading ? "Uploading…" : createReply.isPending ? "Posting…" : "Reply"}
            accessibilityState={{ disabled: !ready, busy }}
            onPress={busy ? () => undefined : publish}
            style={({ pressed }) => [
              styles.submit,
              { backgroundColor: ready ? ORANGE : pin.fill },
              pressed && { opacity: 0.8 },
            ]}
          >
            {uploading ? (
              <Text style={[styles.submitLabel, { color: "#FFFFFF" }]}>
                {Math.round((progress ?? 0) * 100)}%
              </Text>
            ) : createReply.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={[styles.submitLabel, { color: ready ? "#FFFFFF" : pin.muted }]}>
                reply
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

/** The picked video, playable before it is sent. */
function VideoPreview({ uri, onRemove }: { uri: string; onRemove: () => void }) {
  const player = useVideoPlayer(uri);
  return (
    <View style={styles.videoWrap}>
      <VideoView
        player={player}
        nativeControls
        contentFit="contain"
        accessibilityLabel="Your video reply"
        style={styles.video}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Remove video"
        hitSlop={8}
        onPress={onRemove}
        style={styles.videoRemove}
      >
        <Icon icon={Cancel01Icon} size={14} color="#FFFFFF" strokeWidth={2.4} />
      </Pressable>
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
  caption: {
    minHeight: 60,
    padding: 0,
    color: pin.text,
    fontFamily: "GoogleSansFlex",
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: "top",
  },
  voicePreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  videoActions: { flexDirection: "row", gap: 8 },
  videoWrap: {
    width: "100%",
    aspectRatio: 4 / 5,
    maxHeight: 360,
    borderRadius: 16,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  video: { flex: 1 },
  videoRemove: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  submit: {
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
  },
  submitLabel: { fontSize: 17, fontWeight: "600" },
});
