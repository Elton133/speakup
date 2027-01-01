/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import { ArrowLeft01Icon, Comment01Icon, FavouriteIcon, MoreHorizontalIcon, Notification01Icon, UserAdd01Icon, UserCheck01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { ActionSheetIOS, Alert, FlatList, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useMarkNotificationsRead,
  useNotifications,
  type ApiNotification,
  type NotificationType,
} from "@/api/account";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { PinAvatar } from "@/components/pin-ui";
import { goBack } from "@/lib/navigation";
import { SayHiSheet } from "@/components/say-hi-sheet";
import { useAuth } from "@/auth/auth-context";
import { useFollowers, useToggleFollow } from "@/api/users";
import type { ApiAuthor } from "@/api/types";
import { EmptyState, ListState, SkeletonList } from "@/components/screen-state";
import { relativeTime } from "@/lib/relative-time";
import { pin } from "@/theme/pin";
import { usePullRefresh } from "@/hooks/use-pull-refresh";
import { useClearNotifications, useDeleteNotification } from "@/api/controls";
import { errorText, useToast } from "@/components/toast";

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
  forum_join: "community",
  live_started: "community",
  live_seat: "community",
  moderation: "community",
  system: "community",
};

const ICONS: Record<NoticeKind, typeof Comment01Icon> = {
  comment: Comment01Icon,
  like: FavouriteIcon,
  community: Notification01Icon,
};

/** The little badge on each row's photo: what happened, at a glance. */
const BADGE: Record<NoticeKind, string> = {
  comment: "#4DA3FF",
  like: "#FF4D6D",
  community: ORANGE,
};

const GROUPS = ["today", "this week", "earlier"] as const;

/** "today", "this week", "earlier": rows are grouped by when they happened. */
function whenGroup(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "today";
  if (now.getTime() - d.getTime() < 7 * 86_400_000) return "this week";
  return "earlier";
}

type Item = { kind: "header"; label: string; key: string } | { kind: "row"; notice: ApiNotification; key: string };

/** A type the app doesn't know yet (the server added one) still gets a row. */
const kindOf = (type: NotificationType): NoticeKind => KIND_OF[type] ?? "community";

/** `null` is "everything". */
const FILTERS = [
  { label: "all", kind: null },
  { label: "replies", kind: "comment" },
  { label: "likes & follows", kind: "like" },
  { label: "community", kind: "community" },
] as const;

/** Where tapping a notification goes. */
function destination(n: ApiNotification): Href | null {
  if (n.liveId) return { pathname: "/live/[id]", params: { id: n.liveId } } as Href;
  if (n.postId) return `/post/${n.postId}` as Href;
  if (n.forumId && n.channelId) return { pathname: "/forum/[id]/channel/[channelId]", params: { id: n.forumId, channelId: n.channelId } } as Href;
  if (n.forumId) return `/forum/${n.forumId}` as Href;
  // DMs and circles carry their own id in channelId.
  if (n.type === "room_message" && n.channelId) return { pathname: "/rooms/[id]", params: { id: n.channelId } } as Href;
  if (n.type === "circle_message" && n.channelId) return { pathname: "/circles/[id]", params: { id: n.channelId } } as Href;
  if (n.type === "circle_invite") return "/circles";
  if (n.channelId) return `/channel/${n.channelId}` as Href;
  if (n.type === "follow" && n.actors[0]) return `/member/${n.actors[0].id}` as Href;
  if (n.type === "room_message") return "/rooms";
  if (n.type === "circle_message") return "/circles";
  return null;
}

