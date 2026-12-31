import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PostActionsSheet } from "@/components/home-sheets";
import { PinGrid } from "@/components/pin-grid";
import { PinHeader } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { errorText, useToast } from "@/components/toast";
import { interestKey, MAX_INTERESTS, useFeedSettings, useToggleInterest } from "@/api/feed";
import { flattenPages, useTopicPosts } from "@/api/posts";
import type { ApiPost } from "@/api/types";
import { TOPIC_BLURBS, topicFromSlug } from "@/data/topics";
import { topicImage } from "@/data/topic-images";
import { pin, pinRadius } from "@/theme/pin";
import { usePullRefresh } from "@/hooks/use-pull-refresh";

const ORANGE = "#EC5800";

/**
 * One of the twenty topics. Follow saves it to the person's interests, which
 * the For You feed leans on.
 */
export default function TopicScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  // An unknown id still gets a page: posts carry free-text topics, so show
  // whatever was asked for rather than a dead end.
  const known = topicFromSlug(id);
  const name = known ?? id ?? "";
  const blurb = known ? TOPIC_BLURBS[known] : "Conversations tagged with this topic.";

  const settings = useFeedSettings();
  const toggle = useToggleInterest();
  const interests = settings.data?.interests ?? [];
  const followed = interests.includes(interestKey(name));

  const feed = useTopicPosts(name);

  const pull = usePullRefresh(feed.refetch);
  const rows = flattenPages(feed.data);
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsPost: ApiPost | null = rows.find((p) => p.id === actionsFor) ?? null;

  const onFollow = () => {
    if (!followed && interests.length >= MAX_INTERESTS) {
      toast({
        title: `You can follow up to ${MAX_INTERESTS} topics`,
        detail: "Unfollow one to make room.",
        tone: "error",
      });
      return;
    }
    Haptics.selectionAsync();
    toggle.mutate(
      { topic: name, on: !followed },
      {
        onError: (e) =>
          toast({ title: "Couldn't update topics", detail: errorText(e), tone: "error" }),
      },
    );
  };

  const header = (
    <View>
      <PinHeader title={name} />

      <View style={styles.cover}>
        <Image
          source={{ uri: topicImage(name) }}
          alt=""
          contentFit="cover"
          transition={200}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.shade} />
        <Text accessibilityRole="header" style={styles.coverTitle}>
          {name}
        </Text>
      </View>

      <View style={styles.intro}>
        <Text style={styles.detail}>{blurb}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={followed ? `Unfollow ${name}` : `Follow ${name}`}
          accessibilityState={{ selected: followed, disabled: settings.isPending || toggle.isPending }}
          disabled={settings.isPending || toggle.isPending}
          onPress={onFollow}
          style={({ pressed }) => [
            styles.follow,
            { backgroundColor: followed ? pin.fill : ORANGE },
            (pressed || toggle.isPending) && { opacity: 0.75 },
          ]}
        >
          <Text style={styles.followLabel}>{followed ? "Following" : "Follow"}</Text>
        </Pressable>
      </View>
      <View style={{ height: 18 }} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinGrid
        posts={rows}
        header={header}
        onMore={(post) => {
          setActionsFor(post.id);
          setActionsOpen(true);
        }}
        bottomInset={insets.bottom + 32}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        loadingMore={feed.isFetchingNextPage}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
        }}
        empty={
          <ListState
            isLoading={feed.isPending}
            error={feed.error}
            onRetry={feed.refetch}
            empty={
              <EmptyState
                title={`Nothing in ${name} yet`}
                detail="Start the first conversation here."
              />
            }
          />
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
  intro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  detail: { flex: 1, color: pin.muted, fontSize: 15, lineHeight: 21 },
  follow: {
    height: 40,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    borderCurve: "continuous",
  },
  followLabel: { color: pin.text, fontFamily: "TitanOne", fontSize: 16, lineHeight: 21 },
});
