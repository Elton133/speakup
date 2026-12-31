import {
  MusicNote01Icon,
  PlayIcon,
  SparklesIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  FadeInRight,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { AppText as Text } from "@/components/app-text";
import { CreatorBadge } from "@/components/creator-badge";
import { Icon } from "@/components/icon";
import { SERIF } from "@/components/pin-grid";
import { PinAvatar } from "@/components/pin-ui";
import { PressableScale } from "@/components/pressable-scale";
import { Skeleton } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { useToggleChannelFollow } from "@/api/channels";
import {
  CRAFT_LABEL,
  flattenCreators,
  interleaveNewCreators,
  useCreators,
  useSpotlight,
  type Craft,
  type CreatorProfile,
  type FeaturedWork,
} from "@/api/creators";
import { formatCount } from "@/lib/format";
import { EASE_OUT } from "@/theme/motion";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

export const CRAFT_COLOR: Record<Craft, string> = {
  music: "#EC5800",
  art: "#7FBF6A",
  film: "#7C8CF8",
  writing: "#E7A6C2",
  design: "#5BC2B5",
  photography: "#F6C84C",
};

/* -------------------------------------------------------- follow button ---- */

const BURST = [0, 1, 2, 3, 4, 5];

function BurstDot({ index, t, radius }: { index: number; t: SharedValue<number>; radius: number }) {
  const angle = (index / BURST.length) * Math.PI * 2 - Math.PI / 2;
  const style = useAnimatedStyle(() => {
    const v = t.get();
    return {
      opacity: v >= 1 ? 0 : 1 - v,
      transform: [
        { translateX: Math.cos(angle) * radius * v },
        { translateY: Math.sin(angle) * radius * 0.7 * v },
        { scale: 1 - 0.5 * v },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.burstDot,
        { backgroundColor: index % 2 ? ORANGE : "#FFD3BD" },
        style,
      ]}
    />
  );
}

/**
 * Orange "Follow" that settles into a quiet "Following" with a tick: a squeeze,
 * a springy release, a ring of sparks and a success haptic. Unfollowing just
 * fades back. Reduce Motion keeps only the colour change.
 */
export function FollowButton({
  following,
  onPress,
  name,
  compact,
  style,
}: {
  following: boolean;
  onPress: () => void;
  /** Who is being followed, for the accessibility label. */
  name: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(following ? 1 : 0);
  const scale = useSharedValue(1);
  const burst = useSharedValue(1);
  const previous = useRef(following);

  useEffect(() => {
    const to = following ? 1 : 0;
    progress.set(reduced ? to : withTiming(to, { duration: 260, easing: EASE_OUT }));
    if (following && !previous.current) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      if (!reduced) {
        scale.set(
          withSequence(
            withTiming(0.95, { duration: 90 }),
            withSpring(1, { damping: 26, stiffness: 300, mass: 0.7 }),
          ),
        );
        burst.set(0);
        burst.set(withTiming(1, { duration: 560, easing: EASE_OUT }));
      }
    }
    previous.current = following;
  }, [following, reduced, progress, scale, burst]);

  const wrapStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const orangeStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.get() }));
  const tickStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ scale: 0.4 + 0.6 * progress.get() }],
  }));

  const height = compact ? 34 : 44;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={following ? `Following ${name}` : `Follow ${name}`}
      accessibilityHint={following ? "Double-tap to unfollow" : undefined}
      accessibilityState={{ selected: following }}
      hitSlop={6}
      onPress={() => {
        if (following) Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={style}
    >
      <Animated.View style={[styles.follow, { height, paddingHorizontal: compact ? 14 : 20 }, wrapStyle]}>
        <View style={[StyleSheet.absoluteFill, styles.followBase]} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.followOrange, orangeStyle]} />
        <View style={styles.burst} pointerEvents="none">
          {BURST.map((i) => (
            <BurstDot key={i} index={i} t={burst} radius={compact ? 46 : 60} />
          ))}
        </View>
        {following ? (
          <Animated.View style={tickStyle}>
            <Icon icon={Tick02Icon} size={compact ? 15 : 17} color={pin.text} strokeWidth={2.4} />
          </Animated.View>
        ) : null}
        <Text
          maxFontSizeMultiplier={1.3}
          style={[styles.followLabel, compact && { fontSize: 14 }]}
        >
          {following ? "Following" : "Follow"}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/* -------------------------------------------------------- featured work ---- */

