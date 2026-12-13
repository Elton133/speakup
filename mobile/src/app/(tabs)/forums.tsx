import { Add01Icon } from "@hugeicons/core-free-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { CreatorBadge } from "@/components/creator-badge";
import { FollowButton } from "@/components/creators-rail";
import { GlassSurface } from "@/components/glass-surface";
import { LiveCount, LiveDot } from "@/components/live-dot";
import { Chip, HeaderIcon, PinAvatar } from "@/components/pin-ui";
import { EmptyState, ListState, Skeleton } from "@/components/screen-state";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { errorText, useToast } from "@/components/toast";
import { useTabBarScroll } from "@/components/tab-bar-scroll";
import {
  flattenForums,
  useForumCategories,
  useForums,
  useLiveForums,
  useMyForums,
  type Forum,
} from "@/api/forums";
import {
  CHANNEL_KIND_LABEL,
  flattenChannels,
  flattenUpdates,
  useChannels,
  useFollowingUpdates,
  useToggleChannelFollow,
  type BroadcastChannel,
  type ChannelUpdate,
} from "@/api/channels";
import { formatCount } from "@/lib/format";
import { EASE_IN_OUT, motionDuration } from "@/theme/motion";
import { pin } from "@/theme/pin";
import { ChannelAvatar, ChannelAvatarRow, UpdateCard, UpdateCommentsSheet } from "../channel/[id]";

/* --------------------------------------------------------------- parts ---- */

function membersLabel(count: number) {
  return `${formatCount(count)} ${count === 1 ? "member" : "members"}`;
}

/** A forum's colour as a rounded badge with its initial in the wordmark font. */
function ForumBadge({ color, name, size }: { color: string; name: string; size: number }) {
  return (
    <View style={[styles.forumBadge, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: color }]}>
      <Text maxFontSizeMultiplier={1} style={[styles.forumBadgeText, { fontSize: size * 0.52 }]}>
        {name.trim().charAt(0).toLowerCase()}
      </Text>
    </View>
  );
}

function talkingLabel(count: number) {
  return count > 0 ? `, ${formatCount(count)} talking now` : "";
}

/** Straight into the busiest channel when there is one. */
function openLive(forum: Forum) {
  if (forum.liveChannelId) {
    router.push({
      pathname: "/forum/[id]/channel/[channelId]",
      params: { id: forum.id, channelId: forum.liveChannelId },
    });
  } else {
    router.push({ pathname: "/forum/[id]", params: { id: forum.id } });
  }
}

