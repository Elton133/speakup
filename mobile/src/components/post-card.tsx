import {
  Bookmark02Icon,
  Comment01Icon,
  FavouriteIcon,
  MoreHorizontalIcon,
  Share08Icon,
} from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import type { CommunityPost } from "@/api/community";
import {
  blockMember,
  hidePost,
  muteTopic,
  reportPost,
  toggleLike,
  toggleSaved,
} from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { ShareCardSurface, useShareCard } from "@/components/share-card";
import { radius, spacing, type, useColors, useTheme } from "@/theme";

export function PostCard({ post }: { post: CommunityPost }) {
  const c = useColors();
  const { cardRef, shareCard } = useShareCard(post);
  const { shadows } = useTheme();
  const [liked, setLiked] = useState(post.liked);
  const [saved, setSaved] = useState(Boolean(post.saved));
  const [hidden, setHidden] = useState(false);
  const queryClient = useQueryClient();

  if (hidden) return null;

  const sendReport = (reason: "spam" | "harassment" | "misinformation" | "other") =>
    reportPost(post.id, reason)
      .then(() => Alert.alert("Report received", "Our moderation team will review this post."))
      .catch((error) =>
        Alert.alert(
          "Could not report",
          error instanceof Error ? error.message : "Please try again.",
        ),
      );

  function openOptions() {
    if (post.ownedByMe) {
      Alert.alert("Your post", "Open the conversation to manage this thought.", [
        { text: "Open", onPress: openConversation },
        { text: "Cancel", style: "cancel" },
      ]);
      return;
    }
    Alert.alert("Post options", undefined, [
      {
        text: "Report post",
        onPress: () =>
          Alert.alert("Why are you reporting this?", undefined, [
            { text: "Spam", onPress: () => sendReport("spam") },
            { text: "Harassment", onPress: () => sendReport("harassment") },
            { text: "Misinformation", onPress: () => sendReport("misinformation") },
            { text: "Other", onPress: () => sendReport("other") },
            { text: "Cancel", style: "cancel" },
          ]),
      },
      {
        text: "Block this member",
        style: "destructive",
        onPress: () =>
          blockMember(post.authorId)
            .then(() => {
              setHidden(true);
              queryClient.invalidateQueries({ queryKey: ["community-feed"] });
              Alert.alert("Member blocked", "Their posts will no longer appear in your feed.");
            })
            .catch((error) =>
              Alert.alert(
                "Could not block",
                error instanceof Error ? error.message : "Please try again.",
              ),
            ),
      },
      {
        text: "Hide this post",
        onPress: () =>
          hidePost(post.id)
            .then(() => {
              setHidden(true);
              queryClient.invalidateQueries({ queryKey: ["community-feed"] });
            })
            .catch((error) =>
              Alert.alert(
                "Could not hide post",
                error instanceof Error ? error.message : "Please try again.",
              ),
            ),
      },
      {
        text: `Mute ${post.topic}`,
        onPress: () =>
          muteTopic(post.topic)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ["community-feed"] });
              Alert.alert("Topic muted", `${post.topic} will no longer appear in your feed.`);
            })
            .catch((error) =>
              Alert.alert(
                "Could not mute topic",
                error instanceof Error ? error.message : "Please try again.",
              ),
            ),
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  function openConversation() {
    router.push({ pathname: "/post/[id]", params: { id: post.id } });
  }

  function handleLike() {
    const next = !liked;
    Haptics.selectionAsync();
    setLiked(next);
    toggleLike(post.id, next).catch(() => setLiked(!next));
  }

  function handleSave() {
    const next = !saved;
    Haptics.selectionAsync();
    setSaved(next);
    toggleSaved(post.id, next).catch(() => setSaved(!next));
  }

  return (
    <View
      style={{
        position: "relative",
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: radius.lg,
        borderCurve: "continuous",
        backgroundColor: c.white,
        boxShadow: shadows.card,
      }}
    >
      <Pressable
        onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}
        style={({ pressed }) => ({
          borderRadius: radius.lg,
          borderCurve: "continuous",
          backgroundColor: "transparent",
          overflow: "hidden",
          opacity: pressed ? 0.88 : 1,
          transform: [{ scale: pressed ? 0.992 : 1 }],
          transitionProperty: "transform, opacity",
          transitionDuration: "120ms",
          transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
        })}
      >
        <FeedPost
          post={post}
          liked={liked}
          saved={saved}
          onLike={handleLike}
          onComment={openConversation}
          onShare={shareCard}
          onSave={handleSave}
          onMore={openOptions}
        />
      </Pressable>
      <ShareCardSurface cardRef={cardRef} post={post} />
    </View>
  );
}

