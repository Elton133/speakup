import {
  ArrowRight01Icon,
  Compass01Icon,
  FlashIcon,
  Search01Icon,
  Sun03Icon,
} from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PostActionsSheet } from "@/components/home-sheets";
import { Icon } from "@/components/icon";
import { PinGrid } from "@/components/pin-grid";
import { PinHeader, SectionTitle } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { MockAvatar } from "@/components/social-ui";
import { flattenPages, useExplore } from "@/api/posts";
import type { ApiPost } from "@/api/types";
import { circles, featuredPost, formatCount, people, topics } from "@/data/mock-social";
import { topicImage } from "@/data/topic-images";
import { pin, pinRadius } from "@/theme/pin";

const ORANGE = "#EC5800";

const trends = [
  ["HonestFaith", "12.8K people talking"],
  ["PrayerWorks", "8.4K voices"],
  ["BeyondTheWalls", "6.7K posts"],
] as const;

const DEEPER = [
  {
    href: "/discovery",
    title: "Discover",
    detail: "Four paths deeper than the scroll.",
    icon: Compass01Icon,
  },
  {
    href: "/beyond-walls",
    title: "Beyond the walls",
    detail: "Turning conviction into service.",
    icon: Sun03Icon,
  },
  {
    href: "/today-light",
    title: "Today's light",
    detail: "A short reflection to carry with you.",
    icon: FlashIcon,
  },
] as const;