/** A small preview of one work: artwork, poster, photo or a serif lyric card. */
export function FeaturedThumb({
  work,
  width,
  height,
  radius = 14,
  accent = "#3A1D2C",
}: {
  work: FeaturedWork;
  width: number;
  height: number;
  radius?: number;
  /** Background for lyric cards. */
  accent?: string;
}) {
  const box = { width, height, borderRadius: radius };
  const uri =
    work.kind === "audio"
      ? (work.artworkUrl ?? null)
      : work.kind === "video"
        ? work.posterUrl
        : work.url || null;

  if (!uri) {
    return (
      <View style={[styles.thumb, box, styles.lyricThumb, { backgroundColor: accent }]}>
        <Text numberOfLines={4} style={[styles.lyricThumbText, { fontSize: Math.max(13, width / 9) }]}>
          {work.title || work.alt || "A new piece"}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.thumb, box]}>
      <Image source={{ uri }} alt={work.alt || ""} contentFit="cover" transition={150} style={box} />
      {work.kind === "audio" || work.kind === "video" ? (
        <View style={styles.thumbBadge}>
          <Icon
            icon={work.kind === "audio" ? MusicNote01Icon : PlayIcon}
            size={14}
            color="#FFFFFF"
            filled={work.kind === "video"}
            strokeWidth={2}
          />
        </View>
      ) : null}
    </View>
  );
}

function openWork(creator: CreatorProfile, work: FeaturedWork | null | undefined) {
  if (work?.postId) router.push({ pathname: "/post/[id]", params: { id: work.postId } });
  else router.push({ pathname: "/member/[id]", params: { id: creator.userId } });
}

/* ------------------------------------------------------------ the rail ---- */

export function CraftChip({ craft, small }: { craft: Craft; small?: boolean }) {
  return (
    <View style={[styles.craft, small && { height: 22, paddingHorizontal: 8 }]}>
      <View style={[styles.craftDot, { backgroundColor: CRAFT_COLOR[craft] }]} />
      <Text maxFontSizeMultiplier={1.3} style={[styles.craftLabel, small && { fontSize: 12 }]}>
        {CRAFT_LABEL[craft]}
      </Text>
    </View>
  );
}

/** Follows the creator's channel, with an instant local flip. */
function useCreatorFollow(creator: CreatorProfile) {
  const toast = useToast();
  const follow = useToggleChannelFollow();
  const [override, setOverride] = useState<boolean | null>(null);
  const following = override ?? Boolean(creator.viewerFollowing);
  return {
    following,
    toggle: () => {
      const on = !following;
      setOverride(on);
      follow.mutate(
        { channelId: creator.channelId, on },
        {
          onError: (error) => {
            setOverride(!on);
            toast({ title: "Could not update follow", detail: errorText(error), tone: "error" });
          },
        },
      );
    },
  };
}

const CARD = 172;

function CreatorCard({ creator, index }: { creator: CreatorProfile; index: number }) {
  const reduced = useReducedMotion();
  const { following, toggle } = useCreatorFollow(creator);
  const work = creator.featuredMedia[0];
  const craft = creator.crafts[0];
  return (
    <Animated.View entering={reduced ? undefined : FadeInRight.duration(380).delay(Math.min(index, 5) * 60)}>
      <PressableScale
        accessibilityLabel={`${creator.user.displayName}${creator.verified ? ", verified creator" : ""}. ${creator.tagline}`}
        accessibilityHint="Opens their profile"
        onPress={() => router.push({ pathname: "/member/[id]", params: { id: creator.userId } })}
        style={styles.card}
      >
        <View>
          {work ? (
            <FeaturedThumb work={work} width={CARD} height={112} radius={0} accent={creator.user.avatarColor} />
          ) : (
            <View style={{ height: 112, backgroundColor: creator.user.avatarColor }} />
          )}
          {creator.isNew ? (
            <View style={styles.newTag}>
              <Text maxFontSizeMultiplier={1.2} style={styles.newTagText}>
                New voice
              </Text>
            </View>
          ) : null}
          <View style={styles.cardAvatar}>
            <PinAvatar
              name={creator.user.displayName}
              color={creator.user.avatarColor}
              url={creator.user.avatarUrl}
              size={44}
            />
          </View>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.nameRow}>
            <Text numberOfLines={1} style={styles.cardName}>
              {creator.user.displayName}
            </Text>
            {creator.verified ? <CreatorBadge size={15} /> : null}
          </View>
          {craft ? <CraftChip craft={craft} small /> : null}
          <Text numberOfLines={2} style={styles.cardTagline}>
            {creator.tagline}
          </Text>
          <FollowButton
            compact
            following={following}
            name={creator.user.displayName}
            onPress={toggle}
            style={{ marginTop: 4 }}
          />
        </View>
      </PressableScale>
    </Animated.View>
  );
}

