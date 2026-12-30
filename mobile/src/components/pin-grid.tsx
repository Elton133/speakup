import { Image } from "expo-image";
import { Link, useFocusEffect } from "expo-router";
import { BubbleChatQuestionIcon, Comment01Icon, Mic01Icon, PlayIcon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { AppText as Text } from "@/components/app-text";
import Animated, {
  Easing,
  FadeInDown,
  cancelAnimation,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Icon } from "@/components/icon";
import { PressableScale } from "@/components/pressable-scale";
import { useTabBarScroll } from "@/components/tab-bar-scroll";
import type { ApiMedia, ApiPost, PostKind } from "@/api/types";
import { DwellTracker } from "@/api/events";
import { PollPreview } from "@/components/poll-view";
import { pin, pinRadius } from "@/theme/pin";
import { CardBackdrop } from "@/components/card-backdrop";
import { cardFor } from "@/theme/cards";


/* ------------------------------------------------------------- layout ---- */

/** Scripture is set in a serif — a forooms touch. */
export const SERIF = Platform.select({ ios: "Georgia", android: "serif", default: "serif" });

/** Measured off the design: 4pt page edges, 4pt between columns. */
export const GRID_EDGE = 4;
export const GRID_GAP = 4;
const FOOTER = 40;

const KIND_LABEL: Record<PostKind, string> = {
  thought: "Thought",
  question: "Question",
  // Retired kinds; posts made before forooms still carry them.
  prayer: "Thought",
  testimony: "Thought",
  poll: "Poll",
  voice: "Voice note",
};

export function visualMedia(post: ApiPost): ApiMedia[] {
  return post.media.filter((m) => m.status !== "failed" && (m.kind === "photo" || m.kind === "video"));
}

function aspectOf(media: ApiMedia) {
  if (!media.width || !media.height) return 1.25;
  return Math.min(1.9, Math.max(0.75, media.height / media.width));
}

/**
 * A text post can hold several cards you swipe through: a line containing only
 * "---" starts the next card.
 */
export function slidesOf(post: ApiPost): string[] {
  const parts = post.body
    .split(/\n\s*---\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts : [post.body];
}

/** Text carousels share one height so swiping never jumps. */
const SLIDE_ASPECT = 1.2;
const DOTS_HEIGHT = 18;

/**
 * A rough height used only to decide which column a card goes in. It does not
 * size anything — cards size themselves — so it only has to be close enough to
 * keep the two columns roughly level.
 */
function estimateHeight(post: ApiPost, width: number) {
  if (post.format === "track") return width + FOOTER;
  if (post.format === "lyric") return width * LYRIC_ASPECT + FOOTER;
  const media = visualMedia(post);
  if (media.length)
    return width * aspectOf(media[0]) + FOOTER + (media.length > 1 ? DOTS_HEIGHT : 0);
  if (slidesOf(post).length > 1) return width * SLIDE_ASPECT + FOOTER + DOTS_HEIGHT;
  const charsPerLine = Math.max(10, (width - 32) / 9);
  const lines = Math.min(9, Math.ceil(post.body.length / charsPerLine));
  const poll = post.poll ? post.poll.options.length * 34 : 0;
  return Math.max(width * 0.9, 76 + lines * 22 + poll) + FOOTER;
}

/* -------------------------------------------------------------- pager ---- */

/** The active dot stretches into a pill and follows the swipe as it happens. */
function Dot({ index, x, width }: { index: number; x: SharedValue<number>; width: number }) {
  const style = useAnimatedStyle(() => {
    const distance = Math.min(1, Math.abs(x.get() / width - index));
    return { width: 14 - 8 * distance, opacity: 1 - 0.6 * distance };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

/** Swipeable cards: photo carousels and multi-card text posts both use this. */
export function Pager({
  width,
  height,
  count,
  radius = pinRadius.card,
  children,
}: {
  width: number;
  height: number;
  count: number;
  radius?: number;
  children: ReactNode;
}) {
  const x = useSharedValue(0);
  const [page, setPage] = useState(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    x.set(event.contentOffset.x);
  });

  return (
    <View>
      <Animated.ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={[styles.media, { width, height, borderRadius: radius }]}
        accessibilityLabel={`Card ${page + 1} of ${count}. Swipe for more.`}
      >
        {children}
      </Animated.ScrollView>
      <View style={styles.counter} pointerEvents="none">
        <Text maxFontSizeMultiplier={1} style={styles.counterText}>
          {page + 1}/{count}
        </Text>
      </View>
      <View style={styles.dots}>
        {Array.from({ length: count }, (_, i) => (
          <Dot key={i} index={i} x={x} width={width} />
        ))}
      </View>
    </View>
  );
}

/* --------------------------------------------------------------- card ---- */

const clockOf = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** One photo or video in a pager: a video shows its poster with a play badge. */
function MediaSlide({
  media,
  width,
  height,
  onPress,
}: {
  media: ApiMedia;
  width: number;
  height: number;
  onPress?: () => void;
}) {
  const video = media.kind === "video";
  const processing = media.status === "processing";
  const big = width > 220;
  const slide = (
    <View style={{ width, height, backgroundColor: "#121212" }}>
      {!video || media.posterUrl ? (
        <Image
          source={{ uri: video ? (media.posterUrl ?? undefined) : media.url }}
          alt={media.alt || ""}
          contentFit="cover"
          transition={150}
          style={{ width, height }}
        />
      ) : null}
      {video ? (
        processing ? (
          <View style={styles.processing}>
            <Text maxFontSizeMultiplier={1.2} style={styles.processingText}>
              Getting your video ready…
            </Text>
          </View>
        ) : big ? (
          <View pointerEvents="none" style={styles.playCenter}>
            <View style={styles.playDisc}>
              <Icon icon={PlayIcon} size={26} color="#FFFFFF" strokeWidth={2} filled />
            </View>
          </View>
        ) : null
      ) : null}
      {video && !processing ? (
        <View pointerEvents="none" style={styles.videoBadge}>
          <Icon icon={PlayIcon} size={10} color="#FFFFFF" strokeWidth={2} filled />
          {media.durationMs ? (
            <Text maxFontSizeMultiplier={1} style={styles.videoBadgeText}>
              {clockOf(media.durationMs)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
  if (!onPress || processing) return slide;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={video ? `Play video${media.durationMs ? `, ${clockOf(media.durationMs)}` : ""}` : media.alt || "Open photo"}
      onPress={onPress}
    >
      {slide}
    </Pressable>
  );
}

export function MediaPager({
  media,
  width,
  radius,
  onOpen,
}: {
  media: ApiMedia[];
  width: number;
  radius?: number;
  /** Makes each slide tappable (the post screen opens the full-screen viewer). */
  onOpen?: (index: number) => void;
}) {
  const height = width * aspectOf(media[0]);
  // Keyed by position: two slides can share a URL.
  const image = (m: ApiMedia, i = 0) => (
    <MediaSlide
      key={`${i}-${m.url}`}
      media={m}
      width={width}
      height={height}
      onPress={onOpen ? () => onOpen(i) : undefined}
    />
  );

  if (media.length === 1) {
    return (
      <View
        style={[styles.media, { width, height }, radius !== undefined && { borderRadius: radius }]}
      >
        {image(media[0])}
      </View>
    );
  }
  return (
    <Pager width={width} height={height} count={media.length} radius={radius}>
      {media.map((m, i) => image(m, i))}
    </Pager>
  );
}

function TextTile({
  post,
  text,
  width,
  height,
  first = true,
}: {
  post: ApiPost;
  text: string;
  width: number;
  /** Fixed height for carousel cards; otherwise the tile grows to fit. */
  height?: number;
  /** Only the first card of a series carries the label, poll and meta. */
  first?: boolean;
}) {
  const color = cardFor(post);
  // Three-column grids are narrow; the type steps down with them.
  const small = width < 150;
  return (
    <View
      style={[
        styles.tile,
        height ? { width, height, borderRadius: 0 } : { width, minHeight: width * 0.9 },
        { backgroundColor: color.bg },
        small && { padding: 11, gap: 6 },
      ]}
    >
      <CardBackdrop card={color} />
      {/* Questions carry a large, quiet speech bubble behind the text. */}
      {post.kind === "question" && first ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.watermark}
        >
          <Icon icon={BubbleChatQuestionIcon} size={width * 0.62} color={color.fg} strokeWidth={1.4} />
        </View>
      ) : null}
      <Text style={[styles.tileLabel, { color: color.fg }]}>
        {first ? KIND_LABEL[post.kind] : " "}
      </Text>
      <Text
        numberOfLines={height ? 8 : 9}
        maxFontSizeMultiplier={1.3}
        style={[styles.tileBody, { color: color.fg }, small && { fontSize: 13, lineHeight: 16 }]}
      >
        {text}
      </Text>
      {post.poll && first ? <PollPreview post={post} color={color.fg} /> : null}
      {first && post.media.some((m) => m.kind === "voice") ? (
        <View style={[styles.voicePill, { backgroundColor: `${color.fg}26` }]}>
          <Icon icon={Mic01Icon} size={13} color={color.fg} strokeWidth={2} />
          <Text maxFontSizeMultiplier={1.2} style={[styles.voicePillText, { color: color.fg }]}>
            {(() => {
              const ms = post.media.find((m) => m.kind === "voice")?.durationMs;
              return ms ? clockOf(ms) : "Voice note";
            })()}
          </Text>
        </View>
      ) : null}
      {post.scripture && first ? (
        <Text style={[styles.tileMeta, styles.serif, { color: color.fg }]}>{post.scripture}</Text>
      ) : null}
    </View>
  );
}

/**
 * The "•••" under a card: on tap it squeezes, the dots ripple left to right,
 * and a light tick plays — then the menu opens.
 */
function MoreButton({ onPress }: { onPress: () => void }) {
  const reduced = useReducedMotion();
  const press = useSharedValue(0);
  const wave = useSharedValue(1);

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.18 * press.get() }],
    // Clamped: the spring back overshoots below 0, and a negative alpha is
    // an invalid colour that Reanimated rejects.
    // Fixed decimals: tiny values would otherwise print as "8e-7", which is
    // not a valid colour either.
    backgroundColor: `rgba(255,255,255,${Math.max(0, Math.min(1, 0.12 * press.get())).toFixed(3)})`,
  }));

  function trigger() {
    Haptics.selectionAsync().catch(() => undefined);
    if (!reduced) {
      wave.set(0);
      wave.set(withTiming(1, { duration: 360 }));
    }
    onPress();
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="More options"
      hitSlop={10}
      onPressIn={() => press.set(withTiming(1, { duration: 90 }))}
      onPressOut={() => press.set(withSpring(0, { damping: 26, stiffness: 260 }))}
      onPress={trigger}
      style={styles.more}
    >
      <Animated.View style={[styles.moreInner, buttonStyle]}>
        {[0, 1, 2].map((i) => (
          <MoreDot key={i} index={i} wave={wave} />
        ))}
      </Animated.View>
    </Pressable>
  );
}

function MoreDot({ index, wave }: { index: number; wave: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // Each dot hops in turn as the wave passes it.
    const t = wave.get() * 3 - index * 0.7;
    const hop = t > 0 && t < 1 ? Math.sin(t * Math.PI) : 0;
    return { transform: [{ translateY: -4 * hop }, { scale: 1 + 0.35 * hop }] };
  });
  return <Animated.View style={[styles.moreDot, style]} />;
}

/** A text post: one tile, or a swipeable series when it holds several cards. */
export function TextCard({ post, width }: { post: ApiPost; width: number }) {
  const slides = slidesOf(post);
  if (slides.length === 1) return <TextTile post={post} text={post.body} width={width} />;
  const height = width * SLIDE_ASPECT;
  return (
    <Pager width={width} height={height} count={slides.length}>
      {slides.map((text, i) => (
        <TextTile key={i} post={post} text={text} width={width} height={height} first={i === 0} />
      ))}
    </Pager>
  );
}

export function PinCard({
  post,
  width,
  onMore,
  index = 0,
  onLayout,
}: {
  /** Reports the card's frame within its column, for view tracking. */
  onLayout?: (event: LayoutChangeEvent) => void;
  post: ApiPost;
  width: number;
  /** Omit to hide the "•••" button, as on the Saved grid. */
  onMore?: (post: ApiPost) => void;
  /** Position in its column; staggers the entrance a little. */
  index?: number;
}) {
  const reduced = useReducedMotion();
  const media = visualMedia(post);
  const showcase = hasShowcase(post);
  // Image posts carry their text as a title under the card, like a pin title.
  // Text posts already show it in the tile, so only the menu sits below.
  const title = showcase ? showcaseTitle(post) : media.length ? slidesOf(post)[0] : "";

  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(420).delay(Math.min(index, 6) * 60)}
      style={{ width, marginBottom: 2 }}
      onLayout={onLayout}
    >
      {/* On iOS 18+ the card zooms into the post; elsewhere it pushes as usual. */}
      <Link href={{ pathname: "/post/[id]", params: { id: post.id } }} asChild>
        <Link.Trigger>
          <PressableScale accessibilityLabel={post.body ? post.body.slice(0, 120) : "Open post"}>
            <Link.AppleZoom>
              {/* collapsible={false}: the zoom needs exactly one real native view. */}
              <View collapsable={false}>
                {showcase ? (
                  <ShowcaseCard post={post} width={width} />
                ) : media.length ? (
                  <MediaPager media={media} width={width} />
                ) : (
                  <TextCard post={post} width={width} />
                )}
              </View>
            </Link.AppleZoom>
          </PressableScale>
        </Link.Trigger>
      </Link>

      {!title && !onMore ? (
        <View style={{ height: GRID_GAP + 2 }} />
      ) : (
        <View style={styles.footer}>
          {title ? (
            <Text numberOfLines={1} style={styles.title}>
              {title}
            </Text>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {/* Replies show on the tile, so lively conversations stand out. */}
          {post.counts?.replies ? (
            <View style={styles.replies} accessibilityLabel={`${post.counts.replies} replies`}>
              <Icon icon={Comment01Icon} size={14} color={pin.muted} strokeWidth={1.9} />
              <Text style={styles.repliesText}>{post.counts.replies}</Text>
            </View>
          ) : null}
          {onMore ? <MoreButton onPress={() => onMore(post)} /> : null}
        </View>
      )}
    </Animated.View>
  );
}

/* ------------------------------------------------------------ showcase ---- */

/** Lyric cards are a touch taller than square, like a page. */
const LYRIC_ASPECT = 1.25;

/** Deep colours for lyric and poem cards; picked by post id. */
const LYRIC_COLORS = ["#2A1033", "#0F2A3A", "#3A1418", "#13281F", "#1E1B4B", "#3A2410"] as const;

export function lyricColorFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 33 + id.charCodeAt(i)) | 0;
  return LYRIC_COLORS[Math.abs(hash) % LYRIC_COLORS.length];
}

