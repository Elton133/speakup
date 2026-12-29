import { ArrowLeft01Icon, ArrowUp02Icon, Camera01Icon, Cancel01Icon, Clock01Icon, Copy01Icon, Image01Icon, LockIcon, Mic01Icon, MoreHorizontalIcon, Share03Icon, SmileIcon } from "@hugeicons/core-free-icons";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { FORUM_BG } from "@/components/forum-art";
import * as Haptics from "expo-haptics";
import { useState, type ReactElement, type ReactNode } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn, ZoomOut, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import type { ApiAuthor } from "@/api/types";
import { TAPBACKS, type MessageMedia, type MessageReaction } from "@/api/social";
import { PhotoBubble, RecordingBar, VideoBubble, VoiceBubble, usePhotoSender, useVoiceRecorder } from "@/components/chat-media";
import { Sticker, StickerSheet } from "@/components/stickers";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
const BUBBLE_THEIRS = "#1F1F1D";
/** Messages from one person closer together than this read as one burst. */
const GROUP_GAP_MS = 4 * 60_000;

export type ChatLine = {
  id: string;
  body: string;
  media?: MessageMedia | null;
  reactions?: MessageReaction[];
  createdAt: string;
  mine: boolean;
  author?: ApiAuthor | null;
  held?: boolean;
};

/* ------------------------------------------------------------ header ---- */

/**
 * The bar above a chat: back, who it's with (photo, name, a quiet second
 * line), and an optional action. Tapping the person opens their profile.
 */
export function ChatHeader({
  title,
  subtitle,
  avatar,
  onPressTitle,
  right,
}: {
  title: string;
  subtitle?: string;
  avatar?: ReactNode;
  onPressTitle?: () => void;
  right?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={12} onPress={() => goBack()} style={styles.headerBack}>
        <Icon icon={ArrowLeft01Icon} size={26} color={pin.text} strokeWidth={1.6} />
      </Pressable>
      <Pressable
        accessibilityRole={onPressTitle ? "button" : "header"}
        accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
        disabled={!onPressTitle}
        onPress={onPressTitle}
        style={({ pressed }) => [styles.headerWho, pressed && { opacity: 0.7 }]}
      >
        {avatar}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.headerTitle}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={styles.headerSub}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
}

/**
 * The top of a DM or circle: close, a "private" lock, a ••• menu, and who
 * it's with in large type underneath. Tapping the name opens their profile.
 */
export function PrivateChatHeader({
  title,
  subtitle,
  onPressTitle,
  onMore,
  onShare,
}: {
  title: string;
  subtitle?: string;
  onPressTitle?: () => void;
  onMore?: () => void;
  onShare?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.privateTop, { paddingTop: insets.top + 6 }]}>
      <View style={styles.privateBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack()} style={styles.circleButton}>
          <Icon icon={Cancel01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <View style={styles.privateLabel}>
          <Icon icon={LockIcon} size={14} color={pin.text} strokeWidth={2} />
          <Text style={styles.privateText}>private</Text>
        </View>
        <View style={{ flex: 1 }} />
        {onShare ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Share invite link" hitSlop={8} onPress={onShare} style={styles.circleButton}>
            <Icon icon={Share03Icon} size={19} color={pin.text} strokeWidth={1.9} />
          </Pressable>
        ) : null}
        {onMore ? (
          <Pressable accessibilityRole="button" accessibilityLabel="More" hitSlop={8} onPress={onMore} style={styles.circleButton}>
            <Icon icon={MoreHorizontalIcon} size={20} color={pin.text} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>
      <Pressable accessibilityRole={onPressTitle ? "button" : "header"} disabled={!onPressTitle} onPress={onPressTitle} style={{ paddingHorizontal: 20 }}>
        <Text numberOfLines={1} style={styles.privateTitle}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.headerSub}>{subtitle}</Text> : null}
      </Pressable>
    </View>
  );
}

/* -------------------------------------------------------------- time ---- */

export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Today", "Yesterday", "Monday", or "Mon, 23 Dec" (with the year if it isn't this one). */
export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  if (days < 6) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function senderOf(line: ChatLine) {
  return line.mine ? "me" : (line.author?.id ?? "them");
}

/* ---------------------------------------------------------- tapbacks ---- */

