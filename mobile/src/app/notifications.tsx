/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import { Comment01Icon, FavouriteIcon, Notification01Icon, UserAdd01Icon, UserCheck01Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useMarkNotificationsRead,
  useNotifications,
  type ApiNotification,
  type NotificationType,
} from "@/api/account";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { Chip, PinAvatar, PinHeader, SectionTitle } from "@/components/pin-ui";
import { SayHiSheet } from "@/components/say-hi-sheet";
import { useAuth } from "@/auth/auth-context";
import { useFollowers, useToggleFollow } from "@/api/users";
import type { ApiAuthor } from "@/api/types";
import { EmptyState, ListState, SkeletonList } from "@/components/screen-state";
import { relativeTime } from "@/lib/relative-time";
import { pin } from "@/theme/pin";
import { usePullRefresh } from "@/hooks/use-pull-refresh";

const ORANGE = "#EC5800";

/** How a row is grouped for the filters and its icon. */
type NoticeKind = "comment" | "like" | "community";

const KIND_OF: Record<NotificationType, NoticeKind> = {
  reply: "comment",
  mention: "comment",
  like: "like",
  reaction: "like",
  follow: "like",
  forum_invite: "community",
  circle_invite: "community",
  circle_message: "comment",
  room_message: "comment",
  forum_role: "community",
  channel_update: "community",
  daily: "community",
  moderation: "community",
  system: "community",
};

const ICONS: Record<NoticeKind, typeof Comment01Icon> = {
  comment: Comment01Icon,
  like: FavouriteIcon,
  community: Notification01Icon,
};

const TITLES: Record<NoticeKind, string> = {
  comment: "New response",
  like: "Your post is travelling",
  community: "Forooms",
};

/** A type the app doesn't know yet (the server added one) still gets a row. */
const kindOf = (type: NotificationType): NoticeKind => KIND_OF[type] ?? "community";

/** `null` is "everything". */
const FILTERS = [
  { label: "All", kind: null },
  { label: "Responses", kind: "comment" },
  { label: "Activity", kind: "like" },
  { label: "Community", kind: "community" },
] as const;

/** Where tapping a notification goes. */
function destination(n: ApiNotification): Href | null {
  if (n.postId) return `/post/${n.postId}` as Href;
  if (n.forumId && n.channelId) return { pathname: "/forum/[id]/channel/[channelId]", params: { id: n.forumId, channelId: n.channelId } } as Href;
  if (n.forumId) return `/forum/${n.forumId}` as Href;
  if (n.channelId) return `/channel/${n.channelId}` as Href;
  if (n.type === "follow" && n.actors[0]) return `/member/${n.actors[0].id}` as Href;
  if (n.type === "room_message") return "/rooms";
  if (n.type === "circle_message" || n.type === "circle_invite") return "/circles";
  return null;
}

/** An Inbox "Updates" row: round icon tile, heading and message, time on the right. */
function NoticeRow({ notice, onPress }: { notice: ApiNotification; onPress: () => void }) {
  const unread = !notice.read;
  const kind = kindOf(notice.type);
  const openable = Boolean(destination(notice));
  return (
    <Pressable
      accessibilityRole={openable ? "button" : "text"}
      accessibilityLabel={notice.text}
      accessibilityHint={openable ? "Opens it" : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && openable && { opacity: 0.7 }]}
    >
      <View style={[styles.tile, kind === "community" && { backgroundColor: ORANGE }]}>
        <Icon icon={ICONS[kind]} size={22} color={pin.text} strokeWidth={1.7} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={[styles.heading, unread && { fontWeight: "600" }]}>
          {TITLES[kind]}
        </Text>
        <Text numberOfLines={3} style={styles.body}>
          {notice.text}
        </Text>
      </View>
      <View style={styles.side}>
        <Text style={styles.time}>{relativeTime(notice.createdAt)}</Text>
        {unread ? <View style={styles.dot} /> : null}
      </View>
    </Pressable>
  );
}

