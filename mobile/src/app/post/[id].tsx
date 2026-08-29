/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import {
  BookOpen01Icon,
  Bookmark02Icon,
  Comment01Icon,
  FavouriteIcon,
  PauseIcon,
  PlayIcon,
  SentIcon,
  Share08Icon,
} from "@hugeicons/core-free-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import {
  addComment,
  reportComment,
  loadPost,
  toggleCommentLike,
  toggleLike,
  toggleSaved,
  type CommunityComment,
  type CommunityMedia,
  type CommunityPost,
} from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ScreenBackground } from "@/components/screen-background";
import { ShareCardSurface, useShareCard } from "@/components/share-card";
import {
  buildThread,
  consideredReason,
  CONSIDERED_LABEL,
  pickHighlight,
  type ReplyNode,
} from "@/lib/conversation";
import { relativeTime } from "@/lib/relative-time";
import { radius, spacing, type, useColors } from "@/theme";

export default function PostScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [reply, setReply] = useState("");
  const [liked, setLiked] = useState<boolean | null>(null);
  const [saved, setSaved] = useState<boolean | null>(null);
  const queryClient = useQueryClient();
  const post = useQuery({
    queryKey: ["post", id],
    queryFn: () => loadPost(id),
    enabled: Boolean(id),
  });
  const { cardRef, shareCard } = useShareCard(post.data);
  const [replyTo, setReplyTo] = useState<{ id: string; author: string } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);

  /** Reply targets and prompts can be tapped far above the composer, so bring
   *  it into view rather than leaving the person to hunt for it. */
  function startReply(target: { id: string; author: string }) {
    setReplyTo(target);
    focusComposer();
  }

  function focusComposer() {
    scrollRef.current?.scrollToEnd({ animated: true });
    inputRef.current?.focus();
  }
  const thread = useMemo(() => buildThread(post.data?.commentList || []), [post.data?.commentList]);
  const highlight = useMemo(() => pickHighlight(thread), [thread]);

  /** Optimistic so a tap feels immediate; the refetch reconciles the count. */
  function likeComment(comment: CommunityComment) {
    Haptics.selectionAsync();
    const next = !comment.liked;
    queryClient.setQueryData<CommunityPost>(["post", id], (current) =>
      current
        ? {
            ...current,
            commentList: current.commentList.map((entry) =>
              entry.id === comment.id
                ? { ...entry, liked: next, likes: entry.likes + (next ? 1 : -1) }
                : entry,
            ),
          }
        : current,
    );
    toggleCommentLike(comment.id, next).catch(() =>
      queryClient.invalidateQueries({ queryKey: ["post", id] }),
    );
  }
  const send = useMutation({
    mutationFn: () => addComment(id, reply, replyTo?.id ?? null),
    onSuccess: async () => {
      setReply("");
      setReplyTo(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["post", id] }),
        queryClient.invalidateQueries({ queryKey: ["community-feed"] }),
      ]);
    },
    onError: (error) =>
      Alert.alert(
        "Could not respond",
        error instanceof Error ? error.message : "Please try again.",
      ),
  });
  if (post.isLoading)
    return (
      <ScreenBackground style={{ alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={c.ink} />
      </ScreenBackground>
    );
  if (post.error || !post.data)
    return (
      <ScreenBackground
        style={{
          padding: spacing.xl,
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.md,
        }}
      >
        <Image
          alt=""
          source={require("@/assets/illustrations/offline-light-3d.png")}
          contentFit="contain"
          style={{ width: 190, height: 190 }}
        />
        <Text
          selectable
          style={{ color: c.ink, fontSize: 23, fontWeight: "700", textAlign: "center" }}
        >
          This conversation could not be reached.
        </Text>
        <Pressable
          onPress={() => post.refetch()}
          style={{
            paddingHorizontal: spacing.lg,
            minHeight: 44,
            justifyContent: "center",
            borderRadius: radius.full,
            backgroundColor: c.fill,
          }}
        >
          <Text style={{ color: c.onFill, fontWeight: "700" }}>Try again</Text>
        </Pressable>
      </ScreenBackground>
    );
  const item = post.data;
  const isLiked = liked ?? item.liked;
  const isSaved = saved ?? item.saved;

  return (
    <ScreenBackground>
      <ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        style={{ backgroundColor: "transparent" }}
        contentContainerStyle={{
          // No horizontal padding: the article runs edge to edge and each
          // section below pads itself.
          paddingBottom: spacing.xxl,
          gap: spacing.lg,
        }}
      >
        {/* The thought itself: no card, no border, no radius — it reads as a
            page rather than as a post in a feed. */}
        {item.media[0] ? <DetailMedia media={item.media[0]} /> : null}
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Text
              selectable
              style={[type.caption, { color: c.signal, fontWeight: "700", letterSpacing: 1.2 }]}
            >
              {item.topic.toUpperCase()}
            </Text>
            <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: c.grey }} />
            <Text style={[type.caption, { color: c.grey }]}>
              {articleDate(item.createdAt)} · {readingTime(`${item.quote || ""} ${item.body}`)}
            </Text>
          </View>
          {item.quote ? (
            <Text
              selectable
              style={{
                fontFamily: "Flexing",
                color: c.ink,
                fontSize: 30,
                lineHeight: 38,
                letterSpacing: -0.3,
              }}
            >
              {item.quote}
            </Text>
          ) : null}
          <Text selectable style={[type.body, { color: c.charcoal, fontSize: 17, lineHeight: 29 }]}>
            {item.body}
          </Text>
          <View style={{ height: 1, backgroundColor: c.line, marginTop: spacing.sm }} />
          {/* Byline sits AFTER the piece, the way a column is credited. */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: radius.full,
                backgroundColor: c.fill,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: c.onFill, fontWeight: "700", fontSize: 13 }}>
                {(item.anonymous ? "A" : item.author).slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text selectable style={{ color: c.ink, fontWeight: "600", fontSize: 13 }}>
                {item.anonymous ? "Anonymous" : item.author}
              </Text>
              <Text style={[type.caption, { color: c.grey }]}>
                {item.anonymous ? "Identity protected" : "Community member"}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 4, marginLeft: -8 }}>
            <DetailAction
              icon={FavouriteIcon}
              label={`${item.likes + Number(isLiked) - Number(item.liked)}`}
              active={isLiked}
              onPress={() => {
                Haptics.selectionAsync();
                const next = !isLiked;
                setLiked(next);
                toggleLike(item.id, next).catch(() => setLiked(!next));
              }}
            />
            <DetailAction icon={Comment01Icon} label={`${item.comments}`} />
            <DetailAction icon={Share08Icon} label="Share" onPress={shareCard} />
            <DetailAction
              icon={Bookmark02Icon}
              label="Save"
              active={isSaved}
              onPress={() => {
                Haptics.selectionAsync();
                const next = !isSaved;
                setSaved(next);
                toggleSaved(item.id, next)
                  .then(() => queryClient.invalidateQueries({ queryKey: ["saved-posts"] }))
                  .catch(() => setSaved(!next));
              }}
            />
          </View>
        </View>
        <View style={{ paddingHorizontal: spacing.md, gap: spacing.lg }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.sm }}>
            <Text style={{ fontFamily: "Flexing-Bold", color: c.ink, fontSize: 22 }}>
              Responses
            </Text>
            <Text style={[type.caption, { color: c.grey, fontVariant: ["tabular-nums"] }]}>
              {item.comments}
            </Text>
          </View>

          {/* Prompts seed the composer rather than posting a canned reaction, so
              a response is still something the person chose to write. */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {RESPONSE_PROMPTS.map((prompt) => (
              <Pressable
                key={prompt.label}
                accessibilityRole="button"
                accessibilityLabel={`Start a reply: ${prompt.label}`}
                onPress={() => {
                  Haptics.selectionAsync();
                  setReply((current) => (current ? current : prompt.seed));
                  focusComposer();
                }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  minHeight: 44,
                  paddingHorizontal: 13,
                  borderRadius: radius.full,
                  backgroundColor: pressed ? c.stoneSoft : c.surfaceMuted,
                  borderWidth: 1,
                  borderColor: c.line,
                })}
              >
                {prompt.icon ? <Icon icon={prompt.icon} size={14} color={c.ink} /> : null}
                <Text style={{ color: c.ink, fontSize: 12, fontWeight: "600" }}>
                  {prompt.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {!item.commentList.length ? (
            <View style={{ alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg }}>
              <Image
                alt=""
                source={require("@/assets/illustrations/conversation-light-3d.png")}
                contentFit="contain"
                style={{ width: 150, height: 150 }}
              />
              <Text selectable style={{ color: c.ink, fontWeight: "700", fontSize: 18 }}>
                Begin the conversation.
              </Text>
              <Text selectable style={[type.body, { color: c.grey, textAlign: "center" }]}>
                Respond thoughtfully and help bring another perspective into the light.
              </Text>
            </View>
          ) : null}

          {highlight ? (
            <ReplyRow node={highlight} highlighted onReplyTo={startReply} onLike={likeComment} />
          ) : null}

          {thread
            .filter((node) => node.comment.id !== highlight?.comment.id)
            .map((node) => (
              <ReplyRow
                key={node.comment.id}
                node={node}
                onReplyTo={startReply}
                onLike={likeComment}
              />
            ))}

          {replyTo ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                minHeight: 40,
                borderRadius: radius.md,
                backgroundColor: c.surfaceMuted,
                borderWidth: 1,
                borderColor: c.line,
              }}
            >
              <Text style={[type.caption, { color: c.charcoal, flex: 1 }]}>
                Replying to{" "}
                <Text style={{ fontWeight: "800", color: c.ink }}>{replyTo.author}</Text>
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel reply"
                hitSlop={10}
                onPress={() => setReplyTo(null)}
              >
                <Text style={[type.caption, { color: c.signal, fontWeight: "700" }]}>Cancel</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
            <TextInput
              ref={inputRef}
              value={reply}
              onChangeText={setReply}
              placeholder={replyTo ? `Reply to ${replyTo.author}…` : "Add to the conversation…"}
              placeholderTextColor={c.grey}
              multiline
              style={{
                flex: 1,
                minHeight: 52,
                maxHeight: 140,
                backgroundColor: c.white,
                borderRadius: radius.md,
                padding: spacing.md,
                color: c.ink,
                borderWidth: 1,
                borderColor: c.line,
                fontFamily: "GoogleSansFlex",
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send response"
              disabled={!reply.trim() || send.isPending}
              onPress={() => send.mutate()}
              style={{
                width: 52,
                height: 52,
                borderRadius: radius.full,
                backgroundColor: c.fill,
                alignItems: "center",
                justifyContent: "center",
                opacity: !reply.trim() ? 0.35 : 1,
              }}
            >
              <Icon icon={SentIcon} color={c.onFill} />
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <ShareCardSurface cardRef={cardRef} post={item} />
    </ScreenBackground>
  );
}

const RESPONSE_PROMPTS: { label: string; seed: string; icon?: typeof BookOpen01Icon }[] = [
  { label: "This helped me", seed: "This helped me because " },
  { label: "I'm reflecting on this", seed: "I'm reflecting on this — " },
  { label: "Share Scripture", seed: "", icon: BookOpen01Icon },
];

function articleDate(value: string) {
  const then = new Date(value);
  const sameYear = then.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(then);
}

/** ~200 words a minute, floored at one so nothing reads "0 min". */
function readingTime(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min read`;
}

function ReplyRow({
  node,
  highlighted,
  onReplyTo,
  onLike,
}: {
  node: ReplyNode;
  highlighted?: boolean;
  onReplyTo: (target: { id: string; author: string }) => void;
  onLike: (comment: CommunityComment) => void;
}) {
  const c = useColors();
  const reason = consideredReason(node.comment);
  return (
    <View
      style={
        highlighted
          ? {
              borderWidth: 1,
              borderColor: c.ember,
              borderRadius: radius.lg,
              borderCurve: "continuous",
              padding: spacing.md,
              gap: spacing.sm,
            }
          : { gap: spacing.sm }
      }
    >
      <Reply comment={node.comment} reason={reason} onReplyTo={onReplyTo} onLike={onLike} />
      {node.replies.map((child) => (
        <View
          key={child.id}
          style={{
            marginLeft: spacing.md,
            paddingLeft: spacing.md,
            borderLeftWidth: 1,
            borderLeftColor: c.line,
          }}
        >
          <Reply
            comment={child}
            reason={consideredReason(child)}
            onReplyTo={onReplyTo}
            onLike={onLike}
          />
        </View>
      ))}
    </View>
  );
}

function Reply({
  comment,
  reason,
  onReplyTo,
  onLike,
}: {
  comment: CommunityComment;
  reason: ReturnType<typeof consideredReason>;
  onReplyTo: (target: { id: string; author: string }) => void;
  onLike: (comment: CommunityComment) => void;
}) {
  const c = useColors();
  function report() {
    if (comment.ownedByMe) return;
    Alert.alert("Report this response?", "Choose the closest reason.", [
      { text: "Harassment", onPress: () => reportComment(comment.id, "harassment") },
      { text: "Misinformation", onPress: () => reportComment(comment.id, "misinformation") },
      { text: "Danger or harm", onPress: () => reportComment(comment.id, "danger") },
      { text: "Other", onPress: () => reportComment(comment.id, "other") },
      { text: "Cancel", style: "cancel" },
    ]);
  }
  return (
    <View style={{ paddingVertical: spacing.sm, gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text selectable style={{ color: c.ink, fontWeight: "700", fontSize: 14 }}>
          {comment.author}
        </Text>
        {comment.byAuthor ? (
          <Text style={{ color: c.signal, fontSize: 10, fontWeight: "700", letterSpacing: 0.5 }}>
            AUTHOR
          </Text>
        ) : null}
        {reason ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: radius.full,
              backgroundColor: c.emberSoft,
            }}
          >
            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c.ember }} />
            <Text style={{ color: c.ink, fontSize: 10, fontWeight: "700" }}>
              {CONSIDERED_LABEL[reason]}
            </Text>
          </View>
        ) : null}
        <View style={{ flex: 1 }} />
        <Text style={[type.caption, { color: c.grey }]}>{relativeTime(comment.createdAt)}</Text>
      </View>
      <Text selectable style={[type.body, { color: c.charcoal, fontSize: 15, lineHeight: 24 }]}>
        {comment.body}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={comment.liked ? "Remove your light" : "Give light to this reply"}
          hitSlop={8}
          onPress={() => onLike(comment)}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 }}
        >
          <Icon icon={FavouriteIcon} size={15} color={comment.liked ? c.signal : c.grey} />
          <Text style={[type.caption, { color: comment.liked ? c.signal : c.grey }]}>
            {comment.likes}
          </Text>
        </Pressable>
        {!comment.ownedByMe ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Report this response"
            hitSlop={8}
            onPress={report}
            style={{ minHeight: 32, justifyContent: "center" }}
          >
            <Text style={[type.caption, { color: c.grey }]}>Report</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Reply to ${comment.author}`}
          hitSlop={8}
          onPress={() => onReplyTo({ id: comment.id, author: comment.author })}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 }}
        >
          <Icon icon={Comment01Icon} size={15} color={c.grey} />
          <Text style={[type.caption, { color: c.grey }]}>Reply</Text>
        </Pressable>
      </View>
    </View>
  );
}