type FeedPostProps = {
  post: CommunityPost;
  liked: boolean;
  saved: boolean;
  onLike: () => void;
  onComment: () => void;
  onShare: () => void;
  onSave: () => void;
  onMore: () => void;
};

function FeedPost({
  post,
  liked,
  saved,
  onLike,
  onComment,
  onShare,
  onSave,
  onMore,
}: FeedPostProps) {
  const c = useColors();
  return (
    <View style={{ padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[type.caption, { color: c.signal, fontWeight: "700", letterSpacing: 1 }]}>
          {post.topic.toUpperCase()}
        </Text>
        <FeedAction icon={MoreHorizontalIcon} label="More options" onPress={onMore} iconOnly />
      </View>
      {post.quote ? (
        <Text
          selectable
          numberOfLines={6}
          style={{ fontFamily: "Flexing", color: c.ink, fontSize: 32, lineHeight: 38 }}
        >
          {post.quote}
        </Text>
      ) : null}
      <Text
        selectable
        numberOfLines={post.quote ? 7 : 10}
        style={[type.body, { color: c.charcoal, fontSize: 17, lineHeight: 27 }]}
      >
        {post.body}
      </Text>
      <View style={{ height: 1, backgroundColor: c.line }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text selectable numberOfLines={1} style={{ color: c.ink, fontWeight: "600" }}>
            {post.anonymous ? "Anonymous" : post.author}
          </Text>
          <Text style={[type.caption, { color: c.grey }]}>SpeakUp community member</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 4 }}>
          <FeedAction
            icon={FavouriteIcon}
            label={String(post.likes + Number(liked) - Number(post.liked))}
            active={liked}
            onPress={onLike}
            iconOnly
          />
          <FeedAction
            icon={Comment01Icon}
            label={String(post.comments)}
            onPress={onComment}
            iconOnly
          />
          <FeedAction icon={Share08Icon} label="Share" onPress={onShare} iconOnly />
          <FeedAction icon={Bookmark02Icon} label="Save" active={saved} onPress={onSave} iconOnly />
        </View>
      </View>
    </View>
  );
}

function FeedAction({
  icon,
  label,
  active,
  iconOnly,
  onPress,
}: {
  icon: Parameters<typeof Icon>[0]["icon"];
  label: string;
  active?: boolean;
  iconOnly?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const color = active ? c.signal : c.charcoal;
  return (
    <Pressable
      accessibilityLabel={label}
      hitSlop={6}
      onPress={(event) => {
        event.stopPropagation();
        onPress();
      }}
      style={({ pressed }) => ({
        flex: iconOnly ? 0 : 1,
        minWidth: 40,
        minHeight: 40,
        paddingHorizontal: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        borderRadius: radius.full,
        backgroundColor: active ? "rgba(242,0,60,.09)" : "transparent",
        opacity: pressed ? 0.65 : 1,
        transform: [{ scale: pressed ? 0.94 : 1 }],
        transitionProperty: "transform, opacity, background-color",
        transitionDuration: "120ms",
        transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
      })}
    >
      <Icon icon={icon} size={18} color={color} />
      {!iconOnly ? (
        <Text style={{ color, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}
