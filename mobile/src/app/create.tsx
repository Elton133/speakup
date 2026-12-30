import {
  Add01Icon,
  AnonymousIcon,
  AtIcon,
  AudioWaveformIcon,
  BookOpen01Icon,
  BubbleChatQuestionIcon,
  Cancel01Icon,
  Comment01Icon,
  GlobeIcon,
  HashtagIcon,
  Image01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { AppText as Text } from "@/components/app-text";
import { GlassSurface } from "@/components/glass-surface";
import { Icon } from "@/components/icon";
import { ListSheet, OptionSheet, type SheetOption } from "@/components/option-sheet";
import { errorText, useToast } from "@/components/toast";
import { useAuth } from "@/auth/auth-context";
import { useCreatePost } from "@/api/posts";
import { uploadFile } from "@/api/media";
import type { PostKind, ReplyAudience } from "@/api/types";
import { TOPICS, type Topic } from "@/data/topics";
import { CSS_EASE_OUT, EASE_OUT } from "@/theme/motion";
import { pin } from "@/theme/pin";
import { POST_CARDS, randomCard, type PostCard } from "@/theme/cards";
import { CardBackdrop } from "@/components/card-backdrop";
import { goBack } from "@/lib/navigation";

const ORANGE = "#EC5800";
const DANGER = "#FF5C70";
const MAX_LENGTH = 1200;
/** A line holding only this splits a text post into swipeable cards. */
const CARD_BREAK = "\n---\n";

const formats = ["Thought", "Question", "Poll", "Voice"] as const;

/** When a poll that runs `days` from now closes; null keeps it open. */
function pollEndsIn(days: number) {
  return days ? new Date(Date.now() + days * 86_400_000).toISOString() : null;
}
type Format = (typeof formats)[number];
type Audience = "Everyone" | "People you follow" | "People you mention";

/** The labels are for people; the API takes the values on the right. */
const FORMAT_KIND: Record<Format, PostKind> = {
  Thought: "thought",
  Question: "question",
  Poll: "poll",
  Voice: "voice",
};
const AUDIENCE_VALUE: Record<Audience, ReplyAudience> = {
  Everyone: "everyone",
  "People you follow": "following",
  "People you mention": "mentioned",
};
const AUDIENCE_OPTIONS: SheetOption<Audience>[] = [
  {
    key: "Everyone",
    label: "Everyone",
    icon: GlobeIcon,
    description: "Anyone on forooms can reply.",
  },
  {
    key: "People you follow",
    label: "People you follow",
    icon: UserGroupIcon,
    description: "Only people you follow can reply.",
  },
  {
    key: "People you mention",
    label: "People you mention",
    icon: AtIcon,
    description: "Only people you @mention can reply.",
  },
];
const scriptures = [
  { reference: "Psalm 46:10", text: "Be still, and know that I am God." },
  { reference: "Micah 6:8", text: "Act justly, love mercy, and walk humbly." },
  {
    reference: "Romans 12:12",
    text: "Be joyful in hope, patient in affliction, faithful in prayer.",
  },
] as const;
/** Verses are offered only on posts in this topic. */
const FAITH_TOPIC: Topic = "Religion & Spirituality";
const TOPIC_OPTIONS: SheetOption[] = TOPICS.map((name) => ({ key: name, label: name }));
const VERSE_OPTIONS: SheetOption[] = scriptures.map((item) => ({
  key: item.reference,
  label: item.reference,
  description: item.text,
  icon: BookOpen01Icon,
}));

const PLACEHOLDER: Record<Format, string> = {
  Thought: "What's on your mind?",
  Question: "What do you want to ask?",
  Poll: "Ask something people can vote on…",
  Voice: "Add context to your voice post…",
};

/** Big while it is a headline, smaller as it becomes a paragraph. */
function canvasType(length: number) {
  if (length < 40) return { fontSize: 34, lineHeight: 40 };
  if (length < 90) return { fontSize: 28, lineHeight: 34 };
  if (length < 160) return { fontSize: 23, lineHeight: 29 };
  if (length < 280) return { fontSize: 19, lineHeight: 25 };
  return { fontSize: 16, lineHeight: 22 };
}

const CARD_GAP = 12;
const ADD_TILE = 64;

type IconType = ComponentProps<typeof Icon>["icon"];

export default function CreateScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const { user } = useAuth();
  const createPost = useCreatePost();
  // Each card keeps an id so deleting one in the middle animates the right card.
  // The create sheet on Home opens this screen with a format already chosen;
  // Today on forooms opens it with a topic and the person's draft.
  const params = useLocalSearchParams<{ format?: string; topic?: string; body?: string }>();
  const [cards, setCards] = useState<{ id: number; text: string }[]>(() => [
    { id: 0, text: params.body ?? "" },
  ]);
  const nextId = useRef(1);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const [topic, setTopic] = useState<Topic | null>(
    () => TOPICS.find((t) => t === params.topic) ?? null,
  );
  const [showTopics, setShowTopics] = useState(false);
  const [format, setFormat] = useState<Format>(
    formats.find((f) => f === params.format) ?? "Thought",
  );
  const [anonymous, setAnonymous] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  // Size and type of the chosen photo, sent with the upload and the post.
  const [photoMeta, setPhotoMeta] = useState<{ width: number; height: number; mimeType: string | null } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [showScriptures, setShowScriptures] = useState(false);
  const [showAudience, setShowAudience] = useState(false);
  const [scripture, setScripture] = useState<(typeof scriptures)[number] | null>(null);
  const [audience, setAudience] = useState<Audience>("Everyone");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  // How long the poll runs, in days; 0 keeps it open.
  const [pollDays, setPollDays] = useState(1);

  // The card the post will wear. One is picked at random; the person can
  // choose another below the canvas, and the post keeps whichever it is, so
  // what they see here is what the feed shows.
  const [tile, setTile] = useState<PostCard>(() => randomCard());

  const [page, setPage] = useState(0);
  const [canvasHeight, setCanvasHeight] = useState(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const pager = useRef<ScrollView>(null);
  const inputs = useRef<(TextInput | null)[]>([]);

  const body = cards
    .map((card) => card.text.trim())
    .filter(Boolean)
    .join(CARD_BREAK);
  const cardWidth = width - 40;
  const step = cardWidth + CARD_GAP;

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setRecordingSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardOpen(true),
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardOpen(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  async function choosePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.82,
    });
    if (!result.canceled) {
      const asset = result.assets[0];
      setPhoto(asset.uri);
      setPhotoMeta({ width: asset.width, height: asset.height, mimeType: asset.mimeType ?? null });
      Haptics.selectionAsync();
    }
  }

  function toggleRecording() {
    Haptics.selectionAsync();
    if (!recording && recordingSeconds > 0) setRecordingSeconds(0);
    setRecording((value) => !value);
  }

  /* ------------------------------------------------------- cards ---- */

  function goToPage(index: number, focus = false) {
    setPage(index);
    pager.current?.scrollTo({ x: index * step, animated: !reduced });
    if (focus) setTimeout(() => inputs.current[index]?.focus(), reduced ? 0 : 280);
  }

  function addCard() {
    if (body.length + CARD_BREAK.length >= MAX_LENGTH) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    const next = cards.length;
    const id = nextId.current++;
    setCards((items) => [...items, { id, text: "" }]);
    // Wait a frame so the new card exists before scrolling to it.
    requestAnimationFrame(() => goToPage(next, true));
  }

  function removeCard(index: number) {
    if (cards.length < 2) return;
    Haptics.selectionAsync().catch(() => undefined);
    setCards((items) => items.filter((_, i) => i !== index));
    inputs.current.splice(index, 1);
    goToPage(Math.max(0, Math.min(index, cards.length - 2)));
  }

  function onPagerEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const index = Math.round(event.nativeEvent.contentOffset.x / step);
    setPage(Math.max(0, Math.min(cards.length - 1, index)));
  }

  /* ----------------------------------------------------- posting ---- */

  // The card shrinks and flies up, then the screen goes.
  const send = useSharedValue(0);
  const sendStyle = useAnimatedStyle(() => {
    const t = send.get();
    return {
      opacity: 1 - t,
      transform: [{ translateY: -t * 420 }, { scale: 1 - t * 0.6 }, { rotate: `${t * -6}deg` }],
    };
  });

  function afterSend() {
    toast({ title: "Conversation started", detail: "Your post is live.", tone: "success" });
    setCards([{ id: nextId.current++, text: "" }]);
    setPollOptions(["", ""]);
    setScripture(null);
    setTopic(null);
    setAnonymous(false);
    router.replace("/");
  }

  async function publish() {
    const trimmed = body.trim();
    const options = pollOptions.map((option) => option.trim()).filter(Boolean);

    // Validation belongs next to the field it is about, not in a modal the
    // user has to dismiss before they can see the input again.
    if (format === "Poll") {
      if (options.length < 2) {
        setError("A poll needs at least two options.");
        return;
      }
    } else if (!trimmed) {
      setError("Your thought is waiting for words.");
      return;
    }

    // The record button is still a timer, not a recorder, so there is no
    // audio to send. Saying so beats posting the text and silently dropping
    // the voice note the person thinks they attached.
    if (recordingSeconds > 0) {
      setError("Voice notes aren't live yet. Remove the recording to post.");
      return;
    }

    // Every post has a topic, so it can be found in search and topic pages.
    if (!topic) {
      setError("Pick a topic so people can find your post.");
      Keyboard.dismiss();
      setShowTopics(true);
      return;
    }

    setError(null);
    let media: { kind: "photo"; url: string; width: number | null; height: number | null; posterUrl: null; durationMs: null; alt: string }[] = [];
    if (photo) {
      setUploading(true);
      try {
        const url = await uploadFile({ uri: photo, purpose: "photo", contentType: photoMeta?.mimeType });
        media = [{ kind: "photo", url, width: photoMeta?.width ?? null, height: photoMeta?.height ?? null, posterUrl: null, durationMs: null, alt: "" }];
      } catch (err) {
        setError(errorText(err));
        return;
      } finally {
        setUploading(false);
      }
    }
    createPost.mutate(
      {
        media,
        kind: FORMAT_KIND[format],
        body: trimmed,
        topic,
        scripture: topic === FAITH_TOPIC ? (scripture?.reference ?? null) : null,
        isAnonymous: anonymous,
        replyAudience: AUDIENCE_VALUE[audience],
        ...(format === "Poll"
          ? { pollOptions: options, pollEndsAt: pollEndsIn(pollDays) }
          : {}),
        card: tile.id,
      },
      {
        onSuccess: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          Keyboard.dismiss();
          if (reduced) {
            afterSend();
            return;
          }
          send.set(
            withSequence(
              withTiming(0.08, { duration: 110 }),
              withTiming(1, { duration: 380, easing: EASE_OUT }, (finished) => {
                if (finished) scheduleOnRN(afterSend);
              }),
            ),
          );
        },
        onError: (error) => setError(errorText(error)),
      },
    );
  }

  // Drives only the Post button's look. Tapping it while invalid still runs
  // `publish`, so the reason shows up inline next to the field.
  const valid =
    format === "Poll"
      ? pollOptions.filter((option) => option.trim()).length >= 2
      : Boolean(body.trim());
  const ready = valid && !createPost.isPending && !uploading;
  const recordingLabel = recording
    ? `Recording ${recordingSeconds}s`
    : recordingSeconds
      ? "Voice note recorded"
      : "Record a voice note";

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        {/* Top: close, who you post as, drafts */}
        <View style={[styles.topBar, { paddingTop: insets.top + 6 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={12}
            onPress={() => goBack()}
            style={styles.topButton}
          >
            <Icon icon={Cancel01Icon} size={26} color={pin.text} strokeWidth={1.6} />
          </Pressable>
          <Text numberOfLines={1} style={styles.postingAs}>
            Posting as {anonymous ? "Anonymous" : (user?.displayName ?? "you")}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Drafts"
            hitSlop={10}
            onPress={() =>
              toast(body.trim() ? { title: "Draft saved", tone: "success" } : { title: "No drafts yet" })
            }
            style={({ pressed }) => [styles.drafts, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.draftsLabel}>Drafts</Text>
          </Pressable>
        </View>

        {/* Format pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          style={{ flexGrow: 0 }}
          contentContainerStyle={styles.formats}
          accessibilityRole="tablist"
        >
          {formats.map((item) => (
            <FormatPill
              key={item}
              label={item}
              active={format === item}
              onPress={() => {
                Haptics.selectionAsync();
                setFormat(item);
                if (error) setError(null);
              }}
            />
          ))}
        </ScrollView>

        {/* The canvas: one live card per slide, then the "add card" tile. */}
        <View
          style={{ flex: 1 }}
          onLayout={(event) => setCanvasHeight(event.nativeEvent.layout.height)}
        >
          <Animated.View style={[{ flex: 1 }, sendStyle]}>
            {canvasHeight > 0 ? (
              <ScrollView
                ref={pager}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                decelerationRate="fast"
                snapToOffsets={cards.map((_, i) => i * step).concat(cards.length * step)}
                snapToEnd={false}
                disableIntervalMomentum
                onMomentumScrollEnd={onPagerEnd}
                contentContainerStyle={styles.pager}
              >
                {cards.map((card, index) => (
                  <CanvasCard
                    key={card.id}
                    inputRef={(node) => {
                      inputs.current[index] = node;
                    }}
                    width={cardWidth}
                    height={canvasHeight - 12}
                    index={index}
                    count={cards.length}
                    format={format}
                    color={tile}
                    value={card.text}
                    autoFocus={index === 0}
                    maxLength={Math.max(
                      card.text.length,
                      MAX_LENGTH - (body.length - card.text.trim().length),
                    )}
                    onChangeText={(next) => {
                      setCards((items) =>
                        items.map((item) => (item.id === card.id ? { ...item, text: next } : item)),
                      );
                      if (error) setError(null);
                    }}
                    onRemove={() => removeCard(index)}
                    pollOptions={format === "Poll" && index === 0 ? pollOptions : null}
                    onPollChange={(at, value) => {
                      setPollOptions((items) => items.map((item, i) => (i === at ? value : item)));
                      if (error) setError(null);
                    }}
                    onPollAdd={() => setPollOptions((items) => [...items, ""])}
                    onPollRemove={(at) => setPollOptions((items) => items.filter((_, i) => i !== at))}
                    pollDays={pollDays}
                    onPollDays={setPollDays}
                    photo={index === 0 ? photo : null}
                    onRemovePhoto={() => setPhoto(null)}
                    scripture={index === cards.length - 1 ? (scripture?.reference ?? null) : null}
                    onRemoveScripture={() => setScripture(null)}
                    recording={index === 0 ? recording : false}
                    recordingSeconds={index === 0 ? recordingSeconds : 0}
                    onDiscardRecording={() => setRecordingSeconds(0)}
                  />
                ))}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add card"
                  accessibilityHint="Adds another card people can swipe to"
                  onPress={addCard}
                  style={({ pressed }) => [
                    styles.addTile,
                    { height: canvasHeight - 12 },
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <View style={styles.addCircle}>
                    <Icon icon={Add01Icon} size={24} color={pin.text} strokeWidth={1.8} />
                  </View>
                  <Text style={styles.addLabel}>Card</Text>
                </Pressable>
              </ScrollView>
            ) : null}
          </Animated.View>
        </View>

        {/* Card backgrounds · card dots · counter */}
        <View style={styles.underCanvas}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            style={{ flex: 1 }}
            contentContainerStyle={styles.swatches}
            accessibilityRole="radiogroup"
            accessibilityLabel="Card background"
          >
            {POST_CARDS.map((card) => (
              <Swatch
                key={card.id}
                card={card}
                selected={card.id === tile.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  setTile(card);
                }}
              />
            ))}
          </ScrollView>
          {cards.length > 1 ? (
            <View style={styles.pageDots}>
              {cards.map((card, index) => (
                <Pressable
                  key={card.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Card ${index + 1} of ${cards.length}`}
                  accessibilityState={{ selected: index === page }}
                  hitSlop={6}
                  onPress={() => goToPage(index)}
                >
                  <Animated.View
                    style={[
                      styles.pageDot,
                      {
                        width: index === page ? 16 : 6,
                        backgroundColor: index === page ? pin.text : pin.hairline,
                        transitionProperty: ["width", "backgroundColor"],
                        transitionDuration: "220ms",
                        transitionTimingFunction: CSS_EASE_OUT,
                      },
                    ]}
                  />
                </Pressable>
              ))}
            </View>
          ) : null}
          <Text style={styles.counter}>
            {body.length}/{MAX_LENGTH}
          </Text>
        </View>
        {error ? (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(180)}>
            <Text accessibilityLiveRegion="polite" style={styles.error}>
              {error}
            </Text>
          </Animated.View>
        ) : null}

        {/* Floating toolbar, riding above the keyboard */}
        <View
          style={[
            styles.toolbarWrap,
            { paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 12) },
          ]}
        >
          <GlassSurface style={styles.toolbar}>
            <ToolButton
              icon={Image01Icon}
              label={photo ? "Change photo" : "Add photo"}
              active={Boolean(photo)}
              onPress={choosePhoto}
            />
            <ToolButton
              icon={AudioWaveformIcon}
              label={recordingLabel}
              active={recording || recordingSeconds > 0}
              live={recording}
              onPress={toggleRecording}
            />
            <ToolButton
              icon={HashtagIcon}
              label={topic ? `Topic: ${topic}` : "Add a topic"}
              active={Boolean(topic)}
              onPress={() => {
                Keyboard.dismiss();
                setShowTopics(true);
              }}
            />
            {topic === FAITH_TOPIC ? (
              <ToolButton
                icon={BookOpen01Icon}
                label={scripture ? `Verse: ${scripture.reference}` : "Attach a verse"}
                active={Boolean(scripture)}
                onPress={() => {
                  Keyboard.dismiss();
                  setShowScriptures(true);
                }}
              />
            ) : null}
            <ToolButton
              icon={Comment01Icon}
              label={`Who can reply: ${audience}`}
              active={audience !== "Everyone"}
              onPress={() => {
                Keyboard.dismiss();
                setShowAudience(true);
              }}
            />
            <MaskToggle
              on={anonymous}
              onPress={() => {
                Haptics.selectionAsync();
                setAnonymous((value) => !value);
              }}
            />
            <View style={{ flex: 1 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={createPost.isPending ? "Posting…" : "Post"}
              accessibilityState={{ disabled: !ready, busy: createPost.isPending }}
              onPress={createPost.isPending ? () => undefined : publish}
              style={({ pressed }) => [
                styles.postButton,
                { backgroundColor: ready ? ORANGE : pin.fill },
                pressed && ready && { opacity: 0.8, transform: [{ scale: 0.96 }] },
              ]}
            >
              <Text style={[styles.postLabel, { color: ready ? "#FFFFFF" : pin.muted }]}>
                {createPost.isPending ? "Posting…" : "Post"}
              </Text>
            </Pressable>
          </GlassSurface>
        </View>
      </KeyboardAvoidingView>

      <ListSheet
        visible={showTopics}
        onClose={() => setShowTopics(false)}
        title="Topic"
        options={TOPIC_OPTIONS}
        selected={topic ?? undefined}
        onSelect={(key) => {
          const next = topic === key ? null : (TOPICS.find((t) => t === key) ?? null);
          setTopic(next);
          // A verse only belongs on a faith post.
          if (next !== FAITH_TOPIC) setScripture(null);
        }}
      />
      <ListSheet
        visible={showScriptures}
        onClose={() => setShowScriptures(false)}
        title="Add a verse"
        options={VERSE_OPTIONS}
        selected={scripture?.reference}
        onSelect={(key) =>
          setScripture((current) =>
            current?.reference === key
              ? null
              : (scriptures.find((item) => item.reference === key) ?? null),
          )
        }
      />
      <OptionSheet
        visible={showAudience}
        onClose={() => setShowAudience(false)}
        title="Who can reply"
        options={AUDIENCE_OPTIONS}
        selected={audience}
        onSelect={setAudience}
      />
    </View>
  );
}

/* --------------------------------------------------------------- card ---- */

function CanvasCard({
  inputRef,
  width,
  height,
  index,
  count,
  format,
  color,
  value,
  autoFocus,
  maxLength,
  onChangeText,
  onRemove,
  pollOptions,
  onPollChange,
  onPollAdd,
  onPollRemove,
  pollDays,
  onPollDays,
  photo,
  onRemovePhoto,
  scripture,
  onRemoveScripture,
  recording,
  recordingSeconds,
  onDiscardRecording,
}: {
  inputRef: (node: TextInput | null) => void;
  width: number;
  height: number;
  index: number;
  count: number;
  format: Format;
  color: PostCard;
  value: string;
  autoFocus: boolean;
  maxLength: number;
  onChangeText: (value: string) => void;
  onRemove: () => void;
  pollOptions: string[] | null;
  onPollChange: (index: number, value: string) => void;
  onPollAdd: () => void;
  onPollRemove: (index: number) => void;
  pollDays: number;
  onPollDays: (days: number) => void;
  photo: string | null;
  onRemovePhoto: () => void;
  scripture: string | null;
  onRemoveScripture: () => void;
  recording: boolean;
  recordingSeconds: number;
  onDiscardRecording: () => void;
}) {
  const reduced = useReducedMotion();
  const type = canvasType(value.length);
  const soft = `${color.fg}1F`;
  const watermark = format === "Question";

  return (
    <Animated.View
      entering={reduced || index === 0 ? undefined : FadeIn.duration(220)}
      exiting={reduced ? undefined : FadeOut.duration(160)}
      layout={reduced ? undefined : LinearTransition.duration(220)}
      style={[
        styles.card,
        {
          width,
          height,
          backgroundColor: color.bg,
        },
      ]}
    >
      <CardBackdrop card={color} />
      {watermark ? (
        <Animated.View
          key={format}
          entering={reduced ? undefined : FadeIn.duration(320)}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.watermark}
        >
          <Icon icon={BubbleChatQuestionIcon} size={260} color={color.fg} strokeWidth={1.3} />
        </Animated.View>
      ) : null}

      <View style={styles.cardHead}>
        <Text style={[styles.cardKind, { color: color.fg }]}>
          {format}
          {count > 1 ? `  ·  ${index + 1}/${count}` : ""}
        </Text>
        {count > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete card ${index + 1}`}
            hitSlop={10}
            onPress={onRemove}
            style={[styles.cardClose, { backgroundColor: soft }]}
          >
            <Icon icon={Cancel01Icon} size={16} color={color.fg} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>

      <TextInput
        ref={inputRef}
        autoFocus={autoFocus}
        multiline
        value={value}
        onChangeText={onChangeText}
        maxLength={maxLength}
        autoCapitalize="sentences"
        placeholder={index === 0 ? PLACEHOLDER[format] : "Keep going…"}
        placeholderTextColor={`${color.fg}80`}
        keyboardAppearance="dark"
        selectionColor={color.fg}
        cursorColor={color.fg}
        accessibilityLabel={count > 1 ? `Card ${index + 1} of your post` : "Your post"}
        style={[styles.cardInput, type, { color: color.fg }]}
      />

      {pollOptions ? (
        <Animated.View
          entering={reduced ? undefined : FadeInDown.duration(260)}
          style={styles.pollWrap}
        >
          {pollOptions.map((option, at) => (
            <Animated.View key={at} entering={reduced ? undefined : FadeInDown.duration(220)} style={styles.pollRow}>
              <View style={styles.pollLetter}>
                <Text maxFontSizeMultiplier={1} style={styles.pollLetterText}>
                  {"ABCD"[at]}
                </Text>
              </View>
              <TextInput
                value={option}
                onChangeText={(next) => onPollChange(at, next)}
                placeholder={`option ${at + 1}`}
                accessibilityLabel={`Poll option ${at + 1}`}
                autoCapitalize="sentences"
                returnKeyType="next"
                maxLength={80}
                placeholderTextColor="rgba(255,255,255,0.55)"
                keyboardAppearance="dark"
                selectionColor="#FFFFFF"
                style={styles.pollInput}
              />
              {pollOptions.length > 2 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove option ${at + 1}`} hitSlop={8} onPress={() => onPollRemove(at)}>
                  <Icon icon={Cancel01Icon} size={16} color="#FFFFFF" strokeWidth={2.2} />
                </Pressable>
              ) : null}
            </Animated.View>
          ))}
          <View style={styles.pollTools}>
            {pollOptions.length < 4 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add option"
                onPress={onPollAdd}
                hitSlop={6}
                style={({ pressed }) => [styles.pollAdd, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.pollAddLabel}>+ add option</Text>
              </Pressable>
            ) : (
              <View />
            )}
          </View>
          <Text style={styles.pollRunsLabel}>poll runs for</Text>
          <View style={styles.pollDays}>
            {[
              { days: 1, label: "1 day" },
              { days: 3, label: "3 days" },
              { days: 7, label: "1 week" },
              { days: 0, label: "open" },
            ].map((d) => {
              const on = pollDays === d.days;
              return (
                <Pressable
                  key={d.label}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    Haptics.selectionAsync();
                    onPollDays(d.days);
                  }}
                  style={[styles.pollDay, on && styles.pollDayOn]}
                >
                  <Text style={[styles.pollDayText, on && { color: "#000000" }]}>{d.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      ) : null}

      {photo || scripture || recording || recordingSeconds > 0 ? (
        <View style={styles.attachments}>
          {photo ? (
            <Animated.View entering={reduced ? undefined : ZoomIn.springify().damping(26)} style={styles.thumb}>
              <Image source={{ uri: photo }} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                hitSlop={8}
                onPress={onRemovePhoto}
                style={styles.thumbRemove}
              >
                <Icon icon={Cancel01Icon} size={12} color="#FFFFFF" strokeWidth={2.4} />
              </Pressable>
            </Animated.View>
          ) : null}
          {recording || recordingSeconds > 0 ? (
            <Animated.View
              entering={reduced ? undefined : FadeIn.duration(200)}
              style={[styles.attachment, { backgroundColor: soft }]}
            >
              <View
                style={[styles.recDot, { backgroundColor: recording ? DANGER : color.fg }]}
              />
              <Text style={[styles.attachmentLabel, { color: color.fg }]}>
                {recording ? "Recording" : "Voice"} 0:{String(recordingSeconds).padStart(2, "0")}
              </Text>
              {!recording ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Discard recording"
                  hitSlop={10}
                  onPress={onDiscardRecording}
                >
                  <Icon icon={Cancel01Icon} size={14} color={color.fg} strokeWidth={2} />
                </Pressable>
              ) : null}
            </Animated.View>
          ) : null}
          {scripture ? (
            <Animated.View
              entering={reduced ? undefined : FadeIn.duration(200)}
              style={[styles.attachment, { backgroundColor: soft }]}
            >
              <Icon icon={BookOpen01Icon} size={14} color={color.fg} strokeWidth={1.8} />
              <Text style={[styles.attachmentLabel, { color: color.fg }]}>{scripture}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${scripture}`}
                hitSlop={10}
                onPress={onRemoveScripture}
              >
                <Icon icon={Cancel01Icon} size={14} color={color.fg} strokeWidth={2} />
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      ) : null}
    </Animated.View>
  );
}

/* ------------------------------------------------------------- chrome ---- */

function FormatPill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
    >
      <GlassSurface style={styles.pill}>
        {active ? (
          <Animated.View
            entering={FadeIn.duration(160)}
            style={[StyleSheet.absoluteFill, { backgroundColor: pin.text }]}
          />
        ) : null}
        <Text style={[styles.pillLabel, { color: active ? "#111111" : pin.text }]}>{label}</Text>
      </GlassSurface>
    </Pressable>
  );
}

/** A card background to pick: a small rounded thumbnail of the card itself. */
function Swatch({ card, selected, onPress }: { card: PostCard; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${card.name} card`}
      accessibilityState={{ selected, checked: selected }}
      hitSlop={4}
      onPress={onPress}
      style={styles.swatchHit}
    >
      <Animated.View
        style={[
          styles.swatch,
          {
            borderColor: selected ? pin.text : "transparent",
            transform: [{ scale: selected ? 1.12 : 1 }],
            transitionProperty: ["transform", "borderColor"],
            transitionDuration: "200ms",
            transitionTimingFunction: CSS_EASE_OUT,
          },
        ]}
      >
        <Image source={card.image} alt="" contentFit="cover" style={styles.swatchImage} />
      </Animated.View>
    </Pressable>
  );
}

function ToolButton({
  icon,
  label,
  active,
  live,
  onPress,
}: {
  icon: IconType;
  label: string;
  active?: boolean;
  /** A red dot, e.g. while recording. */
  live?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(active) }}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, pressed && { opacity: 0.6 }]}
    >
      <Icon icon={icon} size={23} color={active ? ORANGE : pin.text} strokeWidth={1.7} />
      {live ? <View style={styles.liveDot} /> : null}
    </Pressable>
  );
}

/** The anonymous switch: the mask flips on with a little pop. */
function MaskToggle({ on, onPress }: { on: boolean; onPress: () => void }) {
  const reduced = useReducedMotion();
  const pop = useSharedValue(1);
  const turn = useSharedValue(0);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduced) return;
    pop.set(
      withSequence(
        withTiming(0.7, { duration: 90 }),
        withSpring(1, { damping: 26, stiffness: 320, mass: 0.6 }),
      ),
    );
    turn.set(withSequence(withTiming(on ? -18 : 18, { duration: 110 }), withSpring(0, { damping: 26, stiffness: 220 })));
  }, [on, reduced, pop, turn]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: pop.get() }, { rotate: `${turn.get()}deg` }],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="Post anonymously"
      accessibilityState={{ checked: on }}
      hitSlop={4}
      onPress={onPress}
      style={[styles.tool, on && styles.toolOn]}
    >
      <Animated.View style={style}>
        <Icon icon={AnonymousIcon} size={23} color={on ? ORANGE : pin.text} strokeWidth={1.7} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 6,
  },
  topButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  postingAs: { flex: 1, textAlign: "center", color: pin.muted, fontSize: 13 },
  drafts: { minWidth: 44, height: 44, alignItems: "flex-end", justifyContent: "center" },
  draftsLabel: { color: pin.text, fontSize: 15, fontWeight: "500", paddingRight: 4 },
  formats: { gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  pill: {
    height: 36,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
  pillLabel: { fontSize: 15, fontWeight: "500" },
  pager: { paddingHorizontal: 20, gap: CARD_GAP, alignItems: "flex-start" },
  card: {
    overflow: "hidden",
    padding: 20,
    gap: 12,
    borderRadius: 28,
    borderCurve: "continuous",
  },
  watermark: {
    position: "absolute",
    right: -40,
    bottom: -40,
    opacity: 0.1,
    transform: [{ rotate: "-8deg" }],
  },
  cardHead: { flexDirection: "row", alignItems: "center", minHeight: 28 },
  cardKind: { flex: 1, fontSize: 13, fontWeight: "600", opacity: 0.75 },
  cardClose: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cardInput: {
    flex: 1,
    padding: 0,
    fontFamily: "GoogleSansFlex SemiBold",
    letterSpacing: -0.3,
    textAlignVertical: "top",
  },
  pollWrap: { gap: 8 },
  pollRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 10, borderRadius: 16, borderCurve: "continuous", backgroundColor: "rgba(0,0,0,0.32)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  pollLetter: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)" },
  pollLetterText: { color: "#FFFFFF", fontSize: 13, fontFamily: "TitanOne", lineHeight: 17 },
  pollInput: { flex: 1, paddingVertical: 10, color: "#FFFFFF", fontFamily: "GoogleSansFlex", fontSize: 16 },
  pollTools: { flexDirection: "row", justifyContent: "space-between" },
  pollAdd: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: "center", backgroundColor: "rgba(0,0,0,0.32)", borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.45)" },
  pollAddLabel: { color: "#FFFFFF", fontSize: 14, fontFamily: "TitanOne", lineHeight: 18 },
  pollRunsLabel: { color: "rgba(255,255,255,0.8)", fontSize: 12, fontWeight: "700", marginTop: 4 },
  pollDays: { flexDirection: "row", gap: 6 },
  pollDay: { height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", backgroundColor: "rgba(0,0,0,0.32)" },
  pollDayOn: { backgroundColor: "#FFFFFF" },
  pollDayText: { color: "#FFFFFF", fontSize: 13, fontFamily: "TitanOne", lineHeight: 17 },
  attachments: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  attachment: {
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  attachmentLabel: { fontSize: 13, fontWeight: "600" },
  recDot: { width: 8, height: 8, borderRadius: 4 },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  thumbRemove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  addTile: {
    width: ADD_TILE,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 24,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: pin.hairline,
  },
  addCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  addLabel: { color: pin.muted, fontSize: 12 },
  underCanvas: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 10,
    minHeight: 40,
  },
  swatches: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4, paddingRight: 8 },
  swatchHit: { width: 30, height: 42, alignItems: "center", justifyContent: "center" },
  swatch: { width: 24, height: 36, borderRadius: 7, borderWidth: 2, overflow: "hidden", borderCurve: "continuous" },
  swatchImage: { flex: 1 },
  pageDots: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
  },
  pageDot: { height: 6, borderRadius: 3 },
  counter: { marginLeft: "auto", color: pin.muted, fontSize: 12 },
  error: {
    color: DANGER,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
    paddingHorizontal: 20,
    paddingTop: 2,
  },
  toolbarWrap: { paddingHorizontal: 12, paddingTop: 8 },
  toolbar: {
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: 8,
    paddingRight: 8,
    borderRadius: 30,
  },
  tool: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  toolOn: { backgroundColor: "rgba(236,88,0,0.16)" },
  liveDot: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: DANGER,
  },
  postButton: {
    height: 44,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
  },
  postLabel: { fontSize: 16, fontWeight: "600" },
});
