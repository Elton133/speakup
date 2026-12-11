import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  AudioWaveformIcon,
  Bookmark02Icon,
  Comment01Icon,
  FavouriteIcon,
  MoreHorizontalIcon,
  Notification01Icon,
  PauseIcon,
  PlayIcon,
  Search01Icon,
  CircleArrowUp01Icon,
  SentIcon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import type { MockPerson } from "@/data/mock-social";
import type { ApiPost } from "@/api/types";
import { useToggleLike, useToggleSave, useVote } from "@/api/posts";
import { Avatar, authorHandle, authorName } from "@/components/avatar";
import { formatCount, relativeTime } from "@/lib/format";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PressableScale } from "@/components/pressable-scale";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { CSS_EASE_OUT, motionDuration, TOGGLE_POP } from "@/theme/motion";
import { isDarkColor, socialRadius, useSocial } from "@/theme/social";
import { goBack } from "@/lib/navigation";

export function MockAvatar({ person, size = 44 }: { person: MockPerson; size?: number }) {
  const s = useSocial();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: socialRadius.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: person.color,
        borderWidth: 1.2,
        borderColor: s.black,
      }}
    >
      <Text
        style={{
          color: isDarkColor(person.color) ? s.white : s.onAccent,
          fontSize: size * 0.3,
          fontWeight: "800",
        }}
      >
        {person.initials}
      </Text>
    </View>
  );
}

export function SocialHeader({ title, search = true }: { title?: string; search?: boolean }) {
  const s = useSocial();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        // With no title there is nothing on the left, so the actions carry the
        // row on their own rather than being pushed to the leading edge.
        justifyContent: title ? "space-between" : "flex-end",
        paddingHorizontal: 20,
        paddingTop: process.env.EXPO_OS === "android" ? insets.top + 8 : 8,
        paddingBottom: 16,
      }}
    >
      {title ? (
        <Text style={{ color: s.ink, fontSize: 29, lineHeight: 34, fontWeight: "800" }}>
          {title}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {search ? (
          <RoundIcon label="Search" icon={Search01Icon} onPress={() => router.push("/search")} />
        ) : null}
        <RoundIcon
          label="Messages"
          icon={Comment01Icon}
          badge
          onPress={() => router.push("/messages")}
        />
        <RoundIcon
          label="Notifications"
          icon={Notification01Icon}
          badge
          onPress={() => router.push("/notifications")}
        />
      </View>
    </View>
  );
}

export function PageHeader({
  title,
  eyebrow,
  action,
  onAction,
}: {
  title: string;
  /** Kept for call sites; the redesign shows the title alone. */
  eyebrow?: string;
  action?: string;
  onAction?: () => void;
}) {
  void eyebrow;
  const s = useSocial();
  // The status bar overlaps the app on Android (edge-to-edge) and on any screen
  // rendered without a native header, so the inset is added here rather than
  // relying on contentInsetAdjustmentBehavior, which is iOS-only.
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: insets.top + 8,
        paddingBottom: 16,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: s.surface,
      }}
    >
      <View style={{ width: 72 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={12}
          onPress={() => goBack()}
        >
          <Icon icon={ArrowLeft01Icon} size={28} color={s.ink} strokeWidth={1.5} />
        </Pressable>
      </View>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={{ flex: 1, textAlign: "center", color: s.ink, fontSize: 17, fontWeight: "500" }}
      >
        {title}
      </Text>
      <View style={{ width: 72, alignItems: "flex-end" }}>
        {action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action}
            onPress={onAction}
            style={({ pressed }) => ({
              minHeight: 34,
              paddingHorizontal: 14,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              backgroundColor: "#EC5800",
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "600" }}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function RoundIcon({
  icon,
  label,
  badge,
  onPress,
}: {
  icon: Parameters<typeof Icon>[0]["icon"];
  label: string;
  badge?: boolean;
  onPress: () => void;
}) {
  const s = useSocial();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderColor: s.line,
          backgroundColor: s.surface,
        }}
      >
        <Icon icon={icon} size={20} color={s.ink} strokeWidth={1.8} />
        {badge ? (
          <View
            style={{
              position: "absolute",
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: s.mintStrong,
              right: 7,
              top: 7,
              borderWidth: 1.5,
              borderColor: s.surface,
            }}
          />
        ) : null}
      </View>
    </PressableScale>
  );
}

