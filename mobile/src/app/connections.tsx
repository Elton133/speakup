import { ArrowLeft01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { OfficialBadge } from "@/components/official-badge";
import { PinAvatar } from "@/components/pin-ui";
import { EmptyState, ListState } from "@/components/screen-state";
import { SegmentSearch } from "@/components/segment-search";
import { useAuth } from "@/auth/auth-context";
import { useFollowers, useFollowing, useMyProfile, useToggleFollow } from "@/api/users";
import { formatCount } from "@/lib/format";
import { goBack } from "@/lib/navigation";
import { pin } from "@/theme/pin";

const ORANGE = "#EC5800";
type Tab = "followers" | "following";

/** Your followers and the people you follow, with search and follow-back. */
export default function ConnectionsScreen() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === "following" ? "following" : "followers");
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const { user } = useAuth();
  const profile = useMyProfile();
  const followers = useFollowers(user?.handle);
  const following = useFollowing(user?.handle);
  const list = tab === "followers" ? followers : following;
  const toggle = useToggleFollow();
  // Follow state changed on this screen, on top of what the server said.
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  // Who follows you, to tell "friends" (both ways) from one-way follows.
  const followsMe = useMemo(() => new Set(flattenUsers(followers.data).map((p) => p.id)), [followers.data]);

  const needle = query.trim().toLowerCase().replace(/^@/, "");
  const people = flattenUsers(list.data).filter(
    (p) => !needle || p.displayName.toLowerCase().includes(needle) || p.handle.toLowerCase().includes(needle),
  );
  const counts = profile.data?.counts;

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => goBack()} style={styles.round}>
          <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          connections
        </Text>
        <View style={{ width: 42 }} />
      </View>
      <View style={{ paddingBottom: 6 }}>
        <SegmentSearch
          stretch
          options={[
            { key: "followers", label: `followers${counts ? ` ${formatCount(counts.followers)}` : ""}` },
            { key: "following", label: `following${counts ? ` ${formatCount(counts.following)}` : ""}` },
          ]}
          value={tab}
          onChange={setTab}
          searching={searching}
          onSearching={setSearching}
          query={query}
          onQuery={setQuery}
          placeholder={tab === "followers" ? "search your followers" : "search who you follow"}
        />
      </View>
      <FlatList
        key={tab}
        data={people}
        keyExtractor={(person) => person.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 32, flexGrow: people.length ? 0 : 1 }}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        ListEmptyComponent={
          <ListState
            isLoading={list.isPending}
            error={list.error}
            onRetry={list.refetch}
            empty={
              needle ? (
                <EmptyState title={`nobody matches “${query.trim()}”`} detail="Try a different name or @handle." />
              ) : (
                <EmptyState
                  title={tab === "followers" ? "no followers yet" : "not following anyone yet"}
                  detail={
                    tab === "followers"
                      ? "Post, answer today's question and join a foroom. People find you there."
                      : "Find people in search, or from the faces in forooms and circles."
                  }
                />
              )
            }
          />
        }
        renderItem={({ item: person, index }) => {
          const iFollow = changed[person.id] ?? (tab === "following" ? true : Boolean(person.viewerFollowing));
          const friends = iFollow && (tab === "followers" || followsMe.has(person.id));
          const isMe = person.id === user?.id;
          return (
            <Animated.View entering={reduced ? undefined : FadeIn.duration(220).delay(Math.min(index, 10) * 25)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${person.displayName}'s profile`}
                onPress={() => router.push({ pathname: "/member/[id]", params: { id: person.id } })}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: "#0E0E0E" }]}
              >
                <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={50} />
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text numberOfLines={1} style={styles.name}>
                      {person.displayName}
                    </Text>
                    {person.official ? <OfficialBadge size={15} /> : null}
                  </View>
                  <Text numberOfLines={1} style={styles.meta}>
                    @{person.handle}
                    {person.bio ? ` · ${person.bio}` : ""}
                  </Text>
                </View>
                {isMe ? null : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${iFollow ? "Unfollow" : tab === "followers" ? "Follow back" : "Follow"} ${person.displayName}`}
                    hitSlop={8}
                    onPress={(event) => {
                      event.stopPropagation();
                      setChanged((c) => ({ ...c, [person.id]: !iFollow }));
                      toggle.mutate({ userId: person.id, handle: person.handle, on: !iFollow });
                      Haptics.selectionAsync().catch(() => undefined);
                    }}
                    style={({ pressed }) => [styles.follow, iFollow ? styles.followOn : styles.followOff, pressed && { opacity: 0.8 }]}
                  >
                    {friends ? <Icon icon={CheckmarkCircle02Icon} size={15} color={pin.text} strokeWidth={2} /> : null}
                    <Text style={[styles.followText, !iFollow && { color: "#FFFFFF" }]}>
                      {friends ? "friends" : iFollow ? "following" : tab === "followers" ? "follow back" : "follow"}
                    </Text>
                  </Pressable>
                )}
              </Pressable>
            </Animated.View>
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
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 6 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  title: { color: pin.text, fontSize: 19, fontFamily: "TitanOne", lineHeight: 25 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  name: { flexShrink: 1, color: pin.text, fontSize: 16, fontWeight: "700" },
  meta: { color: pin.muted, fontSize: 13, marginTop: 2 },
  follow: { flexDirection: "row", alignItems: "center", gap: 5, height: 36, paddingHorizontal: 15, borderRadius: 18 },
  followOff: { backgroundColor: ORANGE },
  followOn: { backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  followText: { color: pin.text, fontSize: 14, fontFamily: "TitanOne", lineHeight: 18 },
});
