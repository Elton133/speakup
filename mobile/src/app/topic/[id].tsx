import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PostActionsSheet } from "@/components/home-sheets";
import { PinGrid } from "@/components/pin-grid";
import { Chip, PinHeader } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { flattenPages, useTopicPosts } from "@/api/posts";
import type { ApiPost } from "@/api/types";
import { topics } from "@/data/mock-social";
import { topicImage } from "@/data/topic-images";
import { pin, pinRadius } from "@/theme/pin";

const ORANGE = "#EC5800";
const tabs = ["Top", "Latest", "Media", "People"] as const;

export default function TopicScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const topic = topics.find((item) => item.id === id) ?? topics[0];
  const [followed, setFollowed] = useState(false);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Top");
  // Posts carry a free-text topic, so the topic name is the filter.
  const feed = useTopicPosts(topic.name);
  const rows = flattenPages(feed.data);
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsPost: ApiPost | null = rows.find((p) => p.id === actionsFor) ?? null;

  const header = (
    <View>
      <PinHeader title={topic.name} />

      <View style={styles.cover}>
        <Image
          source={{ uri: topicImage(topic.name) }}
          alt=""
          contentFit="cover"
          transition={200}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.shade} />
        <Text accessibilityRole="header" style={styles.coverTitle}>
          {topic.name}
        </Text>
        <Text style={styles.coverMeta}>
          {topic.followers} followers · {topic.postsToday} posts today
        </Text>
      </View>

      <View style={styles.intro}>
        <Text style={styles.detail}>
          Scripture, lived experience and honest conversations helping people grow in faith.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={followed ? "Following topic" : "Follow topic"}
          accessibilityState={{ selected: followed }}
          onPress={() => {
            setFollowed((value) => !value);
            Haptics.selectionAsync();
          }}
          style={({ pressed }) => [
            styles.follow,
            { backgroundColor: followed ? pin.fill : ORANGE },
            pressed && { opacity: 0.75 },
          ]}
        >
          <Text style={styles.followLabel}>{followed ? "Following" : "Follow"}</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {tabs.map((item) => (
          <Chip key={item} label={item} active={tab === item} onPress={() => setTab(item)} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinGrid
        posts={tab === "People" ? [] : rows}
        header={header}
        onMore={(post) => {
          setActionsFor(post.id);
          setActionsOpen(true);
        }}
        bottomInset={insets.bottom + 32}
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onRefresh={feed.refetch}
        loadingMore={feed.isFetchingNextPage}
        onEndReached={() => {
          if (tab !== "People" && feed.hasNextPage && !feed.isFetchingNextPage)
            feed.fetchNextPage();
        }}
        empty={
          tab === "People" ? (
            <View style={{ padding: 40, alignItems: "center" }}>
              <Text style={[styles.detail, { flex: 0, textAlign: "center" }]}>
                Thoughtful voices in this faith topic will appear here.
              </Text>
            </View>
          ) : (
            <ListState
              isLoading={feed.isPending}
              error={feed.error}
              onRetry={feed.refetch}
              empty={
                <EmptyState
                  title={`Nothing under ${topic.name} yet`}
                  detail="Post with this topic and it will show up here."
                />
              }
            />
          )
        }
      />
      <PostActionsSheet
        post={actionsPost}
        visible={actionsOpen}
        onClose={() => setActionsOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    height: 168,
    marginHorizontal: 16,
    padding: 20,
    justifyContent: "flex-end",
    gap: 4,
    borderRadius: pinRadius.card,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: pin.fill,
  },
  shade: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  coverTitle: { color: pin.text, fontSize: 28, lineHeight: 34, fontWeight: "600" },
  coverMeta: { color: pin.text, fontSize: 13, fontWeight: "500", opacity: 0.85 },
  intro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  detail: { flex: 1, color: pin.muted, fontSize: 15, lineHeight: 21, textAlign: "left" },
  follow: {
    height: 40,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
  },
  followLabel: { color: pin.text, fontSize: 16, fontWeight: "600" },
  chips: { gap: 6, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 14 },
});