export function PillButton({
  label,
  onPress,
  tone = "dark",
  compact = false,
}: {
  label: string;
  onPress?: () => void;
  /** dark = the primary orange; light = outlined; mint = a quiet grey fill. */
  tone?: "dark" | "light" | "mint";
  compact?: boolean;
}) {
  const s = useSocial();
  const backgroundColor = tone === "dark" ? "#EC5800" : tone === "mint" ? "#2E2E2B" : "transparent";
  const color = tone === "light" ? s.ink : "#FFFFFF";
  return (
    <PressableScale accessibilityLabel={label} onPress={onPress} accessibilityRole="button">
      <View
        style={{
          minHeight: compact ? 36 : 48,
          paddingHorizontal: compact ? 16 : 22,
          borderRadius: compact ? 12 : 16,
          borderCurve: "continuous",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor,
          borderWidth: tone === "light" ? 1.5 : 0,
          borderColor: "#5C5C58",
        }}
      >
        <Text style={{ color, fontSize: compact ? 14 : 16, fontWeight: "600" }}>{label}</Text>
      </View>
    </PressableScale>
  );
}

export function SectionTitle({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  const s = useSocial();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={{ color: s.ink, fontSize: 17, lineHeight: 22, fontWeight: "600" }}>{title}</Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action}
          onPress={onAction}
          hitSlop={10}
        >
          <Text style={{ color: s.ink, fontWeight: "500", fontSize: 14 }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function SocialPost({ post }: { post: ApiPost }) {
  const s = useSocial();
  const toggleLike = useToggleLike();
  const toggleSave = useToggleSave();
  const vote = useVote();
  const [reposted, setReposted] = useState(false);
  const [playing, setPlaying] = useState(false);

  const author = post.author;
  const liked = Boolean(post.viewer?.liked);
  const saved = Boolean(post.viewer?.saved);
  // Anonymous posts have no profile to open, so the name block is inert rather
  // than a button that goes nowhere.
  const openProfile = author
    ? () => router.push({ pathname: "/member/[id]", params: { id: author.id } })
    : undefined;

  const photo = post.media.find((m) => m.kind === "photo");
  const video = post.media.find((m) => m.kind === "video");
  const voice = post.media.find((m) => m.kind === "voice");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${authorName(author)}'s conversation`}
      onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}
      style={({ pressed }) => ({ backgroundColor: pressed ? s.soft : s.surface })}
    >
      <View
        style={{
          paddingHorizontal: 20,
          paddingVertical: 20,
          gap: 14,
          borderBottomWidth: 1,
          borderBottomColor: s.line,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable
            accessibilityRole={author ? "button" : "none"}
            accessibilityLabel={author ? `${author.displayName}'s profile` : "Anonymous author"}
            disabled={!author}
            onPress={(event) => {
              event.stopPropagation();
              openProfile?.();
            }}
          >
            <Avatar author={author} />
          </Pressable>
          <Pressable
            accessibilityRole={author ? "button" : "none"}
            accessibilityLabel={author ? `${author.displayName}'s profile` : "Anonymous author"}
            disabled={!author}
            onPress={(event) => {
              event.stopPropagation();
              openProfile?.();
            }}
            style={{ flex: 1, gap: 1 }}
          >
            <Text style={{ color: s.ink, fontWeight: "800", fontSize: 15 }}>
              {authorName(author)}
            </Text>
            <Text style={{ color: s.muted, fontSize: 12 }}>
              {authorHandle(author)} · {relativeTime(post.createdAt)}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Post options"
            onPress={(event) => {
              event.stopPropagation();
              router.push({ pathname: "/post-actions/[id]", params: { id: post.id } });
            }}
            hitSlop={12}
          >
            <Icon icon={MoreHorizontalIcon} size={20} color={s.muted} />
          </Pressable>
        </View>

        {post.topic ? (
          <View
            style={{
              alignSelf: "flex-start",
              paddingHorizontal: 11,
              paddingVertical: 6,
              borderRadius: socialRadius.pill,
              backgroundColor:
                post.kind === "prayer" ? s.lavender : post.kind === "testimony" ? s.peach : s.mint,
            }}
          >
            <Text style={{ color: s.onAccent, fontSize: 11, fontWeight: "800" }}>
              {post.topic.toUpperCase()}
            </Text>
          </View>
        ) : null}

        {post.body ? (
          <Text
            selectable
            // Prose in a flexible container: let it scale the whole way.
            maxFontSizeMultiplier={undefined}
            style={{ color: s.ink, fontSize: 18, lineHeight: 27, fontWeight: "500" }}
          >
            {post.body}
          </Text>
        ) : null}

        {photo ? (
          <Image
            alt={photo.alt || "Attached photo"}
            source={{ uri: photo.url }}
            contentFit="cover"
            transition={140}
            style={{
              width: "100%",
              // Honour the real shape when the server sent it; 4:3 is a safer
              // default than a square, which crops most phone photos badly.
              aspectRatio: photo.width && photo.height ? photo.width / photo.height : 4 / 3,
              borderRadius: socialRadius.lg,
              backgroundColor: s.soft,
            }}
          />
        ) : null}

        {video ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play video"
            onPress={(event) => {
              event.stopPropagation();
              router.push({ pathname: "/post/[id]", params: { id: post.id } });
            }}
            style={{
              width: "100%",
              aspectRatio: video.width && video.height ? video.width / video.height : 16 / 9,
              borderRadius: socialRadius.lg,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: s.black,
            }}
          >
            {video.posterUrl ? (
              <Image
                alt={video.alt || "Video thumbnail"}
                source={{ uri: video.posterUrl }}
                contentFit="cover"
                style={{ position: "absolute", width: "100%", height: "100%" }}
              />
            ) : null}
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "rgba(0,0,0,.55)",
              }}
            >
              <Icon icon={PlayIcon} size={24} color={s.white} filled />
            </View>
            {video.status === "processing" ? (
              <Text
                style={{
                  position: "absolute",
                  bottom: 12,
                  color: s.white,
                  fontSize: 11,
                  fontWeight: "800",
                }}
              >
                STILL PROCESSING
              </Text>
            ) : null}
          </Pressable>
        ) : null}

        {post.poll ? <PollBlock post={post} onVote={vote.mutate} /> : null}

        {voice ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? "Pause voice note" : "Play voice note"}
            onPress={(event) => {
              event.stopPropagation();
              setPlaying((value) => !value);
              Haptics.selectionAsync();
            }}
            style={{
              minHeight: 74,
              paddingHorizontal: 16,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              borderRadius: socialRadius.md,
              backgroundColor: s.black,
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: s.mint,
              }}
            >
              <Icon icon={playing ? PauseIcon : PlayIcon} size={16} color={s.onAccent} filled />
            </View>
            <View
              style={{ flex: 1, height: 30, flexDirection: "row", alignItems: "center", gap: 3 }}
            >
              {[12, 23, 17, 28, 14, 25, 20, 10, 24, 16, 27, 13].map((height, index) => (
                <View
                  key={index}
                  style={{
                    flex: 1,
                    height,
                    borderRadius: 3,
                    backgroundColor: index < (playing ? 7 : 3) ? s.mint : "rgba(255,255,255,.25)",
                  }}
                />
              ))}
            </View>
            <Text style={{ color: s.white, fontSize: 11, fontWeight: "800" }}>
              {formatDuration(voice.durationMs)}
            </Text>
          </Pressable>
        ) : null}

        {post.scripture ? (
          <View style={{ padding: 16, borderRadius: socialRadius.md, backgroundColor: s.black }}>
            <Text style={{ color: s.white, fontSize: 14, lineHeight: 21 }}>{post.scripture}</Text>
          </View>
        ) : null}

        <PressableScale
          onPress={() => router.push({ pathname: "/speak-up/[id]", params: { id: post.id } })}
        >
          <View
            style={{
              minHeight: 48,
              paddingHorizontal: 16,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              borderRadius: socialRadius.pill,
              backgroundColor: s.mint,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon icon={AudioWaveformIcon} size={16} color={s.onAccent} />
              <View>
                <Text style={{ color: s.onAccent, fontSize: 12, fontWeight: "900" }}>Speak Up</Text>
                <Text style={{ color: s.onAccent, opacity: 0.62, fontSize: 11 }}>
                  {post.counts.replies === 0
                    ? "Be the first to add your voice"
                    : post.counts.replies === 1
                      ? "1 person added their voice"
                      : `${formatCount(post.counts.replies)} people added their voice`}
                </Text>
              </View>
            </View>
            <Icon icon={ArrowRight01Icon} size={17} color={s.onAccent} />
          </View>
        </PressableScale>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: 2,
          }}
        >
          <PostAction
            icon={Comment01Icon}
            label={String(post.counts.replies)}
            onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}
          />
          <PostAction
            icon={SentIcon}
            label={String(post.counts.reposts + Number(reposted))}
            active={reposted}
            onPress={() => {
              setReposted((value) => !value);
              Haptics.selectionAsync();
            }}
          />
          <PostAction
            icon={FavouriteIcon}
            label={String(post.counts.likes)}
            active={liked}
            activeColor={s.like}
            fillOnActive
            onPress={() => {
              Haptics.selectionAsync();
              toggleLike.mutate({ post, on: !liked });
            }}
          />
          <PostAction
            icon={Bookmark02Icon}
            label={saved ? "Saved" : "Save"}
            hideLabel
            active={saved}
            fillOnActive
            onPress={() => {
              Haptics.selectionAsync();
              toggleSave.mutate({ post, on: !saved });
            }}
          />
          <PostAction
            icon={CircleArrowUp01Icon}
            label="Share"
            hideLabel
            onPress={() => Share.share({ message: `${post.body}\n\nShared from SpeakUp` })}
          />
        </View>
      </View>
    </Pressable>
  );
}

