/* eslint-disable @typescript-eslint/no-require-imports -- Metro requires static bundled assets. */
import {
  AnonymousIcon,
  AudioWaveformIcon,
  Camera01Icon,
  Cancel01Icon,
  ArrowDown01Icon,
  Image01Icon,
  PauseIcon,
  PlayIcon,
  SentIcon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { createShareCardPages, ShareablePostCard } from "@/components/shareable-post-card";
import { createPost, uploadPostMedia, type CommunityPost } from "@/api/community";
import { resolveMention, type ScriptureMatch } from "@/lib/bible";
import { radius, spacing, type, useColors, useTheme } from "@/theme";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const CONTENT_ENTER = FadeInDown.duration(180).easing(EASE_OUT).reduceMotion(ReduceMotion.System);
const CONTENT_EXIT = FadeOut.duration(110).reduceMotion(ReduceMotion.System);
const ATTACHMENT_ENTER = FadeInDown.duration(180)
  .easing(EASE_OUT)
  .reduceMotion(ReduceMotion.System);
const ATTACHMENT_EXIT = FadeOutUp.duration(120).reduceMotion(ReduceMotion.System);
const COMPOSER_LAYOUT = LinearTransition.duration(180).reduceMotion(ReduceMotion.System);
const DRAFT_KEY = "speakup.mobile.composer-draft";
const COMPACT_SPEECH_RECORDING = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64_000,
  android: {
    ...RecordingPresets.HIGH_QUALITY.android,
    maxFileSize: 20 * 1024 * 1024,
  },
  web: {
    ...RecordingPresets.HIGH_QUALITY.web,
    bitsPerSecond: 64_000,
  },
};

function getMentionQuery(text: string) {
  const at = text.lastIndexOf("@");
  if (at === -1) return null;
  const tail = text.slice(at + 1);
  if (tail.includes("\n") || tail.split(" ").length > 4) return null;
  return tail;
}

function insertMention(text: string, match: ScriptureMatch) {
  const at = text.lastIndexOf("@");
  if (at === -1) return text;
  return `${text.slice(0, at)}${match.reference}\n“${match.snippet}”\n`;
}