/** "Kim added you. 2m", then the person with a follow-back button. */
function FollowRow({
  notice,
  following,
  onFollowBack,
}: {
  notice: ApiNotification;
  following: boolean;
  onFollowBack: (person: ApiAuthor) => void;
}) {
  const person = notice.actors[0];
  if (!person) return null;
  const first = person.displayName.split(" ")[0];
  return (
    <View style={styles.follow}>
      <Text style={styles.followLine}>
        <Text style={{ color: pin.text, fontWeight: "800" }}>{first}</Text>
        {notice.actorCount > 1 ? ` and ${notice.actorCount - 1} more` : ""} added you.{" "}
        <Text style={styles.time}>{relativeTime(notice.createdAt)}</Text>
      </Text>
      <View style={styles.followCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${person.displayName}'s profile`}
          onPress={() => router.push({ pathname: "/person/[id]", params: { id: person.id } })}
          style={styles.followWho}
        >
          <PinAvatar name={person.displayName} color={person.avatarColor} url={person.avatarUrl} size={44} />
          <Text numberOfLines={1} style={styles.followName}>
            {person.displayName}
          </Text>
        </Pressable>
        {following ? (
          <View style={[styles.followButton, styles.friends]}>
            <Icon icon={UserCheck01Icon} size={16} color={pin.text} strokeWidth={2} />
            <Text style={styles.followButtonText}>friends</Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Follow ${person.displayName} back`}
            onPress={() => onFollowBack(person)}
            style={({ pressed }) => [styles.followButton, pressed && { opacity: 0.85 }]}
          >
            <Icon icon={UserAdd01Icon} size={16} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.followButtonText}>follow back</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const followers = useFollowers(user?.handle);
  const toggle = useToggleFollow();
  const [followedNow, setFollowedNow] = useState<Record<string, boolean>>({});
  const [sayHi, setSayHi] = useState<ApiAuthor | null>(null);
  // People who follow you that you haven't followed back.
  const followerList = useMemo(() => followers.data?.pages.flatMap((p) => p.users) ?? [], [followers.data]);
  const iFollow = useMemo(() => new Set(followerList.filter((u) => u.viewerFollowing).map((u) => u.id)), [followerList]);
  const requests = followerList.filter((u) => !u.viewerFollowing && !followedNow[u.id]);

  function followBack(person: ApiAuthor) {
    Haptics.selectionAsync().catch(() => undefined);
    setFollowedNow((c) => ({ ...c, [person.id]: true }));
    toggle.mutate(
      { userId: person.id, handle: person.handle, on: true },
      {
        // They already follow you, so now you're friends: say hi.
        onSuccess: () => setSayHi(person),
        onError: () => setFollowedNow((c) => ({ ...c, [person.id]: false })),
      },
    );
  }
  const [filter, setFilter] = useState<NoticeKind | null>(null);
  const notices = useNotifications();
  const pull = usePullRefresh(notices.refetch);
  const markRead = useMarkNotificationsRead();

  const all = useMemo(() => notices.data?.pages.flatMap((p) => p.notifications) ?? [], [notices.data]);
  const rows = useMemo(() => all.filter((n) => !filter || kindOf(n.type) === filter), [all, filter]);
  const unread = useMemo(() => all.filter((n) => !n.read).map((n) => n.id), [all]);

  function openNotice(notice: ApiNotification) {
    if (!notice.read) markRead.mutate([notice.id]);
    const to = destination(notice);
    if (to) router.push(to);
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader title="activity" />
      <FlatList<ApiNotification>
        data={rows}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{
          paddingBottom: insets.bottom + 32,
          // Let the empty and error states use the full height rather than
          // clinging to the filter row.
          flexGrow: rows.length ? 0 : 1,
        }}
        refreshing={pull.refreshing}
        onRefresh={pull.onRefresh}
        onEndReached={() => notices.hasNextPage && !notices.isFetchingNextPage && notices.fetchNextPage()}
        ListHeaderComponent={
          <View>
            {requests.length ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Friend requests, ${requests.length}`}
                onPress={() => router.push({ pathname: "/connections", params: { tab: "followers" } })}
                style={({ pressed }) => [styles.requests, pressed && { opacity: 0.8 }]}
              >
                <View style={styles.requestsIcon}>
                  <Icon icon={UserMultipleIcon} size={22} color={pin.text} strokeWidth={1.8} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.requestsTitle}>friend requests</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ flexDirection: "row" }}>
                      {requests.slice(0, 3).map((u, i) => (
                        <View key={u.id} style={i > 0 ? { marginLeft: -6 } : undefined}>
                          <PinAvatar name={u.displayName} color={u.avatarColor} url={u.avatarUrl} size={18} />
                        </View>
                      ))}
                    </View>
                    <Text numberOfLines={1} style={styles.time}>
                      {requests
                        .slice(0, 2)
                        .map((u) => u.displayName.split(" ")[0])
                        .join(", ")}
                      {requests.length > 2 ? ` and ${requests.length - 2} more` : ""}
                    </Text>
                  </View>
                </View>
              </Pressable>
            ) : null}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filters}
            >
              {FILTERS.map((item) => (
                <Chip
                  key={item.label}
                  label={item.label}
                  active={filter === item.kind}
                  onPress={() => setFilter(item.kind)}
                />
              ))}
            </ScrollView>
            <SectionTitle
              right={
                unread.length ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Mark all ${unread.length} notifications as read`}
                    hitSlop={10}
                    onPress={() => markRead.mutate(undefined)}
                  >
                    <Text style={styles.markAll}>Mark all read</Text>
                  </Pressable>
                ) : undefined
              }
            >
              {unread.length ? `${unread.length} new` : "All caught up"}
            </SectionTitle>
          </View>
        }
        ListEmptyComponent={
          <ListState
            isLoading={notices.isLoading}
            error={notices.error}
            onRetry={notices.refetch}
            skeleton={<SkeletonList rows={6} />}
            empty={
              <EmptyState
                illustration={require("@/assets/illustrations/notices-light-3d.png")}
                title={filter ? "Nothing here yet." : "Nothing stirring yet."}
                detail={
                  filter
                    ? "Try another filter to see more of what has reached you."
                    : "When someone responds to you, you will hear about it here."
                }
              />
            }
          />
        }
        renderItem={({ item }) =>
          item.type === "follow" && item.actors[0] ? (
            <FollowRow
              notice={item}
              following={iFollow.has(item.actors[0].id) || Boolean(followedNow[item.actors[0].id])}
              onFollowBack={followBack}
            />
          ) : (
            <NoticeRow notice={item} onPress={() => openNotice(item)} />
          )
        }
      />
      <SayHiSheet person={sayHi} onClose={() => setSayHi(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { gap: 8, paddingHorizontal: 16 },
  markAll: { color: pin.text, fontSize: 15, fontWeight: "500" },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  tile: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: pin.fill,
  },
  heading: { color: pin.text, fontSize: 16, fontWeight: "500", marginTop: 2 },
  body: { color: pin.muted, fontSize: 15, lineHeight: 20 },
  side: { alignItems: "flex-end", gap: 8, paddingTop: 4 },
  time: { color: pin.muted, fontSize: 13 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  requests: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, marginBottom: 6, padding: 14, borderRadius: 20, backgroundColor: "#1C1C1A" },
  requestsIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#2A2A28" },
  requestsTitle: { color: pin.text, fontSize: 16, fontWeight: "800" },
  follow: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  followLine: { color: pin.muted, fontSize: 15 },
  followCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 20, backgroundColor: "#1C1C1A" },
  followWho: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  followName: { flex: 1, color: pin.text, fontSize: 16, fontWeight: "800" },
  followButton: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: ORANGE },
  friends: { backgroundColor: "#2A2A28" },
  followButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700", lineHeight: 19 },
});