/** `142000` -> `"2:22"`. Voice notes are short, so minutes is the largest unit. */
function formatDuration(ms: number | null) {
  if (!ms) return "0:00";
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * A poll, before and after voting.
 *
 * Tallies stay hidden until the viewer has voted or the poll has closed —
 * showing the running count first turns the question into a popularity check
 * and visibly skews which option people pick.
 */
function PollBlock({
  post,
  onVote,
}: {
  post: ApiPost;
  onVote: (input: { postId: string; optionId: string }) => void;
}) {
  const s = useSocial();
  const poll = post.poll!;
  const votedId = post.viewer?.votedOptionId ?? null;
  // Read the clock once per mount, not on every render (render must be pure).
  const [now] = useState(Date.now);
  const closed = Boolean(poll.endsAt && new Date(poll.endsAt).getTime() < now);
  const total = poll.options.reduce((sum, option) => sum + option.votes, 0);
  const revealed = Boolean(votedId) || closed;

  return (
    <View style={{ gap: 8 }}>
      {poll.options.map((option) => {
        const selected = votedId === option.id;
        const share = total > 0 ? Math.round((option.votes / total) * 100) : 0;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: revealed }}
            accessibilityLabel={
              revealed ? `${option.text}, ${share} percent` : `Vote: ${option.text}`
            }
            disabled={revealed}
            onPress={(event) => {
              event.stopPropagation();
              Haptics.selectionAsync();
              onVote({ postId: post.id, optionId: option.id });
            }}
            style={{
              minHeight: 50,
              paddingHorizontal: 15,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              borderRadius: socialRadius.md,
              overflow: "hidden",
              backgroundColor: selected ? s.mint : s.soft,
              borderWidth: selected ? 1 : 0,
              borderColor: s.black,
            }}
          >
            {/* The result bar sits behind the label rather than replacing the
                row, so the option text stays readable at every share. */}
            {revealed ? (
              <View
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${share}%`,
                  backgroundColor: selected ? s.meterOnAccent : s.meter,
                }}
              />
            ) : null}
            {/* The row's ground changes with selection, so its text has to
                change with it. `onAccent` is for the mint fill only — on
                `soft` it is near-black on near-black in dark mode. */}
            <Text style={{ color: selected ? s.onAccent : s.ink, fontSize: 13, fontWeight: "800" }}>
              {option.text}
            </Text>
            <Text
              style={{
                color: selected ? s.onAccentMuted : s.muted,
                fontSize: 12,
                fontWeight: "900",
              }}
            >
              {revealed ? `${share}%` : "Vote"}
            </Text>
          </Pressable>
        );
      })}
      <Text style={{ color: s.muted, fontSize: 11 }}>
        {total === 1 ? "1 vote" : `${formatCount(total)} votes`}
        {closed ? " · closed" : poll.endsAt ? ` · ends ${relativeTime(poll.endsAt)}` : ""}
      </Text>
    </View>
  );
}

function PostAction({
  icon,
  label,
  active,
  activeColor,
  fillOnActive,
  hideLabel,
  onPress,
}: {
  icon: Parameters<typeof Icon>[0]["icon"];
  label: string;
  active?: boolean;
  /** Overrides the active tint. The heart uses the palette's `like` red. */
  activeColor?: string;
  /**
   * Solid-fills the glyph while active. Opt-in per action rather than implied
   * by `active`: a heart and a bookmark read as "held" when filled, but the
   * repost arrows collapse into an unreadable blob.
   */
  fillOnActive?: boolean;
  hideLabel?: boolean;
  onPress?: () => void;
}) {
  const s = useSocial();
  const reduced = useReducedMotion();
  // The pop belongs to the act of tapping, not to being in the active state.
  // Without this gate an already-liked post plays the animation every time its
  // row mounts — which, in a scrolling list, is every time it re-enters view.
  const [tapped, setTapped] = useState(false);
  const popping = tapped && active && fillOnActive;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={(event) => {
        event.stopPropagation();
        setTapped(true);
        onPress?.();
      }}
      hitSlop={8}
      style={({ pressed }) => ({
        minWidth: 42,
        minHeight: 42,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        opacity: pressed ? 0.55 : 1,
      })}
    >
      <Animated.View
        style={
          popping
            ? {
                animationName: TOGGLE_POP,
                // CSS animations run regardless of Reduce Motion, so the
                // setting is honoured by collapsing the duration here.
                animationDuration: reduced ? 1 : motionDuration.pop,
                animationTimingFunction: CSS_EASE_OUT,
              }
            : undefined
        }
      >
        <Icon
          icon={icon}
          size={18}
          color={active ? (activeColor ?? s.ink) : s.muted}
          // A filled glyph already carries the weight; thickening its outline on
          // top of the fill only bloats the shape.
          strokeWidth={active && !fillOnActive ? 2.2 : 1.7}
          filled={active && fillOnActive}
        />
      </Animated.View>
      {!hideLabel ? (
        <Text
          style={{
            color: active ? (activeColor ?? s.ink) : s.muted,
            fontSize: 12,
            fontWeight: "700",
          }}
        >
          {label === "0" ? "" : label}
        </Text>
      ) : null}
    </Pressable>
  );
}
