import { ArrowRight02Icon, Notification01Icon, Search01Icon, UserAdd01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { FindFriendsSheet } from "@/components/find-friends-sheet";
import { ForumMark } from "@/components/forum-art";
import { Icon } from "@/components/icon";
import { HeaderIcon } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { TAB_BAR_SPACE } from "@/components/tab-bar";
import { useTabBarScroll } from "@/components/tab-bar-scroll";
import { flattenForums, useForumCategories, useForums, useToggleMembership, type Forum } from "@/api/forums";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";

/**
 * Discover: a way into everything that isn't already yours. Search across
 * forums and people, then the forums worth joining, busiest first, each with
 * a one-tap Join.
 */
export default function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const reportScroll = useTabBarScroll();
  const forums = useForums(null);
  const categories = useForumCategories();
  const categoryName = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c.name])), [categories.data]);
  const list = flattenForums(forums.data);
  const [inviting, setInviting] = useState(false);

  const header = (
    <View>
      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <Text accessibilityRole="header" style={styles.title}>
          discover
        </Text>
        <View style={styles.topIcons}>
          <HeaderIcon icon={UserAdd01Icon} label="Invite friends" onPress={() => setInviting(true)} />
          <HeaderIcon icon={Notification01Icon} label="Activity" onPress={() => router.push("/notifications")} />
        </View>
      </View>

      <Pressable
        accessibilityRole="search"
        accessibilityLabel="Search forooms, people, and more"
        onPress={() => router.push("/search")}
        style={({ pressed }) => [styles.search, pressed && { opacity: 0.8 }]}
      >
        <Icon icon={Search01Icon} size={20} color={pin.muted} strokeWidth={1.8} />
        <Text style={styles.searchText}>forooms, people, and more</Text>
      </Pressable>

      <View style={styles.sectionRow}>
        <Text accessibilityRole="header" style={styles.section}>
          popular forooms
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Show all forooms"
          hitSlop={8}
          onPress={() => router.push("/forums")}
          style={styles.showAll}
        >
          <Text style={styles.showAllText}>show all</Text>
          <Icon icon={ArrowRight02Icon} size={16} color={pin.text} strokeWidth={1.8} />
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <FindFriendsSheet visible={inviting} onClose={() => setInviting(false)} />
      <FlatList
        data={list}
        keyExtractor={(f) => f.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => <ForumRow forum={item} category={categoryName.get(item.categoryId)} />}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListEmptyComponent={
          <ListState
            isLoading={forums.isPending}
            error={forums.error}
            onRetry={forums.refetch}
            empty={<EmptyState title="No forooms yet" detail="Start the first one from the Forooms tab." />}
          />
        }
        onEndReached={() => {
          if (forums.hasNextPage && !forums.isFetchingNextPage) forums.fetchNextPage();
        }}
        onScroll={(e) => reportScroll(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom + 16 }}
      />
    </View>
  );
}

/** One forum: its art, what it is, where it's popular, and Join. */
function ForumRow({ forum, category }: { forum: Forum; category?: string }) {
  const toggle = useToggleMembership();
  const joined = Boolean(forum.viewerRole);
  const rooms = forum.channels.length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${forum.name}. ${forum.description}`}
      onPress={() => router.push({ pathname: "/forum/[id]", params: { id: forum.id } })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
    >
      <View style={styles.cardTop}>
        <ForumMark name={forum.name} avatarUrl={forum.avatarUrl ?? forum.coverUrl} size={96} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text numberOfLines={2} style={styles.name}>
            {forum.name}
          </Text>
          <Text numberOfLines={1} style={styles.meta}>
            {formatCount(forum.memberCount)} {forum.memberCount === 1 ? "member" : "members"} · {rooms}{" "}
            {rooms === 1 ? "room" : "rooms"}
          </Text>
          {forum.description ? (
            <Text numberOfLines={2} style={styles.description}>
              {forum.description}
            </Text>
          ) : null}
          {category ? (
            <Text numberOfLines={1} style={styles.meta}>
              popular in <Text style={styles.strong}>{category.toLowerCase()}</Text>
            </Text>
          ) : null}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={joined ? `Open ${forum.name}` : `Join ${forum.name}`}
        disabled={toggle.isPending}
        onPress={() => {
          if (joined) {
            router.push({ pathname: "/forum/[id]", params: { id: forum.id } });
            return;
          }
          Haptics.selectionAsync().catch(() => undefined);
          toggle.mutate({ forumId: forum.id, join: true });
        }}
        style={({ pressed }) => [styles.join, joined && styles.joined, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.joinLabel}>{joined ? "open foroom" : "join foroom"}</Text>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 14 },
  title: { color: pin.text, fontSize: 30, fontFamily: "TitanOne", lineHeight: 38 },
  topIcons: { flexDirection: "row", alignItems: "center", gap: 18 },
  search: {
    marginHorizontal: 16,
    height: 50,
    borderRadius: 18,
    borderCurve: "continuous",
    backgroundColor: "#121212",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
  },
  searchText: { color: pin.muted, fontSize: 17 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 26, paddingBottom: 14 },
  section: { color: pin.text, fontSize: 19, fontWeight: "700" },
  showAll: { flexDirection: "row", alignItems: "center", gap: 4 },
  showAllText: { color: pin.text, fontSize: 15, fontWeight: "600", textDecorationLine: "underline" },
  card: { marginHorizontal: 16, padding: 14, gap: 14, borderRadius: 24, borderCurve: "continuous", backgroundColor: "#121212" },
  cardTop: { flexDirection: "row", gap: 14 },
  name: { color: pin.text, fontSize: 18, fontWeight: "700", lineHeight: 22 },
  meta: { color: pin.muted, fontSize: 13 },
  strong: { color: pin.text, fontWeight: "700" },
  description: { color: "#C8C8C2", fontSize: 14, lineHeight: 19 },
  join: { height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  joined: { backgroundColor: "#1A1A1A" },
  joinLabel: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 16, lineHeight: 21 },
});