function DetailAction({
  icon,
  label,
  active,
  onPress,
}: {
  icon: Parameters<typeof Icon>[0]["icon"];
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  const c = useColors();
  const color = active ? c.signal : c.charcoal;
  return (
    <Pressable
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 42,
        height: 42,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: active ? "rgba(242,0,60,.09)" : c.stoneSoft,
        opacity: pressed ? 0.65 : 1,
        transform: [{ scale: pressed ? 0.94 : 1 }],
        transitionProperty: "transform, opacity, background-color",
        transitionDuration: "120ms",
      })}
    >
      <Icon icon={icon} size={18} color={color} />
    </Pressable>
  );
}

function DetailMedia({ media }: { media: CommunityMedia }) {
  const c = useColors();
  if (media.kind === "video") return <DetailVideo url={media.url} />;
  if (media.kind === "audio") return <DetailAudio url={media.url} />;
  return (
    <Image
      alt="Post attachment"
      source={{ uri: media.url }}
      contentFit="cover"
      transition={180}
      style={{ width: "100%", aspectRatio: 16 / 10, backgroundColor: c.stoneSoft }}
    />
  );
}

function DetailVideo({ url }: { url: string }) {
  const c = useColors();
  const player = useVideoPlayer({ uri: url, useCaching: true });
  return (
    <VideoView
      player={player}
      nativeControls
      allowsPictureInPicture
      contentFit="contain"
      surfaceType="textureView"
      style={{
        width: "100%",
        aspectRatio: 16 / 10,
        backgroundColor: c.fill,
      }}
    />
  );
}

