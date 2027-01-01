import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowUp01Icon,
  Bookmark02Icon,
  Comment01Icon,
  GoBackward15SecIcon,
  GoForward15SecIcon,
  MoreHorizontalIcon,
  PauseIcon,
  PlayIcon,
  SentIcon,
} from "@hugeicons/core-free-icons";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import * as Haptics from "expo-haptics";
import { Link, router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  FadeIn,
  FadeInUp,
  FadeOut,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { AppText as Text } from "@/components/app-text";
import { CommentsSheet } from "@/components/comments-sheet";
import { GlassSurface } from "@/components/glass-surface";
import { PostActionsSheet, ShareSheet } from "@/components/home-sheets";
import { trackPost, useTrackPostScreen } from "@/api/events";
import { Icon } from "@/components/icon";
import { LikeHeart } from "@/components/like-heart";
import { LiveDot } from "@/components/live-dot";
import { PressableScale } from "@/components/pressable-scale";
import { useToast } from "@/components/toast";
import { ReactionBar, ReactionChip } from "@/components/reaction-bar";
import {
  MediaPager,
  Pager,
  PinGrid,
  SERIF,
  Waveform,
  formatDuration,
  hasShowcase,
  lyricColorFor,
  premiereCountdown,
  slidesOf,
  trackOf,
  useCountdownClock,
  visualMedia,
} from "@/components/pin-grid";
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { ErrorState, SkeletonList } from "@/components/screen-state";
import {
  flattenPages,
  useExplore,
  usePost,
  useReplies,
  useToggleLike,
  useToggleSave,
} from "@/api/posts";
import type { ApiMedia, ApiPost } from "@/api/types";
import { MediaViewer } from "@/components/media-viewer";
import { VoiceBubble } from "@/components/chat-media";
import { useHiddenPosts } from "@/api/feedback";
import { formatCount, relativeTime } from "@/lib/format";
import { pin } from "@/theme/pin";
import { PollView } from "@/components/poll-view";
import { CardBackdrop } from "@/components/card-backdrop";
import { cardFor } from "@/theme/cards";

import { goBack } from "@/lib/navigation";

const ORANGE = "#EC5800";
const KIND_LABEL: Record<ApiPost["kind"], string> = {
  thought: "Thought",
  question: "Question",
  // Retired kinds; posts made before forooms still carry them.
  prayer: "Thought",
  testimony: "Thought",
  poll: "Poll",
  voice: "Voice note",
};

/* --------------------------------------------------------------- parts ---- */

/**
 * "Save" until it's saved, then a filled bookmark. Saving gives the button a
 * small spring pop and drops the bookmark in; unsaving just swaps back.
 */
function SaveButton({ saved, reduced, onPress }: { saved: boolean; reduced: boolean; onPress: () => void }) {
  const scale = useSharedValue(1);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={saved ? "Remove from saved" : "Save"}
      accessibilityState={{ selected: saved }}
      onPress={() => {
        if (!saved) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          if (!reduced) {
            scale.set(
              withSequence(
                withTiming(0.95, { duration: 90 }),
                withSpring(1, { damping: 26, stiffness: 320, mass: 0.6 }),
              ),
            );
          }
        } else {
          Haptics.selectionAsync();
        }
        onPress();
      }}
    >
      <Animated.View
        style={[styles.pill, saved && styles.savedPill, { backgroundColor: saved ? "#121212" : ORANGE }, pop]}
      >
        {saved ? (
          <Animated.View key="saved" entering={reduced ? undefined : ZoomIn.springify().damping(26)}>
            <Icon icon={Bookmark02Icon} size={24} color={ORANGE} strokeWidth={1.8} filled />
          </Animated.View>
        ) : (
          <Text style={styles.pillLabel}>Save</Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

/** Edge to edge, rounded at the bottom like the reference. */
function HeroSlide({
  post,
  text,
  width,
  height,
  first,
}: {
  post: ApiPost;
  text: string;
  width: number;
  height?: number;
  first: boolean;
}) {
  const color = cardFor(post);
  return (
    <View
      style={[
        styles.tile,
        { width, backgroundColor: color.bg, overflow: "hidden" },
        height ? { height, borderRadius: 0 } : null,
      ]}
    >
      <CardBackdrop card={color} />
      <Text style={[styles.tileKind, { color: color.fg }]}>
        {first ? KIND_LABEL[post.kind] : " "}
      </Text>
      <Text style={[styles.tileBody, { color: color.fg }]}>{text}</Text>
      {post.scripture && first ? (
        <Text style={[styles.tileVerse, { color: color.fg }]}>{post.scripture}</Text>
      ) : (
        <View />
      )}
    </View>
  );
}

/* ------------------------------------------------------------ showcase ---- */

const SIM_TICK = 250;

/**
 * The full player for a track. Plays the real file through expo-audio when the
 * post carries a playable URL; with no URL (or one that never loads) it runs a
 * simulated clock so the player still behaves, labelled as a preview.
 */
function TrackPlayer({ post, width }: { post: ApiPost; width: number }) {
  const track = trackOf(post)!;
  const reduced = useReducedMotion();
  const player = useAudioPlayer(track.url ? { uri: track.url } : null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const [simulated, setSimulated] = useState(!track.url);
  const [simPlaying, setSimPlaying] = useState(false);
  const [simMs, setSimMs] = useState(0);
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const durationMs = simulated
    ? (track.durationMs ?? 180_000)
    : status.duration > 0
      ? status.duration * 1000
      : (track.durationMs ?? 0);
  const positionMs = simulated ? simMs : status.currentTime * 1000;
  const playing = simulated ? simPlaying : status.playing;
  const progress = durationMs ? Math.min(1, positionMs / durationMs) : 0;

  // The simulated clock.
  useEffect(() => {
    if (!simulated || !simPlaying) return;
    const timer = setInterval(() => {
      setSimMs((ms) => {
        const next = ms + SIM_TICK;
        if (next >= durationMs) {
          setSimPlaying(false);
          return 0;
        }
        return next;
      });
    }, SIM_TICK);
    return () => clearInterval(timer);
  }, [simulated, simPlaying, durationMs]);

  // A real file that never loads (offline, bad URL) falls back to the preview.
  useEffect(() => {
    if (status.isLoaded && loadTimer.current) {
      clearTimeout(loadTimer.current);
      loadTimer.current = null;
    }
  }, [status.isLoaded]);
  useEffect(() => () => void (loadTimer.current && clearTimeout(loadTimer.current)), []);

  const scale = useSharedValue(1);
  useEffect(() => {
    scale.set(reduced ? 1 : withSpring(playing ? 1 : 0.92, { damping: 26, stiffness: 160 }));
  }, [playing, reduced, scale]);
  const artStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  function toggle() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    if (simulated) {
      setSimPlaying((v) => !v);
      return;
    }
    if (status.playing) {
      player.pause();
      return;
    }
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.5)) {
      player.seekTo(0).catch(() => undefined);
    }
    player.play();
    if (!status.isLoaded && !loadTimer.current) {
      loadTimer.current = setTimeout(() => {
        loadTimer.current = null;
        player.pause();
        setSimulated(true);
        setSimPlaying(true);
      }, 5000);
    }
  }

  function seekBy(deltaMs: number) {
    const target = Math.max(0, Math.min(durationMs, positionMs + deltaMs));
    Haptics.selectionAsync().catch(() => undefined);
    if (simulated) setSimMs(target);
    else player.seekTo(target / 1000).catch(() => undefined);
  }

  function seekTo(fraction: number) {
    const target = Math.max(0, Math.min(1, fraction)) * durationMs;
    if (simulated) setSimMs(target);
    else player.seekTo(target / 1000).catch(() => undefined);
  }

  const art = Math.min(width - 72, 340);
  const waveWidth = width - 48;
  const bg = lyricColorFor(post.id);

  return (
    <View style={[styles.player, { width, paddingTop: 76, backgroundColor: bg }]}>
      {track.artworkUrl ? (
        <Image
          source={{ uri: track.artworkUrl }}
          alt=""
          blurRadius={40}
          contentFit="cover"
          style={[StyleSheet.absoluteFill, { opacity: 0.5 }]}
        />
      ) : null}
      <View style={styles.playerShade} pointerEvents="none" />
      <Animated.View style={[styles.artwork, { width: art, height: art }, artStyle]}>
        {track.artworkUrl ? (
          <Image
            source={{ uri: track.artworkUrl }}
            alt={`Artwork for ${track.title ?? "this track"}`}
            contentFit="cover"
            transition={200}
            style={{ width: art, height: art }}
          />
        ) : (
          <View style={{ width: art, height: art, backgroundColor: bg }} />
        )}
      </Animated.View>

      <View style={styles.playerText}>
        <Text accessibilityRole="header" numberOfLines={2} style={styles.playerTitle}>
          {track.title || "Untitled"}
        </Text>
        <Text numberOfLines={1} style={styles.playerArtist}>
          {track.artist || post.author?.displayName || ""}
          {simulated ? "  ·  Preview" : ""}
        </Text>
      </View>

      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position"
        accessibilityValue={{ text: `${formatDuration(positionMs)} of ${formatDuration(durationMs)}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => seekBy(e.nativeEvent.actionName === "increment" ? 15_000 : -15_000)}
        onPress={(e) => seekTo(e.nativeEvent.locationX / waveWidth)}
        style={{ width: waveWidth, marginTop: 22 }}
      >
        {/* Not touchable itself, so a tap's x is measured on the bar row. */}
        <View pointerEvents="none">
          <Waveform
            seed={post.id}
            bars={40}
            height={44}
            barWidth={3.5}
            animated={playing}
            progress={progress}
            color="rgba(255,255,255,0.35)"
          />
        </View>
      </Pressable>
      <View style={[styles.times, { width: waveWidth }]}>
        <Text style={styles.time}>{formatDuration(positionMs)}</Text>
        <Text style={styles.time}>{formatDuration(durationMs)}</Text>
      </View>

      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back 15 seconds"
          hitSlop={10}
          onPress={() => seekBy(-15_000)}
        >
          <Icon icon={GoBackward15SecIcon} size={30} color={pin.text} strokeWidth={1.6} />
        </Pressable>
        <PressableScale
          accessibilityLabel={playing ? "Pause" : "Play"}
          onPress={toggle}
          style={styles.bigPlay}
        >
          <Icon icon={playing ? PauseIcon : PlayIcon} size={30} color="#FFFFFF" filled strokeWidth={2} />
        </PressableScale>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Forward 15 seconds"
          hitSlop={10}
          onPress={() => seekBy(15_000)}
        >
          <Icon icon={GoForward15SecIcon} size={30} color={pin.text} strokeWidth={1.6} />
        </Pressable>
      </View>
    </View>
  );
}

/** Mounted only once someone presses play, so a poster costs no player. */
function PremiereVideo({ url, width, height }: { url: string; width: number; height: number }) {
  const player = useVideoPlayer(url, (p) => {
    p.play();
  });
  return (
    <VideoView
      player={player}
      nativeControls
      contentFit="cover"
      accessibilityLabel="Film"
      style={{ width, height }}
    />
  );
}

/** Poster with a live countdown; once it premieres, plays in place. */
function PremiereHero({ post, width }: { post: ApiPost; width: number }) {
  const toast = useToast();
  const video = post.media.find((m) => m.kind === "video")!;
  const height = Math.max(420, Math.min(width * 1.35, width * ((video.height ?? 4) / (video.width ?? 3))));
  const now = useCountdownClock(post.premiereAt, 1000);
  const countdown = premiereCountdown(post.premiereAt, now);
  const [playing, setPlaying] = useState(false);
  const [reminded, setReminded] = useState(false);

  if (playing && video.url) {
    return (
      <View style={[styles.premiere, { width, height }]}>
        <PremiereVideo url={video.url} width={width} height={height} />
      </View>
    );
  }

  return (
    <View style={[styles.premiere, { width, height }]}>
      {video.posterUrl ? (
        <Image
          source={{ uri: video.posterUrl }}
          alt=""
          contentFit="cover"
          transition={200}
          style={{ width, height }}
        />
      ) : null}
      <View style={styles.premiereShade} pointerEvents="none" />
      <View style={[styles.premiereBody, { paddingTop: 76 }]}>
        <View style={[styles.premiereChip, !countdown && { backgroundColor: "rgba(0,0,0,0.5)" }]}>
          {countdown ? <LiveDot size={6} color="#FFFFFF" /> : null}
          <Text style={styles.premiereChipText}>{countdown ? "Premiere" : "Now showing"}</Text>
        </View>
        <View style={{ flex: 1 }} />
        {countdown ? (
          <>
            <Text accessibilityLiveRegion="polite" style={styles.countdown}>
              {countdown}
            </Text>
            <PressableScale
              accessibilityLabel={reminded ? "Reminder set" : "Remind me"}
              accessibilityState={{ selected: reminded }}
              onPress={() => {
                const on = !reminded;
                setReminded(on);
                Haptics.selectionAsync().catch(() => undefined);
                toast({
                  title: on ? "We'll remind you" : "Reminder removed",
                  detail: on ? "You'll get a nudge when it starts." : undefined,
                });
              }}
              style={[styles.remind, reminded && { backgroundColor: pin.fill }]}
            >
              <Text style={styles.remindText}>{reminded ? "Reminder set" : "Remind me"}</Text>
            </PressableScale>
          </>
        ) : (
          <PressableScale
            accessibilityLabel="Play film"
            onPress={() => {
              if (!video.url) {
                toast({ title: "Not ready to stream yet", detail: "Check back in a little while." });
                return;
              }
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
              setPlaying(true);
            }}
            style={styles.watch}
          >
            <Icon icon={PlayIcon} size={22} color="#FFFFFF" filled strokeWidth={2} />
            <Text style={styles.remindText}>
              Watch{video.durationMs ? ` · ${formatDuration(video.durationMs)}` : ""}
            </Text>
          </PressableScale>
        )}
      </View>
    </View>
  );
}

/** A poem, line by line, in serif on a deep colour. */
function LyricHero({ post, width }: { post: ApiPost; width: number }) {
  const reduced = useReducedMotion();
  const [title, ...rest] = post.body.trim().split("\n");
  const lines = rest.join("\n").trim().split("\n");
  return (
    <View
      style={[
        styles.lyric,
        { width, backgroundColor: lyricColorFor(post.id), paddingTop: 84 },
      ]}
    >
      <Text accessibilityRole="header" style={styles.lyricTitle}>
        {title}
      </Text>
      <View style={{ gap: 2 }}>
        {lines.map((line, i) => (
          <Animated.View
            key={i}
            entering={reduced ? undefined : FadeIn.duration(500).delay(160 + i * 90)}
          >
            <Text style={[styles.lyricLine, !line.trim() && { height: 14 }]}>{line}</Text>
          </Animated.View>
        ))}
      </View>
      {post.author ? <Text style={styles.lyricBy}>— {post.author.displayName}</Text> : null}
    </View>
  );
}

/** Edge to edge, rounded at the bottom like the reference. */
/**
 * The post's photos and videos; a tap opens them full screen, a double tap
 * likes the post. The single tap waits a moment so the two can be told apart.
 */
function HeroMedia({ media, width, onDoubleTap }: { media: ApiMedia[]; width: number; onDoubleTap?: () => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const lastTap = useRef<{ at: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  useEffect(() => () => {
    if (lastTap.current) clearTimeout(lastTap.current.timer);
  }, []);
  function tap(index: number) {
    const prev = lastTap.current;
    if (prev && Date.now() - prev.at < 320) {
      clearTimeout(prev.timer);
      lastTap.current = null;
      onDoubleTap?.();
      return;
    }
    lastTap.current = { at: Date.now(), timer: setTimeout(() => setOpen(index), onDoubleTap ? 280 : 0) };
  }
  return (
    <>
      <MediaPager media={media} width={width} radius={28} onOpen={tap} />
      <MediaViewer
        items={media.map((m) => ({ kind: m.kind === "video" ? "video" : "photo", url: m.url, posterUrl: m.posterUrl, alt: m.alt }))}
        index={open}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

/** Double tap anywhere on a post's hero likes it (photos handle their own taps). */
function Hero({ post, width, onDoubleTap }: { post: ApiPost; width: number; onDoubleTap?: () => void }) {
  const media = visualMedia(post);
  if (!hasShowcase(post) && media.length) return <HeroMedia media={media} width={width} onDoubleTap={onDoubleTap} />;
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(320)
    .runOnJS(true)
    .onEnd((_e, success) => {
      if (success) onDoubleTap?.();
    });
  return (
    <GestureDetector gesture={doubleTap}>
      <View collapsable={false}>
        <HeroBody post={post} width={width} />
      </View>
    </GestureDetector>
  );
}

function HeroBody({ post, width }: { post: ApiPost; width: number }) {
  if (hasShowcase(post)) {
    if (post.format === "track") return <TrackPlayer post={post} width={width} />;
    if (post.format === "premiere") return <PremiereHero post={post} width={width} />;
    if (post.format === "lyric") return <LyricHero post={post} width={width} />;
  }
  const slides = slidesOf(post);
  if (slides.length === 1) return <HeroSlide post={post} text={post.body} width={width} first />;
  // A series of cards swipes here too, at full width.
  const height = Math.max(420, width * 1.05);
  return (
    <Pager width={width} height={height} count={slides.length} radius={28}>
      {slides.map((text, i) => (
        <HeroSlide key={i} post={post} text={text} width={width} height={height} first={i === 0} />
      ))}
    </Pager>
  );
}

function GlassButton({
  icon,
  label,
  onPress,
}: {
  icon: typeof ArrowLeft01Icon;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <GlassSurface style={styles.glass}>
        <View style={styles.glassInner}>
          <Icon icon={icon} size={24} color={pin.text} strokeWidth={2} />
        </View>
      </GlassSurface>
    </Pressable>
  );
}

/* -------------------------------------------------------------- screen ---- */

export default function PostScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const reduced = useReducedMotion();

  const post = usePost(id);
  const replies = useReplies(id);
  useTrackPostScreen(id);
  const explore = useExplore();
  const like = useToggleLike();
  const save = useToggleSave();

  const [expanded, setExpanded] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [reacting, setReacting] = useState(false);
  // The big heart that pops over the post after a double tap.
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(0), 750);
    return () => clearTimeout(t);
  }, [burst]);

  const hidden = useHiddenPosts();
  const p = post.data;
  const topic = p?.topic ?? null;
  const more = useMemo(() => {
    const all = flattenPages(explore.data).filter((x) => x.id !== id && !hidden.has(x.id));
    // Same topic first, then everything else.
    return topic
      ? [...all.filter((x) => x.topic === topic), ...all.filter((x) => x.topic !== topic)]
      : all;
  }, [explore.data, id, topic, hidden]);

  if (post.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <PinHeader />
        <SkeletonList rows={3} />
      </View>
    );
  }
  if (post.error || !p) {
    return (
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <PinHeader />
        <ErrorState error={post.error} onRetry={post.refetch} title="That post is gone." />
      </View>
    );
  }

  const liked = Boolean(p.viewer?.liked);
  const saved = Boolean(p.viewer?.saved);
  const firstReply = flattenPages(replies.data)[0];
  const showcase = hasShowcase(p);
  const voiceNote = p.media.find((m) => m.kind === "voice");
  const hasMedia = visualMedia(p).length > 0 || (showcase && p.format !== "lyric");
  // A photo post's text is its title; a text post's title is its topic or kind.
  const title =
    showcase && p.format === "lyric"
      ? `A poem by ${p.author?.displayName ?? "someone"}`
      : hasMedia
        ? slidesOf(p)[0]
        : (p.topic ?? KIND_LABEL[p.kind]);

  const header = (
    <View>
      <View style={{ paddingTop: insets.top }}>
        {/* Where the feed card's zoom lands (iOS 18+). */}
        <Link.AppleZoomTarget>
          <View collapsable={false}>
            <Hero
              post={p}
              width={width}
              onDoubleTap={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
                setBurst(Date.now());
                // Double tap only ever likes; the heart button unlikes.
                if (!liked && p.viewer) like.mutate({ post: p, on: true });
              }}
            />
          </View>
        </Link.AppleZoomTarget>
        {burst ? (
          <Animated.View
            key={burst}
            pointerEvents="none"
            entering={reduced ? FadeIn.duration(120) : ZoomIn.springify().damping(12)}
            exiting={FadeOut.duration(220)}
            style={styles.burst}
          >
            <LikeHeart liked size={110} />
          </Animated.View>
        ) : null}
        <View style={[styles.overlay, { top: insets.top + 12 }]}>
          <GlassButton icon={ArrowLeft01Icon} label="Go back" onPress={() => goBack()} />
          <GlassButton
            icon={MoreHorizontalIcon}
            label="More options"
            onPress={() => {
              setActionsFor(p.id);
              setActionsOpen(true);
            }}
          />
        </View>
      </View>

      <Animated.View entering={reduced ? undefined : FadeInUp.duration(420).delay(140)}>
        {/* Action row; reactions open from the "+" chip or a long-press on the heart. */}
        <ReactionBar post={p} open={reacting} onOpenChange={setReacting}>
          <View style={styles.actions}>
            <View style={styles.likeGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={liked ? "Unlike" : "Like"}
                accessibilityHint={p.viewer ? "Long-press for more reactions" : undefined}
                onPress={() => like.mutate({ post: p, on: !liked })}
                onLongPress={
                  p.viewer
                    ? () => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                          () => undefined,
                        );
                        setReacting(true);
                      }
                    : undefined
                }
                delayLongPress={320}
                style={styles.action}
              >
                <LikeHeart liked={liked} size={26} />
                {p.counts.likes ? (
                  <Text style={styles.actionCount}>{formatCount(p.counts.likes)}</Text>
                ) : null}
              </Pressable>
              {p.viewer ? <ReactionChip post={p} onPress={() => setReacting(true)} /> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Comments"
              onPress={() => setCommenting(true)}
              style={styles.action}
            >
              <Icon icon={Comment01Icon} size={26} color={pin.text} strokeWidth={1.7} />
              {p.counts.replies ? (
                <Text style={styles.actionCount}>{formatCount(p.counts.replies)}</Text>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Share"
              onPress={() => setSharing(true)}
              style={styles.action}
            >
              <Icon icon={SentIcon} size={26} color={pin.text} strokeWidth={1.7} />
            </Pressable>

            <View style={{ flex: 1 }} />
            <Pressable
              accessibilityRole="button"
              onPress={() => setCommenting(true)}
              style={[styles.pill, { backgroundColor: pin.fill }]}
            >
              <Text style={styles.pillLabel}>Reply</Text>
            </Pressable>
            <SaveButton
              saved={saved}
              reduced={reduced}
              onPress={() => save.mutate({ post: p, on: !saved })}
            />
          </View>
        </ReactionBar>

        {/* Author, title, comment preview */}
        <View style={styles.body}>
          <Pressable
            accessibilityRole="button"
            disabled={!p.author}
            onPress={() => {
              if (!p.author) return;
              trackPost("profile_tap", p);
              router.push({ pathname: "/member/[id]", params: { id: p.author.id } });
            }}
            style={styles.author}
          >
            <PinAvatar
              name={p.author?.displayName ?? "?"}
              color={p.author?.avatarColor ?? pin.fill}
              url={p.author?.avatarUrl}
              size={28}
            />
            <Text style={styles.authorName}>{p.author?.displayName ?? "Shared anonymously"}</Text>
          </Pressable>

          <View style={styles.titleRow}>
            <Text numberOfLines={expanded ? undefined : 1} style={styles.title}>
              {title}
            </Text>
            {hasMedia || p.scripture || p.topic ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={expanded ? "Show less" : "Show more"}
                onPress={() => setExpanded((v) => !v)}
                style={styles.expand}
              >
                <Icon
                  icon={expanded ? ArrowUp01Icon : ArrowDown01Icon}
                  size={20}
                  color={pin.text}
                  strokeWidth={2}
                />
              </Pressable>
            ) : null}
          </View>
          {expanded ? (
            <Text style={styles.muted}>
              {[p.scripture, p.topic, relativeTime(p.createdAt), p.editedAt ? "edited" : null].filter(Boolean).join(" · ")}
            </Text>
          ) : null}

          {p.poll ? <PollView post={p} /> : null}
          {voiceNote ? (
            <View style={styles.voiceNote}>
              <VoiceBubble media={{ kind: "voice", url: voiceNote.url, width: null, height: null, durationMs: voiceNote.durationMs }} mine={false} />
            </View>
          ) : null}

          <Pressable accessibilityRole="button" onPress={() => setCommenting(true)}>
            {firstReply ? (
              <Text numberOfLines={2} style={styles.preview}>
                &ldquo;{firstReply.body}&rdquo;{"  "}
                <Text style={styles.previewLink}>View all comments</Text>
              </Text>
            ) : p.commentsOff ? (
              <Text style={styles.muted}>Comments are off</Text>
            ) : (
              <Text style={styles.previewLink}>Add the first comment</Text>
            )}
          </Pressable>
        </View>
      </Animated.View>

      {more.length ? (
        <Text accessibilityRole="header" style={styles.moreTitle}>
          More to explore
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinGrid
        posts={more}
        header={header}
        bottomInset={insets.bottom + 24}
        onMore={(x) => {
          setActionsFor(x.id);
          setActionsOpen(true);
        }}
      />

      <CommentsSheet
        post={p}
        visible={commenting}
        onClose={() => setCommenting(false)}
        onShare={() => {
          setCommenting(false);
          setTimeout(() => setSharing(true), 260);
        }}
      />
      <ShareSheet post={p} visible={sharing} onClose={() => setSharing(false)} />
      <PostActionsSheet
        post={[p, ...more].find((x) => x.id === actionsFor) ?? null}
        variant={actionsFor === p.id ? "detail" : "feed"}
        visible={actionsOpen}
        onClose={() => setActionsOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  voiceNote: { alignSelf: "flex-start", minWidth: 240, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 22, borderCurve: "continuous", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  tile: {
    minHeight: 420,
    padding: 28,
    paddingTop: 84,
    gap: 16,
    justifyContent: "space-between",
    borderRadius: 28,
    borderCurve: "continuous",
  },
  tileKind: { fontSize: 13, fontWeight: "600", opacity: 0.8 },
  tileVerse: { fontFamily: SERIF, fontStyle: "italic", fontSize: 16, opacity: 0.9 },
  tileBody: { fontSize: 28, lineHeight: 33, fontWeight: "700", letterSpacing: -0.6 },
  burst: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  overlay: {
    position: "absolute",
    left: 8,
    right: 8,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  glass: { width: 48, height: 48, borderRadius: 16 },
  glassInner: { flex: 1, alignItems: "center", justifyContent: "center" },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  action: { flexDirection: "row", alignItems: "center", gap: 6 },
  likeGroup: { flexDirection: "row", alignItems: "center", gap: 8 },
  actionCount: { color: pin.text, fontSize: 15, fontWeight: "500" },
  pill: {
    height: 48,
    minWidth: 78,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -10,
  },
  pillLabel: { color: "#FFFFFF", fontSize: 17, fontWeight: "500" },
  savedPill: { minWidth: 56, paddingHorizontal: 16 },
  body: { paddingHorizontal: 16, gap: 10 },
  author: { flexDirection: "row", alignItems: "center", gap: 8 },
  authorName: { color: pin.text, fontSize: 15 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, color: pin.text, fontSize: 19, fontWeight: "500", letterSpacing: -0.2 },
  expand: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  preview: { color: pin.muted, fontSize: 15, lineHeight: 21 },
  previewLink: { color: pin.text, fontSize: 15, fontWeight: "600" },
  muted: { color: pin.muted, fontSize: 13 },
  moreTitle: {
    color: pin.text,
    fontSize: 20,
    fontWeight: "600",
    paddingHorizontal: 12,
    paddingTop: 32,
    paddingBottom: 14,
  },
  pollOption: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    borderRadius: 14,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
    overflow: "hidden",
  },
  player: {
    alignItems: "center",
    paddingBottom: 28,
    borderRadius: 28,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  playerShade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  artwork: {
    borderRadius: 22,
    borderCurve: "continuous",
    overflow: "hidden",
    boxShadow: "0 18px 40px rgba(0,0,0,0.5)",
  },
  playerText: { alignItems: "center", gap: 4, marginTop: 22, paddingHorizontal: 24 },
  playerTitle: { color: pin.text, fontSize: 24, fontWeight: "600", textAlign: "center", letterSpacing: -0.4 },
  playerArtist: { color: "rgba(255,255,255,0.75)", fontSize: 15 },
  times: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  time: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontVariant: ["tabular-nums"] },
  controls: { flexDirection: "row", alignItems: "center", gap: 40, marginTop: 14 },
  bigPlay: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ORANGE,
  },
  premiere: {
    borderRadius: 28,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  premiereShade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    experimental_backgroundImage:
      "linear-gradient(to bottom, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0) 35%, rgba(0,0,0,0.85) 100%)",
  },
  premiereBody: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    padding: 20,
    alignItems: "flex-start",
    gap: 12,
  },
  premiereChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: ORANGE,
  },
  premiereChipText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  countdown: { color: pin.text, fontSize: 28, fontWeight: "600", letterSpacing: -0.5, fontVariant: ["tabular-nums"] },
  remind: {
    height: 48,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderCurve: "continuous",
    justifyContent: "center",
    backgroundColor: ORANGE,
  },
  remindText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  watch: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 22,
    borderRadius: 18,
    borderCurve: "continuous",
    backgroundColor: ORANGE,
  },
  lyric: {
    minHeight: 460,
    paddingHorizontal: 28,
    paddingBottom: 32,
    gap: 20,
    borderRadius: 28,
    borderCurve: "continuous",
  },
  lyricTitle: { color: "#FBEFE6", fontFamily: SERIF, fontSize: 28, lineHeight: 34 },
  lyricLine: {
    color: "rgba(251,239,230,0.9)",
    fontFamily: SERIF,
    fontStyle: "italic",
    fontSize: 19,
    lineHeight: 28,
  },
  lyricBy: { color: "rgba(251,239,230,0.65)", fontSize: 15, marginTop: 4 },
  pollFill: { position: "absolute", left: 0, top: 0, bottom: 0, opacity: 0.6 },
  pollText: { color: pin.text, fontSize: 15, fontWeight: "500" },
});