/** The little emoji badges hanging off a bubble's top corner. */
function ReactionPills({ reactions, mine }: { reactions: MessageReaction[]; mine: boolean }) {
  return (
    <View pointerEvents="none" style={[styles.pills, mine ? { left: -10 } : { right: -10 }]}>
      {reactions.map((r) => (
        <View key={r.emoji} style={[styles.pill, r.mine && styles.pillMine]}>
          <Text maxFontSizeMultiplier={1} style={styles.pillEmoji}>
            {r.emoji}
          </Text>
          {r.count > 1 ? (
            <Text maxFontSizeMultiplier={1} style={styles.pillCount}>
              {r.count}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/**
 * Long-press a message: a row of tapbacks floats where you pressed, with Copy
 * for text. Picking your current tapback again takes it off.
 */
function TapbackMenu({
  target,
  onClose,
  onReact,
}: {
  target: { line: ChatLine; y: number } | null;
  onClose: () => void;
  onReact?: (line: ChatLine, emoji: string | null) => void;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  if (!target) return null;
  const { line } = target;
  const current = line.reactions?.find((r) => r.mine)?.emoji ?? null;
  const top = Math.max(insets.top + 12, Math.min(target.y - 90, height - insets.bottom - 200));
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" style={styles.menuBackdrop} onPress={onClose}>
        <Animated.View
          entering={reduced ? undefined : ZoomIn.springify().damping(26).stiffness(320)}
          style={[styles.menu, { top }, line.mine ? { right: 14 } : { left: 14 }]}
        >
          {onReact && !line.held ? (
            <View style={styles.tapbacks}>
              {TAPBACKS.map((emoji) => {
                const on = emoji === current;
                return (
                  <Pressable
                    key={emoji}
                    accessibilityRole="button"
                    accessibilityLabel={on ? `Remove ${emoji}` : `React ${emoji}`}
                    accessibilityState={{ selected: on }}
                    hitSlop={4}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
                      onReact(line, on ? null : emoji);
                      onClose();
                    }}
                    style={[styles.tapback, on && styles.tapbackOn]}
                  >
                    <Text maxFontSizeMultiplier={1} style={styles.tapbackEmoji}>
                      {emoji}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {line.body ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void Clipboard.setStringAsync(line.body);
                Haptics.selectionAsync().catch(() => undefined);
                onClose();
              }}
              style={({ pressed }) => [styles.menuAction, line.mine ? { alignSelf: "flex-end" } : { alignSelf: "flex-start" }, pressed && { opacity: 0.7 }]}
            >
              <Icon icon={Copy01Icon} size={17} color={pin.text} strokeWidth={1.8} />
              <Text style={styles.menuActionText}>Copy</Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

/* -------------------------------------------------------------- chat ---- */

/**
 * A chat: newest at the bottom, your bubbles on the right. Messages from one
 * person in a burst sit close together with one tail, one time and (in
 * groups) one name and photo. Days are labelled. Only messages that arrive
 * while you're looking animate in. Shared by Rooms (1:1) and Circles.
 */
export function Chat({
  lines,
  onSend,
  sending,
  placeholder,
  showNames = false,
  onEndReached,
  note,
  header,
  loading = false,
  empty,
  starters,
  onSendMedia,
  footer,
  onReact,
  seenAt,
}: {
  lines: ChatLine[];
  onSend: (body: string) => void;
  sending: boolean;
  placeholder: string;
  showNames?: boolean;
  onEndReached?: () => void;
  note?: string | null;
  header?: ReactElement;
  loading?: boolean;
  /** Shown instead of the list while the chat has no messages. */
  empty?: ReactNode;
  /** One-tap openers, offered while the chat is empty. */
  starters?: string[];
  /** Photos, camera and voice notes: the mic and photo buttons show when given. */
  onSendMedia?: (media: MessageMedia) => void;
  /** Replaces the composer (e.g. "follow back to reply"). */
  footer?: ReactNode;
  /** Tapbacks: long-press a message to react. */
  onReact?: (line: ChatLine, emoji: string | null) => void;
  /** DMs: when the other person last opened the chat, for "Seen" / "Delivered". */
  seenAt?: string | null;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [draft, setDraft] = useState("");
  // Everything sent before the chat opened is history: only messages that
  // arrive while you're here get the entrance animation. (A little slack for
  // the gap between this phone's clock and the server's.)
  const [openedAt] = useState(() => Date.now() - 5000);

  const send = (text = draft) => {
    const body = text.trim();
    if (!body || sending) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onSend(body);
    setDraft("");
  };
  const ready = draft.trim().length > 0 && !sending;
  const [pressed, setPressed] = useState<{ line: ChatLine; y: number } | null>(null);
  const [stickers, setStickers] = useState(false);
  // Your newest delivered message carries "Seen" or "Delivered" (DMs only).
  const lastMineId = seenAt === undefined ? null : (lines.find((l) => l.mine && !l.held)?.id ?? null);
  const photos = usePhotoSender();
  const voice = useVoiceRecorder();
  async function sendPhoto(source: "library" | "camera") {
    const media = await photos.pick(source);
    if (media) onSendMedia?.(media);
  }
  async function micPress() {
    if (voice.recording) {
      const media = await voice.finish();
      if (media) onSendMedia?.(media);
      return;
    }
    await voice.start();
  }

  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      {/* The Forooms gradient, dimmed far down so bubbles stay easy to read. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Image source={FORUM_BG} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(11,11,10,0.86)" }]} />
      </View>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={pin.muted} />
        </View>
      ) : lines.length === 0 ? (
        <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          {empty}
        </ScrollView>
      ) : (
        <FlatList
          data={lines}
          inverted
          keyExtractor={(l) => l.id}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 14 }}
          onEndReached={onEndReached}
          ListFooterComponent={header}
          renderItem={({ item, index }) => {
            // The list is newest-first: index - 1 is newer, index + 1 older.
            const newer = lines[index - 1];
            const older = lines[index + 1];
            const t = new Date(item.createdAt).getTime();
            const newDay = !older || !sameDay(new Date(older.createdAt), new Date(item.createdAt));
            const joinsOlder = !!older && !newDay && senderOf(older) === senderOf(item) && t - new Date(older.createdAt).getTime() < GROUP_GAP_MS;
            const joinsNewer =
              !!newer && senderOf(newer) === senderOf(item) && sameDay(new Date(newer.createdAt), new Date(item.createdAt)) && new Date(newer.createdAt).getTime() - t < GROUP_GAP_MS;
            const fresh = !reduced && t > openedAt;
            const theirs = !item.mine;
            return (
              <Animated.View entering={fresh ? FadeInDown.springify().damping(26).stiffness(220) : undefined}>
                {newDay ? (
                  <View style={styles.day}>
                    <Text style={styles.dayLabel}>{dayLabel(item.createdAt)}</Text>
                  </View>
                ) : null}
                <View style={[styles.row, item.mine && { justifyContent: "flex-end" }, { marginTop: joinsOlder ? 2 : 10 }]}>
                  {theirs && showNames ? (
                    <View style={styles.avatarSlot}>
                      {!joinsNewer && item.author ? (
                        <PinAvatar name={item.author.displayName} color={item.author.avatarColor} url={item.author.avatarUrl} size={28} />
                      ) : null}
                    </View>
                  ) : null}
                  <Pressable
                    accessibilityHint="Long press to react or copy"
                    delayLongPress={280}
                    onLongPress={(e) => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
                      setPressed({ line: item, y: e.nativeEvent.pageY });
                    }}
                    style={[
                      styles.bubble,
                      item.mine ? styles.mine : styles.theirs,
                      // Corners that touch a neighbour in the same burst stay tight.
                      item.mine
                        ? { borderTopRightRadius: joinsOlder ? 6 : 20, borderBottomRightRadius: joinsNewer ? 6 : 20 }
                        : { borderTopLeftRadius: joinsOlder ? 6 : 20, borderBottomLeftRadius: joinsNewer ? 6 : 20 },
                      item.held && { opacity: 0.6 },
                      !!item.media && item.media.kind !== "voice" && !item.body && styles.photoOnly,
                      !!item.reactions?.length && { marginTop: 14 },
                    ]}
                  >
                    {theirs && showNames && !joinsOlder && item.author ? (
                      <Text numberOfLines={1} style={styles.name}>
                        {item.author.displayName}
                      </Text>
                    ) : null}
                    {item.media?.kind === "photo" ? <PhotoBubble media={item.media} /> : null}
                    {item.media?.kind === "voice" ? <VoiceBubble media={item.media} mine={item.mine} /> : null}
                    {item.media?.kind === "video" ? <VideoBubble media={item.media} /> : null}
                    {item.media?.kind === "sticker" ? (
                      <View style={styles.stickerWrap}>
                        <Sticker id={item.media.sticker} size={124} />
                      </View>
                    ) : null}
                    {item.body ? (
                      <Text style={[styles.body, item.mine && { color: "#FFFFFF" }]}>
                        {item.body}
                      </Text>
                    ) : null}
                    {item.reactions?.length ? <ReactionPills reactions={item.reactions} mine={item.mine} /> : null}
                  </Pressable>
                </View>
                {item.held || !joinsNewer ? (
                  <View style={[styles.meta, item.mine ? { alignSelf: "flex-end" } : { marginLeft: showNames ? 44 : 6 }]}>
                    {item.held ? <Icon icon={Clock01Icon} size={12} color={pin.muted} strokeWidth={1.8} /> : null}
                    <Text style={styles.time}>
                      {item.held ? "Being checked" : clock(item.createdAt)}
                      {item.id === lastMineId ? (
                        <Text style={styles.seen}>{` · ${seenAt && new Date(seenAt) >= new Date(item.createdAt) ? "Seen" : "Delivered"}`}</Text>
                      ) : null}
                    </Text>
                  </View>
                ) : null}
              </Animated.View>
            );
          }}
        />
      )}

      {note ? <Text style={styles.note}>{note}</Text> : null}

      {!loading && lines.length === 0 && starters?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.starters}>
          {starters.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityLabel={`Send: ${s}`}
              onPress={() => send(s)}
              style={({ pressed }) => [styles.starter, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.starterLabel}>{s}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {footer ? (
        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>{footer}</View>
      ) : (
        <View style={[styles.composer, styles.composerRow, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {onSendMedia ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={voice.recording ? "Send voice note" : "Record a voice note"}
              disabled={voice.busy || photos.busy}
              onPress={micPress}
              style={({ pressed }) => [styles.mic, pressed && { opacity: 0.85 }]}
            >
              {voice.busy || photos.busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Icon icon={voice.recording ? ArrowUp02Icon : Mic01Icon} size={24} color="#FFFFFF" strokeWidth={2} />
              )}
            </Pressable>
          ) : null}
          {voice.recording ? (
            <RecordingBar durationMs={voice.durationMs} onCancel={() => void voice.cancel()} />
          ) : (
            <View style={styles.inputWrap}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={onSendMedia ? "Aa" : placeholder}
                placeholderTextColor={pin.muted}
                multiline
                maxLength={2000}
                keyboardAppearance="dark"
                selectionColor={ORANGE}
                accessibilityLabel={placeholder}
                style={styles.input}
              />
              {ready ? (
                <Animated.View entering={reduced ? undefined : ZoomIn.duration(140)} exiting={reduced ? undefined : ZoomOut.duration(120)}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Send" hitSlop={8} onPress={() => send()} style={styles.send}>
                    <Icon icon={ArrowUp02Icon} size={20} color="#FFFFFF" strokeWidth={2.2} />
                  </Pressable>
                </Animated.View>
              ) : onSendMedia ? (
                <View style={styles.mediaButtons}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Stickers" hitSlop={6} onPress={() => setStickers(true)}>
                    <Icon icon={SmileIcon} size={23} color={pin.text} strokeWidth={1.7} />
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Send a photo or video" hitSlop={6} onPress={() => void sendPhoto("library")}>
                    <Icon icon={Image01Icon} size={23} color={pin.text} strokeWidth={1.7} />
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Take a photo" hitSlop={6} onPress={() => void sendPhoto("camera")}>
                    <Icon icon={Camera01Icon} size={23} color={pin.text} strokeWidth={1.7} />
                  </Pressable>
                </View>
              ) : null}
            </View>
          )}
        </View>
      )}
      <TapbackMenu target={pressed} onClose={() => setPressed(null)} onReact={onReact} />
      {onSendMedia ? (
        <StickerSheet
          visible={stickers}
          onClose={() => setStickers(false)}
          onPick={(sticker) => {
            setStickers(false);
            onSendMedia({ kind: "sticker", sticker });
          }}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** The start of a chat: a big photo, a line of welcome and a nudge. */
export function ChatIntro({ avatar, title, detail }: { avatar: ReactNode; title: string; detail: string }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View entering={reduced ? undefined : FadeIn.duration(400)} style={styles.intro}>
      {avatar}
      <Text style={styles.introTitle}>{title}</Text>
      <Text style={styles.introDetail}>{detail}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  privateTop: { backgroundColor: pin.bg, paddingBottom: 10, gap: 14 },
  privateBar: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14 },
  circleButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#1F1F1D", borderWidth: StyleSheet.hairlineWidth, borderColor: "#3A3A36" },
  privateLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  privateText: { color: pin.text, fontSize: 15, fontWeight: "700" },
  privateTitle: { color: pin.text, fontSize: 24, fontWeight: "800" },
  composerRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  mic: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  mediaButtons: { flexDirection: "row", alignItems: "center", gap: 14, paddingRight: 8, height: 36 },
  photoOnly: { padding: 0, backgroundColor: "transparent" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#2A2A27",
    backgroundColor: pin.bg,
  },
  headerBack: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  headerWho: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  headerTitle: { color: pin.text, fontSize: 17, fontWeight: "700" },
  headerSub: { color: pin.muted, fontSize: 13, marginTop: 1 },
  headerRight: { minWidth: 40, alignItems: "flex-end", paddingRight: 8 },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  day: { alignItems: "center", marginTop: 18, marginBottom: 6 },
  dayLabel: { color: pin.muted, fontSize: 12, fontWeight: "600", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, backgroundColor: "#1A1A18", overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  avatarSlot: { width: 28 },
  bubble: { maxWidth: "78%", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderCurve: "continuous", gap: 2 },
  mine: { backgroundColor: ORANGE },
  theirs: { backgroundColor: BUBBLE_THEIRS },
  name: { color: "#FFB48A", fontSize: 12, fontWeight: "700" },
  body: { color: pin.text, fontSize: 16, lineHeight: 22 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4, marginHorizontal: 6 },
  time: { color: pin.muted, fontSize: 11 },
  seen: { color: pin.muted, fontSize: 11, fontWeight: "600" },
  stickerWrap: { paddingVertical: 8, paddingHorizontal: 6 },
  pills: { position: "absolute", top: -16, flexDirection: "row", gap: 3 },
  pill: { flexDirection: "row", alignItems: "center", gap: 2, height: 26, minWidth: 26, paddingHorizontal: 6, borderRadius: 13, backgroundColor: "#2A2A27", borderWidth: 2, borderColor: pin.bg, justifyContent: "center" },
  pillMine: { backgroundColor: "#3A2414" },
  pillEmoji: { fontSize: 13, lineHeight: 16 },
  pillCount: { color: pin.text, fontSize: 11, fontWeight: "700" },
  menuBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  menu: { position: "absolute", gap: 8 },
  tapbacks: { flexDirection: "row", gap: 4, padding: 6, borderRadius: 28, backgroundColor: "#262624", borderWidth: StyleSheet.hairlineWidth, borderColor: "#3A3A36" },
  tapback: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  tapbackOn: { backgroundColor: ORANGE },
  tapbackEmoji: { fontSize: 24, lineHeight: 30 },
  menuAction: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: "#262624" },
  menuActionText: { color: pin.text, fontSize: 15, fontWeight: "600" },
  note: { color: pin.muted, fontSize: 13, textAlign: "center", paddingHorizontal: 16, paddingBottom: 6 },
  starters: { gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  starter: { height: 38, paddingHorizontal: 16, justifyContent: "center", borderRadius: 19, borderWidth: 1.5, borderColor: "rgba(236,88,0,0.5)", backgroundColor: "rgba(236,88,0,0.1)" },
  starterLabel: { color: "#FFB48A", fontSize: 15, fontWeight: "600" },
  // Transparent, so the chat's background runs behind it.
  composer: { paddingHorizontal: 12, paddingTop: 8 },
  inputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    minHeight: 46,
    paddingLeft: 16,
    paddingRight: 5,
    paddingVertical: 5,
    borderRadius: 23,
    borderCurve: "continuous",
    backgroundColor: "#1C1C1A",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#34342F",
  },
  input: { flex: 1, maxHeight: 120, paddingTop: 7, paddingBottom: 7, color: pin.text, fontSize: 16, fontFamily: "GoogleSansFlex" },
  send: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  intro: { alignItems: "center", gap: 10, maxWidth: 300 },
  introTitle: { color: pin.text, fontSize: 20, fontWeight: "700", textAlign: "center", marginTop: 8 },
  introDetail: { color: pin.muted, fontSize: 15, lineHeight: 21, textAlign: "center" },
});