function LiveForumCard({ forum }: { forum: Forum }) {
  const channel = forum.channels.find((c) => c.id === forum.liveChannelId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${forum.name}${talkingLabel(forum.activeNow)}${channel ? `, in #${channel.name}` : ""}`}
      accessibilityHint="Opens the conversation"
      onPress={() => openLive(forum)}
      style={({ pressed }) => [styles.live, pressed && { opacity: 0.8 }]}
    >
      <View style={[styles.liveBadge, { backgroundColor: forum.color }]}>
        <Text maxFontSizeMultiplier={1} style={styles.liveInitial}>
          {forum.name.charAt(0).toUpperCase()}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={1} style={styles.liveName}>
          {forum.name}
        </Text>
        <LiveCount count={forum.activeNow} />
        {channel ? (
          <Text numberOfLines={1} style={styles.meta}>
            in #{channel.name}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function MyForumCard({ forum }: { forum: Forum }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${forum.name}, ${membersLabel(forum.memberCount)}${talkingLabel(forum.activeNow)}`}
      onPress={() => router.push({ pathname: "/forum/[id]", params: { id: forum.id } })}
      style={({ pressed }) => [styles.mine, pressed && { opacity: 0.8 }]}
    >
      <View style={styles.mineBody}>
        <ForumBadge color={forum.color} name={forum.name} size={34} />
        <Text numberOfLines={2} style={styles.mineName}>
          {forum.name}
        </Text>
        {forum.activeNow > 0 ? (
          <View style={styles.mineLive}>
            <LiveDot size={6} />
            <Text numberOfLines={1} style={styles.meta}>
              {formatCount(forum.activeNow)} here
            </Text>
          </View>
        ) : (
          <Text numberOfLines={1} style={styles.meta}>
            {forum.channels.length} {forum.channels.length === 1 ? "channel" : "channels"}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

function ForumCard({ forum, categoryName }: { forum: Forum; categoryName?: string }) {
  const leaders = forum.moderators.slice(0, 3);
  const role =
    forum.viewerRole === "owner" ? "You lead this" : forum.viewerRole === "moderator" ? "Moderator" : forum.viewerRole ? "Joined" : null;
  const owner = forum.moderators.find((m) => m.role === "owner") ?? forum.moderators[0];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${forum.name}. ${forum.description}. ${membersLabel(forum.memberCount)}${talkingLabel(forum.activeNow)}`}
      onPress={() => router.push({ pathname: "/forum/[id]", params: { id: forum.id } })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.cardBody}>
        <View style={styles.cardHead}>
          <ForumBadge color={forum.color} name={forum.name} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={2} style={styles.cardName}>
              {forum.name}
            </Text>
            <Text numberOfLines={1} style={styles.meta}>
              {[categoryName, owner ? `led by ${owner.displayName}` : null].filter(Boolean).join(" · ")}
            </Text>
          </View>
          {role ? (
            <View style={styles.rolePill}>
              <Text maxFontSizeMultiplier={1.3} style={styles.rolePillText}>
                {role}
              </Text>
            </View>
          ) : null}
        </View>
        {forum.description ? (
          <Text numberOfLines={2} style={styles.cardDescription}>
            {forum.description}
          </Text>
        ) : null}
        <LiveCount count={forum.activeNow} style={{ marginTop: 2 }} />
        <View style={styles.cardFoot}>
          {leaders.length ? (
            <View style={styles.leaders}>
              <View style={{ flexDirection: "row" }}>
                {leaders.map((person, i) => (
                  <View key={person.id} style={[styles.stacked, i > 0 && { marginLeft: -8 }]}>
                    <PinAvatar
                      name={person.displayName}
                      color={person.avatarColor}
                      url={person.avatarUrl}
                      size={24}
                    />
                  </View>
                ))}
              </View>
              <Text style={styles.meta}>{membersLabel(forum.memberCount)}</Text>
            </View>
          ) : (
            <Text style={styles.meta}>{membersLabel(forum.memberCount)}</Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

function CardSkeleton() {
  return (
    <View style={{ gap: 12, paddingHorizontal: 16 }}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} height={190} radius={24} />
      ))}
    </View>
  );
}

/* -------------------------------------------------------------- screen ---- */

function ForumsView({ top }: { top: ReactElement }) {
  const insets = useSafeAreaInsets();
  const reportScroll = useTabBarScroll();
  const [category, setCategory] = useState<string | null>(null);

  const categories = useForumCategories();
  const mine = useMyForums();
  const live = useLiveForums();
  const forums = useForums(category);
  const list = flattenForums(forums.data);

  const categoryNames = useMemo(
    () => new Map((categories.data ?? []).map((c) => [c.id, c.name])),
    [categories.data],
  );

  const header = (
    <View>
      {top}

      {live.data?.length ? (
        <View style={{ paddingBottom: 20 }}>
          <View style={styles.liveHeading}>
            <LiveDot />
            <Text accessibilityRole="header" style={styles.liveTitle}>
              Live now
            </Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.mineRow}
          >
            {live.data.slice(0, 8).map((forum) => (
              <LiveForumCard key={forum.id} forum={forum} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Chip label="All" active={category === null} onPress={() => setCategory(null)} />
        {(categories.data ?? []).map((c) => (
          <Chip key={c.id} label={c.name} active={category === c.id} onPress={() => setCategory(c.id)} />
        ))}
      </ScrollView>

      {mine.data?.length ? (
        <View>
          <Text accessibilityRole="header" style={styles.section}>
            Your forums
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.mineRow}
          >
            {mine.data.map((forum) => (
              <MyForumCard key={forum.id} forum={forum} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <Text accessibilityRole="header" style={styles.section}>
        {category ? (categoryNames.get(category) ?? "Forums") : "All forums"}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <FlatList
        data={list}
        keyExtractor={(forum) => forum.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <View style={{ paddingHorizontal: 16 }}>
            <ForumCard forum={item} categoryName={category ? undefined : categoryNames.get(item.categoryId)} />
          </View>
        )}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListEmptyComponent={
          <ListState
            isLoading={forums.isPending}
            error={forums.error}
            onRetry={forums.refetch}
            skeleton={<CardSkeleton />}
            empty={
              <EmptyState
                title="No forums here yet"
                detail="Start one and invite people who care about the same things."
                actionLabel="Start a forum"
                onAction={() => router.push("/forum/new")}
              />
            }
          />
        }
        onEndReached={() => {
          if (forums.hasNextPage && !forums.isFetchingNextPage) forums.fetchNextPage();
        }}
        onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom + 16 }}
      />
    </View>
  );
}

/* ------------------------------------------------------------ channels ---- */

type Segment = "forums" | "channels";
const SEGMENTS: { key: Segment; label: string }[] = [
  { key: "forums", label: "Forums" },
  { key: "channels", label: "Channels" },
];

/** Forums | Channels, on glass, with a lighter pill that glides between them. */
function SegmentedControl({ value, onChange }: { value: Segment; onChange: (next: Segment) => void }) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = SEGMENTS.findIndex((s) => s.key === value);
  const x = useSharedValue(index);

  useEffect(() => {
    x.set(reduced ? index : withTiming(index, { duration: motionDuration.travel, easing: EASE_IN_OUT }));
  }, [index, reduced, x]);

  const segment = width ? (width - 8) / SEGMENTS.length : 0;
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * segment }] }));

  return (
    <View style={cs.segmentWrap}>
      <GlassSurface style={cs.segment}>
        <View
          accessibilityRole="tablist"
          style={cs.segmentInner}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        >
          {segment ? <Animated.View style={[cs.indicator, { width: segment }, indicator]} /> : null}
          {SEGMENTS.map((s) => {
            const on = s.key === value;
            return (
              <Pressable
                key={s.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={s.label}
                onPress={() => {
                  if (on) return;
                  Haptics.selectionAsync().catch(() => undefined);
                  onChange(s.key);
                }}
                style={cs.segmentItem}
              >
                <Text style={[cs.segmentLabel, !on && { color: pin.muted }]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>
    </View>
  );
}

function DiscoverChannelCard({ channel }: { channel: BroadcastChannel }) {
  const toast = useToast();
  const follow = useToggleChannelFollow();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${channel.name}, ${CHANNEL_KIND_LABEL[channel.kind]} channel, ${formatCount(channel.followerCount)} followers`}
      onPress={() => router.push({ pathname: "/channel/[id]", params: { id: channel.id } })}
      style={({ pressed }) => [cs.discover, pressed && { opacity: 0.85 }]}
    >
      <View style={{ height: 78, backgroundColor: channel.color }}>
        {channel.coverUrl ? (
          <Image source={{ uri: channel.coverUrl }} alt="" contentFit="cover" transition={150} style={StyleSheet.absoluteFill} />
        ) : (
          <View style={[styles.glow, { width: 160, height: 160, borderRadius: 80 }]} />
        )}
      </View>
      <View style={cs.discoverBody}>
        <View style={cs.discoverAvatar}>
          <ChannelAvatar channel={channel} size={46} />
        </View>
        <View style={cs.nameRow}>
          <Text numberOfLines={1} style={cs.discoverName}>
            {channel.name}
          </Text>
          {channel.verified ? <CreatorBadge size={15} shimmer={false} /> : null}
        </View>
        <Text numberOfLines={1} style={styles.meta}>
          {CHANNEL_KIND_LABEL[channel.kind]} · {formatCount(channel.followerCount)} followers
        </Text>
        <Text numberOfLines={2} style={cs.discoverDescription}>
          {channel.description}
        </Text>
        <FollowButton
          compact
          following={channel.viewerFollowing}
          name={channel.name}
          style={{ alignSelf: "flex-start", marginTop: 4 }}
          onPress={() =>
            follow.mutate(
              { channelId: channel.id, on: !channel.viewerFollowing },
              {
                onError: (error) =>
                  toast({ title: "Could not update follow", detail: errorText(error), tone: "error" }),
              },
            )
          }
        />
      </View>
    </Pressable>
  );
}

function ChannelsView({ top }: { top: ReactElement }) {
  const insets = useSafeAreaInsets();
  const reportScroll = useTabBarScroll();
  const following = useChannels("following");
  const discover = useChannels("discover");
  const feed = useFollowingUpdates();
  const updates = flattenUpdates(feed.data);
  const followed = flattenChannels(following.data);
  const suggestions = flattenChannels(discover.data).filter((c) => !c.viewerFollowing);
  const [commentsFor, setCommentsFor] = useState<ChannelUpdate | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const openUpdate = commentsFor ? (updates.find((u) => u.id === commentsFor.id) ?? commentsFor) : null;

  const header = (
    <View>
      {top}
      {followed.length ? (
        <View style={{ paddingTop: 4, paddingBottom: 8 }}>
          <ChannelAvatarRow channels={followed} />
        </View>
      ) : null}

      {discover.isPending ? (
        <View style={[styles.mineRow, { flexDirection: "row", paddingTop: 16 }]}>
          {[0, 1].map((i) => (
            <Skeleton key={i} width={232} height={250} radius={22} />
          ))}
        </View>
      ) : suggestions.length ? (
        <View>
          <Text accessibilityRole="header" style={styles.section}>
            Discover channels
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mineRow}>
            {suggestions.map((channel) => (
              <DiscoverChannelCard key={channel.id} channel={channel} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <Text accessibilityRole="header" style={styles.section}>
        Following
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <FlatList
        data={updates}
        keyExtractor={(u) => u.id}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => (
          <UpdateCard
            update={item}
            showChannel
            index={index}
            onComments={(u) => {
              setCommentsFor(u);
              setCommentsOpen(true);
            }}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListEmptyComponent={
          <ListState
            isLoading={feed.isPending}
            error={feed.error}
            onRetry={feed.refetch}
            skeleton={<CardSkeleton />}
            empty={
              <EmptyState
                title="No updates yet"
                detail="Follow a channel above and its updates land here, newest first."
              />
            }
          />
        }
        refreshing={feed.isRefetching}
        onRefresh={() => {
          feed.refetch();
          discover.refetch();
          following.refetch();
        }}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
        }}
        onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom + 16 }}
      />
      <UpdateCommentsSheet update={openUpdate} visible={commentsOpen} onClose={() => setCommentsOpen(false)} />
    </View>
  );
}

/* -------------------------------------------------------------- screen ---- */

/** The community tab: group conversation (Forums) and broadcasts (Channels). */
export default function ForumsScreen() {
  const insets = useSafeAreaInsets();
  const [segment, setSegment] = useState<Segment>("forums");
  const channels = segment === "channels";

  const top = (
    <View>
      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <Text accessibilityRole="header" style={styles.title}>
          {channels ? "Channels" : "Forums"}
        </Text>
        <HeaderIcon
          icon={Add01Icon}
          label={channels ? "Start a channel" : "Start a forum"}
          onPress={() => router.push(channels ? "/channel/new" : "/forum/new")}
        />
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
        <SegmentedControl value={segment} onChange={setSegment} />
      </View>
    </View>
  );

  return channels ? <ChannelsView top={top} /> : <ForumsView top={top} />;
}

const cs = StyleSheet.create({
  segmentWrap: { height: 44 },
  segment: { flex: 1, borderRadius: 16 },
  segmentInner: { flex: 1, flexDirection: "row", padding: 4 },
  indicator: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  segmentItem: { flex: 1, alignItems: "center", justifyContent: "center" },
  segmentLabel: { color: pin.text, fontSize: 15, fontWeight: "600" },
  discover: {
    width: 232,
    borderRadius: 22,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.card,
  },
  discoverBody: { paddingHorizontal: 14, paddingBottom: 14, gap: 4 },
  discoverAvatar: {
    marginTop: -24,
    marginBottom: 4,
    alignSelf: "flex-start",
    padding: 3,
    borderRadius: 18,
    backgroundColor: pin.card,
  },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  discoverName: { flexShrink: 1, color: pin.text, fontSize: 16, fontWeight: "600" },
  discoverDescription: { color: pin.text, opacity: 0.85, fontSize: 14, lineHeight: 19, minHeight: 38 },
});

const styles = StyleSheet.create({
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  title: { color: pin.text, fontSize: 28, fontWeight: "600" },
  chips: { gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
  section: {
    color: pin.text,
    fontSize: 18,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 12,
  },
  mineRow: { gap: 10, paddingHorizontal: 16 },
  mineLive: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
  },
  liveTitle: { color: pin.text, fontSize: 18, fontWeight: "600" },
  live: {
    width: 236,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: pin.card,
    borderWidth: 1,
    borderColor: "rgba(236,88,0,0.28)",
  },
  liveBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  liveInitial: { color: "#fff", fontSize: 20, fontWeight: "600" },
  liveName: { color: pin.text, fontSize: 15, fontWeight: "600" },
  mine: {
    width: 150,
    borderRadius: 16,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.card,
  },
  mineBody: { padding: 12, gap: 6, minHeight: 112 },
  mineName: { color: pin.text, fontSize: 15, fontWeight: "600", lineHeight: 20 },
  meta: { color: pin.muted, fontSize: 13 },
  glow: {
    position: "absolute",
    top: -40,
    right: -30,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  forumBadge: { alignItems: "center", justifyContent: "center", borderCurve: "continuous" },
  forumBadgeText: { color: "#fff", fontFamily: "TitanOne", includeFontPadding: false },
  card: {
    borderRadius: 22,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.08)",
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 2 },
  rolePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(236,88,0,0.14)",
  },
  rolePillText: { color: "#EC5800", fontSize: 12, fontWeight: "700" },
  cardBody: { padding: 16, gap: 8 },
  cardName: { color: pin.text, fontSize: 18, fontWeight: "600", lineHeight: 23 },
  cardDescription: { color: pin.text, opacity: 0.85, fontSize: 15, lineHeight: 21 },
  cardFoot: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  leaders: { flexDirection: "row", alignItems: "center", gap: 8 },
  stacked: { borderRadius: 14, borderWidth: 2, borderColor: pin.card },
});