function formatDuration(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function formatFileSize(bytes?: number) {
  if (!bytes) return null;
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function MentionSuggestions({
  matches,
  invalidVerse,
  query,
  onSelect,
}: {
  matches: ScriptureMatch[];
  invalidVerse: boolean;
  query: string;
  onSelect: (match: ScriptureMatch) => void;
}) {
  const c = useColors();
  if (invalidVerse) {
    return (
      <View
        style={{
          borderWidth: 1,
          borderColor: c.danger,
          borderRadius: radius.md,
          borderCurve: "continuous",
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
        }}
      >
        <Text style={{ color: c.danger, fontWeight: "700" }}>
          @{query} doesn’t exist — check the verse number.
        </Text>
      </View>
    );
  }
  if (!matches.length) return null;
  return (
    <View
      style={{
        backgroundColor: c.white,
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: radius.md,
        borderCurve: "continuous",
        overflow: "hidden",
      }}
    >
      {matches.map((match, index) => (
        <Pressable
          key={match.id}
          accessibilityRole="button"
          accessibilityLabel={`Insert ${match.reference}`}
          accessibilityHint="Adds the Scripture reference and verse text to your thought"
          onPress={() => onSelect(match)}
          style={({ pressed }) => ({
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            backgroundColor: pressed ? c.paper : "transparent",
            borderTopWidth: index === 0 ? 0 : 1,
            borderTopColor: c.line,
          })}
        >
          <Text style={{ fontWeight: "800", color: c.ink }}>{match.reference}</Text>
          <Text numberOfLines={1} style={[type.caption, { color: c.grey }]}>
            {match.snippet}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function ComposerLabel({ title, detail }: { title: string; detail?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={{ color: c.ink, fontSize: 15, fontWeight: "600" }}>{title}</Text>
      {detail ? (
        <Text style={[type.caption, { color: c.grey, fontVariant: ["tabular-nums"] }]}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

function DraftVideoPreview({ uri }: { uri: string }) {
  const c = useColors();
  const player = useVideoPlayer(uri);
  return (
    <View
      style={{ width: "100%", aspectRatio: 4 / 5, borderRadius: radius.lg, overflow: "hidden" }}
    >
      <VideoView
        player={player}
        nativeControls
        allowsPictureInPicture
        contentFit="cover"
        surfaceType="textureView"
        style={{ position: "absolute", inset: 0, backgroundColor: c.scrim }}
      />
    </View>
  );
}

function DraftAudioPreview({ uri }: { uri: string }) {
  const c = useColors();
  const player = useAudioPlayer(uri, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const progress = status.duration ? Math.min(1, status.currentTime / status.duration) : 0;
  return (
    <View
      style={{
        width: "100%",
        aspectRatio: 4 / 5,
        borderRadius: radius.lg,
        overflow: "hidden",
        backgroundColor: c.fill,
      }}
    >
      <Image
        alt=""
        source={require("@/assets/illustrations/audio-reflection-cover-3d.png")}
        contentFit="cover"
        style={{ position: "absolute", inset: 0 }}
      />
      <Pressable
        accessibilityLabel={status.playing ? "Pause audio preview" : "Play audio preview"}
        onPress={() => (status.playing ? player.pause() : player.play())}
        style={({ pressed }) => ({
          position: "absolute",
          left: "50%",
          top: "45%",
          width: 66,
          height: 66,
          marginLeft: -33,
          marginTop: -33,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: radius.full,
          backgroundColor: "rgba(255,255,255,.88)",
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon icon={status.playing ? PauseIcon : PlayIcon} size={25} color={c.ink} />
      </Pressable>
      <View
        style={{
          position: "absolute",
          left: 28,
          right: 28,
          top: "55%",
          height: 3,
          borderRadius: 2,
          backgroundColor: "rgba(255,255,255,.3)",
        }}
      >
        <View
          style={{
            width: `${progress * 100}%`,
            height: 3,
            borderRadius: 2,
            backgroundColor: c.signal,
          }}
        />
      </View>
    </View>
  );
}

function DraftPreview({
  thought,
  context,
  topic,
  anonymous,
  media,
}: {
  thought: string;
  context: string;
  topic: string;
  anonymous: boolean;
  media: { uri: string; mimeType?: string | null } | null;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const featured = thought.trim();
  const supporting = context.trim();
  const draft: CommunityPost = {
    id: "speakup-draft-preview",
    createdAt: new Date().toISOString(),
    author: anonymous ? "Anonymous" : "You",
    authorId: "draft",
    topic,
    quote: featured && supporting ? featured : undefined,
    body: supporting || featured || "Your thought will appear here.",
    likes: 0,
    comments: 0,
    commentList: [],
    liked: false,
    saved: false,
    ownedByMe: true,
    anonymous,
    media: [],
  };
  const pages = createShareCardPages(draft);
  const previewWidth = Math.max(280, width - spacing.md * 2);
  const isVideo = media?.mimeType?.startsWith("video/");
  const isAudio = media?.mimeType?.startsWith("audio/");
  const isImage = media?.mimeType?.startsWith("image/");
  const showTextCard = !media || Boolean(supporting) || featured.length > 240;
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <ComposerLabel title="Community preview" detail="How the post will appear" />
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            borderRadius: radius.lg,
            borderCurve: "continuous",
            backgroundColor: c.white,
            borderWidth: 1,
            borderColor: c.line,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: radius.full,
                backgroundColor: c.cardWarm,
              }}
            >
              <Text style={[type.caption, { color: c.charcoal, fontWeight: "700" }]}>{topic}</Text>
            </View>
            <Text style={[type.caption, { flex: 1, color: c.grey }]}>
              {anonymous ? "Anonymous" : "You"}
            </Text>
          </View>
          <Text
            selectable
            style={{
              color: c.ink,
              fontFamily: "GoogleSansFlex",
              fontSize: 19,
              lineHeight: 28,
              fontWeight: featured && supporting ? "600" : "400",
            }}
          >
            {featured || supporting || "Your thought will appear here."}
          </Text>
          {featured && supporting ? (
            <Text selectable style={[type.body, { color: c.charcoal }]}>
              {supporting}
            </Text>
          ) : null}
          <View style={{ height: 1, backgroundColor: c.line }} />
          <Text style={[type.caption, { color: c.grey }]}>0 lights · 0 responses</Text>
        </View>
      </View>
      {isVideo ? (
        <View style={{ gap: spacing.sm }}>
          <ComposerLabel title="Video post preview" detail="First card" />
          <DraftVideoPreview uri={media!.uri} />
        </View>
      ) : null}
      {isAudio ? (
        <View style={{ gap: spacing.sm }}>
          <ComposerLabel title="Audio post preview" detail="First card" />
          <DraftAudioPreview uri={media!.uri} />
        </View>
      ) : null}
      {isImage ? (
        <View style={{ gap: spacing.sm }}>
          <ComposerLabel title="Image post preview" detail="First card" />
          <Image
            source={{ uri: media!.uri }}
            alt="Selected post image"
            contentFit="cover"
            style={{ width: "100%", aspectRatio: 4 / 5, borderRadius: radius.lg }}
          />
        </View>
      ) : null}
      {showTextCard ? (
        <View style={{ gap: spacing.sm }}>
          <ComposerLabel
            title="Share cards"
            detail={`${pages.length} ${pages.length === 1 ? "card" : "cards"} · Swipe to review`}
          />
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm }}
          >
            {pages.map((page, pageIndex) => (
              <View
                key={`${pageIndex}-${(page.main || page.supporting || "card").slice(0, 24)}`}
                style={{ width: previewWidth }}
              >
                <ShareablePostCard
                  post={draft}
                  page={page}
                  pageIndex={pageIndex}
                  pageCount={pages.length}
                />
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {!media ? (
        <View
          style={{
            padding: spacing.lg,
            alignItems: "center",
            gap: spacing.sm,
            borderRadius: radius.lg,
            borderCurve: "continuous",
            backgroundColor: c.white,
            borderWidth: 1,
            borderColor: c.line,
          }}
        >
          <Icon icon={Video01Icon} color={c.grey} />
          <Text style={{ color: c.grey, textAlign: "center" }}>
            Add video or audio and it will become the first card.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export default function CreateScreen() {
  const c = useColors();
  const { shadows } = useTheme();
  const [mode, setMode] = useState<"compose" | "preview">("compose");
  const [thought, setThought] = useState("");
  const [context, setContext] = useState("");
  const [topic, setTopic] = useState("Reflection");
  const [anonymous, setAnonymous] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [recordingPaused, setRecordingPaused] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadLabel, setUploadLabel] = useState("");
  const thoughtMentionQuery = getMentionQuery(thought);
  const thoughtMention = useMemo(
    () =>
      thoughtMentionQuery
        ? resolveMention(thoughtMentionQuery)
        : { matches: [], invalidVerse: false },
    [thoughtMentionQuery],
  );
  const contextMentionQuery = getMentionQuery(context);
  const contextMention = useMemo(
    () =>
      contextMentionQuery
        ? resolveMention(contextMentionQuery)
        : { matches: [], invalidVerse: false },
    [contextMentionQuery],
  );
  const [media, setMedia] = useState<{
    uri: string;
    fileName?: string | null;
    mimeType?: string | null;
    fileSize?: number;
  } | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    AsyncStorage.getItem(DRAFT_KEY)
      .then((stored) => {
        if (!stored) return;
        const draft = JSON.parse(stored) as {
          thought?: string;
          context?: string;
          topic?: string;
          anonymous?: boolean;
          media?: typeof media;
        };
        setThought(draft.thought || "");
        setContext(draft.context || "");
        setTopic(draft.topic || "Reflection");
        setAnonymous(Boolean(draft.anonymous));
        setMedia(draft.media || null);
        setDraftSavedAt(Date.now());
      })
      .catch(() => undefined)
      .finally(() => setDraftHydrated(true));
  }, []);

  useEffect(() => {
    if (!draftHydrated) return;
    const timer = setTimeout(() => {
      if (!thought.trim() && !context.trim() && !media) {
        AsyncStorage.removeItem(DRAFT_KEY).catch(() => undefined);
        setDraftSavedAt(null);
        return;
      }
      AsyncStorage.setItem(DRAFT_KEY, JSON.stringify({ thought, context, topic, anonymous, media }))
        .then(() => setDraftSavedAt(Date.now()))
        .catch(() => undefined);
    }, 500);
    return () => clearTimeout(timer);
  }, [anonymous, context, draftHydrated, media, thought, topic]);

  const publish = useMutation({
    mutationFn: async () => {
      const featured = thought.trim();
      const supporting = context.trim();
      const postId = await createPost({
        topic,
        quote: featured && supporting ? featured : undefined,
        body: supporting || featured,
        anonymous,
      });
      if (media)
        await uploadPostMedia(postId, media, (value, label) => {
          setUploadProgress(value);
          setUploadLabel(label);
        });
      return postId;
    },
    onSuccess: async () => {
      setThought("");
      setContext("");
      setMedia(null);
      setAnonymous(false);
      setUploadProgress(0);
      setUploadLabel("");
      setDraftSavedAt(null);
      AsyncStorage.removeItem(DRAFT_KEY).catch(() => undefined);
      await queryClient.invalidateQueries({ queryKey: ["community-feed"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowCelebration(true);
      setTimeout(() => setShowCelebration(false), 1800);
    },
    onError: (error) => {
      setUploadProgress(0);
      setUploadLabel("");
      Alert.alert(
        "Could not publish",
        error instanceof Error ? error.message : "Please try again.",
      );
    },
  });
  const recorder = useAudioRecorder({ ...COMPACT_SPEECH_RECORDING, directory: "document" });
  const recorderState = useAudioRecorderState(recorder);
  async function finishRecording() {
    await recorder.stop();
    setRecordingPaused(false);
    if (recorder.uri)
      setMedia({
        uri: recorder.uri,
        fileName: `speakup-recording-${Date.now()}.m4a`,
        mimeType: "audio/mp4",
      });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  function toggleRecordingPause() {
    if (recordingPaused) recorder.record();
    else recorder.pause();
    setRecordingPaused((value) => !value);
    Haptics.selectionAsync();
  }

  async function toggleRecording() {
    if (recorderState.isRecording || recordingPaused) return finishRecording();
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted)
      return Alert.alert(
        "Microphone needed",
        "Enable microphone access to record an audio reflection.",
      );
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecordingPaused(false);
    Haptics.selectionAsync();
  }

  function discardDraft() {
    Alert.alert(
      "Discard this draft?",
      "The text and attachment will be removed from this device.",
      [
        { text: "Keep draft", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => {
            setThought("");
            setContext("");
            setMedia(null);
            setAnonymous(false);
            setTopic("Reflection");
            setDraftSavedAt(null);
            AsyncStorage.removeItem(DRAFT_KEY).catch(() => undefined);
          },
        },
      ],
    );
  }

  function requestPublish() {
    const length = `${thought.trim()} ${context.trim()}`.trim().length;
    if (length < 12) {
      Alert.alert("Publish this short thought?", "A little more context may help people respond.", [
        { text: "Keep writing", style: "cancel" },
        { text: "Publish", onPress: () => publish.mutate() },
      ]);
      return;
    }
    publish.mutate();
  }
  async function pickVideo() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["videos"],
      videoMaxDuration: 180,
      videoExportPreset: ImagePicker.VideoExportPreset.MediumQuality,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 60 * 1024 * 1024) {
        Alert.alert(
          "Video is too large",
          "Choose a video under 60 MB. Shorter clips upload faster and play more smoothly.",
        );
        return;
      }
      setMedia({
        uri: asset.uri,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        fileSize: asset.fileSize,
      });
    }
  }
  async function setPickedAsset(asset: ImagePicker.ImagePickerAsset) {
    const context = ImageManipulator.manipulate(asset.uri);
    if (asset.width > asset.height && asset.width > 1600)
      context.resize({ width: 1600, height: null });
    else if (asset.height > 1600) context.resize({ width: null, height: 1600 });
    const rendered = await context.renderAsync();
    const optimized = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.78 });
    setMedia({
      uri: optimized.uri,
      fileName: `speakup-photo-${Date.now()}.jpg`,
      mimeType: "image/jpeg",
    });
  }
  async function pickImage() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.82,
    });
    if (!result.canceled && result.assets[0]) await setPickedAsset(result.assets[0]);
  }
  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Camera needed", "Enable camera access to take a photo for this thought.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.82,
    });
    if (!result.canceled && result.assets[0]) await setPickedAsset(result.assets[0]);
  }
  return (
    <ScreenBackground>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={{
          padding: spacing.md,
          paddingTop: spacing.xl,
          paddingBottom: 120,
          gap: spacing.lg,
        }}
      >
        <View style={{ gap: 3 }}>
          <Text
            selectable
            style={{ color: c.ink, fontSize: 34, lineHeight: 40, fontWeight: "600" }}
          >
            Speak
          </Text>
          <Text selectable style={[type.body, { color: c.grey }]}>
            Put the thought into words. Keep it honest.
          </Text>
        </View>

        {draftSavedAt ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <View
              style={{ width: 6, height: 6, borderRadius: radius.full, backgroundColor: c.ember }}
            />
            <Text
              accessibilityLiveRegion="polite"
              style={[type.caption, { flex: 1, color: c.grey }]}
            >
              Draft saved on this device
            </Text>
            <Pressable accessibilityRole="button" onPress={discardDraft} hitSlop={8}>
              <Text style={[type.caption, { color: c.signal, fontWeight: "700" }]}>Discard</Text>
            </Pressable>
          </View>
        ) : null}

        <View
          style={{
            padding: 4,
            flexDirection: "row",
            borderRadius: radius.full,
            backgroundColor: c.stoneSoft,
          }}
        >
          {(["compose", "preview"] as const).map((item) => {
            const selected = mode === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  if (mode !== item) Haptics.selectionAsync();
                  setMode(item);
                }}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 38,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: radius.full,
                  backgroundColor: selected ? c.white : "transparent",
                  opacity: pressed ? 0.7 : 1,
                  boxShadow: selected ? shadows.card : "none",
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                  transitionProperty: "transform, opacity, background-color",
                  transitionDuration: "120ms",
                })}
              >
                <Text style={{ color: c.ink, fontSize: 13, fontWeight: selected ? "600" : "400" }}>
                  {item === "compose" ? "Compose" : "Preview"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {mode === "compose" ? (
          <Animated.View
            key="compose"
            entering={CONTENT_ENTER}
            exiting={CONTENT_EXIT}
            layout={COMPOSER_LAYOUT}
            style={{ gap: spacing.lg }}
          >
            <View style={{ gap: spacing.sm }}>
              <ComposerLabel
                title="Your thought"
                detail={`${thought.length + context.length}/2000`}
              />
              <View
                style={{
                  padding: spacing.lg,
                  gap: spacing.md,
                  borderRadius: radius.lg,
                  borderCurve: "continuous",
                  backgroundColor: c.white,
                  borderWidth: 1,
                  borderColor: c.line,
                  boxShadow: shadows.card,
                }}
              >
                <TextInput
                  accessibilityLabel="Main thought"
                  accessibilityHint="Write the primary idea people will see first"
                  value={thought}
                  onChangeText={setThought}
                  placeholder="What is coming to light?"
                  placeholderTextColor={c.grey}
                  multiline
                  maxLength={800}
                  style={{
                    minHeight: 150,
                    fontFamily: "GoogleSansFlex",
                    fontSize: 22,
                    lineHeight: 30,
                    fontWeight: "600",
                    color: c.ink,
                    textAlignVertical: "top",
                  }}
                />
                <MentionSuggestions
                  matches={thoughtMention.matches}
                  invalidVerse={thoughtMention.invalidVerse}
                  query={thoughtMentionQuery || ""}
                  onSelect={(match) => setThought(insertMention(thought, match))}
                />
                <View style={{ height: 1, backgroundColor: c.line }} />
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text style={[type.caption, { flex: 1, color: c.grey, fontWeight: "700" }]}>
                    ADD CONTEXT · OPTIONAL
                  </Text>
                  <Text style={[type.caption, { color: c.grey, fontVariant: ["tabular-nums"] }]}>
                    {context.length}/1200
                  </Text>
                </View>
                <TextInput
                  accessibilityLabel="Supporting context"
                  accessibilityHint="Optionally add context, a question, or a Scripture reference"
                  value={context}
                  onChangeText={setContext}
                  placeholder="Add context, ask a question, or type @ to reference Scripture…"
                  placeholderTextColor={c.grey}
                  multiline
                  maxLength={1200}
                  style={[
                    type.body,
                    { minHeight: 104, color: c.charcoal, textAlignVertical: "top" },
                  ]}
                />
                <MentionSuggestions
                  matches={contextMention.matches}
                  invalidVerse={contextMention.invalidVerse}
                  query={contextMentionQuery || ""}
                  onSelect={(match) => setContext(insertMention(context, match))}
                />
              </View>
            </View>
            <View style={{ gap: spacing.sm }}>
              <ComposerLabel title="Add to your thought" detail="Optional" />
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <MediaButton
                  label={media?.mimeType?.startsWith("image/") ? "Image ready" : "Photo"}
                  icon={Image01Icon}
                  active={media?.mimeType?.startsWith("image/")}
                  onPress={pickImage}
                />
                <MediaButton label="Camera" icon={Camera01Icon} onPress={takePhoto} />
              </View>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <MediaButton
                  label={media?.mimeType?.startsWith("video/") ? "Video ready" : "Video"}
                  icon={Video01Icon}
                  active={media?.mimeType?.startsWith("video/")}
                  onPress={pickVideo}
                />
                <MediaButton
                  label={
                    recorderState.isRecording || recordingPaused
                      ? "Recording"
                      : recorder.uri
                        ? "Recorded"
                        : "Record"
                  }
                  icon={AudioWaveformIcon}
                  active={recorderState.isRecording || recordingPaused || Boolean(recorder.uri)}
                  onPress={toggleRecording}
                />
              </View>
              {recorderState.isRecording || recordingPaused ? (
                <Animated.View
                  entering={ATTACHMENT_ENTER}
                  exiting={ATTACHMENT_EXIT}
                  style={{
                    padding: spacing.md,
                    gap: spacing.md,
                    borderRadius: radius.md,
                    borderCurve: "continuous",
                    backgroundColor: c.highlight,
                    borderWidth: 1,
                    borderColor: c.line,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                    <View
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: radius.full,
                        backgroundColor: c.signal,
                      }}
                    />
                    <Text
                      accessibilityLiveRegion="polite"
                      style={{
                        flex: 1,
                        color: c.ink,
                        fontWeight: "700",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {recordingPaused ? "Paused" : "Recording"} ·{" "}
                      {formatDuration(recorderState.durationMillis)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", gap: spacing.sm }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={recordingPaused ? "Resume recording" : "Pause recording"}
                      onPress={toggleRecordingPause}
                      style={({ pressed }) => ({
                        flex: 1,
                        minHeight: 44,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: radius.full,
                        backgroundColor: c.white,
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <Text style={{ color: c.ink, fontWeight: "700" }}>
                        {recordingPaused ? "Resume" : "Pause"}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Finish recording"
                      onPress={finishRecording}
                      style={({ pressed }) => ({
                        flex: 1,
                        minHeight: 44,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: radius.full,
                        backgroundColor: c.fill,
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <Text style={{ color: c.onFill, fontWeight: "700" }}>Finish</Text>
                    </Pressable>
                  </View>
                </Animated.View>
              ) : null}
              {media ? (
                <Animated.View
                  entering={ATTACHMENT_ENTER}
                  exiting={ATTACHMENT_EXIT}
                  layout={COMPOSER_LAYOUT}
                  style={{
                    minHeight: 46,
                    paddingHorizontal: spacing.md,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.sm,
                    borderRadius: radius.md,
                    borderCurve: "continuous",
                    backgroundColor: c.white,
                    borderWidth: 1,
                    borderColor: c.line,
                  }}
                >
                  {media.mimeType?.startsWith("image/") ? (
                    <Image
                      source={{ uri: media.uri }}
                      alt="Selected attachment"
                      contentFit="cover"
                      style={{ width: 44, height: 44, borderRadius: radius.sm }}
                    />
                  ) : (
                    <Icon
                      icon={media.mimeType?.startsWith("video/") ? Video01Icon : AudioWaveformIcon}
                      size={20}
                      color={c.ink}
                    />
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      numberOfLines={1}
                      style={{ color: c.charcoal, fontSize: 13, fontWeight: "700" }}
                    >
                      {media.fileName || "Media attached"}
                    </Text>
                    <Text style={[type.caption, { color: c.grey }]}>
                      {formatFileSize(media.fileSize) ||
                        (media.mimeType?.startsWith("audio/")
                          ? `Audio · ${formatDuration(recorderState.durationMillis)}`
                          : media.mimeType?.startsWith("video/")
                            ? "Video ready to preview"
                            : "Optimized image")}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityLabel="Remove attachment"
                    onPress={() => setMedia(null)}
                    hitSlop={8}
                  >
                    <Icon icon={Cancel01Icon} size={17} color={c.grey} />
                  </Pressable>
                </Animated.View>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: settingsExpanded }}
              accessibilityLabel="Post settings"
              onPress={() => setSettingsExpanded((value) => !value)}
              style={({ pressed }) => ({
                minHeight: 58,
                paddingHorizontal: spacing.md,
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.sm,
                borderRadius: radius.md,
                borderCurve: "continuous",
                backgroundColor: pressed ? c.surfaceMuted : c.white,
                borderWidth: 1,
                borderColor: c.line,
              })}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.ink, fontWeight: "700" }}>Post settings</Text>
                <Text style={[type.caption, { color: c.grey }]}>
                  {topic} · {anonymous ? "Anonymous" : "Public identity"}
                </Text>
              </View>
              <Icon icon={ArrowDown01Icon} size={18} color={c.grey} />
            </Pressable>

            {settingsExpanded ? (
              <Animated.View
                entering={CONTENT_ENTER}
                exiting={CONTENT_EXIT}
                layout={COMPOSER_LAYOUT}
                style={{ gap: spacing.md }}
              >
                <View style={{ gap: spacing.sm }}>
                  <ComposerLabel title="Topic" />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {["Reflection", "Scripture", "Question", "Culture", "Beyond the walls"].map(
                      (item) => (
                        <Pressable
                          key={item}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: topic === item }}
                          onPress={() => setTopic(item)}
                          style={{
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.sm,
                            borderRadius: radius.full,
                            backgroundColor: topic === item ? c.ink : c.white,
                            borderWidth: topic === item ? 0 : 1,
                            borderColor: c.line,
                          }}
                        >
                          <Text
                            style={{
                              color: topic === item ? c.white : c.charcoal,
                              fontWeight: "700",
                            }}
                          >
                            {item}
                          </Text>
                        </Pressable>
                      ),
                    )}
                  </ScrollView>
                </View>

                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: anonymous }}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setAnonymous((value) => !value);
                  }}
                  style={({ pressed }) => ({
                    minHeight: 76,
                    padding: spacing.md,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.md,
                    borderRadius: radius.lg,
                    borderCurve: "continuous",
                    backgroundColor: c.white,
                    borderWidth: 1,
                    borderColor: c.line,
                    boxShadow: shadows.card,
                    opacity: pressed ? 0.82 : 1,
                    transform: [{ scale: pressed ? 0.99 : 1 }],
                    transitionProperty: "transform, opacity, background-color, border-color",
                    transitionDuration: "120ms",
                  })}
                >
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: radius.md,
                      backgroundColor: anonymous ? c.highlight : c.surfaceMuted,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon
                      icon={AnonymousIcon}
                      size={21}
                      color={anonymous ? c.signal : c.charcoal}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: c.ink, fontSize: 15, fontWeight: "600" }}>
                      Post anonymously
                    </Text>
                    <Text style={[type.caption, { color: c.grey }]}>
                      {anonymous
                        ? "Your identity will be protected"
                        : "Hide your name on this thought"}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 48,
                      height: 28,
                      padding: 3,
                      borderRadius: radius.full,
                      backgroundColor: anonymous ? c.signal : c.line,
                      justifyContent: "center",
                    }}
                  >
                    <AnonymousKnob active={anonymous} />
                  </View>
                </Pressable>
              </Animated.View>
            ) : null}
          </Animated.View>
        ) : (
          <Animated.View
            key="preview"
            entering={CONTENT_ENTER}
            exiting={CONTENT_EXIT}
            layout={COMPOSER_LAYOUT}
          >
            <DraftPreview
              thought={thought}
              context={context}
              topic={topic}
              anonymous={anonymous}
              media={media}
            />
          </Animated.View>
        )}

        {publish.isPending && media ? (
          <Animated.View
            entering={ATTACHMENT_ENTER}
            exiting={ATTACHMENT_EXIT}
            layout={COMPOSER_LAYOUT}
            style={{ gap: spacing.sm }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={[type.caption, { color: c.charcoal, fontWeight: "700" }]}>
                {uploadLabel || "Preparing your post…"}
              </Text>
              <Text
                accessibilityLiveRegion="polite"
                style={[type.caption, { color: c.grey, fontVariant: ["tabular-nums"] }]}
              >
                {Math.round(uploadProgress * 100)}%
              </Text>
            </View>
            <View
              style={{
                height: 5,
                borderRadius: radius.full,
                overflow: "hidden",
                backgroundColor: c.line,
              }}
            >
              <View
                style={{
                  width: `${uploadProgress * 100}%`,
                  height: "100%",
                  backgroundColor: c.signal,
                }}
              />
            </View>
          </Animated.View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={publish.isPending ? "Publishing thought" : "Publish thought"}
          accessibilityHint="Publishes this thought to the SpeakUp community"
          disabled={publish.isPending || (!thought.trim() && !context.trim())}
          onPress={requestPublish}
          style={({ pressed }) => ({
            minHeight: 58,
            borderRadius: radius.md,
            borderCurve: "continuous",
            backgroundColor: c.fill,
            opacity:
              (!thought.trim() && !context.trim()) || publish.isPending ? 0.3 : pressed ? 0.75 : 1,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.sm,
            transform: [{ scale: pressed ? 0.98 : 1 }],
            transitionProperty: "transform, opacity",
            transitionDuration: "120ms",
            transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
          })}
        >
          <Text style={{ color: c.onFill, fontWeight: "800" }}>
            {publish.isPending ? "Publishing…" : "Publish thought"}
          </Text>
          <Icon icon={SentIcon} color={c.onFill} />
        </Pressable>
      </ScrollView>

      {showCelebration ? (
        <Animated.View
          pointerEvents="none"
          entering={FadeInDown.duration(220).easing(EASE_OUT).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(160).reduceMotion(ReduceMotion.System)}
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.scrim,
            padding: spacing.xl,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 320,
              padding: spacing.xl,
              alignItems: "center",
              gap: spacing.md,
              borderRadius: radius.lg,
              borderCurve: "continuous",
              backgroundColor: c.white,
            }}
          >
            <Image
              alt="A newly lit flame"
              source={require("@/assets/illustrations/living-flame-3d.png")}
              contentFit="contain"
              style={{ width: 112, height: 112 }}
            />
            <Text selectable style={{ color: c.ink, fontSize: 22, fontWeight: "700" }}>
              Your light is live.
            </Text>
            <Text selectable style={[type.body, { color: c.grey, textAlign: "center" }]}>
              Your thought is now part of the conversation.
            </Text>
          </View>
        </Animated.View>
      ) : null}
    </ScreenBackground>
  );
}

function AnonymousKnob({ active }: { active: boolean }) {
  const c = useColors();
  const x = useSharedValue(active ? 20 : 0);

  useEffect(() => {
    x.set(
      withTiming(active ? 20 : 0, {
        duration: 180,
        easing: EASE_OUT,
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [active, x]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
  }));

  return (
    <Animated.View
      style={[
        {
          width: 22,
          height: 22,
          borderRadius: radius.full,
          backgroundColor: c.white,
          borderWidth: 1,
          borderColor: c.line,
          boxShadow: "0 1px 3px rgba(11,11,11,.16)",
        },
        animatedStyle,
      ]}
    />
  );
}

function MediaButton({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: typeof Video01Icon;
  active?: boolean;
  onPress?: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        borderRadius: radius.md,
        borderCurve: "continuous",
        borderWidth: 1,
        borderColor: active ? c.signal : c.line,
        backgroundColor: active ? c.highlight : c.white,
        paddingHorizontal: spacing.md,
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        opacity: pressed ? 0.65 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }],
        transitionProperty: "transform, opacity, background-color, border-color",
        transitionDuration: "120ms",
        transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
      })}
    >
      <Icon icon={icon} size={19} color={active ? c.signal : c.charcoal} />
      <Text style={{ color: c.charcoal, fontSize: 13, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}
