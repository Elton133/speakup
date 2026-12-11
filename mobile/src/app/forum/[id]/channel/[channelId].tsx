import { Cancel01Icon, CircleArrowUp01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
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
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { TypingIndicator } from "@/components/typing-indicator";
import { useLiveChannel } from "@/lib/realtime";
import { EmptyState, ListState } from "@/components/screen-state";
import {
  flattenMessages,
  useChannelMessages,
  useForum,
  useSendMessage,
  useToggleMembership,
  type ChannelMessage,
} from "@/api/forums";
import { useAuth } from "@/auth/auth-context";
import { formatCount, relativeTime } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
/** Messages from one person this close together read as one run. */
const RUN_GAP_MS = 5 * 60_000;

function sameRun(a: ChannelMessage | undefined, b: ChannelMessage | undefined) {
  if (!a || !b) return false;
  return (
    a.author.id === b.author.id &&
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
  onReply,
}: {
  message: ChannelMessage;
  mine: boolean;
  /** First in a run: shows the avatar and name. */
  first: boolean;
  /** Last in a run: a little more space after it. */
  last: boolean;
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
              borderBottomRightRadius: last ? 6 : 20,
            }
          : {
              alignSelf: "flex-start",
              backgroundColor: pin.fill,
              borderBottomLeftRadius: last ? 6 : 20,
            },
      ]}
    >
      {message.replyTo ? <Quote reply={message.replyTo} mine={mine} /> : null}
      <Text maxFontSizeMultiplier={undefined} style={styles.bubbleText}>
        {message.body}
      </Text>
    </Pressable>
  );

  if (mine) {
    return (
      <View style={[styles.mineWrap, { marginTop: first ? 12 : 3 }]}>
        {first ? (
          <Text style={[styles.time, { alignSelf: "flex-end" }]}>
            {relativeTime(message.createdAt)}
          </Text>
        ) : null}
        {bubble}
      </View>
    );
  }

  return (
    <View style={[styles.theirs, { marginTop: first ? 12 : 3 }]}>
      <View style={styles.avatarSlot}>
        {first ? (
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
          <View style={styles.byline}>
            <Text numberOfLines={1} style={styles.author}>
              {message.author.displayName}
            </Text>
            <Text style={styles.time}>{relativeTime(message.createdAt)}</Text>
          </View>
        ) : null}
        {bubble}
      </View>
    </View>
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

  function submit() {
    const body = draft.trim();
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
      <PinHeader title={`# ${name}`} />
      {f ? (
        <View style={styles.subtitle}>
          <Text numberOfLines={1} style={styles.subtitleText}>
            {f.name}
          </Text>
          {here > 0 ? (
            <View
              accessible
              accessibilityLabel={`${formatCount(here)} here now`}
              style={styles.here}
            >
              <LiveDot size={6} />
              <Text style={styles.hereText}>{formatCount(here)} here now</Text>
            </View>
          ) : null}
        </View>
      ) : null}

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
                  <EmptyState
                    title={`This is the start of #${name}`}
                    detail={channel?.topic || "Say hello and get the conversation going."}
                  />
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
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Send"
                    accessibilityState={{ disabled: !hasDraft }}
                    disabled={!hasDraft}
                    hitSlop={8}
                    onPress={submit}
                    style={styles.send}
                  >
                    <Icon
                      icon={CircleArrowUp01Icon}
                      size={22}
                      color={hasDraft ? ORANGE : pin.muted}
                      strokeWidth={1.8}
                    />
                  </Pressable>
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
  subtitle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: -12,
    paddingBottom: 10,
    paddingHorizontal: 56,
  },
  subtitleText: { color: pin.muted, fontSize: 13, textAlign: "center", flexShrink: 1 },
  here: { flexDirection: "row", alignItems: "center", gap: 6 },
  hereText: { color: pin.text, fontSize: 12, fontWeight: "500" },
  mineWrap: { alignItems: "flex-end", gap: 4 },
  theirs: { flexDirection: "row", gap: 8 },
  avatarSlot: { width: 32 },
  byline: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  author: { color: pin.text, fontSize: 14, fontWeight: "600", flexShrink: 1 },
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
  send: { height: 41, justifyContent: "center" },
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