function RailSkeleton() {
  return (
    <View style={styles.railRow}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} width={CARD} height={268} radius={20} />
      ))}
    </View>
  );
}

/**
 * "Creators to know": a horizontal rail of creator cards. New creators are
 * interleaved with established ones so they get a fair share of attention.
 * Renders nothing when there are no creators or the request fails.
 */
export function CreatorsRail() {
  const creators = useCreators(null);
  const list = useMemo(() => interleaveNewCreators(flattenCreators(creators.data)), [creators.data]);

  if (!creators.isPending && !list.length) return null;
  return (
    <View>
      <View style={styles.railHead}>
        <Text accessibilityRole="header" style={styles.railTitle}>
          Creators to know
        </Text>
        <Text style={styles.railMeta}>Music, art, film and words</Text>
      </View>
      {creators.isPending ? (
        <RailSkeleton />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.railRow}>
          {list.map((creator, i) => (
            <CreatorCard key={creator.userId} creator={creator} index={i} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/* ----------------------------------------------------------- spotlight ---- */

/** This week's Spotlight: one creator, their work large, and a way in. */
export function SpotlightCard({ width }: { width: number }) {
  const spotlight = useSpotlight();
  const data = spotlight.data;
  const height = Math.round(width * 1.18);

  if (spotlight.isPending) return <Skeleton width={width} height={height} radius={24} />;
  if (!data) return null;
  return <SpotlightBody width={width} height={height} spotlight={data} />;
}

function SpotlightBody({
  width,
  height,
  spotlight,
}: {
  width: number;
  height: number;
  spotlight: NonNullable<ReturnType<typeof useSpotlight>["data"]>;
}) {
  const { creator, work } = spotlight;
  const { following, toggle } = useCreatorFollow(creator);
  const piece = work ?? creator.featuredMedia[0] ?? null;
  const cta = piece?.kind === "audio" ? "Listen" : piece?.kind === "video" ? "Watch" : "See the work";

  return (
    <PressableScale
      accessibilityLabel={`Spotlight, ${spotlight.week}. ${creator.user.displayName}. ${spotlight.headline}`}
      onPress={() => openWork(creator, piece)}
      style={[styles.spot, { width, height }]}
    >
      {piece ? (
        <FeaturedThumb work={piece} width={width} height={height} radius={0} accent={creator.user.avatarColor} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: creator.user.avatarColor }]} />
      )}
      <View style={styles.spotShade} pointerEvents="none" />
      <View style={styles.spotTop}>
        <View style={styles.spotPill}>
          <Icon icon={SparklesIcon} size={14} color={ORANGE} strokeWidth={2} />
          <Text maxFontSizeMultiplier={1.3} style={styles.spotPillText}>
            Spotlight · {spotlight.week}
          </Text>
        </View>
      </View>
      <View style={styles.spotBottom}>
        <Text style={styles.spotHeadline}>{spotlight.headline}</Text>
        <Text numberOfLines={2} style={styles.spotBlurb}>
          {spotlight.blurb}
        </Text>
        <View style={styles.spotFoot}>
          <PinAvatar
            name={creator.user.displayName}
            color={creator.user.avatarColor}
            url={creator.user.avatarUrl}
            size={34}
          />
          <View style={{ flex: 1 }}>
            <View style={styles.nameRow}>
              <Text numberOfLines={1} style={styles.spotName}>
                {creator.user.displayName}
              </Text>
              {creator.verified ? <CreatorBadge size={15} /> : null}
            </View>
            <Text numberOfLines={1} style={styles.spotMeta}>
              {creator.crafts.map((c) => CRAFT_LABEL[c]).join(" · ")}
              {creator.followerCount ? ` · ${formatCount(creator.followerCount)} followers` : ""}
            </Text>
          </View>
        </View>
        <View style={styles.spotActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cta}
            onPress={() => openWork(creator, piece)}
            style={({ pressed }) => [styles.spotCta, pressed && { opacity: 0.8 }]}
          >
            {piece?.kind === "audio" || piece?.kind === "video" ? (
              <Icon icon={PlayIcon} size={16} color="#111" filled strokeWidth={2} />
            ) : null}
            <Text style={styles.spotCtaText}>{cta}</Text>
          </Pressable>
          <FollowButton following={following} name={creator.user.displayName} onPress={toggle} />
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  follow: {
    minWidth: 92,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 999,
    borderCurve: "continuous",
  },
  followBase: { borderRadius: 999, borderCurve: "continuous", backgroundColor: pin.fill },
  followOrange: { borderRadius: 999, borderCurve: "continuous", backgroundColor: ORANGE },
  followLabel: { color: pin.text, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
  burst: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  burstDot: { position: "absolute", width: 6, height: 6, borderRadius: 3 },
  thumb: { overflow: "hidden", backgroundColor: "#000000", borderCurve: "continuous" },
  thumbBadge: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  lyricThumb: { padding: 12, justifyContent: "center" },
  lyricThumbText: { color: "#FBEFE6", fontFamily: SERIF, fontStyle: "italic", lineHeight: 20 },
  craft: {
    height: 26,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: pin.fill,
  },
  craftDot: { width: 7, height: 7, borderRadius: 4 },
  craftLabel: { color: pin.text, fontSize: 13, fontWeight: "500" },
  railHead: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 12, gap: 2 },
  railTitle: { color: pin.text, fontSize: 17, fontWeight: "500" },
  railMeta: { color: pin.muted, fontSize: 13 },
  railRow: { flexDirection: "row", gap: 10, paddingHorizontal: 16 },
  card: {
    width: CARD,
    borderRadius: 20,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.card,
  },
  newTag: {
    position: "absolute",
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  newTagText: { color: "#FFD3BD", fontSize: 12, fontWeight: "600" },
  cardAvatar: {
    position: "absolute",
    left: 12,
    bottom: -22,
    borderRadius: 25,
    borderWidth: 3,
    borderColor: pin.card,
  },
  cardBody: { padding: 12, paddingTop: 28, gap: 7 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  cardName: { flexShrink: 1, color: pin.text, fontSize: 15, fontWeight: "600" },
  cardTagline: { color: pin.muted, fontSize: 13, lineHeight: 17, minHeight: 34 },
  spot: {
    borderRadius: 24,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.card,
  },
  spotShade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    experimental_backgroundImage:
      "linear-gradient(to bottom, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0.55) 55%, rgba(0,0,0,0.92) 100%)",
  },
  spotTop: { position: "absolute", top: 14, left: 14, right: 14, flexDirection: "row" },
  spotPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  spotPillText: { color: pin.text, fontSize: 12, fontWeight: "600" },
  spotBottom: { position: "absolute", left: 16, right: 16, bottom: 16, gap: 10 },
  spotHeadline: { color: pin.text, fontSize: 26, lineHeight: 30, fontWeight: "600", letterSpacing: -0.5 },
  spotBlurb: { color: "rgba(255,255,255,0.85)", fontSize: 15, lineHeight: 20 },
  spotFoot: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  spotName: { flexShrink: 1, color: pin.text, fontSize: 15, fontWeight: "600" },
  spotMeta: { color: "rgba(255,255,255,0.7)", fontSize: 12, marginTop: 1 },
  spotActions: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  spotCta: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: "#FFFFFF",
  },
  spotCtaText: { color: "#111111", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
});
