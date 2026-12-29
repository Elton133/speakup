import { ArrowUp02Icon, Cancel01Icon, HashtagIcon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import Animated, { FadeInDown, ZoomIn, ZoomOut, useReducedMotion } from "react-native-reanimated";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { GlassSurface } from "@/components/glass-surface";
import { Icon } from "@/components/icon";
import { LiveDot } from "@/components/live-dot";
import { PinAvatar } from "@/components/pin-ui";
import { ChatHeader, clock, dayLabel, sameDay } from "@/components/chat";
import { TypingIndicator } from "@/components/typing-indicator";
import { useLiveChannel } from "@/lib/realtime";
import { ListState } from "@/components/screen-state";
import {
  flattenMessages,
  useChannelMessages,
  useForum,
  useSendMessage,
  useToggleMembership,
  type ChannelMessage,
} from "@/api/forums";
import { useAuth } from "@/auth/auth-context";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
/** Messages from one person this close together read as one run. */
const RUN_GAP_MS = 5 * 60_000;

function sameRun(a: ChannelMessage | undefined, b: ChannelMessage | undefined) {
  if (!a || !b) return false;
  return (
    a.author.id === b.author.id &&
    sameDay(new Date(a.createdAt), new Date(b.createdAt)) &&
    Math.abs(new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) < RUN_GAP_MS
  );
}

function Quote({ reply, mine }: { reply: NonNullable<ChannelMessage["replyTo"]>; mine: boolean }) {
  return (
    <View style={[styles.quote, { borderLeftColor: mine ? "rgba(255,255,255,0.7)" : ORANGE }]}>
      <Text numberOfLines={1} style={styles.quoteName}>
        {reply.authorName}
      </Text>
      <Text numberOfLines={2} style={styles.quoteBody}>
        {reply.body}
      </Text>
    </View>
  );
}

function Message({
  message,
  mine,
  first,
  last,
  newDay,
  fresh,
  onReply,
}: {
  message: ChannelMessage;
  mine: boolean;
  /** First in a run: shows the name (and, at the run's end, the photo). */
  first: boolean;
  /** Last in a run: shows the time and the photo. */
  last: boolean;
  /** The first message of its day: a day label above it. */
  newDay: boolean;
  /** Arrived while the channel was open: slides in. */
  fresh: boolean;
  onReply: () => void;
}) {
  const bubble = (
    <Pressable
      accessibilityRole="text"
      accessibilityLabel={`${mine ? "You" : message.author.displayName}: ${message.body}`}
      accessibilityHint="Long press to reply"
      accessibilityActions={[{ name: "longpress", label: "Reply" }]}
      onAccessibilityAction={onReply}
      onLongPress={() => {
        Haptics.selectionAsync();
        onReply();
      }}
      delayLongPress={300}
      style={[
        styles.bubble,
        mine
          ? {
              alignSelf: "flex-end",
              backgroundColor: ORANGE,
              borderTopRightRadius: first ? 20 : 6,
              borderBottomRightRadius: last ? 20 : 6,
            }
          : {
              alignSelf: "flex-start",
              backgroundColor: "#1F1F1D",
              borderTopLeftRadius: first ? 20 : 6,
              borderBottomLeftRadius: last ? 20 : 6,
            },
      ]}
    >
      {message.replyTo ? <Quote reply={message.replyTo} mine={mine} /> : null}
      <Text maxFontSizeMultiplier={undefined} style={styles.bubbleText}>
        {message.body}
      </Text>
    </Pressable>
  );

  const day = newDay ? (
    <View style={styles.day}>
      <Text style={styles.dayLabel}>{dayLabel(message.createdAt)}</Text>
    </View>
  ) : null;
  const time = last ? <Text style={[styles.time, mine && { alignSelf: "flex-end" }]}>{clock(message.createdAt)}</Text> : null;
  const enter = fresh ? FadeInDown.springify().damping(18).stiffness(220) : undefined;

  if (mine) {
    return (
      <Animated.View entering={enter}>
        {day}
        <View style={[styles.mineWrap, { marginTop: first ? 12 : 2 }]}>
          {bubble}
          {time}
        </View>
      </Animated.View>
    );
  }

  return (
    <Animated.View entering={enter}>
      {day}
    <View style={[styles.theirs, { marginTop: first ? 12 : 2 }]}>
      <View style={[styles.avatarSlot, { justifyContent: "flex-end", paddingBottom: last ? 20 : 0 }]}>
        {last ? (
          <PinAvatar
            name={message.author.displayName}
            color={message.author.avatarColor}
            url={message.author.avatarUrl}
            size={32}
          />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        {first ? (
          <Text numberOfLines={1} style={styles.author}>
            {message.author.displayName}
          </Text>
        ) : null}
        {bubble}
        {time}
      </View>
    </View>
    </Animated.View>
  );
}

export default function ChannelScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { id, channelId } = useLocalSearchParams<{ id: string; channelId: string }>();
  const forum = useForum(id, { live: true });
  const messages = useChannelMessages(id, channelId);
  // Live messages and typing over the socket; polling stays as the fallback.
  const liveChannel = useLiveChannel(id, channelId);
  const send = useSendMessage(id ?? "", channelId ?? "");
  const toggle = useToggleMembership();

  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChannelMessage | null>(null);
  const [composerHeight, setComposerHeight] = useState(80);
  const reduced = useReducedMotion();
  // Messages sent before the channel opened are history and don't animate.
  const [openedAt] = useState(() => Date.now() - 5000);

  const f = forum.data;
  const channel = f?.channels.find((c) => c.id === channelId);
  const name = channel?.name ?? "channel";
  const member = Boolean(f?.viewerRole);
  const list = flattenMessages(messages.data);
  const hasDraft = Boolean(draft.trim());
  const here = channel?.activeNow ?? 0;
  const typing = (liveChannel.live ? liveChannel.typing : (channel?.typing ?? [])).filter(
    (n) => n !== user?.displayName,
  );

  function submit(text = draft) {
    const body = text.trim();
    if (!body || send.isPending) return;
    send.mutate(
      { body, replyToId: replyTo?.id },
      {
        onSuccess: () => Haptics.selectionAsync(),
        onError: (error) => {
          setDraft(body);
          Alert.alert("That message did not send.", error.message);
        },
      },
    );
    setDraft("");
    setReplyTo(null);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: pin.bg }}
      behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined}
    >
      <ChatHeader
        title={`# ${name}`}
        subtitle={f ? (here > 0 ? `${f.name} · ${formatCount(here)} here now` : f.name) : undefined}
        avatar={
          f ? (
            <View style={[styles.forumBadge, { backgroundColor: f.color }]}>
              {f.avatarUrl ? (
                <Image source={{ uri: f.avatarUrl }} alt="" contentFit="cover" style={StyleSheet.absoluteFill} />
              ) : (
                <Text style={styles.forumLetter}>{f.name.trim().charAt(0).toUpperCase()}</Text>
              )}
              {here > 0 ? (
                <View style={styles.liveBadge}>
                  <LiveDot size={6} />
                </View>
              ) : null}
            </View>
          ) : undefined
        }
      />

      <View style={{ flex: 1 }}>
        <FlatList
          inverted
          data={list}
          keyExtractor={(m) => m.id}
          renderItem={({ item, index }) => (
            // Inverted and newest first: the message drawn above is index + 1.
            <Message
              message={item}
              mine={item.author.id === user?.id}
              first={!sameRun(item, list[index + 1])}
              last={!sameRun(item, list[index - 1])}
              newDay={!list[index + 1] || !sameDay(new Date(list[index + 1].createdAt), new Date(item.createdAt))}
              fresh={!reduced && new Date(item.createdAt).getTime() > openedAt}
              onReply={() => setReplyTo(item)}
            />
          )}
          ListEmptyComponent={
            // An inverted list draws its empty state upside down too.
            <View style={{ transform: [{ scaleY: -1 }] }}>
              <ListState
                isLoading={messages.isPending}
                error={messages.error}
                onRetry={messages.refetch}
                empty={
                  <View style={styles.start}>
                    <View style={styles.startBadge}>
                      <Icon icon={HashtagIcon} size={34} color="#FFFFFF" strokeWidth={2} />
                    </View>
                    <Text style={styles.startTitle}>Welcome to #{name}</Text>
                    <Text style={styles.startDetail}>{channel?.topic || "This is the very beginning. Say hello and get it going."}</Text>
                    {member ? (
                      <View style={styles.starters}>
                        {["Hi everyone 👋", "What's on your mind today?", "Glad to be here"].map((s) => (
                          <Pressable key={s} accessibilityRole="button" accessibilityLabel={`Send: ${s}`} onPress={() => submit(s)} style={({ pressed }) => [styles.starter, pressed && { opacity: 0.7 }]}>
                            <Text style={styles.starterLabel}>{s}</Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                }
              />
            </View>
          }
          onEndReached={() => {
            if (messages.hasNextPage && !messages.isFetchingNextPage) messages.fetchNextPage();
          }}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          // Inverted: top padding sits at the bottom, under the floating composer.
          contentContainerStyle={{
            paddingTop: composerHeight + 8,
            paddingHorizontal: 12,
            flexGrow: 1,
          }}
        />

        <View
          style={styles.composerWrap}
          onLayout={(event) => setComposerHeight(event.nativeEvent.layout.height)}
        >
          <TypingIndicator names={typing} />
          <GlassSurface style={[styles.composer, { marginBottom: Math.max(insets.bottom, 10) }]}>
            {member ? (
              <View style={{ gap: 8 }}>
                {replyTo ? (
                  <View style={styles.replyBar}>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={styles.replyLabel}>
                        Replying to{" "}
                        {replyTo.author.id === user?.id ? "yourself" : replyTo.author.displayName}
                      </Text>
                      <Text numberOfLines={1} style={styles.replyBody}>
                        {replyTo.body}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Cancel reply"
                      hitSlop={10}
                      onPress={() => setReplyTo(null)}
                    >
                      <Icon icon={Cancel01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
                    </Pressable>
                  </View>
                ) : null}
                <View style={styles.input}>
                  <TextInput
                    multiline
                    value={draft}
                    onChangeText={(text) => {
                      setDraft(text);
                      if (text) liveChannel.notifyTyping();
                    }}
                    placeholder={`Message #${name}`}
                    placeholderTextColor={pin.muted}
                    accessibilityLabel={`Message #${name}`}
                    autoCapitalize="sentences"
                    keyboardAppearance="dark"
                    selectionColor={ORANGE}
                    maxLength={2000}
                    style={styles.inputText}
                  />
                  {hasDraft ? (
                    <Animated.View entering={reduced ? undefined : ZoomIn.springify().damping(14)} exiting={reduced ? undefined : ZoomOut.duration(120)} style={styles.sendSlot}>
                      <Pressable accessibilityRole="button" accessibilityLabel="Send" hitSlop={8} onPress={() => submit()} style={styles.send}>
                        <Icon icon={ArrowUp02Icon} size={20} color="#FFFFFF" strokeWidth={2.2} />
                      </Pressable>
                    </Animated.View>
                  ) : null}
                </View>
              </View>
            ) : (
              <View style={styles.joinRow}>
                <Text style={styles.joinText}>Join this forum to join the conversation</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={f ? `Join ${f.name}` : "Join"}
                  disabled={!f || toggle.isPending}
                  onPress={() => {
                    if (!f) return;
                    Haptics.selectionAsync();
                    toggle.mutate({ forumId: f.id, join: true });
                  }}
                  style={({ pressed }) => [styles.joinButton, pressed && { opacity: 0.8 }]}
                >
                  <Text style={styles.joinLabel}>Join</Text>
                </Pressable>
              </View>
            )}
          </GlassSurface>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  mineWrap: { alignItems: "flex-end", gap: 4 },
  theirs: { flexDirection: "row", gap: 8 },
  avatarSlot: { width: 32 },
  author: { color: "#FFB48A", fontSize: 13, fontWeight: "700", marginLeft: 4 },
  time: { color: pin.muted, fontSize: 12 },
  bubble: {
    maxWidth: "82%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderCurve: "continuous",
    gap: 6,
  },
  bubbleText: { color: pin.text, fontSize: 16, lineHeight: 21 },
  quote: {
    borderLeftWidth: 3,
    paddingLeft: 8,
    paddingVertical: 2,
    backgroundColor: "rgba(0,0,0,0.15)",
    borderRadius: 6,
  },
  quoteName: { color: pin.text, fontSize: 12, fontWeight: "600" },
  quoteBody: { color: pin.text, opacity: 0.8, fontSize: 13, lineHeight: 17 },
  composerWrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 10 },
  composer: { borderRadius: 26, padding: 8 },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderLeftWidth: 3,
    borderLeftColor: ORANGE,
    marginHorizontal: 4,
  },
  replyLabel: { color: pin.text, fontSize: 13, fontWeight: "600" },
  replyBody: { color: pin.muted, fontSize: 13 },
  input: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 12,
    borderRadius: 20,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
  },
  inputText: {
    flex: 1,
    maxHeight: 110,
    paddingTop: 11,
    paddingBottom: 11,
    paddingHorizontal: 0,
    color: pin.text,
    fontSize: 16,
    fontFamily: "GoogleSansFlex",
  },
  sendSlot: { height: 44, justifyContent: "center" },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  forumBadge: { width: 38, height: 38, borderRadius: 12, borderCurve: "continuous", alignItems: "center", justifyContent: "center", overflow: "visible" },
  forumLetter: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  liveBadge: { position: "absolute", right: -3, bottom: -3, padding: 3, borderRadius: 8, backgroundColor: pin.bg },
  day: { alignItems: "center", marginTop: 18, marginBottom: 2 },
  dayLabel: { color: pin.muted, fontSize: 12, fontWeight: "600", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, backgroundColor: "#1A1A18", overflow: "hidden" },
  start: { alignItems: "center", gap: 10, paddingHorizontal: 24, paddingVertical: 40 },
  startBadge: { width: 72, height: 72, borderRadius: 24, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  startTitle: { color: pin.text, fontSize: 20, fontWeight: "700", textAlign: "center", marginTop: 6 },
  startDetail: { color: pin.muted, fontSize: 15, lineHeight: 21, textAlign: "center" },
  starters: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 10 },
  starter: { height: 38, paddingHorizontal: 16, justifyContent: "center", borderRadius: 19, borderWidth: 1.5, borderColor: "rgba(236,88,0,0.5)", backgroundColor: "rgba(236,88,0,0.1)" },
  starterLabel: { color: "#FFB48A", fontSize: 15, fontWeight: "600" },
  joinRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 10,
  },
  joinText: { flex: 1, color: pin.text, fontSize: 15, lineHeight: 20 },
  joinButton: {
    minHeight: 44,
    paddingHorizontal: 20,
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: ORANGE,
  },
  joinLabel: { color: pin.text, fontSize: 16, fontWeight: "600" },
});