export default function ExploreScreen() {
  const insets = useSafeAreaInsets();
  const [following, setFollowing] = useState(
    () => new Set(people.filter((person) => person.following).map((person) => person.id)),
  );
  const feed = useExplore();
  const posts = flattenPages(feed.data);
  // Held by id so the sheet shows the cached post's latest state, and outlives
  // the open flag so the sheet keeps its content while it slides away.
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsPost: ApiPost | null = posts.find((p) => p.id === actionsFor) ?? null;

  const header = (
    <View>
      <PinHeader title="Explore" />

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

      {/* Featured conversation */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Hot conversation: ${featuredPost.headline}`}
        onPress={() => router.push({ pathname: "/post/[id]", params: { id: featuredPost.id } })}
        style={({ pressed }) => [styles.featured, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.eyebrow}>Hot conversation</Text>
        <Text style={styles.featuredTitle}>{featuredPost.headline}</Text>
        <View style={styles.featuredFoot}>
          <Text style={styles.caption}>
            {formatCount(featuredPost.views ?? 0)} voices · {featuredPost.topic}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
            <Text style={styles.join}>Join</Text>
            <Icon icon={ArrowRight01Icon} size={18} color={ORANGE} strokeWidth={2} />
          </View>
        </View>
      </Pressable>

      {/* Topics */}
      <SectionTitle>Browse topics</SectionTitle>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.hScroll}
      >
        {topics.map((topic) => (
          <Pressable
            key={topic.id}
            accessibilityRole="button"
            accessibilityLabel={`Topic: ${topic.name}`}
            onPress={() => router.push({ pathname: "/topic/[id]", params: { id: topic.id } })}
            style={({ pressed }) => [styles.topic, pressed && { opacity: 0.8 }]}
          >
            <Image
              source={{ uri: topicImage(topic.name) }}
              alt=""
              contentFit="cover"
              transition={200}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.shade} />
            <Text numberOfLines={2} style={styles.topicLabel}>
              {topic.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Circles */}
      <SectionTitle
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="See all circles"
            hitSlop={10}
            onPress={() => router.push("/forums")}
          >
            <Text style={styles.link}>See all</Text>
          </Pressable>
        }
      >
        Circles for you
      </SectionTitle>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.hScroll}
      >
        {circles.map((circle) => (
          <Pressable
            key={circle.id}
            accessibilityRole="button"
            accessibilityLabel={`Circle: ${circle.name}`}
            onPress={() => router.push("/forums")}
            style={({ pressed }) => [styles.circle, pressed && { opacity: 0.85 }]}
          >
            <View style={[styles.circleDot, { backgroundColor: circle.accent }]} />
            <View style={{ gap: 6 }}>
              <Text numberOfLines={2} style={styles.circleName}>
                {circle.name}
              </Text>
              <Text numberOfLines={2} style={styles.caption}>
                {circle.detail}
              </Text>
            </View>
            <Text style={styles.caption}>{formatCount(circle.members)} members</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* People */}
      <SectionTitle
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View more people"
            hitSlop={10}
            onPress={() => router.push("/connections")}
          >
            <Text style={styles.link}>View more</Text>
          </Pressable>
        }
      >
        People worth hearing
      </SectionTitle>
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        {people.slice(0, 3).map((person) => {
          const on = following.has(person.id);
          return (
            <View key={person.id} style={styles.person}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${person.name}'s profile`}
                onPress={() => router.push({ pathname: "/member/[id]", params: { id: person.id } })}
                style={styles.personMain}
              >
                <MockAvatar person={person} size={46} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.personName}>
                    {person.name}
                  </Text>
                  <Text numberOfLines={1} style={styles.caption}>
                    @{person.handle} · {person.bio}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={on ? "Following" : "Follow"}
                accessibilityState={{ selected: on }}
                onPress={() =>
                  setFollowing((current) => {
                    const next = new Set(current);
                    if (next.has(person.id)) next.delete(person.id);
                    else next.add(person.id);
                    return next;
                  })
                }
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

      {/* Go deeper */}
      <SectionTitle>Go deeper</SectionTitle>
      <View style={styles.group}>
        {DEEPER.map((item, index) => (
          <Pressable
            key={item.href}
            accessibilityRole="button"
            accessibilityLabel={item.title}
            onPress={() => router.push(item.href)}
            style={({ pressed }) => [
              styles.deeperRow,
              index > 0 && styles.rowRule,
              pressed && { opacity: 0.6 },
            ]}
          >
            <View style={styles.deeperIcon}>
              <Icon icon={item.icon} size={20} color={pin.text} strokeWidth={1.6} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.caption}>{item.detail}</Text>
            </View>
            <Icon icon={ArrowRight01Icon} size={20} color={pin.text} strokeWidth={1.8} />
          </Pressable>
        ))}
      </View>

      {/* Trending */}
      <SectionTitle>Trending now</SectionTitle>
      <View style={{ paddingHorizontal: 16 }}>
        {trends.map(([tag, count], index) => (
          <Pressable
            key={tag}
            accessibilityRole="button"
            accessibilityLabel={`Trending: ${tag}`}
            onPress={() => router.push({ pathname: "/search", params: { q: tag } })}
            style={({ pressed }) => [styles.trend, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.trendRank}>{index + 1}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.rowTitle}>#{tag}</Text>
              <Text style={styles.caption}>{count}</Text>
            </View>
            <Icon icon={ArrowRight01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
          </Pressable>
        ))}
      </View>

      <SectionTitle>Faith in everyday life</SectionTitle>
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
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onRefresh={feed.refetch}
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
                detail="Posts from the community will show up here."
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
  featured: {
    marginHorizontal: 16,
    marginTop: 20,
    padding: 20,
    gap: 10,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  eyebrow: { color: ORANGE, fontSize: 13, fontWeight: "600" },
  featuredTitle: { color: pin.text, fontSize: 22, lineHeight: 28, fontWeight: "600" },
  featuredFoot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  join: { color: ORANGE, fontSize: 15, fontWeight: "600" },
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
  topicLabel: { color: pin.text, fontSize: 17, fontWeight: "600", textAlign: "center" },
  circle: {
    width: 180,
    minHeight: 180,
    padding: 16,
    justifyContent: "space-between",
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
  },
  circleDot: { width: 36, height: 36, borderRadius: 18 },
  circleName: { color: pin.text, fontSize: 17, lineHeight: 22, fontWeight: "600" },
  person: { flexDirection: "row", alignItems: "center", gap: 12 },
  personMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  personName: { color: pin.text, fontSize: 16, fontWeight: "600" },
  follow: {
    height: 36,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
  },
  followLabel: { color: pin.text, fontSize: 15, fontWeight: "600" },
  group: {
    marginHorizontal: 16,
    borderRadius: 24,
    borderCurve: "continuous",
    backgroundColor: pin.card,
    overflow: "hidden",
  },
  deeperRow: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#2A2A27" },
  deeperIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  rowTitle: { color: pin.text, fontSize: 16, fontWeight: "600" },
  trend: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 14 },
  trendRank: {
    width: 20,
    color: pin.muted,
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});
