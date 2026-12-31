import { Search01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PostActionsSheet } from "@/components/home-sheets";
import { Icon } from "@/components/icon";
import { PinGrid } from "@/components/pin-grid";
import { PinAvatar, PinHeader, SectionTitle } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { useForums } from "@/api/forums";
import { flattenPages, useExplore } from "@/api/posts";
import type { ApiPost } from "@/api/types";
import { useSuggestedPeople, useToggleFollow } from "@/api/users";
import { TOPICS, topicSlug } from "@/data/topics";
import { topicImage } from "@/data/topic-images";
import { formatCount } from "@/lib/format";
import { pin, pinRadius } from "@/theme/pin";
import { usePullRefresh } from "@/hooks/use-pull-refresh";

const ORANGE = "#EC5800";

/**
 * Four ways in: the twenty topics, forums worth joining, people to follow,
 * and the conversations getting the most replies right now.
 */
export default function ExploreScreen() {
  const insets = useSafeAreaInsets();
  const feed = useExplore();
  const posts = flattenPages(feed.data);
  const forums = useForums(null);
  const forumList = (forums.data?.pages[0]?.forums ?? []).slice(0, 8);
  const suggested = useSuggestedPeople();
  const pull = usePullRefresh(() => Promise.all([feed.refetch(), forums.refetch(), suggested.refetch()]));
  const toggle = useToggleFollow();
  const [followed, setFollowed] = useState<Record<string, boolean>>({});

  // Held by id so the sheet shows the cached post's latest state, and outlives
  // the open flag so the sheet keeps its content while it slides away.
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsPost: ApiPost | null = posts.find((p) => p.id === actionsFor) ?? null;

  const header = (
    <View>
      <PinHeader title="explore" />

      <View style={{ paddingHorizontal: 16 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search people, topics and conversations"
          onPress={() => router.push("/search")}
          style={({ pressed }) => [styles.search, pressed && { opacity: 0.7 }]}
        >
          <Icon icon={Search01Icon} size={20} color={pin.text} strokeWidth={1.7} />
          <Text numberOfLines={1} style={styles.searchText}>
            Search people, topics and conversations
          </Text>
        </Pressable>
      </View>

      <SectionTitle>Browse topics</SectionTitle>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.hScroll}
      >
        {TOPICS.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityLabel={`Topic: ${name}`}
            onPress={() =>
              router.push({ pathname: "/topic/[id]", params: { id: topicSlug(name) } })
            }
            style={({ pressed }) => [styles.topic, pressed && { opacity: 0.8 }]}
          >
            <Image
              source={{ uri: topicImage(name) }}
              alt=""
              contentFit="cover"
              transition={200}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.shade} />
            <Text numberOfLines={2} style={styles.topicLabel}>
              {name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {forumList.length > 0 ? (
        <>
          <SectionTitle
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="See all forooms"
                hitSlop={10}
                onPress={() => router.push("/forums")}
              >
                <Text style={styles.link}>See all</Text>
              </Pressable>
            }
          >
            Forooms worth joining
          </SectionTitle>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hScroll}
          >
            {forumList.map((forum) => (
              <Pressable
                key={forum.id}
                accessibilityRole="button"
                accessibilityLabel={`Foroom: ${forum.name}`}
                onPress={() => router.push({ pathname: "/forum/[id]", params: { id: forum.id } })}
                style={({ pressed }) => [styles.forum, pressed && { opacity: 0.85 }]}
              >
                <View style={[styles.forumDot, { backgroundColor: forum.color }]} />
                <View style={{ gap: 6 }}>
                  <Text numberOfLines={2} style={styles.forumName}>
                    {forum.name}
                  </Text>
                  <Text numberOfLines={2} style={styles.caption}>
                    {forum.description}
                  </Text>
                </View>
                <Text style={styles.caption}>
                  {formatCount(forum.memberCount)} members
                  {forum.activeNow > 0 ? ` · ${formatCount(forum.activeNow)} here now` : ""}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}

      {suggested.data && suggested.data.length > 0 ? (
        <>
          <SectionTitle>People to follow</SectionTitle>
          <View style={{ paddingHorizontal: 16, gap: 14 }}>
            {suggested.data.slice(0, 5).map((person) => {
              const on = followed[person.id] ?? false;
              return (
                <View key={person.id} style={styles.person}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${person.displayName}'s profile`}
                    onPress={() =>
                      router.push({ pathname: "/member/[id]", params: { id: person.id } })
                    }
                    style={styles.personMain}
                  >
                    <PinAvatar
                      name={person.displayName}
                      color={person.avatarColor}
                      url={person.avatarUrl}
                      size={46}
                    />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={styles.personName}>
                        {person.displayName}
                      </Text>
                      <Text numberOfLines={1} style={styles.caption}>
                        {person.followedByYourFollows > 0
                          ? `Followed by ${person.followedByYourFollows} you follow`
                          : `@${person.handle}${person.bio ? ` · ${person.bio}` : ""}`}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${on ? "Unfollow" : "Follow"} ${person.displayName}`}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      setFollowed((c) => ({ ...c, [person.id]: !on }));
                      toggle.mutate(
                        { userId: person.id, handle: person.handle, on: !on },
                        { onError: () => setFollowed((c) => ({ ...c, [person.id]: on })) },
                      );
                      Haptics.selectionAsync();
                    }}
                    style={({ pressed }) => [
                      styles.follow,
                      { backgroundColor: on ? pin.fill : ORANGE },
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <Text style={styles.followLabel}>{on ? "Following" : "Follow"}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      <SectionTitle>Hot conversations</SectionTitle>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinGrid
        trackViews
        posts={posts}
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
                title="Nothing here yet"
                detail="Conversations from across forooms will show up here."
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
  search: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: pin.hairline,
  },
  searchText: { flex: 1, color: pin.muted, fontSize: 16 },
  caption: { color: pin.muted, fontSize: 13, lineHeight: 18 },
  link: { color: pin.muted, fontSize: 15, fontWeight: "500" },
  hScroll: { gap: 8, paddingHorizontal: 16 },
  topic: {
    width: 160,
    height: 92,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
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
  topicLabel: { color: pin.text, fontSize: 16, fontWeight: "600", textAlign: "center" },
  forum: {
    width: 180,
    minHeight: 180,
    padding: 16,
    justifyContent: "space-between",
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  forumDot: { width: 36, height: 36, borderRadius: 18 },
  forumName: { color: pin.text, fontSize: 17, lineHeight: 22, fontWeight: "600" },
  person: { flexDirection: "row", alignItems: "center", gap: 12 },
  personMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  personName: { color: pin.text, fontSize: 16, fontWeight: "600" },
  follow: {
    height: 36,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    borderCurve: "continuous",
  },
  followLabel: { color: pin.text, fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
});
