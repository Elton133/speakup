import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { PinAvatar, PinHeader } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { useAuth } from "@/auth/auth-context";
import { useFollowers, useFollowing, useMyProfile, useToggleFollow } from "@/api/users";
import { formatCount } from "@/lib/format";
import { pin } from "@/theme/pin";

const TABS = ["Followers", "Following"] as const;

/** Your followers and the people you follow, from the server. */
export default function ConnectionsScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<(typeof TABS)[number]>(params.tab === "following" ? "Following" : "Followers");
  const { user } = useAuth();
  const profile = useMyProfile();
  const followers = useFollowers(user?.handle);
  const following = useFollowing(user?.handle);
  const list = tab === "Followers" ? followers : following;
  const people = flattenUsers(list.data);
  const toggle = useToggleFollow();
  // Follow state changed on this screen, on top of what the server said.
  const [changed, setChanged] = useState<Record<string, boolean>>({});

  const counts = profile.data?.counts;
  const summary =
    tab === "Followers"
      ? counts
        ? `${formatCount(counts.followers)} ${counts.followers === 1 ? "person follows" : "people follow"} you`
        : ""
      : counts
        ? `You follow ${formatCount(counts.following)} ${counts.following === 1 ? "person" : "people"}`
        : "";

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="connections" />
      <FlatList
        data={people}
        keyExtractor={(person) => person.id}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        ListHeaderComponent={
          <View style={styles.top}>
            <View accessibilityRole="tablist" style={styles.tabs}>
              {TABS.map((item) => {
                const active = tab === item;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={item}
                    onPress={() => setTab(item)}
                    style={[styles.tab, active && { backgroundColor: pin.text }]}
                  >
                    <Text style={[styles.tabLabel, { color: active ? "#111" : pin.text }]}>{item}</Text>
                  </Pressable>
                );
              })}
            </View>
            {summary ? <Text style={styles.count}>{summary}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          <ListState
            isLoading={list.isPending}
            error={list.error}
            onRetry={list.refetch}
            empty={
              <EmptyState
                title={tab === "Followers" ? "No followers yet" : "Not following anyone yet"}
                detail={tab === "Followers" ? "When people follow you, they'll show up here." : "Follow people from their profile or search."}
              />
            }
          />
        }
        renderItem={({ item: person }) => {
          const active = changed[person.id] ?? (tab === "Following" ? true : Boolean(person.viewerFollowing));
          const isMe = person.id === user?.id;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${person.displayName}'s profile`}
              onPress={() => router.push({ pathname: "/member/[id]", params: { id: person.id } })}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            >
              <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={48} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.name}>
                  {person.displayName}
                </Text>
                <Text numberOfLines={1} style={styles.meta}>
                  @{person.handle}
                  {person.bio ? ` · ${person.bio}` : ""}
                </Text>
              </View>
              {isMe ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${active ? "Unfollow" : "Follow"} ${person.displayName}`}
                  hitSlop={8}
                  onPress={(event) => {
                    event.stopPropagation();
                    setChanged((c) => ({ ...c, [person.id]: !active }));
                    toggle.mutate({ userId: person.id, handle: person.handle, on: !active });
                    Haptics.selectionAsync();
                  }}
                  style={({ pressed }) => [
                    styles.follow,
                    active ? styles.followingButton : { backgroundColor: pin.fill },
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <Text style={styles.followLabel}>{active ? "Following" : "Follow"}</Text>
                </Pressable>
              )}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

function flattenUsers<T>(data: { pages: { users: T[] }[] } | undefined): T[] {
  return data?.pages.flatMap((p) => p.users) ?? [];
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingBottom: 12, gap: 14 },
  tabs: { flexDirection: "row", gap: 8 },
  tab: {
    height: 36,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderCurve: "continuous",
    backgroundColor: pin.fill,
  },
  tabLabel: { fontSize: 15, fontWeight: "500" },
  count: { color: pin.muted, fontSize: 13 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  name: { color: pin.text, fontSize: 16, fontWeight: "500" },
  meta: { color: pin.muted, fontSize: 13, marginTop: 2 },
  follow: {
    height: 36,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderCurve: "continuous",
  },
  followingButton: { borderWidth: 1.5, borderColor: pin.hairline },
  followLabel: { color: pin.text, fontSize: 15, fontWeight: "500" },
});
