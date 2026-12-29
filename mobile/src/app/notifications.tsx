/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import { Comment01Icon, FavouriteIcon, Notification01Icon } from "@hugeicons/core-free-icons";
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
import { Chip, PinHeader, SectionTitle } from "@/components/pin-ui";
import { EmptyState, ListState, SkeletonList } from "@/components/screen-state";
import { relativeTime } from "@/lib/relative-time";
import { pin } from "@/theme/pin";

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

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<NoticeKind | null>(null);
  const notices = useNotifications();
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
      <PinHeader title="Notifications" />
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
        refreshing={notices.isRefetching}
        onRefresh={notices.refetch}
        onEndReached={() => notices.hasNextPage && !notices.isFetchingNextPage && notices.fetchNextPage()}
        ListHeaderComponent={
          <View>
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
        renderItem={({ item }) => <NoticeRow notice={item} onPress={() => openNotice(item)} />}
      />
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
});