function DetailAudio({ url }: { url: string }) {
  const c = useColors();
  const player = useAudioPlayer(url, { updateInterval: 200, downloadFirst: true });
  const status = useAudioPlayerStatus(player);
  const progress = status.duration ? Math.min(1, status.currentTime / status.duration) : 0;
  const format = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60)
      .toString()
      .padStart(2, "0")}`;
  return (
    <View
      style={{
        width: "100%",
        height: 244,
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
      <View style={{ position: "absolute", inset: 0, backgroundColor: "rgba(11,11,11,.18)" }} />
      <View
        style={{
          position: "absolute",
          left: spacing.lg,
          right: spacing.lg,
          bottom: spacing.xl,
          gap: spacing.md,
        }}
      >
        <Pressable
          accessibilityLabel={status.playing ? "Pause audio" : "Play audio"}
          onPress={() => (status.playing ? player.pause() : player.play())}
          style={({ pressed }) => ({
            width: 62,
            height: 62,
            alignSelf: "center",
            borderRadius: radius.full,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.white,
            borderWidth: 1,
            borderColor: c.line,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Icon icon={status.playing ? PauseIcon : PlayIcon} color={c.ink} size={25} />
        </Pressable>
        <View
          style={{
            height: 5,
            borderRadius: radius.full,
            overflow: "hidden",
            backgroundColor: "rgba(255,255,255,.32)",
          }}
        >
          <View
            style={{ width: `${progress * 100}%`, height: "100%", backgroundColor: c.signal }}
          />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={[type.caption, { color: c.onFill, fontVariant: ["tabular-nums"] }]}>
            {format(status.currentTime || 0)}
          </Text>
          <Text style={[type.caption, { color: c.onFill, fontVariant: ["tabular-nums"] }]}>
            {format(status.duration || 0)}
          </Text>
        </View>
      </View>
    </View>
  );
}