/** True when a post should render as one of the creative showcase formats. */
export function hasShowcase(post: ApiPost) {
  switch (post.format) {
    case "track":
      return Boolean(trackOf(post));
    case "gallery":
      return visualMedia(post).length > 0;
    case "premiere":
      return post.media.some((m) => m.kind === "video");
    case "lyric":
      return Boolean(post.body.trim());
    default:
      return false;
  }
}

export function trackOf(post: ApiPost): ApiMedia | null {
  return post.media.find((m) => m.kind === "audio" && m.status !== "failed") ?? null;
}

/** The title under a showcase card in the grid. */
function showcaseTitle(post: ApiPost) {
  if (post.format === "lyric") return "";
  if (post.format === "track") return trackOf(post)?.title ?? slidesOf(post)[0];
  return slidesOf(post)[0];
}

/** "3:07". */
export function formatDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * A clock for a countdown to `target` (ISO): re-renders every `intervalMs`
 * until the target passes, then stops ticking.
 */
export function useCountdownClock(target: string | null | undefined, intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  const end = target ? new Date(target).getTime() : Number.NaN;
  const done = !(end > now);
  useEffect(() => {
    if (done) return;
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [done, intervalMs]);
  return now;
}

/** "Premieres in 2h 14m", "Premieres in 4m 09s", or null once it is live. */
export function premiereCountdown(premiereAt: string | null | undefined, now: number) {
  if (!premiereAt) return null;
  const left = new Date(premiereAt).getTime() - now;
  if (Number.isNaN(left) || left <= 0) return null;
  const totalMinutes = Math.floor(left / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `Premieres in ${days}d ${hours}h`;
  if (hours > 0) return `Premieres in ${hours}h ${minutes}m`;
  const seconds = Math.floor((left % 60_000) / 1000);
  return `Premieres in ${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

/** Bar heights for a track, fixed per track so its shape is its own. */
export function waveformOf(seed: string, count: number) {
  let hash = 7;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return Array.from({ length: count }, (_, i) => {
    hash = (hash * 1103515245 + 12345) | 0;
    const noise = (Math.abs(hash) % 1000) / 1000;
    // A gentle swell through the middle, like most songs.
    const swell = Math.sin((i / Math.max(1, count - 1)) * Math.PI);
    return 0.25 + 0.75 * (0.45 * swell + 0.55 * noise);
  });
}

function WaveBar({
  index,
  count,
  level,
  t,
  color,
  height,
  width,
}: {
  index: number;
  count: number;
  level: number;
  t: SharedValue<number>;
  color: string;
  height: number;
  width: number;
}) {
  const style = useAnimatedStyle(() => {
    const phase = (t.get() + index / count) * Math.PI * 2;
    const k = 0.55 + 0.45 * Math.abs(Math.sin(phase));
    return { transform: [{ scaleY: Math.max(0.08, level * k) }] };
  });
  return (
    <Animated.View
      style={[{ width, height, borderRadius: width / 2, backgroundColor: color }, style]}
    />
  );
}

/**
 * A row of bars. While `animated`, the bars ripple; `progress` (0–1) tints the
 * played part in `activeColor`. Reduce Motion holds the bars still.
 */
export function Waveform({
  seed,
  bars = 28,
  height = 36,
  barWidth = 3,
  animated = true,
  progress = 0,
  color = "rgba(255,255,255,0.45)",
  activeColor = "#EC5800",
}: {
  seed: string;
  bars?: number;
  height?: number;
  barWidth?: number;
  animated?: boolean;
  progress?: number;
  color?: string;
  activeColor?: string;
}) {
  const reduced = useReducedMotion();
  const levels = useMemo(() => waveformOf(seed, bars), [seed, bars]);
  const t = useSharedValue(0);

  useEffect(() => {
    if (!animated || reduced) {
      cancelAnimation(t);
      t.set(0.25);
      return;
    }
    t.set(0);
    t.set(withRepeat(withTiming(1, { duration: 2400, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(t);
  }, [animated, reduced, t]);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", height }}
    >
      {levels.map((level, i) => (
        <WaveBar
          key={i}
          index={i}
          count={bars}
          level={level}
          t={t}
          height={height}
          width={barWidth}
          color={progress > 0 && i / bars < progress ? activeColor : color}
        />
      ))}
    </View>
  );
}

/** Artwork, an animated waveform and a play button. */
function TrackCard({ post, width }: { post: ApiPost; width: number }) {
  const track = trackOf(post)!;
  const small = width < 150;
  return (
    <View style={[styles.media, { width, height: width }]}>
      {track.artworkUrl ? (
        <Image
          source={{ uri: track.artworkUrl }}
          alt=""
          contentFit="cover"
          transition={150}
          style={{ width, height: width }}
        />
      ) : (
        <View style={{ width, height: width, backgroundColor: lyricColorFor(post.id) }} />
      )}
      <View style={styles.trackShade} pointerEvents="none" />
      <View style={[styles.formatChip, small && { top: 6, left: 6 }]}>
        <Text maxFontSizeMultiplier={1} style={styles.formatChipText}>
          Track
        </Text>
      </View>
      <View style={[styles.trackFoot, small && { left: 8, right: 8, bottom: 8, gap: 6 }]}>
        <View style={styles.trackRow}>
          <View style={[styles.playCircle, small && { width: 30, height: 30, borderRadius: 15 }]}>
            <Icon icon={PlayIcon} size={small ? 14 : 18} color="#FFFFFF" filled strokeWidth={2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[styles.trackTitle, small && { fontSize: 13 }]}>
              {track.title || "Untitled"}
            </Text>
            <Text numberOfLines={1} style={styles.trackMeta}>
              {[track.artist || post.author?.displayName, track.durationMs ? formatDuration(track.durationMs) : null]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
        </View>
        {small ? null : <Waveform seed={post.id} bars={24} height={22} barWidth={2.5} />}
      </View>
    </View>
  );
}

/** Several artworks to swipe through, using the shared Pager. */
function GalleryCard({ post, width }: { post: ApiPost; width: number }) {
  const media = visualMedia(post);
  const height = width * aspectOf(media[0]);
  const image = (m: ApiMedia, i: number) => <MediaSlide key={`${i}-${m.url}`} media={m} width={width} height={height} />;
  return (
    <View>
      {media.length === 1 ? (
        <View style={[styles.media, { width, height }]}>{image(media[0], 0)}</View>
      ) : (
        <Pager width={width} height={height} count={media.length}>
          {media.map(image)}
        </Pager>
      )}
      <View style={styles.formatChip} pointerEvents="none">
        <Text maxFontSizeMultiplier={1} style={styles.formatChipText}>
          Gallery · {media.length}
        </Text>
      </View>
    </View>
  );
}

/** A poster with a live countdown, or a play button once it has premiered. */
function PremiereCard({ post, width }: { post: ApiPost; width: number }) {
  const video = post.media.find((m) => m.kind === "video")!;
  const height = width * aspectOf(video);
  // A grid card only needs minutes; seconds would re-render every card.
  const now = useCountdownClock(post.premiereAt, 30_000);
  const countdown = premiereCountdown(post.premiereAt, now);
  const small = width < 150;
  return (
    <View style={[styles.media, { width, height }]}>
      {video.posterUrl ? (
        <Image
          source={{ uri: video.posterUrl }}
          alt=""
          contentFit="cover"
          transition={150}
          style={{ width, height }}
        />
      ) : (
        <View style={{ width, height, backgroundColor: "#000000" }} />
      )}
      <View style={styles.trackShade} pointerEvents="none" />
      <View style={[styles.formatChip, countdown ? styles.premiereChip : null]}>
        <Text maxFontSizeMultiplier={1} style={styles.formatChipText}>
          {countdown ? "Premiere" : "Film"}
        </Text>
      </View>
      <View style={styles.premiereCenter} pointerEvents="none">
        <View style={[styles.playCircle, styles.playBig, small && { width: 40, height: 40, borderRadius: 20 }]}>
          <Icon icon={PlayIcon} size={small ? 18 : 24} color="#FFFFFF" filled strokeWidth={2} />
        </View>
      </View>
      <View style={[styles.trackFoot, small && { left: 8, right: 8, bottom: 8 }]}>
        <Text numberOfLines={1} style={[styles.premiereText, small && { fontSize: 12 }]}>
          {countdown ?? (video.durationMs ? `Watch now · ${formatDuration(video.durationMs)}` : "Watch now")}
        </Text>
      </View>
    </View>
  );
}

/** A poem or lyric in serif, on a deep colour. */
function LyricCard({ post, width }: { post: ApiPost; width: number }) {
  const bg = lyricColorFor(post.id);
  const [first, ...rest] = post.body.trim().split("\n");
  const lines = rest.join("\n").trim();
  const small = width < 150;
  return (
    <View
      style={[
        styles.media,
        styles.lyric,
        { width, minHeight: width * LYRIC_ASPECT, backgroundColor: bg },
        small && { padding: 12 },
      ]}
    >
      <Text
        aria-hidden
        maxFontSizeMultiplier={1}
        style={[styles.lyricMark, { fontSize: width * 0.6, lineHeight: width * 0.62 }]}
      >
        &ldquo;
      </Text>
      <Text numberOfLines={2} style={[styles.lyricTitle, small && { fontSize: 15, lineHeight: 19 }]}>
        {first}
      </Text>
      <Text
        numberOfLines={small ? 5 : 8}
        maxFontSizeMultiplier={1.3}
        style={[styles.lyricBody, small && { fontSize: 12, lineHeight: 17 }]}
      >
        {lines}
      </Text>
      {post.author ? (
        <Text numberOfLines={1} style={styles.lyricBy}>
          {post.author.displayName}
        </Text>
      ) : null}
    </View>
  );
}

/** The grid card for a creative post: Track, Gallery, Premiere or Lyric. */
export function ShowcaseCard({ post, width }: { post: ApiPost; width: number }) {
  switch (post.format) {
    case "track":
      return <TrackCard post={post} width={width} />;
    case "gallery":
      return <GalleryCard post={post} width={width} />;
    case "premiere":
      return <PremiereCard post={post} width={width} />;
    default:
      return <LyricCard post={post} width={width} />;
  }
}

/* ------------------------------------------------------------- masonry ---- */

/**
 * Two columns, filled shortest-first so they stay level. Assignment walks the
 * list in order, so loading another page only appends — cards already on
 * screen never jump between columns.
 */
export function PinGrid({
  posts,
  header,
  empty,
  onMore,
  onEndReached,
  loadingMore,
  refreshing,
  onRefresh,
  bottomInset,
  columns: count = 2,
  lead,
  scrollRef,
  footer,
  subheader,
  trackViews = false,
}: {
  /**
   * Report how long each card is on screen (at least half visible) so the
   * feed can learn from it. On for ranked feeds; off for Saved and profiles.
   */
  trackViews?: boolean;
  /** Rendered under `header`, above the cards (Home's Moments row). */
  subheader?: ReactElement;
  /** Shown after the last card, e.g. the "all caught up" moment. */
  footer?: ReactElement;
  /** Lets a screen scroll the grid itself, e.g. back to the top on refresh. */
  scrollRef?: Ref<ScrollView>;
  /**
   * Cards placed first: one goes to the first column, an array fills the
   * columns in order (e.g. Today's light left, Today's question right).
   */
  lead?: ReactElement | ReactElement[];
  /** 2 on Home, 3 on Saved. */
  columns?: 2 | 3;
  posts: ApiPost[];
  header?: ReactElement;
  empty?: ReactElement;
  onMore?: (post: ApiPost) => void;
  onEndReached?: () => void;
  loadingMore?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  bottomInset: number;
}) {
  const { width: screen } = useWindowDimensions();
  const column = (screen - GRID_EDGE * 2 - GRID_GAP * (count - 1)) / count;
  const leads = useMemo(() => (lead ? (Array.isArray(lead) ? lead : [lead]) : []), [lead]);

  const columns = useMemo(() => {
    const out: ApiPost[][] = Array.from({ length: count }, () => []);
    // Lead cards count toward their column so the columns stay level.
    const heights: number[] = Array.from({ length: count }, (_, i) =>
      leads[i] ? column * 1.1 : 0,
    );
    for (const post of posts) {
      const target = heights.indexOf(Math.min(...heights));
      out[target].push(post);
      heights[target] += estimateHeight(post, column);
    }
    return out;
  }, [posts, column, count, leads]);

  const reportScroll = useTabBarScroll();

  /* View tracking. Card frames are kept in refs (column-relative), the
     columns row's offset in the scroll content likewise; visibility is
     recomputed from the last scroll offset whenever either changes. */
  // Created once per grid; null when tracking is off.
  const [dwell] = useState(() => (trackViews ? new DwellTracker() : null));
  const tracker = useRef(dwell);
  const frames = useRef(new Map<string, { y: number; height: number }>());
  const rowY = useRef(0);
  const viewport = useRef({ offset: 0, height: 0 });

  const checkVisible = useCallback(() => {
    const t = tracker.current;
    if (!t || viewport.current.height === 0) return;
    const top = viewport.current.offset;
    const bottom = top + viewport.current.height;
    const visible: string[] = [];
    for (const [id, f] of frames.current) {
      const start = rowY.current + f.y;
      const end = start + f.height;
      const shown = Math.min(end, bottom) - Math.max(start, top);
      if (f.height > 0 && shown / f.height >= 0.5) visible.push(id);
    }
    t.update(visible);
  }, []);

  useFocusEffect(
    useCallback(() => {
      tracker.current?.resume();
      checkVisible();
      return () => tracker.current?.pause();
    }, [checkVisible]),
  );

  useEffect(() => {
    if (!trackViews) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        tracker.current?.resume();
        checkVisible();
      } else tracker.current?.pause();
    });
    return () => sub.remove();
  }, [trackViews, checkVisible]);

  // Posts that left the list (refresh, "see less") stop being measured.
  useEffect(() => {
    const ids = new Set(posts.map((p) => p.id));
    for (const id of frames.current.keys()) if (!ids.has(id)) frames.current.delete(id);
  }, [posts]);

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    reportScroll(contentOffset.y);
    viewport.current = { offset: contentOffset.y, height: layoutMeasurement.height };
    checkVisible();
    if (
      contentOffset.y + layoutMeasurement.height >
      contentSize.height - layoutMeasurement.height
    ) {
      onEndReached?.();
    }
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: pin.bg }}
      contentContainerStyle={{ paddingBottom: bottomInset, flexGrow: 1 }}
      onScroll={onScroll}
      scrollEventThrottle={32}
      onLayout={(e) => {
        viewport.current = { ...viewport.current, height: e.nativeEvent.layout.height };
        checkVisible();
      }}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            tintColor={pin.muted}
          />
        ) : undefined
      }
    >
      {header}
      {subheader}
      {posts.length === 0 ? (
        empty
      ) : (
        <View
          style={{ flexDirection: "row", gap: GRID_GAP, paddingHorizontal: GRID_EDGE }}
          onLayout={(e) => {
            rowY.current = e.nativeEvent.layout.y;
            checkVisible();
          }}
        >
          {columns.map((list, i) => (
            <View key={i} style={{ width: column }}>
              {leads[i] ? <View style={{ marginBottom: GRID_GAP + 2 }}>{leads[i]}</View> : null}
              {list.map((post, n) => (
                <PinCard
                  key={post.id}
                  post={post}
                  width={column}
                  onMore={onMore}
                  index={n}
                  onLayout={
                    trackViews
                      ? (e) => {
                          const { y, height } = e.nativeEvent.layout;
                          frames.current.set(post.id, { y, height });
                          checkVisible();
                        }
                      : undefined
                  }
                />
              ))}
            </View>
          ))}
        </View>
      )}
      {loadingMore ? <ActivityIndicator color={pin.muted} style={{ paddingVertical: 24 }} /> : null}
      {posts.length && !loadingMore ? footer : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  media: {
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    paddingTop: 8,
  },
  dot: { height: 5, borderRadius: 3, backgroundColor: pin.text },
  counter: {
    position: "absolute",
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  counterText: { color: "#FFFFFF", fontSize: 11, fontWeight: "600" },
  voicePill: { alignSelf: "flex-start", height: 26, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, borderRadius: 13 },
  voicePillText: { fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  videoBadge: {
    position: "absolute",
    left: 8,
    bottom: 8,
    height: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  videoBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  playCenter: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  playDisc: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(236,88,0,0.92)",
  },
  processing: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", padding: 12, backgroundColor: "rgba(0,0,0,0.45)" },
  processingText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600", textAlign: "center" },
  tile: {
    overflow: "hidden",
    padding: 16,
    gap: 10,
    justifyContent: "space-between",
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
  },
  tileLabel: { fontSize: 11, fontWeight: "600", opacity: 0.8 },
  tileBody: { fontSize: 16, lineHeight: 20, fontWeight: "700", letterSpacing: -0.3 },
  tileMeta: { fontSize: 11, fontWeight: "600", opacity: 0.75 },
  serif: { fontFamily: SERIF, fontStyle: "italic", fontWeight: "400", fontSize: 13, opacity: 0.9 },
  watermark: {
    position: "absolute",
    right: -14,
    bottom: -14,
    opacity: 0.12,
    transform: [{ rotate: "-8deg" }],
  },
  pollOption: {
    minHeight: 28,
    paddingHorizontal: 10,
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 1,
  },
  footer: {
    height: FOOTER,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 6,
  },
  title: { flex: 1, color: pin.text, fontSize: 15, fontWeight: "500" },
  replies: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 4 },
  repliesText: { color: pin.muted, fontSize: 12, fontWeight: "700" },
  more: { width: 40, height: 40, alignItems: "flex-end", justifyContent: "center" },
  moreInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    height: 24,
    borderRadius: 12,
  },
  trackShade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    experimental_backgroundImage:
      "linear-gradient(to bottom, rgba(0,0,0,0) 40%, rgba(0,0,0,0.75) 100%)",
  },
  formatChip: {
    position: "absolute",
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  premiereChip: { backgroundColor: "#EC5800" },
  formatChipText: { color: "#FFFFFF", fontSize: 11, fontWeight: "600" },
  trackFoot: { position: "absolute", left: 12, right: 12, bottom: 12, gap: 10 },
  trackRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  playCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EC5800",
  },
  playBig: { width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(0,0,0,0.5)" },
  trackTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  trackMeta: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 1 },
  premiereCenter: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  premiereText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  lyric: { padding: 16, gap: 10, justifyContent: "space-between" },
  lyricMark: {
    position: "absolute",
    right: 6,
    top: -4,
    color: "#FFFFFF",
    opacity: 0.08,
    fontFamily: SERIF,
  },
  lyricTitle: { color: "#FBEFE6", fontFamily: SERIF, fontSize: 18, lineHeight: 23 },
  lyricBody: {
    color: "rgba(251,239,230,0.82)",
    fontFamily: SERIF,
    fontStyle: "italic",
    fontSize: 14,
    lineHeight: 20,
  },
  lyricBy: { color: "rgba(251,239,230,0.6)", fontSize: 12, fontWeight: "500" },
  moreDot: { width: 4.5, height: 4.5, borderRadius: 3, backgroundColor: pin.text },
});
