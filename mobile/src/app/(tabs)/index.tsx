import { Add01Icon, BubbleChatIcon, Refresh01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { UnionCircleIcon } from "@/components/custom-icons";
import { GRID_EDGE, GRID_GAP, PinGrid } from "@/components/pin-grid";
import { TodayLightCard } from "@/components/today-light-card";
import { TodayQuestionCard } from "@/components/today-question-card";
import { MomentsRow } from "@/components/moments-row";
import { LiveRooms } from "@/components/live-rooms";
import { CreateSheet, PostActionsSheet } from "@/components/home-sheets";
import { EmptyState, ListState } from "@/components/screen-state";
import { LiveStrip } from "@/components/live-strip";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { flattenPages, useFeed, useTopicPosts } from "@/api/posts";
import { TOPICS } from "@/data/topics";
import * as Haptics from "expo-haptics";
import type { ApiPost, PostPage } from "@/api/types";
import { useHiddenPosts } from "@/api/feedback";
import { api } from "@/lib/api-client";
import { pin } from "@/theme/pin";
import { usePullRefresh } from "@/hooks/use-pull-refresh";

/**
 * Topics: the ranked feed ("For you", where the algorithm picks) and every
 * topic in one place. The top bar holds Rooms, Circles and posting.
 */
export default function TopicsScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const column = (width - GRID_EDGE * 2 - GRID_GAP) / 2;
  const [topic, setTopic] = useState<string | null>(null);
  const forYou = useFeed(!topic);
  const byTopic = useTopicPosts(topic ?? undefined);
  const feed = topic ? byTopic : forYou;
  const pull = usePullRefresh(feed.refetch);
  const hidden = useHiddenPosts();
  const posts = flattenPages(feed.data).filter((p) => !hidden.has(p.id));
  const scrollRef = useRef<ScrollView>(null);

  // "Refresh feed": look for a newer post than the one at the top, once a
  // minute, without disturbing what is on screen. Only the newest id is fetched.
  const newest = useQuery({
    queryKey: ["feed-check"],
    queryFn: () => api<PostPage>("/posts/explore", { params: { limit: 1 } }),
    refetchInterval: 60_000,
    enabled: posts.length > 0,
  });
  const latestId = newest.data?.posts[0]?.id;
  const [seenLatest, setSeenLatest] = useState<string | null>(null);
  const hasNewer =
    Boolean(latestId) &&
    latestId !== seenLatest &&
    !flattenPages(feed.data).some((p) => p.id === latestId);

  function refreshFeed() {
    setSeenLatest(latestId ?? null);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    feed.refetch();
  }
  const [creating, setCreating] = useState(false);
  // Held by id so the sheet always shows the cached post's latest state —
  // a like made in the sheet updates the sheet itself.
  // The id outlives the open flag so the sheet keeps its content while it
  // slides away.
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsPost: ApiPost | null = posts.find((p) => p.id === actionsFor) ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinGrid
        trackViews
        scrollRef={scrollRef}
        posts={posts}
        lead={
          topic
            ? undefined
            : [<TodayQuestionCard key="question" width={column} />]
        }
        onMore={(post) => {
          setActionsFor(post.id);
          setActionsOpen(true);
        }}
        bottomInset={TAB_BAR_SPACE + insets.bottom}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        loadingMore={feed.isFetchingNextPage}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
        }}
        header={
          <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
            {/* Same size and spacing as the Discover and Forooms titles. */}
            <Text accessibilityRole="header" accessibilityLabel="Forooms" style={styles.title}>
              forooms
            </Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Chats" hitSlop={10} onPress={() => router.push("/rooms" as never)}>
                <Icon icon={BubbleChatIcon} size={26} color={pin.text} strokeWidth={1.5} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Circles" hitSlop={10} onPress={() => router.push("/circles")}>
                <Icon icon={UnionCircleIcon} size={26} color={pin.text} strokeWidth={1.5} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Post" hitSlop={10} onPress={() => setCreating(true)}>
                <Icon icon={Add01Icon} size={28} color={pin.text} strokeWidth={1.5} />
              </Pressable>
            </View>
          </View>
        }
        // Moments sit between the header and the cards.
        subheader={
          // The rail ends flush with its cards; this gap separates it from the feed.
          <View style={{ paddingBottom: 20 }}>
            <LiveStrip />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Pressable accessibilityRole="button" accessibilityLabel="Search" style={styles.chip} onPress={() => router.push("/search" as never)}>
                <Icon icon={Search01Icon} size={18} color={pin.text} strokeWidth={1.8} />
              </Pressable>
              {[null, ...TOPICS].map((t) => {
                const on = t === topic;
                return (
                  <Pressable
                    key={t ?? "for-you"}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={[styles.chip, on && styles.chipOn]}
                    onPress={() => {
                      if (!on) Haptics.selectionAsync().catch(() => undefined);
                      setTopic(t);
                      scrollRef.current?.scrollTo({ y: 0, animated: true });
                    }}
                  >
                    <Text style={[styles.chipLabel, on && { color: "#000" }]}>{(t ?? "for you").toLowerCase()}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {topic ? null : (
              <>
                <MomentsRow />
                <LiveRooms />
                {/* Today on forooms leads the feed, full width. */}
                <View style={{ paddingHorizontal: GRID_EDGE, paddingTop: 4 }}>
                  <TodayLightCard width={width - GRID_EDGE * 2} wide />
                </View>
              </>
            )}
          </View>
        }
        empty={
          <ListState
            isLoading={feed.isPending}
            error={feed.error}
            onRetry={feed.refetch}
            empty={
              <EmptyState
                title="Nothing here yet"
                detail="Be the first to say something honest."
                actionLabel="Start a conversation"
                onAction={() => setCreating(true)}
              />
            }
          />
        }
      />

      {hasNewer ? (
        <Animated.View
          entering={FadeInUp.duration(260)}
          exiting={FadeOutUp.duration(200)}
          style={[styles.refreshWrap, { top: insets.top + 64 }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh feed"
            onPress={refreshFeed}
            style={({ pressed }) => [styles.refresh, pressed && { opacity: 0.85 }]}
          >
            <Icon icon={Refresh01Icon} size={22} color={pin.text} strokeWidth={1.8} />
            <Text style={styles.refreshLabel}>Refresh feed</Text>
          </Pressable>
        </Animated.View>
      ) : null}

      <CreateSheet visible={creating} onClose={() => setCreating(false)} />
      <PostActionsSheet
        post={actionsPost}
        visible={actionsOpen}
        onClose={() => setActionsOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  title: { color: pin.text, fontSize: 30, fontFamily: "TitanOne", lineHeight: 38 },
  refreshWrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  refresh: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: "rgba(46,46,43,0.96)",
    boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
  },
  refreshLabel: { color: pin.text, fontSize: 16, fontWeight: "500" },
  actions: { flexDirection: "row", alignItems: "center", gap: 20, paddingRight: 4 },
  chips: { gap: 8, paddingHorizontal: 16, paddingBottom: 16 },
  // Same pills as Activity's filters.
  chip: { height: 36, minWidth: 36, paddingHorizontal: 15, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  chipOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  chipLabel: { color: pin.text, fontSize: 14, fontFamily: "TitanOne", lineHeight: 19 },
});