/** One thing that happened: who did it (with a badge for what), the line, and when. */
function NoticeRow({ notice, onPress, onLongPress }: { notice: ApiNotification; onPress: () => void; onLongPress: () => void }) {
  const unread = !notice.read;
  const kind = kindOf(notice.type);
  const openable = Boolean(destination(notice));
  const actor = notice.actors[0];
  return (
    <Pressable
      accessibilityRole={openable ? "button" : "text"}
      accessibilityLabel={notice.text}
      accessibilityHint={openable ? "Opens it. Long press to delete." : "Long press to delete."}
      accessibilityActions={[{ name: "delete", label: "Delete" }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === "delete" && onLongPress()}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.row, unread && styles.rowUnread, pressed && openable && { opacity: 0.7 }]}
    >
      <View>
        {actor ? (
          <PinAvatar name={actor.displayName} color={actor.avatarColor} url={actor.avatarUrl} size={46} />
        ) : (
          <View style={styles.brandTile}>
            <Text maxFontSizeMultiplier={1} style={styles.brandLetter}>
              f
            </Text>
          </View>
        )}
        <View style={[styles.badge, { backgroundColor: BADGE[kind] }]}>
          <Icon icon={ICONS[kind]} size={11} color="#FFFFFF" strokeWidth={2.4} filled={kind === "like"} />
        </View>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={3} style={[styles.body, unread && { color: pin.text }]}>
          {notice.text}
        </Text>
        <Text style={styles.time}>{relativeTime(notice.createdAt)}</Text>
      </View>
      {unread ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

/** "Kim added you. 2m", then the person with a follow-back button. */
function FollowRow({
  notice,
  following,
  onFollowBack,
  onLongPress,
}: {
  notice: ApiNotification;
  following: boolean;
  onFollowBack: (person: ApiAuthor) => void;
  onLongPress: () => void;
}) {
  const person = notice.actors[0];
  if (!person) return null;
  const first = person.displayName.split(" ")[0];
  return (
    <Pressable accessibilityHint="Long press to delete." onLongPress={onLongPress} style={styles.follow}>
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
    </Pressable>
  );
}

/** An action sheet on iOS, an alert elsewhere. */
function choose(title: string, options: { label: string; destructive?: boolean; run: () => void }[]) {
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...options.map((o) => o.label), "Cancel"],
        cancelButtonIndex: options.length,
        destructiveButtonIndex: options.flatMap((o, i) => (o.destructive ? [i] : [])),
        userInterfaceStyle: "dark",
      },
      (i) => options[i]?.run(),
    );
  } else {
    Alert.alert(title, undefined, [
      ...options.map((o) => ({ text: o.label, style: o.destructive ? ("destructive" as const) : ("default" as const), onPress: o.run })),
      { text: "Cancel", style: "cancel" as const },
    ]);
  }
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
  const remove = useDeleteNotification();
  const clear = useClearNotifications();
  const toast = useToast();

  const all = useMemo(() => notices.data?.pages.flatMap((p) => p.notifications) ?? [], [notices.data]);
  const rows = useMemo(() => all.filter((n) => !filter || kindOf(n.type) === filter), [all, filter]);
  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    let last = "";
    let rank = 0;
    for (const n of rows) {
      // The list is in arrival order but a grouped row shows its latest
      // activity, so its group can look newer than the one above it. Headings
      // only ever move older ("today" → "this week" → "earlier").
      rank = Math.max(rank, GROUPS.indexOf(whenGroup(n.createdAt)));
      const g = GROUPS[rank];
      if (g !== last) {
        out.push({ kind: "header", label: g, key: `h:${g}` });
        last = g;
      }
      out.push({ kind: "row", notice: n, key: n.id });
    }
    return out;
  }, [rows]);
  const unread = useMemo(() => all.filter((n) => !n.read).map((n) => n.id), [all]);

  function rowMenu(notice: ApiNotification) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    choose(notice.text, [
      ...(notice.read ? [] : [{ label: "Mark as read", run: () => markRead.mutate([notice.id]) }]),
      {
        label: "Delete",
        destructive: true,
        run: () => remove.mutate(notice.id, { onError: (e) => toast({ title: "Couldn't delete that", detail: errorText(e), tone: "error" }) }),
      },
    ]);
  }

  function headerMenu() {
    choose("Notifications", [
      ...(unread.length ? [{ label: "Mark all as read", run: () => markRead.mutate(undefined) }] : []),
      {
        label: "Clear all",
        destructive: true,
        run: () =>
          Alert.alert("Clear all notifications?", "They're deleted for good. New ones still arrive as usual.", [
            { text: "Cancel", style: "cancel" },
            {
              text: "Clear all",
              style: "destructive",
              onPress: () =>
                clear.mutate(undefined, {
                  onSuccess: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined),
                  onError: (e) => toast({ title: "Couldn't clear them", detail: errorText(e), tone: "error" }),
                }),
            },
          ]),
      },
    ]);
  }

  function openNotice(notice: ApiNotification) {
    if (!notice.read) markRead.mutate([notice.id]);
    const to = destination(notice);
    if (to) router.push(to);
  }

  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => goBack()} style={styles.round}>
          <Icon icon={ArrowLeft01Icon} size={22} color={pin.text} strokeWidth={2} />
        </Pressable>
        <View style={{ flex: 1 }} />
        {unread.length ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Mark all ${unread.length} as read`}
            onPress={() => {
              Haptics.selectionAsync().catch(() => undefined);
              markRead.mutate(undefined);
            }}
            style={({ pressed }) => [styles.markAllPill, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.markAll}>mark all read</Text>
          </Pressable>
        ) : null}
        {all.length ? (
          <Pressable accessibilityRole="button" accessibilityLabel="More: mark all read, clear all" hitSlop={8} onPress={headerMenu} style={[styles.round, { marginLeft: 8 }]}>
            <Icon icon={MoreHorizontalIcon} size={22} color={pin.text} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>
      <FlatList<Item>
        data={items}
        keyExtractor={(item) => item.key}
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
            <View style={styles.hero}>
              <Text accessibilityRole="header" style={styles.title}>
                activity
              </Text>
              <Text style={styles.lede}>{unread.length ? `${unread.length} new since you last looked` : "you're up to date ✨"}</Text>
            </View>
            {requests.length ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Friend requests, ${requests.length}`}
                onPress={() => router.push({ pathname: "/connections", params: { tab: "followers" } })}
                style={({ pressed }) => [styles.requests, pressed && { opacity: 0.85 }]}
              >
                <View style={styles.requestFaces}>
                  {requests.slice(0, 3).map((u, i) => (
                    <View key={u.id} style={[styles.requestFace, i > 0 && { marginLeft: -12 }]}>
                      <PinAvatar name={u.displayName} color={u.avatarColor} url={u.avatarUrl} size={34} />
                    </View>
                  ))}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.requestsTitle}>friend requests</Text>
                  <Text numberOfLines={1} style={styles.requestsText}>
                    {requests
                      .slice(0, 2)
                      .map((u) => u.displayName.split(" ")[0])
                      .join(", ")}
                    {requests.length > 2 ? ` and ${requests.length - 2} more` : ""} want to be friends
                  </Text>
                </View>
                <View style={styles.requestCount}>
                  <Text style={styles.requestCountText}>{requests.length}</Text>
                </View>
              </Pressable>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              {FILTERS.map((item) => {
                const on = filter === item.kind;
                return (
                  <Pressable
                    key={item.label}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => undefined);
                      setFilter(item.kind);
                    }}
                    style={[styles.filter, on && styles.filterOn]}
                  >
                    <Text style={[styles.filterText, on && { color: "#000000" }]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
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
                title={filter ? "nothing here yet" : "it's quiet… for now"}
                detail={
                  filter
                    ? "Try another filter to see more of what has reached you."
                    : "Post something, join a foroom or start a circle. When people respond, you'll see it here."
                }
              />
            }
          />
        }
        renderItem={({ item }) =>
          item.kind === "header" ? (
            <Text style={styles.group}>{item.label}</Text>
          ) : item.notice.type === "follow" && item.notice.actors[0] ? (
            <FollowRow
              notice={item.notice}
              following={iFollow.has(item.notice.actors[0].id) || Boolean(followedNow[item.notice.actors[0].id])}
              onFollowBack={followBack}
              onLongPress={() => rowMenu(item.notice)}
            />
          ) : (
            <NoticeRow notice={item.notice} onPress={() => openNotice(item.notice)} onLongPress={() => rowMenu(item.notice)} />
          )
        }
      />
      <SayHiSheet person={sayHi} onClose={() => setSayHi(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  markAllPill: { height: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#262626" },
  markAll: { color: pin.text, fontSize: 14, fontWeight: "700" },
  hero: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, gap: 2 },
  title: { color: pin.text, fontSize: 34, fontFamily: "TitanOne", lineHeight: 42 },
  lede: { color: pin.muted, fontSize: 15 },
  filters: { gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  filter: { height: 36, paddingHorizontal: 15, borderRadius: 18, justifyContent: "center", backgroundColor: "#121212", borderWidth: 1, borderColor: "#262626" },
  filterOn: { backgroundColor: "#FFFFFF", borderColor: "#FFFFFF" },
  filterText: { color: pin.text, fontSize: 14, fontFamily: "TitanOne", lineHeight: 19 },
  group: { color: pin.text, fontSize: 17, fontFamily: "TitanOne", lineHeight: 22, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, marginHorizontal: 8, paddingHorizontal: 8, paddingVertical: 10, borderRadius: 18 },
  rowUnread: { backgroundColor: "rgba(236,88,0,0.07)" },
  brandTile: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  brandLetter: { color: "#FFFFFF", fontSize: 24, fontFamily: "TitanOne", lineHeight: 30 },
  badge: { position: "absolute", right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: pin.bg },
  body: { color: "#D8D8D2", fontSize: 15, lineHeight: 20 },
  time: { color: pin.muted, fontSize: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE },
  requests: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, marginTop: 12, padding: 14, borderRadius: 22, borderCurve: "continuous", backgroundColor: "rgba(236,88,0,0.1)", borderWidth: 1, borderColor: "rgba(236,88,0,0.3)" },
  requestFaces: { flexDirection: "row" },
  requestFace: { borderRadius: 19, borderWidth: 2, borderColor: pin.bg },
  requestsTitle: { color: pin.text, fontSize: 16, fontFamily: "TitanOne", lineHeight: 21 },
  requestsText: { color: "#FFB48A", fontSize: 13 },
  requestCount: { minWidth: 28, height: 28, paddingHorizontal: 8, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: ORANGE },
  requestCountText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  follow: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  followLine: { color: pin.muted, fontSize: 15 },
  followCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 20, backgroundColor: "#121212" },
  followWho: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  followName: { flex: 1, color: pin.text, fontSize: 16, fontWeight: "800" },
  followButton: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: ORANGE },
  friends: { backgroundColor: "#1A1A1A" },
  followButtonText: { color: "#FFFFFF", fontFamily: "TitanOne", fontSize: 14, lineHeight: 18 },
});
