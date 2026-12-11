import { Add01Icon, BubbleChatIcon, Refresh01Icon } from "@hugeicons/core-free-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";
import { GRID_EDGE, GRID_GAP, PinGrid } from "@/components/pin-grid";
import { TodayLightCard } from "@/components/today-light-card";
import { TodayQuestionCard } from "@/components/today-question-card";
import { CaughtUp } from "@/components/caught-up";
import { MomentsRow } from "@/components/moments-row";
import { CreatorsRail } from "@/components/creators-rail";
import { CreateSheet, PostActionsSheet } from "@/components/home-sheets";
import { EmptyState, ListState } from "@/components/screen-state";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { flattenPages, useExplore } from "@/api/posts";
import type { ApiPost, PostPage } from "@/api/types";
import { useHiddenPosts } from "@/api/feedback";
import { api } from "@/lib/api-client";
import { pin } from "@/theme/pin";

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const column = (width - GRID_EDGE * 2 - GRID_GAP) / 2;
  const feed = useExplore();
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
        lead={[
          <TodayLightCard key="light" width={column} />,
          <TodayQuestionCard key="question" width={column} />,
        ]}
        footer={<CaughtUp onExplore={() => router.push("/search")} />}
        onMore={(post) => {
          setActionsFor(post.id);
          setActionsOpen(true);
        }}
        bottomInset={TAB_BAR_SPACE + insets.bottom}
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onRefresh={feed.refetch}
        loadingMore={feed.isFetchingNextPage}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
        }}
        header={
          <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
            <View style={styles.brand}>
              <BrandMark size={34} />
            </View>
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Create"
                hitSlop={10}
                onPress={() => setCreating(true)}
              >
                <Icon icon={Add01Icon} size={28} color={pin.text} strokeWidth={1.5} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Inbox"
                hitSlop={10}
                onPress={() => router.push("/messages")}
              >
                <Icon icon={BubbleChatIcon} size={26} color={pin.text} strokeWidth={1.5} />
              </Pressable>
            </View>
          </View>
        }
        // Moments sit between the header and the cards.
        subheader={
          // The rail ends flush with its cards; this gap separates it from the feed.
          <View style={{ paddingBottom: 20 }}>
            <MomentsRow />
            <CreatorsRail />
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
    paddingBottom: 18,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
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
  actions: { flexDirection: "row", alignItems: "center", gap: 22, paddingRight: 4 },
});
